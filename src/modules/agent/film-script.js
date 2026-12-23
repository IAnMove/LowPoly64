import { readVoice, voiceTake } from '../retro/film-voice.js';
import { voiceSupported, sampleRate } from '../viewport/video-audio.js';

const row=i=>`
  <div class="ai-film-line">
    <label><span data-speaker="${i}"></span>
      <input type="text" data-subtitle="${i}" maxlength="88" autocomplete="off" placeholder="Frase opcional">
    </label>
    <div data-sound hidden>
      <label>Voz <input type="file" data-voice="${i}" accept="audio/*"></label>
      <button type="button" data-voice-clear="${i}" hidden>Quitar voz</button>
    </div>
  </div>`;
export const scriptControls=`
  <details class="ai-film-script" hidden>
    <summary>Guion y voces</summary>
    <fieldset>
      ${row(0)}${row(1)}
      <label>Duración total en segundos
        <input type="number" min="3" max="18" step="any" data-duration value="6">
      </label>
      <button type="button" data-script-apply>Aplicar guion</button>
      <label data-titles hidden><input type="checkbox" data-burn checked> Subtítulos en el vídeo</label>
      <p data-voice-hint></p>
    </fieldset>
  </details>
  <div data-film-caption hidden></div>`;

const indices=[0,1];
export function mountScript(el,{apply,stop,notify,refresh}){
  const root=el('.ai-film-script'),duration=el('[data-duration]');
  const fields=root.querySelector('fieldset'),titles=el('[data-titles]');
  const hint=el('[data-voice-hint]'),burn=el('[data-burn]');
  const label=el('[data-film-caption]');
  const boxes=indices.map(i=>el('[data-subtitle="'+i+'"]'));
  const voices=indices.map(i=>el('[data-voice="'+i+'"]'));
  const clear=indices.map(i=>el('[data-voice-clear="'+i+'"]'));
  const tracks=[],loading=[];
  let previous,supported=false,dirty=false;
  voiceSupported().then(ok=>{supported=ok;refresh();});

  function clearTrack(i){
    tracks[i]=undefined;
    loading[i]=undefined;
    voices[i].value='';
    clear[i].hidden=true;
  }
  function change(){
    stop();
    dirty=true;
    notify('Aplica el guion para actualizar los turnos y la duración.');
    refresh();
  }
  const minimum=()=>Math.ceil(Math.max(0,...tracks.map(clip=>(clip?.samples.length??0)*2/sampleRate))*10)/10;
  duration.oninput=change;
  for(const i of indices){
    boxes[i].oninput=change;
    clear[i].onclick=()=>{
      stop();clearTrack(i);notify('Grabación retirada.');refresh();
    };
    voices[i].onchange=async()=>{
      stop();
      const file=voices[i].files?.[0];
      if(!file){clearTrack(i);refresh();return;}
      const job={};
      loading[i]=job;tracks[i]=undefined;
      clear[i].hidden=false;
      notify('Leyendo audio en este equipo…');refresh();
      try{
        const track=await readVoice(file);
        if(loading[i]!==job)return;
        tracks[i]=track;
        if(+duration.value<minimum()){
          duration.value=minimum();change();
        }else notify('Voz cargada · '+track.track.duration.toFixed(2)+' s');
      }catch(error){
        if(loading[i]!==job)return;
        clearTrack(i);notify(error.message);
      }finally{
        if(loading[i]===job)loading[i]=undefined;
        refresh();
      }
    };
  }
  el('[data-script-apply]').onclick=()=>{
    if(!previous||fields.disabled||loading.some(Boolean))return;
    const lines=boxes.map(box=>box.value.trim());
    const seconds=Number(duration.value);
    if(!(seconds>=3&&seconds<=18))return notify('Elige una duración de entre 3 y 18 segundos.');
    if(seconds<minimum())return notify('Las grabaciones necesitan al menos '+minimum()+' segundos en total.');
    if(lines.some(Boolean)&&lines.some(line=>!line||line.length>88||/[<>\x00-\x1f]/.test(line)))
      return notify('Escribe dos frases de hasta 88 caracteres sin < ni >, o deja ambas vacías.');
    const dialogue={actors:previous.dialogue.actors,seconds};
    if(lines.every(Boolean))dialogue.lines=lines;
    dirty=false;
    apply(dialogue);
  };

  function sync(args,precise,blocked){
    const dialog=args?.dialogue;
    root.hidden=!dialog;
    fields.disabled=blocked;
    if(!dialog||previous?.actors!==args.actors||
        previous?.dialogue.actors.some((i,j)=>i!==dialog.actors[j])){
      indices.forEach(clearTrack);
      root.open=false;
      burn.checked=true;
    }
    if(!dialog){previous=undefined;dirty=false;return {};}
    if(dialog!==previous?.dialogue||previous?.actors!==args.actors){
      for(const i of indices){
        const person=args.actors[dialog.actors[i]];
        el('[data-speaker="'+i+'"]').textContent=(i?'B · ':'A · ')+(person.name||'Personaje '+(dialog.actors[i]+1));
        boxes[i].value=dialog.lines?.[i]??'';
      }
      duration.value=dialog.seconds??6;
      dirty=false;
    }
    previous=args;
    titles.hidden=!precise||!dialog.lines;
    for(const field of root.querySelectorAll('[data-sound]'))field.hidden=!precise||!supported;
    root.querySelector('summary').textContent=precise&&supported?'Guion y voces':'Guion';
    hint.textContent=precise&&supported?
      'Cada voz ocupa medio vídeo. Máximo 6 MB y 9 s. El audio queda en esta sesión y en el vídeo. El plano y el GLB se guardan sin sonido.':
      precise?'Este navegador admite subtítulos. La pista de voz requiere un codificador de audio compatible.':
      'La grabación en tiempo real solo incluye la imagen de la escena.';
    return {waiting:dirty||loading.some(Boolean),hasVoices:tracks.some(Boolean)};
  }
  function caption(t){
    const {dialogue}=previous??{};
    const index=t>=.5?1:0;
    const line=dialogue?.lines?.[index];
    label.hidden=!line||t===undefined;
    if(!label.hidden&&label.textContent!==line)label.textContent=line;
    if(label.hidden)label.textContent='';
  }
  const take=actor=>({...voiceTake(actor,tracks),lines:burn.checked?previous?.dialogue.lines:undefined});
  return {sync,take,caption};
}

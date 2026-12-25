import { scriptControls, mountScript } from './film-script.js';
import { downloadPlan } from '../retro/plan-file.js';
import { previewSound } from '../retro/film-voice.js';
import { state } from '../shared/state.js';
import { playAnimation, stopAnimation } from '../animation/animation.js';
import { on } from '../../event-bus.js';
import { downloadVideo } from '../viewport/video-frames.js';
import { videoSupported } from '../viewport/video-webm.js';
import { screenOptions } from '../viewport/console-screen.js';
import { editScreen } from '../viewport/scene-settings.js';
import { renderFilm, filmOptions } from '../retro/film.js';
import { inEnglish } from '../shared/english.js';

export const conversationControls=`
  <section class="ai-dialogue" aria-label="Rodaje" hidden>
    <div><strong>Conversación</strong><span data-dialogue-time></span></div>
    <button type="button" data-dialogue-toggle></button>
    <button type="button" data-film-plan title="Guarda el diseño y las frases en JSON, sin las voces">Descargar plano</button>
    <button type="button" data-dialogue-play aria-pressed="false">Reproducir</button>
    <button type="button" data-dialogue-save>Grabar vídeo</button>
    <div data-film-controls hidden>
      <label>Vídeo
        <select data-film-format aria-label="Formato del vídeo">
          <option value="landscape">16:9 · Horizontal</option>
          <option value="portrait">9:16 · Vertical</option>
          <option value="classic">4:3 · Clásico</option>
        </select>
      </label>
      <label>Montaje
        <select data-film-edit aria-label="Montaje del vídeo">
          <option value="cut">Tres planos</option>
          <option value="place">Lugar y diálogo</option>
          <option value="single">Plano elegido</option>
        </select>
      </label>
      <label>Pantalla
        <select data-film-screen aria-label="Pantalla del visor y del vídeo">${screenOptions}</select>
      </label>
    </div>
    ${scriptControls}
    <p data-dialogue-note role="status"></p>
  </section>`;

const group=()=>state.userObjects?.children.find(g=>g.userData.retroDialogue);
const shots=['duo','first','second'];
const realtime='Grabación en tiempo real del plano visible.';
const format=()=>['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm','video/mp4']
  .find(mime=>globalThis.MediaRecorder?.isTypeSupported?.(mime));

function download(blob){
  downloadVideo(blob,'retrovisor-dialogo');
  return 'Vídeo preparado · '+(blob.size/1e6).toFixed(1)+' MB';
}

export function mountConversation(el,switchPlan){
  const root=el('.ai-dialogue'),toggle=el('[data-dialogue-toggle]');
  const play=el('[data-dialogue-play]'),save=el('[data-dialogue-save]');
  const note=el('[data-dialogue-note]'),time=el('[data-dialogue-time]');
  const planFile=el('[data-film-plan]');
  planFile.onclick=()=>{
    if(!current||!ready||root.hidden||planFile.disabled)return;
    try{
      downloadPlan({command:current.command,args:current.args});
      note.textContent='Plano guardado sin voces. Para retomarlo, usa «Abrir plano JSON».';
    }catch(error){note.textContent=error.message;}
  };
  const formatField=el('[data-film-format]'),edit=el('[data-film-edit]');
  const fields=el('[data-film-controls]'),screen=el('[data-film-screen]');
  screen.onchange=()=>editScreen(screen.value);
  on('scene:screen',value=>{screen.value=value;});
  let current,active,recording,ready=false,precise=false;
  let silence,playhead,playingClip;
  const script=mountScript(el,{
    stop,notify:text=>{note.textContent=text;},
    refresh:()=>{if(current)update(current,ready);},
    apply:dialogue=>{
      stop();
      switchPlan({...current,args:{...current.args,dialogue}},'script');
    },
  });
  videoSupported(filmOptions('landscape',6)).then(ok=>{
    precise=ok;
    // The note can be showing in English.
    if(ok&&[realtime,inEnglish(realtime)].includes(note.textContent))note.textContent='';
    if(current)update(current,ready);
  });

  function reset(){
    cancelAnimationFrame(playhead);
    silence?.();silence=undefined;
    script.caption();
    if(active&&state.animationMixer?.getRoot()===active&&state.animationSourceClip===playingClip)stopAnimation();
    active=undefined;playingClip=undefined;
    play.textContent='Reproducir';
    play.setAttribute('aria-pressed','false');
  }
  function stop(){
    recording?.cancel();
    reset();
  }
  function start(){
    const actor=group();
    if(!actor||!ready||root.hidden)return;
    try{
      const {clip,samples}=script.take(actor);
      playAnimation(actor,0,clip);
      active=actor;playingClip=clip;
      silence=previewSound(samples);
      script.caption(0);
      const sync=()=>{
        if(!active||!state.animationPlaying||state.animationSourceClip!==clip){reset();return;}
        script.caption(state.animationAction.time/clip.duration);
        playhead=requestAnimationFrame(sync);
      };
      playhead=requestAnimationFrame(sync);
    }catch{reset();note.textContent='No se ha podido reproducir la toma con sonido.';return;}
    play.textContent='Detener';
    play.setAttribute('aria-pressed','true');
    return actor;
  }
  function update(plan,enabled){
    const args=plan?.command==='compose_set'?plan.args:null;
    const pair=args?.actors?.slice(0,2);
    const available=pair?.length===2&&pair.every(a=>!a.targets&&!(a.repeat>1))&&
      Math.hypot(pair[0].x-pair[1].x,pair[0].z-pair[1].z)>=.5;
    if(current!==plan||!enabled||active&&active!==group())stop();
    ready=enabled;
    root.hidden=!args||(!available&&!args.dialogue);
    if(current!==plan)note.textContent='';
    current=plan;
    const {hasVoices,waiting}=script.sync(args,precise,!enabled||!!recording);
    if(root.hidden)return;
    const dialog=args.dialogue;
    const video=precise||!!format()&&!!state.renderer?.domElement?.captureStream;
    fields.hidden=!precise||!dialog;
    screen.value=state.stage?.consoleScreen??'native';
    screen.disabled=formatField.disabled=edit.disabled=!enabled||!!recording;
    time.textContent=dialog?((dialog.seconds??6)+' s · '+(hasVoices?'Con audio':dialog.lines?'Guion · Sin audio':'Sin audio')):'2 personajes · 0 tokens';
    play.hidden=save.hidden=!dialog;
    toggle.disabled=!enabled||!!recording;
    planFile.disabled=play.disabled=toggle.disabled||!!waiting;
    save.disabled=!enabled||!video||!!waiting;
    save.textContent=recording?'Cancelar vídeo':'Grabar vídeo';
    toggle.textContent=dialog?'Quitar diálogo':'Animar conversación';
    if(dialog&&!video)note.textContent='El navegador permite reproducir la escena pero no grabarla.';
    else if(dialog&&!recording&&!note.textContent)note.textContent=precise?
      'WebM · 24 fps · Se genera en este equipo.':realtime;
  }
  toggle.onclick=()=>{
    if(!ready||root.hidden||recording)return;
    stop();
    const args={...current.args};
    if(args.dialogue){
      delete args.dialogue;
      if(shots.includes(args.framing))args.framing='cast';
    }else{
      args.dialogue={actors:[0,1]};
      args.framing='duo';
    }
    switchPlan({...current,args},args.dialogue?'duo':'cast');
  };
  play.onclick=()=>active?reset():start();

  async function film(){
    const actor=group();
    if(!ready||root.hidden||!actor||!current.args.dialogue)return;
    reset();
    const controller=new AbortController();
    const planned=current;
    const job={actor,cancel:()=>controller.abort()};
    recording=job;
    update(current,ready);
    try{
      const progress=(i,n)=>{note.textContent='Generando vídeo · '+i+' / '+n+' fotogramas';};
      const blob=await renderFilm({actor,args:current.args,edit:edit.value,
        format:formatField.value,signal:controller.signal,progress,...script.take(actor)});
      controller.signal.throwIfAborted();
      note.textContent=download(blob);
    }catch{
      if(current!==planned)return;
      if(controller.signal.aborted)note.textContent='Grabación cancelada.';
      else if(script.sync(current?.args,precise,true).hasVoices||current?.args?.dialogue?.lines){
        note.textContent='No se pudo completar el vídeo. Puedes reintentarlo o revisar el audio y el guion.';
      }else{
        precise=false;
        note.textContent='El codificador no completó la toma. Prueba la grabación en tiempo real.';
      }
    }finally{
      if(recording===job){recording=undefined;update(current,ready);}
    }
  }

  // Capture the WebGL canvas only, with no microphone, screen capture,
  // editor chrome or network request. On a replacement or cancellation,
  // discard the incomplete video and release every capture track.
  save.onclick=()=>{
    if(recording){stop();return;}
    if(precise){void film();return;}
    const mimeType=format(),canvas=state.renderer?.domElement;
    if(!ready||root.hidden||!mimeType||!canvas?.captureStream)return;
    const chunks=[];
    const actor=start();
    if(!actor)return;
    let stream,recorder,timer,cancelled=false;
    const release=()=>{
      clearTimeout(timer);
      stream?.getTracks().forEach(track=>track.stop());
      if(recording?.cancel===cancel){
        recording=undefined;
        reset();
        update(current,ready);
      }
    };
    const cancel=()=>{
      cancelled=true;
      note.textContent='Grabación cancelada.';
      if(recorder?.state==='recording')recorder.stop();
      release();
    };
    recording={cancel};
    try {
      stream=canvas.captureStream(30);
      recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:6500000});
      recorder.ondataavailable=event=>{if(!cancelled&&event.data?.size)chunks.push(event.data);};
      recorder.onerror=()=>{cancel();note.textContent='No se ha podido grabar este vídeo.';};
      recorder.onstop=()=>{
        if(cancelled)return;
        release();
        if(!chunks.length){note.textContent='El navegador no ha producido fotogramas.';return;}
        const blob=new Blob(chunks,{type:mimeType});
        note.textContent=download(blob);
      };
      recorder.start();
      note.textContent='Grabando una vuelta. Mantén la pestaña visible.';
      timer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop();},actor.userData.animationClips[0].duration*1000);
      update(current,ready);
    }catch{cancel();note.textContent='No se puede grabar en este navegador.';}
  };
  on('scene:objects-changed',()=>{
    const playing=recording?.actor??active;
    if(playing&&playing!==group())stop();
  });
  document.addEventListener('visibilitychange',()=>{if((recording||active)&&document.hidden)stop();});
  return update;
}

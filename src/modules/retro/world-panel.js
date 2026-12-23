import { consoleEra, isGameArt } from '../shared/game-art.js';
import { effectiveLook, realms, setRealm, worldDefaults } from './realms.js';
import { applyMood, worldMoods } from './world-moods.js';
import { worldField, horizonNames } from './world-spec.js';

const labels={
  ...Object.fromEntries(Object.entries(realms).map(([k,t])=>[k,t.title])),
  ...horizonNames,n64:'Nintendo 64',dreamcast:'Dreamcast',psx:'PS1 · PSX',ps2:'PS2 · Pintado',ps2plus:'PS2+ · Ilustrado',ps3:'PS3 · Materiales PBR',mist:'Bruma baja',blood:'Luna de sangre',
  garnet:'Granate',lagoon:'Laguna',soot:'Hollín',iris:'Iris',
  cel:'Anime',ink:'Tinta',wash:'Gouache',noir:'Novela negra',gold:'Oro',neon:'Neón',meadow:'Pradera',copper:'Cobre',coast:'Costa',moon:'Luna',jade:'Jade',rose:'Rosa',ash:'Ceniza',
  clear:'Despejado',stars:'Estrellas',rain:'Lluvia',snow:'Nieve',dust:'Polvo',fireflies:'Luciérnagas',petals:'Pétalos',aurora:'Aurora',embers:'Ascuas',
  rings:'Planeta con anillos',moons:'Lunas gemelas',eclipse:'Eclipse',
  left:'Izquierda',right:'Derecha',hidden:'Oculto',
};
const fieldNames={theme:'Ambientación',art:'Dibujo',palette:'Paleta',horizon:'Horizonte',weather:'Atmósfera',orbit:'Astro',sun:'Posición del astro'};

export function mountWorld(root,parse,write,message){
  root.innerHTML=`
    <summary>Ambiente <span></span></summary>
    <label class="ai-part">Combinación de luz y ambiente<select name="mood"></select></label>
    <div class="ai-palettes" role="group" aria-label="Paleta del mundo"></div>
    <div class="ai-choices"></div>
    <label class="ai-mist">Niebla <output></output><input name="mist" type="range" min="0" max="100" step="1"></label>
    <label class="ai-reflect" hidden><input name="reflect" type="checkbox">Reflejar la escena en el suelo</label>
    <div class="ai-atmos-actions"><button type="button" data-plain>Sin ambiente</button><button type="button" data-revert>Restaurar ambiente</button></div>
    <p>Usa «Aplicar en local» para ver los cambios. El cielo y el clima se conservan en el proyecto de Retrovisor.</p>`;
  const palettes=root.querySelector('.ai-palettes'),menu=root.querySelector('.ai-choices');
  const mood=root.querySelector('[name=mood]');
  const light=root.closest('.ai-plan').querySelector('[name=light]');
  mood.add(new Option('A medida',''));
  for(const [key,entry] of Object.entries(worldMoods))mood.add(new Option(entry.name,key));
  mood.onchange=()=>{if(mood.value)change('mood',mood.value);};
  const consoleField=root.closest('.ai-plan').querySelector('[name=era]');
  let original,originalTime,originalEra,isSolo;
  for(const name of worldField.properties.palette.enum){
    const button=document.createElement('button');
    button.type='button';
    button.dataset.palette=name;
    button.textContent=labels[name];
    button.onclick=()=>change('palette',name);
    palettes.append(button);
  }
  for(const name of ['theme','art','horizon','weather','orbit','sun']){
    const label=document.createElement('label');
    label.textContent=fieldNames[name];
    const select=document.createElement('select');
    select.name='world-'+name;
    select.dataset.world=name;
    select.add(new Option(name==='art'?'Realista':name==='orbit'?'Automático':'Auto',''));
    for(const key of worldField.properties[name].enum)select.add(new Option(labels[key],key));
    select.onchange=()=>change(name,select.value);
    label.append(select);menu.append(label);
  }
  const reflect=root.querySelector('[name=reflect]');
  reflect.onchange=()=>change('reflect',reflect.checked?'':false);
  const mist=root.querySelector('[name=mist]'),summary=root.querySelector('summary span');
  const off=root.querySelector('[data-plain]'),back=root.querySelector('[data-revert]');
  const percent=()=>{root.querySelector('output').value=mist.value+' %';};
  mist.oninput=percent;
  mist.onchange=()=>change('haze',Number(mist.value)/100);
  off.onclick=()=>change('disable');
  back.onclick=()=>change('restore');

  function change(name,value){
    try{
      const args=parse();
      if(name==='restore'){
        if(original)args.world=structuredClone(original);
        else delete args.world;
        if(originalEra)args.era=originalEra;
        else delete args.era;
        if(originalTime)args.light=originalTime;
        else delete args.light;
      }else if(name==='mood'&&Object.hasOwn(worldMoods,value)){
        applyMood(args,value);
      }
      else if(name==='disable')delete args.world;
      else if(name==='theme'&&value)Object.assign(args,setRealm(args,value));
      else{
        const next={...args.world};
        if(value==='')delete next[name];
        else next[name]=value;
        if(name==='art'&&consoleEra(value))args.era=consoleEra(value);
        if(name==='orbit'&&value&&next.sun==='hidden')delete next.sun;
        if(!Object.keys(next).length)delete args.world;
        else args.world=next;
      }
      write(args);
      const look=effectiveLook(args,isSolo);
      light.value=look.light;
      if(consoleField)consoleField.value=isGameArt(args.world?.art)?args.world.art:look.era;
      sync(args,isSolo);
    }catch{message.textContent='Corrige primero el JSON del plano.';}
  }
  function sync(args,solo=false,part=false,reset=false,baseline=args){
    isSolo=solo;
    root.hidden=!solo&&part;
    if(reset){
      original=structuredClone(baseline.world);
      originalTime=baseline.light;
      originalEra=baseline.era;
      root.open=false;
    }
    const w=worldDefaults(args.world);
    mood.value=Object.entries(worldMoods).find(([,preset])=>preset.light===args.light&&preset.world.orbit===w?.orbit&&
      Object.entries(preset.world).every(([k,v])=>w?.[k]===v))?.[0]??'';
    summary.textContent=w?'· '+[w.theme,w.art,w.palette,w.horizon,w.weather,w.orbit].filter(k=>Object.hasOwn(labels,k)).map(k=>labels[k]).join(' · '):'· Añadir';
    if(summary.textContent==='· ')summary.textContent='· Auto';
    for(const el of palettes.children)el.setAttribute('aria-pressed',String(el.dataset.palette===w?.palette));
    for(const el of menu.querySelectorAll('select'))el.value=w?.[el.dataset.world]??'';
    const wet=w?.weather==='rain'&&['concrete','paving','ice','tile'].includes(args.ground??'concrete');
    const interior=args.items?.some(o=>!o.def&&o.kind==='room')||
      (args.ground==='tile'&&args.paths?.filter(p=>p.kind==='wall').length>=2);
    reflect.parentElement.hidden=solo||!w||(args.ground!=='water'&&!wet)||!!interior;
    reflect.checked=w?.reflect!==false;
    mist.value=String(Math.round((w?.haze??(w?.weather==='rain'?.56:.4))*100));
    percent();
    off.disabled=!w;
    back.disabled=originalTime===args.light&&originalEra===args.era&&JSON.stringify(original)===JSON.stringify(args.world);
  }
  return sync;
}

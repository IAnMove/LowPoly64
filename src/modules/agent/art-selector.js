import { direction, requestedShot } from './art-direction.js';
import { realms } from '../retro/realms.js';

export function artSelector(el,clearSource,changed,personal=false){
  const root=el('.ai-realm-brief'),theme=el('#ai-scene-theme');
  const body=el('#ai-actor-mode'),art=el('#ai-console'),hint=el('#ai-theme-hint');
  const settings=new Map();
  const draw=el('[data-geometry=draw]'),workshop=el('[data-geometry=workshop]');
  const technique=el('#ai-draw-technique');
  const store='retrovisor.ai.geometry';
  const params=new URLSearchParams(location.search);
  let free=params.get('libre')==='1';
  const methods=['sections','curves','relief','contour','anchors','paint'];
  let requested=params.get('trazo');
  if(!requested)try{requested=sessionStorage.getItem(store+'.technique');}catch{/* optional */}
  if(methods.includes(requested))technique.value=requested;
  else if(personal)technique.value='paint';
  // A local device opens on a blank brief. Respect explicit links to
  // recordings and the user's choice for the rest of the tab.
  const automatic=!params.has('libre')&&!['demo','reto','asset','trial'].some(key=>params.has(key));
  let manual;
  if(automatic)try{
    const previous=sessionStorage.getItem(store);
    if(previous==='draw'||previous==='workshop')manual=previous==='draw';
  }catch{/* The page still works in private mode. */}
  // New scenes open in the director. An explicit choice of how to draw
  // stays in force across profiles, including on local devices.
  function preference(profile){
    return manual??(profile!=='set'&&personal);
  }
  function select(next,remember=false){
    const was=free;
    free=next;
    if(remember){
      manual=free;
      try{sessionStorage.setItem(store,free?'draw':'workshop');}catch{/* tab only */}
      if(params.has('libre')){
        const url=new URL(location.href);
        url.searchParams.set('libre',free?'1':'0');
        history.replaceState(history.state,'',url);
      }
    }
    if(free!==was){clearSource();changed();}
  }
  draw.onclick=()=>select(true,true);
  workshop.onclick=()=>select(false,true);
  let mode;
  const options=()=>({body:body.value,art:art.value,free,technique:technique.value});
  const visible=(field,shown)=>{
    field.hidden=!shown;
    field.labels[0].hidden=!shown;
  };
  const themeId=()=>!free&&(mode==='set'||mode==='actor'&&body.value!=='parts')?theme.value:'';
  function refresh(){
    const {human,fantasy,art:look,theme:key}=direction(mode,el('#ai-brief').value,themeId(),options());
    const set=mode==='set';
    workshop.textContent=set?'Escena dirigida':mode==='actor'?'Cuerpo y piezas':'Taller y catálogo';
    if(!root.hidden){
      const cover=el('.ai-cover p');
      cover.textContent=free?'El modelo dibuja la geometría · Sin plantillas':
        human?'Cuerpo ajustable · Rasgos, ropa y accesorios hechos por piezas':
        set?'Escena 3D · Objetos inventados, reparto y cámara':
        'Taller y catálogo · Piezas y componentes';
      const prompt=el('#ai-brief');
      if(free)prompt.placeholder=mode==='actor'?'Una exploradora alada a punto de saltar, una rodilla alta y la capa al viento…':
        set?'Un astillero al borde de un glaciar, con un barco varado y una pasarela rota…':
        'Una lámpara plegable de cobre con un reflector en forma de hoja…';
      else if(set)prompt.placeholder='Dos personas conversan en un taller de relojes al anochecer, estilo PSX…';
    }
    draw.setAttribute('aria-pressed',String(free));
    workshop.setAttribute('aria-pressed',String(!free));
    el('.ai-studio').classList.toggle('is-drawing',free);
    visible(technique,free);
    visible(body,!free&&mode==='actor');
    visible(theme,!free&&(set||human));
    const kind=mode==='actor'?(human?'Humano editable':'Por piezas'):'';
    const name=({psx:'PSX',n64:'N64',dreamcast:'Dreamcast',ps2:'PS2',ps2plus:'PS2+',ps3:'PS3'})[look]??'';
    const detail=realms[key]?.hint??(fantasy?'El modelo elegirá la paleta.':set?
      'Indica quién sale, qué hace y dónde.':
      human?'Puedes variar la cara, el pelo y la ropa.':'Piezas libres para cualquier silueta.');
    root.dataset.selected=key??'';
    const effect=look==='ps3'?'Relieve, metal y reflejos en el GLB.':look==='ps2plus'?
      'Curvas más suaves y sombras pintadas.':'';
    const method={
      anchors:'El modelo decide los puntos de apoyo y los comparte entre piezas.',
      sections:'El modelo define el volumen por cortes y dibuja cada detalle.',
      contour:'El modelo dibuja el borde y elige cuánto se abomba la superficie.',
      curves:'El modelo traza contornos y curvas de grosor variable.',
      relief:'El modelo dibuja sobre las superficies y elige sus materiales.',
      paint:'El modelo pinta orlas, siluetas y líneas sobre las piezas que dibuja.',
    }[technique.value];
    hint.textContent=free ? name+' · '+method :
      [kind,name,effect||detail].filter(Boolean).join(' · ');
  }
  for(const field of [theme,art,body,technique])field.onchange=()=>{
    if(field===technique){
      try{sessionStorage.setItem(store+'.technique',field.value);}catch{/* optional */}
      if(params.has('trazo')){
        const url=new URL(location.href);
        url.searchParams.set('trazo',field.value);
        history.replaceState(history.state,'',url);
      }
    }
    clearSource();refresh();
    settings.set(mode,{theme:theme.value,art:art.value,body:body.value});
  };
  return {
    options,themeId,select,
    update(profile,show,ready){
      root.hidden=!show;
      if(profile!==mode){
        mode=profile;
        if(automatic)free=preference(mode);
        const state=settings.get(mode);
        theme.value=state?.theme??'';
        body.value=state?.body??'';
        art.value=state?.art??'';
      }
      draw.disabled=workshop.disabled=technique.disabled=theme.disabled=body.disabled=art.disabled=!ready;
      refresh();
    },
    // Preserve the request's intent if the first response needs a manual
    // repair. A pasted JSON plan stays literal unless the user pinned a look.
    request(brief,paste){
      const request=direction(mode,paste?'':brief,themeId(),options());
      return {
        requested:request.theme,
        shot:!paste&&request.human?requestedShot(brief):undefined,
        finish:paste&&!free&&!art.value&&!request.theme?undefined:request.art,
      };
    },
    example(profile){
      const key=profile==='set'||body.value==='portrait'?themeId():undefined;
      return {theme:key,finish:art.value||(key?(profile==='set'?'psx':'ps2'):undefined)};
    },
  };
}

import { consoleEra, gameLooks, classicLooks } from '../shared/game-art.js';
import { horizonNames } from '../retro/world-spec.js';
import { realms, realmNames, setRealm } from '../retro/realms.js';
import { workshopProgram } from '../objects/finish-program.js';
import { FINISHES } from '../objects/object-schema.js';

// The labels are UI-only. The responses are lazy-loaded on request and
// never included in the instructions sent to a model.
export const shotTrials={
  set:{watch:'Parque Norte · Guion PSX',platform:'Agentes en el andén · PSX',glassworks:'Taller de vidrio · N64',
    beacon:'El faro · Dreamcast · 2 peticiones',brigade:'Bomberos · Otra toma PSX'},
  actor:{diver:'Buceadora · Dreamcast'},
};
export const realmTrials={abbey:'Abadía en ruinas',apothecary:'Botica nocturna',shrine:'Santuario del lago',scribe:'La escriba',ferryman:'El barquero'};
export const stageTrials={market:'Flores malditas · PS2'};
export const sceneTrials={...realmTrials,...stageTrials};
export const portraitTrials={queen:'Reina exiliada · PS2',cartographer:'Cartógrafa · PS2',keeper:'Barquero · PS2',
  ysolde:'Ysolde · PS2',marsh:'Custodio del pantano · PS2'};
export const shotNames={portrait:'Retrato',bust:'Medio',full:'Entero'};
const frames={plan:'Inicial',wide:'Conjunto',cast:'Reparto',duo:'Diálogo',first:'Plano A',second:'Plano B'};
export function withShot(plan,shot){
  if(plan.command==='compose_set'){
    if(!Object.hasOwn(frames,shot)||(plan.args.framing??'plan')===shot||
      shot==='cast'&&!plan.args.actors?.length||
      ['duo','first','second'].includes(shot)&&!plan.args.dialogue)return plan;
    const args={...plan.args};
    if(shot==='plan')delete args.framing;
    else args.framing=shot;
    return {...plan,args};
  }
  if(plan.command!=='design_actor'||!Object.hasOwn(shotNames,shot)||(plan.args.shot??'bust')===shot)return plan;
  return {...plan,args:{...plan.args,shot}};
}
export const shotPicker='<div class="ai-shots" role="group" aria-label="Encuadre del personaje" hidden>'+
  Object.entries(shotNames).map(([id,title])=>'<button type="button" data-actor-shot="'+id+'" aria-pressed="false">'+title+'</button>').join('')+
  Object.entries(frames).map(([id,title])=>'<button type="button" data-scene-shot="'+id+'" aria-pressed="false" hidden>'+title+'</button>').join('')+
  '</div>';
export const paintTrials={fox:'actor',explorer:'actor',stall:'set',harbor:'set',camera:'object',camper:'object'};
export const surfaceLabels={script:'Guion del diálogo',...shotNames,...frames,...horizonNames,...Object.fromEntries(realmNames.map(k=>[k,realms[k].title])),original:'Ambiente inicial',footing:'Apoyo en el suelo',posts:'Postes para piezas elevadas',
  raw:'Antes del ajuste',rawBare:'Antes del ajuste y sin tinta',bare:'Sin tinta',fitted:'Con ajustes',detail:'Gráficos locales',plain:'Liso',psx:'PSX',n64:'N64',dreamcast:'Dreamcast',ps2:'PS2',ps2plus:'PS2+',ps3:'PS3',story:'Fábula',worn:'Pátina',
  natural:'Natural',cel:'Anime',ink:'Cómic',wash:'Aguada',noir:'Noir'};
export const staged=plan=>['compose_set','design_actor'].includes(plan?.command);
const sceneLooks=[...classicLooks,'natural','ps2',...gameLooks,'cel','ink','wash','noir'];
const hints={
  natural:'Texturas naturales de la consola elegida',
  cel:'Sombras en planos de color y personajes de anime',
  ink:'Contornos y tramas de cómic',
  wash:'Colores de gouache y pinceladas suaves',
  noir:'Grabado azul noche con luces marfil y toques de rojo',
  plain:'Colores originales sin texturas automáticas',
  psx:'Píxeles nítidos, sombras de contacto y luces pintadas',
  n64:'Paleta de cartucho, colores suaves y texturas filtradas',
  dreamcast:'Texturas limpias, luces satinadas y sombras de color',
  ps2:'Pelo en mechones, rostros pintados, mapas detallados y luz suave',
  ps2plus:'Curvas suaves, pintura con más detalle y luces cálidas',
  ps3:'Más geometría, materiales con relieve y reflejos según la superficie',
  story:'Colores vivos, sombras violeta y reflejos dorados',
  worn:'Tonos apagados, cantos gastados y arañazos',
};

const finishButtons=(choices,action)=>choices.map(id=>
  '<button type="button" data-'+action+'="'+id+'" title="'+hints[id]+'" aria-pressed="false" hidden>'+
  '<i aria-hidden="true"></i>'+surfaceLabels[id]+'</button>').join('');
export const finishPicker='<div class="ai-finishes" role="group" aria-label="Acabado del modelo" hidden>'+
  '<div>Acabado <span>En tu equipo · 0 tokens</span></div>'+
  finishButtons([...classicLooks,'ps2',...gameLooks,'plain','story','worn'],'finish')+finishButtons(sceneLooks,'look')+'</div>';

export const realmPicker='<div class="ai-realms" role="group" aria-label="Ambientación local" hidden>'+
  '<div>Ambientación <button type="button" data-restore-world>Recuperar inicial</button></div>'+
  realmNames.map(key=>'<button type="button" data-realm="'+key+'" title="'+realms[key].hint+'" aria-pressed="false">'+
    '<i aria-hidden="true"></i>'+realms[key].title+'</button>').join('')+
  '<label>Fondo <select data-scenery><option value="" disabled>Automático</option>'+
  Object.entries(horizonNames).map(([id,title])=>'<option value="'+id+'">'+title+'</option>').join('')+
  '</select></label></div>';

export function withHorizon(plan,horizon) {
  if(!staged(plan)||!Object.hasOwn(horizonNames,horizon))return plan;
  const {args}=plan;
  return {...plan,args:{...args,world:{...args.world,horizon}}};
}

export const realmPrompt='<div class="ai-realm-brief" hidden>'+
  '<div class="ai-geometry" role="group" aria-label="Origen de la geometría">'+
    '<button type="button" data-geometry="draw" aria-pressed="false">Desde cero</button>'+
    '<button type="button" data-geometry="workshop" aria-pressed="true">Taller y catálogo</button>'+
  '</div>'+
  '<label for="ai-draw-technique" hidden>Técnica</label><select id="ai-draw-technique" hidden aria-describedby="ai-theme-hint">'+
    '<option value="sections">Volumen por secciones</option><option value="curves">Curvas y siluetas</option>'+
    '<option value="relief">Relieves y materiales</option><option value="contour">Contorno con volumen</option>'+
    '<option value="anchors">Puntos de apoyo</option><option value="paint">Tinta y volumen</option></select>'+
  '<label for="ai-actor-mode">Construcción</label><select id="ai-actor-mode">'+
    '<option value="">Según tu idea</option><option value="portrait">Humano editable</option><option value="parts">Por piezas</option></select>'+
  '<label for="ai-console">Gráficos</label><select id="ai-console" aria-describedby="ai-theme-hint">'+
    '<option value="">Según tu idea</option><option value="psx">PS1 · PSX</option><option value="n64">Nintendo 64</option>'+
    '<option value="dreamcast">Dreamcast</option><option value="ps2">PS2 · Pintado</option>'+
    '<option value="ps2plus">PS2+ · Ilustrado</option><option value="ps3">PS3 · Materiales PBR</option></select>'+
  '<label for="ai-scene-theme">Ambientación</label><select id="ai-scene-theme" aria-describedby="ai-theme-hint">'+
    '<option value="">Según tu idea</option>'+
    realmNames.map(key=>'<option value="'+key+'">'+realms[key].title+(key==='gothic'?' · Dark fantasy':'')+'</option>').join('')+
  '</select><span id="ai-theme-hint"></span></div>';

// Local relighting keeps the editable plan, explicit prop colours and active
// print process. Restoring the baseline must also restore absent fields.
export function withRealm(plan,key,initial){
  if(!staged(plan))return plan;
  if(Object.hasOwn(realms,key))return {...plan,args:setRealm(plan.args,key)};
  if(key!=='original'||!initial)return plan;
  const args={...plan.args};
  for(const field of ['world','light']){
    if(initial[field]==null)delete args[field];
    else args[field]=initial[field];
  }
  return withFinish({...plan,args},plan.args.world?.art??'natural');
}

export function withFinish(plan,finish) {
  if (staged(plan) && sceneLooks.includes(finish)) {
    const era=consoleEra(finish);
    if ((plan.args.world?.art ?? 'natural')===finish&&(!era||plan.args.era===era))return plan;
    const args={...plan.args,world:{...plan.args.world}};
    if(era)args.era=era;
    if(finish==='natural') {
      delete args.world.art;
      if(!Object.keys(args.world).length) delete args.world;
    } else args.world.art=finish;
    return {...plan,args};
  }
  if (!plan.design || !FINISHES.includes(finish) || plan.design.finish===finish) return plan;
  // Keep the text the model authored separate from this local switch.
  return {...plan,design:{...plan.design,finish}};
}

export function initialFinish(plan,{trial,base,brief,override}={}) {
  if (base) {
    // When the revision only changes the layout, retain the art selected
    // locally. A new explicit scene style from a revision takes priority.
    if(staged(plan) && !plan.args.world?.art && base.command===plan.command)
      return withFinish(plan,base.args.world?.art);
    return withFinish(plan,base.design?.finish);
  }
  const allowed=staged(plan)?sceneLooks:FINISHES;
  if (allowed.includes(override)) return withFinish(plan,override);
  if (!plan.design || plan.design.finish) return plan;
  // Old recordings keep their original, byte-identical exports. New
  // assemblies use painted surfaces unless flat colors were requested.
  if (trial) return withFinish(plan,trial.finish);
  const smooth=/\b(?:sin texturas?|colores? (?:lisos?|planos?)|(?:no|without) textures?|untextured|flat colou?rs?)\b/i;
  return withFinish(plan,smooth.test(brief ?? '')?'plain':plan.free?'ps2plus':'psx');
}

export { workshopProgram };

export { editableWorkshop, workshopVector } from '../objects/editable-workshop.js';

import { horizonNames } from '../retro/world-spec.js';
import { realms, realmNames, setRealm } from '../retro/realms.js';
import { compileWorkshop } from '../objects/workshop.js';
import { FINISHES } from '../objects/object-schema.js';

export const realmTrials={abbey:'Abadía en ruinas',apothecary:'Botica nocturna',shrine:'Santuario del lago',scribe:'La escriba',ferryman:'El barquero'};
export const stageTrials={market:'Flores malditas · PS2'};
export const sceneTrials={...realmTrials,...stageTrials};
export const portraitTrials={queen:'Reina exiliada · PS2',cartographer:'Cartógrafa · PS2',keeper:'Barquero · PS2',
  ysolde:'Ysolde · PS2',marsh:'Custodio del pantano · PS2'};
export const shotNames={portrait:'Retrato',bust:'Medio',full:'Entero'};
const frames={plan:'Inicial',wide:'Conjunto',cast:'Reparto'};
export function withShot(plan,shot){
  if(plan.command==='compose_set'){
    if(!Object.hasOwn(frames,shot)||(plan.args.framing??'plan')===shot||
      shot==='cast'&&!plan.args.actors?.length)return plan;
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
export const surfaceLabels={...shotNames,...frames,...horizonNames,...Object.fromEntries(realmNames.map(k=>[k,realms[k].title])),original:'Ambiente inicial',footing:'Apoyo en el suelo',posts:'Postes para piezas elevadas',
  raw:'Antes del ajuste',fitted:'Con ajustes',detail:'Gráficos locales',plain:'Liso',psx:'PSX',ps2:'PS2',story:'Fábula',worn:'Pátina',
  natural:'Natural',cel:'Anime',ink:'Cómic',wash:'Aguada',noir:'Noir'};
export const staged=plan=>['compose_set','design_actor'].includes(plan?.command);
const sceneLooks=['natural','psx','ps2','cel','ink','wash','noir'];
const hints={
  natural:'Texturas naturales de la consola elegida',
  cel:'Sombras en planos de color y personajes de anime',
  ink:'Contornos y tramas de cómic',
  wash:'Colores de gouache y pinceladas suaves',
  noir:'Grabado azul noche con luces marfil y toques de rojo',
  plain:'Colores originales sin texturas automáticas',
  psx:'Píxeles nítidos, sombras de contacto y luces pintadas',
  ps2:'Pelo en mechones, rostros pintados, mapas detallados y luz suave',
  story:'Colores vivos, sombras violeta y reflejos dorados',
  worn:'Tonos apagados, cantos gastados y arañazos',
};

const finishButtons=(choices,action)=>choices.map(id=>
  '<button type="button" data-'+action+'="'+id+'" title="'+hints[id]+'" aria-pressed="false" hidden>'+
  '<i aria-hidden="true"></i>'+surfaceLabels[id]+'</button>').join('');
export const finishPicker='<div class="ai-finishes" role="group" aria-label="Acabado del modelo" hidden>'+
  '<div>Acabado <span>En tu equipo · 0 tokens</span></div>'+
  finishButtons(FINISHES,'finish')+finishButtons(sceneLooks,'look')+'</div>';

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
  '<label for="ai-actor-mode">Construcción</label><select id="ai-actor-mode">'+
    '<option value="">Según tu idea</option><option value="portrait">Humano editable</option><option value="parts">Por piezas</option></select>'+
  '<label for="ai-console">Gráficos</label><select id="ai-console" aria-describedby="ai-theme-hint">'+
    '<option value="">Según tu idea</option><option value="psx">PS1 · PSX</option><option value="ps2">PS2 · Pintado</option></select>'+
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
    const era=finish==='ps2'?'ps2':finish==='psx'?'ps1':undefined;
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
  return withFinish(plan,smooth.test(brief ?? '')?'plain':'psx');
}

// Added only to an editable copy. A visual revision sends neither the
// local pixel maps nor redundant finish instructions to the provider.
export function workshopProgram(program,finish) {
  if (!program || !FINISHES.includes(finish)) return program;
  const command='finish('+finish+')', pattern=/^([ \t]*)finish\([^()\n]*\)/gm;
  if (pattern.test(program)) return program.replace(pattern,'$1'+command);
  return command+'\n'+program;
}

// The workshop uses decimal literals. Very small displacements can appear
// as exponents after measuring a mesh in floating point.
const decimal=n=>String(n).replace(/^(-?)(\d)(?:\.(\d+))?e-(\d+)$/,
  (_,sign,head,tail='',exp)=>sign+'0.'+'0'.repeat(+exp-1)+head+tail);
const vec=v=>v.map(decimal).join(',');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// A geometric repair may have edited the JSON after the program was read.
// Freeze those measured positions only in the local copy. Preserve the
// unedited answer for comparisons and keep the provider request short.
export function editableWorkshop(program,design) {
  const local=workshopProgram(program,design?.finish);
  if(!local || !design?.origin || design.modules?.length) return local;
  try {
    const source=compileWorkshop(local);
    if(source.parts.length!==design.parts.length) return local;
    const lines=local.trimEnd().split(/\r?\n/);
    if(!equal(source.origin,design.origin)) lines.push('origin('+vec(design.origin)+')');
    for(const [i,p] of design.parts.entries()){
      const prior=source.parts[i];
      if(p.name!==prior.name)return local;
      const changes=[];
      for(const field of ['at','size']) if(p[field] && !equal(prior[field],p[field]))
        changes.push([field,field+'('+vec(p[field])+')']);
      if(p.path && prior.path && !equal(p.path,prior.path)) {
        const d=p.path[0].slice(0,3).map((v,k)=>v-prior.path[0][k]);
        changes.push(['move','move('+vec(d)+')']);
      }
      if(!changes.length)continue;
      // Replace the visible position in place. A second assignment at
      // the bottom would silently override the user's next edit.
      const k=lines.findIndex(line=>line.split('=')[0].trim()===p.name);
      if(k<0)return local;
      const [code,...comment]=lines[k].split('//');
      const calls=code.trimEnd().split('|');
      for(const [field,statement] of changes) {
        // A fitted sweep rounds every stop independently. A single move
        // cannot always reproduce those coordinates exactly.
        if(field==='move' && /=\s*sweep\(/.test(calls[0]) &&
            !calls.slice(1).some(c=>/^\s*(move|scale)\(/.test(c))) {
          calls[0]=calls[0].replace(/sweep\([^)]*\)/,'sweep('+vec(p.path.flat())+')');
          continue;
        }
        const at=field==='move'?-1:calls.findLastIndex(c=>c.trim().startsWith(field+'('));
        if(at>=0) calls[at]=' '+statement+' ';
        else calls.push(' '+statement);
      }
      lines[k]=calls.join('|').trimEnd()+(comment.length?' //'+comment.join('//'):'');
    }
    const next=lines.join('\n');
    if(next===local)return local;
    const check=compileWorkshop(next);
    return equal(check.parts,design.parts) && equal(check.origin,design.origin) ? next : local;
  } catch (issue) {
    // At the workshop limits, keep the short program and the exact JSON.
    if(issue.code!=='INVALID_OBJECT_RECIPE') throw issue;
    return local;
  }
}

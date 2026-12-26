import { gameLODPicker, gameFormat } from '../objects/game-download-control.js';
import { isGameArt } from '../shared/game-art.js';
import { editableWorkshop } from './direct-appearance.js';
import { Box3 } from 'three';
import { studioColors } from '../viewport/studio-background.js';
import { frameBounds } from '../viewport/scene-review.js';
import { editCamera, editLighting } from '../viewport/scene-settings.js';
import { evaluateStyleBudget, formatStyleBudgetWarning, styleBudget } from '../viewport/style-budget.js';
import { compileObject } from '../objects/object-design.js';
import { inspectDrawing } from '../objects/drawing-relief.js';
import { drawingAngles } from '../objects/drawing-preview.js';
import { drawingInspector } from './drawing-inspector.js';
import { decorate } from '../objects/object-detail.js';
import { state } from '../shared/state.js';
import { numberLocale } from '../shared/english.js';

// Append each generated print to the editable line it actually belongs to.
// The validated design is still the source of truth for replay and export.
function paintedProgram(program,changes){
  if(!program || !changes.length)return program;
  const byName=new Map(changes.map(c=>[c.piece,c.value]));
  return program.split(/\r?\n/).map(line=>{
    const p=byName.get(line.split('=')[0].trim());
    if(!p)return line;
    const comment=line.indexOf('//');
    const left=comment<0?line:line.slice(0,comment);
    return left.trimEnd()+' | print('+[p.pattern,p.face,p.seed].join(',')+')'+
      (comment<0?'':' '+line.slice(comment));
  }).join('\n');
}

export function objectVariants(plan,detailed=false) {
  const base=plan.variantRoot??plan;
  const keep=design=>plan.design.finish?{...design,finish:plan.design.finish}:design;
  const versions={fitted:keep(base.design)},programs={fitted:base.program};
  // The drawing keeps its own colours and effects. The workshop's
  // name-driven catalogue of prints belongs to the assisted route only.
  const local=base.free?{ok:false}:decorate(versions.fitted);
  if (base.original) {
    versions.raw=keep(base.original);
    programs.raw=base.originalProgram??base.program;
  }
  // Hide only the model's vector paint. Keep the original text as the
  // review source, and keep the two geometry choices independent.
  const inkCount=base.free ? base.design.parts.reduce((n,p)=>n+(p.marks?.length??0),0) : 0;
  if(inkCount){
    for(const [key,plain] of [['fitted','bare'],['raw','rawBare']]){
      if(!versions[key])continue;
      versions[plain]={...versions[key],parts:versions[key].parts.map(({marks,...part})=>part)};
      programs[plain]=programs[key].replace(/[ \t]*\|[ \t]*(?:border|oval|ink|fill)\([^)]*\)/g,'');
    }
  }
  const count=local.ok ? local.changes.length : 0;
  if(count){
    versions.detail=local.design;
    programs.detail=paintedProgram(base.program,local.changes);
  }
  // Historical recordings use "variant" for the provider's reasoning
  // level (e.g. low). Never use that field as a design version.
  const active=plan.localVariant??(detailed && count?'detail':'fitted');
  const select=id=>({...base,design:versions[id],program:programs[id],
    ...(id!=='fitted'?{variantRoot:base,localVariant:id}:{}),
    ...(id==='raw'||id==='rawBare'?{changes:[],warnings:[],centersXYZ:undefined,unattached:undefined}:{}),
    ...(base.free?{free:{...base.free,
      ...(id==='bare'||id==='rawBare'?{inkHidden:true}:{}),
      ...(id==='raw'||id==='rawBare'?{depths:[],contacts:[],reveals:[],
        edits:base.free.edits.slice(0,base.free.beforeFit),
        visibility:inspectDrawing(versions.raw,false)?.report,priorVisibility:undefined}:{})}}:{})});
  return {versions,count,inkCount,active,programs,select};
}

// Report measured contacts on the editable version, never on a different
// assembly. Added prints leave geometry unchanged.
function offerMounts(panel,warnings,edit) {
  const box=panel.querySelector('[data-loose]');
  const names=new Set(warnings.map(w=>w.part));
  box.hidden=!names.size;
  box.open=false;
  const list=box.querySelector('div');
  list.replaceChildren();
  if(box.hidden)return;
  box.querySelector('summary').textContent='Revisar el montaje · '+names.size+(names.size===1?' pieza':' piezas');
  for(const {part,code,near,count,offset} of warnings) {
    const gap=offset && Math.hypot(...offset);
    const cm=gap>0 ? ' (≈ '+Number((gap*100).toPrecision(2)).toLocaleString(numberLocale(),{maximumFractionDigits:3})+' cm)' : '';
    const reason={
      COINCIDENT:near?'Se superpone con '+near:'Geometría duplicada',
      ENCLOSED:near?'Oculta dentro de '+near:'Pieza oculta',
      COPLANAR_SKIN:near?'Comparte superficie con '+near:'Superficies superpuestas',
      BAND_EMBEDDED:'Banda hundida en la superficie',
      ROW_OUTSIDE:'Fila fuera del soporte',
      MESH_GAP:(near?'Separación respecto a '+near:'Separación')+cm,
      MOUNT_GAP:(near?'Sin contacto con '+near:'Sin contacto')+cm,
      DISCONNECTED:'Sin unión al conjunto',
    }[code]??'Revisar la unión';
    const button=document.createElement('button');
    button.type='button';
    button.title='Abrir '+part+' en el taller';
    const name=document.createElement('strong');
    name.textContent=part;
    button.append(name,' · '+reason+(count>1?' ×'+count:''));
    button.onclick=()=>edit(false,part);
    list.append(button);
  }
}

const loadObjectStudio = () => import('../objects/object-studio.js');
function prepareStudio() {
  // Start loading the local editor on interaction with the result. The
  // click handler retries if the connection to the dev server was lost.
  if (!navigator.connection?.saveData) void loadObjectStudio().catch(() => {});
}

export function offerObject(panel, plan, busy, onCompare, prepared, onVariant) {
  if (!plan) { panel.hidden = true; return; }
  panel.addEventListener('pointerenter',prepareStudio,{once:true});
  panel.addEventListener('focusin',prepareStudio,{once:true});
  const {changes=[],original,draft}=plan.variantRoot??plan;
  const {versions,count,inkCount,active,programs,select}=prepared ?? objectVariants(plan);
  panel.innerHTML = `
    <summary>${plan.free?'Desde cero · Ver trazos y piezas':plan.figure?'Personaje por piezas':'Objeto editable'} · 0 tokens</summary>
    <p data-result></p>
    <details data-drawing hidden>
      <summary></summary>
      <p></p>
      <section data-steps aria-label="Despiece del modelo"></section>
      <pre tabindex="0" aria-label="Dibujo original"></pre>
      <button type="button" data-save-strokes>Descargar trazos JSON</button>
    </details>
    <details data-loose hidden>
      <summary></summary>
      <p>Elige una pieza para verla en el taller. La escena se conserva.</p>
      <div></div>
    </details>
    <details data-style-budget hidden>
      <summary>Consejos para el estilo PSX</summary>
      <p></p>
    </details>
    <div class="ai-object-actions">
      <button type="button" data-edit>Editar en el taller</button>
      <button type="button" data-play>Probar movimiento</button>
      <button type="button" data-detail>Añadir gráficos</button>
      <button type="button" data-ink hidden>Quitar la tinta</button>
    </div>
    <div class="ai-object-actions">
      <button type="button" data-object-glb>Descargar GLB</button>
      <button type="button" data-json>Descargar JSON</button>
    </div>
    <div class="ai-object-actions">
      ${gameLODPicker()}
      <button type="button" data-object-game hidden title="Una malla por conjunto móvil, con texturas compartidas">GLB para juego</button>
    </div>
    <button type="button" data-compare hidden></button>
    <p data-note hidden></p>
    <details class="ai-source"><summary>Programa del objeto</summary>
      <textarea readonly spellcheck="false" aria-label="Programa del objeto"></textarea>
    </details>
    <div role="status"></div>`;
  if(plan.free){
    const {rows,strokes,points,mirrors,input,contacts,reveals,visibility,priorVisibility,edits}=plan.free;
    const source=panel.querySelector('[data-drawing]');
    source.hidden=false;
    source.querySelector('summary').textContent=strokes+(strokes===1?' trazo':' trazos')+' · '+mirrors+
      (mirrors===1?' reflejo':' reflejos')+' · 0 plantillas';
    source.querySelector('p').textContent='El dibujo define '+rows+' piezas, la paleta y '+points+
      ' puntos de control. Retrovisor genera las mallas y el acabado.'+
      (inkCount?' Hay '+inkCount+(inkCount===1?' marca de tinta.':' marcas de tinta.')+' La descarga de trazos conserva la pintura. El taller y el GLB usan la versión visible.':'')+
      (contacts.length||reveals.length||plan.free.depths?.length?' Puedes comparar el ajuste con el dibujo original.':'');
    if(visibility){
      const assessment=document.createElement('p');
      assessment.dataset.visibility='';
      const {hidden,partial}=visibility;
      assessment.textContent='Comprobación de '+visibility.views+' vistas '+
        (active==='raw'||active==='rawBare'?'del dibujo original. ':'del montaje. ')+
        (priorVisibility?'Piezas sin ver antes y después del ajuste · '+priorVisibility.hidden.length+' → '+hidden.length+'. ':'')+
        (hidden.length?'Sin ver · '+hidden.join(', ')+'. ':'')+
        (partial.length?'Apenas visibles · '+partial.join(', ')+'. ':'')+
        (visibility.oversize?.length?'Marcas más grandes que su soporte · '+
          visibility.oversize.map(item=>item.piece+' sobre '+item.on).join(', ')+'. ':'')+
        (visibility.obscuredFromFront?.length?'Casi ocultas de frente · '+visibility.obscuredFromFront.join(', ')+'. ':'')+
        'Se indica el nombre si alguna copia queda oculta. Puede estar dentro de otra a propósito.';
      if(plan.free.shot?.focus?.length){
        const labels={studio:'tres cuartos',angle:'tres cuartos',left:'desde la izquierda',high:'picado',highLeft:'picado desde la izquierda'};
        const {view,focus,front}=plan.free.shot;
        assessment.textContent+=' Encuadre inicial · '+labels[view]+'. Superficie proyectada visible estimada · '+
          focus.map(([name,pct])=>name+' '+pct+' %').join(', ')+'.';
        if(front?.length&&!['raw','rawBare'].includes(active))assessment.textContent+=
          ' Visibilidad de frente, del boceto al acabado · '+
          front.map(([name,a,b])=>name+' '+a+' % → '+b+' %').join(', ')+'.';
      }
      source.querySelector('pre').before(assessment);
    }
    if(edits.length){
      const list=document.createElement('ul');
      for(const entry of edits){
        const li=document.createElement('li');
        li.textContent=entry;
        list.append(li);
      }
      source.querySelector('pre').before(list);
    }
    source.querySelector('pre').textContent=JSON.stringify(input,null,2);
  }
  const compare = panel.querySelector('[data-compare]');
  const extra = panel.querySelector('[data-detail]');
  const ink=panel.querySelector('[data-ink]');
  const play = panel.querySelector('[data-play]');
  const note = panel.querySelector('[data-note]');
  const status = panel.querySelector('[role=status]');
  const budget = panel.querySelector('[data-style-budget]');
  const download=panel.querySelector('[data-object-glb]');
  const packed=panel.querySelector('[data-object-game]');
  const gameLOD=panel.querySelector('[data-game-lod]');
  const format=gameFormat(gameLOD,packed);
  let design, program, version;
  function show(next) {
    version=next;
    const raw=next==='raw'||next==='rawBare', detailed=next==='detail';
    const bare=next==='bare'||next==='rawBare';
    design=versions[next];
    program = editableWorkshop(programs[next],design);
    const { pieces, layout } = compileObject(design);
    const triangles = layout.reduce((sum,row) => sum + row.triangles,0);
    const adjustments=changes.length<=4 ? changes.join(', ') : changes.length+' piezas';
    panel.querySelector('[data-result]').textContent = design.name + ' · ' + pieces.length + ' piezas · ' + triangles + ' △' +
      (plan.assisted ? ' · '+plan.assisted+(plan.assisted===1?' ajuste aceptado':' ajustes aceptados')+' por Flash' : '') +
      (raw || !changes.length ? '' : ' · Ajustes de Retrovisor en ' + adjustments) +
      (detailed ? ' · '+count+' superficies con detalle local' : '')+
      (inkCount?(bare?' · Sin tinta':' · '+inkCount+(inkCount===1?' marca de tinta':' marcas de tinta')):'');
    if(!plan.free){
      const ids=[...new Set(design.parts.map(p=>p.use).filter(Boolean))];
      if(ids.length)panel.querySelector('[data-result]').append(' · Componentes reutilizados · '+ids.join(', '));
    }
    if(plan.free)drawingInspector(panel.querySelector('[data-drawing]'),design,plan.free,edit);
    offerMounts(panel,raw?[]:plan.warnings??[],edit);
    const target=styleBudget(design.finish);
    const evaluation=evaluateStyleBudget(state.userObjects,target);
    budget.querySelector('summary').textContent=target.id==='n64_character'?'Consejos para el estilo PSX':'Presupuesto del objeto';
    budget.hidden=evaluation.withinBudget;
    budget.querySelector('p').textContent=evaluation.warnings.map(w=>formatStyleBudgetWarning(w,'es')).join(' ');
    // Historical comparisons show the recorded lines verbatim. Hand
    // the workshop its own copy with the fitted positions baked in.
    const archive=draft && !detailed && !design.finish;
    panel.querySelector('.ai-source summary').textContent=archive?'Programa grabado':'Programa del objeto';
    panel.querySelector('textarea').value = archive ? programs[next] : program;
    play.hidden=!design.motion;
    gameLOD.hidden=packed.hidden=!isGameArt(design.finish);
    download.textContent=packed.hidden?'Descargar GLB':'GLB editable';
    ink.hidden=!inkCount;
    ink.textContent=bare?'Ver con tinta':'Quitar la tinta';
    ink.setAttribute('aria-pressed',String(bare));
    extra.hidden=!count || raw;
    extra.textContent=detailed ? 'Quitar gráficos' : 'Añadir gráficos';
    if (original) {
      compare.textContent = raw ? 'Ver con ajustes de Retrovisor' :
        plan.appliedOnInsert ? 'Ver antes del ajuste automático' : 'Ver la entrega original de Flash';
      compare.hidden=false;
    }
    if (original || count || inkCount) {
      note.textContent = (draft === 'first'
        ? 'El ajuste parte del primer borrador para conservar las ventanillas. '
        : plan.appliedOnInsert ? 'El editor recibió el montaje ajustado. ' : '') +
        'Cambiar de versión reemplaza la escena. Puedes deshacerlo.';
      note.hidden=false;
    }
    const label=detailed ? 'Detalle PSX local' : raw ? (plan.free?'Dibujo original':plan.appliedOnInsert ? 'Programa de Flash' : 'Entrega de Flash') : 'Ajuste local';
    onCompare?.(label,pieces.length);
  }
  show(active);
  async function change(next) {
    if (busy() || state.generationId || !versions[next]) return;
    if(onVariant && programs[next] && onVariant(select(next),next))return;
    ink.disabled=compare.disabled=extra.disabled=true;
    status.textContent = '';
    try {
      await replayObject({design:versions[next]},busy);
      show(next);
    } catch (error) { status.textContent=error.message; }
    finally { ink.disabled=compare.disabled=extra.disabled=false; }
  }
  compare.onclick=()=>change(({raw:'fitted',rawBare:'bare',bare:'rawBare'})[version]??'raw');
  ink.onclick=()=>change(({fitted:'bare',bare:'fitted',raw:'rawBare',rawBare:'raw'})[version]);
  extra.onclick = () => change(version==='detail' ? 'fitted' : 'detail');
  async function edit(autoplay,focusPart) {
    const snapshot=design;
    try {
      const {openObjectStudio} = await loadObjectStudio();
      if (!busy() && design===snapshot && status.isConnected && !panel.hidden)
        openObjectStudio({recipe:structuredClone(design),program,autoplay,focusPart});
    } catch (error) {
      if(status.isConnected)status.textContent='No se pudo abrir el taller. '+error.message;
    }
  }
  panel.querySelector('[data-edit]').onclick=()=>edit(false);
  play.onclick=()=>edit(true);
  async function exportObject(game) {
    const snapshot=structuredClone(design);
    const options=game?format():{};
    download.disabled=gameLOD.disabled=packed.disabled=true;
    status.textContent=options.archive?'Preparando los tres niveles…':'Preparando GLB…';
    try {
      const {downloadObjectGLB,gameExportMessage}=await import('../objects/download-object.js');
      const stats=await downloadObjectGLB(snapshot,options);
      status.textContent=game?gameExportMessage(stats):'GLB · '+stats.pieces+' piezas · '+stats.joints+' pivotes';
    } catch (problem) {
      status.textContent=problem.message;
    } finally {
      download.disabled=gameLOD.disabled=packed.disabled=false;
    }
  }
  download.onclick=()=>exportObject(false);
  packed.onclick=()=>exportObject(true);
  function saveJSON(filename,value){
    const link = document.createElement('a');
    link.download = filename;
    link.href = URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),1000);
  }
  panel.querySelector('[data-json]').onclick=()=>saveJSON('retrovisor-object.json',design);
  if(plan.free)panel.querySelector('[data-save-strokes]').onclick=()=>saveJSON('retrovisor-trazos.json',plan.free.input);
  panel.hidden = false;
  panel.open = true;
}

// Frame small props and faces without the editor's five-metre zoom floor.
// Lighting and camera are part of the same undo step as the assembly.
export const backdrop = () => {
  editLighting({
    reset:true,studio:true,...studioColors,ambient:'#faf7ff',ambient_intensity:1.08,
    sun:'#fff1df',sun_intensity:2.05,sun_position:[-4,7,5],bounce:.84,contact:.8,
    guides:false,fog:false,
  });
};
function presentObject(group, previousCamera, shot) {
  backdrop();
  const camera=state.camera.clone(false);
  camera.fov=34;
  camera.position.set(...(shot && Object.hasOwn(drawingAngles,shot.view)?drawingAngles[shot.view]:drawingAngles.studio));
  camera.lookAt(0,0,0);
  camera.updateProjectionMatrix();
  const view=previousCamera ?? frameBounds(camera,new Box3().setFromObject(group,true),1.12);
  if (view) editCamera(view);
}

// `ready` is the same object already built another way.
export async function replayObject(plan, busy = () => false, previousCamera, ready) {
  const { insertObjectRecipe, registerImportedGroup } = await import('../viewport/json-import.js');
  const { startSceneSession } = await import('./scene-session.js');
  if (busy()) throw Error('Termina la generación en curso antes de abrir el objeto.');
  const session = startSceneSession('new',plan.figure?'Personaje por piezas':'Objeto por piezas');
  try {
    const group = ready ?? insertObjectRecipe(plan.design,[0,0,0],{quiet:true});
    if (ready) registerImportedGroup(ready,ready.name,{quiet:true});
    presentObject(group,previousCamera,plan.free?.shot);
    if (!session.finish(true)) throw Error('No se pudo insertar el objeto.');
    return { pieces: group.children.length };
  } catch (error) {
    session.finish(false);
    throw error;
  }
}

import { editableWorkshop } from './direct-appearance.js';
import { Box3 } from 'three';
import { studioColors } from '../viewport/studio-background.js';
import { frameBounds } from '../viewport/scene-review.js';
import { editCamera, editLighting } from '../viewport/scene-settings.js';
import { evaluateStyleBudget, formatStyleBudgetWarning } from '../viewport/style-budget.js';
import { compileObject } from '../objects/object-design.js';
import { decorate } from '../objects/object-detail.js';
import { state } from '../shared/state.js';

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
  const local=decorate(versions.fitted);
  if (base.original) {
    versions.raw=keep(base.original);
    programs.raw=base.originalProgram??base.program;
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
    ...(id==='raw'?{changes:[],warnings:[],centersXYZ:undefined,unattached:undefined}:{})});
  return {versions,count,active,programs,select};
}

export function offerObject(panel, plan, busy, onCompare, prepared, onVariant) {
  if (!plan) { panel.hidden = true; return; }
  const {changes=[],original,draft}=plan.variantRoot??plan;
  const {versions,count,active,programs,select}=prepared ?? objectVariants(plan);
  panel.innerHTML = `
    <summary>${plan.figure?'Personaje por piezas':'Objeto editable'} · 0 tokens</summary>
    <p data-result></p>
    <p data-loose hidden></p>
    <details data-style-budget hidden>
      <summary>Consejos para el estilo PSX</summary>
      <p></p>
    </details>
    <div class="ai-object-actions">
      <button type="button" data-edit>Editar en el taller</button>
      <button type="button" data-play>Probar movimiento</button>
      <button type="button" data-detail>Añadir gráficos</button>
      <button type="button" data-object-glb>Descargar GLB</button>
      <button type="button" data-json>Descargar JSON</button>
    </div>
    <button type="button" data-compare hidden></button>
    <p data-note hidden></p>
    <details class="ai-source"><summary>Programa del objeto</summary>
      <textarea readonly spellcheck="false" aria-label="Programa del objeto"></textarea>
    </details>
    <div role="status"></div>`;
  const compare = panel.querySelector('[data-compare]');
  const extra = panel.querySelector('[data-detail]');
  const play = panel.querySelector('[data-play]');
  const note = panel.querySelector('[data-note]');
  const status = panel.querySelector('[role=status]');
  const warning = panel.querySelector('[data-loose]');
  const budget = panel.querySelector('[data-style-budget]');
  let design, program, version;
  function show(next) {
    version=next;
    const raw=next==='raw', detailed=next==='detail';
    design=versions[next];
    program = editableWorkshop(programs[next],design);
    const { pieces, layout } = compileObject(design);
    const triangles = layout.reduce((sum,row) => sum + row.triangles,0);
    const adjustments=changes.length<=4 ? changes.join(', ') : changes.length+' piezas';
    panel.querySelector('[data-result]').textContent = design.name + ' · ' + pieces.length + ' piezas · ' + triangles + ' △' +
      (plan.assisted ? ' · '+plan.assisted+(plan.assisted===1?' ajuste aceptado':' ajustes aceptados')+' por Flash' : '') +
      (raw || !changes.length ? '' : ' · Ajustes de Retrovisor en ' + adjustments) +
      (detailed ? ' · '+count+' superficies con detalle local' : '');
    const warnings=plan.warnings ?? [];
    const names=[...new Set(warnings.map(w=>w.part))];
    warning.hidden=raw || detailed || !names.length;
    warning.textContent=names.length?'Revisa el montaje de '+names.slice(0,5).join(', ')+
      (names.length>5?' y '+(names.length-5)+' más':'')+'.':'';
    const evaluation=evaluateStyleBudget(state.userObjects);
    budget.hidden=evaluation.withinBudget;
    budget.querySelector('p').textContent=evaluation.warnings.map(w=>formatStyleBudgetWarning(w,'es')).join(' ');
    // Historical comparisons show the recorded lines verbatim. Hand
    // the workshop its own copy with the fitted positions baked in.
    const archive=draft && !detailed && !design.finish;
    panel.querySelector('.ai-source summary').textContent=archive?'Programa grabado':'Programa del objeto';
    panel.querySelector('textarea').value = archive ? programs[next] : program;
    play.hidden=!design.motion;
    extra.hidden=!count || raw;
    extra.textContent=detailed ? 'Quitar gráficos' : 'Añadir gráficos';
    if (original) {
      compare.textContent = raw ? 'Ver con ajustes de Retrovisor' :
        plan.appliedOnInsert ? 'Ver antes del ajuste automático' : 'Ver la entrega original de Flash';
      compare.hidden=false;
    }
    if (original || count) {
      note.textContent = (draft === 'first'
        ? 'El ajuste parte del primer borrador para conservar las ventanillas. '
        : plan.appliedOnInsert ? 'El editor recibió el montaje ajustado. ' : '') +
        'Cambiar de versión reemplaza la escena. Puedes deshacerlo.';
      note.hidden=false;
    }
    const label=detailed ? 'Detalle PSX local' : raw ? (plan.appliedOnInsert ? 'Programa de Flash' : 'Entrega de Flash') : 'Ajuste local';
    onCompare?.(label,pieces.length);
  }
  show(active);
  async function change(next) {
    if (busy() || state.generationId || !versions[next]) return;
    if(onVariant && programs[next] && onVariant(select(next),next))return;
    compare.disabled = extra.disabled = true;
    status.textContent = '';
    try {
      await replayObject({design:versions[next]},busy);
      show(next);
    } catch (error) { status.textContent=error.message; }
    finally { compare.disabled=extra.disabled=false; }
  }
  compare.onclick = () => change(version==='raw' ? 'fitted' : 'raw');
  extra.onclick = () => change(version==='detail' ? 'fitted' : 'detail');
  async function edit(autoplay) {
    const {openObjectStudio} = await import('../objects/object-studio.js');
    if (!busy()) openObjectStudio({recipe:structuredClone(design),program,autoplay});
  }
  panel.querySelector('[data-edit]').onclick=()=>edit(false);
  play.onclick=()=>edit(true);
  const download=panel.querySelector('[data-object-glb]');
  download.onclick = async () => {
    const snapshot=structuredClone(design);
    download.disabled=true;
    try {
      const {downloadObjectGLB}=await import('../objects/download-object.js');
      const stats=downloadObjectGLB(snapshot);
      status.textContent='GLB · '+stats.pieces+' piezas · '+stats.joints+' pivotes';
    } catch (problem) {
      status.textContent=problem.message;
    } finally {
      download.disabled=false;
    }
  };
  panel.querySelector('[data-json]').onclick = () => {
    const link = document.createElement('a');
    link.download = 'retrovisor-object.json';
    link.href = URL.createObjectURL(new Blob([JSON.stringify(design,null,2)],{type:'application/json'}));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),1000);
  };
  panel.hidden = false;
  panel.open = true;
}

// Frame small props and faces without the editor's five-metre zoom floor.
// Lighting and camera are part of the same undo step as the assembly.
function presentObject(group, previousCamera) {
  editLighting({
    reset:true,studio:true,...studioColors,ambient:'#faf7ff',ambient_intensity:1.08,
    sun:'#fff1df',sun_intensity:2.05,sun_position:[-4,7,5],bounce:.84,contact:.8,
    guides:false,fog:false,
  });
  const camera=state.camera.clone(false);
  camera.fov=34;
  camera.position.set(.32,.18,1);
  camera.lookAt(0,0,0);
  camera.updateProjectionMatrix();
  const view=previousCamera ?? frameBounds(camera,new Box3().setFromObject(group,true),1.12);
  if (view) editCamera(view);
}

export async function replayObject(plan, busy = () => false, previousCamera) {
  const { insertObjectRecipe } = await import('../viewport/json-import.js');
  const { startSceneSession } = await import('./scene-session.js');
  if (busy()) throw Error('Termina la generación en curso antes de abrir el objeto.');
  const session = startSceneSession('new',plan.figure?'Personaje por piezas':'Objeto por piezas');
  try {
    const group = insertObjectRecipe(plan.design,[0,0,0],{quiet:true});
    presentObject(group,previousCamera);
    if (!session.finish(true)) throw Error('No se pudo insertar el objeto.');
    return { pieces: group.children.length };
  } catch (error) {
    session.finish(false);
    throw error;
  }
}

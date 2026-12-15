import { compileObject } from '../objects/object-design.js';
import { decorate } from '../objects/object-detail.js';
import { state } from '../shared/state.js';

export function objectVariants(plan, detailed=false) {
  const local=decorate(plan.design);
  const versions={fitted:plan.design};
  if (plan.original) versions.raw=plan.original;
  const count=local.ok ? local.changes.length : 0;
  if (count) versions.detail=local.design;
  const active=detailed && count ? 'detail' : 'fitted';
  return {versions,count,active};
}

export function offerObject(panel, plan, busy, onCompare, prepared) {
  if (!plan) { panel.hidden = true; return; }
  const { changes = [], original, originalProgram, draft } = plan;
  const {versions,count,active}=prepared ?? objectVariants(plan);
  panel.innerHTML = `
    <summary>Objeto editable · 0 tokens</summary>
    <p data-result></p>
    <div class="ai-object-actions">
      <button type="button" data-edit>Editar en el taller</button>
      <button type="button" data-play>Probar movimiento</button>
      <button type="button" data-detail>Dar detalle PSX</button>
      <button type="button" data-object-glb>Descargar GLB</button>
      <button type="button" data-json>Descargar JSON</button>
    </div>
    <button type="button" data-compare hidden></button>
    <p data-note hidden></p>
    <details class="ai-source"><summary>Instrucciones de Flash</summary>
      <textarea readonly spellcheck="false" aria-label="Instrucciones de Flash"></textarea>
    </details>
    <div role="status"></div>`;
  const compare = panel.querySelector('[data-compare]');
  const extra = panel.querySelector('[data-detail]');
  const play = panel.querySelector('[data-play]');
  const note = panel.querySelector('[data-note]');
  const status = panel.querySelector('[role=status]');
  let design, program, version;
  function show(next) {
    version=next;
    const raw=next==='raw', detailed=next==='detail';
    design=versions[next];
    program = raw && originalProgram ? originalProgram : plan.program;
    const { pieces, layout } = compileObject(design);
    const triangles = layout.reduce((sum,row) => sum + row.triangles,0);
    const adjustments=changes.length<=4 ? changes.join(', ') : changes.length+' piezas';
    panel.querySelector('[data-result]').textContent = design.name + ' · ' + pieces.length + ' piezas · ' + triangles + ' △' +
      (plan.assisted ? ' · '+plan.assisted+(plan.assisted===1?' ajuste aceptado':' ajustes aceptados')+' por Flash' : '') +
      (raw || !changes.length ? '' : ' · Ajustes de Retrovisor en ' + adjustments) +
      (detailed ? ' · '+count+' superficies con detalle local' : '');
    panel.querySelector('textarea').value = program;
    play.hidden=!design.motion;
    extra.hidden=!count || raw;
    extra.textContent=detailed ? 'Quitar detalle PSX' : 'Dar detalle PSX';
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

export async function replayObject(plan, busy = () => false) {
  const { insertObjectRecipe } = await import('../viewport/json-import.js');
  const { startSceneSession } = await import('./scene-session.js');
  if (busy()) throw Error('Termina la generación en curso antes de abrir el objeto.');
  const session = startSceneSession('new','Objeto de Flash');
  try {
    const group = insertObjectRecipe(plan.design,[0,0,0]);
    if (!session.finish(true)) throw Error('No se pudo insertar el objeto.');
    return { pieces: group.children.length };
  } catch (error) {
    session.finish(false);
    throw error;
  }
}

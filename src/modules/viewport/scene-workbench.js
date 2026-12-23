import * as THREE from 'three';
import { on } from '../../event-bus.js';
import { state } from '../shared/state.js';
import { getLang, onLangChange } from '../shared/i18n.js';
import { showToast } from '../shared/ui-helpers.js';
import { editCamera, editLighting, editScreen } from './scene-settings.js';
import { screenOptions } from './console-screen.js';
import { frameBounds } from './scene-review.js';
import { lightingLooks } from './scene-lighting.js';
import './scene-workbench.css';

const byId = id => document.getElementById(id);
const tr = (es, en) => getLang() === 'es' ? es : en;
const issues = {
  outside: ['Fuera del plano', 'Out of frame'],
  edge: ['En el borde', 'At frame edge'],
  dark: ['Zonas muy oscuras', 'Very dark subjects'],
  clipped_highlights: ['Luces quemadas', 'Clipped highlights'],
  occluded_or_tiny: ['Oculto o muy pequeño', 'Hidden or too small'],
  tiny: ['Pocos píxeles', 'Tiny in frame'],
  buried: ['Hundido', 'Below ground'],
  floating: ['Separado del suelo', 'Above ground'],
};

async function run(command, args) {
  const { executeAgentCommand } = await import('../agent/agent-command-api.js');
  const result = await executeAgentCommand(command, args);
  if (!result.ok) throw new Error(result.error?.message || command);
  return result.data;
}

function frameSelection() {
  const selected = state.selectedMeshes?.size ? [...state.selectedMeshes] : state.selectedMesh ? [state.selectedMesh] : [];
  const bounds = new THREE.Box3();
  for (const object of selected.length ? selected : state.userObjects.children) {
    if (object.visible && !object.userData.isProxy) bounds.expandByObject(object, true);
  }
  const pose = !bounds.isEmpty() && frameBounds(state.camera, bounds);
  if (pose) editCamera(pose);
  else showToast(tr('Selecciona un objeto para encuadrar', 'Select a subject to frame'));
}

function showReport(data) {
  const report = byId('scene-report');
  report.replaceChildren();
  const metric = document.createElement('p');
  const light = data.exposure.mean;
  const reading = light === null ? '' : ' · ' + tr('Luz ', 'Light ') + light + '%';
  metric.textContent = data.checked
    ? data.visible + '/' + data.checked + tr(' en plano', ' in view') + reading
    : tr('Añade un objeto para revisar la escena.', 'Add an object to review the scene.');
  report.append(metric);
  if (data.changes) {
    const feedback = document.createElement('p');
    const { grounded, fill, framed } = data.changes;
    const edits = [
      grounded.length && tr('Apoyados ', 'Grounded ') + grounded.length,
      fill && tr('Luz ajustada', 'Fill adjusted'),
      framed && tr('Nuevo encuadre', 'Reframed'),
    ].filter(Boolean);
    feedback.textContent = edits.length ? edits.join(' · ') + ' · Ctrl+Z' : tr('Sin cambios', 'No changes');
    report.append(feedback);
  }
  if (data.fixable) {
    const repair = document.createElement('button');
    repair.id = 'scene-repair';
    repair.textContent = tr('Corregir suelo y luz', 'Fix ground & light') + ' (' + data.fixable + ')';
    repair.onclick = () => review('polish_scene');
    report.append(repair);
  } else if (data.checked && !data.issueCount && !data.changes) {
    report.append(tr('Sin avisos.', 'No warnings.'));
  }
  if (!data.issueCount) return;
  const list = document.createElement('div');
  list.className = 'rv-warnings';
  for (const issue of data.issues) {
    const row = document.createElement(issue.id ? 'button' : 'span');
    const label = tr(...issues[issue.code]) + (issue.deltaY ? ' · ' + issue.deltaY + ' Y' : '');
    if (issue.id) {
      row.title = tr('Encuadrar ', 'Frame ') + issue.name;
      row.onclick = () => review('polish_scene', { ids: [issue.id], frame: true, ground: false, fill: false });
      const name = document.createElement('strong');
      name.textContent = '⊹ ' + issue.name;
      row.append(name);
    }
    const reason = document.createElement('small');
    reason.textContent = label;
    row.append(reason);
    list.append(row);
  }
  report.append(list);
}

async function review(command, args = {}) {
  const button = byId('scene-review');
  button.disabled = true;
  try { showReport(await run(command, args)); }
  catch (err) { showToast(err.message); }
  finally { button.disabled = false; }
}

function syncLighting() {
  const settings = state.stage.lighting;
  const art = byId('scene-art');
  for (const button of art.querySelectorAll('[data-look]')) {
    const look = lightingLooks[button.dataset.look];
    const matches = settings && ['sky', 'horizon', 'ambient', 'sun'].every(k => settings[k] === look[k]);
    button.setAttribute('aria-pressed', String(!!matches));
  }
  byId('scene-finish').value = settings?.finish ?? 'natural';
  byId('scene-display').value = state.stage.consoleScreen ?? 'native';
  byId('scene-guides').checked = settings?.guides ?? true;
  for (const slider of art.querySelectorAll('input[type=range]')) {
    const key = slider.dataset.control;
    slider.value = settings?.[key] ?? (key === 'contact' && !settings ? 0.55 : 0);
    slider.nextElementSibling.textContent = slider.value;
  }
}

function renderArt() {
  const art = byId('scene-art');
  const open = art.querySelector('details')?.open;
  art.innerHTML = `
    <div class="rv-art-title"><h2>${tr('Iluminación', 'Lighting')}</h2>
      <button id="scene-light-reset">${tr('Restablecer', 'Reset')}</button></div>
    <div class="rv-looks">
      ${Object.keys(lightingLooks).map((id, i) => `<button data-look="${id}">
        <i aria-hidden="true"></i>${[tr('Día', 'Day'), tr('Ocaso', 'Dusk'), tr('Noche', 'Night')][i]}</button>`).join('')}
    </div>
    <label title="${tr('Efecto de imagen para el visor y el vídeo. Conserva las mallas y texturas del GLB.', 'Changes the viewport and video. Keeps GLB meshes and textures intact.')}">
      ${tr('Pantalla', 'Display')}<select id="scene-display">${screenOptions}</select>
    </label>
    <details ${open ? 'open' : ''}>
      <summary>${tr('Materiales y sombras', 'Materials & shadows')}</summary>
      <label>${tr('Acabado', 'Finish')}<select id="scene-finish">
        <option value="natural">Natural</option><option value="cartridge">${tr('Cartucho', 'Cartridge')}</option>
        <option value="arcade">Arcade</option></select></label>
      <label>${tr('Relleno', 'Fill')}<input type="range" min="0" max="4" step="0.05" data-control="bounce"><output></output></label>
      <label>${tr('Contacto', 'Contact')}<input type="range" min="0" max="1" step="0.05" data-control="contact"><output></output></label>
      <label>${tr('Cuadrícula y suelo', 'Grid and floor')}<input type="checkbox" id="scene-guides"></label>
    </details>
    <button id="scene-camera-film" aria-haspopup="dialog">${tr('Filmar cámara','Camera movie')}</button>
    <button id="scene-review">◇ ${tr('Revisar escena', 'Review scene')}</button>
    <div id="scene-report" aria-live="polite"></div>`;
  const change = patch => {
    // When the user edits only a surface property, retain the original studio floor.
    const base = state.stage.lighting ? {} : { guides: true, contact: 0.55 };
    editLighting({ ...base, ...patch });
  };
  for (const button of art.querySelectorAll('[data-look]')) {
    button.onclick = () => change(lightingLooks[button.dataset.look]);
  }
  for (const slider of art.querySelectorAll('input[type=range]')) {
    slider.oninput = () => { slider.nextElementSibling.textContent = slider.value; };
    slider.onchange = () => change({ [slider.dataset.control]: Number(slider.value) });
  }
  byId('scene-light-reset').onclick = () => editLighting({ reset: true });
  byId('scene-guides').onchange = e => change({ guides: e.target.checked });
  byId('scene-finish').onchange = e => change({ finish: e.target.value });
  byId('scene-display').onchange = e => editScreen(e.target.value);
  byId('scene-camera-film').onclick = async () => {
    const {openCameraPanel} = await import('./camera-panel.js');
    openCameraPanel();
  };
  byId('scene-review').onclick = () => review('review_scene');
  syncLighting();
}

export function initSceneWorkbench() {
  renderArt();
  const focus = byId('scene-focus');
  const workspace = byId('main-workspace');
  const invalidate = () => byId('scene-report').replaceChildren();
  const setFocus = active => {
    workspace.classList.toggle('rv-focus', active);
    focus.setAttribute('aria-pressed', String(active));
    focus.lastElementChild.textContent = active ? tr('Paneles', 'Panels') : tr('Ampliar', 'Focus');
    window.dispatchEvent(new Event('resize'));
  };
  onLangChange(() => { renderArt(); setFocus(workspace.classList.contains('rv-focus')); });
  on('scene:lighting', () => { syncLighting(); invalidate(); });
  on('scene:screen', () => { syncLighting(); invalidate(); });
  on('scene:objects-changed', invalidate);
  state.orbitControls.addEventListener('start', invalidate);
  state.transformControls.addEventListener('mouseDown', invalidate);
  focus.onclick = () => setFocus(!workspace.classList.contains('rv-focus'));
  byId('scene-frame').onclick = frameSelection;
  for (const action of ['undo', 'redo']) byId('scene-' + action).onclick = () => run(action).catch(err => showToast(err.message));
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]') && workspace.classList.contains('rv-focus')) setFocus(false);
  });
  const narrow = matchMedia('(max-width: 820px)');
  const sides = ['left', 'right'];
  const closed = side => byId(side + '-panel').classList.contains('panel-collapsed');
  const toggle = side => side === 'left' ? window.toggleLeftPanel() : window.toggleRightPanel();
  let previous = [];
  const collapse = () => {
    if (state.animationMode) return;
    if (narrow.matches) previous = sides.map(closed);
    sides.forEach((side, i) => {
      if (closed(side) !== (narrow.matches || previous[i])) toggle(side);
    });
  };
  sides.forEach((side, i) => byId('toggle-' + side).addEventListener('click', () => {
    if (narrow.matches && !state.animationMode && !closed(side) && !closed(sides[1-i])) toggle(sides[1-i]);
  }));
  if (narrow.matches) collapse();
  narrow.addEventListener('change', collapse);
}

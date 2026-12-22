import { emit, on } from '../../event-bus.js';
import { getLang } from '../shared/i18n.js';
import { state } from '../shared/state.js';
import { showToast } from '../shared/ui-helpers.js';
import { askDialog } from '../shared/ask-dialog.js';
import { deselectAll } from '../viewport/selection.js';
import { MAIN, deleteScene, findCard, listCards, readScene, updateCard, writeScene } from './scene-library.js';

// The scene on screen: which saved scene it is, what is not saved yet, and
// the recovery copy that keeps that part safe if the tab goes away.
const AUTOSAVE_MS = 3000;
const MAX_COPIES = 5;
const LOCK = 'retrovisor-tab:';
const lang = (es, en) => getLang() === 'es' ? es : en;
let tools = null;
const persistence = async () => tools ??= await import('../viewport/persistence.js');

const tab = globalThis.crypto?.randomUUID?.() ?? String(Math.random());
let copies = 0;
let draft = `draft:${tab}:0`;
let current = null; // { id, name, updatedAt } of the saved scene, or null
let unsaved = false; // differs from the saved scene
let pending = false; // differs from the recovery copy
let failed = false;
let revision = 0;
let savedPrint = ''; // to tell a real change from an event about nothing
let copyPrint = '';
let timer = 0;
let cost = 0;
let working = Promise.resolve();

export const sceneName = (card) => card?.name || ([card?.id, card?.sceneId].includes(MAIN) ? lang('Mi escena', 'My scene') : lang('Escena sin nombre', 'Untitled scene'));
export const openScene = () => ({ ...current, name: current ? sceneName(current) : '', unsaved });
const isEmpty = () => state.userObjects.children.length === 0;
const busy = () => Boolean(state.generationId || state.transformControls?.dragging);

// One operation at a time, in the order they were asked for.
function inOrder(work) {
  const next = working.then(work);
  working = next.catch(() => {});
  return next;
}

async function picture() {
  try {
    const { captureViewportCanvas } = await import('../viewport/viewport-shot.js');
    return captureViewportCanvas(240, 150, true).toDataURL('image/jpeg', 0.7);
  } catch {
    return '';
  }
}

// Two texts of the same length and hash are the same scene for our purposes.
function fingerprint(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
  return `${text.length}:${hash}`;
}

function changed() {
  revision += 1;
  unsaved = true;
  pending = true;
  timer ||= setTimeout(tick, Math.min(60000, Math.max(AUTOSAVE_MS, cost * 25)));
}

function tick() {
  timer = 0;
  if (busy()) changed();
  else void keepCopy();
}

// Later work gets a copy of its own. This one stays in the library.
function closeCopy() {
  const id = draft;
  copyPrint = '';
  copies += 1;
  draft = `draft:${tab}:${copies}`;
  return updateCard(id, { seen: true }).catch(() => {});
}

function keepCopy() {
  return inOrder(async () => {
    if (!pending) return;
    pending = false;
    if (isEmpty()) return closeCopy();
    try {
      const { sceneText } = await persistence();
      const start = performance.now();
      const raw = sceneText();
      cost = performance.now() - start;
      const print = fingerprint(raw);
      unsaved = print !== savedPrint;
      if (!unsaved) {
        copyPrint = '';
        return await deleteScene(draft);
      }
      if (print === copyPrint) return;
      await writeScene({
        id: draft, draft: true, tab, sceneId: current?.id ?? null, name: current?.name ?? '',
        updatedAt: Date.now(), objects: state.userObjects.children.length, image: await picture(),
      }, raw);
      copyPrint = print;
      failed = false;
      await prune();
    } catch (error) {
      pending = true;
      if (!failed) showToast(lang('No se pudo autoguardar: ', 'Autosave failed: ') + error.message, 5000);
      failed = true;
    }
  });
}

async function liveTabs() {
  const locks = await navigator.locks?.query().catch(() => null);
  return new Set((locks?.held ?? []).filter(({ name }) => name.startsWith(LOCK)).map(({ name }) => name.slice(LOCK.length)));
}

/** Copies that nobody is writing now: closed tabs, and scenes replaced here. */
export async function recoveryCopies() {
  const live = await liveTabs();
  return (await listCards()).filter((card) => card.draft && card.id !== draft && (card.seen || !live.has(card.tab)));
}

async function prune() {
  for (const card of (await recoveryCopies()).slice(MAX_COPIES)) await deleteScene(card.id);
}

function settle(card, text = '') {
  current = card && { id: card.id, name: card.name, updatedAt: card.updatedAt };
  savedPrint = text && fingerprint(text);
  copyPrint = '';
  unsaved = false;
  pending = false;
  clearTimeout(timer);
  timer = 0;
}

async function save(card) {
  try {
    const { sceneText } = await persistence();
    const raw = sceneText();
    const at = revision;
    const full = { ...card, updatedAt: Date.now(), objects: state.userObjects.children.length, image: await picture() };
    await writeScene(full, raw);
    settle(full, raw);
    failed = false;
    if (revision !== at) changed(); // edited while it was being written
    await deleteScene(draft).catch(() => {});
    showToast(`${lang('Escena guardada', 'Scene saved')}: ${sceneName(full)}`);
    return true;
  } catch (error) {
    showToast(lang('No se pudo guardar la escena: ', 'Could not save the scene: ') + error.message, 5000);
    return false;
  }
}

export async function saveSceneAs() {
  const name = await askDialog({
    title: lang('Guardar como escena nueva', 'Save as a new scene'),
    field: { label: lang('Nombre', 'Name'), value: '' },
    ok: lang('Guardar', 'Save'),
  });
  return name ? inOrder(() => save({ id: `scene:${crypto.randomUUID()}`, name })) : false;
}

/** Saves over the scene that is open. A scene never replaces another by surprise. */
export async function saveScene() {
  const stored = await findCard(current?.id ?? MAIN);
  if (!current) return stored ? saveSceneAs() : inOrder(() => save({ id: MAIN, name: '' }));
  if (stored && stored.updatedAt > current.updatedAt) {
    const replace = await askDialog({
      title: lang(`¿Sustituir «${sceneName(stored)}»?`, `Replace “${sceneName(stored)}”?`),
      body: lang('Se guardó después en otra pestaña. Si continúas, se pierde esa versión.', 'Another tab saved it later. If you continue, that version is lost.'),
      ok: lang('Sustituir', 'Replace'), danger: true,
    });
    if (!replace) return false;
  }
  return inOrder(() => save({ id: current.id, name: stored?.name ?? current.name }));
}

/** Asks before the scene on screen is replaced, and keeps a copy of it. */
export async function mayReplaceScene() {
  if (busy()) {
    showToast(lang('Espera a que termine la edición en curso.', 'Wait for the current edit to finish.'));
    return false;
  }
  if (pending) await keepCopy();
  if (!unsaved || isEmpty()) return true;
  const yes = await askDialog({
    title: lang('¿Cambiar de escena?', 'Change scene?'),
    body: lang('Tienes cambios sin guardar. Quedarán en «Copias de recuperación».', 'You have unsaved changes. They will stay in “Recovery copies”.'),
    ok: lang('Cambiar de escena', 'Change scene'),
  });
  if (!yes || failed) return false;
  await closeCopy();
  return true;
}

export async function openFromLibrary(id) {
  const card = await findCard(id);
  try {
    const raw = card && await readScene(id);
    if (!raw) throw new Error(lang('ya no existe.', 'it no longer exists.'));
    JSON.parse(raw);
    if (!await mayReplaceScene()) return false;
    const { openSceneText, sceneText, showSceneLoadedToast } = await persistence();
    deselectAll();
    const result = await openSceneText(raw);
    emit('scene:objects-changed');
    if (card.draft) {
      const saved = card.sceneId && await findCard(card.sceneId);
      settle(saved ? { ...saved, updatedAt: card.updatedAt } : null);
      // Take the copy over: it still holds work that nobody has saved.
      changed();
      await keepCopy();
      if (!failed) await deleteScene(id);
    } else settle(card, sceneText());
    showSceneLoadedToast(result);
    return true;
  } catch (error) {
    showToast(lang('No se pudo abrir la escena: ', 'Could not open the scene: ') + error.message, 5000);
    return false;
  }
}

export async function newScene() {
  if (!await mayReplaceScene()) return false;
  const { openSceneText } = await persistence();
  deselectAll();
  await openSceneText('{"version":2,"objects":[]}');
  emit('scene:objects-changed');
  settle(null);
  return true;
}

export async function importScene(file) {
  const { importSceneJSON } = await persistence();
  const result = await importSceneJSON(file, mayReplaceScene);
  if (result.success) {
    emit('scene:objects-changed');
    settle(null);
    changed();
  }
  return result;
}

export async function renameScene(id, name) {
  await updateCard(id, { name });
  if (current?.id === id) current.name = name;
}

export async function removeScene(id) {
  await deleteScene(id);
  if (current?.id !== id) return;
  settle(null);
  if (!isEmpty()) changed();
}

/** The cleared canvas is a new scene: saving it must not empty the old one. */
export const leaveScene = () => settle(null);

/** A demo or a scene opened by its link is not the user's unsaved work. */
export const sceneIsClean = () => settle(null);

export function watchOpenScene() {
  for (const name of ['history:changed', 'scene:objects-changed', 'scene:lighting']) on(name, changed);
  void navigator.locks?.request(LOCK + tab, () => new Promise(() => {})).catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && pending && !busy()) void keepCopy();
  });
  // Some fields of the panels edit the scene without a step in the history.
  document.getElementById('right-panel')?.addEventListener('change', changed);
  // Only when leaving now would really lose something.
  window.addEventListener('beforeunload', (event) => {
    if (!pending || isEmpty()) return;
    const print = tools && fingerprint(tools.sceneText());
    if (print && (print === savedPrint || print === copyPrint)) return;
    void keepCopy();
    event.preventDefault();
  });
}

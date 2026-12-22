import './scenes-dialog.css';
import { getLang } from '../shared/i18n.js';
import { askDialog } from '../shared/ask-dialog.js';
import { deleteScene, listCards, updateCard } from './scene-library.js';
import { newScene, openFromLibrary, openScene, recoveryCopies, removeScene, renameScene, saveScene, saveSceneAs, sceneName } from './open-scene.js';

const lang = (es, en) => getLang() === 'es' ? es : en;

function node(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

const button = (text, onclick, props = {}) => node('button', { type: 'button', textContent: text, onclick, ...props });

function details({ updatedAt, objects }) {
  const parts = [];
  if (updatedAt) parts.push(new Date(updatedAt).toLocaleString(getLang(), { dateStyle: 'medium', timeStyle: 'short' }));
  if (objects) parts.push(objects === 1 ? lang('1 objeto', '1 object') : `${objects} ${lang('objetos', 'objects')}`);
  return parts.join(' · ');
}

function cardRow(card, isOpen, { open, rename, remove }) {
  const picture = card.image ? node('img', { src: card.image, alt: '' }) : node('span', { className: 'rv-scenes-blank' });
  const name = sceneName(card);
  const actions = node('div', { className: 'rv-scenes-actions' }, button(card.draft ? lang('Recuperar', 'Recover') : lang('Abrir', 'Open'), open, { ariaLabel: `${card.draft ? lang('Recuperar', 'Recover') : lang('Abrir', 'Open')} ${name}` }));
  if (rename) actions.append(button(lang('Renombrar', 'Rename'), rename, { ariaLabel: `${lang('Renombrar', 'Rename')} ${name}` }));
  actions.append(button(lang('Borrar', 'Delete'), remove, { ariaLabel: `${lang('Borrar', 'Delete')} ${name}`, className: 'rv-scenes-delete' }));
  const row = node('li', {}, picture, node('div', {}, node('strong', { textContent: name }), node('small', { textContent: details(card) })), actions);
  if (isOpen) {
    row.setAttribute('aria-current', 'true');
    row.children[1].append(node('em', { textContent: lang('Abierta', 'Open now') }));
  }
  return row;
}

export async function openScenesDialog() {
  if (document.querySelector('.rv-scenes')) return;
  const dialog = node('dialog', { className: 'rv-scenes' });
  dialog.setAttribute('aria-labelledby', 'rv-scenes-title');
  const status = node('p');
  const saved = node('ul');
  const copies = node('ul');
  const copiesTitle = node('h3', { textContent: lang('Copias de recuperación', 'Recovery copies') });
  const copiesHelp = node('p', { textContent: lang('Trabajo que no llegaste a guardar. Se conservan las 5 últimas.', 'Work you did not save. The last 5 are kept.') });
  const close = () => { dialog.close(); dialog.remove(); };
  const closing = (work) => async () => { if (await work()) close(); };
  const refreshing = (work) => async () => { await work(); await draw(); };

  async function draw() {
    const current = openScene();
    status.textContent = current.id
      ? `${current.name}${current.unsaved ? lang(' · con cambios sin guardar', ' · with unsaved changes') : lang(' · guardada', ' · saved')}`
      : current.unsaved ? lang('La escena en pantalla todavía no está guardada.', 'The scene on screen is not saved yet.') : '';
    const cards = (await listCards()).filter((card) => !card.draft);
    saved.replaceChildren(...cards.map((card) => cardRow(card, card.id === current.id, {
      open: closing(() => openFromLibrary(card.id)),
      rename: refreshing(async () => {
        const name = await askDialog({ title: lang('Renombrar escena', 'Rename scene'), field: { label: lang('Nombre', 'Name'), value: sceneName(card) }, ok: lang('Renombrar', 'Rename') });
        if (name) await renameScene(card.id, name);
      }),
      remove: refreshing(async () => {
        const yes = await askDialog({ title: lang(`¿Borrar «${sceneName(card)}»?`, `Delete “${sceneName(card)}”?`), body: lang('No se puede deshacer.', 'This cannot be undone.'), ok: lang('Borrar', 'Delete'), danger: true });
        if (yes) await removeScene(card.id);
      }),
    })));
    if (!cards.length) saved.append(node('li', { className: 'rv-scenes-empty', textContent: lang('Todavía no has guardado ninguna escena.', 'You have not saved any scene yet.') }));
    const drafts = await recoveryCopies();
    copies.replaceChildren(...drafts.map((card) => cardRow(card, false, {
      open: closing(() => openFromLibrary(card.id)),
      remove: refreshing(() => deleteScene(card.id)),
    })));
    copiesTitle.hidden = copiesHelp.hidden = copies.hidden = !drafts.length;
  }

  dialog.append(
    node('header', {}, node('h2', { id: 'rv-scenes-title', textContent: lang('Mis escenas', 'My scenes') }), button('✕', close, { ariaLabel: lang('Cerrar', 'Close') })),
    status,
    node('div', { className: 'rv-scenes-main' },
      button(lang('Guardar', 'Save'), refreshing(saveScene), { className: 'rv-scenes-primary' }),
      button(lang('Guardar como…', 'Save as…'), refreshing(saveSceneAs)),
      button(lang('Escena nueva', 'New scene'), closing(newScene))),
    saved, copiesTitle, copiesHelp, copies,
    node('p', { className: 'rv-scenes-note', textContent: lang('Las escenas se guardan solo en este navegador. Para llevarte una a otro equipo, usa «Guardar como archivo .json» en Archivos.', 'Scenes are kept only in this browser. To take one to another computer, export it as a .json file from Files.') }),
  );
  dialog.addEventListener('close', () => dialog.remove());
  // The editor shortcuts must not act on the scene behind the dialog.
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  await draw();
  document.body.append(dialog);
  dialog.showModal();
}

/** Offers the newest copy left by a closed tab. It never blocks the editor. */
export async function offerRecovery() {
  const [card] = (await recoveryCopies()).filter((copy) => !copy.seen);
  if (!card) return;
  const notice = node('section', { className: 'rv-recover' });
  notice.setAttribute('role', 'status');
  notice.append(
    node('p', { textContent: `${lang('Hay trabajo sin guardar', 'There is unsaved work')}: ${sceneName(card)}, ${details(card)}` }),
    button(lang('Recuperar', 'Recover'), async () => { if (await openFromLibrary(card.id)) notice.remove(); }),
    button(lang('Ahora no', 'Not now'), async () => { notice.remove(); await updateCard(card.id, { seen: true }); }));
  document.body.append(notice);
}

// The studio of characters made of parts: a sentence, a style, how many of
// each limb, and the parts, sizes and colours, before it enters the scene.
import './panel.css';
import { deviceProfile } from '../agent/dev-local.js';
import { askDevice, requestError } from '../objects/figure-request.js';
import { getLang } from '../shared/i18n.js';
import { addCharacter, characterPrompt, CHARACTER_STYLES, readCharacter, styleOf } from './api.js';
import EXAMPLES from './examples.json';
import { leer } from './engine/leer.js';
import { COLOURS, COUNTS, countOf, PARTS, partWord, SIZES, withCount } from './plan.js';
import { characterOf } from './scene.js';
import { characterStage } from './stage.js';

const STYLE_EN = { dibujo: 'Cartoon', espuma: 'Foam', cripta: 'Crypt', cute: 'Cute' };
// The box where anybody types a key is another module, and may not be there.
const ASK = import.meta.glob('../ask/model.js');
let last;

export function openCharacterPieces({ plan: wanted, style: look, target = characterOf() } = {}) {
  if (document.getElementById('character-pieces')) return;
  const es = getLang() === 'es', lang = (a, b) => es ? a : b, dialog = document.createElement('dialog'), kept = target?.userData.character;
  dialog.id = 'character-pieces';
  dialog.setAttribute('aria-labelledby', 'character-pieces-title');
  dialog.innerHTML = `<header><h2 id="character-pieces-title">${lang('Personajes por piezas', 'Characters from parts')}</h2><button data-close aria-label="${lang('Cerrar', 'Close')}">✕</button></header>
  <div class="cp-body"><section class="cp-stage">
    <div class="cp-view"><canvas tabindex="0" aria-label="${lang('Personaje en 3D. Arrastra para girarlo.', '3D character. Drag to turn it.')}"></canvas><p data-name></p><p data-says aria-live="polite"></p><p data-status role="status"></p></div>
    <div class="cp-row"><button data-main data-insert disabled></button><button data-action="quieto" aria-pressed="true">${lang('Quieto', 'Still')}</button><button data-action="andar" aria-pressed="false">${lang('Andar', 'Walk')}</button><button data-action="bailar" aria-pressed="false">${lang('Bailar', 'Dance')}</button><button data-talk>${lang('Que hable', 'Talk')}</button></div>
  </section><section class="cp-tools">
    <fieldset><legend>${lang('Crear', 'Create')}</legend>
      <label>${lang('Describe el personaje', 'Describe the character')}<textarea data-idea rows="2" maxlength="600" placeholder="${lang('una jirafa bombera con seis patas', 'a firefighter giraffe with six legs')}"></textarea></label>
      <div class="cp-row"><button data-main data-create hidden></button><button data-key hidden>${lang('Poner la clave', 'Set the key')}</button><button data-guide>${lang('Copiar instrucciones', 'Copy instructions')}</button></div>
      <details><summary>${lang('Pegar o ver la ficha', 'Paste or see the plan')}</summary>
        <textarea data-plan rows="7" spellcheck="false" aria-label="${lang('Ficha', 'Plan')}"></textarea>
        <div class="cp-row"><button data-build>${lang('Montar', 'Build')}</button><button data-show>${lang('Ver la de este', 'Show this one')}</button></div></details>
      <p data-note role="status"></p></fieldset>
    <fieldset><legend>${lang('Estilo', 'Style')}</legend><div class="cp-row" data-styles></div></fieldset>
    <fieldset data-counts><legend>${lang('Cuántos', 'How many')}</legend></fieldset>
    <details class="cp-group"><summary>${lang('Tamaños', 'Sizes')}</summary><div data-sizes></div></details>
    <details class="cp-group"><summary>${lang('Piezas', 'Parts')}</summary><div data-parts></div></details>
    <details class="cp-group"><summary>${lang('Colores', 'Colours')}</summary><div data-colours></div></details>
    <details class="cp-group"><summary>${lang('Ejemplos', 'Examples')}</summary><div class="cp-row" data-examples></div></details>
  </section></div>`;
  const find = s => dialog.querySelector(s), canvas = find('canvas'), status = find('[data-status]'), note = find('[data-note]'), says = find('[data-says]'), insert = find('[data-insert]');
  const closed = new AbortController();
  document.body.append(dialog);
  dialog.showModal();
  let stage, plan, style, busy = false, turn = 0;
  try { stage = characterStage(canvas); }
  catch { status.textContent = lang('Este navegador no puede dibujar en 3D.', 'This browser cannot draw in 3D.'); }
  insert.textContent = kept ? lang('Cambiar en la escena', 'Update in the scene') : lang('Añadir a la escena', 'Add to the scene');

  const pause = () => new Promise(done => setTimeout(done, 20));
  const unknown = notices => notices.length ? lang('No conozco: ', 'I do not know: ') + notices.join(', ') + '.' : '';
  const refreshers = [];
  async function show(next, { keepView = false } = {}) {
    if (!stage || busy) return false;
    const mine = ++turn;
    status.textContent = lang('Montando…', 'Building…');
    insert.disabled = true;
    await pause();
    if (mine !== turn || !dialog.open) return false;
    try { stage.show(next, style, { keepView }); }
    catch (error) {
      console.error('Character parts', error);
      status.textContent = lang('No se ha podido montar.', 'It could not be built.');
      insert.disabled = !plan;
      return false;
    }
    plan = next;
    last = { plan, style };
    says.textContent = '';
    status.textContent = '';
    find('[data-name]').textContent = [stage.who.f.nombre, stage.who.f.que].filter(Boolean).join(' · ');
    insert.disabled = false;
    dialog.dataset.shown = stage.who.f.nombre;
    const read = leer(plan);
    for (const refresh of refreshers) refresh(read);
    return true;
  }
  const edit = change => { const next = structuredClone(plan); change(next); return show(next, { keepView: true }); };

  // Controls
  const row = (label, input, place) => {
    const holder = document.createElement('label'), name = document.createElement('span');
    name.textContent = lang(...label);
    holder.append(name, input);
    find(place).append(holder);
    return input;
  };
  for (const { id, name } of CHARACTER_STYLES) {
    const b = document.createElement('button');
    b.dataset.style = id;
    b.textContent = lang(name, STYLE_EN[id] ?? name);
    b.onclick = () => { if (!busy) { style = id; void show(plan, { keepView: true }); } };
    find('[data-styles]').append(b);
    refreshers.push(() => b.setAttribute('aria-pressed', String(id === style)));
  }
  for (const [what, { label, min, max }] of Object.entries(COUNTS)) {
    const line = document.createElement('div'), name = document.createElement('span'), less = document.createElement('button'), value = document.createElement('output'), more = document.createElement('button');
    line.className = 'cp-count';
    line.dataset.count = what;
    name.textContent = lang(...label);
    less.textContent = '−';
    more.textContent = '+';
    less.setAttribute('aria-label', lang('Menos: ', 'Fewer: ') + lang(...label));
    more.setAttribute('aria-label', lang('Más: ', 'More: ') + lang(...label));
    const move = by => show(withCount(plan, what, countOf(plan, what) + by), { keepView: what === 'eyes' });
    less.onclick = () => move(-1);
    more.onclick = () => move(1);
    line.append(name, less, value, more);
    find('[data-counts]').append(line);
    refreshers.push(read => { const n = COUNTS[what].get(read); value.textContent = n; less.disabled = n <= min; more.disabled = n >= max; });
  }
  for (const { label, min, max, get, set } of SIZES) {
    const e = row(label, Object.assign(document.createElement('input'), { type: 'range', min, max, step: 0.05 }), '[data-sizes]');
    e.onchange = () => edit(p => set(p, +e.value));
    refreshers.push(read => { e.value = get(read); });
  }
  for (const field of PARTS) {
    const e = row(field.label, document.createElement('select'), '[data-parts]');
    for (const word of field.words) e.add(new Option(word, word));
    e.onchange = () => edit(p => field.set(p, e.value));
    refreshers.push(() => { e.value = partWord(structuredClone(plan), field); });
  }
  for (const [key, label] of Object.entries(COLOURS)) {
    const e = row(label, Object.assign(document.createElement('input'), { type: 'color' }), '[data-colours]');
    e.onchange = () => edit(p => { p.colores = { ...p.colores, [key]: e.value }; });
    refreshers.push(read => { e.value = read.colores[key] ?? '#888888'; });
  }
  EXAMPLES.forEach(example => {
    const b = document.createElement('button');
    b.textContent = example.que;
    b.onclick = () => show(structuredClone(example));
    find('[data-examples]').append(b);
  });
  dialog.querySelectorAll('[data-action]').forEach(b => { b.onclick = () => {
    stage?.act(b.dataset.action);
    dialog.querySelectorAll('[data-action]').forEach(q => q.setAttribute('aria-pressed', String(q === b)));
  }; });
  find('[data-talk]').onclick = () => { if (stage?.speaking) { stage.hush(); says.textContent = ''; } else says.textContent = stage?.say() ?? ''; };

  // A sentence, or the answer of any model
  const idea = find('[data-idea]'), text = find('[data-plan]'), create = find('[data-create]'), key = find('[data-key]');
  async function take(answer) {
    let read;
    try { read = readCharacter(answer); }
    catch (error) { note.textContent = error.message; return; }
    if (await show(read.plan)) note.textContent = unknown(read.notices);
  }
  find('[data-build]').onclick = () => take(text.value);
  find('[data-show]').onclick = () => { text.value = JSON.stringify(plan, null, 1); };
  find('[data-guide]').onclick = async () => {
    const { instructions, brief } = characterPrompt(idea.value || lang('[Describe aquí tu personaje]', '[Describe your character here]')), prompt = instructions + '\n\n' + brief;
    try { await navigator.clipboard.writeText(prompt); note.textContent = lang('Copiadas. Pégalas en cualquier modelo y trae aquí su respuesta.', 'Copied. Paste them into any model and bring its answer here.'); }
    catch { find('.cp-tools details').open = true; text.value = prompt; text.select(); note.textContent = lang('Copia el texto seleccionado con Ctrl+C.', 'Copy the selected text with Ctrl+C.'); }
  };
  async function connect() {
    const load = ASK['../ask/model.js'], model = load && await load(), device = import.meta.env.DEV ? deviceProfile() : null;
    if (!dialog.open || !stage) return;
    let ask;
    if (model?.modelReady()) ask = async (prompt, options) => (await model.askModel(prompt, options)).value;
    else if (device) ask = async ({ instructions, brief }, options) => {
      const answer = await askDevice(device, instructions, brief, options), value = answer.value ?? answer.partial;
      if (!value) throw new Error(requestError(answer.error ?? 'invalid', es));
      return value;
    };
    key.hidden = !!ask || !model;
    create.hidden = !ask;
    create.textContent = lang('Crear', 'Create');
    key.onclick = () => { dialog.close(); void model.openAsk({ idea: idea.value }); };
    const ready = () => { create.disabled = busy || !idea.value.trim(); };
    idea.oninput = ready;
    ready();
    // Only a person starts a request.
    create.onclick = async event => {
      if (!event.isTrusted || create.disabled) return;
      busy = true;
      ready();
      note.textContent = lang('El modelo está eligiendo las piezas…', 'The model is choosing the parts…');
      let answer, failed;
      try { answer = await ask(characterPrompt(idea.value, { style }), { signal: closed.signal }); }
      catch (error) { failed = error; }
      busy = false;
      if (!dialog.open) return;
      ready();
      if (failed) note.textContent = failed.message;
      else await take(answer);
    };
  }

  insert.onclick = async () => {
    if (busy || !plan) return;
    busy = true;
    insert.disabled = true;
    stage.hush();
    says.textContent = '';
    try {
      await addCharacter(plan, { style, replace: kept ? target : undefined, onProgress: line => { status.textContent = line + '…'; } });
      dialog.close();
    } catch (error) {
      console.error('Character parts', error);
      status.textContent = lang('No se ha podido añadir a la escena.', 'It could not be added to the scene.');
    }
    busy = false;
    insert.disabled = false;
  };

  let before = 0, slow = 0, handle = 0;
  const frame = now => {
    handle = requestAnimationFrame(frame);
    const gap = before ? now - before : 16;
    before = now;
    if (busy && insert.disabled && status.textContent) return;
    slow = gap > 34 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 25) { stage.lighten(); slow = 0; }
    stage.step(Math.min(0.1, gap / 1000));
    if (!stage.speaking) says.textContent = '';
    stage.draw();
  };
  const sizes = new ResizeObserver(() => stage?.frame());
  if (stage) { sizes.observe(canvas); handle = requestAnimationFrame(frame); }
  find('[data-close]').onclick = () => dialog.close();
  dialog.onkeydown = event => event.stopPropagation();
  dialog.onclose = () => { turn++; closed.abort(); cancelAnimationFrame(handle); sizes.disconnect(); stage?.dispose(); dialog.remove(); };

  const start = wanted ? { plan: wanted, style: look } : kept ?? last ?? { plan: EXAMPLES[0], style: 'dibujo' };
  style = styleOf(look ?? start.style, start.plan);
  void show(structuredClone(start.plan));
  void connect();
}

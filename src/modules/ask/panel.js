// "Ask for anything": one sentence, a language model of the person's own, and
// the character, object or scene appears in the editor.
import './panel.css';
import { DEEPSEEK_ENDPOINT, DEEPSEEK_MODEL, NAN_ENDPOINT, NAN_MODEL, privateEndpoint, resemblesSecret } from '../agent/direct-target.js';
import { getLang } from '../shared/i18n.js';
import { inEnglish } from './english.js';
import { buildPart, busy, characterTools } from './build.js';
import { askModel, connectModel, disconnectModel, hasDevice, modelName, modelReady, modelTarget, useDevice, usesDevice, watchModel } from './model.js';
import { approach } from './place.js';
import { styleFor } from './words.js';
import { partsGuide, readParts } from './parts.js';

// The address and the model come back next time. The key never does.
const KEY = 'retrovisor.ask.v1';
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const save = data => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* It works for this visit. */ } };
// Where each provider gives its keys.
const KEYS = { deepseek: 'https://platform.deepseek.com/api_keys', nan: 'https://nan.builders/docs/api' };
const SERVERS = {
  deepseek: ['DeepSeek', DEEPSEEK_ENDPOINT, DEEPSEEK_MODEL],
  nan: ['nan.builders', NAN_ENDPOINT, NAN_MODEL],
};
const LOOKS = [['psx', 'PS1'], ['n64', 'Nintendo 64'], ['dreamcast', 'Dreamcast'], ['ps2', 'PS2'], ['ps2plus', 'PS2+'], ['ps3', 'PS3']];

let panel;

export function openAsk({ idea } = {}) {
  panel ??= create();
  if (idea) panel.querySelector('[data-idea]').value = String(idea).slice(0, 2000);
  if (!panel.open) panel.show();
  panel.dispatchEvent(new Event('ask:refresh'));
  const ready = modelReady();
  if (!ready) panel.querySelector('.ask-link').open = true;
  else panel.querySelector('[data-idea]').focus();
  return panel;
}

function create() {
  const es = getLang() === 'es', lang = (a, b) => es ? a : b, box = document.createElement('dialog');
  box.id = 'ask-panel';
  box.setAttribute('aria-labelledby', 'ask-title');
  const examples = es
    ? ['Un ogro con dos cabezas y cuatro brazos', 'Una moto voladora oxidada', 'Un mercado nocturno con lluvia', 'Un dragón de tres cabezas en un castillo en ruinas']
    : ['An ogre with two heads and four arms', 'A rusty flying motorbike', 'A night market in the rain', 'A three-headed dragon in a ruined castle'];
  box.innerHTML = `<header><h2 id="ask-title">${lang('Pide lo que quieras', 'Ask for anything')}</h2><button type="button" data-close aria-label="${lang('Cerrar', 'Close')}">✕</button></header>
  <details class="ask-link"><summary data-link></summary>
    <p class="ask-note"><a href="/help.html?lang=${es ? 'es' : 'en'}#tutorial" target="_blank" rel="noopener">${lang('¿Primera vez? Sigue el tutorial paso a paso', 'First time? Follow the step-by-step tutorial')}</a></p>
    <div class="ask-row" data-servers><button type="button" data-device hidden>${lang('Mi perfil local', 'My local profile')}</button><button type="button" data-server="deepseek">DeepSeek</button><button type="button" data-server="nan">nan.builders</button><button type="button" data-server="other">${lang('Otro servidor', 'Another server')}</button></div>
    <div data-form style="display:grid;gap:10px;margin-top:10px">
      <label>${lang('Dirección (URL) compatible con OpenAI', 'OpenAI-compatible address (URL)')}<input data-url inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="512" placeholder="https://…/v1"></label>
      <label>${lang('Modelo', 'Model')}<input data-model autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200"></label>
      <label class="ask-trust" data-trust-label hidden><input type="checkbox" data-trust><span>${lang('Es un servidor de mi red y acepto enviar la clave por HTTP, sin cifrar.', 'It is a server in my network and I accept sending the key over HTTP, unencrypted.')}</span></label>
      <p data-problem role="alert" hidden></p>
      <div data-key></div>
      <p class="ask-note" data-get hidden><a target="_blank" rel="noopener noreferrer"></a> <span></span></p>
      <p class="ask-note">${lang('Tu navegador envía la clave solo a esa dirección. Retrovisor no la guarda: al recargar la página hay que ponerla otra vez. Cada petición gasta saldo de tu cuenta.', 'Your browser sends the key only to that address. Retrovisor does not keep it: after a reload you type it again. Every request spends credit from your account.')}</p>
    </div>
  </details>
  <form>
    <label>${lang('Un personaje, un objeto, una escena o todo junto', 'A character, an object, a scene or all together')}<textarea data-idea maxlength="2000" rows="3"></textarea></label>
    <div class="ask-row" data-examples></div>
    <div class="ask-row" role="group" aria-label="${lang('Qué crear', 'What to create')}">
      <button type="button" data-kind="" aria-pressed="true">${lang('Según la idea', 'From the idea')}</button><button type="button" data-kind="character">${lang('Personaje', 'Character')}</button><button type="button" data-kind="object">${lang('Objeto', 'Object')}</button><button type="button" data-kind="scene">${lang('Escena', 'Scene')}</button>
    </div>
    <div class="ask-pair">
      <label>${lang('Gráficos', 'Graphics')}<select data-look><option value="">${lang('Según la idea', 'From the idea')}</option>${LOOKS.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>
      <label data-style-label hidden>${lang('Estilo del personaje', 'Character style')}<select data-style></select></label>
    </div>
    <div class="ask-row"><button data-go>${lang('Crear', 'Create')}</button><button type="button" data-stop hidden>${lang('Parar', 'Stop')}</button></div>
    <p data-status role="status"></p><ol data-steps></ol><div class="ask-row"><button type="button" data-voice hidden>${lang('Ponerle voz y exportar', 'Add a voice and export')}</button></div><p class="ask-note" data-cost></p>
  </form>`;
  document.body.append(box);
  const find = s => box.querySelector(s), idea = find('[data-idea]'), go = find('[data-go]'), stop = find('[data-stop]'), status = find('[data-status]'), steps = find('[data-steps]'), cost = find('[data-cost]');
  const url = find('[data-url]'), model = find('[data-model]'), trust = find('[data-trust]'), problem = find('[data-problem]'), link = find('.ask-link');
  const voice = find('[data-voice]');
  let kind = '', styles = [], job, timer, speaker;
  voice.onclick = () => { if (busy()) return; box.close(); void window.openCharacterPieces({ target: speaker, voice: true }); };

  const why = error => es ? error.message : inEnglish(error, modelTarget());

  // The connection
  function refresh() {
    const ready = modelReady();
    find('[data-link]').textContent = ready ? lang('Modelo: ', 'Model: ') + modelName() : lang('Conecta tu modelo: clave y dirección', 'Connect your model: key and address');
    find('[data-form]').hidden = usesDevice();
    find('[data-form]').style.display = usesDevice() ? 'none' : 'grid';
    const now = usesDevice() ? 'device' : Object.keys(SERVERS).find(id => SERVERS[id][1] === url.value) ?? 'other';
    for (const b of find('[data-servers]').children) b.setAttribute('aria-pressed', String((b.dataset.server ?? 'device') === now));
    const page = KEYS[now], get = find('[data-get]');
    get.hidden = !page;
    if (page) {
      get.firstElementChild.href = page;
      get.firstElementChild.textContent = lang('Conseguir una clave de ', 'Get a key from ') + SERVERS[now][0];
      get.lastElementChild.textContent = now === 'deepseek' ? lang('La cuenta necesita saldo: sin él la clave no funciona.', 'The account needs credit: without it the key does not work.') : '';
    }
    find('[data-examples]').hidden = Boolean(idea.value.trim());
    go.disabled = Boolean(job) || !ready || !idea.value.trim();
    go.title = ready ? '' : lang('Primero conecta tu modelo', 'Connect your model first');
  }
  function connect() {
    clearTimeout(timer);
    const local = privateEndpoint(url.value);
    find('[data-trust-label]').hidden = !local;
    problem.hidden = true;
    if (!url.value.trim() || !model.value.trim() || (local && !trust.checked)) { disconnectModel(); return; }
    try {
      const target = connectModel(find('[data-key]'), { url: url.value, model: model.value, consent: trust.checked ? local : undefined });
      save({ url: target.endpoint, model: target.model });
    } catch (error) {
      for (const input of [url, model]) if (resemblesSecret(input.value)) input.value = '';
      problem.textContent = why(error);
      problem.hidden = false;
    }
  }
  function choose(id) {
    const [, address, name] = SERVERS[id] ?? ['', '', ''];
    trust.checked = false;
    url.value = address;
    model.value = name;
    connect();
    refresh();
    if (!address) url.focus();
  }
  watchModel(() => {
    if (modelReady() && link.open && !usesDevice()) { link.open = false; idea.focus(); }
    refresh();
  });
  const typed = () => { clearTimeout(timer); timer = setTimeout(connect, 500); };
  url.oninput = () => { trust.checked = false; typed(); };
  model.oninput = typed;
  url.onchange = model.onchange = trust.onchange = connect;
  for (const b of box.querySelectorAll('[data-server]')) b.onclick = () => choose(b.dataset.server);
  find('[data-device]').hidden = !hasDevice();
  find('[data-device]').onclick = () => { useDevice(); link.open = false; refresh(); };
  if (!hasDevice()) {
    const last = saved();
    url.value = typeof last.url === 'string' ? last.url : DEEPSEEK_ENDPOINT;
    model.value = typeof last.model === 'string' ? last.model : DEEPSEEK_MODEL;
    connect();
  }

  // The request
  for (const text of examples) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.onclick = () => { idea.value = text; refresh(); idea.focus(); };
    find('[data-examples]').append(b);
  }
  for (const b of box.querySelectorAll('[data-kind]')) b.onclick = () => {
    kind = b.dataset.kind;
    for (const other of box.querySelectorAll('[data-kind]')) other.setAttribute('aria-pressed', String(other === b));
  };
  void Promise.resolve(characterTools()).then(tools => {
    styles = tools?.CHARACTER_STYLES ?? [];
    find('[data-style]').add(new Option(lang('Según la idea', 'From the idea'), ''));
    for (const { id, name, en } of tools?.CHARACTER_STYLES ?? []) find('[data-style]').add(new Option(lang(name, en), id));
    find('[data-style-label]').hidden = !tools;
  }).catch(error => console.warn('Retrovisor characters', error));
  idea.oninput = () => {
    if (resemblesSecret(idea.value)) { idea.value = ''; status.textContent = lang('Eso parece una clave. Va en «Conecta tu modelo».', 'That looks like a key. It goes in “Connect your model”.'); }
    refresh();
  };
  idea.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); find('form').requestSubmit(); } };

  const names = { character: lang('personaje', 'character'), object: lang('objeto', 'object'), scene: lang('escena', 'scene') };
  const doing = { design: lang('el modelo lo está diseñando', 'the model is designing it'), fix: lang('el modelo está corrigiendo su diseño', 'the model is fixing its design'), build: lang('montando las piezas', 'putting the pieces together') };
  find('form').onsubmit = async event => {
    event.preventDefault();
    const wish = idea.value.trim();
    if (go.disabled || !wish) return;
    if (busy()) { status.textContent = lang('Termina primero la edición abierta.', 'Finish the open edit first.'); return; }
    const mine = job = new AbortController(), { signal } = mine, started = Date.now();
    const spent = { requests: 0, input: 0, output: 0 };
    const count = used => {
      spent.requests++;
      spent.input += used?.input ?? 0;
      spent.output += used?.output ?? 0;
      const n = value => value.toLocaleString(es ? 'es-ES' : 'en-US');
      cost.textContent = spent.requests + (spent.requests === 1 ? lang(' petición', ' request') : lang(' peticiones', ' requests')) + (spent.input + spent.output ? ' · ' + n(spent.input) + lang(' tokens de entrada y ', ' tokens in and ') + n(spent.output) + lang(' de salida', ' out') : '');
    };
    steps.replaceChildren();
    cost.textContent = '';
    stop.hidden = false;
    let doingNow = lang('Leyendo tu idea', 'Reading your idea');
    const clock = () => { status.textContent = doingNow + ' · ' + Math.round((Date.now() - started) / 1000) + ' s'; };
    const ticking = setInterval(clock, 1000);
    clock();
    refresh();
    let made = 0, failed = 0, last = '';
    voice.hidden = true;
    speaker = undefined;
    try {
      let parts;
      if (kind) parts = [{ kind, brief: wish, name: wish.slice(0, 48), count: 1 }];
      else {
        let answer;
        try { answer = await askModel({ instructions: partsGuide, brief: wish }, { signal, short: true }); count(answer.usage); }
        catch (error) {
          // A clumsy reply is no reason to stop. A refused key is.
          if (signal.aborted || !/length|^invalid$/.test(error.code ?? '')) throw error;
          count(error.usage);
        }
        parts = readParts(answer?.value, wish);
      }
      const rows = parts.map(part => {
        const row = document.createElement('li');
        row.textContent = part.name + (part.count > 1 ? ' ×' + part.count : '') + ' · ' + names[part.kind];
        steps.append(row);
        return row;
      });
      const newcomers = [], spots = [], scenic = parts[0].kind === 'scene';
      const cast = [];
      for (const part of parts) if (part.kind !== 'scene') {
        part.first = cast.length;
        for (let n = 0; n < part.count; n++) cast.push({ name: part.name, size: part.size });
      }
      const together = parts.length > 1 || parts[0].count > 1;
      for (const [i, part] of parts.entries()) {
        rows[i].dataset.state = 'work';
        const say = (step, text) => { doingNow = part.name + ': ' + (text || doing[step]); clock(); };
        try {
          const built = await buildPart(part, { style: find('[data-style]').value || styleFor(wish + ' ' + part.brief, styles), wish, look: find('[data-look]').value, signal, say, count, together, cast, spots });
          if (part.kind !== 'scene') newcomers.push(...built);
          rows[i].dataset.state = 'done';
          made++;
          speaker = built.findLast(group => group?.userData.character) ?? speaker;
          voice.hidden = !speaker;
        } catch (error) {
          rows[i].dataset.state = 'fail';
          if (signal.aborted || !made && i === parts.length - 1) throw error;
          failed++;
          last = why(error);
        }
      }
      if (scenic && newcomers.length) approach(newcomers);
      status.textContent = failed
        ? lang('Creado en parte. No se ha podido montar lo marcado con ✕: ', 'Partly created. What has a ✕ could not be built: ') + last
        : lang('Creado. Ya está en tu escena: puedes moverlo, editarlo, deshacerlo con Ctrl+Z o exportarlo.', 'Created. It is in your scene: move it, edit it, undo it with Ctrl+Z or export it.');
      if (made) window.openSceneWorkspace?.();
    } catch (error) {
      status.textContent = signal.aborted ? lang('Parado. Una petición ya enviada puede gastar saldo.', 'Stopped. A request already sent may still cost credit.') : why(error);
    } finally {
      clearInterval(ticking);
      if (job === mine) job = undefined;
      stop.hidden = true;
      refresh();
    }
  };
  stop.onclick = () => job?.abort();
  box.addEventListener('ask:refresh', refresh);
  // The keys of the editor stay asleep while someone types here.
  box.onkeydown = event => { event.stopPropagation(); if (event.key === 'Escape') box.close(); };
  // Closing only hides it: the key stays until the page is left.
  find('[data-close]').onclick = () => box.close();
  refresh();
  return box;
}

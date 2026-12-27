// "Ask for anything": one sentence, a language model of the person's own, and
// the character, object or scene appears in the editor.
import './panel.css';
import { resemblesSecret } from '../agent/direct-target.js';
import { getLang } from '../shared/i18n.js';
import { state } from '../shared/state.js';
import { selectMesh } from '../viewport/selection.js';
import { buildPart, busy, characterTools } from './build.js';
import { askModel, canThink, modelError, modelLine, modelReady, openModelSettings } from './model.js';
import { approach, gather, lineUp, makeRoom } from './place.js';
import { styleFor } from './words.js';
import { followHost, showFace } from './touch.js';
import { partsGuide, readParts } from './parts.js';
import { share } from './share.js';

const LOOKS = [['psx', 'PS1'], ['n64', 'Nintendo 64'], ['dreamcast', 'Dreamcast'], ['ps2', 'PS2'], ['ps2plus', 'PS2+'], ['ps3', 'PS3']];

let panel;

export function openAsk({ idea } = {}) {
  panel ??= create();
  if (idea) panel.querySelector('[data-idea]').value = String(idea).slice(0, 2000);
  if (!panel.open) panel.show();
  panel.dispatchEvent(new Event('ask:refresh'));
  panel.querySelector('[data-idea]').focus();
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
  <p data-link></p>
  <form>
    <label>${lang('Un personaje, un objeto, una escena o todo junto', 'A character, an object, a scene or all together')}<textarea data-idea maxlength="2000" rows="3"></textarea></label>
    <div class="ask-row" data-examples></div>
    <div class="ask-row" role="group" aria-label="${lang('Qué crear', 'What to create')}">
      <button type="button" data-kind="" aria-pressed="true">${lang('Según la idea', 'From the idea')}</button><button type="button" data-kind="character">${lang('Personaje', 'Character')}</button><button type="button" data-kind="object">${lang('Objeto', 'Object')}</button><button type="button" data-kind="scene">${lang('Escena', 'Scene')}</button>
    </div>
    <div class="ask-pair">
      <label>${lang('Gráficos', 'Graphics')}<select data-look><option value="">${lang('Esculpido y suave', 'Sculpted and smooth')}</option><option value="pieces">${lang('Por piezas, según la idea', 'In pieces, from the idea')}</option>${LOOKS.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>
      <label data-style-label hidden>${lang('Estilo del personaje', 'Character style')}<select data-style></select></label>
    </div>
    <label data-care-label hidden>${lang('Calidad', 'Quality')}<select data-care><option value="deep">${lang('Con calma: el modelo piensa antes (unos minutos)', 'Careful: the model thinks first (a few minutes)')}</option><option value="">${lang('Rápido: menos detalle (unos segundos)', 'Quick: less detail (a few seconds)')}</option></select></label>
    <div class="ask-row"><button data-go>${lang('Crear', 'Create')}</button><button type="button" data-stop hidden>${lang('Parar', 'Stop')}</button></div>
    <p data-status role="status"></p><ol data-steps></ol><div class="ask-row"><button type="button" data-voice hidden>${lang('Ponerle voz y exportar', 'Add a voice and export')}</button></div><p class="ask-note" data-cost></p>
  </form>`;
  document.body.append(box);
  const find = s => box.querySelector(s), idea = find('[data-idea]'), go = find('[data-go]'), stop = find('[data-stop]'), status = find('[data-status]'), steps = find('[data-steps]'), cost = find('[data-cost]');
  const voice = find('[data-voice]');
  let kind = '', styles = [], job, timer, speaker;
  voice.onclick = () => { if (busy()) return; box.close(); void window.openCharacterPieces({ target: speaker, voice: true }); };

  function refresh() {
    find('[data-examples]').hidden = Boolean(idea.value.trim());
    go.disabled = Boolean(job) || !idea.value.trim();
  }
  const care = find('[data-care]'), QUICK = 'retrovisor.ask.quick';
  try { if (localStorage.getItem(QUICK)) care.value = ''; } catch { /* Only for this time. */ }
  care.onchange = () => { try { if (care.value) localStorage.removeItem(QUICK); else localStorage.setItem(QUICK, '1'); } catch { /* Same. */ } };
  modelLine(find('[data-link]'), { tell: () => { find('[data-care-label]').hidden = !canThink(); } });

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
    if (resemblesSecret(idea.value)) { idea.value = ''; status.textContent = lang('Eso parece una clave. Va en «Configurar API key».', 'That looks like a key. It goes in “Set up API key”.'); }
    refresh();
  };
  idea.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); find('form').requestSubmit(); } };

  const names = { character: lang('personaje', 'character'), object: lang('objeto', 'object'), scene: lang('escena', 'scene') };
  const doing = { imagine: lang('el modelo imagina varias versiones', 'the model is imagining several versions'), think: lang('el modelo lo piensa con calma, puede tardar un par de minutos', 'the model is thinking it over, it can take a couple of minutes'), design: lang('el modelo lo está diseñando', 'the model is designing it'), fix: lang('el modelo está corrigiendo su diseño', 'the model is fixing its design'), build: lang('montando las piezas', 'putting the pieces together'), finish: lang('esculpiendo y dando el acabado', 'sculpting and finishing') };
  find('form').onsubmit = async event => {
    event.preventDefault();
    const wish = idea.value.trim();
    if (go.disabled || !wish) return;
    if (!modelReady()) { void openModelSettings(); return; }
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
    let made = 0, failed = 0, last = '', oven;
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
      const newcomers = [], spots = [], carriers = [];
      let thing;
      const scenic = parts[0].kind === 'scene';
      const cast = [];
      for (const part of parts) if (part.kind !== 'scene' && !part.shared) {
        part.first = cast.length;
        for (let n = 0; n < part.count; n++) cast.push({ name: part.name, size: part.size, flies: part.flies, brief: n ? undefined : part.brief });
      }
      const bare = !state.userObjects.children.length, look = find('[data-look]').value;
      // The graphics of a console are made of plain pieces.
      if (!look) oven = (await import('./clay-object.js')).openKiln();
      const together = parts.length > 1 || parts[0].count > 1;
      for (const [i, part] of parts.entries()) {
        rows[i].dataset.state = 'work';
        const say = (step, text) => { doingNow = part.name + ': ' + (step === 'finish' ? doing.finish + (text ? ' ' + text : '') : text || doing[step]); clock(); };
        try {
          const built = await buildPart(part, { style: find('[data-style]').value || styleFor(wish + ' ' + part.brief, styles, parts.look), wish, look: look === 'pieces' ? '' : look, oven, signal, say, count, together, cast: scenic ? cast : undefined, spots, parts, deep: Boolean(care.value) && canThink() });
          part.groups = built;
          if (part.kind !== 'scene') newcomers.push(...built);
          if (part.shared) [thing] = built;
          if (part.carries) carriers.push(...built);
          rows[i].dataset.state = 'done';
          made++;
          speaker = built.findLast(group => group?.userData.character) ?? speaker;
          voice.hidden = !speaker;
        } catch (error) {
          rows[i].dataset.state = 'fail';
          if (signal.aborted || !made && i === parts.length - 1) throw error;
          failed++;
          last = modelError(error);
        }
      }
      if (thing && carriers.length > 1) share(thing, carriers, spots);
      const people = newcomers.some(group => group?.userData.character);
      if (bare && !scenic && (people || newcomers.length > 1)) {
        const { backdrop } = await import('../agent/flash-object-panel.js');
        backdrop();
        const guests = parts.filter(part => part.host?.groups && part.groups);
        if (newcomers.length > 1 && carriers.length < 2) {
          const free = newcomers.filter(group => !guests.some(part => part.groups.includes(group)));
          lineUp(free, { close: parts.group === 'close', round: parts.group === 'round' });
          // Whoever is on somebody who is on something goes with all of them.
          const root = part => { let one = part, left = 12; while (one.host && left--) one = one.host; return one; };
          for (const host of new Set(guests.map(part => part.host))) {
            if (host.lifted !== undefined) { host.groups[0].position.y = host.lifted; host.groups[0].updateMatrixWorld(true); }
            const own = guests.filter(part => part.host === host), loose = own.filter(part => !part.placed), top = root(host), cluster = [top.groups?.[0] ?? host.groups[0], ...guests.filter(part => root(part) === top).flatMap(part => part.groups)];
            if (loose.length) gather(host.groups[0], loose.flatMap(part => part.groups.map(group => ({ group, within: part.within, ends: part.ends, how: part.how, flies: part.flies }))));
            for (const part of own) followHost(part);
            makeRoom(cluster, free.filter(group => !cluster.includes(group)));
          }
          const tops = new Set(guests.map(root)), held = guests.filter(part => part.placed && !part.joins?.some(({ body }) => ['seat', 'belly', 'back'].includes(body)));
          if (tops.size === 1 && free.length === 1 && held.length && showFace(free[0], held.flatMap(part => part.groups))) for (const part of guests) followHost(part);
          // The panel of properties read their places before they moved.
          selectMesh(newcomers.at(-1));
        }
      }
      if (newcomers.length && (scenic || bare && (people || newcomers.length > 1))) approach(newcomers, { flying: spots.some(spot => spot?.flies), room: spots.room, hosts: spots.map(spot => spot?.host).filter(Boolean), landmark: spots.landmark });
      if (newcomers.length) (await import('../viewport/scene-settings.js')).refreshShadows();
      status.textContent = failed
        ? lang('Creado en parte. No se ha podido montar lo marcado con ✕: ', 'Partly created. What has a ✕ could not be built: ') + last
        : lang('Creado. Ya está en tu escena: puedes moverlo, editarlo, deshacerlo con Ctrl+Z o exportarlo.', 'Created. It is in your scene: move it, edit it, undo it with Ctrl+Z or export it.');
      if (made) window.openSceneWorkspace?.();
    } catch (error) {
      status.textContent = signal.aborted ? lang('Parado. Una petición ya enviada puede gastar saldo.', 'Stopped. A request already sent may still cost credit.') : modelError(error);
    } finally {
      oven?.close();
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
  find('[data-close]').onclick = () => box.close();
  refresh();
  return box;
}

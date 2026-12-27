// The studio of characters: a sentence, a style, how many of each limb, and the
// parts, sizes and colours, before it enters the scene. Puppets have a cast to
// use or cross in place of the parts. Any of them takes a voice and leaves as a GLB.
import { askCalmly } from '../puppets/tailor/ask.js';
import './panel.css';
import { getLang } from '../shared/i18n.js';
import { speakEnglish } from '../shared/english.js';
import { addCharacter, bakeCharacter, CHARACTER_STYLES, openStyle, styleOf } from './api.js';
import { CLIPS } from './bake/gestos.js';
import EXAMPLES from './examples.json';
import { leer } from './engine/leer.js';
import { COLOURS, COUNTS, countOf, PARTS, partWord, SIZES, withCount } from './plan.js';
import { characterOf } from './scene.js';
import { characterStage } from './stage.js';
import { companyBrief, freshTake, missing, mountBrief, onlyAsked, takesBrief, withTake } from './takes.js';
import WORDS from './words-en.js';
import { mouthOf, openAudio, VOICE_LIMIT, voiceName } from './voices.js';

// How far a file has come: the clips it acts, the voices and the steps after them.
const AFTER_CLIPS = 8;
// The box where anybody types a key is another module, and may not be there.
const ASK = import.meta.glob('../ask/model.js');
const KINDS = 'audio/*,.mp3,.wav,.ogg,.m4a';
let last;

export function openCharacterPieces({ plan: wanted, style: look, target = characterOf(), voice = false } = {}) {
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
      <div class="cp-row"><button data-main data-create hidden></button><button data-guide>${lang('Copiar instrucciones', 'Copy instructions')}</button></div>
      <p data-link></p>
      <details><summary>${lang('Pegar o ver la ficha', 'Paste or see the plan')}</summary>
        <textarea data-plan rows="7" spellcheck="false" aria-label="${lang('Ficha', 'Plan')}"></textarea>
        <div class="cp-row"><button data-build>${lang('Montar', 'Build')}</button><button data-show>${lang('Ver la de este', 'Show this one')}</button></div></details>
      <p data-note role="status"></p></fieldset>
    <fieldset><legend>${lang('Estilo', 'Style')}</legend><p>${lang('De cuerpo entero, por piezas', 'Full body, from parts')}</p><div class="cp-row" data-styles></div><p>${lang('Marionetas', 'Puppets')}</p><div class="cp-row" data-puppet-styles></div></fieldset>
    <fieldset data-cast hidden><legend>${lang('Ya hechas', 'Ready made')}</legend>
      <label>${lang('Elige una', 'Choose one')}<select data-ready></select></label>
      <div class="cp-born"><label>${lang('Cruzar la que ves con', 'Cross the one you see with')}<select data-partner></select></label>
      <div class="cp-row"><button data-cross>${lang('Cruzar', 'Cross')}</button><button data-invent>${lang('Inventar otra al azar', 'Invent another at random')}</button></div></div></fieldset>
    <fieldset data-counts data-parts-only><legend>${lang('Cuántos', 'How many')}</legend></fieldset>
    <details class="cp-group" data-parts-only><summary>${lang('Tamaños', 'Sizes')}</summary><div data-sizes></div></details>
    <details class="cp-group" data-parts-only><summary>${lang('Piezas', 'Parts')}</summary><div data-parts></div></details>
    <details class="cp-group" data-parts-only><summary>${lang('Colores', 'Colours')}</summary><div data-colours></div></details>
    <details class="cp-group" data-parts-only><summary>${lang('Ejemplos', 'Examples')}</summary><div class="cp-row" data-examples></div></details>
    <details class="cp-group" data-voice><summary>${lang('Voz y exportar', 'Voice and export')}</summary>
      <p>${lang('Retrovisor no crea voces. Trae tu audio, grabado o hecho con otro programa, y la boca lo sigue. Cada audio es una animación con su nombre, en la escena y en el GLB, que no llevan el sonido.', 'Retrovisor does not create voices. Bring your own audio, recorded or made with another program, and the mouth follows it. Each audio is an animation with its name, in the scene and in the GLB, which do not carry the sound.')} <a href="/help.html?lang=${es ? 'es' : 'en'}#voz" target="_blank" rel="noopener">${lang('Cómo se hace, paso a paso', 'How to do it, step by step')}</a></p>
      <label class="cp-file">${lang('Añadir audios (MP3, WAV…)', 'Add audio (MP3, WAV…)')}<input type="file" data-audio accept="${KINDS}" multiple></label>
      <ul data-voices></ul>
      <label>${lang('Calidad del archivo', 'File quality')}<select data-quality><option value="video">${lang('Para vídeo', 'For video')}</option><option value="juego">${lang('Ligero', 'Light')}</option></select></label>
      <div class="cp-row"><button data-main data-export>${lang('Descargar GLB', 'Download GLB')}</button></div>
      <p data-export-note role="status"></p></details>
  </section></div>`;
  const find = s => dialog.querySelector(s), canvas = find('canvas'), status = find('[data-status]'), note = find('[data-note]'), says = find('[data-says]'), insert = find('[data-insert]');
  const closed = new AbortController();
  speakEnglish(dialog);
  document.body.append(dialog);
  dialog.showModal();
  let stage, plan, style, tools, busy = false, turn = 0;
  try { stage = characterStage(canvas); }
  catch { status.textContent = lang('Este navegador no puede dibujar en 3D.', 'This browser cannot draw in 3D.'); }
  insert.textContent = kept ? lang('Cambiar en la escena', 'Update in the scene') : lang('Añadir a la escena', 'Add to the scene');

  const pause = () => new Promise(done => setTimeout(done, 20));
  const unknown = notices => notices.length ? lang('No conozco: ', 'I do not know: ') + notices.join(', ') + '.' : '';
  // What was on stage in each kind of style: a plan of parts means nothing to a puppet.
  const seen = {};
  const refreshers = [], onParts = refresh => refreshers.push(read => { if (read) refresh(read); });
  async function show(next, { keepView = false, look = style } = {}) {
    if (!stage || busy || !next && !CHARACTER_STYLES.find(s => s.id === look)?.puppet) return false;
    const mine = ++turn;
    status.textContent = lang('Montando…', 'Building…');
    insert.disabled = true;
    await pause();
    if (mine !== turn || !dialog.open) return false;
    let opened;
    try {
      opened = await openStyle(look);
      if (mine !== turn || !dialog.open) return false;
      next ??= opened.examples[0].plan;
      stage.show(opened.create(next), { keepView });
    }
    catch (error) {
      console.error('Character parts', error);
      status.textContent = lang('No se ha podido montar.', 'It could not be built.');
      insert.disabled = !plan;
      return false;
    }
    plan = next;
    style = look;
    tools = opened;
    last = { plan, style };
    seen[tools.puppet ? style : 'parts'] = last;
    says.textContent = '';
    status.textContent = '';
    find('[data-name]').textContent = [stage.who.f.nombre, stage.who.f.que].filter(Boolean).join(' · ');
    insert.disabled = false;
    dialog.dataset.shown = stage.who.f.nombre;
    dialog.dataset.puppet = String(!!tools.puppet);
    find('h2').textContent = tools.puppet ? lang('Marionetas', 'Puppets') : lang('Personajes por piezas', 'Characters from parts');
    for (const refresh of refreshers) refresh(tools.puppet ? undefined : leer(plan));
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
  for (const { id, name, en, puppet } of CHARACTER_STYLES) {
    const b = document.createElement('button');
    b.dataset.style = id;
    // Under its own heading, a puppet does not need the word again.
    b.textContent = lang(puppet ? name.replace(/^Marioneta (de la |del |de )?/, '').replace(/^./, c => c.toUpperCase()) : name, en.replace(' puppet', ''));
    b.onclick = () => {
      const same = !puppet && !tools?.puppet;
      if (!busy) void show(same ? plan : seen[puppet ? id : 'parts']?.plan ?? (puppet ? undefined : structuredClone(EXAMPLES[0])), { keepView: same, look: id });
    };
    find(puppet ? '[data-puppet-styles]' : '[data-styles]').append(b);
    refreshers.push(() => b.setAttribute('aria-pressed', String(id === style)));
  }

  // The cast of the puppets
  const cast = find('[data-cast]'), ready = find('[data-ready]'), partner = find('[data-partner]');
  let listed;
  refreshers.push(() => {
    cast.hidden = !tools.puppet;
    for (const e of dialog.querySelectorAll('[data-parts-only]')) e.hidden = !!tools.puppet;
    dialog.querySelector('[data-action=andar]').hidden = !!tools.puppet;
    dialog.querySelector('[data-action=bailar]').hidden = !!tools.puppet && !stage.who.hacer;
    if (!tools.puppet) return;
    if (listed !== tools) {
      listed = tools;
      const options = () => tools.examples.map(({ name, what }, i) => new Option([name, what].filter(Boolean).join(' · '), i));
      ready.replaceChildren(new Option(lang('Una nueva', 'A new one'), ''), ...options());
      partner.replaceChildren(...options());
      partner.value = String(Math.min(1, tools.examples.length - 1));
      find('.cp-born').hidden = !tools.cross;
    }
    ready.value = String(tools.examples.findIndex(e => e.plan === plan));
    if (ready.selectedIndex < 0) ready.value = '';
  });
  ready.onchange = () => { const one = tools.examples[ready.value]; if (ready.value !== '' && one) void show(one.plan); };
  const born = make => {
    let next;
    try { next = make(); }
    catch (error) { console.error('Puppets', error); note.textContent = lang('No se ha podido montar.', 'It could not be built.'); return; }
    note.textContent = '';
    void show(next);
  };
  find('[data-cross]').onclick = () => { if (!busy) born(() => tools.cross(plan, tools.examples[partner.value].plan)); };
  find('[data-invent]').onclick = () => { if (!busy) born(() => tools.invent()); };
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
    onParts(read => { const n = COUNTS[what].get(read); value.textContent = n; less.disabled = n <= min; more.disabled = n >= max; });
  }
  for (const { label, min, max, get, set } of SIZES) {
    const e = row(label, Object.assign(document.createElement('input'), { type: 'range', min, max, step: 0.05 }), '[data-sizes]');
    e.onchange = () => edit(p => set(p, +e.value));
    onParts(read => { e.value = get(read); });
  }
  for (const field of PARTS) {
    const e = row(field.label, document.createElement('select'), '[data-parts]');
    for (const word of field.words) e.add(new Option(lang(word, WORDS[word] ?? word), word));
    e.onchange = () => edit(p => field.set(p, e.value));
    onParts(() => { e.value = partWord(structuredClone(plan), field); });
  }
  for (const [key, label] of Object.entries(COLOURS)) {
    const e = row(label, Object.assign(document.createElement('input'), { type: 'color' }), '[data-colours]');
    e.onchange = () => edit(p => { p.colores = { ...p.colores, [key]: e.value }; });
    onParts(read => { e.value = read.colores[key] ?? '#888888'; });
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
  const idea = find('[data-idea]'), text = find('[data-plan]'), create = find('[data-create]');
  async function take(answer) {
    let read;
    try { read = tools.read(answer); }
    catch (error) { note.textContent = lang(error.message, 'The reply does not hold a complete character. Try again.'); return; }
    if (await show(read.plan)) note.textContent = unknown(read.notices);
  }
  find('[data-build]').onclick = () => take(text.value);
  find('[data-show]').onclick = () => { text.value = JSON.stringify(plan, null, 1); };
  const rides = () => tools.id === 'marioneta-espuma' ? mountBrief(idea.value) : '';
  find('[data-guide]').onclick = async () => {
    const { instructions, brief } = tools.prompt(idea.value || lang('[Describe aquí tu personaje]', '[Describe your character here]')), prompt = instructions + '\n\n' + (tools.puppet ? takesBrief(brief) + companyBrief(idea.value) + rides() : brief);
    try { await navigator.clipboard.writeText(prompt); note.textContent = lang('Copiadas. Pégalas en cualquier modelo y trae aquí su respuesta.', 'Copied. Paste them into any model and bring its answer here.'); }
    catch { find('.cp-tools details').open = true; text.value = prompt; text.select(); note.textContent = lang('Copia el texto seleccionado con Ctrl+C.', 'Copy the selected text with Ctrl+C.'); }
  };
  async function connect() {
    const load = ASK['../ask/model.js'], model = load && await load();
    if (!dialog.open || !stage || !model) return;
    model.modelLine(find('[data-link]'));
    create.hidden = false;
    create.textContent = lang('Crear', 'Create');
    const ready = () => { create.disabled = busy || !tools || !idea.value.trim(); };
    refreshers.push(ready);
    idea.oninput = ready;
    ready();
    // Only a person starts a request.
    create.onclick = async event => {
      if (!event.isTrusted || create.disabled) return;
      if (!model.modelReady()) { void model.openModelSettings(); return; }
      busy = true;
      ready();
      note.textContent = tools.puppet ? model.canThink?.() ? lang('El modelo piensa la marioneta con calma. Suele tardar menos de un minuto…', 'The model is thinking the puppet over. It usually takes less than a minute…') : lang('El modelo está inventando la marioneta…', 'The model is inventing the puppet…') : lang('El modelo está eligiendo las piezas…', 'The model is choosing the parts…');
      let answer, failed;
      try { const question = tools.prompt(idea.value);
        // It comes out different each time it is asked for.
        question.brief = withTake(question.brief, await freshTake(model, idea.value, { signal: closed.signal }), { parts: !tools.puppet }) + (tools.puppet ? companyBrief(idea.value) + rides() : '');
        answer = (await (tools.puppet ? askCalmly(model, question, { signal: closed.signal, lacks: card => missing(idea.value, card), onQuick: () => { note.textContent = lang('Está tardando demasiado: pido una respuesta rápida…', 'It is taking too long: asking for a quick answer…'); }, onAgain: () => { note.textContent = lang('La respuesta ha llegado a medias: la pido otra vez…', 'The answer came half empty: asking again…'); } }) : model.askModel(question, { signal: closed.signal }))).value; }
      catch (error) { failed = error; }
      busy = false;
      if (!dialog.open) return;
      ready();
      if (failed) note.textContent = model.modelError(failed);
      else await take(tools.puppet ? onlyAsked(idea.value, answer) : answer);
    };
  }

  insert.onclick = async () => {
    if (busy || !plan) return;
    busy = true;
    insert.disabled = true;
    stage.hush();
    says.textContent = '';
    try {
      await addCharacter(plan, { style, voices, replace: kept ? target : undefined, onProgress: line => { status.textContent = line + '…'; } });
      dialog.close();
    } catch (error) {
      console.error('Character parts', error);
      status.textContent = lang('No se ha podido añadir a la escena.', 'It could not be added to the scene.');
    }
    busy = false;
    insert.disabled = false;
  };

  // Recorded voices. The sound stays in this window; the character keeps the movement of the mouth.
  const voices = (kept?.voices ?? []).map(v => ({ ...v })), exportNote = find('[data-export-note]'), exporting = find('[data-export]');
  function listVoices() {
    find('[data-voices]').replaceChildren(...voices.map(voice => {
      const line = document.createElement('li'), name = document.createElement('span'), play = document.createElement('button'), drop = document.createElement('button');
      name.textContent = voice.name;
      play.textContent = '▶';
      play.setAttribute('aria-label', lang('Probar ', 'Try ') + voice.name);
      play.onclick = () => { if (busy) return; says.textContent = ''; stage?.sing(voice.mouth, voice.sound); };
      drop.textContent = '✕';
      drop.setAttribute('aria-label', lang('Quitar ', 'Remove ') + voice.name);
      drop.onclick = () => { if (busy) return; stage?.hush(); voices.splice(voices.indexOf(voice), 1); listVoices(); };
      line.append(name, play, drop);
      return line;
    }));
  }
  find('[data-audio]').onchange = async event => {
    const files = [...event.target.files], wrong = [];
    event.target.value = '';
    exportNote.textContent = lang('Leyendo el audio…', 'Reading the audio…');
    for (const file of files) {
      if (voices.length >= VOICE_LIMIT.count) { wrong.push(lang(`caben ${VOICE_LIMIT.count} audios`, `${VOICE_LIMIT.count} audios fit`)); break; }
      try {
        const sound = await openAudio(await file.arrayBuffer());
        if (sound.duration > VOICE_LIMIT.seconds) { wrong.push(file.name + lang(' dura más de 3 minutos', ' is longer than 3 minutes')); continue; }
        const mouth = Array.from(mouthOf(sound), v => Math.round(v * 100) / 100);
        voices.push({ name: voiceName(file.name, [...CLIPS.map(c => c.nombre), ...voices.map(v => v.name)]), mouth, sound });
      } catch { wrong.push(lang('no se puede abrir ', 'cannot open ') + file.name); }
    }
    if (!dialog.open) return;
    exportNote.textContent = wrong.length ? lang('Ojo: ', 'Note: ') + wrong.join('; ') + '.' : '';
    listVoices();
  };
  listVoices();

  exporting.onclick = async () => {
    if (busy || !plan) return;
    busy = true;
    insert.disabled = exporting.disabled = true;
    stage.hush();
    says.textContent = '';
    let step = 0;
    const steps = CLIPS.length + voices.length + AFTER_CLIPS, name = stage.who.f.nombre || lang('personaje', 'character');
    try {
      const { bytes, facts } = await bakeCharacter(plan, { style, voices, quality: find('[data-quality]').value, height: tools.puppet ? 1.7 : undefined, onProgress: line => { status.textContent = `${line}… ${Math.min(99, Math.round(++step / steps * 100))} %`; } });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }));
      link.download = (name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'personaje') + '.glb';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      exportNote.textContent = lang(`Descargado: ${facts.clips.length} animaciones, ${facts.mb} MB.`, `Downloaded: ${facts.clips.length} animations, ${facts.mb} MB.`);
    } catch (error) {
      console.error('Character export', error);
      exportNote.textContent = lang('No se ha podido preparar el archivo. Prueba con la calidad ligera.', 'The file could not be prepared. Try the light quality.');
    }
    status.textContent = '';
    busy = false;
    insert.disabled = exporting.disabled = false;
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

  const start = wanted || look ? { plan: wanted ?? (last?.style === look ? last.plan : undefined), style: look } : kept ?? last ?? { plan: EXAMPLES[0], style: 'dibujo' };
  style = styleOf(look ?? start.style, start.plan);
  if (voice) find('[data-voice]').open = true;
  // A ready-made puppet stays the same object, so that the list knows which one it is.
  void show(CHARACTER_STYLES.find(s => s.id === style)?.puppet ? start.plan : structuredClone(start.plan ?? EXAMPLES[0]));
  void connect();
}

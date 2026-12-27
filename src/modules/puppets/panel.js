// The puppet studio: a small theatre, a cast, and a card for any new character.
import './panel.css';
import { askModel, canThink, modelError, modelLine, modelReady, openModelSettings } from '../ask/model.js';
import { getLang } from '../shared/i18n.js';
import { speakEnglish } from '../shared/english.js';
import { puppetFromCard, readCard } from './card.js';
import CARDS from './cards.json';
import { CAST } from './cast.js';
import { everybody } from '../characters/company.js';
import { companyBrief, freshTake, missing, mountBrief, takesBrief, withTake } from '../characters/takes.js';
import { puppetBrief } from './guide.js';
import { askCalmly } from './tailor/ask.js';
import { sheetGuide } from './tailor/guide.js';
import { isSheet, readSheet } from './tailor/read.js';
import { ownCards } from './own.js';
import { createTheatre } from './stage.js';

const VIDEO = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'];

export function openPuppetStudio({ puppet: wanted } = {}) {
  if (document.getElementById('puppet-studio')) return;
  const es = getLang() === 'es', n = es ? 0 : 1, lang = (a, b) => es ? a : b, dialog = document.createElement('dialog');
  dialog.id = 'puppet-studio';
  dialog.setAttribute('aria-labelledby', 'puppet-studio-title');
  dialog.innerHTML = `<header><h2 id="puppet-studio-title">${lang('Marionetas', 'Puppets')}</h2><button data-close aria-label="${lang('Cerrar', 'Close')}">✕</button></header>
  <div class="pu-body"><section class="pu-stage">
    <div class="pu-view"><canvas tabindex="0" aria-label="${lang('Teatrillo con las marionetas. Arrastra para girarlo.', 'Theatre with the puppets. Drag to turn it.')}"></canvas><p data-says aria-live="polite"></p><p data-status role="status"></p></div>
    <div class="pu-row"><button data-main data-talk disabled>▶ ${lang('Que hable', 'Make it talk')}</button><button data-behind aria-pressed="false">↻ ${lang('Ver por detrás', 'See from behind')}</button><button data-image disabled>↓ ${lang('Imagen', 'Picture')}</button><button data-video disabled>● ${lang('Grabar vídeo', 'Record video')}</button><button data-voice disabled>♪ ${lang('Voz y GLB', 'Voice and GLB')}</button><button data-full>⛶ ${lang('Pantalla completa', 'Full screen')}</button></div>
  </section><section class="pu-tools">
    <fieldset><legend>${lang('Crear una marioneta', 'Create a puppet')}</legend>
      <label>${lang('Descríbela en una frase', 'Describe it in one sentence')}<input data-idea maxlength="300" placeholder="${lang('una aspiradora enamorada', 'a vacuum cleaner in love')}"></label>
      <div class="pu-row"><button data-main data-create disabled>${lang('Crear', 'Create')}</button><button data-stop hidden>${lang('Parar', 'Stop')}</button></div>
      <p data-link></p>
      <details><summary>${lang('Pegar o editar una ficha', 'Paste or edit a card')}</summary>
        <p>${lang('Sin clave: copia las instrucciones, llévalas a cualquier chat de IA y pega aquí su respuesta.', 'Without a key: copy the instructions, take them to any AI chat and paste its reply here.')}</p>
        <button data-guide>${lang('Copiar instrucciones', 'Copy instructions')}</button>
        <textarea data-card rows="8" spellcheck="false" aria-label="${lang('Ficha', 'Card')}"></textarea>
        <div class="pu-row"><button data-build>${lang('Montar marioneta', 'Build puppet')}</button><button data-show>${lang('Ver la ficha de esta', 'Show the card of this one')}</button></div></details>
      <p data-note role="status"></p></fieldset>
    <fieldset data-mine hidden><legend>${lang('Las tuyas', 'Yours')}</legend><div class="pu-list" data-own></div><button data-forget disabled>${lang('Borrar la elegida', 'Delete the chosen one')}</button></fieldset>
    <fieldset><legend>${lang('Hechas a mano', 'Made by hand')}</legend><div class="pu-list" data-cast></div></fieldset>
    <fieldset><legend>${lang('Nacidas de una frase', 'Born from a sentence')}</legend><div class="pu-list" data-cards></div></fieldset>
    <fieldset><legend>${lang('Ajustes', 'Settings')}</legend>
      <label>${lang('Boca', 'Mouth')}<input data-mouth type="range" min="0" max="1" step=".01" value="0"></label>
      <label>${lang('Largo del pelo', 'Length of the fur')}<input data-fur type="range" min="0" max="1.6" step=".01" value="1"></label>
      <label>${lang('Color', 'Colour')}<input data-tone type="range" min="-3.14" max="3.14" step=".01" value="0"></label></fieldset>
    <p class="pu-note">${lang('Para llevarte una a otro programa, elígela y pulsa «Voz y GLB». Allí las telas se ven algo más sencillas.', 'To take one to another program, choose it and press “Voice and GLB”. The fabrics look a little simpler there.')}</p>
  </section></div>`;
  const find = s => dialog.querySelector(s), canvas = find('canvas'), status = find('[data-status]'), says = find('[data-says]'), note = find('[data-note]');
  const own = ownCards(), closed = new AbortController();
  speakEnglish(dialog);
  document.body.append(dialog);
  dialog.showModal();
  let theatre, audio, recording, spare = 0, turn = 0;
  try { theatre = createTheatre(canvas); }
  catch { status.textContent = lang('Este navegador no puede dibujar en 3D.', 'This browser cannot draw in 3D.'); }

  const stopRecording = () => { if (recording && recording.state !== 'inactive') recording.stop(); };
  const spoken = f => ({ ...f, what: f.what[n], say: f.say[n] });
  const cardOf = id => own.get(id) ?? (Object.hasOwn(CARDS, id) ? (es ? CARDS[id] : { ...CARDS[id], ...CARDS[id].en }) : undefined);
  const titleOf = card => String(card.what || card.name || '?').slice(0, 60);
  const known = id => CAST.some(f => f.id === id) || !!cardOf(id);
  const pause = () => new Promise(done => setTimeout(done));

  const buttons = new Map();
  function button(id, label, place) {
    const b = document.createElement('button');
    b.dataset.puppet = id;
    b.textContent = label;
    b.onclick = () => show(id);
    buttons.set(id, b);
    find(place).append(b);
  }
  button('all', lang('Todas juntas', 'All together'), '[data-cast]');
  for (const f of CAST) button(f.id, f.name + ' · ' + f.what[n], '[data-cast]');
  for (const id of Object.keys(CARDS)) button(id, titleOf(cardOf(id)), '[data-cards]');
  function listOwn() {
    for (const [id, b] of buttons) if (id.startsWith('own-')) { b.remove(); buttons.delete(id); }
    for (const { id, card } of own.list()) button(id, titleOf(card), '[data-own]');
    find('[data-mine]').hidden = !own.list().length;
  }
  listOwn();

  let current;
  function refresh(ready) {
    for (const [id, b] of buttons) b.setAttribute('aria-pressed', String(id === current));
    for (const s of ['[data-talk]', '[data-image]']) find(s).disabled = !ready;
    find('[data-video]').disabled = !ready || typeof MediaRecorder === 'undefined' || !canvas.captureStream;
    find('[data-voice]').disabled = !ready || current === 'all';
    find('[data-forget]').disabled = !current?.startsWith('own-');
    find('[data-show]').disabled = !cardOf(current ?? '');
  }
  const names = notes => notes.map(([kind, word]) => kind === 'parts' ? lang('Solo caben 14 piezas.', 'Only 14 pieces fit.') : lang('No conozco esta prenda: ', 'I do not know this garment: ') + word + '.').join(' ');
  async function show(id) {
    if (!theatre) return false;
    stopRecording();
    const mine = ++turn, group = id === 'all', ids = group ? CAST.map(f => f.id) : [id];
    theatre.hush();
    current = id;
    refresh(false);
    try {
      for (const each of ids) {
        if (theatre.puppets.some(p => p.f.id === each)) continue;
        const f = CAST.find(c => c.id === each), card = f ? undefined : cardOf(each);
        status.textContent = lang('Cosiendo: ', 'Sewing: ') + (f?.name ?? titleOf(card)) + '…';
        await pause();
        if (mine !== turn) return false;
        theatre.add(f ? spoken(f) : isSheet(card) ? { ...readSheet(card), id: each, sheet: true } : puppetFromCard(card, each), { below: !!dialog.dataset.shown });
      }
    } catch (error) {
      if (mine === turn) status.textContent = lang('No se ha podido montar: ', 'It could not be built: ') + error.message;
      return false;
    }
    const p = group ? null : theatre.puppets.find(q => q.f.id === id);
    theatre.choose(p);
    for (const [s, v] of [['mouth', 0], ['fur', p?.len.value ?? 1], ['tone', p?.tone.value ?? 0]]) find(`[data-${s}]`).value = v;
    find('[data-behind]').setAttribute('aria-pressed', 'false');
    status.textContent = names(p?.f.notes ?? []);
    dialog.dataset.shown = id;
    refresh(true);
    return true;
  }

  // Talking
  function talk({ output, ended } = {}) {
    const p = theatre.chosen ?? theatre.puppets.filter(q => !q.f.alone)[spare++ % CAST.length];
    try { audio ??= new AudioContext(); void audio.resume(); }
    catch { /* Without sound the mouth still moves. */ }
    find('[data-mouth]').value = 0;
    const name = document.createElement('b');
    name.textContent = p.f.name + ': ';
    theatre.say(p, { audio, output: output?.(audio), ended: () => { says.replaceChildren(); dialog.removeAttribute('data-talking'); ended?.(); } });
    says.replaceChildren(name, p.f.say);
    dialog.dataset.talking = p.f.id;
  }
  find('[data-talk]').onclick = () => { if (theatre.speaking) theatre.hush(); else talk(); };
  find('[data-behind]').onclick = e => { const turned = Math.abs(theatre.orbit.yaw) < 1; theatre.orbit.yaw = turned ? 2.5 : 0; e.currentTarget.setAttribute('aria-pressed', String(turned)); };
  for (const s of ['mouth', 'fur', 'tone']) find(`[data-${s}]`).oninput = e => theatre?.[s](+e.target.value);

  // Creating
  const idea = find('[data-idea]'), text = find('[data-card]'), create = find('[data-create]');
  async function keep(source) {
    let made;
    try {
      // A family comes on one card: each of them is a puppet of its own in the theatre.
      const [first, ...others] = everybody(readCard(source));
      for (const one of others.reverse()) own.add(one);
      made = own.add(first);
    }
    catch { note.textContent = lang('No veo una ficha completa en ese texto.', 'There is no complete card in that text.'); return; }
    listOwn();
    if (!await show(made.id)) return;
    note.textContent = made.saved ? '' : lang('Este navegador no deja guardarla. Copia su ficha antes de cerrar.', 'This browser does not let me keep it. Copy its card before closing.');
  }
  find('[data-build]').onclick = () => keep(text.value);
  find('[data-show]').onclick = () => { const { en, ...card } = cardOf(current); text.value = JSON.stringify(card, null, 1); };
  find('[data-forget]').onclick = () => {
    const gone = current;
    if (!gone?.startsWith('own-')) return;
    text.value = JSON.stringify(own.get(gone), null, 1);
    own.remove(gone);
    listOwn();
    note.textContent = lang('Borrada. Su ficha queda en el cuadro por si la quieres de vuelta.', 'Deleted. Its card stays in the box in case you want it back.');
    const p = theatre.puppets.find(q => q.f.id === gone);
    if (p) theatre.remove(p);
    return show(own.list().at(-1)?.id ?? 'all');
  };
  find('[data-guide]').onclick = async () => {
    const prompt = sheetGuide() + '\n\n' + takesBrief(puppetBrief(idea.value.trim() || lang('[Describe aquí tu marioneta]', '[Describe your puppet here]'))) + companyBrief(idea.value) + mountBrief(idea.value);
    try { await navigator.clipboard.writeText(prompt); note.textContent = lang('Instrucciones copiadas.', 'Instructions copied.'); }
    catch { find('details').open = true; text.value = prompt; text.select(); note.textContent = lang('Copia el texto seleccionado con Ctrl+C.', 'Copy the selected text with Ctrl+C.'); }
  };
  const stop = find('[data-stop]');
  let request;
  const ready = () => { create.disabled = !theatre || Boolean(request) || !idea.value.trim(); stop.hidden = !request; };
  modelLine(find('[data-link]'));
  idea.oninput = ready;
  ready();
  // Only a person starts a request.
  const ask = async event => {
    if (!event.isTrusted || create.disabled) return;
    if (!modelReady()) { void openModelSettings(); return; }
    const mine = request = new AbortController();
    ready();
    note.textContent = lang('El modelo está diseñando tu marioneta…', 'The model is designing your puppet…');
    let card, failed;
    try {
      const model = { askModel, canThink }, signal = AbortSignal.any([mine.signal, closed.signal]), brief = puppetBrief(idea.value);
      card = (await askCalmly(model, { instructions: sheetGuide(), brief: withTake(brief, await freshTake(model, idea.value, { signal })) + companyBrief(idea.value) + mountBrief(idea.value) }, { signal, lacks: made => missing(idea.value, made), onAgain: () => { note.textContent = lang('La respuesta ha llegado a medias: la pido otra vez…', 'The answer came half empty: asking again…'); } })).value;
    }
    catch (error) { failed = error; }
    request = undefined;
    if (!dialog.open) return;
    ready();
    if (mine.signal.aborted) note.textContent = lang('Parado. Una petición ya enviada puede gastar saldo.', 'Stopped. A request already sent may still cost credit.');
    else if (failed) note.textContent = modelError(failed);
    // A reply cut short still holds what it had time to say.
    else if (!card?.head && !card?.heads?.length) note.textContent = lang('El modelo no ha devuelto una marioneta completa. Vuelve a intentarlo.', 'The model did not return a complete puppet. Try again.');
    else await keep(card);
  };
  create.onclick = ask;
  stop.onclick = () => request?.abort();
  idea.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) return ask(e); };

  // Turning, coming closer and looking at the pointer
  const fingers = new Map();
  let pinch = 0;
  canvas.onpointerdown = e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); pinch = 0; };
  canvas.onpointermove = e => {
    const b = canvas.getBoundingClientRect(), before = fingers.get(e.pointerId);
    theatre?.lookAt((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
    if (!before) return;
    if (fingers.size === 1) theatre?.turn(e.clientX - before[0], e.clientY - before[1]);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size !== 2) return;
    const [p, q] = [...fingers.values()], apart = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (pinch && apart) theatre?.zoom(pinch / apart);
    pinch = apart;
  };
  canvas.onpointerup = canvas.onpointercancel = e => { fingers.delete(e.pointerId); pinch = 0; };
  canvas.addEventListener('wheel', e => { e.preventDefault(); theatre?.zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  canvas.onkeydown = e => {
    const step = { ArrowLeft: 20, ArrowRight: -20 }[e.key];
    if (step) theatre?.turn(step, 0);
    else if (e.key === '+' || e.key === '-') theatre?.zoom(e.key === '+' ? 0.9 : 1.1);
    else return;
    e.preventDefault();
  };

  let last = 0, slowFrames = 0, handle = 0;
  function frame(now) {
    handle = requestAnimationFrame(frame);
    const gap = last ? now - last : 16;
    last = now;
    if (!dialog.dataset.shown) return;
    slowFrames = gap > 34 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
    if (slowFrames > 25 && !recording) { theatre.lighten(); slowFrames = 0; }
    theatre.step(Math.min(0.1, gap / 1000));
    theatre.draw();
  }
  const sizes = new ResizeObserver(() => theatre?.frame());
  if (theatre) { sizes.observe(canvas); handle = requestAnimationFrame(frame); }

  // A recorded voice, the scene and the GLB are in the studio of characters.
  find('[data-voice]').onclick = () => {
    const f = CAST.find(c => c.id === current), plan = f ? { cast: f.id, nombre: f.name } : cardOf(current);
    dialog.close();
    void window.openCharacterPieces({ plan, style: 'marioneta-espuma', target: null, voice: true });
  };

  // Picture and video
  const save = (blob, extension) => {
    const a = document.createElement('a'), name = theatre.chosen?.f.name ?? lang('teatrillo', 'theatre');
    a.href = URL.createObjectURL(blob);
    a.download = lang('marioneta-', 'puppet-') + name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.' + extension;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  find('[data-image]').onclick = () => theatre.picture(blob => blob && save(blob, 'png'));
  // The video lasts what the sentence lasts, with its voice.
  find('[data-video]').onclick = event => {
    if (recording) return stopRecording();
    const control = event.currentTarget, before = control.textContent, chunks = [], stream = canvas.captureStream(60);
    let sound, mine;
    theatre.hush();
    talk({
      output: context => {
        if (!context) return;
        sound = context.createGain();
        const track = context.createMediaStreamDestination();
        sound.connect(track);
        sound.connect(context.destination);
        stream.addTrack(track.stream.getAudioTracks()[0]);
        return sound;
      },
      ended: () => { if (mine && mine.state !== 'inactive') mine.stop(); },
    });
    try { mine = recording = new MediaRecorder(stream, { mimeType: VIDEO.find(t => MediaRecorder.isTypeSupported(t)), videoBitsPerSecond: 16e6 }); }
    catch { theatre.hush(); status.textContent = lang('Este navegador no puede grabar vídeo.', 'This browser cannot record video.'); return; }
    control.textContent = '■ ' + lang('Parar', 'Stop');
    mine.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    mine.onstop = () => {
      recording = undefined;
      stream.getTracks().forEach(t => t.stop());
      sound?.disconnect();
      control.textContent = before;
      if (!dialog.open) return;
      theatre.hush();
      if (chunks.length) save(new Blob(chunks, { type: mine.mimeType }), mine.mimeType.includes('mp4') ? 'mp4' : 'webm');
    };
    mine.start(500);
  };
  find('[data-full]').onclick = () => document.fullscreenElement ? document.exitFullscreen() : find('.pu-view').requestFullscreen?.().catch(() => {});

  find('[data-close]').onclick = () => dialog.close();
  dialog.onkeydown = event => event.stopPropagation();
  dialog.onclose = () => {
    turn++;
    closed.abort();
    cancelAnimationFrame(handle);
    sizes.disconnect();
    stopRecording();
    theatre?.dispose();
    void audio?.close();
    dialog.remove();
  };
  refresh(false);
  void show(known(wanted) ? wanted : 'all');
  return dialog;
}

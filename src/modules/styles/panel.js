// The style studio: any model, ten looks and five layers to switch.
import './panel.css';
import { getLang } from '../shared/i18n.js';
import { deselectAll, selectMesh } from '../viewport/selection.js';
import { state } from '../shared/state.js';
import { MAX_GLB_BYTES } from '../viewport/native-gltf.js';
import { createActor } from './actor.js';
import { LAYERS, LOOKS, PLAIN, findLook } from './looks.js';
import { fileSource, styleSources } from './sources.js';
import { createStage } from './stage.js';

const CLIPS = { idle: ['Reposo', 'Idle'], walk: ['Caminar', 'Walk'], run: ['Correr', 'Run'], jump: ['Saltar', 'Jump'], wave: ['Saludar', 'Wave'], attack: ['Atacar', 'Attack'], fall: ['Caer', 'Fall'], talk: ['Hablar', 'Talk'], cheer: ['Celebrar', 'Cheer'], hit: ['Recibir golpe', 'Take a hit'], dance: ['Bailar', 'Dance'] };
const VIDEO = ['video/mp4;codecs=avc1.640028', 'video/webm;codecs=vp9', 'video/webm'], SECONDS = 8;
// What the person chose last, for this visit.
const memory = { look: 'clay', on: {} };

export function openStyleStudio({ look = memory.look, source: wanted, names } = {}) {
  if (document.getElementById('style-studio')) return;
  const n = getLang() === 'es' ? 0 : 1, lang = (es, en) => n ? en : es, dialog = document.createElement('dialog');
  dialog.id = 'style-studio';
  dialog.setAttribute('aria-labelledby', 'style-studio-title');
  dialog.innerHTML = `<header><h2 id="style-studio-title">${lang('Estilos visuales', 'Visual styles')}</h2><button data-close aria-label="${lang('Cerrar', 'Close')}">✕</button></header>
  <div class="st-body"><section class="st-stage">
    <div class="st-view"><canvas tabindex="0" aria-label="${lang('Modelo con el estilo elegido. Arrastra para girarlo.', 'Model in the chosen style. Drag to turn it.')}"></canvas><p data-status role="status"></p></div>
    <div class="st-row" data-moves role="group" aria-label="${lang('Animación', 'Animation')}"></div>
  </section><section class="st-tools">
    <label>${lang('Modelo', 'Model')}<select data-source></select></label>
    <div class="st-looks" role="group" aria-label="${lang('Estilo', 'Style')}"></div>
    <p data-line></p>
    <p class="st-note" data-light role="status" hidden></p>
    <div class="st-row"><button data-main data-image disabled>↓ ${lang('Imagen', 'Picture')}</button><button data-video disabled>● ${lang('Grabar vídeo', 'Record video')}</button></div>
    <div class="st-row"><button data-spin aria-pressed="false">↻ ${lang('Girar solo', 'Turn by itself')}</button><button data-full>⛶ ${lang('Pantalla completa', 'Full screen')}</button><label class="st-file">${lang('Abrir GLB', 'Open GLB')}<input type="file" accept=".glb" data-model></label></div>
    <fieldset><legend>${lang('Capas del estilo', 'Layers of the style')}</legend><div data-layers></div></fieldset>
    <p class="st-note">${lang('El estilo se ve aquí, en la imagen y en el vídeo. El GLB exportado sale sin él, porque otros programas no conocen estos materiales.', 'The style shows here, in the picture and in the video. An exported GLB leaves without it, because other programs do not know these materials.')}</p>
  </section></div>`;
  const find = s => dialog.querySelector(s), canvas = find('canvas'), status = find('[data-status]'), moves = find('[data-moves]'), picker = find('[data-source]');
  // The highlight of a selected piece is part of its material.
  const chosen = state.selectedMesh, sources = styleSources(names), drawn = new Map();
  if (chosen) deselectAll();
  document.body.append(dialog);
  dialog.showModal();
  let stage;
  try { stage = createStage(canvas); }
  catch { status.textContent = lang('Este navegador no puede dibujar en 3D.', 'This browser cannot draw in 3D.'); }
  const { S } = stage ?? { S: {} };
  let current = findLook(look), on = { ...memory.on }, source, turn = 0, spinning = false, recording, ready = false, failed;

  const labels = [...LOOKS, PLAIN].map(l => {
    const b = document.createElement('button');
    b.dataset.look = l.id;
    b.innerHTML = '<span class="st-swatch" aria-hidden="true"></span><span></span>';
    b.firstChild.style.background = `linear-gradient(110deg,${l.swatch[0]} 46%,${l.swatch[1]} 46% 78%,${l.swatch[2]} 78%)`;
    b.lastChild.textContent = l.name[n];
    b.onclick = () => { current = l; return refresh(); };
    return b;
  });
  find('.st-looks').append(...labels);
  const layers = LAYERS.map(([id, name]) => {
    const label = document.createElement('label'), box = document.createElement('input'), text = document.createElement('span'), title = document.createElement('b'), note = document.createElement('small');
    box.type = 'checkbox';
    box.dataset.layer = id;
    title.textContent = name[n];
    text.append(title, note);
    label.append(box, text);
    box.onchange = () => { on = { ...on, [id]: box.checked }; return refresh(); };
    return { id, box, note, label };
  });
  find('[data-layers]').append(...layers.map(l => l.label));

  function describe() {
    labels.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.look === current.id)));
    find('[data-line]').textContent = current.line[n];
    for (const { id, box, note, label } of layers) {
      const text = current.caps[id];
      box.disabled = !text;
      box.checked = !!text && on[id] !== false;
      label.classList.toggle('st-off', !text);
      note.textContent = text?.[n] ?? lang('Este estilo no la usa.', 'This style does not use it.');
    }
  }
  // The style reads a lighter copy when the model is heavy. The person should know.
  function weight() {
    const note = find('[data-light]'), facts = S.actor?.lightened, own = ['engraving', 'plain'].includes(current.id), say = v => v.toLocaleString(n ? 'en' : 'es', { useGrouping: 'always' });
    note.hidden = !facts || own;
    note.textContent = note.hidden ? '' : lang(`Copia aligerada para este estilo: de ${say(facts.before)} a ${say(facts.after)} triángulos. Tu modelo no cambia.`, `Lighter copy for this style: from ${say(facts.before)} to ${say(facts.after)} triangles. Your model does not change.`);
  }
  function buttons() {
    find('[data-image]').disabled = !ready;
    find('[data-video]').disabled = !ready || typeof MediaRecorder === 'undefined' || !canvas.captureStream;
    const names = [...new Set((S.actor?.clips ?? []).map(c => c.name))];
    moves.replaceChildren(...(names.length < 2 ? [] : names).map(name => {
      const b = document.createElement('button');
      b.dataset.move = name;
      b.textContent = CLIPS[name]?.[n] ?? name;
      b.setAttribute('aria-pressed', String(name === (names.includes(S.clip) ? S.clip : 'idle')));
      b.onclick = () => { S.clock = 0; return refresh({ clip: name }); };
      return b;
    }));
  }
  const reason = error => error.message === 'EMPTY' ? lang('Este modelo no tiene ninguna malla que se vea.', 'This model has no visible mesh.')
    : error.message === 'TOO_LARGE' ? lang('Este modelo tiene demasiados triángulos y no se ha podido aligerar sin estropearlo. Prueba con el grabado en tinta.', 'This model has too many triangles and could not be made lighter without spoiling it. Try the ink engraving.')
    : error.message;
  // Clay on a PSX wants the 900-triangle version, when there is one.
  function actorFor(from, low) {
    const key = low && from.low ? 'low' : 'model', id = from.id + ':' + key;
    if (!drawn.has(id)) { const job = from[key]().then(createActor); drawn.set(id, job); job.catch(() => drawn.delete(id)); }
    return drawn.get(id);
  }
  // Large models hold a lot of memory. The two latest stay ready.
  async function trim(keep) {
    for (const [id, job] of [...drawn].slice(0, -3)) if (!keep.includes(id)) { drawn.delete(id); (await job).dispose(); }
  }
  async function refresh(change = {}) {
    if (!stage || !source) return describe();
    const mine = ++turn;
    memory.look = current.id;
    memory.on = on;
    describe();
    const slow = setTimeout(() => { if (mine === turn) { ready = false; status.textContent = lang('Preparando el modelo…', 'Getting the model ready…'); } }, 250);
    try {
      const from = source, actor = await actorFor(from, current.id === 'psx' && on.shape !== false);
      if (mine !== turn) return;
      if (!await stage.set({ actor, look: current, on, ...change }) || mine !== turn) return;
      ready = true;
      failed = undefined;
      status.textContent = '';
      dialog.dataset.shown = current.id;
      buttons();
      weight();
      await trim([from.id + ':model', from.id + ':low']);
    } catch (error) {
      if (mine !== turn) return;
      failed = reason(error);
      status.textContent = failed;
    } finally { clearTimeout(slow); }
  }
  function choose(next) {
    source = next;
    if (![...picker.options].some(o => o.value === next.id)) picker.prepend(new Option(next.label, next.id));
    picker.value = next.id;
    S.yaw = 0;
    ready = false;
    find('[data-light]').hidden = true;
    buttons();
    return refresh();
  }
  const catalogue = document.createElement('optgroup');
  catalogue.label = lang('Catálogo', 'Catalogue');
  for (const s of sources) (s.catalog ? catalogue : picker).append(new Option(s.label, s.id));
  picker.append(catalogue);
  picker.onchange = () => { const next = sources.find(s => s.id === picker.value); if (next) return choose(next); };

  // Turning and coming closer
  let held;
  canvas.onpointerdown = e => { held = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = e => {
    if (!held) return;
    S.yaw += (e.clientX - held[0]) * .009;
    S.pitch = Math.max(-.02, Math.min(.7, S.pitch + (e.clientY - held[1]) * .005));
    held = [e.clientX, e.clientY];
  };
  canvas.onpointerup = canvas.onpointercancel = () => { held = undefined; };
  canvas.addEventListener('wheel', e => { e.preventDefault(); S.zoom = Math.max(.6, Math.min(3, S.zoom * Math.exp(-e.deltaY * .001))); }, { passive: false });
  canvas.onkeydown = e => {
    const step = { ArrowLeft: -.15, ArrowRight: .15 }[e.key];
    if (step) S.yaw += step;
    else if (e.key === '+' || e.key === '-') S.zoom = Math.max(.6, Math.min(3, S.zoom * (e.key === '+' ? 1.1 : .9)));
    else return;
    e.preventDefault();
  };

  // A slow computer gets fewer dots before it gets fewer pictures.
  let last = 0, slowFrames = 0, handle = 0;
  function frame(now) {
    handle = requestAnimationFrame(frame);
    const step = Math.min(.1, (now - last) / 1000);
    slowFrames = now - last > 45 && last ? slowFrames + 1 : Math.max(0, slowFrames - 2);
    last = now;
    if (slowFrames > 24 && S.quality > .5 && !recording) { S.quality = Math.max(.5, S.quality * .8); slowFrames = 0; }
    if (!S.actor) return;
    S.clock += step;
    if (spinning) S.yaw += step * Math.PI * 2 / SECONDS;
    stage.draw();
  }
  if (stage) handle = requestAnimationFrame(frame);

  const save = (blob, extension) => {
    const a = document.createElement('a'), name = (source.label.split(': ').at(-1) + '-' + current.name[n]).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
    a.href = URL.createObjectURL(blob);
    a.download = name + '.' + extension;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  find('[data-image]').onclick = () => {
    // Twice the size of the view, at most 4K.
    const { clientWidth: w, clientHeight: h } = canvas;
    stage.draw(w, h, Math.min(3840 / w, Math.max(2, devicePixelRatio)));
    canvas.toBlob(blob => blob && save(blob, 'png'));
  };
  find('[data-video]').onclick = event => {
    const button = event.currentTarget;
    if (recording) { recording.stop(); return; }
    const type = VIDEO.find(t => MediaRecorder.isTypeSupported(t)), chunks = [];
    try { recording = new MediaRecorder(canvas.captureStream(60), { mimeType: type, videoBitsPerSecond: 16e6 }); }
    catch { status.textContent = lang('Este navegador no puede grabar vídeo.', 'This browser cannot record video.'); return; }
    const mine = recording, before = button.textContent;
    let left = SECONDS;
    button.textContent = '■ ' + lang('Parar', 'Stop') + ' · ' + left;
    const count = setInterval(() => { left--; if (left > 0) button.textContent = '■ ' + lang('Parar', 'Stop') + ' · ' + left; else if (mine.state !== 'inactive') mine.stop(); }, 1000);
    mine.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    mine.onstop = () => {
      clearInterval(count);
      recording = undefined;
      mine.stream.getTracks().forEach(t => t.stop());
      button.textContent = before;
      if (dialog.open && chunks.length) save(new Blob(chunks, { type: mine.mimeType }), mine.mimeType.includes('mp4') ? 'mp4' : 'webm');
    };
    mine.start(500);
  };
  find('[data-spin]').onclick = e => { spinning = !spinning; e.currentTarget.setAttribute('aria-pressed', String(spinning)); };
  find('[data-full]').onclick = () => document.fullscreenElement ? document.exitFullscreen() : find('.st-view').requestFullscreen?.().catch(() => {});
  find('[data-model]').onchange = event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_GLB_BYTES) { status.textContent = lang('El archivo supera 25 MB.', 'File exceeds 25 MB.'); return; }
    const old = sources.findIndex(s => s.id === 'file');
    if (old >= 0) { sources.splice(old, 1); picker.querySelector('option[value=file]')?.remove(); for (const [id, job] of drawn) if (id.startsWith('file:')) { drawn.delete(id); void job.then(a => { if (S.actor !== a) a.dispose(); }, () => {}); } }
    const next = fileSource(file);
    sources.push(next);
    return choose(next);
  };
  find('[data-close]').onclick = () => dialog.close();
  dialog.onkeydown = event => event.stopPropagation();
  dialog.onclose = () => {
    turn++;
    cancelAnimationFrame(handle);
    if (recording && recording.state !== 'inactive') recording.stop();
    for (const job of drawn.values()) void job.then(a => a.dispose(), () => {});
    stage?.dispose();
    dialog.remove();
    if (chosen?.parent) selectMesh(chosen);
  };
  describe();
  void choose(sources.find(s => s.id === wanted) ?? sources[0]);
  return dialog;
}

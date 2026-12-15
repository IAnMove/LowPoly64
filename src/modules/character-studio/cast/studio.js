import './studio.css';
import { getLang } from '../../shared/i18n.js';
import { state } from '../../shared/state.js';
import { pushAction } from '../../shared/undo.js';
import { emit } from '../../../event-bus.js';
import { selectMesh, deselect } from '../../viewport/selection.js';
import { parseModelJSON } from '../../viewport/json-import.js';
import { requestStudioDesign, savedOllama } from '../../agent/design-client.js';
import {
  bases,
  cast,
  roles,
  fields,
  palette,
  complexions,
  castGuide,
  castExamples,
  resolveCast,
  compactCast,
} from './catalog.js';
import { caption, optionCaption, groups } from './labels.js';
import { readCastBrief } from './planner.js';
import { buildCastGroup, disposeCast } from './builder.js';
import { castPreview } from './preview.js';

const portraits = import.meta.glob('../../../assets/cast/*.webp', { eager: true, import: 'default' });
let session;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
function saveFile(file, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function installCharacter(plan, target) {
  const parent = target?.parent || state.userObjects;
  if (target && !target.parent) throw new Error('El personaje ya no está en la escena. / Character removed.');
  const at = target ? parent.children.indexOf(target) : parent.children.length;
  const group = buildCastGroup(plan, target);
  group.userData.characterDesignRevision = (target?.userData.characterDesignRevision || 0) + 1;
  const swap = (remove, add) => {
    deselect();
    remove?.removeFromParent();
    if (add) {
      parent.add(add);
      parent.children.pop();
      parent.children.splice(Math.min(at, parent.children.length), 0, add);
      selectMesh(add);
    }
    emit('scene:objects-changed');
  };
  swap(target, group);
  pushAction({ type: 'Retro cast', undo: () => swap(group, target), redo: () => swap(target, group) });
}

export function openCastStudio(options = {}) {
  if (document.getElementById('cast-studio')) return;
  const es = getLang() === 'es',
    t = (a, b) => (es ? a : b);
  const connection = options.connection || savedOllama();
  const target = options.target || null;
  const draft = target ? null : session;
  const dialog = document.createElement('dialog');
  dialog.id = 'cast-studio';
  dialog.setAttribute('aria-labelledby', 'cast-title');
  const tab = (id, title) => `<button data-tab="${id}" aria-pressed="false">${title}</button>`;
  dialog.innerHTML = `
 <header><h2 id="cast-title">${t('REPARTO RETRO', 'RETRO CAST')}</h2>
 <button data-consoles class="cast-system">▶ ${t('Probar', 'Play')} <span>N64 / PS1</span></button>
 <button data-undo title="${t('Deshacer', 'Undo')}" aria-label="${t('Deshacer', 'Undo')}">↶</button>
 <button data-redo title="${t('Rehacer', 'Redo')}" aria-label="${t('Rehacer', 'Redo')}">↷</button>
 <button data-close aria-label="${t('Cerrar', 'Close')}">✕</button></header>
 <div class="cast-layout">
 <aside><div class="cast-line"><strong>${t('Personajes', 'Characters')}</strong><button data-reset>${t('Restaurar', 'Reset')}</button></div>
 <div class="cast-bases"></div>
 <button data-random>${t('Variar vestuario', 'Remix outfit')}</button></aside>
 <section class="cast-center">
 <div class="cast-stage"><canvas aria-label="${t('Vista previa en 3D. Arrastra para girar.', '3D preview. Drag to rotate.')}"></canvas><div class="cast-stats"></div>
 <div class="cast-view">${[
   ['angle', '¾', '¾'],
   ['front', 'Frente', 'Front'],
   ['back', 'Espalda', 'Back'],
   ['head', 'Cara', 'Face'],
 ]
   .map(([id, a, b]) => `<button data-view="${id}">${t(a, b)}</button>`)
   .join('')}</div></div>
 <div class="cast-motion"><button data-play></button><select data-clips aria-label="${t('Animación', 'Animation')}"></select><select data-key="detail" aria-label="${t('Geometría', 'Geometry')}"></select></div>
 </section>
 <section class="cast-edit">
 <nav>${tab('design', t('Diseñar', 'Design'))}${tab('ai', t('IA y recetas', 'AI & recipes'))}</nav>
 <div class="cast-scroll" data-pane="design">
 <label class="cast-name">${t('Nombre', 'Name')}<input maxlength="60" data-name></label>
 <div data-groups></div>
 </div>
 <div class="cast-scroll" data-pane="ai" hidden>
 <div class="cast-line"><strong data-provider></strong><button data-connect>${t('Configurar', 'Settings')}</button></div>
 <label>${t('Describe tu personaje', 'Describe your character')}<textarea data-brief maxlength="4000" rows="4" placeholder="${t('Una piloto N64 con gorra y chaqueta verde…', 'A N64 pilot with a cap and green jacket…')}"></textarea></label>
 <div class="cast-line"><button data-generate class="cast-primary">${t('Generar con IA', 'Generate with AI')}</button><button data-offline>${t('Sin IA', 'Offline')}</button></div>
 <p data-choice></p>
 <details><summary>${t('Ejemplos para probar', 'Try an example')}</summary><div data-examples></div></details>
 <div class="cast-line"><strong>${t('Receta corta', 'Short recipe')}</strong><button data-guide>${t('Copiar guía para LLM', 'Copy LLM guide')}</button></div>
 <p>${t('Incluye base para crear un personaje. Omítela para retocar solo los campos indicados.', 'Include base to build a character. Omit it to update only the fields you specify.')}</p>
 <textarea data-json rows="6" spellcheck="false" aria-label="JSON"></textarea>
 <div class="cast-line"><button data-apply>${t('Aplicar JSON', 'Apply JSON')}</button><button data-copy>${t('Copiar', 'Copy')}</button><button data-save>JSON ↓</button></div>
 <p>${t('Copia la guía en ChatGPT, Qwen u otro modelo. Pega la respuesta arriba. Puedes editar las piezas sin consultar de nuevo.', 'Send the guide to ChatGPT, Qwen or another model. Paste the answer above. Edit parts locally after generating.')}</p>
 </div></section>
 </div>
 <footer><span role="status" data-status></span>
 <button data-sprites title="${t('8 direcciones × 8 fotogramas de la animación elegida. Celdas de 128 px.', '8 directions × 8 frames of the selected clip. 128 px tiles.')}">PNG 8×8 ↓</button>
 <button data-glb>GLB ↓</button>
 ${target ? `<button data-clone>${t('Crear copia', 'Add copy')}</button>` : ''}
 <button class="cast-primary" data-create>${target ? t('Actualizar personaje', 'Update character') : t('Añadir a la escena', 'Add to scene')}</button></footer>`;
  const el = (s) => dialog.querySelector(s),
    all = (s) => [...dialog.querySelectorAll(s)];
  const status = (msg = '', error = false) => {
    el('[data-status]').textContent = msg;
    el('[data-status]').classList.toggle('error', error);
  };
  const guard = (fn) => async () => {
    try {
      await fn();
    } catch (e) {
      status(e.message, true);
    }
  };
  const click = (key, fn) => {
    el('[data-' + key + ']').onclick = guard(fn);
  };
  const syncTab = (key) => {
    for (const b of all('[data-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tab === key));
    for (const pane of all('[data-pane]')) pane.hidden = pane.dataset.pane !== key;
  };
  for (const b of all('[data-tab]')) b.onclick = () => syncTab(b.dataset.tab);
  syncTab(options.assistant || options.brief ? 'ai' : 'design');
  const grid = el('.cast-bases');
  for (const base of bases) {
    const b = document.createElement('button');
    b.dataset.base = base;
    b.title = roles[base][es ? 0 : 1] + ' · ' + caption(resolveCast({ base }).body, es);
    const portrait = document.createElement('img');
    portrait.alt = '';
    portrait.src = portraits['../../../assets/cast/' + base + '.webp'];
    b.append(portrait, cast[base].name);
    b.onclick = () => setPlan({ base });
    grid.append(b);
  }
  for (const [spanish, english, keys] of groups) {
    const panel = document.createElement('fieldset');
    panel.innerHTML = `<legend>${t(spanish, english)}</legend><div class="cast-options">${keys.map((key) => `<label>${caption(key, es)}<span><select data-key="${key}"></select></span></label>`).join('')}</div>`;
    el('[data-groups]').append(panel);
  }
  const inputs = all('[data-key]');
  for (const select of inputs) {
    const key = select.dataset.key;
    for (const value of fields[key]) select.add(new Option(optionCaption(key, value, es), value));
    select.onchange = () => setPlan({ ...plan, [key]: select.value });
  }
  const name = el('[data-name]'),
    brief = el('[data-brief]'),
    json = el('[data-json]'),
    generate = el('[data-generate]');
  let plan,
    request,
    revision = 0,
    motion = 'idle',
    playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const past = [],
    future = [];
  const preview = castPreview(el('canvas'));
  const clipSelect = el('[data-clips]');
  function play() {
    preview.play(playing ? motion : '');
    el('[data-play]').textContent = playing ? t('■ Pose', '■ Pose') : t('▶ Animar', '▶ Play');
    el('[data-play]').setAttribute('aria-pressed', String(playing));
  }
  function setPlan(input, history = true) {
    const next = resolveCast(input);
    const report = preview.show(next, target);
    if (history && plan && JSON.stringify(plan) !== JSON.stringify(next)) {
      past.push(plan);
      if (past.length > 40) past.shift();
      future.length = 0;
    }
    plan = next;
    revision++;
    name.value = plan.name;
    for (const b of all('[data-base]')) b.setAttribute('aria-pressed', String(b.dataset.base === plan.base));
    for (const select of inputs) {
      const key = select.dataset.key;
      select.value = plan[key];
      const color = key === 'skin' ? complexions[plan[key]] : palette[plan[key]];
      if (color) {
        select.parentElement.style.setProperty('--swatch', color);
        select.parentElement.classList.add('cast-swatch');
      } else select.parentElement.classList.remove('cast-swatch');
    }
    json.value = JSON.stringify(compactCast(plan), null, 2);
    el('[data-undo]').disabled = !past.length;
    el('[data-redo]').disabled = !future.length;
    el('.cast-stats').textContent =
      (plan.body.startsWith('n64') ? 'N64' : 'PS1') +
      '  •  ' +
      report.triangles +
      ' △  •  ' +
      report.clips.length +
      ' clips';
    if (!clipSelect.options.length) {
      for (const value of report.clips) clipSelect.add(new Option(caption(value, es), value));
      clipSelect.value = motion;
    }
    status(t('Arrastra para girar. Rueda para acercar.', 'Drag to rotate. Scroll to zoom.'));
    el('[data-choice]').textContent = '';
  }
  name.onchange = () => {
    if (name.value.trim()) setPlan({ ...plan, name: name.value.trim() });
    else name.value = plan.name;
  };
  click('undo', () => {
    if (past.length) {
      future.push(plan);
      setPlan(past.pop(), false);
    }
  });
  click('consoles', () =>
    window.openConsoleTemplate(plan.body.startsWith('psx') ? 'ps1' : 'n64', {
      plan,
      apply: (cast) => setPlan(cast),
      installed: closeStudio,
    }),
  );
  click('redo', () => {
    if (future.length) {
      past.push(plan);
      setPlan(future.pop(), false);
    }
  });
  click('reset', () => setPlan({ base: plan.base }));
  click('random', () => {
    const next = { ...plan };
    for (const k of ['hat', 'glasses', 'outfit', 'jacket', 'pants', 'boots', 'scarf', 'pack', 'belt', 'badge'])
      next[k] = pick(fields[k]);
    if (next.jacket === next.pants) next.pants = next.jacket === 'navy' ? 'black' : 'navy';
    setPlan(next);
  });
  for (const b of all('[data-view]')) b.onclick = () => preview.view(b.dataset.view);
  click('play', () => {
    playing = !playing;
    play();
  });
  clipSelect.onchange = () => {
    motion = clipSelect.value;
    playing = true;
    play();
  };
  brief.value = options.brief || draft?.brief || '';
  el('[data-provider]').textContent = connection?.model || t('Ollama sin configurar', 'Set up Ollama');
  el('[data-provider]').title = connection?.baseUrl || 'Ollama';
  const configure = () => {
    closeStudio();
    window.dispatchEvent(new Event('retrovisor:configure-ollama'));
  };
  click('connect', configure);
  if (!connection?.model) generate.textContent = t('Conectar IA', 'Connect AI');
  const describe = (keys) => keys.map((k) => caption(k, es)).join(', ') || '—';
  function checkBrief() {
    if (brief.value.trim()) return true;
    status(t('Describe primero el personaje.', 'Describe the character first.'), true);
    brief.focus();
    return false;
  }
  click('offline', () => {
    if (!checkBrief()) return;
    const fixed = readCastBrief(brief.value);
    if (!Object.keys(fixed).length)
      throw Error(
        t(
          'Prueba un oficio, color o accesorio de los ejemplos.',
          'Try a job, color or accessory from the examples.',
        ),
      );
    setPlan({ ...(!fixed.base ? plan : {}), ...fixed });
    el('[data-choice]').textContent = t('Del texto · ', 'From the brief · ') + describe(Object.keys(fixed));
  });
  click('generate', async () => {
    if (request) {
      request.abort();
      return;
    }
    if (!connection?.model) return configure();
    if (!checkBrief()) return;
    request = new AbortController();
    const { signal } = request,
      initial = revision,
      previous = json.value;
    brief.disabled = true;
    generate.textContent = t('Cancelar', 'Cancel');
    status(t('Creando el personaje con ', 'Designing with ') + connection.model + '…');
    try {
      const data = await requestStudioDesign(connection, brief.value.trim(), signal, 'cast');
      if (signal.aborted || !dialog.open) return;
      if (initial !== revision || json.value !== previous)
        throw Error(t('Has editado el personaje. Conservamos tus cambios.', 'Kept your newer edits.'));
      setPlan(data.plan);
      const choices = Object.entries(data.choices)
        .filter(([, v]) => v !== 'auto')
        .map(([k]) => k);
      el('[data-choice]').textContent =
        t('Del texto · ', 'From the brief · ') +
        describe(data.fixed) +
        '\n' +
        t('Del modelo · ', 'From the model · ') +
        describe(choices);
      status(connection.model + ' · ' + (data.outputTokens || 0) + ' tokens');
    } catch (e) {
      if (signal.aborted) status(t('Cancelado.', 'Cancelled.'));
      else
        status(
          e instanceof TypeError
            ? t('Comprueba la conexión con Ollama y el asistente local.', 'Check Ollama and the local companion.')
            : e.message,
          true,
        );
    } finally {
      request = null;
      brief.disabled = false;
      generate.textContent = t('Generar con IA', 'Generate with AI');
    }
  });
  for (const example of castExamples) {
    const b = document.createElement('button');
    b.textContent = example.brief;
    b.onclick = () => {
      brief.value = example.brief;
      setPlan(example.plan);
    };
    el('[data-examples]').append(b);
  }
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      status(t('Copiado.', 'Copied.'));
    } catch {
      saveFile(new Blob([text], { type: 'text/plain' }), 'retrovisor.txt');
      status(t('Guardado en retrovisor.txt', 'Saved to retrovisor.txt'));
    }
  };
  click('guide', () =>
    copy(
      castGuide() +
        '\n' +
        'Current recipe / Receta actual ' +
        JSON.stringify(compactCast(plan)) +
        '\n' +
        'For edits, return only changed keys without base. For a new character, include base.\n' +
        brief.value.trim(),
    ),
  );
  click('copy', () => copy(json.value));
  click('apply', () => {
    const input = parseModelJSON(json.value);
    const change = input?.cast || input;
    if (!change?.base) resolveCast(change);
    setPlan(change.base ? change : { ...plan, ...change });
  });
  const filename = () => plan.name.replace(/[^\p{L}\p{N}_-]+/gu, '-');
  click('save', () =>
    saveFile(
      new Blob([JSON.stringify({ format: 'retrovisor-cast', cast: compactCast(plan) }, null, 2)], {
        type: 'application/json',
      }),
      filename() + '.cast.json',
    ),
  );
  click('sprites', async () => {
    const clip = motion,
      label = filename(),
      current = plan;
    const button = el('[data-sprites]');
    button.disabled = true;
    status(t('Renderizando 64 fotogramas…', 'Rendering 64 frames…'));
    let model;
    try {
      const { spriteSheet } = await import('./sprites.js');
      model = buildCastGroup(current, target);
      const blob = await spriteSheet(model, clip);
      saveFile(blob, label + '-' + clip + '-8x8.png');
      status(
        t(
          'PNG · Cada fila es una dirección. Celdas de 128 px.',
          'PNG · Each row is a direction. Tiles are 128 px.',
        ),
      );
    } finally {
      disposeCast(model);
      button.disabled = false;
    }
  });
  click('glb', async () => {
    const current = plan,
      label = filename();
    const { exportGroupBuffer } = await import('../../agent/glb-artifact.js');
    const model = buildCastGroup(current, target);
    try {
      saveFile(new Blob([await exportGroupBuffer(model)], { type: 'model/gltf-binary' }), label + '.glb');
    } finally {
      disposeCast(model);
    }
  });
  click('create', () => {
    installCharacter(plan, target);
    closeStudio();
  });
  if (target)
    click('clone', () => {
      installCharacter(plan, null);
      closeStudio();
    });
  click('close', closeStudio);
  dialog.onkeydown = (e) => e.stopPropagation();
  function closeStudio() {
    if (!dialog.isConnected) return;
    if (!target) session = { plan, brief: brief.value };
    request?.abort();
    dialog.close();
    dialog.remove();
    preview.dispose();
  }
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeStudio();
  });
  dialog.addEventListener('close', closeStudio, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  try {
    setPlan(target?.userData.castRecipe || options.plan || draft?.plan || { base: 'nima' }, false);
    play();
  } catch (e) {
    closeStudio();
    throw e;
  }
}

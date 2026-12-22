import { consoleTemplates, consoleRecipe, consoleGuide } from './templates.js';
import { resolveCast } from '../character-studio/cast/catalog.js';
import { mountGame } from './play.js';

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export function mountConsole(
  panel,
  { id = 'n64', es = true, plan, load, glb, edit, install, close, parse, model, design },
) {
  const t = (a, b) => (es ? a : b),
    lang = es ? 0 : 1;
  panel.classList.add('rv-console');
  panel.innerHTML = `
  <header>
    <strong>RETROVISOR</strong>
    <nav aria-label="${t('Consola', 'Console')}">
      <button data-system="n64">Nintendo 64</button>
      <button data-system="ps1">PlayStation</button>
    </nav>
    ${close ? '<button data-close aria-label="' + t('Cerrar', 'Close') + '">✕</button>' : ''}
  </header>
  <div class="rv-goal">
    <h2 id="rv-game-name"></h2>
    <span data-goal></span>
    <select data-variant aria-label="${t('Ambiente', 'Setting')}"></select>
    <output aria-live="polite"></output>
  </div>
  <div class="rv-surface">
    <canvas tabindex="0" aria-labelledby="rv-game-name" aria-describedby="rv-help"></canvas>
  </div>
  <div class="rv-controls">
    <span id="rv-help">${t('WASD · Flechas · Toca el suelo o un objeto', 'WASD · Arrows · Tap the ground or an item')}</span>
    <button data-jump aria-keyshortcuts="Space" title="${t('Espacio', 'Space')}">↑ ${t('Saltar', 'Jump')}</button>
    <button data-retro aria-pressed="false">${t('Píxel retro', 'Retro pixels')}</button>
    <button data-reset>↻ ${t('Reiniciar', 'Restart')}</button>
  </div>
  <footer>
    <select data-actor aria-label="${t('Personaje', 'Character')}"></select>
    ${edit ? '<button data-edit>' + t('Editar personaje', 'Edit character') + '</button>' : ''}
    <div class="rv-export">
      ${parse ? '<button data-paste>' + t('IA y JSON', 'AI & JSON') + '</button>' : ''}
      <button data-guide>${t('Copiar guía IA', 'Copy AI guide')}</button>
      <button data-recipe>JSON ↓</button>
      <button data-glb>GLB ↓</button>
    </div>
    ${install ? '<button data-install>' + t('Añadir escena', 'Add scene') + '</button>' : ''}
  </footer>
  <div data-status role="status" hidden></div>
  ${
    parse
      ? `<dialog class="rv-apply">
    <h2>${t('Receta de la escena', 'Scene recipe')}</h2>
    <label class="rv-instruction">${t('Describe el personaje y el ambiente', 'Describe the character and setting')}
    <textarea rows="2" data-brief maxlength="3800"></textarea></label>
    <div class="rv-prompts">
      <button data-sample>${t('Ejemplo', 'Example')}</button>
      <button data-offline>${t('Sin IA', 'Offline')}</button>
      <button data-generate>${t('Generar con IA', 'Generate with AI')}</button>
    </div>
    <p data-provider></p>
    <p>${t('Edita la receta o pega la respuesta de tu modelo.', 'Edit the recipe or paste the response from your model.')}</p>
    <textarea data-json rows="8" aria-label="JSON" spellcheck="false"></textarea>
    <p role="alert"></p>
    <button data-cancel>${t('Cancelar', 'Cancel')}</button>
    <button data-apply>${t('Probar en 3D', 'Preview in 3D')}</button>
  </dialog>`
      : ''
  }`;
  const el = (s) => panel.querySelector(s);
  const status = (text = '') => {
    el('[data-status]').hidden = !text;
    el('[data-status]').textContent = text;
  };
  const actorSelect = el('[data-actor]');
  const surface = el('.rv-surface');
  let game,
    current,
    request,
    version = 0,
    retro = false;
  const choices = {},
    variants = {};
  const variant = el('[data-variant]');
  const systems = [...panel.querySelectorAll('[data-system]')];
  for (const system of systems)
    system.onclick = () => {
      if (system.dataset.system !== id) show(system.dataset.system);
    };
  function progress(n) {
    const info = consoleTemplates[id];
    el('output').textContent = n + ' / ' + info.spots.length;
    const won = n === info.spots.length;
    panel.classList.toggle('rv-won', won);
    el('[data-goal]').textContent = won ? t('¡Colección completa!', 'Collection complete!') : info.goal[lang];
  }
  async function show(next) {
    const token = ++version;
    id = next;
    const info = consoleTemplates[id];
    const examples = plan ? [plan, ...info.examples] : info.examples;
    const index = choices[id] || 0;
    variant.replaceChildren(
      ...Object.entries(info.variants).map(([value, labels]) => new Option(labels[lang], value)),
    );
    if (variants[id]) variant.value = variants[id];
    current = consoleRecipe(id, examples[index], variant.value);
    actorSelect.replaceChildren(
      ...examples.map((example, i) => {
        const label = resolveCast(example).name;
        return new Option(plan && i === 0 ? t('Tu diseño', 'Your design') + ' · ' + label : label, i);
      }),
    );
    actorSelect.selectedIndex = index;
    for (const system of systems) system.setAttribute('aria-pressed', String(system.dataset.system === id));
    panel.dataset.console = id;
    panel.style.setProperty('--accent', info.colors[0]);
    panel.style.setProperty('--tone', info.colors[1]);
    el('h2').textContent = info.title[lang];
    panel.setAttribute('aria-busy', 'true');
    status();
    game?.dispose();
    game = null;
    try {
      const model = await load(current);
      if (token !== version) return;
      game = mountGame(surface, model, { progress, retro, itemLabel: t('Recoger', 'Collect'), lang });
      el('canvas').focus({ preventScroll: true });
    } catch (e) {
      if (token === version) status(e.message);
    } finally {
      if (token === version) panel.removeAttribute('aria-busy');
    }
  }
  variant.onchange = () => {
    variants[id] = variant.value;
    show(id);
  };
  if (parse) {
    const editor = el('.rv-apply'),
      json = el('[data-json]'),
      alert = el('[role=alert]');
    const brief = el('[data-brief]'),
      generate = el('[data-generate]');
    generate.hidden = !model;
    el('[data-provider]').textContent =
      model || t('Para usar Ollama, selecciona un modelo en AGENT.', 'To use Ollama, select a model in AGENT.');
    const generateText = generate.textContent;
    const cancel = () => {
      request?.abort();
      request = null;
      generate.textContent = generateText;
      brief.disabled = false;
    };
    editor.onclose = cancel;
    el('[data-sample]').onclick = () => {
      brief.value = brief.placeholder;
      brief.focus();
    };
    const describe = async (ai) => {
      if (request) {
        cancel();
        if (ai) return;
      }
      const input = brief.value.trim();
      if (!input) {
        brief.focus();
        return;
      }
      alert.textContent = '';
      const previous = json.value;
      const controller = new AbortController();
      request = controller;
      brief.disabled = true;
      if (ai) generate.textContent = t('Cancelar IA', 'Stop AI');
      try {
        const result = await design(current, input, ai ? controller.signal : null);
        if (controller.signal.aborted || !editor.open) return;
        if (previous !== json.value)
          throw Error(t('Conservamos tus cambios recientes.', 'Kept your newer edits.'));
        json.value = JSON.stringify(result, null, 2);
        json.focus();
        json.setSelectionRange(0, 0);
        json.scrollTop = 0;
      } catch (e) {
        if (!controller.signal.aborted) alert.textContent = e.message;
      } finally {
        if (request === controller) cancel();
      }
    };
    generate.onclick = () => describe(true);
    el('[data-offline]').onclick = () => describe(false);
    el('[data-paste]').onclick = () => {
      brief.placeholder =
        id === 'n64'
          ? t('Pipa en otoño con trenzas y chaqueta azul.', 'Pipa in autumn with braids and a blue jacket.')
          : t(
              'Vega en el andén nevado. Chaqueta verde y sin mochila.',
              'Vega on a snowy platform. Green jacket and no backpack.',
            );
      brief.value = '';
      alert.textContent = '';
      json.value = JSON.stringify(current, null, 2);
      editor.showModal();
      json.select();
    };
    el('[data-cancel]').onclick = () => editor.close();
    el('[data-apply]').onclick = () => {
      try {
        const data = parse(json.value);
        id = data.console;
        plan = data.cast;
        choices.n64 = choices.ps1 = 0;
        variants[id] = data.variant;
        editor.close();
        show(id);
      } catch (e) {
        alert.textContent = e.message;
      }
    };
  }
  actorSelect.onchange = () => {
    choices[id] = actorSelect.selectedIndex;
    show(id);
  };
  el('[data-jump]').onclick = () => {
    game?.jump();
    el('canvas').focus({ preventScroll: true });
  };
  el('[data-reset]').onclick = () => {
    game?.reset();
    el('canvas').focus({ preventScroll: true });
  };
  el('[data-retro]').onclick = (e) => {
    retro = !retro;
    e.currentTarget.setAttribute('aria-pressed', String(retro));
    game?.resolution(retro);
  };
  if (close) el('[data-close]').onclick = close;
  if (edit) el('[data-edit]').onclick = () => edit(current);
  if (install) el('[data-install]').onclick = () => install(current);
  el('[data-guide]').onclick = async () => {
    const text = consoleGuide(id, current.cast, current.variant);
    try {
      await navigator.clipboard.writeText(text);
      status(
        !parse
          ? t('Guía copiada. Importa el JSON en Retrovisor.', 'Guide copied. Import the JSON into Retrovisor.')
          : t(
              'Guía copiada. Pide los cambios y pega la respuesta en «IA y JSON».',
              'Guide copied. Request changes and paste the response into AI & JSON.',
            ),
      );
    } catch {
      download(new Blob([text], { type: 'text/plain' }), 'retrovisor-' + id + '.txt');
    }
  };
  el('[data-recipe]').onclick = () =>
    download(
      new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' }),
      'retrovisor-' + id + '.json',
    );
  el('[data-glb]').onclick = async (e) => {
    const button = e.currentTarget,
      name = 'retrovisor-' + id + '.glb';
    button.disabled = true;
    try {
      download(new Blob([await glb(current)], { type: 'model/gltf-binary' }), name);
    } catch (e) {
      status(e.message);
    } finally {
      button.disabled = false;
    }
  };
  panel.onkeydown = (e) => e.stopPropagation();
  panel.onkeyup = (e) => e.stopPropagation();
  show(id);
  return () => {
    version++;
    request?.abort();
    game?.dispose();
  };
}

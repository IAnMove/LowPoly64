import { gameLODPicker, gameFormat } from './game-download-control.js';
import { workshopProgram } from './finish-program.js';
import { isGameArt } from '../shared/game-art.js';
import { assetExamples } from './game-examples.js';
import { STYLES } from './object-styles.js';
import './object-studio.css';
import { getLang, t } from '../shared/i18n.js';
import { formatStyleBudgetWarning } from '../viewport/style-budget.js';
import { parseModelJSON, insertObjectRecipe } from '../viewport/json-import.js';
import { DEFAULT_PALETTE } from './object-schema.js';
import { OBJECT_EXAMPLES, objectPrompt } from './object-examples.js';
import { setupLibrary } from './object-library.js';
import { setupStage } from './object-stage.js';
import { setupGenerator } from './studio-generator.js';
import { compileObject, reviseObject } from './object-design.js';
import { compileWorkshop, workshopPrompt, workshopSamples } from './workshop.js';
import { repairObject } from './workshop-repair.js';
import { normalizeDesign } from './template-source.js';
import { workshopDrawing } from './workshop-drawing.js';
import { isMachine } from './mechanism-plan.js';
import { validateToolArguments } from '../agent/tool-validation.js';
import { buildObject, disposeObject, inspectObject } from './object-preview.js';

let draftText = '';
let draftPlan;
let lastEdit = '';
let briefText = '';
let workshopText = workshopSamples.rotor.join('\n');
let revision;
const compactText = (recipe) =>
  JSON.stringify(recipe, null, 2).replace(/\[\s*-?[\d.]+(?:,\s*-?[\d.]+){1,3}\s*\]/g, (values) =>
    values.replace(/\s/g, '').replaceAll(',', ', '),
  );

export function openObjectStudio(options = {}) {
  if (document.getElementById('object-studio')) return;
  const es = getLang() === 'es';
  const lang = (spanish, english) => (es ? spanish : english);
  const dialog = document.createElement('dialog');
  dialog.id = 'object-studio';
  dialog.setAttribute('aria-labelledby', 'object-studio-title');
  dialog.innerHTML = `
    <header><h2 id="object-studio-title">${t('objectStudio')}</h2>
      <button data-close aria-label="${lang('Cerrar', 'Close')}">✕</button></header>
    <div class="os-body">
      <section class="os-edit">
        <div class="os-title os-connection"><span data-model></span><button data-connect></button></div>
        <label for="os-brief">${lang('Describe el objeto', 'Describe your object')}</label>
        <textarea id="os-brief" rows="3" maxlength="4000" placeholder="${lang('Robot naranja con ruedas, ojos y una hélice arriba…', 'Orange robot with wheels, eyes and a rotor on top…')}"></textarea>
        <button data-generate>${lang('Crear con Ollama', 'Create with Ollama')}</button>
        <p data-generation role="status"></p>
        <div data-starters>
          <p>${lang('Empieza con una base editable, incluso sin conexión.', 'Start with an editable base, even offline.')}</p>
        </div>
        <div data-plan hidden></div>
        <div class="os-actions"><button data-library>⊞ ${lang('Piezas base', 'Components')}</button>
          <button data-undo hidden>${lang('Deshacer', 'Undo')}</button>
          <button data-redo hidden>${lang('Rehacer', 'Redo')}</button></div>
        <details data-workshop><summary>${lang('Taller · Construir por instrucciones', 'Workshop · Build with commands')}</summary>
          <p>${lang('Una línea por pieza. Prueba un ejemplo o pega las instrucciones de un modelo.', 'One part per line. Try an example or paste model instructions.')}</p>
          <div class="os-samples" data-scripts></div>
          <textarea id="os-script" rows="8" maxlength="16000" aria-label="${lang('Instrucciones de montaje', 'Assembly commands')}" spellcheck="false"></textarea>
          <label class="os-include"><input type="checkbox" data-extend> ${lang('Aplicar sobre el objeto actual', 'Apply to the current object')}</label>
          <div class="os-actions">
            <button data-run>${lang('Construir en 3D', 'Build in 3D')}</button>
            <button data-script-prompt>${lang('Copiar prompt corto', 'Copy short prompt')}</button>
          </div>
          <p data-script-status role="status"></p>
        </details>
        <details data-advanced><summary>${lang('Receta JSON, ejemplos y otros modelos', 'JSON recipe, examples and other models')}</summary>
        <label class="os-include"><input type="checkbox" data-include> ${lang('Partir de la receta actual', 'Start from the current recipe')}</label>
        <button data-prompt>${lang('Copiar prompt para ChatGPT', 'Copy prompt for ChatGPT')}</button>
        <p data-copy-status role="status">${lang('Envía el prompt a Astra u otro modelo. Pega su respuesta abajo.', 'Send the prompt to Astra or another model. Paste the reply below.')}</p>
        <textarea data-fallback hidden readonly rows="4" aria-label="Prompt"></textarea>
        <label for="os-json">${lang('Receta JSON', 'JSON recipe')}</label>
        <div class="os-samples">
          <button data-example="toucan">${lang('Tucán', 'Toucan')}</button>
          <button data-example="seaplane">${lang('Hidroavión', 'Seaplane')}</button>
          <button data-example="guitar">${lang('Guitarra', 'Guitar')}</button>
          <button data-example="camera">${lang('Cámara', 'Camera')}</button>
          <button data-example="camper">${lang('Furgoneta', 'Camper')}</button>
          <button data-example="fan">${lang('Ventilador', 'Fan')}</button>
          <button data-example="arcade">${lang('Mercado', 'Market')}</button>
          <button data-example="bonsai">${lang('Bonsái', 'Bonsai')}</button>
          <button data-example="radio">Radio</button>
          <button data-example="lantern">${lang('Farol', 'Lantern')}</button>
          <button data-example="stool">${lang('Taburete', 'Stool')}</button>
          <button data-restore hidden>${lang('Mi receta', 'My recipe')}</button>
        </div>
        <textarea id="os-json" spellcheck="false" rows="10" maxlength="1000000"></textarea>
        <div class="os-actions">
          <button data-preview>${lang('Ver en 3D', 'Preview 3D')}</button>
          <button data-save>↓ JSON</button>
        </div>
        </details>
        <p data-error role="alert"></p>
        <button data-correction hidden>${lang('Copiar informe para el modelo', 'Copy feedback for the model')}</button>
      </section>
      <section class="os-library" hidden></section>
      <section class="os-stage">
        <div class="os-title">
          <h3 data-name></h3><span data-dimensions></span>
          <select data-asset-finish aria-label="${lang('Acabado del modelo','Model finish')}" disabled>
            <option value="">${lang('Acabado automático','Auto finish')}</option>
            <option value="psx">PSX</option><option value="n64">Nintendo 64</option>
            <option value="dreamcast">Dreamcast</option><option value="ps2">PS2</option>
            <option value="ps2plus">PS2+ · ${lang('Ilustrado','Illustrated')}</option>
            <option value="ps3">PS3 · PBR</option>
            <option value="plain">${lang('Liso','Plain')}</option>
            <option value="story">${lang('Fábula','Story')}</option>
            <option value="worn">${lang('Pátina','Worn')}</option>
          </select>
        </div>
        <div class="os-image">
          <canvas data-hero hidden tabindex="0"></canvas>
          <div data-zooms hidden>
            <button data-zoom="1.25" aria-label="${lang('Acercar', 'Zoom in')}">+</button>
            <button data-zoom="0.8" aria-label="${lang('Alejar', 'Zoom out')}">−</button>
          </div>
        </div>
        <div data-views></div>
        <div class="os-parts"><select data-pick aria-label="${lang('Seleccionar pieza', 'Select part')}"></select><span data-info></span></div>
        <div class="os-motion">
          <select data-motion aria-label="${lang('Movimiento', 'Motion')}">
            <option value="">${lang('Sin movimiento', 'Still')}</option>
            <option value="spin">${lang('Girar', 'Spin')}</option>
            <option value="swing">${lang('Oscilar', 'Swing')}</option>
            <option value="lift">${lang('Subir y bajar', 'Lift')}</option>
            <option value="hinge">${lang('Abrir y cerrar', 'Open and close')}</option>
            <option value="orbit">${lang('Órbita', 'Orbit')}</option>
          </select>
          <select data-axis aria-label="${lang('Eje', 'Axis')}"><option>Y</option><option>X</option><option>Z</option></select>
          <button data-play-motion disabled>▶ ${lang('Probar', 'Play')}</button>
        </div>
        <details data-timing hidden>
          <summary data-timing-summary></summary>
          <div class="os-drive">
            <label>${lang('Duración (s)', 'Duration (s)')}<input type="number" data-seconds min=".25" max="60" step=".25"></label>
            <label>${lang('Pivote', 'Pivot')}<select data-pivot></select></label>
            <label><span data-units></span><input type="number" data-amount min="-360" max="360" step="any"></label>
            <label hidden>${lang('Sentido', 'Direction')}<select data-direction>
              <option value="360">${lang('Directo', 'Forward')}</option>
              <option value="-360">${lang('Inverso', 'Reverse')}</option>
            </select></label>
          </div>
          <p>${lang('Elige otra pieza y asígnale movimiento para sincronizarla.', 'Select another part and give it motion to synchronize it.')}</p>
        </details>
        <div class="os-specs"><span data-stats></span><div data-swatches></div></div>
        <p data-issues role="status"></p>
        <button data-repair hidden></button>
        <div class="os-actions" data-export><button data-add disabled>＋ ${lang('Añadir a la escena', 'Add to scene')}</button>
        <button data-svg disabled>↓ ${lang('Plano SVG', 'SVG plan')}</button>
        <button data-glb disabled>↓ GLB</button>
        <button data-skin>${lang('Fundir y animar', 'Fuse and animate')}</button>
        ${gameLODPicker(getLang()==='es')}
        <button data-game-glb hidden disabled title="${lang('Un material y una malla por conjunto móvil', 'One material and one mesh per moving assembly')}">↓ ${lang('GLB para juego','Game GLB')}</button></div>
      </section>
    </div>`;
  const find = (selector) => dialog.querySelector(selector);
  const input = find('#os-json');
  const brief = find('#os-brief');
  const error = find('[data-error]');
  const stage = setupStage(dialog, lang);
  const glb = find('[data-glb]');
  const packed = find('[data-game-glb]');
  const gameLOD = find('[data-game-lod]');
  const format = gameFormat(gameLOD, packed, getLang() === 'es');
  const finish = find('[data-asset-finish]');
  const add = find('[data-add]');
  const save = find('[data-save]');
  const correction = find('[data-correction]');
  const restore = find('[data-restore]');
  const include = find('[data-include]');
  const undo = find('[data-undo]');
  const redo = find('[data-redo]');
  const svg = find('[data-svg]');
  const repair = find('[data-repair]');
  const script = find('#os-script');
  const status = find('[data-script-status]');
  const timing = find('[data-timing]');
  const seconds = find('[data-seconds]');
  const amount = find('[data-amount]');
  const direction = find('[data-direction]');
  const pivot = find('[data-pivot]');
  const library = find('.os-library');
  const edits = [];
  const future = [];
  let linked;
  const structure = r => JSON.stringify([r.parts,r.modules]);
  const linkProgram = r => { linked = { source: script.value, parts: structure(r) }; };
  let activePlan;
  let verified = '';
  function remember(text, plan = activePlan) {
    future.length = 0;
    redo.hidden = true;
    if (edits.at(-1)?.text === text) return;
    edits.push({ text, plan });
    if (edits.length > 12) edits.shift();
    undo.hidden = false;
  }
  let exporting = false;
  let feedback = '';
  let recipe;
  let timer;
  input.value = options.recipe ? compactText(options.recipe) : draftText || compactText(OBJECT_EXAMPLES.radio);
  if (options.recipe && draftText && draftText !== input.value) remember(draftText, draftPlan);
  brief.value = options.brief || briefText;
  const motion = find('[data-motion]'),
    axis = find('[data-axis]'),
    play = find('[data-play-motion]');
  const generator = setupGenerator(dialog, options.connection, lang, (design, plan, field) => {
    if (recipe && activePlan && field && field !== 'base') {
      // Local swatches and hand-authored motion survive unrelated variant edits.
      const updated =
        field === 'paint'
          ? ['body', 'accent']
          : field === 'trim'
            ? ['trim']
            : field === 'finish'
              ? ['accent', 'shadow', 'light']
              : [];
      for (const [slot, color] of Object.entries(recipe.palette || {})) {
        if (!updated.includes(slot)) design.palette[slot] = color;
      }
      const motion = recipe.motion;
      const has = (name) => design.parts.some((part) => part.name === name);
      const replaceMotion =
        (field === 'top' && design.motion && design.motion.target !== motion?.target) ||
        (isMachine(plan) && !['paint', 'trim', 'finish'].includes(field));
      if (replaceMotion && motion && design.motion && motion.seconds) design.motion.seconds = motion.seconds;
      if (!replaceMotion && motion && has(motion.target) && (!motion.pivot || has(motion.pivot)))
        design.motion = motion;
      else if (!motion && field !== 'top' && !replaceMotion) delete design.motion;
    }
    remember(input.value);
    lastEdit = input.value = compactText(design);
    preview(null, plan);
  });
  function invalidate() {
    clearTimeout(timer);
    restore.hidden = !lastEdit || input.value === lastEdit;
    recipe = null;
    feedback = '';
    include.disabled = true;
    add.disabled = glb.disabled = packed.disabled = save.disabled = svg.disabled = true;
    gameLOD.hidden = packed.hidden = finish.disabled = true;
    repair.hidden = timing.hidden = true;
    repair.onclick = null;
    correction.hidden = true;
    stage.clear();
    generator.reset();
    activePlan = null;
    motion.disabled = axis.disabled = play.disabled = true;
    play.textContent = '▶ ' + lang('Probar', 'Play');
    error.textContent = '';
    for (const key of ['name', 'stats', 'swatches', 'issues', 'dimensions'])
      find('[data-' + key + ']').replaceChildren();
  }
  function preview(candidate, plan = null, prepared) {
    invalidate();
    let group = prepared;
    try {
      let parsed = candidate || parseModelJSON(input.value);
      const patch = !candidate && parsed && Object.hasOwn(parsed, 'base');
      if (patch) {
        if (!revision || parsed.base !== revision.id || verified !== revision.text)
          throw new Error(
            lang(
              'Esta respuesta pertenece a otra versión. Recupera «Mi receta» y copia el prompt de nuevo.',
              'This reply belongs to another version. Restore My recipe and copy the prompt again.',
            ),
          );
        const args = validateToolArguments('preview_object', parsed);
        const base = parseModelJSON(verified);
        parsed =
          typeof args.recipe === 'string'
            ? compileWorkshop(args.recipe, base, args.remove)
            : reviseObject(base, args.recipe, args.remove);
      }
      const expanded = !!parsed?.template;
      if (expanded) parsed = normalizeDesign(parsed);
      group ??= buildObject(parsed);
      const review = inspectObject(group);
      find('[data-name]').textContent = group.name;
      stage.show(group, review);
      group = null; // The stage now owns the preview until the next edit or close.
      find('[data-dimensions]').textContent = review.size.map((n) => +n.toFixed(2)).join(' × ');
      find('[data-stats]').textContent =
        review.pieces +
        lang(' piezas', ' pieces') +
        '  ·  ' +
        review.triangles +
        lang(' triángulos', ' triangles');
      find('[data-issues]').textContent = review.issues
        .map((issue) => {
          if (issue.id === 'ROW_OUTSIDE')
            return issue.piece + lang(' sobresale de ', ' extends beyond ') + issue.related + ' (' + issue.measure.axis.toUpperCase() + ').';
          if (issue.id === 'COPLANAR_SKIN')
            return issue.piece + lang(' comparte una cara con ', ' shares a face with ') + issue.related + '.';
          if (issue.id === 'MOUNT_GAP' || issue.id === 'MESH_GAP')
            return issue.piece + lang(' está a ', ' is ') + issue.measure.value + lang(' de ', ' away from ') + issue.related + '.';
          if (issue.id === 'BAND_EMBEDDED')
            return issue.piece + lang(' se hunde ', ' sinks ') + issue.measure.value + lang(' en ', ' into ') + issue.related + '.';
          if (issue.id === 'coincident')
            return (
              lang('Piezas superpuestas ', 'Overlapping parts ') +
              issue.pairs.map((pair) => pair.join(' / ')).join(', ')
            );
          if (issue.id === 'enclosed')
            return (
              lang('Piezas ocultas ', 'Hidden parts ') +
              issue.pairs.map(([a, b]) => a + lang(' dentro de ', ' inside ') + b).join(', ')
            );
          if (issue.id === 'disconnected')
            return lang('Revisa la separación de ', 'Check gaps around ') + issue.parts.join(', ');
          if (issue.id === 'single-color')
            return lang(
              'Un acento de color puede separar los detalles.',
              'A color accent can help separate details.',
            );
          return formatStyleBudgetWarning(issue, getLang());
        })
        .join(' ');
      correction.hidden = !review.issues.length;
      const used = new Set(review.paletteSlots);
      for (const [slot, color] of Object.entries({ ...DEFAULT_PALETTE, ...STYLES[parsed.style]?.palette, ...parsed.palette })) {
        if (!used.has(slot)) continue;
        const swatch = document.createElement('input');
        swatch.type = 'color';
        swatch.disabled = !!candidate;
        swatch.value = color.length === 4 ? color.replace(/[0-9a-f]/gi, (c) => c + c) : color;
        swatch.title = slot;
        swatch.setAttribute('aria-label', slot);
        swatch.onchange = () => {
          remember(input.value);
          parsed.palette = { ...parsed.palette, [slot]: swatch.value };
          input.value = compactText(parsed);
          lastEdit = input.value;
          preview(null, activePlan);
        };
        find('[data-swatches]').append(swatch);
      }
      if (candidate) return true;
      if (expanded) {
        remember(input.value);
        lastEdit = input.value = compactText(parsed);
      }
      if (patch) {
        remember(verified);
        lastEdit = input.value = compactText(parsed);
        restore.hidden = true;
        find('[data-copy-status]').textContent = lang(
          'Cambios aplicados a la receta. Puedes deshacerlos.',
          'Changes applied to the recipe. You can undo them.',
        );
      }
      verified = input.value;
      if (revision?.text !== verified) revision = null;
      if (!review.withinBudget) {
        const cost = review.layout
          .slice()
          .sort((a, b) => b.triangles - a.triangles)
          .slice(0, 5);
        feedback =
          lang('Triángulos por conjunto, incluidas las copias', 'Triangles per assembly including copies') +
          ' — ' +
          cost.map((p) => p.name + ' (' + p.triangles + ')').join(', ');
      }
      recipe = parsed;
      activePlan = plan;
      if (plan) generator.showChoices(plan);
      if (parsed.motion) stage.focus(parsed.motion.target);
      updateMotion();
      if (
        review.issues.some((i) => i.id === 'triangles-over-budget') ||
        review.issues.some((i) => i.patch || ['disconnected', 'coincident'].includes(i.id))
      ) {
        const suggestion = repairObject(parsed, review);
        if (suggestion) {
          repair.hidden = false;
          repair.textContent =
            lang('Corregir', 'Repair') +
            ' · ' +
            suggestion.changes.join(', ') +
            (review.triangles !== suggestion.triangles
              ? ' · ' + review.triangles + ' → ' + suggestion.triangles + ' △'
              : '');
          repair.onclick = () => applyChecked(suggestion.recipe, null);
        }
      }
      include.disabled = false;
      add.disabled = save.disabled = svg.disabled = false;
      finish.disabled = false;
      finish.value = recipe.finish ?? '';
      if (linked && script.value === linked.source && linked.parts === structure(recipe)) {
        // Keep the command copy in step with undo/redo. Never replace a draft.
        script.value = linked.source = workshopProgram(linked.source,finish.value);
      }
      gameLOD.hidden = packed.hidden = !isGameArt(recipe.finish);
      glb.textContent = packed.hidden ? '↓ GLB' : lang('↓ GLB editable', '↓ Editable GLB');
      gameLOD.disabled = packed.disabled = glb.disabled = exporting;
    } catch (problem) {
      const detail = problem.details?.[0];
      error.textContent =
        problem.code === 'VALIDATION_ERROR' && detail ? detail.path + ' ' + detail.message : problem.message;
      if (!candidate && verified) {
        lastEdit = verified;
        restore.hidden = input.value === verified;
      }
      correction.hidden = false;
      if (candidate) find('[data-issues]').textContent = problem.message;
      return false;
    } finally {
      if (group) disposeObject(group);
    }
  }
  async function copyForModel(prompt) {
    const fallback = find('[data-fallback]');
    try {
      await navigator.clipboard.writeText(prompt);
      fallback.hidden = true;
      find('[data-copy-status]').textContent = lang(
        'Copiado. Envíalo al modelo y pega el JSON abajo.',
        'Copied. Send it to the model and paste the JSON below.',
      );
    } catch {
      fallback.hidden = false;
      fallback.value = prompt;
      fallback.select();
      find('[data-copy-status]').textContent = lang(
        'Copia el texto seleccionado con Ctrl+C.',
        'Copy the selected text with Ctrl+C.',
      );
    }
  }
  find('[data-prompt]').onclick = () => {
    if (include.checked && !recipe) {
      preview();
      if (!recipe) return;
    }
    if (include.checked && !revision) {
      const id = 'preview_' + crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0');
      revision = { id, text: verified };
    }
    return copyForModel(
      objectPrompt(
        (include.checked && stage.selected()
          ? lang('Pieza seleccionada ', 'Selected part ') + stage.selected() + ' · '
          : '') + (brief.value.trim() || lang('[Describe aquí tu objeto]', '[Describe your object here]')),
        getLang(),
        include.checked ? recipe : null,
        include.checked ? revision.id : null,
      ),
    );
  };
  correction.onclick = () =>
    copyForModel(
      [
        lang(
          'Corrige tu última receta de Retrovisor. Mantén el diseño y devuelve solo el JSON completo. Revisa este diagnóstico del editor.',
          'Fix your last Retrovisor recipe. Preserve the design and return only the complete JSON. Review this editor diagnostic.',
        ),
        error.textContent || find('[data-issues]').textContent,
        feedback,
        input.value,
      ]
        .filter(Boolean)
        .join('\n'),
    );
  let libraryPlan;
  function closeLibrary(plan = libraryPlan) {
    library.hidden = true;
    find('.os-edit').hidden = false;
    find('[data-export]').hidden = false;
    preview(null, plan);
    find('[data-library]').focus();
  }
  const browse = setupLibrary(library, lang, {
    review: preview,
    cancel: () => closeLibrary(),
    accept: (design) => {
      remember(input.value, libraryPlan);
      lastEdit = input.value = compactText(design);
      closeLibrary(null);
    },
  });
  find('[data-library]').onclick = () => {
    clearTimeout(timer);
    if (!recipe && input.value.trim()) preview();
    const base = recipe;
    libraryPlan = activePlan;
    library.hidden = false;
    find('.os-edit').hidden = true;
    find('[data-export]').hidden = true;
    try {
      browse(base, stage.selected());
    } catch (problem) {
      closeLibrary();
      error.textContent = problem.message;
    }
  };
  undo.onclick = () => {
    future.push({ text: input.value, plan: activePlan });
    redo.hidden = false;
    const { text, plan } = edits.pop();
    lastEdit = input.value = text;
    undo.hidden = !edits.length;
    preview(null, plan);
  };
  redo.onclick = () => {
    edits.push({ text: input.value, plan: activePlan });
    const { text, plan } = future.pop();
    lastEdit = input.value = text;
    undo.hidden = false;
    redo.hidden = !future.length;
    preview(null, plan);
  };
  dialog.oncancel = (event) => {
    if (!library.hidden) {
      event.preventDefault();
      closeLibrary();
    }
  };
  dialog.querySelectorAll('[data-example]').forEach((button) => {
    button.onclick = () => {
      remember(input.value);
      input.value = compactText(OBJECT_EXAMPLES[button.dataset.example]);
      preview();
    };
  });
  input.oninput = () => {
    if (recipe) remember(verified);
    future.length = 0;
    redo.hidden = true;
    if (input.value.trim()) lastEdit = input.value;
    invalidate();
    if (input.value.trim()) timer = setTimeout(preview, 550);
  };
  restore.onclick = () => {
    input.value = lastEdit;
    preview();
  };
  find('[data-preview]').onclick = () => preview(null, activePlan);
  // Validate the complete replacement first. A failed program or motion edit
  // must leave the previous preview and the undo stack intact.
  function applyChecked(next, plan, focus) {
    const candidate = buildObject(next);
    remember(input.value);
    lastEdit = input.value = compactText(next);
    // Hand the validated model to the viewer. Baking it twice is expensive.
    preview(null, plan, candidate);
    if (focus) stage.focus(focus);
  }
  script.value = options.program || workshopText;
  if (options.program && options.recipe) {
    linkProgram(options.recipe);
    if (isGameArt(options.recipe.finish)) find('[data-workshop]').open = true;
  }
  finish.onchange = () => {
    if (!recipe || exporting) return;
    const next = { ...recipe };
    if (finish.value) next.finish = finish.value;
    else delete next.finish;
    try {
      applyChecked(next, activePlan);
    } catch (problem) {
      finish.value = recipe.finish ?? '';
      error.textContent = problem.message;
    }
  };
  const extend = find('[data-extend]');
  const titles = {
    mill: lang('Molino', 'Windmill'),
    rotor: 'Rotor',
    case: lang('Caja', 'Case'),
    plate: lang('Placa', 'Plate'),
    bridge: lang('Puente', 'Bridge'),
  };
  const games = Object.fromEntries(Object.entries(assetExamples).map(([id, example]) => {
    titles[id] = lang(example.label, example.en);
    return [id, example.program.split('\n')];
  }));
  for (const [id, lines] of Object.entries({ ...workshopSamples, ...games })) {
    const button = document.createElement('button');
    button.dataset.sample = id;
    button.textContent = titles[id];
    button.onclick = () => {
      script.value = lines.join('\n');
      extend.checked = false;
      status.textContent = '';
    };
    find('[data-scripts]').append(button);
  }
  find('[data-run]').onclick = () => {
    try {
      if (extend.checked && !recipe)
        throw new Error(lang('Primero carga un objeto válido.', 'Load a valid object first.'));
      const next = compileWorkshop(script.value, extend.checked ? recipe : null);
      if (!extend.checked && next.name === 'Taller') {
        const sample = Object.values(assetExamples).find(e => e.program === script.value.trim());
        if (sample) next.name = sample.name;
      }
      // Replaying the AI panel's commands must preserve the exported model
      // name. A new sample or a different assembly keeps its own name.
      if (!extend.checked && options.program && recipe?.name && next.name==='Taller' &&
          recipe.parts?.length===next.parts.length && next.parts.every((p,i)=>p.name===recipe.parts[i].name))
        next.name=recipe.name;
      applyChecked(next, null);
      if (!extend.checked) linkProgram(next);
      status.textContent = lang(
        'Construido. Puedes deshacer o editar la receta.',
        'Built. Undo or edit the recipe.',
      );
    } catch (e) {
      status.textContent = e.message.replace(/^\/program\/(\d+)/, lang('Línea $1 ·', 'Line $1 ·'));
    }
  };
  find('[data-script-prompt]').onclick = async () => {
    const prompt = workshopPrompt(brief.value || lang('[Tu objeto]', '[Your object]'));
    try {
      await navigator.clipboard.writeText(prompt);
      status.textContent = lang(
        'Pega el prompt en tu modelo y trae las instrucciones aquí.',
        'Paste into your model and bring the commands back here.',
      );
    } catch {
      find('[data-advanced]').open = true;
      const fallback = find('[data-fallback]');
      fallback.hidden = false;
      fallback.value = prompt;
      fallback.select();
    }
  };
  const drivesOf = (m) => (m ? [m, ...(m.followers || [])] : []);
  const defaults = { spin: 360, orbit: 360, hinge: 90, swing: 35, lift: 0.3 };
  function updateMotion() {
    if (!recipe) return;
    const drives = drivesOf(recipe.motion);
    const current = drives.find((d) => d.target === stage.selected());
    motion.disabled = false;
    motion.value = current?.kind || '';
    axis.value = (current?.axis || 'y').toUpperCase();
    axis.disabled = !current;
    play.disabled = !drives.length;
    timing.hidden = !drives.length;
    find('[data-timing-summary]').textContent =
      drives.length +
      lang(
        drives.length === 1 ? ' movimiento' : ' movimientos',
        drives.length === 1 ? ' motion' : ' motions',
      ) +
      ' · ' +
      (recipe.motion?.seconds ?? 2) +
      ' s';
    seconds.value = recipe.motion?.seconds ?? 2;
    pivot.replaceChildren(
      new Option(lang('Centro', 'Center'), ''),
      new Option(lang('Cada copia', 'Each copy'), '@each'),
    );
    for (const part of recipe.parts)
      if (!drives.some((d) => d.target === part.name)) pivot.add(new Option(part.name, part.name));
    pivot.value = current?.independent
      ? '@each'
      : current?.pivot === current?.target
        ? ''
        : current?.pivot || '';
    pivot.disabled = !current || current.kind === 'lift';
    const rotating = ['spin', 'orbit'].includes(current?.kind);
    amount.parentElement.hidden = rotating;
    direction.parentElement.hidden = !rotating;
    direction.value = current?.amount < 0 ? '-360' : '360';
    find('[data-units]').textContent =
      current?.kind === 'lift' ? lang('Distancia', 'Distance') : lang('Ángulo (°)', 'Angle (°)');
    amount.disabled = !current;
    amount.value = current ? (current.amount ?? defaults[current.kind]) : '';
  }
  find('[data-pick]').addEventListener('partfocus', updateMotion);
  function changeMotion(event) {
    if (!recipe) return;
    const target = stage.selected();
    const next = structuredClone(recipe);
    const drives = drivesOf(next.motion);
    const previous = drives.find((d) => d.target === target);
    try {
      if (event.target === seconds) next.motion.seconds = seconds.valueAsNumber;
      else if (!target)
        throw new Error(
          lang('Selecciona una pieza en el modelo antes de animarla.', 'Pick a part on the model first.'),
        );
      else if (!motion.value) {
        const remaining = drives.filter((d) => d.target !== target);
        if (!remaining.length) delete next.motion;
        else {
          const [master, ...followers] = remaining;
          // Preserve the common time base if a follower becomes the master.
          delete master.followers;
          next.motion = {
            ...master,
            seconds: recipe.motion.seconds ?? 2,
            ...(followers.length ? { followers } : {}),
          };
        }
      } else {
        const part = recipe.parts.find((item) => item.name === target);
        const wheel = ['wheel', 'rallyWheel'].includes(part?.use);
        const drive = previous || { target };
        if (!previous && wheel) {
          axis.value = 'X';
          drive.independent = true;
        }
        if (drive.kind !== motion.value) delete drive.amount;
        Object.assign(drive, { kind: motion.value, axis: axis.value.toLowerCase() });
        if (event.target === amount) drive.amount = amount.valueAsNumber;
        if (event.target === direction) drive.amount = Number(direction.value);
        if (event.target === pivot || drive.kind === 'lift') {
          delete drive.independent;
          delete drive.pivot;
          if (drive.kind !== 'lift' && pivot.value === '@each') drive.independent = true;
          else if (drive.kind !== 'lift' && pivot.value) drive.pivot = pivot.value;
        }
        if (drive.kind === 'orbit' && !drive.pivot && event.target !== pivot) {
          const layout = compileObject(recipe).layout;
          const row = layout.find((p) => p.name === target);
          const anchor = layout.find(
            (p) =>
              p.name !== target &&
              !drives.some((d) => d.target === p.name) &&
              p.center.some((v, i) => 'xyz'[i] !== drive.axis && v !== row.center[i]),
          );
          if (anchor) drive.pivot = anchor.name;
        }
        if (!next.motion) next.motion = drive;
        else if (!previous) (next.motion.followers ||= []).push(drive);
      }
      applyChecked(next, activePlan, target);
    } catch (problem) {
      error.textContent = problem.message;
      updateMotion();
    }
  }
  for (const field of [motion, axis, seconds, amount, pivot, direction]) field.onchange = changeMotion;
  play.onclick = () => {
    play.textContent = stage.toggleMotion() ? '■ ' + lang('Parar', 'Stop') : '▶ ' + lang('Probar', 'Play');
  };
  function download(blob, name) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  save.onclick = () =>
    download(new Blob([compactText(recipe)], { type: 'application/json' }), 'retrovisor-object.json');
  svg.onclick = () => {
    let group;
    try {
      group = buildObject(recipe);
      download(new Blob([workshopDrawing(group, es)], { type: 'image/svg+xml' }), 'retrovisor.svg');
    } catch (e) {
      error.textContent = e.message;
    } finally {
      if (group) disposeObject(group);
    }
  };
  async function exportObject(game) {
    const snapshot = structuredClone(recipe);
    const options = game ? format() : {};
    finish.disabled = gameLOD.disabled = packed.disabled = glb.disabled = exporting = true;
    status.textContent = options.archive ? lang('Preparando los tres niveles…', 'Preparing three detail levels…')
      : lang('Preparando GLB…', 'Preparing GLB…');
    try {
      const { downloadObjectGLB, gameExportMessage } = await import('./download-object.js');
      const stats = await downloadObjectGLB(snapshot, options);
      status.textContent = game ? gameExportMessage(stats, getLang() === 'es')
        : lang('GLB editable descargado.', 'Editable GLB downloaded.');
    } catch (problem) {
      status.textContent = '';
      error.textContent = problem.message;
    } finally {
      exporting = false;
      finish.disabled = gameLOD.disabled = packed.disabled = glb.disabled = !recipe;
    }
  }
  glb.onclick = () => exportObject(false);
  packed.onclick = () => exportObject(true);
  find('[data-skin]').onclick = async () => {
    const { openSkinPanel } = await import('./skin-panel.js');
    openSkinPanel({ recipe, onDesign: (design) => applyChecked(design, null) });
  };
  add.onclick = () => {
    insertObjectRecipe(recipe);
    dialog.close();
  };
  find('[data-close]').onclick = () => dialog.close();
  dialog.onkeydown = (event) => event.stopPropagation();
  dialog.onclose = () => {
    generator.dispose();
    clearTimeout(timer);
    stage.dispose();
    draftText = input.value;
    workshopText = script.value;
    draftPlan = library.hidden ? activePlan : libraryPlan;
    briefText = brief.value;
    dialog.remove();
  };
  document.body.append(dialog);
  dialog.showModal();
  // Detailed assets may take a few seconds to paint on a CPU. Show the
  // editable source and a close button before starting the first preview.
  // Never apply that delayed build over a user edit or a reopened dialog.
  if (isGameArt(options.recipe?.finish)) {
    const body = find('.os-body');
    const pending = document.createElement('span');
    pending.setAttribute('role', 'status');
    pending.textContent = lang(' · Preparando vista previa…', ' · Preparing preview…');
    find('#object-studio-title').append(pending);
    body.inert = true;
    body.setAttribute('aria-busy', 'true');
    requestAnimationFrame(() => setTimeout(() => {
      if (!dialog.open) return;
      pending.remove();
      body.inert = false;
      body.removeAttribute('aria-busy');
      showInitialPreview();
    }, 0));
  } else showInitialPreview();

  function showInitialPreview() {
    preview(null, options.recipe ? null : draftPlan);
    if (options.focusPart && recipe?.parts?.some(p=>p.name===options.focusPart)) {
      stage.focus(options.focusPart);
      if (options.program) {
        // Select a complete assignment when it exists. Generated subparts
        // may have no independent source line.
        const line=script.value.split('\n').find(row=>row.includes('=') && row.split('=')[0].trim()===options.focusPart);
        if (line) {
          const start=('\n'+script.value).indexOf('\n'+line);
          find('[data-workshop]').open=true;
          if (!matchMedia('(pointer:coarse)').matches) script.focus({preventScroll:true});
          script.setSelectionRange(start,start+line.length);
        }
      }
    }
    if (options.autoplay && !play.disabled) {
      // On a phone the two columns stack. A play request should open directly
      // on the animation, with the editor still available below it.
      dialog.setAttribute('data-autoplay', '');
      play.click();
      play.focus({ preventScroll: true });
    }
  }
}

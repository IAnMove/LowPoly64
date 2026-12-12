import './object-studio.css';
import { getLang, t } from '../shared/i18n.js';
import { formatStyleBudgetWarning } from '../viewport/style-budget.js';
import { parseModelJSON, insertObjectRecipe } from '../viewport/json-import.js';
import { DEFAULT_PALETTE } from './object-schema.js';
import { OBJECT_EXAMPLES, objectPrompt } from './object-examples.js';
import { setupLibrary } from './object-library.js';
import { setupStage } from './object-stage.js';
import { setupGenerator } from './studio-generator.js';
import { reviseObject } from './object-design.js';
import { validateToolArguments } from '../agent/tool-validation.js';
import { buildObject, disposeObject, inspectObject } from './object-review.js';

let draftText = '';
let draftPlan;
let lastEdit = '';
let briefText = '';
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
          <p>${lang('Cinco bases combinables y once modelos para recolorear. Prueba una base sin usar IA.', 'Five modular bases and eleven models to recolor. Try a base offline.')}</p>
        </div>
        <div data-plan hidden></div>
        <div class="os-actions"><button data-library>⊞ ${lang('Piezas base', 'Components')}</button>
          <button data-undo hidden>${lang('Deshacer cambio', 'Undo change')}</button></div>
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
        <div class="os-title"><h3 data-name></h3><span data-dimensions></span></div>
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
          </select>
          <select data-axis aria-label="${lang('Eje', 'Axis')}"><option>Y</option><option>X</option><option>Z</option></select>
          <button data-play-motion disabled>▶ ${lang('Probar', 'Play')}</button>
        </div>
        <div class="os-specs"><span data-stats></span><div data-swatches></div></div>
        <p data-issues role="status"></p>
        <div class="os-actions" data-export><button data-add disabled>＋ ${lang('Añadir a la escena', 'Add to scene')}</button>
        <button data-glb disabled>↓ GLB</button></div>
      </section>
    </div>`;
  const find = (selector) => dialog.querySelector(selector);
  const input = find('#os-json');
  const brief = find('#os-brief');
  const error = find('[data-error]');
  const stage = setupStage(dialog, lang);
  const glb = find('[data-glb]');
  const add = find('[data-add]');
  const save = find('[data-save]');
  const correction = find('[data-correction]');
  const restore = find('[data-restore]');
  const include = find('[data-include]');
  const undo = find('[data-undo]');
  const library = find('.os-library');
  const edits = [];
  let activePlan;
  let verified = '';
  function remember(text, plan = activePlan) {
    edits.push({ text, plan });
    if (edits.length > 12) edits.shift();
    undo.hidden = false;
  }
  let exporting = false;
  let feedback = '';
  let recipe;
  let timer;
  input.value = draftText || compactText(OBJECT_EXAMPLES.radio);
  brief.value = options.brief || briefText;
  const motion = find('[data-motion]'), axis = find('[data-axis]'), play = find('[data-play-motion]');
  const generator = setupGenerator(dialog, options.connection, lang, (design, plan, field) => {
    if (recipe && activePlan && field && field !== 'base') {
      // Local swatches and hand-authored motion survive unrelated variant edits.
      const updated = field === 'paint' ? ['body','accent'] : field === 'trim' ? ['trim'] : [];
      for (const [slot, color] of Object.entries(recipe.palette || {})) {
        if (!updated.includes(slot)) design.palette[slot] = color;
      }
      const motion = recipe.motion;
      const has = name => design.parts.some(part => part.name === name);
      const replaceMotion = field === 'top' && design.motion && design.motion.target !== motion?.target;
      if (!replaceMotion && motion && has(motion.target) && (!motion.pivot || has(motion.pivot))) design.motion = motion;
      else if (!motion && field !== 'top') delete design.motion;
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
    add.disabled = glb.disabled = save.disabled = true;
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
  function preview(candidate, plan = null) {
    invalidate();
    let group;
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
        parsed = reviseObject(parseModelJSON(verified), args.recipe, args.remove);
      }
      group = buildObject(parsed);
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
      for (const [slot, color] of Object.entries({ ...DEFAULT_PALETTE, ...parsed.palette })) {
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
      motion.disabled = false;
      motion.value = parsed.motion?.kind || '';
      axis.value = (parsed.motion?.axis || 'y').toUpperCase();
      axis.disabled = play.disabled = !parsed.motion;
      if (parsed.motion) stage.focus(parsed.motion.target);
      include.disabled = false;
      add.disabled = save.disabled = false;
      glb.disabled = exporting;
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
    const { text, plan } = edits.pop();
    lastEdit = input.value = text;
    undo.hidden = !edits.length;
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
      edits.length = 0;
      undo.hidden = true;
      input.value = compactText(OBJECT_EXAMPLES[button.dataset.example]);
      preview();
    };
  });
  input.oninput = () => {
    edits.length = 0;
    undo.hidden = true;
    if (input.value.trim()) lastEdit = input.value;
    invalidate();
    if (input.value.trim()) timer = setTimeout(preview, 550);
  };
  restore.onclick = () => {
    input.value = lastEdit;
    preview();
  };
  find('[data-preview]').onclick = () => preview(null, activePlan);
  motion.onchange = axis.onchange = () => {
    if (!recipe) return;
    const target = stage.selected() || recipe.motion?.target;
    if (motion.value && !target) {
      error.textContent = lang('Selecciona una pieza en el modelo antes de animarla.', 'Pick a part on the model first.');
      motion.value = '';
      return;
    }
    const next = structuredClone(recipe);
    if (motion.value) {
      const part = recipe.parts.find(item => item.name === target);
      const wheel = ['wheel','rallyWheel'].includes(part?.use);
      const previous = recipe.motion?.target === target ? recipe.motion : null;
      if (wheel && !previous) axis.value = 'X';
      next.motion = { ...(previous || (wheel ? { independent:true } : {})),
        target, kind: motion.value, axis: axis.value.toLowerCase() };
      if (previous?.kind !== motion.value) delete next.motion.amount;
    } else delete next.motion;
    remember(input.value);
    lastEdit = input.value = compactText(next);
    preview(null, activePlan);
  };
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
  glb.onclick = async () => {
    const snapshot = recipe;
    let group;
    glb.disabled = exporting = true;
    try {
      // Build a clean model so selection highlights never enter the exported asset.
      group = buildObject(snapshot);
      const { exportGroupBuffer } = await import('../agent/glb-artifact.js');
      const bytes = await exportGroupBuffer(group);
      download(new Blob([bytes], { type: 'model/gltf-binary' }), 'retrovisor-object.glb');
    } catch (problem) {
      error.textContent = problem.message;
    } finally {
      if (group) disposeObject(group);
      exporting = false;
      glb.disabled = !recipe;
    }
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
    draftPlan = library.hidden ? activePlan : libraryPlan;
    briefText = brief.value;
    dialog.remove();
  };
  document.body.append(dialog);
  dialog.showModal();
  preview(null, draftPlan);
}

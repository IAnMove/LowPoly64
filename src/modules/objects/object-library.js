import { COMPONENTS } from './object-components.js';
import { getComponentList, compileObject } from './object-design.js';
import { FACES } from './object-schema.js';
import { renderComponentThumbnails } from './object-review.js';

let images;
const faceLabels = ['Arriba', 'Abajo', 'Izquierda', 'Derecha', 'Frente', 'Detrás'];

function availableName(id, parts) {
  const names = new Set(parts.map((part) => part.name));
  let name = id;
  for (let i = 2; names.has(name); i++) name = id.slice(0, 48 - String(i).length) + i;
  return name;
}

// A pending addition only affects the preview. Closing the library restores
// the draft, even if the user browsed several components or hit a limit.
export function setupLibrary(panel, lang, { review, accept, cancel }) {
  panel.innerHTML = `
    <div class="os-title"><h3>${lang('Piezas base', 'Components')}</h3>
      <button data-cancel>${lang('Volver', 'Back')}</button>
    </div>
    <p>${lang('Selecciona una pieza. Verás cómo queda antes de añadirla.', 'Select a component to try it on your design.')}</p>
    <div class="os-grid"></div>
    <div class="os-title"><strong data-kind></strong><span data-native></span></div>
    <div class="os-where">
      <label>${lang('Unir a', 'Attach to')}<select data-target></select></label>
      <label>${lang('Cara', 'Face')}<select data-face></select></label>
      <label>${lang('Alineación', 'Alignment')}<select data-align></select></label>
      <label>${lang('Escala', 'Scale')}<select data-scale></select></label>
      <label data-copies hidden>${lang('Copia', 'Copy')}<select data-copy></select></label>
    </div>
    <div class="os-options">
      <label><input type="checkbox" data-surface> ${lang('Tocar superficie', 'Snap to surface')}</label>
      <label><input type="checkbox" data-orient> ${lang('Orientar hacia fuera', 'Face outwards')}</label>
    </div>
    <button data-apply></button>`;
  const find = (selector) => panel.querySelector(selector);
  const target = find('[data-target]'),
    face = find('[data-face]'),
    apply = find('[data-apply]');
  const grid = find('.os-grid');
  const align = find('[data-align]'),
    scale = find('[data-scale]'),
    surface = find('[data-surface]'),
    orient = find('[data-orient]'),
    copy = find('[data-copy]');
  const angles = {
    right: [0, 90, 0],
    left: [0, -90, 0],
    back: [0, 180, 0],
    top: [-90, 0, 0],
    bottom: [90, 0, 0],
  };
  for (const n of [25, 50, 75, 100, 125, 150, 200, 300]) scale.add(new Option(n + ' %', String(n / 100)));
  const positions = ['↖', '↑', '↗', '←', lang('Centro', 'Center'), '→', '↙', '↓', '↘'];
  positions.forEach((value, i) =>
    align.add(new Option(value, [(i % 3) - 1, 1 - Math.floor(i / 3)].join(','))),
  );
  const es = lang(true, false);
  FACES.forEach((value, i) => face.add(new Option(es ? faceLabels[i] : value, value)));
  const componentList = getComponentList();
  let current = componentList[0],
    base,
    candidate;
  function refresh() {
    const { id, size } = current;
    find('[data-kind]').textContent = es ? current.es : current.en;
    find('[data-native]').textContent =
      size.map((n) => +n.toFixed(2)).join(' × ') + ' · ' + current.triangles + ' △';
    for (const button of grid.children) button.setAttribute('aria-pressed', String(button.title === id));
    const standalone = !target.value;
    for (const input of [face, scale, align, surface, orient]) input.disabled = standalone;
    if (standalone) {
      // Give the author editable source rather than an opaque singleton.
      candidate = structuredClone(
        current.source ?? { name: es ? current.es : current.en, parts: COMPONENTS[id].parts },
      );
    } else {
      candidate = structuredClone(base);
      candidate.parts.push({
        name: availableName(id, base.parts),
        use: id,
        ...(scale.value !== '1'
          ? { size: size.map((n) => Math.max(0.01, +(n * Number(scale.value)).toFixed(5))) }
          : {}),
        ...(orient.checked && angles[face.value] ? { rotation: angles[face.value] } : {}),
        attach: {
          to: target.value,
          face: face.value,
          ...(surface.checked ? { surface: true } : {}),
          ...(copy.value ? { copy: Number(copy.value) } : {}),
          ...(align.value !== '0,0' ? { align: align.value.split(',').map(Number) } : {}),
        },
      });
    }
    apply.textContent = standalone
      ? lang('Usar como receta nueva', 'Start new recipe')
      : lang('＋ Añadir a la receta', '＋ Add to recipe');
    apply.disabled = !review(candidate);
  }
  function chooseTarget() {
    const part = base?.parts.find((p) => p.name === target.value);
    const copies =
      (part?.repeat?.count || part?.radial?.count || 1) * (part?.mirror === 'xz' ? 4 : part?.mirror ? 2 : 1);
    find('[data-copies]').hidden = copies === 1;
    copy.replaceChildren(new Option(lang('Todas', 'All'), ''));
    for (let i = 1; i <= copies; i++) copy.add(new Option(String(i), String(i)));
    refresh();
  }
  target.onchange = chooseTarget;
  for (const el of [face, scale, align, surface, orient, copy]) el.onchange = refresh;
  find('[data-cancel]').onclick = cancel;
  apply.onclick = () => accept(candidate);
  return function open(recipe, selected) {
    base = recipe;
    if (!images) images = renderComponentThumbnails(componentList);
    // Let authors try the local modules from the current AI response too.
    const custom = (base?.modules || []).map((module) => {
      const source = {
        name: module.name,
        parts: module.parts,
        modules: base.modules.filter((m) => m !== module),
        ...(base.palette ? { palette: base.palette } : {}),
      };
      const [{ size, triangles }] = compileObject({
        name: 'measure',
        modules: base.modules,
        parts: [{ name: 'm', use: module.name }],
      }).layout;
      return { id: module.name, es: module.name, en: module.name, size, triangles, source };
    });
    const previews = custom.length ? renderComponentThumbnails(custom) : null;
    if (current.source) current = custom.find((c) => c.id === current.id) || componentList[0];
    grid.replaceChildren();
    for (const component of [...custom, ...componentList]) {
      const button = document.createElement('button');
      if (component.source) button.dataset.local = component.id;
      else button.dataset.component = component.id;
      button.title = component.id;
      const image = document.createElement('img');
      image.alt = '';
      image.src = (component.source ? previews : images).get(component.id);
      button.append(image, (component.source ? '◆ ' : '') + (es ? component.es : component.en));
      button.onclick = () => {
        current = component;
        refresh();
      };
      grid.append(button);
    }
    const parts = recipe?.parts || [];
    target.replaceChildren(new Option(lang('Nueva receta', 'New recipe'), ''));
    for (const p of parts) target.add(new Option(p.name, p.name));
    target.value = selected || parts[0]?.name || '';
    face.value = 'front';
    align.value = '0,0';
    scale.value = '1';
    surface.checked = orient.checked = false;
    chooseTarget();
    find('[data-cancel]').focus();
  };
}

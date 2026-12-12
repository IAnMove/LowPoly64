import { normalizeOllamaEndpoint } from '../agent/ollama-endpoint.js';
import { planChoices } from './design-plan.js';
import { machines, machinePlan, isMachine } from './mechanism-plan.js';
import { COMPONENTS } from './object-components.js';
import { assemblePlan } from './plan-assembly.js';

const settingsKey = 'retrovisor.agent.ollama.v1';
const configUrl = import.meta.env.VITE_RETROVISOR_AGENT_URL || 'http://127.0.0.1:47831/agent/config';
const names = {
  windmill: 'Molino',
  locomotive: 'Locomotora',
  factory: 'Fábrica',
  chest: 'Cofre',
  walker: 'Caminante',
  invention: 'Montaje libre',
  shaft: 'Eje',
  glazing: 'Ventana',
  blades: 'Aspas',
  cap: 'Cubierta',
  right: 'Derecha',
  left: 'Izquierda',
  back: 'Detrás',
  cone: 'Cónica',
  pyramid: 'Piramidal',
  cargo: 'Vagón',
  cab: 'Cabina',
  freight: 'Mercancías',
  stacks: 'Chimeneas',
  sign: 'Indicador',
  clock: 'Reloj',
  lid: 'Tapa',
  clasp: 'Cierres',
  one: 'Uno',
  two: 'Dos',
  arched: 'Abovedada',
  flat: 'Plana',
  visor: 'Visor',
  tool: 'Manos',
  claw: 'Pinzas',
  core: 'Volumen',
  proportions: 'Proporción',
  support: 'Apoyo',
  face: 'Frente',
  flanks: 'Laterales',
  crown: 'Arriba',
  tip: 'Remate',
  tall: 'Alto',
  wide: 'Ancho',
  compact: 'Compacto',
  bevel: 'Biselado',
  box: 'Caja',
  taper: 'Tronco',
  cylinder: 'Cilindro',
  hex: 'Hexagonal',
  sphere: 'Esfera',
  loft: 'Perfil',
  finish: 'Acabado',
  classic: 'Clásico',
  marine: 'Marino',
  sunset: 'Atardecer',
  forest: 'Bosque',
  base: 'Base',
  paint: 'Cuerpo',
  trim: 'Detalle',
  front: 'Frente',
  top: 'Arriba',
  sides: 'Laterales',
  stand: 'Apoyo',
  robot: 'Robot',
  rover: 'Vehículo',
  game: 'Recreativa',
  kiosk: 'Quiosco',
  tower: 'Torre',
  camera: 'Cámara',
  camper: 'Furgoneta',
  radio: 'Radio',
  fan: 'Ventilador',
  lantern: 'Farol',
  seaplane: 'Hidroavión',
  guitar: 'Guitarra',
  bonsai: 'Bonsái',
  toucan: 'Tucán',
  stool: 'Taburete',
  arcade: 'Mercado',
  teal: 'Turquesa',
  red: 'Rojo',
  orange: 'Naranja',
  yellow: 'Amarillo',
  green: 'Verde',
  blue: 'Azul',
  purple: 'Morado',
  pink: 'Rosa',
  white: 'Blanco',
  black: 'Negro',
  wood: 'Madera',
  cream: 'Crema',
  silver: 'Plata',
  gold: 'Oro',
  auto: 'Auto',
  eyes: 'Ojos',
  screen: 'Pantalla',
  grille: 'Rejilla',
  window: 'Ventana',
  gauge: 'Medidor',
  lights: 'Faros',
  aerial: 'Antena',
  rotor: 'Hélice',
  beacon: 'Baliza',
  roof: 'Tejado',
  handle: 'Asa',
  plant: 'Planta',
  arms: 'Brazos',
  fins: 'Aletas',
  vents: 'Rejillas',
  lamps: 'Lámparas',
  wheels: 'Ruedas',
  feet: 'Pies',
  plinth: 'Peana',
  none: 'Ninguno',
};
const starters = { robot: 'orange', rover: 'blue', game: 'purple', kiosk: 'green', tower: 'red' };
const modular = new Set(Object.keys(starters));

export function setupGenerator(dialog, connection, lang, apply) {
  const find = (selector) => dialog.querySelector(selector);
  const brief = find('#os-brief'),
    button = find('[data-generate]'),
    note = find('[data-generation]');
  const options = find('[data-plan]'),
    advanced = find('[data-advanced]');
  const shortcuts = find('[data-starters]');
  for (const [base, paint] of Object.entries({ ...machines, ...starters })) {
    const start = document.createElement('button');
    start.dataset.base = base;
    start.textContent = lang(names[base], base);
    start.onclick = () => {
      const plan = isMachine({ base })
        ? machinePlan(base)
        : { base, paint, trim: 'white', front: 'auto', top: 'auto', sides: 'auto', stand: 'auto' };
      advanced.open = false;
      apply(assemblePlan(plan), plan);
    };
    shortcuts.append(start);
  }
  let request;
  if (!connection) {
    try {
      connection = JSON.parse(localStorage.getItem(settingsKey));
    } catch {
      /* Optional storage. */
    }
  }
  const ready = Boolean(connection?.model);
  advanced.open = !ready;
  button.hidden = !ready;
  find('[data-connect]').textContent = ready
    ? lang('Cambiar', 'Change')
    : lang('Conectar Ollama', 'Connect Ollama');
  find('[data-connect]').onclick = () => {
    dialog.close();
    window.dispatchEvent(new Event('retrovisor:configure-ollama'));
  };
  const name = find('[data-model]');
  name.textContent = ready ? connection.model : lang('Usa un modelo de tu red', 'Use a local model');
  name.title = ready ? connection.baseUrl || 'Ollama' : '';
  function showChoices(plan) {
    options.replaceChildren();
    const machine = isMachine(plan);
    const fields = { base: [...Object.keys(machines), ...planChoices.base] };
    for (const [key, values] of Object.entries(machine ? machines[plan.base] : planChoices))
      if (key !== 'base') fields[key] = values;
    for (const [key, choices] of Object.entries(fields)) {
      if (!machine && !modular.has(plan.base) && !['base', 'paint', 'trim'].includes(key)) continue;
      const label = document.createElement('label');
      label.textContent = lang(names[key], key);
      const select = document.createElement('select');
      select.dataset.field = key;
      for (const value of choices)
        select.add(new Option(lang(names[value] || COMPONENTS[value]?.es || value, value), value));
      select.value = plan[key];
      select.onchange = () => {
        let next = { ...plan, [key]: select.value };
        if (key === 'base' && isMachine(next)) next = machinePlan(next.base);
        else if (key === 'base' && machine)
          next = {
            base: next.base,
            paint: plan.paint,
            trim: 'white',
            front: 'auto',
            top: 'auto',
            sides: 'auto',
            stand: 'auto',
          };
        apply(assemblePlan(next), next, key);
        options.querySelector('[data-field="' + key + '"]')?.focus();
      };
      label.append(select);
      options.append(label);
    }
    options.hidden = false;
    shortcuts.hidden = true;
    note.textContent =
      machine || modular.has(plan.base)
        ? lang(
            'Ajusta las piezas sin volver a consultar al modelo.',
            'Adjust parts without another model call.',
          )
        : lang('Base de la biblioteca con colores personalizados.', 'Library shape with custom colors.');
  }
  button.onclick = async () => {
    if (request) {
      request.abort();
      return;
    }
    if (!brief.value.trim()) {
      note.textContent = lang(
        'Describe primero el objeto que quieres crear.',
        'Describe what to build first.',
      );
      brief.focus();
      return;
    }
    request = new AbortController();
    const { signal } = request;
    const initial = find('#os-json').value;
    brief.disabled = true;
    button.textContent = lang('Cancelar', 'Cancel');
    note.textContent = lang('Diseñando con ', 'Designing with ') + connection.model + '…';
    try {
      const { assistantUrl } = await (await fetch(configUrl, { signal, cache: 'no-store' })).json();
      const settings = { model: connection.model };
      if (connection.baseUrl) settings.baseUrl = normalizeOllamaEndpoint(connection.baseUrl);
      const response = await fetch(assistantUrl + '/design', {
        method: 'POST',
        signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...settings, brief: brief.value.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || 'Ollama');
      if (signal.aborted || !dialog.open) return;
      if (find('#os-json').value !== initial || !find('.os-library').hidden)
        throw new Error(
          lang(
            'Conservamos tu edición. Vuelve a generar cuando termines.',
            'Kept your edits. Generate again when ready.',
          ),
        );
      apply(assemblePlan(data.plan), data.plan);
      try {
        localStorage.setItem(settingsKey, JSON.stringify(settings));
      } catch {
        /* Session only. */
      }
    } catch (error) {
      note.textContent = signal.aborted
        ? lang('Cancelado.', 'Cancelled.')
        : error instanceof TypeError
          ? lang(
              'Revisa la conexión con Ollama y el asistente local.',
              'Check Ollama and the local companion.',
            )
          : error.message;
    } finally {
      request = null;
      brief.disabled = false;
      button.textContent = lang('Crear con Ollama', 'Create with Ollama');
    }
  };
  return {
    showChoices,
    reset() {
      options.hidden = true;
      shortcuts.hidden = false;
      note.textContent = '';
    },
    dispose() {
      request?.abort();
    },
  };
}

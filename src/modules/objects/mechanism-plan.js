import { constrainPlan, planChoices } from './design-plan.js';

const faces = ['front', 'right', 'back', 'left'];
const colors = {
  paint: planChoices.paint,
  trim: [...planChoices.trim, 'wood'],
  finish: ['classic', 'marine', 'sunset', 'forest'],
};
const palettes = {
  windmill: ['white', 'wood'],
  locomotive: ['green', 'gold'],
  factory: ['red', 'cream'],
  chest: ['wood', 'gold'],
  walker: ['orange', 'white'],
  invention: ['teal', 'gold'],
};
const attachments = [
  'none',
  'lamp',
  'window',
  'dialGauge',
  'vent',
  'panel',
  'eye',
  'gear',
  'propeller',
  'drawer',
  'balcony',
];
const fittings = ['none', 'handle', 'plant', 'chimney', 'beacon', 'rotor', 'roof', 'shade', 'column'];
export const machines = {
  windmill: {
    shaft: faces,
    glazing: [...faces, 'none'],
    blades: ['3', '4', '5', '6', '8'],
    cap: ['cone', 'pyramid'],
    ...colors,
  },
  locomotive: { wheels: ['4', '6'], cargo: ['cab', 'freight'], ...colors },
  factory: { stacks: ['1', '2'], sign: ['clock', 'gauge'], ...colors },
  chest: { lid: ['flat', 'arched'], clasp: ['one', 'two'], ...colors },
  walker: { visor: ['eyes', 'screen'], tool: ['claw', 'lamp'], ...colors },
  invention: {
    core: ['bevel', 'box', 'taper', 'cylinder', 'hex', 'sphere', 'loft'],
    proportions: ['tall', 'wide', 'compact'],
    support: ['plinth', 'wheels', 'feet', 'column', 'none'],
    face: attachments,
    flanks: attachments,
    crown: fittings,
    tip: ['none', 'beacon', 'plant', 'rotor', 'lamp'],
    ...colors,
  },
};
export const isMachine = (plan) => !!plan && Object.hasOwn(machines, plan.base);
export function machinePlan(base) {
  const [paint, trim] = palettes[base];
  const plan = {
    base,
    ...Object.fromEntries(Object.entries(machines[base]).map(([k, v]) => [k, v[0]])),
    paint,
    trim,
  };
  if (base === 'windmill') Object.assign(plan, { glazing: 'right', blades: '4' });
  if (base === 'locomotive') plan.wheels = '6';
  if (base === 'factory') plan.stacks = '2';
  if (base === 'invention')
    Object.assign(plan, { face: 'dialGauge', flanks: 'vent', crown: 'column', tip: 'rotor' });
  return plan;
}
export function validateMachine(plan) {
  if (
    !isMachine(plan) ||
    Object.keys(plan).length !== Object.keys(machines[plan.base]).length + 1 ||
    Object.entries(machines[plan.base]).some(([key, values]) => !values.includes(plan[key]))
  )
    throw new Error('Plan de montaje incompleto. Revisa las opciones.');
  return plan;
}

const cues = {
  invention: /\b(montaje libre|invento|invention|free build|freeform)\b/,
  windmill: /\b(molino(?: de viento)?|windmill)\b|^(?=.*\b(?:aspas|blades)\b)(?=.*\b(?:torre|tower)\b)/s,
  locomotive: /\b(locomotora|tren|locomotive|steam train|train)\b/,
  factory:
    /\b(una fabrica|la fabrica|fabrica (?:con|industrial|de)|factory|factoria|taller de engranajes)\b|^fabrica$/,
  chest: /\b(cofre|baul|chest|trunk)\b/,
  walker: /\b(andador|caminante|walker|walking robot|robot que camina|bipedo)\b/,
};
const sideNames = {
  front: 'delante|frontal|frente|delanter[oa]|front',
  back: 'detras|traser[oa]|posterior|back|rear',
  left: 'izquierd[ao]|left',
  right: 'derech[ao]|right',
};
const side = (text) =>
  Object.entries(sideNames).find(([, re]) => new RegExp('\\b(' + re + ')\\b').test(text))?.[0];
function location(text, noun) {
  const match = new RegExp('\\b(' + noun + ')\\b').exec(text);
  if (!match) return;
  const after = text
    .slice(match.index + match[0].length)
    .split(/[.;,]|\b(?:eje|ventana|shaft|axle|window|y una?|and a)\b/)[0];
  const before = text
    .slice(0, match.index)
    .split(/[.;,]|\b(?:y|and)\b/)
    .at(-1);
  return side(after.slice(0, 48)) || side(before.slice(-28));
}
function quantity(text, noun) {
  const numbers = {
    una: '1',
    one: '1',
    dos: '2',
    two: '2',
    tres: '3',
    three: '3',
    cuatro: '4',
    four: '4',
    cinco: '5',
    five: '5',
    seis: '6',
    six: '6',
    ocho: '8',
    eight: '8',
  };
  const word = new RegExp('\\b(\\d+|' + Object.keys(numbers).join('|') + ')\\s+(?:' + noun + ')\\b').exec(
    text,
  )?.[1];
  return numbers[word] || word;
}

// Only send undecided fields to the model. Keep the original request and
// the explicit constraints separate, then validate the complete assembly.
export function constrainMachine(brief) {
  const text = brief
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const base = Object.keys(cues).find(
    (id) => cues[id].test(text) || (id === 'factory' && /\bfábrica\b/i.test(brief)),
  );
  if (!base) return null;
  const { paint, trim } = constrainPlan(brief).fixed;
  const keywords = {
    paint,
    trim,
    shaft: location(text, 'eje|shaft|axle'),
    glazing: /\b(sin ventana|no window|without a window)\b/.test(text)
      ? 'none'
      : location(text, 'ventana|window'),
    blades: quantity(text, 'aspas|blades|sails'),
    wheels: quantity(text, 'ruedas|wheels'),
    stacks: quantity(text, 'chimeneas?|stacks?'),
    cap: /piramid|pyramid/.test(text) ? 'pyramid' : /conic|cone/.test(text) ? 'cone' : undefined,
    cargo: /mercancias|freight|carga/.test(text) ? 'freight' : /cabina|cab\b/.test(text) ? 'cab' : undefined,
    sign: /reloj|clock/.test(text) ? 'clock' : /manometro|gauge/.test(text) ? 'gauge' : undefined,
    lid: /abombad|arched|curv/.test(text) ? 'arched' : /plan[ao]|flat/.test(text) ? 'flat' : undefined,
    clasp: quantity(text, 'cierres?|clasps?') === '2' ? 'two' : undefined,
    visor: /pantalla|screen/.test(text) ? 'screen' : /ojos|eyes/.test(text) ? 'eyes' : undefined,
    tool: /pinza|claw/.test(text) ? 'claw' : /foco|lamp/.test(text) ? 'lamp' : undefined,
    ...(base === 'invention'
      ? {
          tip: /(helice|rotor|propeller).{0,22}(punta|cima|tip)/.test(text) ? 'rotor' : undefined,
          face: /indicador|manometro|gauge/.test(text) ? 'dialGauge' : undefined,
        }
      : {}),
  };
  const fixed = { base },
    properties = {};
  for (const [key, values] of Object.entries(machines[base])) {
    if (values.includes(keywords[key])) fixed[key] = keywords[key];
    else properties[key] = { type: 'string', enum: values };
  }
  const schema = {
    type: 'object',
    additionalProperties: false,
    properties,
    required: Object.keys(properties),
  };
  const instructions = [
    'Complete a low-poly ' + base + ' design. Return one JSON object. Choose only the missing fields below.',
    'paint is the main color, trim the contrasting detail. finish sets accent tones. shaft and glazing are the sides for the axle and window. Choose different sides if possible.',
    'For an invention choose a central form, support, face, sides, crown and a detail on the crown. Vary them to match the request.',
    'Already set ' + JSON.stringify(fixed),
    ...Object.entries(properties).map(([k, v]) => k + ' = ' + v.enum.join('|')),
  ].join('\n');
  return { schema, fixed, instructions };
}

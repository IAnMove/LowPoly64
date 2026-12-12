// A small language for models which cannot reliably produce coordinates or
// call tools. Keep this file free of renderer dependencies for the companion.
export const planChoices = {
  base: ['robot', 'rover', 'kiosk', 'tower', 'game', 'camera', 'camper', 'radio', 'fan', 'lantern',
    'seaplane', 'guitar', 'bonsai', 'toucan', 'stool', 'arcade'],
  paint: ['teal', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'white', 'black', 'wood'],
  trim: ['cream', 'white', 'yellow', 'orange', 'red', 'blue', 'teal', 'black', 'silver', 'gold'],
  front: ['auto', 'eyes', 'screen', 'grille', 'window', 'gauge', 'lights'],
  top: ['auto', 'aerial', 'rotor', 'beacon', 'roof', 'handle', 'plant', 'none'],
  sides: ['auto', 'arms', 'fins', 'vents', 'lamps', 'none'],
  stand: ['auto', 'wheels', 'feet', 'plinth', 'none'],
};

const paintColors = {
  teal: '#168e90', red: '#cb3f45', orange: '#ec722d', yellow: '#f3be33', green: '#298661',
  blue: '#2862a6', purple: '#7946ac', pink: '#e57495', white: '#f7f5e8', black: '#293345',
  wood: '#a46340', silver: '#a8bdd2', gold: '#edb151', cream: '#ffe6b3',
};

export function planPalette({paint,trim}) {
  return {
    body:paintColors[paint], trim:paint===trim ? paintColors.cream : paintColors[trim],
    shadow:'#17263a',light:'#fff9d9',
    accent:['orange','red','yellow','wood'].includes(paint) ? '#26c5cc' : '#ff7540',
  };
}

export const planSchema = {
  type: 'object', additionalProperties: false,
  properties: Object.fromEntries(Object.entries(planChoices).map(([key, values]) => [
    key, { type: 'string', enum: values },
  ])),
  required: Object.keys(planChoices),
};

export function validatePlan(plan) {
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)
    || Object.keys(plan).length !== planSchema.required.length
    || !planSchema.required.every(key => planChoices[key].includes(plan[key]))) {
    throw new Error('El modelo devolvió un diseño incompleto. Prueba con otra descripción.');
  }
  return plan;
}

export const planInstructions = [
  'Convert the user description into ONE 3D design. Return only the JSON object. Translate Spanish colors to English. paint is the main color, trim is the second color.',
  'Modular bases: robot, rover (vehicle), kiosk (shop), tower (building or lighthouse), game (máquina recreativa). Choose front, top, sides and stand for these; auto keeps sensible defaults.',
  'Fixed shapes: camera, camper (van), radio, fan, lantern, seaplane, guitar, bonsai, toucan, stool, arcade (market arches). For these only choose colors and set the other fields to auto.',
  'top: aerial means antenna, rotor means propeller, beacon means signal light. stand: plinth means pedestal.',
  ...Object.entries(planChoices).map(([key,values]) => key + ' = ' + values.join('|')),
].join('\n');

// Explicit choices in the brief are constraints, not suggestions. Match
// complete words so e.g. "faros" on a rover does not force a lighthouse.
const cues = {
  base: {
    robot: 'robot|droide|automata|droid', rover: 'rover|vehiculo|coche|buggy|explorador lunar|car',
    kiosk: 'quiosco|kiosco|puesto|kiosk|tienda', tower: 'faro|torre|tower|lighthouse',
    game: 'recreativa|arcade machine|arcade cabinet|maquina arcade|videojuegos',
    camera: 'camara|camera', camper: 'camper|furgoneta|van|caravana', radio: 'radio',
    fan: 'ventilador|fan', lantern: 'farol|linterna|lantern', seaplane: 'hidroavion|seaplane',
    guitar: 'guitarra|guitar', bonsai: 'bonsai', toucan: 'tucan|toucan', stool: 'taburete|stool',
    arcade: 'mercado|market',
  },
  front: { eyes: 'ojos|eyes', screen: 'pantalla|screen', grille: 'rejilla|grille', window: 'ventana|window',
    gauge: 'manometro|indicador|gauge', lights: 'faros|headlights' },
  top: { aerial: 'antena|antenna|aerial', rotor: 'helice|rotor|propeller', beacon: 'baliza|beacon',
    roof: 'tejado|techo|roof', handle: 'asa|handle', plant: 'planta|plant' },
  sides: { arms: 'brazos|arms', fins: 'aletas|alas|fins', vents: 'rejillas|vents', lamps: 'lamparas|lamps' },
  stand: { wheels: 'ruedas|wheels', feet: 'pies|patas|feet', plinth: 'peana|pedestal|plinth|base de piedra' },
};
const colors = {
  teal: 'turquesa|teal|turquoise', red: 'roj[oa]s?|red', orange: 'naranjas?|orange',
  yellow: 'amarill[oa]s?|yellow', green: 'verdes?|green', blue: 'azul(?:es)?|blue',
  purple: 'morad[oa]s?|violeta|purple', pink: 'rosas?|pink', white: 'blanc[oa]s?|white',
  black: 'negr[oa]s?|black', wood: 'madera|wood', cream: 'crema|cream',
  gold: 'dorad[oa]s?|gold', silver: 'platead[oa]s?|silver',
};
const matches = (text, dictionary) => Object.entries(dictionary)
  .map(([key, pattern]) => ({ key, match: new RegExp('\\b(?:' + pattern + ')\\b').exec(text) }))
  .filter(entry => entry.match).sort((a,b) => a.match.index - b.match.index);

export function constrainPlan(brief) {
  const text = brief.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const fixed = {};
  for (const [slot, dictionary] of Object.entries(cues)) {
    const first = matches(text, dictionary)[0];
    if (!first) continue;
    const negated = /\b(sin|without|no)\s+$/.test(text.slice(0, first.match.index));
    if (!negated) fixed[slot] = first.key;
    else if (planChoices[slot].includes('none')) fixed[slot] = 'none';
  }
  const paints = matches(text, colors).map(entry => entry.key);
  if (planChoices.paint.includes(paints[0])) fixed.paint = paints.shift();
  const trim = paints.find(color => planChoices.trim.includes(color));
  if (trim) fixed.trim = trim;
  if (fixed.base && !['robot', 'rover', 'kiosk', 'tower', 'game'].includes(fixed.base)) {
    for (const key of ['front', 'top', 'sides', 'stand']) fixed[key] = 'auto';
  }
  const schema = structuredClone(planSchema);
  for (const [key, value] of Object.entries(fixed)) schema.properties[key].enum = [value];
  return { schema, fixed };
}

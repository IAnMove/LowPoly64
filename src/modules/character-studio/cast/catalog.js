// Shared by the editor, MCP and the local Ollama planner. Keys are stable recipe values.
export const palette = {
  red: '#c64137',
  orange: '#ef762f',
  brown: '#673927',
  yellow: '#f5c53a',
  green: '#429963',
  teal: '#18aaa7',
  navy: '#24385a',
  blue: '#3671c7',
  purple: '#843fad',
  cream: '#ffedbc',
  white: '#f4f4e8',
  black: '#19192a',
  grey: '#939aac',
  pink: '#ed76a3',
  mint: '#67dfaa',
};
export const complexions = {
  honey: '#da9661',
  copper: '#b87550',
  umber: '#794939',
  peach: '#ffd2a7',
  olive: '#d8a77a',
  deep: '#563535',
};
const colors = Object.keys(palette);
export const fields = {
  body: ['n64_classic', 'n64_round', 'psx_chibi', 'psx_slim', 'psx_heavy', 'psx_heroic'],
  head: ['round', 'square', 'long', 'broad'],
  ears: ['round', 'point'],
  eyes: ['wide', 'bright', 'narrow', 'sleepy'],
  mouth: ['smile', 'grin', 'neutral', 'frown', 'pout'],
  skin: Object.keys(complexions),
  hair: ['short', 'spikes', 'ponytail', 'low_pony', 'braids', 'slick', 'bob', 'buzz', 'bald'],
  hairColor: colors,
  hat: ['none', 'leaf', 'goggles', 'band', 'cap', 'witch', 'sailor', 'beanie', 'acorn', 'headset'],
  glasses: ['none', 'square', 'patch', 'round'],
  outfit: ['jacket', 'poncho', 'overalls', 'coat', 'apron', 'tunic', 'petals', 'flight'],
  jacket: colors,
  pants: colors,
  boots: colors,
  scarf: ['red', 'teal', 'cream', 'collar', 'yellow', 'none'],
  pack: ['none', 'wicker', 'flowers', 'mail', 'tank', 'roll', 'radio', 'pod'],
  belt: ['pouch', 'lantern', 'seeds', 'tools', 'buckle'],
  badge: ['leaf', 'wings', 'wheel', 'anchor', 'sun', 'star'],
  detail: ['full', 'lite'],
};
const defaults = {
  body: 'n64_classic',
  head: 'round',
  ears: 'round',
  eyes: 'bright',
  mouth: 'smile',
  skin: 'olive',
  hair: 'short',
  hairColor: 'brown',
  hat: 'none',
  glasses: 'none',
  outfit: 'jacket',
  jacket: 'blue',
  pants: 'navy',
  boots: 'brown',
  scarf: 'cream',
  pack: 'none',
  belt: 'pouch',
  badge: 'star',
  detail: 'full',
};
// Each base is a small patch. A compact plan can inherit a whole look in one word.
export const cast = {
  nima: {
    name: 'Nima',
    ears: 'point',
    hair: 'braids',
    hairColor: 'teal',
    outfit: 'poncho',
    jacket: 'red',
    scarf: 'red',
    pack: 'wicker',
    belt: 'lantern',
    badge: 'sun',
  },
  mora: {
    name: 'Mora',
    body: 'n64_round',
    eyes: 'wide',
    hair: 'ponytail',
    hairColor: 'orange',
    hat: 'leaf',
    outfit: 'apron',
    jacket: 'green',
    pack: 'flowers',
    belt: 'seeds',
    badge: 'leaf',
  },
  tilo: {
    name: 'Tilo',
    head: 'square',
    mouth: 'grin',
    hair: 'spikes',
    hat: 'goggles',
    jacket: 'yellow',
    scarf: 'red',
    pack: 'mail',
    badge: 'wings',
  },
  vera: {
    name: 'Vera',
    body: 'psx_slim',
    head: 'long',
    eyes: 'narrow',
    mouth: 'neutral',
    hair: 'low_pony',
    hairColor: 'black',
    glasses: 'square',
    outfit: 'overalls',
    jacket: 'purple',
    scarf: 'red',
    belt: 'tools',
    badge: 'wheel',
  },
  basalto: {
    name: 'Basalto',
    body: 'psx_heavy',
    head: 'broad',
    eyes: 'narrow',
    mouth: 'frown',
    skin: 'umber',
    hair: 'slick',
    hairColor: 'grey',
    glasses: 'patch',
    outfit: 'coat',
    jacket: 'navy',
    pants: 'black',
    scarf: 'collar',
    badge: 'anchor',
  },
  luma: {
    name: 'Luma',
    body: 'psx_chibi',
    hair: 'bob',
    hairColor: 'pink',
    eyes: 'wide',
    ears: 'point',
    skin: 'copper',
    hat: 'witch',
    outfit: 'tunic',
    jacket: 'purple',
    scarf: 'yellow',
    belt: 'lantern',
  },
  bruno: {
    name: 'Bruno',
    body: 'psx_heroic',
    head: 'square',
    skin: 'deep',
    hair: 'buzz',
    hairColor: 'black',
    hat: 'sailor',
    outfit: 'coat',
    jacket: 'blue',
    pants: 'cream',
    boots: 'black',
    scarf: 'teal',
    badge: 'anchor',
  },
  rio: {
    name: 'Río',
    body: 'n64_round',
    hair: 'bob',
    hairColor: 'navy',
    hat: 'beanie',
    glasses: 'round',
    outfit: 'poncho',
    jacket: 'orange',
    scarf: 'teal',
    pack: 'roll',
    skin: 'peach',
    badge: 'sun',
  },
  ciro: {
    name: 'Ciro',
    body: 'psx_slim',
    skin: 'honey',
    hair: 'spikes',
    hairColor: 'cream',
    hat: 'cap',
    mouth: 'grin',
    outfit: 'overalls',
    jacket: 'teal',
    pack: 'tank',
    scarf: 'collar',
    badge: 'wheel',
    boots: 'black',
  },
  nova: {
    name: 'Nova',
    body: 'psx_heroic',
    head: 'long',
    skin: 'copper',
    hair: 'ponytail',
    hairColor: 'white',
    hat: 'band',
    ears: 'point',
    outfit: 'tunic',
    jacket: 'green',
    pants: 'brown',
    scarf: 'cream',
    badge: 'leaf',
  },
  pipa: {
    name: 'Pipa',
    body: 'n64_round',
    eyes: 'wide',
    mouth: 'grin',
    hair: 'bob',
    hairColor: 'brown',
    hat: 'acorn',
    outfit: 'petals',
    jacket: 'green',
    scarf: 'red',
    pants: 'teal',
    pack: 'pod',
    belt: 'seeds',
    badge: 'leaf',
    skin: 'peach',
  },
  vega: {
    name: 'Vega',
    body: 'psx_slim',
    head: 'long',
    eyes: 'narrow',
    mouth: 'neutral',
    hair: 'ponytail',
    hairColor: 'navy',
    hat: 'headset',
    outfit: 'flight',
    jacket: 'orange',
    scarf: 'collar',
    pants: 'navy',
    boots: 'black',
    pack: 'radio',
    belt: 'buckle',
    badge: 'wings',
    skin: 'honey',
  },
};
export const roles = {
  nima: ['Viajera', 'Traveller'],
  mora: ['Botánica', 'Botanist'],
  tilo: ['Piloto postal', 'Mail pilot'],
  vera: ['Mecánica', 'Mechanic'],
  basalto: ['Capataz', 'Foreman'],
  luma: ['Maga', 'Mage'],
  bruno: ['Marinero', 'Sailor'],
  rio: ['Montañista', 'Hiker'],
  ciro: ['Buzo', 'Diver'],
  nova: ['Guardabosques', 'Ranger'],
  pipa: ['Guardiana del molino', 'Mill keeper'],
  vega: ['Técnica de señales', 'Signal technician'],
};
export const bases = Object.keys(cast);
export const castFields = { base: bases, ...fields };
export const castSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 60 },
    ...Object.fromEntries(
      Object.entries(castFields).map(([key, values]) => [key, { type: 'string', enum: values }]),
    ),
  },
};
export function validateCast(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length === 0)
    return { ok: false, errors: [{ path: 'recipe', message: 'Expected a non-empty cast recipe.' }] };
  for (const [key, value] of Object.entries(input)) {
    if (key === 'name') {
      if (typeof value !== 'string' || !value.trim() || value.length > 60 || /[\u0000-\u001f]/.test(value))
        errors.push({ path: key, message: 'Use 1–60 printable characters.' });
    } else if (!Object.hasOwn(castFields, key))
      errors.push({ path: key, message: 'Unknown field', allowed: Object.keys(castSchema.properties) });
    else if (!castFields[key].includes(value))
      errors.push({ path: key, message: 'Unknown value', allowed: castFields[key] });
  }
  if (errors.length) return { ok: false, errors };
  const base = input.base ?? 'nima';
  const recipe = { base, ...defaults, ...cast[base], ...input };
  recipe.name = recipe.name.trim();
  return { ok: true, recipe, errors };
}
export function resolveCast(input) {
  const result = validateCast(input);
  if (!result.ok) {
    const error = new Error(
      result.errors.map((e) => e.path + ' · ' + (e.allowed?.join(' / ') || e.message)).join('\n'),
    );
    error.code = 'INVALID_CAST';
    error.details = result.errors;
    throw error;
  }
  return result.recipe;
}
export function compactCast(input) {
  const recipe = resolveCast(input),
    initial = resolveCast({ base: recipe.base });
  return Object.fromEntries(Object.entries(recipe).filter(([k, v]) => k === 'base' || initial[k] !== v));
}
export const castExamples = [
  {
    brief: 'Pipa, guardiana del molino de N64 con gorro de bellota y mochila de semillas.',
    plan: { base: 'pipa' },
  },
  {
    brief: 'Vega, técnica de señales PS1 con auriculares y radio. Chaqueta azul.',
    plan: { base: 'vega', jacket: 'blue' },
  },
  {
    brief: 'Viajera del desierto con poncho rojo, dos trenzas turquesa, mochila de mimbre y farol.',
    plan: { base: 'nima' },
  },
  {
    brief: 'Botánica redonda de N64, con coleta naranja y una hoja en el pelo. Sin mochila.',
    plan: { base: 'mora', pack: 'none' },
  },
  {
    brief: 'Mecánica PS1, uniforme violeta, pelo negro y gafas cuadradas. Se llama Iris.',
    plan: { base: 'vera', name: 'Iris' },
  },
  {
    brief: 'Piloto de correo de las islas. Cazadora verde, gorra, sonrisa y bolsa de cartas.',
    plan: { base: 'tilo', jacket: 'green', hat: 'cap' },
  },
  {
    brief: 'Maga con un gran sombrero azul, ojos adormilados y bufanda amarilla.',
    plan: { base: 'luma', jacket: 'blue', eyes: 'sleepy' },
  },
  {
    brief: 'Capataz del puerto, robusto, pelo gris y parche. Versión ligera.',
    plan: { base: 'basalto', detail: 'lite' },
  },
];
export function castGuide() {
  return [
    'RETROVISOR • REPARTO / RETRO CAST',
    'Return just one flat JSON object. Start from a base and override only requested differences. Do not invent geometry or coordinates. No Markdown. Use name for a new name. If unspecified, keep the base defaults. Use "none" to remove an accessory.',
    'Devuelve un objeto JSON plano. Elige la base más parecida y añade solo los cambios necesarios. Copia los valores exactos. Puedes combinar cualquier base, cuerpo, prenda y accesorio.',
    ...bases.map((id) => id + ' · ' + roles[id].join(' / ') + ' ' + JSON.stringify(cast[id])),
    ...Object.entries(fields).map(([k, v]) => k + ' = ' + v.join(' | ')),
    ...castExamples.map((e) => e.brief + '\n' + JSON.stringify(e.plan)),
    'Encargo / Request:',
  ].join('\n');
}

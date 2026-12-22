import { bases, compactCast, fields } from '../character-studio/cast/catalog.js';

export const consoleTemplates = {
  n64: {
    id: 'n64',
    label: 'Nintendo 64',
    hero: 'pipa',
    title: ['Isla Bellota', 'Acorn Island'],
    item: ['bellotas', 'acorns'],
    goal: ['Recoge las cinco bellotas', 'Gather the five acorns'],
    colors: ['#ffe05a', '#28774f'],
    height: 2.06,
    variants: { spring: ['Primavera', 'Spring'], autumn: ['Otoño', 'Autumn'] },
    limits: [-5.12, 5.12, -1.83, 2.57],
    spots: [
      [-4.66, 1.58],
      [-2.89, -1.37],
      [1.16, -1.42],
      [2.97, 1.84],
      [4.72, -0.61],
    ],
    // Company in the preview: who waits there, where, and what they say before
    // and after the five pickups.
    friend: {
      cast: { base: 'mora' },
      height: 2.24,
      at: [-1.2, 0.03, -2.6],
      turn: 0.25,
      lines: [
        ['El viento ha tirado cinco bellotas. ¿Me ayudas?', 'The wind blew down five acorns. Will you help?'],
        ['¡Las cinco! Hoy hay tarta.', 'All five! There is cake today.'],
      ],
    },
    birds: {
      colors: ['#5aa9e6', '#fff3d2', '#f2a33a'],
      spots: [
        [0.95, 2.1],
        [1.45, 2.35],
        [-3.5, 0.35],
        [3.75, 0.3],
      ],
    },
    examples: [
      { base: 'pipa' },
      { base: 'pipa', name: 'Pepita', jacket: 'pink', pack: 'flowers', hair: 'braids' },
      { base: 'tilo', hat: 'acorn', scarf: 'teal' },
    ],
  },
  ps1: {
    id: 'ps1',
    label: 'PlayStation',
    hero: 'vega',
    title: ['Andén 07', 'Platform 07'],
    item: ['cintas', 'tapes'],
    goal: ['Recupera las cinco cintas', 'Recover the five tapes'],
    colors: ['#79fff2', '#363369'],
    height: 2.21,
    variants: { rain: ['Lluvia', 'Rain'], snow: ['Nieve', 'Snow'] },
    limits: [-5.26, 5.26, -1.54, 2.6],
    spots: [
      [-4.92, -0.77],
      [-2.56, 1.83],
      [-1.13, -1.24],
      [2.81, -0.75],
      [4.82, 1.49],
    ],
    friend: {
      cast: { base: 'luma' },
      height: 1.72,
      at: [3.36, 0.3, -2.78],
      turn: 0,
      seated: true,
      lines: [
        ['Se me cayeron cinco cintas. ¿Las ves?', 'I dropped five tapes. Can you see them?'],
        ['¡Están todas! Te debo una.', 'Every one of them! I owe you.'],
      ],
    },
    birds: {
      colors: ['#8b93ad', '#c5c9dc', '#e58a5c'],
      spots: [
        [1.6, 2.1],
        [1.95, 1.75],
        [-3.9, 0.5],
        [3.6, 0.55],
      ],
    },
    examples: [
      { base: 'vega' },
      { base: 'vega', name: 'Delta', jacket: 'teal', hair: 'spikes', skin: 'copper' },
      { base: 'vera', outfit: 'flight', pack: 'radio', hat: 'headset' },
    ],
  },
};

export function consoleRecipe(id, actor, variant) {
  if (typeof id !== 'string' || !Object.hasOwn(consoleTemplates, id)) throw new Error('Use n64 or ps1.');
  const { hero, variants } = consoleTemplates[id];
  if (variant !== undefined && (typeof variant !== 'string' || !Object.hasOwn(variants, variant)))
    throw new Error('variant · ' + Object.keys(variants).join(' / '));
  const cast = { base: hero, ...actor };
  return { format: 'retrovisor-console', console: id, ...(variant ? { variant } : {}), cast: compactCast(cast) };
}
export function parseConsoleRecipe(data) {
  if (data?.format !== 'retrovisor-console') throw new Error('format · retrovisor-console');
  for (const key of Object.keys(data))
    if (!['format', 'console', 'cast', 'variant'].includes(key))
      throw new Error(key + ' · format / console / cast / variant');
  if (data.cast !== undefined && (!data.cast || Array.isArray(data.cast) || typeof data.cast !== 'object'))
    throw new Error('cast · { "base": "pipa" }');
  return consoleRecipe(data.console, data.cast, data.variant);
}

export function consoleGuide(id, actor, variant) {
  const info = consoleTemplates[id];
  return [
    'Retrovisor · ' + info.label + ' / ' + info.title[0],
    'Devuelve solo JSON. Mantén format y console. En cast elige una base y cambia solo los rasgos pedidos.',
    'Return one JSON object. Keep format and console. In cast set only the base and requested variations.',
    'variant = ' + Object.keys(info.variants).join(' | '),
    'base = ' + bases.join(' | '),
    ...Object.entries(fields)
      .filter(([key]) => !['boots', 'pants', 'hairColor'].includes(key))
      .map(
        ([key, list]) =>
          (key === 'jacket' ? 'jacket / pants / boots / hairColor' : key) + ' = ' + list.join(' | '),
      ),
    'name = 1–60 characters',
    ...info.examples.map((plan, i) => JSON.stringify(consoleRecipe(id, plan, Object.keys(info.variants)[i % 2]))),
    'Actual / Current',
    JSON.stringify(consoleRecipe(id, actor, variant)),
    'Encargo / Request',
  ].join('\n');
}

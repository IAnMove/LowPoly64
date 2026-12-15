import fs from 'node:fs/promises';
import { requestObjectPlan } from '../server/agent/provider-client.js';
import { resolveCast } from '../src/modules/character-studio/cast/catalog.js';
import { createCastDefinition } from '../src/modules/character-studio/cast/geometry.js';

const trials = [
  [
    'Mora, botánica de un pueblo flotante. Estilo Nintendo 64, cuerpo redondito, cara redonda, pelo naranja en coleta, ropa verde, una hoja en el pelo, ojos grandes y sonrisa.',
    { body: 'n64_round', hat: 'leaf', hair: 'ponytail', hairColor: 'orange', jacket: 'green' },
  ],
  [
    'Tilo, piloto de correo de las islas. Estilo Nintendo 64 clásico, cara cuadrada, pelo castaño de puntas cortas, cazadora amarilla, gafas de aviador sobre la frente y una sonrisa de oreja a oreja.',
    { body: 'n64_classic', hat: 'goggles', mouth: 'grin', hair: 'spikes', jacket: 'yellow' },
  ],
  [
    'Vera, mecánica de un tren nocturno. Estilo de la primera PlayStation, figura delgada, cara alargada, pelo negro recogido en coleta baja, ropa violeta y gafas cuadradas. Mirada seria.',
    { body: 'psx_slim', hair: 'low_pony', glasses: 'square', hairColor: 'black', jacket: 'purple' },
  ],
  [
    'Basalto, capataz de los muelles. Estilo PSX de 1998, cuerpo pesado y robusto, mandíbula ancha, pelo gris peinado hacia atrás, ropa azul marino y parche en un ojo. Expresión de enfado.',
    { body: 'psx_heavy', glasses: 'patch', hair: 'slick', hairColor: 'grey', jacket: 'navy' },
  ],
  [
    'Nima, viajera del desierto, estilo Nintendo 64, orejas puntiagudas, trenzas turquesa y poncho rojo de rayas. Lleva una gran mochila de mimbre y una linterna encendida colgada al cinturón.',
    {
      body: 'n64_classic',
      hair: 'braids',
      ears: 'point',
      pack: 'wicker',
      belt: 'lantern',
      outfit: 'poncho',
      jacket: 'red',
    },
  ],
  [
    'Iris, una cartógrafa de los cielos PS1. Usa una gorra, gafas redondas y chaqueta rosa. Sin mochila.',
    { hat: 'cap', glasses: 'round', jacket: 'pink', pack: 'none' },
  ],
  [
    'A keeper of old railway engines, slim PS1 character with a green coat, black hair, eye patch and a lantern.',
    { body: 'psx_slim', jacket: 'green', hairColor: 'black', glasses: 'patch', belt: 'lantern' },
  ],
  ['Un cuidador de plantas que vive en un invernadero. Le encanta cultivar orquídeas.', { base: 'mora' }],
  [
    'Una mensajera de la nieve N64 con pelo azul, sin gafas y gorro. Botas rojas.',
    { hairColor: 'blue', hat: 'beanie', glasses: 'none', boots: 'red' },
  ],
  ['A little scholar of spells and enchantments with a huge pointed hat and magical powers.', { base: 'luma' }],
];
const supplied = process.argv.slice(2);
const models = supplied.length ? supplied : ['deepseek-r1:1.5b', 'qwen3:4b-instruct-2507-q4_K_M'];
const rows = [];
await fs.mkdir('artifacts/cast', { recursive: true });
for (const model of models) {
  for (const [brief, expected] of trials) {
    const row = { model, brief, expected };
    try {
      const result = await requestObjectPlan({ kind: 'cast', model, brief, baseUrl: process.env.OLLAMA_BASE_URL });
      const recipe = resolveCast(result.plan);
      const def = createCastDefinition(recipe);
      const mismatches = Object.keys(expected).filter((k) => recipe[k] !== expected[k]);
      Object.assign(row, result, {
        recipe,
        mismatches,
        triangles: def.pieces.reduce((sum, piece) => sum + (piece.geometry.faces?.length || 0), 0),
      });
      console.log(
        model,
        recipe.name,
        recipe.base,
        result.outputTokens,
        'tokens',
        mismatches.length ? mismatches.join(',') : 'OK',
      );
    } catch (error) {
      row.error = error.message;
      console.error(model, error.message);
    }
    rows.push(row);
    await fs.writeFile('artifacts/cast/ollama.json', JSON.stringify(rows, null, 2));
  }
}
if (rows.some((r) => r.error)) process.exitCode = 1;

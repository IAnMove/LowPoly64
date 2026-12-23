// Characters built from named parts. A plan says which parts and how big; the
// engine joins them, whatever their number, and gives a living creature.
import { armar } from './engine/armar.js';
import { ESTILOS } from './engine/estilos.js';
import { leer } from './engine/leer.js';
import { crear } from './engine/criatura.js';
export { characterPrompt } from './guide.js';

export const CHARACTER_STYLES = Object.entries(ESTILOS).map(([id, s]) => ({ id, name: s.nombre }));
export const styleOf = (style, plan) => ESTILOS[style] ? style : ESTILOS[plan?.estilo] ? plan.estilo : 'espuma';

/** The plan inside a model's answer. Text around it and unknown words are tolerated; the notices name what was ignored. */
export function readCharacter(text) {
  let plan = text;
  if (typeof text === 'string') {
    const from = text.indexOf('{'), to = text.lastIndexOf('}');
    if (from < 0 || to < from) throw new Error('La respuesta no trae ninguna ficha de personaje.');
    try { plan = JSON.parse(text.slice(from, to + 1).replace(/,\s*([}\]])/g, '$1')); }
    catch { throw new Error('La ficha del personaje está cortada o mal escrita.'); }
  }
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) throw new Error('La respuesta no trae ninguna ficha de personaje.');
  return { plan, notices: [...new Set(leer(plan).avisos)] };
}

/** A living creature: `raiz` goes in any three.js scene, `paso(dt, t)` moves it. */
export const createCharacter = (plan, style) => crear(armar(plan, styleOf(style, plan)));

/** The character as GLB bytes: one skeleton, baked textures and its clips. Needs a WebGL renderer. */
export async function bakeCharacter(plan, { style, renderer, quality = 'escena', onProgress } = {}) {
  const [{ exportar }, { silabas }] = await Promise.all([import('./bake/exporta.js'), import('./engine/voz.js')]);
  const creature = createCharacter(plan, style);
  // One unit is a metre. Without a height, the size that its proportions give beside a grown person.
  const { min, max } = creature.alcance.caja, wanted = Number(plan.altura), tall = wanted > 0 ? Math.max(0.2, Math.min(6, wanted)) : Math.max(0.4, Math.min(4.5, (max.y - min.y) * 0.58));
  const { bytes, datos } = await exportar(creature, { renderer, alto: tall, silabas, calidad: quality, aviso: onProgress });
  return { bytes, facts: datos };
}

/** Puts the character in the open scene as one more object. `replace` swaps an earlier version of it. */
export async function addCharacter(plan, options) { return (await import('./scene.js')).addCharacter(plan, options); }

// Characters of any style. In most of them a plan says which parts and how big,
// and the engine joins them, whatever their number. The puppets have a card and
// an engine of their own. All give a living creature.
import { WebGLRenderer } from 'three';
import { armar } from './engine/armar.js';
import { ESTILOS } from './engine/estilos.js';
import { leer } from './engine/leer.js';
import { crear } from './engine/criatura.js';
import { characterPrompt } from './guide.js';
import { isPuppet, openPuppets, PUPPET_STYLES } from './puppets.js';
export { characterPrompt };

const ENGLISH = { dibujo: 'Cartoon', espuma: 'Foam', cripta: 'Crypt', cute: 'Cute' };
export const CHARACTER_STYLES = Object.entries(ESTILOS).map(([id, s]) => ({ id, name: s.nombre, en: ENGLISH[id] })).concat(PUPPET_STYLES);
export const styleOf = (style, plan) => ESTILOS[style] || isPuppet(style) ? style : ESTILOS[plan?.estilo] ? plan.estilo : 'espuma';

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

const inUnits = (value, k) => typeof value === 'number' ? value * k : Array.isArray(value) ? value.map(v => inUnits(v, k)) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, v]) => [key, inUnits(v, k)])) : value;

/** A living creature made of parts: `raiz` goes in any three.js scene, `paso(dt, t)` moves it. */
export const createCharacter = (plan, style) => crear(armar(plan, styleOf(style, plan)));

/** What a style knows to do: `prompt(idea)`, `read(answer)` and `create(plan)`. Puppets add `examples`, `invent` and `cross`. */
export async function openStyle(style) {
  if (isPuppet(style)) return openPuppets(style);
  return { id: style, prompt: characterPrompt, read: readCharacter, create: plan => createCharacter(plan, style) };
}

/**
 * The character as GLB bytes: one skeleton, baked textures and its clips. Each voice,
 * `{ name, mouth }` with thirty values a second, becomes one more clip with that name.
 */
export async function bakeCharacter(plan, { style, renderer, quality = 'escena', height, voices = [], onProgress } = {}) {
  const [{ exportar }, { silabas }, look] = await Promise.all([import('./bake/exporta.js'), import('./engine/voz.js'), openStyle(styleOf(style, plan))]);
  // What it touches comes in metres; its body is measured first, standing.
  let creature, unit;
  if (plan.toca) {
    const alone = look.create({ ...plan, toca: undefined, monta: undefined, cuerpo: { ...plan.cuerpo, postura: /cuatro/.test(plan.cuerpo?.postura ?? '') ? plan.cuerpo.postura : 'de pie' } }), { min, max } = alone.alcance.caja;
    unit = Math.max(0.2, Math.min(6, Number(plan.altura) || 1.6)) / (alone.f?.talla ?? max.y - min.y);
    creature = look.create({ ...plan, toca: inUnits(plan.toca, 1 / unit) });
  } else creature = look.create(plan);
  const own = renderer ? null : new WebGLRenderer({ canvas: document.createElement('canvas'), antialias: false });
  // One unit is a metre. Without a height, a puppet has its own and the rest the size that their proportions give beside a grown person.
  const { min, max } = creature.alcance.caja, wanted = Number(plan.altura);
  // The height is the character's own when it stands: a seat, a broom or a raised sword do not make it smaller.
  const share = creature.f?.talla ? Math.max(1, Math.min(2.5, (max.y - min.y) / creature.f.talla)) : 1;
  const tall = unit ? (max.y - min.y) * unit : wanted > 0 ? Math.max(0.2, Math.min(6, wanted)) * share : height ?? look.height ?? Math.max(0.4, Math.min(4.5, (max.y - min.y) * 0.58));
  const sounds = voices.map(({ name, mouth }) => ({ nombre: name, boca: Float32Array.from(mouth) }));
  try {
    const { bytes, datos } = await exportar(creature, { renderer: renderer ?? own, alto: tall, silabas, calidad: quality, sonidos: sounds, aviso: onProgress });
    return { bytes, facts: datos };
  } finally {
    own?.dispose();
    own?.forceContextLoss();
  }
}

/** Puts the character in the open scene as one more object. `replace` swaps an earlier version of it. */
export async function addCharacter(plan, options) { return (await import('./scene.js')).addCharacter(plan, options); }

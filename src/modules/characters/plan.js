// Changes one thing of a plan and leaves the rest as the model wrote it.
import { CRANEOS, CUERPOS, HOCICOS, MANOS, NARICES, OREJAS, PIES, SOMBREROS } from './engine/catalogo.js';
import { SIN, busca, leer } from './engine/leer.js';

export const NONE = 'ninguno';
const LEGLESS = ['serpiente', 'pez', 'babosa', 'fantasma', 'faldon'];
const whole = v => v && typeof v === 'object' && !Array.isArray(v) ? v : typeof v === 'string' ? { tipo: v } : {};
const heads = p => {
  if (Array.isArray(p.cabezas) && p.cabezas.length) return p.cabezas;
  p.cabeza = whole(p.cabeza ?? p.cabezas);
  delete p.cabezas;
  return [p.cabeza];
};
const part = (o, key, change) => { o[key] = { ...whole(o[key]), ...change }; };
const eachHead = (p, key, change) => heads(p).forEach(h => part(h, key, change));
const firstArms = p => whole([].concat(p.brazos ?? {})[0]);

/** How many of each: name, limits, reader (on the plan as understood) and writer (on the plan as written). */
export const COUNTS = {
  heads: { label: ['Cabezas', 'Heads'], min: 1, max: 7, get: q => q.cabezas.length, set(p, n) {
    if (Array.isArray(p.cabezas) && p.cabezas.length > 1) {
      const list = p.cabezas;
      p.cabezas = Array.from({ length: n }, (_, i) => structuredClone(list[Math.min(i, list.length - 1)]));
    } else heads(p)[0].cuantas = n;
  } },
  eyes: { label: ['Ojos en cada cabeza', 'Eyes on each head'], min: 0, max: 12, get: q => q.cabezas[0].ojos.cuantos, set: (p, n) => heads(p).forEach(h => {
    h.ojos = { ...(typeof h.ojos === 'object' && h.ojos), cuantos: n };
  }) },
  arms: { label: ['Brazos', 'Arms'], min: 0, max: 8, get: q => q.brazos.reduce((n, b) => n + b.pares * 2 + (b.uno ? 1 : 0), 0), set(p, n) {
    const { pares, ...arms } = firstArms(p);
    p.brazos = { ...arms, cuantos: n };
  } },
  legs: { label: ['Piernas', 'Legs'], min: 0, max: 12, get: q => LEGLESS.includes(q.piernas.tipo) ? 0 : q.piernas.cuantas, set(p, n) {
    const legs = whole(p.piernas), kind = busca(legs.tipo ?? 'normal', Object.keys(SIN.pierna), SIN.pierna);
    delete legs.cuantos;
    p.piernas = { ...legs, cuantas: n, ...(n && LEGLESS.includes(kind) && { tipo: 'normal' }) };
  } },
};

const bodyPart = (label, words, of, get, set) => ({ label, words, of, get, set });
const onHeads = (label, key, words, of) => bodyPart(label, [NONE, ...words], of, p => heads(p)[0][key], (p, v) => heads(p).forEach(h => {
  if (v === NONE) delete h[key]; else part(h, key, { tipo: v });
}));
const top = (key, field) => [p => whole(p[key])[field], (p, v) => { part(p, key, { [field]: v }); if (field === 'forma') delete p[key].formas; }];

/** The parts that can be swapped by name. */
export const PARTS = [
  bodyPart(['Cuerpo', 'Body'], Object.keys(CUERPOS), 'cuerpo', ...top('cuerpo', 'forma')),
  bodyPart(['Postura', 'Stance'], Object.keys(SIN.postura), 'postura', ...top('cuerpo', 'postura')),
  bodyPart(['Piel', 'Skin'], Object.keys(SIN.piel), 'piel', ...top('piel', 'tipo')),
  bodyPart(['Cabeza', 'Head'], Object.keys(CRANEOS), 'craneo', p => heads(p)[0].forma, (p, v) => heads(p).forEach(h => { h.forma = v; delete h.formas; })),
  onHeads(['Hocico', 'Snout'], 'hocico', Object.keys(HOCICOS), 'hocico'),
  onHeads(['Nariz', 'Nose'], 'nariz', Object.keys(NARICES), 'nariz'),
  onHeads(['Orejas', 'Ears'], 'orejas', Object.keys(OREJAS), 'orejas'),
  onHeads(['Pelo', 'Hair'], 'pelo', Object.keys(SIN.pelo), 'pelo'),
  onHeads(['Cuernos', 'Horns'], 'cuernos', Object.keys(SIN.cuernos), 'cuernos'),
  onHeads(['Sombrero', 'Hat'], 'sombrero', Object.keys(SOMBREROS), 'sombrero'),
  bodyPart(['Mirada', 'Look'], Object.keys(SIN.mirada), 'mirada', p => whole(heads(p)[0].ojos).mirada, (p, v) => eachHead(p, 'ojos', { mirada: v })),
  bodyPart(['Boca', 'Mouth'], Object.keys(SIN.gesto), 'gesto', p => whole(heads(p)[0].boca).gesto, (p, v) => eachHead(p, 'boca', { gesto: v })),
  bodyPart(['Manos', 'Hands'], ['mano', 'garra', 'tentaculo', ...Object.keys(MANOS).filter(k => k !== 'puno')], 'mano', p => firstArms(p).mano, (p, v) => { p.brazos = [].concat(p.brazos ?? {}).map(b => ({ ...whole(b), mano: v })); }),
  bodyPart(['Piernas', 'Legs'], Object.keys(SIN.pierna), 'pierna', ...top('piernas', 'tipo')),
  bodyPart(['Pies', 'Feet'], Object.keys(PIES), 'pie', ...top('piernas', 'pie')),
  bodyPart(['Cola', 'Tail'], [NONE, ...Object.keys(SIN.cola)], 'cola', p => p.cola, (p, v) => { if (v === NONE) delete p.cola; else part(p, 'cola', { tipo: v }); }),
];
export const partWord = (plan, { words, of, get }) => busca(get(plan), words.filter(w => w !== NONE), SIN[of]) ?? (words[0] === NONE ? NONE : '');

const size = (label, min, max, get, set) => ({ label, min, max, get, set });
/** The sizes: 1 is normal. */
export const SIZES = [
  size(['Tamaño de la cabeza', 'Head size'], .4, 2.2, q => q.cabezas[0].tamano, (p, v) => heads(p).forEach(h => { h.tamano = v; })),
  size(['Largo del cuello', 'Neck length'], 0, 6, q => q.cabezas[0].cuello.largo, (p, v) => eachHead(p, 'cuello', { largo: v })),
  size(['Tamaño de los ojos', 'Eye size'], .3, 2.4, q => q.cabezas[0].ojos.tamano, (p, v) => heads(p).forEach(h => { h.ojos = { ...(Number.isFinite(h.ojos) ? { cuantos: h.ojos } : whole(h.ojos)), tamano: v }; })),
  size(['Alto del cuerpo', 'Body height'], .3, 2.5, q => q.cuerpo.alto, (p, v) => part(p, 'cuerpo', { alto: v })),
  size(['Ancho del cuerpo', 'Body width'], .4, 2.5, q => q.cuerpo.ancho, (p, v) => part(p, 'cuerpo', { ancho: v })),
  size(['Largo de los brazos', 'Arm length'], .3, 2.6, q => q.brazos[0]?.largo ?? 1, (p, v) => { p.brazos = [].concat(p.brazos ?? {}).map(b => ({ ...whole(b), largo: v })); }),
  size(['Largo de las piernas', 'Leg length'], .25, 3, q => q.piernas.largo, (p, v) => part(p, 'piernas', { largo: v })),
];

export const COLOURS = { piel: ['Piel', 'Skin'], dos: ['Segundo', 'Second'], ropa: ['Ropa', 'Clothes'], ropa2: ['Ropa 2', 'Clothes 2'], pelo: ['Pelo', 'Hair'], ojos: ['Ojos', 'Eyes'], acento: ['Acento', 'Accent'] };

/** A copy of the plan with that many heads, eyes, arms or legs. */
export function withCount(plan, what, n) {
  const next = structuredClone(plan), { min, max, set } = COUNTS[what];
  set(next, Math.max(min, Math.min(max, Math.round(n))));
  return next;
}
export const countOf = (plan, what) => COUNTS[what].get(leer(plan));

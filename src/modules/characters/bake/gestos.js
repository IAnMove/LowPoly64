// Los clips: cada uno mueve la marioneta de verdad (con sus muelles) y el exportador graba lo que pasa.
// pies: 'andar' o 'bailar', para personajes con piernas (m.accion); el que no las tiene no lleva Walk.
// gesto: el nombre que le da cada estilo si sabe hacerlo solo (m.hacer).
// c: cabeceo, giro, ladeo (radianes de más), der / izq (a dónde va la mano, relativo al hombro), boca 0..1 o null, ojos 0..1 (cerrados) o null, mira [x, y].
const s = Math.sin, rampa = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))), entre = (t, a, b, m = .25) => rampa(t, a, a + m) * (1 - rampa(t, b - m, b));
const CHARLA = 'Bueno, pues mira, te cuento una cosa. Resulta que ayer, sin querer, encontré la puerta. Y claro, la abrí, porque soy así.';
const EUFORIA = '¡Ya está, ya está! ¡Lo sabía, lo sabía! ¡Venga, todos conmigo, rápido, rápido, que empieza!';

export const CLIPS = [
  { nombre: 'Idle', dur: 8, bucle: true },
  { nombre: 'Talk', dur: 6, bucle: true, dice: CHARLA },
  { nombre: 'Talk Excited', dur: 4, bucle: true, dice: EUFORIA, ritmo: .8, mueve: (t, c) => { c.der = [.35, .25 + .2 * s(t * 7), .5]; c.izq = [.35, .25 + .2 * s(t * 7 + 1.6), .5]; } },
  { nombre: 'Say', dice: 'frase' },
  { nombre: 'Wave', suelta: true, gesto: 'saludar', dur: 3, mueve: (t, c) => { const k = entre(t, .1, 2.4); if (k > .02) c.der = [.5 + .2 * s(t * 12.5) * k, .62, .4]; c.ladeo = -.1 * k; c.boca = .35 * k; } },
  { nombre: 'Nod', gesto: 'asentir', dur: 2, mueve: (t, c) => { c.cabeceo = entre(t, .1, 1.8) * (.1 + .24 * s(t * 9.4 - 1)); } },
  { nombre: 'Shake Head', gesto: 'negar', dur: 2.2, mueve: (t, c) => { c.giro = entre(t, .1, 2) * .46 * s(t * 9.4); } },
  { nombre: 'Look Around', dur: 5, mueve: (t, c) => { const k = entre(t, .2, 4.7, .5); c.giro = k * .6 * s(t * 1.9); c.cabeceo = -.1 * k * s(t * 3.1); } },
  { nombre: 'Laugh', gesto: 'reir', dur: 3, mueve: (t, c) => { const k = entre(t, .1, 2.8); c.cabeceo = -.24 * k + .06 * k * s(t * 26); c.boca = k * (.6 + .35 * s(t * 26)); c.ojos = k > .5 ? .75 : null; c.der = [.25, -.45, .55]; } },
  { nombre: 'Surprised', dur: 2.4, mueve: (t, c) => { const k = rampa(t, .15, .25) * (1 - rampa(t, 1.9, 2.3)); c.cabeceo = -.24 * k; c.boca = k; c.ojos = 0; if (k > .1) { c.der = [.62, .12, .45]; c.izq = [.62, .12, .45]; } } },
  { nombre: 'Cheer', gesto: 'saltar', dur: 3, bucle: true, mueve: (t, c) => { c.boca = .75 + .2 * s(t * 8.4); c.der = [.5, .72 + .12 * s(t * 16.76), .25]; c.izq = [.5, .72 + .12 * s(t * 16.76 + 1), .25]; c.ladeo = .1 * s(t * 8.38); } },
  { nombre: 'Point', suelta: true, dur: 2.6, mueve: (t, c) => { const k = entre(t, .2, 2.3); if (k > .1) c.der = [.15, .12, 1.1]; c.cabeceo = .06 * k; } },
  { nombre: 'Bow', dur: 2.8, mueve: (t, c) => { const k = entre(t, .2, 2.5, .6); c.cabeceo = .5 * k; c.ojos = k > .6 ? .9 : null; if (k > .2) c.der = [-.25, -.35, .6]; } },
  { nombre: 'Dance Bounce', pies: 'bailar', gesto: 'bailar', dur: 4, bucle: true, mueve: (t, c) => { const b = t * Math.PI * 2; c.ladeo = .2 * s(b * .5); c.cabeceo = .1 * s(b); c.der = [.35, -.1 + .35 * s(b * .5), .5]; c.izq = [.35, -.1 - .35 * s(b * .5), .5]; } },
  { nombre: 'Sleep', gesto: 'dormir', dur: 6, bucle: true, mueve: (t, c) => { c.cabeceo = .42 + .05 * s(t * 2.094); c.ladeo = .12; c.ojos = 1; c.boca = .06 + .05 * s(t * 2.094); } },
  // Solo para quien lleva algo en las manos: lo usa.
  { nombre: 'Use', usa: true, dur: 4, bucle: true },
  { nombre: 'Walk', pies: 'andar', dur: 2, bucle: true },
];

// Agarrar, montar y usar: dónde va la mano para que coja la cosa por su sitio, dónde se sienta quien monta y qué hace con lo que lleva.
import { bultos, medir } from './formas.js';
import { MONTURAS } from './catalogo.js';
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), mas = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], menos = (a, b) => mas(a, b, -1), largo = a => Math.hypot(...a), uni = a => { const l = largo(a) || 1; return a.map(v => v / l); }, cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mez = (a, b, t) => a + (b - a) * t;
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], RECTO = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/* Ejes con "a" (0, 1 o 2) apuntando a "d" y otro eje lo más cerca posible de "z". */
const tumba = (a, d, z) => { d = uni(d); z = uni(menos(z, d.map(v => v * punto(z, d)))); return a === 1 ? [cruz(d, z), d, z] : a === 0 ? [d, cruz(z, d), z] : [cruz(z, d), z, d]; };
const gira = (R, p) => [0, 1, 2].map(i => R[0][i] * p[0] + R[1][i] * p[1] + R[2][i] * p[2]);
const HUECO = [-.17, .07];

/** Dónde queda el hueco del puño cuando la muñeca está en "re": la misma cuenta que hace la criatura al mover el brazo. */
export function puno(nace, re, codo, mano, cae = .1) {
  const c = mas(mas([0, 1, 2].map(i => mez(nace[i], re[i], .7)), codo, .75), [0, cae, -.04]), T = uni(menos(re, c)), X = uni(cruz([0, .02, 1], T)), Z = cruz(T, X);
  return mas(mas(re, T, -HUECO[0] * mano), Z, HUECO[1] * mano);
}
/** Lo contrario: dónde va la muñeca para que el puño cierre justo en "p". */
export function muneca(nace, p, codo, mano) {
  let re = p; for (let i = 0; i < 8; i++) re = mas(re, menos(p, puno(nace, re, codo, mano)), .9);
  return re;
}

const lados = f => { const B = medir(f); return { B, ext: B.map(b => b[1] - b[0]), medio: B.map(b => (b[0] + b[1]) / 2) }; };
/** Larga como un palo o ancha como una caja, y por qué eje. */
export function porte(formas) {
  const { B, ext, medio } = lados(formas), orden = [0, 1, 2].sort((a, b) => ext[b] - ext[a]);
  return { B, ext, medio, eje: orden[0], larga: ext[orden[0]] > ext[orden[1]] * 1.9 };
}
/** Un arco de disparar, que va en una sola mano y de canto. */
export const esArco = que => /^(arco|ballesta|bow|longbow|crossbow)\b(?!.*(viol|chelo|cello|iris))/.test(que || '');
/** Por dónde se coge una pieza libre con una mano: el sitio que diga la ficha, el palo, el asa de arriba o la base. */
export function asa(formas, dicha) {
  if (dicha) return dicha;
  const { B, ext, medio, larga } = porte(formas), sol = bultos(formas), dentro = p => sol(...p) < .02;
  const arriba = formas.filter(f => f.t === 'anillo' && !f.hueco && (f.eje || 'y') !== 'y' && f.p[1] + f.R > medio[1] + ext[1] * .2).sort((a, b) => b.p[1] + b.R - a.p[1] - a.R)[0];
  if (arriba) return mas(arriba.p, [0, arriba.R, 0]);
  if (larga) { if (dentro([0, 0, 0])) return [0, 0, 0]; if (dentro(medio)) return medio; }
  // Lo estrecho por abajo se coge por ahí (una copa, una flor, una lámpara); lo demás descansa en la mano.
  return [medio[0], B[1][0] + Math.min(.12, ext[1] * .12), medio[2]];
}

/* Las posturas de una mano con algo. "q" es la mano desde el hombro, en largos de brazo; "eje" es a dónde apunta la cosa. */
export const POSTURAS = {
  levanta: { q: [.34, .56, .34], c: [.24, -.1, 0] },
  apunta: { q: [.02, -.12, .86], c: [.12, -.14, -.06], eje: [0, .12, 1] },
  hombro: { q: [.16, -.3, .52], c: [.22, -.2, -.1], eje: [.12, .8, -.62] },
  // Un arco se empuña con el brazo tendido.
  arco: { q: [.1, -.04, .92], c: [.1, -.12, -.06] },
  muestra: { q: [.12, -.16, .8], c: [.16, -.18, -.06] },
};

/** Una cosa cogida con las dos manos: dónde está y dónde la toca cada una. */
export function dosManos({ formas, tamano, solido, pecho, hombro, brazo, mano, usa, talla = .8 }) {
  const w = formas ? porte(formas) : { ext: [1, .4, .4], medio: [0, 0, 0], eje: 0, larga: false }, abre = hombro[0] + brazo * .42, mayor = Math.max(.05, ...w.ext);
  if (w.larga) { // un palo, en diagonal por delante del cuerpo
    const s = 1.9 * tamano / mayor, barre = usa === 'barre', d = uni(barre ? [.3, .9, -.42] : [.62, .74, .12]), R = tumba(w.eje, d, [0, 0, 1]), sep = Math.min(brazo * .34, mayor * s * .2);
    let c = [0, mez(pecho[1], hombro[1], .1), 0]; c[2] = frente(solido, c) + .16 * mano + (barre ? .12 : .05);
    const o = menos(c, gira(R, w.medio).map(v => v * s * (barre ? -.2 : .6)));
    return { o, R, s, manos: { 1: mas(c, d, sep), [-1]: mas(c, d, -sep) } };
  }
  const s = formas ? Math.min(talla * tamano, abre * 1.9) / Math.max(w.ext[0], w.ext[1] * .8, w.ext[2] * .9) : 1, ancho = formas ? w.ext[0] * s / 2 : abre * .8, alto = w.ext[1] * s, fondo = w.ext[2] * s, y = hombro[1] - Math.max(brazo * .34, alto * .5), c = [0, y, 0];
  c[2] = Math.max(frente(solido, c), frente(solido, [0, y - alto * .4, 0]), frente(solido, [0, y + alto * .4, 0])) + fondo / 2 + .05;
  const agarra = [Math.max(ancho - .02, .1), -alto * .18, Math.min(0, brazo * .62 - fondo / 2)];
  return { o: menos(c, w.medio.map(v => v * s)), R: RECTO, s, manos: { 1: mas(c, agarra), [-1]: mas(c, [-agarra[0], agarra[1], agarra[2]]) } };
}
function frente(solido, [x, y]) { let z = 3; for (let i = 0; i < 90; i++) { const d = solido(x, y, z); if (d < .004) return z; z -= Math.min(.15, Math.max(.004, d * .8)); if (z < 0) break; } return .1; }

/** Lo que se usa puesto en el suelo, delante: su borde queda pegado al cuerpo y su alto, a mano. */
export function delante(G, { mide, tamano, solido, hombro, brazo, lejos, alto }) {
  const { B, ext, medio } = lados(G), mano = Math.max(.25, hombro[1] - brazo * .62), base = bultos(G), sube = (x, z) => { for (let y = B[1][1] + .1; y > B[1][0];) { const d = base(x, y, z); if (d < .004) return y - B[1][0]; y -= Math.max(.004, Math.min(.1, d * .8)); } return 0; };
  // Lo que cuenta es lo alto que está el lado que se usa: las teclas, y no la tapa del piano.
  const cerca = [-.3, 0, .3].flatMap(x => [.12, .28].map(z => sube(medio[0] + x * ext[0], B[2][0] + z * ext[2]))).filter(y => y > ext[1] * .45), usa = cerca.length ? Math.max(...cerca) : ext[1];
  // Whoever plays an upright piano is seen over it.
  const s = Math.min(hombro[1] * 1.02 / Math.max(.05, ext[1]), Math.min(mide && !cerca.length ? mide * alto / Math.max(...ext) : mano / Math.max(.05, usa), mano * 1.9 / Math.max(.05, ext[1]), alto * (mide ? Math.max(mide, .6) * 1.3 : 1.7) / Math.max(...ext)) * lim(tamano, .95, 1.4));
  const z = Math.max(lejos, ...[.15, .4, .65, .9].map(k => frente(solido, [0, Math.min(ext[1] * s, mano) * k, 0]))) + .05, o = [-medio[0] * s, -B[1][0] * s, z - B[2][0] * s], sol = bultos(G.map(f => ({ ...f, M: { o, R: RECTO, s } })));
  const cae = (x, z2) => { for (let y = ext[1] * s + .1; y > .05;) { const d = sol(x, y, z2); if (d < .004) return y; y -= Math.max(.004, Math.min(.1, d * .8)); } return null; };
  // La mano va al primer sitio firme que encuentra a su alcance, a la altura más cómoda.
  const toca = l => { let mejor = null; for (const x of [.55, .8, .35, 1.1, .15]) for (const dz of [.12, .22, .34, .46]) { const p = [l * hombro[0] * x, 0, z + dz]; p[1] = cae(p[0], p[2]); if (p[1] === null) continue; const v = Math.abs(p[1] - mano) + dz * .4 + Math.abs(x - .55) * .1; if (!mejor || v < mejor.v) mejor = { v, p }; } return mejor?.p ?? [l * hombro[0] * .7, mano, z]; };
  return { o, R: RECTO, s, z, toca };
}

/** Lo que monta, ya puesto en su sitio: el asiento cae sobre el eje del cuerpo. */
export function montar(q, { libres, papeles, tinta, pierna, pie, cadera }) {
  const libre = q.formas?.length, M = libre ? null : MONTURAS[q.tipo]; let G, asiento = q.asiento, manos = q.manillar, pies = q.estribo, s, gira90 = false;
  if (libre) {
    G = libres(q.formas); const { ext } = lados(G); gira90 = !asiento && !manos && ext[0] > ext[2] * 1.7; s = 2.1 * (q.mide ?? 1.2) * q.tamano / Math.max(.05, ...ext);
  } else { G = M.f(papeles(q.color ? tinta(q.color, M.tipo) : M.color ? tinta(M.color, M.tipo) : 'acento')); s = M.asiento[1] > .4 ? lim(Math.max((pierna + pie) * .95 / M.asiento[1], cadera / .42), .5, 1.8) * q.tamano : q.tamano; asiento ||= M.asiento; manos ||= M.manos; }
  const R = gira90 ? [[0, 0, 1], [0, 1, 0], [-1, 0, 0]] : RECTO, pon = p => gira(R, p).map(v => v * s), B0 = lados(G.map(f => ({ ...f, M: { o: [0, 0, 0], R, s } }))).B, sol0 = bultos(G.map(f => ({ ...f, M: { o: [0, 0, 0], R, s } })));
  const baja = (x, z) => { for (let y = B0[1][1] + .3; y > B0[1][0] - .1;) { const d = sol0(x, y, z); if (d < .004) return y; y -= Math.max(.004, Math.min(.1, d * .8)); } return null; };
  // Sin un sitio dicho, se sienta en lo más bajo de la parte de arriba, cerca del centro: ahí está el sillín, y no en el respaldo ni en el manillar.
  let p = asiento && pon(asiento); if (p) { const y = baja(p[0], p[2]); if (y !== null && Math.abs(y - p[1]) < .35) p[1] = y; }
  else { const zs = [0, -.1, .1, -.2, .2].map(k => k * (B0[2][1] - B0[2][0])).map(z => z + (B0[2][0] + B0[2][1]) / 2).map(z => [z, baja(0, z)]).filter(v => v[1] !== null), [z, y] = zs.sort((a, b) => a[1] - b[1])[0] || [0, B0[1][1]]; p = [0, y, z]; }
  // De pie, se acerca a lo que agarra.
  if (q['de pie'] && manos) { const z = Math.max(p[2], pon(manos)[2] - .55), y = baja(0, z); if (y !== null && Math.abs(y - p[1]) < .3) p = [p[0], y, z]; }
  const suelta = q.vuela ? pierna * .85 + pie + .3 : 0, sube = Math.max(-B0[1][0], q.vuela ? suelta - p[1] : -9), o = [-p[0], sube, -p[2]], formas = G.map(f => ({ ...f, M: { o, R, s } })), sol = bultos(formas), y = p[1] + sube, B = B0.map((b, i) => b.map(v => v + o[i]));
  const ancho = (() => { for (let x = 2.5; x > 0;) { const d = sol(x, y - .07, 0); if (d < .004) return x; x -= Math.max(.004, Math.min(.1, d * .8)); } return .03; })(), delante = B[2][1], caballo = !q['de pie'] && ancho < .42 && delante > ancho * 1.6;
  const borde = (() => { for (let z = delante + .2; z > 0;) { const d = sol(Math.min(.12, ancho * .5), y - .07, z); if (d < .004) return z; z -= Math.max(.004, Math.min(.1, d * .8)); } return .1; })();
  const suyo = v => v && mas(pon(v), o);
  return { formas, sol, y, ancho, borde, delante, B, modo: q['de pie'] ? 'de pie' : caballo ? 'horcajadas' : 'silla', manos: suyo(manos), pies: suyo(pies), palo: M?.palo, vuela: !!q.vuela, arriba: (x, z) => { const v = baja(x - o[0], z - o[2]); return v === null ? null : v + sube; } };
}

/**
 * Lo que toca y está hecho aparte: no se dibuja, solo se sabe dónde. `T` viene en unidades del personaje,
 * con el asiento (o los pies) sobre el eje y mirando a +z: `y` del asiento o del suelo, `sienta`, `ancho`, `borde`
 * y `delante` de lo que hay bajo él, y dónde va cada mano y cada pie, 1 la suya derecha en x positiva.
 */
export function tocar(T) {
  const m = T.manos ?? {}, p = T.pies ?? {}, pies = p[1] && p[-1] ? [(Math.abs(p[1][0]) + Math.abs(p[-1][0])) / 2, (p[1][1] + p[-1][1]) / 2, (p[1][2] + p[-1][2]) / 2] : p[1] ?? p[-1], ancho = T.ancho ?? .3, delante = T.delante ?? .3;
  return { formas: [], sol: () => 9, y: T.y, ancho, borde: T.borde ?? .3, delante, B: [[-ancho, ancho], [0, T.y], [-.3, delante]], modo: !T.sienta ? 'de pie' : T.abraza || ancho < .42 && delante > ancho * 1.6 ? 'horcajadas' : 'silla', manos: m[1] ?? m[-1], cada: m, pies: T.sienta ? pies : undefined, inclina: T.inclina ?? 0, vuela: false, arriba: () => null };
}

/** Las piernas de quien va sentado: rodilla y pie. */
export function sentada(x, y, z, { monta, pierna, pie, grueso, orden = 0 }) {
  if (!monta) { const fuera = x * 1.25 + .06, re = [fuera, pie + .02, z + pierna * .92]; return { re, codo: [.03, pierna * .1, 0], codo2: [.02, pierna * .06, 0], largo: pierna * 1.04 }; }
  if (monta.modo === 'horcajadas') {
    const fx = Math.max(monta.ancho + grueso * 1.15, x * 1.05) + orden * .12, re = monta.pies ? [Math.max(Math.abs(monta.pies[0]), fx * .8), monta.pies[1] + pie, monta.pies[2]] : [fx, Math.max(pie, y - pierna * .8), z + pierna * .2];
    const dobla = Math.max(0, pierna - largo(menos(re, [x, y, z]))); return { re, codo: [fx - x + .02, pierna * .16, pierna * .34 + dobla * .5], codo2: [(fx - x) * .4, pierna * .04, pierna * .2 + dobla * .5], largo: pierna * 1.12 };
  }
  // El borde queda lejos: las piernas descansan sobre lo mismo en que se sienta, con la rodilla un poco alta.
  if (monta.cada && !monta.pies && monta.borde > pierna * .85) return { re: [x * 1.25 + .04, y + pie * .9, z + pierna * .8], codo: [.03, pierna * .22, 0], codo2: [.02, pierna * .14, 0], largo: pierna * 1.04 };
  const zr = Math.max(monta.borde + grueso, z + pierna * .3) + .03, re = monta.pies ? [Math.max(x, Math.abs(monta.pies[0])), monta.pies[1] + pie, monta.pies[2]] : [x * 1.1, Math.max(pie, y - pierna * .62), zr + pierna * .06], rod = [x * 1.08, y + grueso * .7, zr];
  const en = (p, t) => [0, 1, 2].map(i => mez([x, y, z][i], p[i], t)); return { re, codo: menos(mas(en(rod, .82), [0, .03, 0]), en(re, .33)), codo2: menos(mas(rod, [0, .02, .04]), en(re, .7)), largo: largo(menos(rod, [x, y, z])) + largo(menos(re, rod)) };
}

/* Qué hace con ello. "t" en segundos; devuelve cuánto se mueve la mano (en largos de brazo) y cuánto gira la cosa. */
const s = Math.sin, pulso = (t, p, a = .5) => { const x = t % p / p; return x < a ? x / a : 1 - (x - a) / (1 - a); }, suave = x => x * x * (3 - 2 * x);
export const USOS = {
  golpea: t => { const x = t % 1.5 / 1.5, k = x < .45 ? suave(x / .45) : x < .6 ? 1 - suave((x - .45) / .15) * 1.35 : -.35 * (1 - suave((x - .6) / .4)); return { p: [.05 * k, .5 * k, .22 * -k + .1], g: [k > 0 ? -.55 * k : -1.3 * k * 1.6, 0] }; },
  toca: t => ({ p: [.02 * s(t * 12.57), .13 * s(t * 12.57), 0], g: [0, 0] }),
  bebe: t => { const k = suave(lim(1.6 - Math.abs(t % 4 - 2) * 1.2, 0, 1)); return { p: [-.36 * k, .74 * k, .02 * k], g: [-.5 * k, 0] }; },
  remueve: t => ({ p: [.13 * s(t * 6.283), -.05, .13 * s(t * 6.283 + 1.57)], g: [.15 * s(t * 6.283), .15 * s(t * 6.283 + 1.57)] }),
  barre: t => ({ p: [.2 * s(t * 4.19), .03 * s(t * 8.38), .05 * s(t * 4.19 + 1)], g: [0, .16 * s(t * 4.19)] }),
  agita: t => ({ p: [.16 * s(t * 6.283), .3 + .1 * s(t * 12.566), .1], g: [.18 * s(t * 12.566), -.3 * s(t * 6.283)] }),
  lee: t => ({ p: [0, .14 + .015 * s(t * 1.57), -.06], g: [-.42, .03 * s(t * 1.57)] }),
  ofrece: t => { const k = suave(pulso(t, 4)); return { p: [0, .1 * k, .16 * k], g: [0, 0] }; },
  levanta: t => { const k = suave(pulso(t, 2)); return { p: [0, .42 * k, .04 * k], g: [0, 0] }; },
};
const CICLO = { golpea: 1.5, toca: .5, bebe: 4, remueve: 1, barre: 1.5, agita: 1, lee: 4, ofrece: 4, levanta: 2 };
/** Cuánto dura una vuelta completa de lo que hacen las manos; 0 si no usan nada. */
export function ciclo(usos) { const L = [...new Set(usos.filter(Boolean).map(u => CICLO[u] * 2))]; if (!L.length) return 0; let d = 1; while (d < 24 && L.some(p => d % p)) d++; return d < 3 ? d * 2 : d / (d > 6 && L.every(p => d / 2 % (p / 2) === 0) ? 2 : 1); }
const DE = { espada: 'golpea', hacha: 'golpea', martillo: 'golpea', lanza: 'golpea', baston: 'agita', vara: 'agita', varita: 'agita', escudo: 'levanta', libro: 'lee', paraguas: 'levanta', flor: 'ofrece', maleta: 'levanta', taza: 'bebe', cuchara: 'remueve', guitarra: 'toca', escoba: 'barre', pala: 'golpea', caja: 'levanta' };
const DICE = [['golpea', /golpe|corta|pega|clava|cava|lucha|ataca|pica|hit|chop|dig/], ['toca', /toca|rasga|play|strum/], ['bebe', /beb|come|sopla|drink|eat/], ['remueve', /remuev|cocina|bate|pinta|escrib|stir|paint/], ['barre', /barre|frieg|rema|sweep|row/], ['agita', /agita|hechi|saluda|dirige|lanza|wave|cast/], ['lee', /lee|mira|read|look/], ['ofrece', /ofrec|ense|muestr|regal|offer|show/], ['levanta', /levant|alza|sub|lift|raise/]];
export const usoDe = (tipo, dicho) => DICE.find(q => q[1].test(dicho || ''))?.[0] || DE[tipo] || 'levanta';

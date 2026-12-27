// De datos a escultura: una lista de bultos y huecos se funde en una sola forma con sus materias.
import { esculpir, elipse, capsula, caja, anillo, dado } from './malla.js';
import { MATERIAS } from './piel.js';
const hip = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c), lim = (v, a, b) => Math.max(a, Math.min(b, v)), paso = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const numCol = c => typeof c === 'string' ? parseInt(c.replace('#', ''), 16) || 0 : c ?? 0x888888;
const lin = c => { c = numCol(c); return [c >> 16, c >> 8 & 255, c & 255].map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); };
const smin = (a, b, k) => { const q = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - q * q * k / 4; };
const picar = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
export const nubes = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = t => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k), m = (p, q, t) => p + (q - p) * t, g = (p, q, r) => picar(i + p, j + q, k + r);
  return m(m(m(g(0, 0, 0), g(1, 0, 0), a), m(g(0, 1, 0), g(1, 1, 0), a), b), m(m(g(0, 0, 1), g(1, 0, 1), a), m(g(0, 1, 1), g(1, 1, 1), a), b), c); };

// Materia completa a partir de { tipo, color, ... }.
export function materia(m) {
  const b = MATERIAS[m?.tipo] || MATERIAS.piel, q = { ...b, pelo: 0, ...m };
  const a = lin(q.color), d = lin(q.dos ?? q.color), n = q.n ?? 6;
  const mez = { rayas: (x, y, z) => paso(-.2, .2, Math.sin((q.tumbada ? z + y * .5 : y) * n * 3 + nubes(x * 3, y * 3, 1) * 2)), manchas: (x, y, z) => paso(.5, .62, nubes(x * n, y * n, z * n)), vientre: (x, y, z) => paso(.05, .4, z - Math.abs(x) * .5), bajada: (x, y) => paso(q.y0 ?? .9, q.y1 ?? .1, y), lunares: (x, y, z) => paso(.68, .74, nubes(x * n * 1.7, y * n * 1.7, z * n * 1.7)) }[q.patron];
  return { ...q, m1: [q.arr, q.por, q.gri, q.esc], m2: [q.tej, q.rug, q.met, q.san], col: mez && q.dos !== undefined ? (x, y, z) => { const t = mez(x, y, z); return [a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t, a[2] + (d[2] - a[2]) * t]; } : () => a };
}

const girar = (d, [cx, cy, cz], [rx, ry, rz]) => { const [a, b, c, e, f, g] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  return (x, y, z) => { x -= cx; y -= cy; z -= cz; let t = x * f + y * g; y = -x * g + y * f; x = t; t = x * c - z * e; z = x * e + z * c; x = t; t = y * a + z * b; z = -y * b + z * a; return d(x + cx, t + cy, z + cz); }; };
const tres = r => Array.isArray(r) ? r : [r, r, r];
const espejar = q => { const e = q.d; q.d = (x, y, z) => e(Math.abs(x), y, z); const M = Math.max(Math.abs(q.B[0][0]), Math.abs(q.B[0][1])); q.B[0] = [-M, M]; return q; };
/* El imán: "M" = { o, R, s } coloca una forma escrita en su propio sitio (base en el origen, +y hacia fuera) donde toque. R son los tres ejes. */
function imantado(f) {
  const { o = [0, 0, 0], R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], s = 1 } = f.M, b = bulto({ ...f, M: undefined, espejo: f.gemelo }), [X, Y, Z] = R, B = [[9, -9], [9, -9], [9, -9]];
  for (let i = 0; i < 8; i++) { const v = [0, 1, 2].map(a => b.B[a][i >> a & 1] * s); for (let a = 0; a < 3; a++) { const w = o[a] + X[a] * v[0] + Y[a] * v[1] + Z[a] * v[2]; B[a][0] = Math.min(B[a][0], w); B[a][1] = Math.max(B[a][1], w); } }
  const q = { d: (x, y, z) => { x = (x - o[0]) / s; y = (y - o[1]) / s; z = (z - o[2]) / s; return b.d(X[0] * x + X[1] * y + X[2] * z, Y[0] * x + Y[1] * y + Y[2] * z, Z[0] * x + Z[1] * y + Z[2] * z) * s; }, B, k: f.k ?? .12 * s, hueco: f.hueco }; return f.espejo ? espejar(q) : q;
}
// Tubo de grosor libre que sigue unos puntos; "e" lo aplasta por ejes. Troncos, hocicos, colas, orejas...
function lomo(f) {
  const e = f.e || [1, 1, 1], m = Math.min(...e), P = f.P.map(p => p.map((v, i) => v / e[i])), n = Math.max(2, (P.length - 1) * 4), at = (L, t) => { const i = Math.min(L.length - 2, t * (L.length - 1) | 0), u = t * (L.length - 1) - i, g = k => L[Math.max(0, Math.min(L.length - 1, k))], c = (a, b, c2, d) => .5 * (2 * b + (c2 - a) * u + (2 * a - 5 * b + 4 * c2 - d) * u * u + (3 * b - a - 3 * c2 + d) * u ** 3); return Array.isArray(L[0]) ? [0, 1, 2].map(k => c(g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k])) : Math.max(.004, c(g(i - 1), g(i), g(i + 1), g(i + 2))); };
  const R = [].concat(f.r), r = R.length > 1 ? R : [R[0], R[0]], S = []; for (let i = 0; i < n; i++) S.push(capsula(at(P, i / n), at(P, (i + 1) / n), at(r, i / n), at(r, (i + 1) / n)));
  const B = [[9, -9], [9, -9], [9, -9]]; for (let i = 0; i <= n; i++) { const p = at(P, i / n), g = at(r, i / n); for (let a = 0; a < 3; a++) { B[a][0] = Math.min(B[a][0], (p[a] - g) * e[a]); B[a][1] = Math.max(B[a][1], (p[a] + g) * e[a]); } }
  return { B, d: (x, y, z) => { x /= e[0]; y /= e[1]; z /= e[2]; let v = 9; for (const s of S) v = Math.min(v, s(x, y, z)); return v * m; } };
}
// Funda: la misma forma de debajo, un poco más gorda y recortada. Así la ropa sienta bien en cualquier cuerpo.
function funda(f) {
  const L = f.de.map(bulto), B = [0, 1, 2].map(a => [Math.min(...L.map(q => q.B[a][0])) - f.mas, Math.max(...L.map(q => q.B[a][1])) + f.mas]), C = f.corta || []; // corta: [eje, desde, hasta]
  for (const [a, x0, x1] of C) B[a] = [Math.max(B[a][0], x0), Math.min(B[a][1], x1)];
  return { B, d: (x, y, z) => { let v = 9; for (const p of L) { const e = p.d(x, y, z); v = v > 8 ? e : p.k > 0 ? smin(v, e, p.k) : Math.min(v, e); } v -= f.mas; const q = [x, y, z]; for (const [a, x0, x1] of C) v = Math.max(v, x0 - q[a], q[a] - x1); if (f.raja) v = Math.max(v, Math.min(z, f.raja - Math.abs(x))); return v; } };
}
function bulto(f) {
  if (f.M) return imantado(f);
  if (f.t === 'libre') return f; // la distancia y la caja ya vienen hechas
  const p = f.p || [0, 0, 0]; let d, B;
  if (f.t === 'lomo') ({ d, B } = lomo(f)); else if (f.t === 'funda') ({ d, B } = funda(f)); else
  if (f.t === 'hueso') { const [r1, r2 = r1] = [].concat(f.r); d = capsula(f.a, f.b, r1, r2); const R = Math.max(r1, r2); B = [0, 1, 2].map(i => [Math.min(f.a[i], f.b[i]) - R, Math.max(f.a[i], f.b[i]) + R]); }
  else if (f.t === 'anillo') { d = anillo(...p, f.R, f.r, f.eje || 'y', f.aplasta || 1); const R = f.R + f.r * (f.aplasta > 1 ? f.aplasta : 1), eje = f.gira || f.aplasta ? -1 : 'xyz'.indexOf(f.eje || 'y'); B = p.map((v, i) => i === eje ? [v - f.r * 1.2, v + f.r * 1.2] : [v - R, v + R]); } // flat along its axis
  else if (f.t === 'copa') { const [R1, R2] = f.r, H = f.alto / 2; // tronco de cono, de R1 abajo a R2 arriba
    d = (x, y, z) => { const t = lim((y - p[1] + H) / (2 * H), 0, 1); return Math.max(hip(x - p[0], (z - p[2]) / (f.aplasta || 1)) - (R1 + (R2 - R1) * t), Math.abs(y - p[1]) - H) * .85; }; const R = Math.max(R1, R2); B = [[p[0] - R, p[0] + R], [p[1] - H, p[1] + H], [p[2] - R, p[2] + R]]; }
  else { const r = tres(f.r); d = f.t === 'caja' ? caja(...p, ...r, f.redondo ?? Math.min(...r) * .4) : elipse(...p, ...r); const R = f.gira ? Array(3).fill(Math.max(...r)) : r; B = p.map((v, i) => [v - R[i], v + R[i]]); }
  if (f.gira) d = girar(d, f.t === 'hueso' ? f.a : p, f.gira);
  if (f.verrugas) { // bultos repartidos por la superficie
    const { n = 40, r = .05, alto = .03, semilla = 1 } = f.verrugas, az = dado(semilla), R = tres(f.r), P = []; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, h = Math.sqrt(1 - y * y), a = i * 2.4 + az() * .9, s = .5 + az(); P.push([p[0] + Math.cos(a) * h * R[0], p[1] + y * R[1], p[2] + Math.sin(a) * h * R[2], r * s, alto * s]); }
    const e = d; d = (x, y, z) => { const v = e(x, y, z); if (v > .12 || v < -.12) return v; let s = 0; for (const q of P) { const k = ((x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2) / (q[3] * q[3]); if (k < 1) s = Math.max(s, q[4] * (1 - k) ** 1.5); } return v - s; };
  }
  if (f.pliegues) { const { n = 14, alto = .04 } = f.pliegues, e = d; d = (x, y, z) => { const v = e(x, y, z); return v > .2 || v < -.25 ? v : v + alto * Math.min(1, hip(x - p[0], z - p[2]) * 3) * Math.cos(Math.atan2(x - p[0], z - p[2]) * n + 1.6 * nubes(x * 2, y * 1.5, z * 2)); }; }
  if (f.surcos) { const { n = 7, alto = .02 } = f.surcos, e = d; d = (x, y, z) => { const v = e(x, y, z); return v > .1 || v < -.1 ? v : v + alto * (1 - Math.abs(Math.sin(y * n * 3.1 + 2.6 * nubes(x * 2.2, y * 1.4, z * 2.2)))); }; }
  if (f.espejo) { const e = d; d = (x, y, z) => e(Math.abs(x), y, z); const M = Math.max(Math.abs(B[0][0]), Math.abs(B[0][1])); B[0] = [-M, M]; }
  return { d, B, k: f.k ?? .12, hueco: f.hueco };
}

// lista de { t, p, r, mat, k, espejo, hueco } -> malla con materias. "mats" es el diccionario de la ficha.
export function fundir(lista, mats, { boca, celda, huecos = [], sinPelo = [], oscuro = 1, ojeras, exacto } = {}) {
  const O = lista.map(f => f.hueco ? { ...bulto(f), k: f.k ?? .06 } : { ...bulto(f), m: mats[f.mat] || Object.values(mats)[0], f }), L = O.filter(p => !p.hueco); // cada hueco solo muerde lo que viene antes en la lista
  const B = [[9, -9], [9, -9], [9, -9]]; for (const p of L) p.B.forEach((b, i) => { B[i][0] = Math.min(B[i][0], b[0]); B[i][1] = Math.max(B[i][1], b[1]); });
  // Lo que queda lejos no se mira, salvo con "exacto": hay formas aplastadas que se salen un poco de su caja.
  const lejos = exacto ? () => -9 : (b, x, y, z) => Math.max(b[0][0] - x, x - b[0][1], b[1][0] - y, y - b[1][1], b[2][0] - z, z - b[2][1]) - .06;
  const T = Math.max(...B.map(b => b[1] - b[0])); if (celda && !exacto) { const W = B.map(b => b[1] - b[0] + .15); while (W[0] * W[1] * W[2] / celda ** 3 > 5e6) celda *= 1.08; } if (!celda) { const fino = Math.min(9, ...L.filter(p => p.f.t === 'hueso' || p.f.t === 'anillo').map(p => Math.max(...[].concat(p.f.r)))); celda = lim(Math.min(T / 58, fino * .5), .011, .04); const W = B.map(b => b[1] - b[0] + .15); while (W[0] * W[1] * W[2] / celda ** 3 > 3.5e6) celda *= 1.1; } const g = celda * 3 + .03;
  const d = (x, y, z) => { let v = 9; for (const p of O) { const c = lejos(p.B, x, y, z); if (p.hueco ? c > p.k - v : v < 8 && c > v + p.k) continue; const e = p.d(x, y, z); v = p.hueco ? -smin(-v, e, p.k) : v > 8 ? e : p.k > 0 ? smin(v, e, p.k) : Math.min(v, e); } if (ojeras && v < .08 && v > -.08) for (const s of sinPelo) { const X = x - s[0], Y = y - s[1], Z = z - s[2], r = hip(X, Y, Z) / s[3]; if (r > 1 && r < ojeras.hasta) { const f = 1 - (r - 1) / (ojeras.hasta - 1), a = Math.atan2(Y, Math.abs(X) * (X * s[0] < 0 ? .6 : 1)); v += ojeras.alto * f * (Y < 0 ? 1 : .6) * (1 + Math.cos(r * ojeras.n * 6.28 + 2.2 * nubes(x * 5, y * 5, z * 5) + Math.sin(a * 3) * .8)); } }
    for (const q of huecos) v = -smin(-v, q.d(x, y, z), q.k); return v; };
  // Lo que un hueco se llevó ya no da su color: dentro de la capucha se ve la cara.
  const muerde = new Map(); O.forEach((p, i) => { if (!p.hueco) { const H = O.slice(i + 1).filter((h, j) => h.hueco && lista[i + 1 + j].limpio); if (H.length) muerde.set(p, H); } });
  const m = esculpir({ piezas: [{ d, c: 0 }], boca, celda, caja: [B[0][0] - g, B[1][0] - g, B[2][0] - g, B[0][1] + g, B[1][1] + g, B[2][1] + g] });
  const N = m.pos.length / 3; m.m1 = new Float32Array(N * 4); m.m2 = new Float32Array(N * 4); m.ex = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const [x, y, z] = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], [a, b, c] = [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]]; let S = 0, dm = 9; const D = L.map(p => { if (lejos(p.B, x, y, z) > .13) return 9; let e = p.d(x, y, z); if (muerde.size) for (const h of muerde.get(p) ?? []) e = Math.max(e, -h.d(x, y, z)); if (e < dm) dm = e; return e; }), C = [0, 0, 0], A = [0, 0, 0, 0], E = [0, 0, 0, 0]; let br = 0, pe = 0;
    L.forEach((p, q) => { const w = 1 / ((D[q] - dm) / (p.k * .25 + .006) + .12) ** 3; if (D[q] - dm > .12) return; S += w; const co = p.m.col(x, y, z); for (let j = 0; j < 3; j++) C[j] += w * co[j]; for (let j = 0; j < 4; j++) { A[j] += w * p.m.m1[j]; E[j] += w * p.m.m2[j]; } br += w * (p.m.brillo || 0); pe += w * (p.f.pelo ?? p.m.pelo ?? 0); });
    m.col.set(C.map(v => v / S * oscuro), i * 3); m.m1.set(A.map(v => v / S), i * 4); m.m2.set(E.map(v => v / S), i * 4);
    const o1 = lim(d(x + a * .05, y + b * .05, z + c * .05) / .05, 0, 1), o2 = lim(d(x + a * .17, y + b * .17, z + c * .17) / .17, 0, 1), fi = lim(-d(x - a * .035, y - b * .035, z - c * .035) / .035, 0, 1);
    m.ex.set([o1 * .45 + o2 * .55, lim((1 - fi) * 2.2, 0, 1), br / S], i * 3); let l = pe / S;
    if (l && boca) { const an = Math.abs(Math.atan2(y - boca.y - boca.curva * x * x, z - boca.z)); l *= paso(boca.a * 1.15, boca.a * 2.1, an) * .9 + .1; }
    for (const q of sinPelo) l *= paso(q[3] * 1.05, q[3] * 1.9, hip(x - q[0], y - q[1], z - q[2]));
    m.pelo[i] = l;
  }
  return m;
}
// Adapta una geometría cualquiera a la misma piel.
export function vestir(g, m, tinte) {
  const N = g.attributes.position.count, q = { pos: g.attributes.position.array, nor: g.attributes.normal.array, idx: new Uint32Array(g.index.array), col: new Float32Array(N * 3), den: new Float32Array(N), m1: new Float32Array(N * 4), m2: new Float32Array(N * 4), ex: new Float32Array(N * 3), pelo: new Float32Array(N).fill(1) };
  for (let i = 0; i < N; i++) { const t = tinte?.(i) ?? [1, 0]; q.col.set(m.col(q.pos[i * 3], q.pos[i * 3 + 1], q.pos[i * 3 + 2]).map(v => v * t[0]), i * 3); q.m1.set(m.m1, i * 4); q.m2.set(m.m2, i * 4); q.ex.set([1, t[1], m.brillo || 0], i * 3); }
  return q;
}
// Lo que ocupa una lista de formas.
export function medir(L) { const B = [[9, -9], [9, -9], [9, -9]]; for (const f of L) if (!f.hueco) bulto(f).B.forEach((b, i) => { B[i][0] = Math.min(B[i][0], b[0]); B[i][1] = Math.max(B[i][1], b[1]); }); return B; }
// Solo la distancia, sin malla.
export function bultos(L) { const P = L.filter(f => !f.hueco).map(bulto); return (x, y, z) => { let v = 9; for (const p of P) { const e = p.d(x, y, z); v = v > 8 ? e : p.k > 0 ? smin(v, e, p.k) : Math.min(v, e); } return v; }; }
export function mediaCascara(d, R, celda, mt) {
  const m = esculpir({ piezas: [{ d, c: 0 }], celda, caja: [-R, -R, -R, R, R, R] }), N = m.pos.length / 3; m.m1 = new Float32Array(N * 4); m.m2 = new Float32Array(N * 4); m.ex = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { m.col.set(mt.col(m.pos[i * 3], .6, .4).map(v => v * .82), i * 3); m.m1.set(mt.m1, i * 4); m.m2.set(mt.m2, i * 4); m.ex.set([.85, .15, 0], i * 3); m.den[i] = 0; } return m;
}

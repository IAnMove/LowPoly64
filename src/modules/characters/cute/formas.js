// De datos a escultura blanda: una lista de bultos y huecos se funde en una sola forma cosida con sus telas.
import { esculpir, elipse, capsula, caja, anillo, dado } from '../engine/malla.js';
import { TELAS } from './telas.js';
const hip = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c), lim = (v, a, b) => Math.max(a, Math.min(b, v)), paso = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const numCol = c => typeof c === 'string' ? parseInt(c.replace('#', ''), 16) || 0 : c ?? 0xdddddd;
export const lin = c => { c = numCol(c); return [c >> 16, c >> 8 & 255, c & 255].map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); };
export const smin = (a, b, k) => { const q = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - q * q * k / 4; };
const picar = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
export const nubes = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = t => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k), m = (p, q, t) => p + (q - p) * t, g = (p, q, r) => picar(i + p, j + q, k + r);
  return m(m(m(g(0, 0, 0), g(1, 0, 0), a), m(g(0, 1, 0), g(1, 1, 0), a), b), m(m(g(0, 0, 1), g(1, 0, 1), a), m(g(0, 1, 1), g(1, 1, 1), a), b), c); };

// Tela completa a partir de { tipo, color, dos, patron, ... }.
export function materia(m) {
  const b = TELAS[m?.tipo] || TELAS.fieltro, q = { ...b, ...m }, a = lin(q.color), d = lin(q.dos ?? q.color), n = q.n ?? 6, y0 = q.y0 ?? .9, y1 = q.y1 ?? .1;
  const mez = { rayas: (x, y) => paso(-.12, .12, Math.sin(y * n * 6.283)), manchas: (x, y, z) => paso(.52, .58, nubes(x * n + 3, y * n, z * n)), bajada: (x, y) => paso(y0, y1, y), vientre: (x, y, z) => paso(.1, .3, z - Math.abs(x) * .7),
    lunares: (x, y, z) => { const s = 1 / n, k = Math.round(y / s), X = x + (k % 2) * s * .5, i = Math.round(X / s), j = Math.round(z / s); return paso(.34, .28, hip(X / s - i, y / s - k, (z / s - j) * .8)); }, cuadros: (x, y) => (paso(-.1, .1, Math.sin(x * n * 6.283)) + paso(-.1, .1, Math.sin(y * n * 6.283))) / 2 }[q.patron];
  return { ...q, m1: [q.pel, q.pun, q.tel, q.azu], m2: [q.rug, q.met, q.san, q.lac], col: mez && q.dos !== undefined ? (x, y, z) => { const t = mez(x, y, z); return [a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t, a[2] + (d[2] - a[2]) * t]; } : () => a };
}
// Siluetas planas (radio 1) que luego se rellenan como un cojín.
const poli = P => (x, y) => { let d = 1e9, s = 1; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, ay] = P[i], [bx, by] = P[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = lim((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1); d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2); const c = [y >= ay, y < by, ex * wy > ey * wx]; if (c.every(v => v) || c.every(v => !v)) s = -s; } return s * Math.sqrt(d); };
const curva2 = (n, f) => poli(Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2)));
const petalos = (n, f, g = 1) => (x, y) => { const a = Math.atan2(x, y), r = hip(x, y), k = 6.2832 / n, b = a - Math.round(a / k) * k; return Math.min(hip(r * Math.sin(b) / g, r * Math.cos(b) - f) - (1 - f), r - f); };
export const FIGURAS = {
  corazon: () => curva2(60, t => [Math.sin(t) ** 3, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + .12]),
  estrella: q => { const n = q.puntas ?? 5; return poli(Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? .55 : 1, a = i / n * Math.PI; return [Math.sin(a) * r, Math.cos(a) * r]; })); },
  flor: q => petalos(q.puntas ?? 5, .58, 1.05), sol: q => petalos(q.puntas ?? 12, .7, .7),
  luna: () => (x, y) => Math.max(hip(x, y) - 1, .82 - hip(x - .48, y - .12)),
  nube: () => (x, y) => Math.min(hip(x, y - .15) - .55, hip(x - .55, y + .1) - .4, hip(x + .55, y + .1) - .42, Math.max(Math.abs(x) - .6, Math.abs(y + .3) - .2)),
  gota: () => curva2(50, t => [Math.sin(t) * Math.sin(t / 2) * .95, Math.cos(t)]), hoja: () => (x, y) => hip(Math.abs(x) + .75, y) - 1.25,
  rayo: () => poli([[.25, 1], [-.55, -.1], [-.05, -.1], [-.3, -1], [.55, .2], [.05, .2]]), lazo: () => (x, y) => { const a = Math.abs(x); return Math.min(hip(a, y) - .22, Math.max(Math.abs(y) - .14 - a * .5, a - .92) * .9); },
  huella: () => (x, y) => Math.min(hip(x / 1.2, y + .3) - .42, hip(Math.abs(x) - .28, y - .5) - .22, hip(Math.abs(x) - .72, y - .15) - .2), circulo: () => (x, y) => hip(x, y) - 1, ala: () => (x, y) => Math.min(hip((x - .1) / 1.1, y - .45) - .5, hip((x + .05) / .95, y) - .42, hip(x + .15, y + .4) - .32),
};
const marco = (p, g) => { if (!g) return (x, y, z) => [x - p[0], y - p[1], z - p[2]]; const [a, b, c, e, f, h] = [Math.cos(g[0]), Math.sin(g[0]), Math.cos(g[1]), Math.sin(g[1]), Math.cos(g[2]), Math.sin(g[2])];
  return (x, y, z) => { x -= p[0]; y -= p[1]; z -= p[2]; let t = x * f + y * h; y = -x * h + y * f; x = t; t = x * c - z * e; z = x * e + z * c; x = t; return [x, y * a + z * b, -y * b + z * a]; }; };
const tres = r => Array.isArray(r) ? r : [r, r, r];
/* Cada bulto da su distancia (d), su caja (B) y unas coordenadas propias (loc, R, H) para que el punto de lana dé la vuelta bien contado. */
function bulto(f) {
  const p = f.t === 'hueso' ? f.a : f.p || [0, 0, 0], M = marco(p, f.gira); let e, B, loc, R, H = 0, W; const O = [0, 0, 0];
  if (f.t === 'hueso') { const [r1, r2 = r1] = [].concat(f.r), b = f.b.map((v, i) => v - p[i]), L = hip(...b) || .01, u = b.map(v => v / L), s = Math.abs(u[1]) > .9 ? [1, 0, 0] : [0, 1, 0], X = [u[1] * s[2] - u[2] * s[1], u[2] * s[0] - u[0] * s[2], u[0] * s[1] - u[1] * s[0]], l = hip(...X), x1 = X.map(v => v / l), z1 = [x1[1] * u[2] - x1[2] * u[1], x1[2] * u[0] - x1[0] * u[2], x1[0] * u[1] - x1[1] * u[0]], D = (v, w) => v[0] * w[0] + v[1] * w[1] + v[2] * w[2];
    e = capsula(O, b, r1, r2); W = Math.max(r1, r2); B = [0, 1, 2].map(i => [Math.min(0, b[i]) - W, Math.max(0, b[i]) + W]); R = (r1 + r2) / 2; H = L / 2; loc = (x, y, z) => { const v = [x, y, z]; return [D(v, x1), D(v, u) - H, D(v, z1)]; }; }
  else if (f.t === 'anillo') { const k = f.aplasta || 1; e = anillo(0, 0, 0, f.R, f.r, f.eje || 'y', k); W = f.R + f.r * Math.max(1, k); B = O.map(() => [-W, W]); R = f.r; H = 99; loc = (x, y, z) => { if (f.eje === 'x') [x, y] = [y, x]; else if (f.eje === 'z') [y, z] = [z, y]; return [hip(x, z) - f.R, Math.atan2(x, z) * f.R, y]; }; }
  else if (f.t === 'copa') { const [R1, R2] = f.r, h = f.alto / 2, q = f.redondo ?? Math.min(.05, h * .5); W = Math.max(R1, R2); e = (x, y, z) => { const t = lim((y + h) / (2 * h), 0, 1), a = hip(x, z / (f.aplasta || 1)) - (R1 + (R2 - R1) * t) + q, b = Math.abs(y) - h + q; return (Math.min(Math.max(a, b), 0) + hip(Math.max(a, 0), Math.max(b, 0)) - q) * .85; }; B = [[-W, W], [-h, h], [-W, W]]; R = (R1 + R2) / 2; H = h; }
  else if (f.t === 'silueta') { const r = f.r, [sx, sy] = f.lados ?? [1, 1], g = f.grosor ?? r * .3, fig = (FIGURAS[f.fig] || FIGURAS.corazon)(f), q = Math.min(g * .95, r * .3), infl = f.infla ?? .5; e = (x, y, z) => { const a = fig(x / sx / r, y / sy / r) * r * Math.min(sx, sy), h = g * (1 - infl + infl * Math.sqrt(lim(-a / (r * .45), 0, 1))); const u = a + q * .6, v = Math.abs(z) - h + q * .6; return (Math.min(Math.max(u, v), 0) + hip(Math.max(u, 0), Math.max(v, 0)) - q * .6) * .8; }; B = [[-r * 1.15 * sx, r * 1.15 * sx], [-r * 1.15 * sy, r * 1.15 * sy], [-g, g]]; R = r; }
  else if (f.t === 'rollo') { const V = f.vueltas ?? 2.4, P0 = f.R / V, g = f.r ?? P0 * .55; e = (x, y, z) => { const r = hip(x, y), a = Math.atan2(y, x) / 6.2832 + .5, k = lim(Math.round(r / P0 - a), 0, Math.ceil(V) - 1); let d = 9; for (const j of [k - 1, k, k + 1]) { if (j < 0) continue; const w = Math.min(j + a, V); d = Math.min(d, hip(r - w * P0, z) - g * (.75 + .25 * w / V)); } return d * .8; }; W = f.R + g; B = [[-W, W], [-W, W], [-g, g]]; R = g; H = 99; loc = (x, y, z) => { const r = hip(x, y), a = Math.atan2(y, x) / 6.2832 + .5, k = Math.round(r / P0 - a); return [r - (k + a) * P0, (k + a) ** 2 * 3.1416 * P0, z]; }; }
  else if (f.t === 'volante') { const { R: r1 = .5, dentro = .2, n = 12, onda = .06, cae = .1, grosor = .018 } = f; e = (x, y, z) => { const r = hip(x, z), t = lim((r - dentro) / (r1 - dentro), 0, 1.1), v = Math.abs(y + cae * t * t - onda * t * Math.sin(Math.atan2(x, z) * n)) - grosor; return Math.max(v, r - r1, dentro - r) * .55; }; B = [[-r1, r1], [-cae - onda - .05, onda + .05], [-r1, r1]]; R = r1; }
  else { const r = tres(f.r); W = (r[0] + r[1] + r[2]) / 3; e = f.t === 'caja' ? caja(0, 0, 0, ...r, f.redondo ?? Math.min(...r) * .5) : elipse(0, 0, 0, ...r); B = r.map(v => [-v, v]); R = W; loc = (x, y, z) => [x / r[0] * W, y / r[1] * W, z / r[2] * W]; }
  if (f.bultitos) { const { n = 40, r = .1, alto = .05, semilla = 1 } = f.bultitos, az = dado(semilla), Q = B.map(b => b[1]), P = []; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, h = Math.sqrt(1 - y * y), a = i * 2.4 + az() * .5, s = .8 + az() * .4; P.push([Math.cos(a) * h * Q[0], y * Q[1], Math.sin(a) * h * Q[2], r * s, alto * s]); }
    const g = e; e = (x, y, z) => { const v = g(x, y, z); if (v > .2 || v < -.2) return v; let s = 0; for (const q of P) { const k = ((x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2) / (q[3] * q[3]); if (k < 1) s = Math.max(s, q[4] * Math.sqrt(1 - k)); } return (v - s) * .8; }; B = B.map(b => [b[0] - alto * 1.3, b[1] + alto * 1.3]); }
  if (f.gajos) { const { n = 8, alto = .03 } = f.gajos, g = e; e = (x, y, z) => { const v = g(x, y, z); return v > .2 || v < -.25 ? v : v + alto * Math.min(1, hip(x, z) * 4) * (1 - Math.abs(Math.sin(Math.atan2(x, z) * n / 2))) ** 2; }; }
  if (f.gira) { const c = []; for (const x of B[0]) for (const y of B[1]) for (const z of B[2]) c.push([x, y, z]); const r = Math.max(...c.map(v => hip(...v))); B = O.map(() => [-r, r]); }
  B = B.map((b, i) => [b[0] + p[i], b[1] + p[i]]); let d = (x, y, z) => { const q = M(x, y, z); return e(q[0], q[1], q[2]); }, L = (x, y, z) => { const q = M(x, y, z); return loc ? loc(...q) : q; };
  if (f.espejo) { const a = d, b = L; d = (x, y, z) => a(Math.abs(x), y, z); L = (x, y, z) => b(Math.abs(x), y, z); const m = Math.max(Math.abs(B[0][0]), Math.abs(B[0][1])); B[0] = [-m, m]; }
  return { d, B, k: f.k ?? .06, hueco: f.hueco, loc: L, R, H };
}
/* Tela que envuelve lo que ya hay: pelo, antifaz, delantal, vestido o capa. "vuelo" la abre hacia abajo y entonces cuelga. */
function tela(f, antes) {
  const [cx, cy, cz] = f.p || [0, 0, 0], h = f.alto / 2, g0 = f.grosor ?? .03, v = f.vuelo ?? 0, y1 = cy + h, y0 = cy - h, macizo = antes.filter(q => !q.hueco), B = [0, 1, 2].map(i => [Math.min(...macizo.map(q => q.B[i][0])), Math.max(...macizo.map(q => q.B[i][1]))]), yc = (B[1][0] + B[1][1]) / 2;
  const [a0, a1] = f.giro || [-3.2, 3.2], medio = (a0 + a1) / 2, mitad = (a1 - a0) / 2, W = g0 + v * f.alto * .6 + .03, primero = macizo[0];
  const d = (x, y, z) => {
    const b = compone(antes, x, v ? Math.max(y, yc) : y, z), t = lim((y1 - y) / f.alto, 0, 1), X = x - cx, Z = z - cz, a = Math.atan2(X, Z), g = g0 + v * f.alto * .6 * t + (v ? .022 * t * Math.cos(a * 10) : 0);
    let e = Math.max(b - g, y - y1, y0 - y) * (v ? .75 : 1); if (v) e = Math.max(e, (g - Math.max(g0, .035) - b) * .75);
    if (mitad < 3.1) { let q = a - medio; q -= Math.round(q / 6.28319) * 6.28319; e = Math.max(e, (Math.abs(q) - mitad) * Math.max(.06, hip(X, Z))); } return e; };
  return { d, B: [[B[0][0] - W, B[0][1] + W], [Math.min(y0, y1 - .01), y1], [B[2][0] - W, B[2][1] + W]], k: 0, loc: primero.loc, R: primero.R, H: primero.H };
}
const compone = (P, x, y, z) => { let v = 9; for (const p of P) { const e = p.d(x, y, z); v = p.hueco ? -smin(-v, e, Math.max(p.k, .005)) : v > 8 ? e : p.k > 0 ? smin(v, e, p.k) : Math.min(v, e); } return v; };
const enOrden = L => { const O = []; for (const f of L) O.push(f.t === 'tela' ? tela(f, O.slice()) : bulto(f)); return O; };
export const centroDe = f => f.t === 'hueso' ? f.a.map((v, i) => (v + f.b[i]) / 2) : f.p || [0, 0, 0];

/* lista de bultos -> malla con telas. rubor: [{ p, r, c, f }] manchas suaves de color. */
export function fundir(lista, mats, { boca, celda, huecos = [], sinPelo = [], rubor = [] } = {}) {
  const O = enOrden(lista).map((q, i) => ({ ...q, m: mats[lista[i].mat] || Object.values(mats)[0], f: lista[i] })), L = O.filter(p => !p.hueco);
  const B = [[9, -9], [9, -9], [9, -9]]; for (const p of L) p.B.forEach((b, i) => { B[i][0] = Math.min(B[i][0], b[0]); B[i][1] = Math.max(B[i][1], b[1]); });
  const T = Math.max(...B.map(b => b[1] - b[0])); if (!celda) { const fino = Math.min(9, ...L.filter(p => p.f.t === 'hueso' || p.f.t === 'anillo').map(p => Math.max(...[].concat(p.f.r)))); celda = lim(Math.min(T / 62, fino * .5), .008, .03); } const V = B.map(b => b[1] - b[0] + .12); while (V[0] * V[1] * V[2] / celda ** 3 > 3e6) celda *= 1.08; const g = celda * 3 + .02;
  const d = (x, y, z) => { let v = compone(O, x, y, z); for (const q of huecos) v = -smin(-v, q.d(x, y, z), q.k); return v; };
  const m = esculpir({ piezas: [{ d, c: 0 }], boca, celda, caja: [B[0][0] - g, B[1][0] - g, B[2][0] - g, B[0][1] + g, B[1][1] + g, B[2][1] + g] });
  const N = m.pos.length / 3, F = a => new Float32Array(N * a); m.m1 = F(4); m.m2 = F(4); m.ex = F(2); m.loc = F(3); m.rh = F(3); m.nap = F(1); m.hebras = new Map(); const ru = rubor.map(q => ({ ...q, k: lin(q.c) }));
  for (let i = 0; i < N; i++) {
    const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], a = m.nor[i * 3], b = m.nor[i * 3 + 1], c = m.nor[i * 3 + 2]; let S = 0, dm = 9, q0 = 0; const D = L.map((p, j) => { const e = p.d(x, y, z); if (e < dm) { dm = e; q0 = j; } return e; }), C = [0, 0, 0], A = [0, 0, 0, 0], E = [0, 0, 0, 0], he = new Map(); let br = 0, na = 0;
    L.forEach((p, j) => { if (D[j] - dm > .05) return; const w = 1 / ((D[j] - dm) / .006 + .15) ** 4, co = p.m.col(x, y, z); S += w; for (let t = 0; t < 3; t++) C[t] += w * co[t]; for (let t = 0; t < 4; t++) { A[t] += w * p.m.m1[t]; E[t] += w * p.m.m2[t]; } br += w * (p.m.brillo || 0); na += w * (p.m.nap || 0); if (p.m.hebra && !p.f.calvo) he.set(p.m, (he.get(p.m) || 0) + w); });
    for (let t = 0; t < 3; t++) C[t] /= S; for (const q of ru) { const t = (q.f ?? .75) * Math.exp(-((((x - q.p[0]) ** 2 + (y - q.p[1]) ** 2 + (z - q.p[2]) ** 2) / (q.r * q.r)) ** 1.6)); for (let j = 0; j < 3; j++) C[j] += (q.k[j] - C[j]) * t; }
    m.col.set(C, i * 3); m.m1.set(A.map(v => v / S), i * 4); m.m2.set(E.map(v => v / S), i * 4); const P = L[q0]; m.loc.set(P.loc(x, y, z), i * 3); m.rh.set([P.R, P.H, P.m.talla ?? .07], i * 3);
    const o1 = lim(d(x + a * .05, y + b * .05, z + c * .05) / .05, 0, 1), o2 = lim(d(x + a * .16, y + b * .16, z + c * .16) / .16, 0, 1); m.ex.set([o1 * .45 + o2 * .55, br / S], i * 2);
    let l = 1, lb = 1; if (boca) { const an = Math.abs(Math.atan2(y - boca.y - boca.curva * x * x, z - boca.z)); l *= paso(boca.a * 1.1, boca.a * 1.8, an) * .9 + .1; } for (const q of sinPelo) { const v = paso(q[3], q[3] * 1.45, hip(x - q[0], y - q[1], z - q[2])); if (q[4]) lb *= v; l *= v; }
    m.nap[i] = na / S * (.35 + .65 * l) * (.12 + .88 * lb); for (const [k, w] of he) { if (!m.hebras.has(k)) m.hebras.set(k, F(1)); m.hebras.get(k)[i] = w / S * l; }
  }
  return m;
}
// Solo la distancia, sin malla.
export function bultos(L) { const P = enOrden(L); return (x, y, z) => compone(P, x, y, z); }
// Malla de una distancia cualquiera con una sola tela (párpados).
export function vestida(d, R, celda, mt, oscuro = 1) {
  const m = esculpir({ piezas: [{ d, c: 0 }], celda, caja: [-R, -R, -R, R, R, R] }), N = m.pos.length / 3, F = a => new Float32Array(N * a); m.m1 = F(4); m.m2 = F(4); m.ex = F(2); m.loc = m.pos; m.rh = F(3); m.nap = F(1); m.hebras = new Map();
  for (let i = 0; i < N; i++) { m.col.set(mt.col(m.pos[i * 3], .7, .4).map(v => v * oscuro), i * 3); m.m1.set(mt.m1, i * 4); m.m2.set(mt.m2, i * 4); m.ex.set([1, 0], i * 2); m.rh.set([R, 0, (mt.talla ?? .07) * .7], i * 3); m.den[i] = 0; } return m;
}

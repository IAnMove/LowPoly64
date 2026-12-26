// Formas: funciones de distancia y su conversión en malla (surface nets).
const h = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);
export const elipse = (cx, cy, cz, rx, ry, rz) => (x, y, z) => {
  x -= cx; y -= cy; z -= cz;
  const a = h(x / rx, y / ry, z / rz), b = h(x / rx / rx, y / ry / ry, z / rz / rz);
  return b < 1e-6 ? -Math.min(rx, ry, rz) : a * (a - 1) / b;
};
export const capsula = (a, b, r1, r2 = r1) => (x, y, z) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = Math.max(0, Math.min(1, (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz)));
  return h(px - ux * t, py - uy * t, pz - uz * t) - (r1 + (r2 - r1) * t);
};
export const caja = (cx, cy, cz, hx, hy, hz, r) => (x, y, z) => {
  const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r, c = Math.abs(z - cz) - hz + r;
  return h(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
};
// Anillo alrededor del eje "eje" ('x', 'y' o 'z').
export const anillo = (cx, cy, cz, R, r, eje = 'y', aplasta = 1) => (x, y, z) => {
  x -= cx; y -= cy; z -= cz;
  if (eje === 'x') [x, y] = [y, x]; else if (eje === 'z') [y, z] = [z, y];
  return h(h(x, z) - R, y / aplasta) - r;
};
export const cilindro = (cx, cy, cz, R, alto, r) => (x, y, z) => {
  const a = h(x - cx, z - cz) - R + r, b = Math.abs(y - cy) - alto + r;
  return Math.min(Math.max(a, b), 0) + h(Math.max(a, 0), Math.max(b, 0)) - r;
};
const smin = (a, b, k) => { const q = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - q * q * k / 4; };
const rgb = {};
const color = c => rgb[c] ||= [c >> 16, c >> 8 & 255, c & 255].map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });

/* piezas: [{ d, c, k, pelo }]   d distancia, c color fijo o función de la posición,
   k redondeo con lo anterior, pelo 0..1 cuánto pelo largo lleva.
   boca:   { y, z, a, curva }    bisagra y media apertura de la tajada.
   cortes: funciones de distancia que se restan (ranuras). */
export function esculpir({ piezas, boca, cortes = [], celda = .03, caja: B }) {
  const solido = (x, y, z) => { let d = 9; for (const p of piezas) { const e = p.d(x, y, z); d = p.k ? smin(d, e, p.k) : Math.min(d, e); } return d; };
  const total = (x, y, z) => {
    let d = solido(x, y, z);
    if (boca) {
      const y0 = boca.y + boca.curva * x * x; let w = Math.abs(y - y0) * Math.cos(boca.a) - (z - boca.z) * Math.sin(boca.a); if (boca.ancho) w = Math.max(w, Math.abs(x) - boca.ancho); if (boca.hasta) w = Math.max(w, z - boca.hasta); // a trunk in front of the mouth is not cut by it
      d = -smin(-d, w, boca.k || .06);
    }
    for (const c of cortes) d = -smin(-d, c(x, y, z), .04);
    return d;
  };
  const [x0, y0, z0, x1, y1, z1] = B, s = celda;
  const nx = Math.ceil((x1 - x0) / s) + 1, ny = Math.ceil((y1 - y0) / s) + 1, nz = Math.ceil((z1 - z0) / s) + 1;
  const g = new Float32Array(nx * ny * nz).fill(9), at = (i, j, k) => i + nx * (j + ny * k), P = 4;
  // Primero una rejilla gruesa: solo se afina cerca de la superficie.
  for (let k = 0; k < nz; k += P) for (let j = 0; j < ny; j += P) for (let i = 0; i < nx; i += P) {
    const c = total(x0 + (i + P / 2) * s, y0 + (j + P / 2) * s, z0 + (k + P / 2) * s), lejos = Math.abs(c) > s * P * 1.6;
    for (let c2 = k; c2 < Math.min(k + P, nz); c2++) for (let b = j; b < Math.min(j + P, ny); b++) for (let a = i; a < Math.min(i + P, nx); a++)
      g[at(a, b, c2)] = lejos ? c : total(x0 + a * s, y0 + b * s, z0 + c2 * s);
  }
  const id = new Int32Array(g.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0, n = 0, X = 0, Y = 0, Z = 0; const v = [];
    for (let q = 0; q < 8; q++) { v[q] = g[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (v[q] < 0) m |= 1 << q; }
    if (!m || m === 255) continue;
    for (let a = 0; a < 8; a++) for (const e of [1, 2, 4]) {
      if (a & e) continue; const b = a | e;
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      X += (a & 1) + (e === 1 ? t : 0); Y += (a >> 1 & 1) + (e === 2 ? t : 0); Z += (a >> 2) + (e === 4 ? t : 0); n++;
    }
    id[at(i, j, k)] = pos.length / 3; pos.push(x0 + (i + X / n) * s, y0 + (j + Y / n) * s, z0 + (k + Z / n) * s);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = g[at(i, j, k)] < 0;
    const cara = (b, p, q, r, t) => { if (a === b || p < 0 || q < 0 || r < 0 || t < 0) return; a ? idx.push(p, q, r, p, r, t) : idx.push(p, r, q, p, t, r); };
    cara(g[at(i + 1, j, k)] < 0, id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)]);
    cara(g[at(i, j + 1, k)] < 0, id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)]);
    cara(g[at(i, j, k + 1)] < 0, id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)]);
  }
  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3), den = new Float32Array(N), pelo = new Float32Array(N), e = s * .5;
  for (let i = 0; i < N; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a, b, c, l;
    for (let r = 0; r < 2; r++) {
      a = total(x + e, y, z) - total(x - e, y, z); b = total(x, y + e, z) - total(x, y - e, z); c = total(x, y, z + e) - total(x, y, z - e); l = h(a, b, c) || 1;
      if (!r) { const d = Math.max(-s, Math.min(s, total(x, y, z))) * .8; x -= a / l * d; y -= b / l * d; z -= c / l * d; }
    }
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; nor[i * 3] = a / l; nor[i * 3 + 1] = b / l; nor[i * 3 + 2] = c / l;
    let mejor = 9, p = piezas[0]; for (const q of piezas) { const d = q.d(x, y, z); if (d < mejor) { mejor = d; p = q; } }
    col.set(color(typeof p.c === 'function' ? p.c(x, y, z) : p.c), i * 3);
    pelo[i] = typeof p.pelo === 'function' ? p.pelo(x, y, z) : p.pelo ?? 1; den[i] = -solido(x, y, z);
  }
  return { pos: new Float32Array(pos), nor, col, den, pelo, idx: new Uint32Array(idx), solido };
}

// Reparte raíces de pelo por la superficie, proporcional al área.
export function sembrar(m, cuantos, azar) {
  const T = m.idx.length / 3, ac = new Float32Array(T); let A = 0; const p = m.pos;
  for (let t = 0; t < T; t++) {
    const [a, b, c] = [0, 1, 2].map(q => m.idx[t * 3 + q] * 3);
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const w = m.den[a / 3] > .012 ? 0 : m.pelo[a / 3] > .02 ? 1 : 0;
    ac[t] = A += w * h(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  const P = new Float32Array(cuantos * 3), N = new Float32Array(cuantos * 3), C = new Float32Array(cuantos * 3), R = new Float32Array(cuantos * 4);
  for (let i = 0; i < cuantos; i++) {
    const w = azar() * A; let lo = 0, hi = T - 1; while (lo < hi) { const q = lo + hi >> 1; ac[q] < w ? lo = q + 1 : hi = q; }
    let u = azar(), v = azar(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const k = [1 - u - v, u, v], id = [0, 1, 2].map(q => m.idx[lo * 3 + q]); let l = 0;
    for (let q = 0; q < 3; q++) { for (let d = 0; d < 3; d++) { P[i * 3 + d] += k[q] * p[id[q] * 3 + d]; N[i * 3 + d] += k[q] * m.nor[id[q] * 3 + d]; C[i * 3 + d] += k[q] * m.col[id[q] * 3 + d]; } l += k[q] * m.pelo[id[q]]; }
    R.set([azar(), azar(), azar(), l], i * 4);
  }
  return { P, N, C, R };
}
export const dado = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

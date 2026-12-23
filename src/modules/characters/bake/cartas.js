// Despliega una malla en cartas planas para poder hornearle una textura: cada trozo se proyecta por la cara del cubo que mejor lo mira.
const EJES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const EU = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [1, 0, 0], [1, 0, 0], [-1, 0, 0]], EV = [[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]];
const p3 = (a, i, e) => a[i * 3] * e[0] + a[i * 3 + 1] * e[1] + a[i * 3 + 2] * e[2];

/* -> { de: vértice nuevo a viejo, idx, uv en unidades de la malla, dirU, carta por vértice, cajas: [{ w, h }] } */
export function cartas(pos, idx) {
  const T = idx.length / 3, nor = new Float32Array(T * 3), et = new Uint8Array(T), vec = new Int32Array(T * 3).fill(-1), lado = new Map(), N = pos.length / 3;
  for (let t = 0; t < T; t++) {
    const [a, b, c] = [idx[t * 3] * 3, idx[t * 3 + 1] * 3, idx[t * 3 + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; nor.set([x / l, y / l, z / l], t * 3);
    let m = -9; for (let e = 0; e < 6; e++) { const d = p3(nor, t, EJES[e]); if (d > m) { m = d; et[t] = e; } }
    for (let k = 0; k < 3; k++) { const p = idx[t * 3 + k], q = idx[t * 3 + (k + 1) % 3], o = lado.get(q * N + p); if (o !== undefined) { vec[t * 3 + k] = o / 3 | 0; vec[o] = t; } else lado.set(p * N + q, t * 3 + k); }
  }
  // Se alisan las fronteras para que salgan pocas cartas y grandes.
  for (let r = 0; r < 8; r++) for (let t = 0; t < T; t++) { let m = -9, k = et[t]; const n = [0, 0, 0, 0, 0, 0]; for (let q = 0; q < 3; q++) if (vec[t * 3 + q] >= 0) n[et[vec[t * 3 + q]]]++; for (let e = 0; e < 6; e++) { const d = p3(nor, t, EJES[e]); if (d < .3 || !n[e] && e !== et[t]) continue; const v = d + n[e] * .22; if (v > m) { m = v; k = e; } } et[t] = k; }
  const islas = () => { const c = new Int32Array(T).fill(-1), L = []; for (let t = 0; t < T; t++) { if (c[t] >= 0) continue; const id = L.length, pila = [t], M = []; c[t] = id; while (pila.length) { const q = pila.pop(); M.push(q); for (let k = 0; k < 3; k++) { const v = vec[q * 3 + k]; if (v >= 0 && c[v] < 0 && et[v] === et[q]) { c[v] = id; pila.push(v); } } } L.push(M); } return [c, L]; };
  for (let r = 0; r < 3; r++) { const [, L] = islas(); let cambios = 0; for (const M of L) if (M.length < 14) { const n = [0, 0, 0, 0, 0, 0]; for (const t of M) for (let k = 0; k < 3; k++) { const v = vec[t * 3 + k]; if (v >= 0 && et[v] !== et[t]) n[et[v]]++; } let k = -1, m = 0; for (let e = 0; e < 6; e++) if (n[e] > m && M.every(t => p3(nor, t, EJES[e]) > .08)) { m = n[e]; k = e; } if (k >= 0) { for (const t of M) et[t] = k; cambios++; } } if (!cambios) break; }
  const [, L] = islas(), de = [], uv = [], dirU = [], carta = [], sal = new Uint32Array(idx.length), cajas = [];
  L.forEach((M, id) => { const e = et[M[0]], mapa = new Map(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const ini = de.length;
    for (const t of M) for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k]; let n = mapa.get(v); if (n === undefined) { n = de.length; mapa.set(v, n); de.push(v); carta.push(id); dirU.push(...EU[e]); const x = p3(pos, v, EU[e]), y = p3(pos, v, EV[e]); uv.push(x, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } sal[t * 3 + k] = n; }
    for (let i = ini; i < de.length; i++) { uv[i * 2] -= x0; uv[i * 2 + 1] -= y0; } cajas.push({ w: x1 - x0, h: y1 - y0 }); });
  return { de: new Uint32Array(de), idx: sal, uv: new Float32Array(uv), dirU: new Float32Array(dirU), carta: new Int32Array(carta), cajas };
}

/* Coloca todas las cajas (con su densidad "k") en un cuadrado de lado S. Deja en cada una x, y y s: texels por unidad. */
export function colocar(cajas, S, margen = 5) {
  const L = [...cajas].sort((a, b) => b.h * b.k - a.h * a.k), prueba = s => { let x = 0, y = 0, fila = 0; for (const c of L) { const w = Math.ceil(c.w * c.k * s) + margen * 2, h = Math.ceil(c.h * c.k * s) + margen * 2; if (w > S) return false; if (x + w > S) { y += fila; x = 0; fila = 0; } if (y + h > S) return false; c.x = x + margen; c.y = y + margen; c.s = s * c.k; x += w; fila = Math.max(fila, h); } return true; };
  let a = 1, b = 6000; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; prueba(m) ? a = m : b = m; } if (!prueba(a)) throw Error('las piezas no caben en la textura'); return a;
}

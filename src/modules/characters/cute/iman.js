// Imanes: quien escribe la ficha dice "un brazo", "una pierna", "una cola" o "una cabeza", y aquí se busca dónde va cada uno sobre el cuerpo que toque.
import { bultos } from './formas.js';
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), hip = Math.hypot;
export const SITIOS = { arriba: [0, 1, 0], coronilla: [0, 1, -.15], frente: [0, .62, .75], cara: [0, 0, 1], nariz: [0, -.12, 1], morro: [0, -.22, 1], barbilla: [0, -.62, .72], mejilla: [.64, -.2, .72], sien: [.8, .35, .4], oreja: [.55, .85, -.05], lado: [1, .1, 0], hombro: [.8, .55, .1], pecho: [0, .35, .9], barriga: [0, -.05, 1], ombligo: [0, -.25, 1], espalda: [0, .15, -1], lomo: [0, .8, -.6], atras: [0, 0, -1], culete: [0, -.4, -1] };
const rayo = (d, o, v) => { const p = [...o]; for (let i = 0; i < 160; i++) { const s = d(...p); if (s < .003) return p; const k = Math.min(.12, s * .8); for (let j = 0; j < 3; j++) p[j] += v[j] * k; if (hip(...p) > 6) return null; } return null; };
const mueve = (F, dy) => F.forEach(q => { for (const k of ['p', 'a', 'b']) if (q[k]) q[k] = [q[k][0], q[k][1] + dy, q[k][2]]; });
export const ajuste = f => { const d = bultos(f), sube = rayo(d, [0, -3, 0], [0, 1, 0]), baja = rayo(d, [0, 4, 0], [0, -1, 0]); let y0 = 9, x = 0; for (let i = 0; i < 24; i++) { const a = i * .2618, q = rayo(d, [Math.sin(a) * .16, -3, Math.cos(a) * .16], [0, 1, 0]); if (q) y0 = Math.min(y0, q[1]); } return { d, y0: Math.min(y0, sube?.[1] ?? 9, 8), y1: baja?.[1] ?? .5 }; };
// La cara se pone sobre materia: si el centro cae en un hueco (una luna, un aro), se corre al sitio macizo más cercano.
const cara = c => {
  if (c.centro) return; const d = bultos(c.formas), q = c.formas[0], o = q.a ? q.a.map((v, i) => (v + q.b[i]) / 2) : q.p || [0, 0, 0]; if (d(...o) < -.03) return; let mejor = null, m = 1e9;
  for (let x = -.8; x <= .8; x += .05) for (let y = -.8; y <= .8; y += .05) { const s = d(o[0] + x, o[1] + y, o[2]), n = s * 2.2 + hip(x, y) * .35; if (s < -.04 && n < m) { m = n; mejor = [o[0] + x, o[1] + y, o[2]]; } }
  if (!mejor) return; c.centro = mejor; if (c.boca) { c.boca.x = (c.boca.x ?? 0) + mejor[0] - o[0]; c.boca.y += mejor[1] - o[1]; }
};
export function acopla(f) {
  const L = f.miembros || [], cab = f.cabezas, pierna = L.filter(m => m.pieza === 'pierna' && !m.nace), alto = pierna.length ? Math.max(...pierna.map(m => m.alto ?? .1)) : 0; let base;
  cab.forEach(cara);
  if (f.tronco && (pierna.length || cab.some(c => !c.en))) { const A = ajuste(f.tronco.formas), dy = alto + .015 - A.y0; if (A.y0 < 8) { mueve(f.tronco.formas, dy); if (f.tronco.centro) f.tronco.centro[1] += dy; for (const p of f.piezas || []) if (p.en) p.en = [p.en[0], p.en[1] + dy, p.en[2]]; for (const c of cab) if (c.en) c.en = [c.en[0], c.en[1] + dy, c.en[2]]; for (const m of L) if (m.nace) { m.nace[1] += dy; if (m.reposo) m.reposo[1] += dy; } } }
  if (f.tronco) base = ajuste(f.tronco.formas);
  for (const p of f.piezas || []) if (p.cuello) { p.en = [0, base ? base.y1 - .06 : .6, .02]; delete p.cuello; }
  cab.forEach((c, i) => { if (c.en) return; const A = ajuste(c.formas), e = c.escala ?? 1, n = cab.filter(q => !q.en || q._i).length, k = i - (cab.length - 1) / 2; c._i = 1; let x = cab.length > 1 ? k * (.62 * e + .1) : 0, z = c.delante ?? .03, sube = c.cuello ? (c.cuello.largo ?? .35) : 0;
    if (!base) { c.en = [x, alto + .015 - A.y0 * e, 0]; return; } const t = rayo(base.d, [x * .5, 4, z], [0, -1, 0]) || [0, base.y1, 0]; c.en = [x, t[1] - .055 - A.y0 * e + sube, z]; if (cab.length > 1 && !c.cuello) c.cuello = { r: .11 }; if (c.cuello) { c.cuello.nace = [x * .4, t[1] - .12, z * .5]; c.cuello.largo = hip(x * .6, c.en[1] + A.y0 * e + .12 - t[1] + .1) * 1.06 + .08; c.cuello.mete = Math.max(.02, A.y0 + .08) * e; } });
  cab.forEach(c => delete c._i);
  if (!base) { const c = cab[0], e = c.escala ?? 1, d = bultos(c.formas), B = ajuste(c.formas); base = { d: (x, y, z) => d((x - c.en[0]) / e, (y - c.en[1]) / e, (z - c.en[2]) / e) * e, y0: B.y0 * e + c.en[1], y1: B.y1 * e + c.en[1] }; }
  const H = base.y1 - base.y0; let zc = 0, z0 = -.3, z1 = .3; { const m = base.y0 + H * .4, a = rayo(base.d, [0, m, 4], [0, 0, -1]), b = rayo(base.d, [0, m, -4], [0, 0, 1]); if (a && b) { z1 = a[2]; z0 = b[2]; zc = (z0 + z1) / 2; } }
  for (const m of L) { if (m.nace || !m.pieza) continue; const r = [].concat(m.r ?? .085)[0];
    if (m.pieza === 'pierna') { const z = m.donde === 'atras' ? z0 + (z1 - z0) * .24 : m.donde === 'delante' ? z0 + (z1 - z0) * .74 : zc + .02, y = base.y0 + Math.min(H * .22, .14), p = rayo(base.d, [4, y, z], [-1, 0, 0]); let x = m.separa ?? lim((p?.[0] ?? .2) * .58, r * 1.1, .6); if (m.espejo === false) x = 0; m.apoya = true; m.nace = [x, y, z]; m.reposo = [x * 1.12, .015 + r * .82, z + (m.donde ? .02 : .06)]; m.largo = Math.max(.12, hip(x * .12, y - m.reposo[1])); }
    else if (m.pieza === 'brazo') { let y = base.y0 + H * lim(m.altura ?? .7, .1, .95), p; const z = zc + .06; for (let i = 0; i < 8; i++) { p = rayo(base.d, [4, y, z], [-1, 0, 0]); if (p && p[0] > .04) break; y -= H * .08; } p ||= [.3, y, z]; const l = m.largo ?? .32; m.nace = [Math.max(0, p[0] - r * .7), y, z]; const pose = { abajo: [.5, -.8, .25], alto: [.62, .78, .1], frente: [.18, -.2, .95], cadera: [.75, -.5, .3], abierto: [1, .08, .12] }[m.pose] || [.55, -.6, .5]; m.reposo = m.nace.map((v, i) => v + pose[i] * (l + r * .7) * .92); for (let i = 0; i < 12 && base.d(...m.reposo) < r * 1.1; i++) { m.reposo[m.pose === 'frente' ? 2 : 0] += .03; } if (m.pose === 'alto') m.palma ??= 2.9; m.largo = Math.max(l, hip(...m.nace.map((v, i) => v - m.reposo[i])) * .98); }
    else { const y = base.y0 + H * .25, p = rayo(base.d, [0, y, -4], [0, 0, 1]) || [0, y, -.3], l = m.largo ?? .5; m.nace = [0, y, p[2] + r * .6]; m.reposo = [(m.lado ?? 1) * l * .62, y + (m.sube ?? .05), p[2] - l * .42]; m.largo = l; m.espejo = false; m.menea ??= 1; } }
  return f;
}

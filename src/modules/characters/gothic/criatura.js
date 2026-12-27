// Monta cualquier criatura a partir de datos: los troncos, cabezas, miembros y piezas que traiga la ficha, en el número y sitio que sea.
import * as THREE from 'three';
import { dado, elipse } from '../engine/malla.js';
import { fundir as funde, materia, numCol } from '../engine/formas.js';
import { piel } from '../engine/piel.js';
import { pelaje } from '../engine/tela.js';
import { globo, halo } from '../engine/ojos.js';
import { cuerno, abanico, jirones, cadena, SUELTAS } from '../engine/piezas.js';

const fundir = (L, mats, op) => funde(L, mats, { ...op, exacto: true });
const V = (...a) => new THREE.Vector3(...a), lim = (v, a, b) => Math.max(a, Math.min(b, v)), suave = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
class Muelle { constructor(v = 0, k = 120, c = 12) { this.x = this.meta = v; this.v = 0; this.k = k; this.c = c; } paso(dt) { this.v += ((this.meta - this.x) * this.k - this.v * this.c) * dt; this.x += this.v * dt; return this.x; } }
const lados = q => q.espejo === false || !q.espejo ? [1] : [1, -1], refl = (a, l) => [a[0] * l, a[1], a[2]];

// "hilo" es el color de los bordados de quien no trae el suyo. Sin él salen con el oro viejo de la cripta.
export function crear(f, { hilo } = {}) {
  const hebra = c => c === undefined && hilo === undefined ? undefined : numCol(c ?? hilo);
  const az = dado(f.semilla ?? 5), raiz = new THREE.Group(), cuerpo = new THREE.Group(); raiz.add(cuerpo);
  const comun = { uLargoPelo: { value: 1 }, uTono: { value: 0 }, uViento: { value: V() }, uReloj: { value: 0 } }, mats = {}; for (const k in f.materias) mats[k] = materia(f.materias[k]);
  const mat = k => mats[k] || Object.values(mats)[0], luces = [], tics = [], cabezas = [], miembros = [], infla = { value: 0 };
  const pelo = (m, u, defs, L) => [].concat(L || []).map(p => { const o = pelaje(m, u, defs, { ...p, ...(p.color !== undefined && { color: numCol(p.color) }), puntas: numCol(p.puntas ?? 0xffffff), tipo: p.tipo === 'pluma' ? 1 : 0 }); o.userData.u.uHalo.value = .22; return o; });
  const rayoEn = solido => (o, d) => { const p = V(...o), w = V(...d).normalize(); let s = 9; for (let i = 0; i < 110; i++) { s = solido(p.x, p.y, p.z); if (s < .003) break; p.addScaledVector(w, Math.min(.12, s * .7)); if (i > 105) return null; } return p; };

  // Cose una pieza a una superficie. "centro" es de donde salen las direcciones; "cose" la cuelga del grupo que toque.
  function anadir(q, { solido, centro, cose, dentroDe }) {
    const rayo = rayoEn(solido), C = V(...(q.centro || centro));
    if (q.t === 'jirones') { // filas de tiras alrededor
      const { filas = 4, n = 22, y0 = .1, y1 = -1.1, largo = .6, ancho = .16, colores = [0x3a2a24], arco = [-3.14, 3.14], vuelo = .05 } = q, T = [];
      for (let k = 0; k < filas; k++) for (let i = 0; i < n; i++) { const a = arco[0] + (arco[1] - arco[0]) * (i + .5 * (k % 2) + .5 * az()) / n, y = y0 + (y1 - y0) * (filas > 1 ? k / (filas - 1) : 0) + (az() - .5) * .08, L = largo * (.7 + .6 * az());
        const e = yy => rayo([C.x + Math.sin(a) * 2.4, yy, C.z + Math.cos(a) * 2.4], [-Math.sin(a), 0, -Math.cos(a)]), A = e(y); if (!A || Math.hypot(A.x - C.x, A.z - C.z) < .05) continue; const o = V(Math.sin(a), 0, Math.cos(a)), B = e(y - L) || A.clone().setY(y - L), M2 = e(y - L * .5) || A.clone().lerp(B, .5); const rA = Math.hypot(A.x, A.z), caeRecto = V(A.x, y - L, A.z); if (Math.hypot(B.x, B.z) < rA) B.copy(caeRecto); if (Math.hypot(M2.x, M2.z) < rA) M2.copy(A).setY(y - L * .5);
        T.push({ a: A.addScaledVector(o, .012), m: M2.addScaledVector(o, vuelo * (1.2 + az())), b: B.addScaledVector(o, vuelo * (.6 + az())), w: ancho * (.6 + .8 * az()), c: colores[az() * colores.length | 0] }); }
      if (T.length) dentroDe.add(jirones(T, comun, q)); return;
    }
    if (q.t === 'cadena') { const a = q.arco || [-1, 1], P = []; for (let i = 0; i <= 12; i++) { const t = i / 12, an = a[0] + (a[1] - a[0]) * t, y = q.y - (q.cae ?? .3) * (1 - (2 * t - 1) ** 2), p = rayo([C.x + Math.sin(an) * 2, y, C.z + Math.cos(an) * 2], [-Math.sin(an), 0, -Math.cos(an)]); if (p) P.push(p.addScaledVector(V(Math.sin(an), 0, Math.cos(an)), (q.r ?? .03) * 1.3)); }
      if (P.length > 3) { dentroDe.add(cadena(P, q.r ?? .03, mat(q.mat), comun)); if (q.cuelga) { const m = P[P.length >> 1], o = piel(fundir(q.cuelga, mats), comun, {}, {}); o.position.set(m.x, m.y - .02, m.z + .02); dentroDe.add(o); } } return; }
    const pon = (dir, l, k = 1) => {
      const d = V(...dir).normalize(); let p = q.en ? V(...refl(q.en, l)) : rayo(C.clone().addScaledVector(d, 2.6).toArray(), d.clone().negate().toArray()); if (!p) return; let o, e = d.clone(); q._l = l;
      if (q.t === 'cuerno') o = cuerno({ ...q, largo: (q.largo ?? .5) * k, r: (q.r ?? .07) * (.4 + .6 * k) }, d, mat(q.mat), comun, az);
      else if (q.t === 'abanico') { o = abanico(q, comun, az); if (q.mira === 'fuera') o.quaternion.setFromUnitVectors(V(0, 0, 1), d); else { const g = q.gira || [0, 0, 0]; o.rotation.set(g[0], g[1] * l, g[2] * l, 'YXZ'); } if (l < 0) o.scale.x = -1;
        if (q.bate) { const r0 = o.rotation.y, fz = az() * 6; tics.push((t, m) => { o.rotation.y = r0 + l * q.bate * (Math.sin(t * 1.3 + fz * .1) * .5 + Math.max(0, Math.sin(t * .37)) * Math.sin(t * 9) * .35 + m.nervio * .8); }); } if (q.dentro !== undefined) p.addScaledVector(d, 0); }
      else if (q.t === 'formas') { o = piel(fundir(q.formas, mats, { celda: q.celda }), comun, {}, { ...q, hilo: hebra(q.hilo), humedo: q.humedo || 0 }); if (q.gira) o.rotation.set(q.gira[0], q.gira[1] * l, q.gira[2] * l, 'YXZ'); if (l < 0) o.scale.x = -1; }
      else if (SUELTAS[q.t]) { o = SUELTAS[q.t]({ ...q, largo: (q.largo ?? .25) * k, r: q.r && q.r * k }, mat(q.mat), comun, az); o.quaternion.setFromUnitVectors(V(0, 1, 0), q.recto ? V(0, 1, 0) : e); p.addScaledVector(d, -(q.hunde ?? .02)); p.y += q.sube || 0; if (o.userData.luz) luces.push({ o, ...o.userData.luz }); if (o.userData.llama) tics.push(t => { o.userData.llama.userData.t.value = t; }); }
      else return;
      if (q.cuelga) { // farol o lo que sea en la punta de una caña que se balancea
        const w = new THREE.Group(), x = SUELTAS[q.cuelga.t]?.(q.cuelga, mat(q.cuelga.mat), comun, az); if (x) { const g = o.geometry.userData?.t; const P = o.geometry.attributes.position, n = P.count - 1; w.position.set(P.getX(n), P.getY(n), P.getZ(n)); w.add(x); o.add(w); if (x.userData.luz) luces.push({ o: x, ...x.userData.luz }); } }
      if (q.t === 'cuerno' && q.blando) { const s = new Muelle(0, 40, 4), h = new THREE.Group(); h.add(o); o = h; tics.push((t, m, dt) => { s.meta = Math.sin(t * 1.4 + l) * .04 * q.blando + comun.uViento.value.x * .5 * q.blando + m.nervio * .1; h.rotation.z = s.paso(dt); h.rotation.x = Math.sin(t * 1.1) * .05 * q.blando - comun.uViento.value.y * .4 * q.blando; }); }
      cose(o, p);
    };
    if (q.n > 1 && (q.reparte || !q.dir)) { const z = q.zona || {}, [a0, a1] = z.giro || [-3.14, 3.14], [e0, e1] = z.alza || [.2, 1.4]; for (let i = 0; i < q.n; i++) { const a = a0 + (a1 - a0) * (q.azar === false ? (i + .5) / q.n : az()), e = e0 + (e1 - e0) * (q.azar === false ? (i % 3) / 2 : az()); pon([Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], 1, .5 + .7 * az()); } }
    else for (const l of lados(q)) pon(refl(q.dir || [0, 1, 0], l), l);
  }

  // Troncos: una sola masa.
  let mTronco;
  if (f.tronco) { const T = f.tronco; mTronco = fundir(T.formas, mats, { celda: T.celda ?? .034 }); cuerpo.add(piel(mTronco, comun, {}, { ...T, hilo: hebra(T.hilo), infla: { u: infla, p: T.respira?.p || [0, -.5, .3], r: T.respira?.r || .55 } }), ...pelo(mTronco, comun, {}, T.pelo)); for (const q of f.piezas || []) anadir(q, { solido: mTronco.solido, centro: T.centro || [0, -.5, 0], cose: (o, p) => { o.position.copy(p); cuerpo.add(o); }, dentroDe: cuerpo }); }

  // Miembro blando de A a D: sirve de cuello, brazo, pata o tentáculo.
  const tubo = (r, largo, m, q = {}) => { const uB = { value: [V(), V(), V(), V()] }, u = { ...comun, uB, uLargo: { value: largo } }, R = [].concat(r), n = Math.max(2, R.length), at = t => R.length < 2 ? R[0] : R[Math.min(n - 1, Math.floor(t * (n - 1)))] + (R[Math.min(n - 1, Math.floor(t * (n - 1)) + 1)] - R[Math.min(n - 1, Math.floor(t * (n - 1)))]) * (t * (n - 1) % 1), F = [], N = Math.max(4, n * 2);
    for (let i = 0; i < N; i++) F.push({ t: 'hueso', a: [0, -largo * i / N, 0], b: [0, -largo * (i + 1) / N, 0], r: [at(i / N), at((i + 1) / N)], mat: m, k: i ? .02 : 0, ...(q.surcos && { surcos: q.surcos }) });
    const g = fundir(F, mats, { celda: Math.max(.018, Math.min(.034, Math.min(...R) * .4)) }); cuerpo.add(piel(g, u, { BRAZO: '' }, { brocado: q.brocado || 0, dibujo: q.dibujo || 0, hilo: hebra(q.hilo), fino: q.fino ?? f.fino ?? 0, humedo: (q.humedo || 0) * (mat(m).tej ? 0 : mat(m).tipo === 'cuero' ? .25 : 1) }), ...pelo(g, u, { BRAZO: '' }, q.pelo)); return { uB, largo }; };

  for (const c of f.cabezas) {
    const e = c.escala ?? 1, cuello = new THREE.Group(), cab = new THREE.Group(), B = { y: .5, z: 0, a: .28, curva: .1, max: .7, k: .05, ...c.boca }, uBoca = { value: new THREE.Vector4(B.y, B.z, 0, 0) }, uTajada = { value: new THREE.Vector3(B.a, B.curva, 9) }, u = { ...comun, uBoca, uTajada };
    cuello.scale.setScalar(e); cuello.position.set(...c.en); cuello.add(cab); cuerpo.add(cuello);
    // Primero se buscan los ojos en la forma lisa; luego se les abre la cuenca.
    const liso = fundirSolo(c.formas, mats), ray0 = rayoEn(liso), centro = c.centro || [0, .6, 0], ojos = [], huecos = [];
    for (const o of c.ojos || []) for (const l of lados(o)) { const d = V(...refl(o.dir, l)).normalize(), p = ray0(V(...centro).addScaledVector(d, 2.6).toArray(), d.clone().negate().toArray()); if (!p) continue; const r = o.r ?? .14; p.addScaledVector(d, -r * (o.hunde ?? .45)); ojos.push({ o, l, d, p, r }); const R = r * (o.cuenca ?? 1.16); huecos.push({ d: elipse(p.x, p.y, p.z, R, R, R), k: r * .7 }); if (o.cuenca > 1.4) { const q = p.clone().addScaledVector(d, r * .8); huecos.push({ d: elipse(q.x, q.y, q.z, R * .85, R * .85, R * .85), k: r * .7 }); } }
    const m = fundir(c.formas, mats, { boca: B, celda: c.celda, huecos, ojeras: c.ojeras && { alto: .011, n: 2.4, hasta: 3, ...c.ojeras }, sinPelo: [...ojos.map(o => [o.p.x, o.p.y, o.p.z, o.r]), ...(c.despeja ? ojos.flatMap(o => [.2, .42, .64].map(a => [o.p.x * .7, o.p.y + a, o.p.z + .06, .24])) : [])] });
    cab.add(piel(m, u, { BOCA: '' }, { ...c, hilo: hebra(c.hilo), foco: c.foco, infla: c.papo && { u: { value: 0 }, ...c.papo } }), ...pelo(m, u, { BOCA: '' }, c.pelo));
    const uPapo = cab.children[0].userData.u.uInfla, pegadas = [], pega = (o, p, lado) => { const g = new THREE.Group(); g.add(o); cab.add(g); pegadas.push({ g, p: V(p.x, p.y, p.z), lado }); return g; };
    const rayo = rayoEn(m.solido);
    // Lengua
    if (c.lengua) { const L = c.lengua, n = L.punta === 'doble', F = [{ t: 'bola', p: [0, 0, L.largo * .3], r: [L.ancho, .05, L.largo * .55], mat: '_l' }, { t: 'bola', p: [0, .03, L.largo * .8], r: [L.ancho * .72, .035, L.largo * .3], mat: '_l', k: .06, gira: [.25, 0, 0] }, { t: 'hueso', a: [0, .075, 0], b: [0, .085, L.largo], r: [.022, .014], hueco: true, k: .03 }]; if (n) F.push({ t: 'hueso', a: [0, 0, L.largo * .8], b: [L.ancho * .8, .02, L.largo * 1.25], r: [L.ancho * .45, .012], mat: '_l', espejo: true, k: .04 }); const o = piel(fundir(F, { _l: materia({ tipo: 'humeda', color: L.color ?? 0x7a2a34 }) }, { celda: .02 }), comun, {}, { humedo: 1 }), g = new THREE.Group(); o.position.y = .04; g.rotation.x = B.a; g.add(o); const w = new THREE.Group(); w.add(g); pega(w, V(0, B.y, B.z + .05), -1); }
    // Dientes: cada uno se planta en el labio, en el borde de la tajada.
    for (const D of [].concat(c.dientes || [])) { const s = D.abajo ? -1 : 1, n = D.n ?? 8, an = D.ancho ?? .4, md = mat(D.mat) , gs = [];
      for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) * 2 - 1 : 0, x = t * an, y0 = B.y + B.curva * x * x, dy = s * Math.sin(B.a), dz = Math.cos(B.a); let k = 1.5; while (k > .02 && m.solido(x, y0 + dy * k, B.z + dz * k) > 0) k -= .012; k -= D.mete ?? .06; if (k < .08) continue; const L = (D.largo ?? .12) * (.65 + .7 * az()) * (D.colmillos && Math.abs(Math.abs(t) - D.colmillos) < .8 / n ? 2.1 : 1), r = D.r ?? .022;
        const o = cuerno({ largo: L, r: r * (.8 + .4 * az()), curva: D.curva ?? .35, hacia: [0, -s * .6, D.muela ? 0 : -.5], punta: D.muela ? .75 : .06, aplasta: 1 }, V((az() - .5) * .25, -s, (D.fuera ?? .1)), md, comun, az); pega(o, V(x, y0 + dy * k, B.z + dz * k), s); } }
    // Ojos y párpados.
    const vivos = [];
    for (const { o, l, d, p, r } of ojos) {
      const g = new THREE.Group(), b = globo({ ...o, r }); g.add(b); const z = V(d.x * .5, d.y * .35 + (o.mira ?? 0), d.z * .5 + .6).normalize(); g.quaternion.setFromUnitVectors(V(0, 0, 1), z); if (o.brillo > .6) { const h = halo(o.iris, r * 5, Math.min(.5, o.brillo * .16)); h.position.z = r * 1.1; g.add(h); }
      const pv = []; if (o.parpado !== false) { const mp = o.parpado && mats[o.parpado] ? o.parpado : c.formas[0].mat, uP = { ...comun }, R = r * 1.17, half = s => { const E = elipse(0, 0, 0, R, R, R), F = fundirMedia(E, r * 1.03, s, r, mats[mp] || mat(), !!o.pestanas); return piel(F, uP, {}, { humedo: c.humedo || 0, fino: c.fino || 0, grano: 1.6 }); };
        for (const s of [1, -1]) { const h = new THREE.Group(), q = half(s); h.add(q); h.rotation.z = -l * (o.gesto ?? .12) * (s > 0 ? 1 : -.3); g.add(h); pv.push([q, s]); } }
      pega(g, p, 1); vivos.push({ b, g, pv, o, l, x: new Muelle(0, 160, 20), y: new Muelle(0, 160, 20), base: z });
    }
    for (const q of c.piezas || []) anadir(q, { solido: m.solido, centro, cose: (o, p) => { pega(o, p, q.abajo ? -1 : q.fijo ? 1 : undefined); if (q.t === 'jirones') return; }, dentroDe: cab });
    let nuca; if (c.cuello) nuca = { ...tubo(c.cuello.r ?? .15, c.cuello.largo ?? 1, c.cuello.mat || c.formas[0].mat, c.cuello), nace: V(...c.cuello.nace), comba: V(...(c.cuello.comba || [0, 0, 0])), sigue: c.cuello.baja ?? .25 };
    const eje = (v, k, c2) => new Muelle(v, k, c2);
    cabezas.push({ c, B, cuello, cab, uBoca, uPapo, pegadas, vivos, nuca, base: V(...c.en), gy: eje(0, 32, 9), gx: eje(0, 48, 10), gz: eje(0, 28, 7), px: eje(0, 18, 6), py: eje(0, 22, 7), boca: eje(0, 340, 28), golpe: 0, fase: az() * 9, parpadeo: 1 + az() * 4, cierra: 0, sx: 0, sy: 0, salta: 0 });
  }

  for (const q of f.miembros || []) for (const l of lados(q)) {
    const t = tubo(q.r ?? .1, q.largo ?? 1.1, q.mat, q), mano = new THREE.Group(), s = q.mano ?? 1, F = [], fin = q.fin || 'mano', mm = q.matMano || q.mat; cuerpo.add(mano);
    if (fin === 'mano') { const n = q.dedos ?? 4, L = (q.dedo ?? .3) * s, g = (q.grosor ?? .032) * s; F.push({ t: 'bola', p: [0, -.09 * s, 0], r: [.095 * s, .12 * s, .055 * s], mat: mm });
      for (let i = 0; i < n; i++) { const a = n > 1 ? i / (n - 1) * 2 - 1 : 0, x = a * .075 * s, k = 1 - Math.abs(a) * .18, p1 = [x, -.17 * s, .01], p2 = [x * 1.7, -.17 * s - L * .48 * k, .075 * s], p3 = [x * 2.1, -.17 * s - L * .9 * k, .02 * s + (q.garra ? .02 : .05) * s]; F.push({ t: 'hueso', a: p1, b: p2, r: [g * 1.05, g * .85], mat: mm, k: .035 }, { t: 'bola', p: p2, r: g * 1.18, mat: mm, k: .03 }, { t: 'hueso', a: p2, b: p3, r: [g * .85, g * .62], mat: mm, k: .02 }); if (q.garra) F.push({ t: 'hueso', a: p3, b: [p3[0] * 1.03, p3[1] - q.garra * s, p3[2] - .03 * s], r: [g * .62, .005], mat: q.matGarra || 'una', k: .004 }); }
      F.push({ t: 'hueso', a: [-l * .06 * s, -.07 * s, .02], b: [-l * .15 * s, -.17 * s, .08 * s], r: [g * 1.15, g * .9], mat: mm, k: .04 }, { t: 'hueso', a: [-l * .15 * s, -.17 * s, .08 * s], b: [-l * .15 * s, -.17 * s - L * .35, .11 * s], r: [g * .9, g * .6], mat: mm, k: .02 }); }
    else if (fin === 'pinza') F.push({ t: 'bola', p: [0, -.1 * s, 0], r: [.12 * s, .15 * s, .08 * s], mat: mm }, { t: 'hueso', a: [.07 * s, -.18 * s, 0], b: [.03 * s, -.46 * s, .02], r: [.06 * s, .01], mat: mm, k: .05 }, { t: 'hueso', a: [-.07 * s, -.18 * s, 0], b: [-.02 * s, -.4 * s, .02], r: [.045 * s, .01], mat: mm, k: .04 });
    else if (fin === 'pezuna') F.push({ t: 'copa', p: [0, -.08 * s, 0], r: [.12 * s, .08 * s], alto: .16 * s, mat: q.matGarra || 'una' });
    else if (fin === 'pincho') F.push({ t: 'hueso', a: [0, .02, 0], b: [0, -.3 * s, .03], r: [[].concat(q.r).at(-1) * 1.05, .006], mat: q.matGarra || mm });
    if (q.puno) F.push({ t: 'copa', p: [0, .0, 0], r: [q.puno * 1.25, q.puno * .75], alto: q.puno * 1.7, mat: q.matPuno || q.mat, k: 0, pliegues: { n: 9, alto: .015 } });
    if (F.length) mano.add(piel(fundir(F, mats, { celda: .013 * Math.max(.8, s) }), comun, {}, { humedo: q.humedo || 0, fino: q.fino ?? f.fino ?? 0, grano: 1.8 }));
    if (q.jirones) { const T = [], J = q.jirones; for (let i = 0; i < (J.n ?? 9); i++) { const a = i / (J.n ?? 9) * 6.28, R = (q.puno ?? .1) * .9; const A = V(Math.sin(a) * R, .02, Math.cos(a) * R), L = (J.largo ?? .35) * (.6 + .7 * az()); T.push({ a: A, m: A.clone().multiplyScalar(1.5).setY(-L * .4), b: A.clone().multiplyScalar(1.7).setY(-L), w: J.ancho ?? .12, c: J.colores[i % J.colores.length] }); } mano.add(jirones(T, comun, { ondea: .6 })); }
    let lleva; if (q.lleva && (l > 0 || !q.espejo || q.lleva.dos)) { lleva = new THREE.Group(); lleva.add(piel(fundir(q.lleva.formas, mats, { celda: q.lleva.celda }), comun, {}, {})); for (const p of q.lleva.piezas || []) { const x = SUELTAS[p.t]?.(p, mat(p.mat), comun, az); if (!x) continue; x.position.set(...p.en); lleva.add(x); if (x.userData.luz) luces.push({ o: x, ...x.userData.luz }); if (x.userData.llama) tics.push(t2 => { x.userData.llama.userData.t.value = t2; }); } cuerpo.add(lleva); }
    const eje = k => new Muelle(0, k, q.freno ?? 8), j = { q, l, ...t, mano, lleva, a: V(...refl(q.nace, l)), x: eje(60), y: eje(60), z: eje(60), codo: V(...refl(q.codo || [.3, -.2, 0], l)), fase: az() * 6 }, r = q.reposo; ['x', 'y', 'z'].forEach((k, i) => { j[k].x = j[k].meta = refl(r, l)[i]; }); miembros.push(j);
  }

  const m = { f, raiz, cuerpo, cabezas, miembros, luces, largo: comun.uLargoPelo, tono: comun.uTono, mirar: V(0, 1, 9), habla: 0, energia: 0, golpe: 0, bocaMano: null, nervio: 0, sube: new Muelle(1, 26, 7), bote: new Muelle(0, 90, 12), fase: az() * 9, y0: 0, turno: 0 };
  const X = V(), T = V(), Z = V(), P = V(), Q = V(), M = new THREE.Matrix4(), W = V(), iq = new THREE.Quaternion(); let vy = 0;
  const cose4 = (uB, A, D, codo, tira) => { const [a, b, c, d] = uB.value; a.copy(A); d.copy(D); b.lerpVectors(A, D, .33).add(codo); c.lerpVectors(A, D, .7).addScaledVector(codo, .75).add(tira); T.subVectors(d, c).normalize(); X.crossVectors(Q.set(0, .02, 1), T).normalize(); Z.crossVectors(T, X); M.makeBasis(X, T.clone().negate(), Z); };
  m.silaba = a => { m.golpe = a; };
  m.paso = (dt, t) => {
    dt = Math.min(dt, .05); const n = Math.max(1, Math.ceil(dt / .012)), h = dt / n, w = t + m.fase, hab = m.energia += ((m.habla ? 1 : 0) - m.energia) * Math.min(1, dt * 4); comun.uReloj.value = t;
    m.nervio += ((m.golpe > .8 ? .5 : 0) - m.nervio) * Math.min(1, dt * 6); infla.value = (Math.sin(w * 1.25) * .5 + .5) * .035 + hab * .012;
    for (let i = 0; i < n; i++) { m.bote.meta = m.golpe * .04 * hab + Math.sin(w * 1.25) * .012; m.bote.paso(h); m.sube.paso(h); }
    const y = m.y0 + m.bote.x - (1 - m.sube.x) * (f.hundir ?? 3.4); raiz.position.y = y; raiz.visible = m.sube.x > .03; cuerpo.rotation.y = Math.sin(w * .31) * .06; cuerpo.rotation.z = Math.sin(w * .53) * .02;
    raiz.updateMatrixWorld(); let sx = 0;
    cabezas.forEach((c, ci) => {
      const v = c.fase + t, mia = cabezas.length === 1 || Math.floor(m.turno) % cabezas.length === ci, g = mia ? m.golpe : 0; c.boca.meta = m.bocaMano ?? g;
      P.copy(m.mirar); cuerpo.worldToLocal(P).sub(c.cuello.position); P.y -= .7 * (c.c.escala ?? 1); const ay = Math.atan2(P.x, P.z), ax = -Math.atan2(P.y, Math.hypot(P.x, P.z));
      const vago = Math.sin(v * .29) * .2 + Math.sin(v * .71) * .08; c.gy.meta = lim(ay, -.7, .7) * .65 + vago * (1 - .5 * hab) + hab * Math.sin(v * 1.6) * .1 + (c.c.vuelve ?? 0); c.gx.meta = lim(ax, -.35, .35) * .55 + Math.sin(v * .61) * .04 - g * .1 + hab * .06 + (c.c.agacha ?? 0); c.gz.meta = Math.sin(v * .37 + 1) * .07 + hab * Math.sin(v * 1.2) * .08 + (c.c.ladeo ?? 0);
      const suelto = c.nuca ? 1 : .35; c.px.meta = (Math.sin(v * .33) * .1 + lim(ay, -.6, .6) * .12) * suelto; c.py.meta = (Math.sin(v * .47) * .05 + g * .05 * hab) * suelto;
      for (let i = 0; i < n; i++) for (const k of ['gy', 'gx', 'gz', 'px', 'py', 'boca']) c[k].paso(h);
      c.cuello.position.set(c.base.x + c.px.x, c.base.y + c.py.x, c.base.z + Math.cos(v * .33) * .04 * suelto); c.cuello.rotation.set(c.gx.x, c.gy.x, c.gz.x, 'YXZ'); sx += c.gy.v;
      const o = Math.max(.015, c.boca.x + (c.B.entre ?? .06)), B = c.B; c.uBoca.value.z = -B.a + .012 + o * B.max * .4; c.uBoca.value.w = -B.a + .012 + o * B.max * .9; c.uPapo.value = c.c.papo ? (Math.sin(v * 1.6) * .5 + .5) * (c.c.papo.alto ?? .06) * .5 + g * (c.c.papo.alto ?? .06) : 0;
      for (const q of c.pegadas) { const p = q.p, y1 = B.y + B.curva * p.x * p.x, a = Math.atan2(p.y - y1, p.z - B.z), s = q.lado ?? Math.sign(a) * (1 - suave(1.3, 2.9, Math.abs(a))), k = s * (s > 0 ? c.uBoca.value.z : c.uBoca.value.w), dz = p.z - B.z, dy = p.y - y1, C = Math.cos(k), S = Math.sin(k); q.g.position.set(p.x, y1 + dz * S + dy * C, B.z + dz * C - dy * S); q.g.rotation.x = -k; }
      // Mirada a saltos y parpadeo.
      if (t > c.salta) { c.salta = t + .5 + Math.random() * 2.2; c.sx = (Math.random() - .5) * .35; c.sy = (Math.random() - .5) * .18; }
      if (t > c.parpadeo) { c.parpadeo = t + 2 + Math.random() * 5; c.cierra = 1; } c.cierra = Math.max(0, c.cierra - dt * 3.4); const ci2 = m.ojosMano ?? Math.sin(Math.min(1, c.cierra) * Math.PI);
      for (const e of c.vivos) { const q = e.o; e.x.meta = lim(ay - c.gy.x, -.5, .5) * .8 + c.sx; e.y.meta = lim(ax - c.gx.x, -.35, .35) * .7 + c.sy; for (let i = 0; i < n; i++) { e.x.paso(h); e.y.paso(h); } e.b.rotation.set(e.y.x - Math.asin(e.base.y) * -.8, e.x.x - Math.atan2(e.base.x, e.base.z) * .8, 0, 'YXZ'); const ab = q.abre ?? .55; for (const [p, s] of e.pv) p.rotation.x = s > 0 ? -ab + (ab + .22) * ci2 + e.y.x * .4 : (q.abreBajo ?? ab * .75) + (.2 - (q.abreBajo ?? ab * .75)) * ci2 + e.y.x * .15; }
      if (c.nuca) { W.set(0, 1, 0).applyEuler(c.cuello.rotation); P.copy(c.cuello.position).addScaledVector(W, (c.c.cuello.mete ?? .1)); cose4(c.nuca.uB, c.nuca.nace, P, c.nuca.comba, W.multiplyScalar(-c.nuca.sigue)); }
    });
    comun.uViento.value.lerp(T.set(-sx * .1, -(y - vy) / Math.max(dt, .004) * .14, Math.sin(t * .6) * .06).clampScalar(-.5, .5), Math.min(1, dt * 7)); vy = y;
    for (const j of miembros) { const r = refl(j.q.reposo, j.l), a = j.q.apoya ? 0 : ((Math.sin(w * .43) > 0 ? 1 : -1) === j.l ? hab : hab * .15) * (j.q.gesto ?? 1), v = w + j.fase; j.x.meta = r[0] + a * j.l * (.08 + .08 * Math.sin(v * 2.1)) + (j.q.apoya ? 0 : Math.sin(v * .7) * .02); j.y.meta = r[1] + a * (.22 + .12 * Math.sin(v * 2.7)) + (j.q.apoya ? -m.bote.x : Math.sin(v * .9) * .02); j.z.meta = r[2] + a * .12;
      for (let i = 0; i < n; i++) { j.x.paso(h); j.y.paso(h); j.z.paso(h); } P.set(j.x.x, j.y.x, j.z.x); const d = P.distanceTo(j.a); if (d > j.largo) P.sub(j.a).setLength(j.largo).add(j.a);
      if (j.q.fin === 'tentaculo') { Q.set(Math.sin(v * 1.1) * .12, Math.cos(v * .8) * .08, Math.sin(v * .9) * .1); cose4(j.uB, j.a, P, j.codo, Q.clone()); } else cose4(j.uB, j.a, P, j.codo, Q.set(0, j.q.cae ?? .1, -.04).clone());
      if (j.q.palma) { M.makeBasis(X.set(1, 0, 0), T.set(0, Math.cos(j.q.palma), -Math.sin(j.q.palma)), Z.set(0, Math.sin(j.q.palma), Math.cos(j.q.palma))); } j.mano.quaternion.setFromRotationMatrix(M); j.mano.position.copy(P);
      if (j.lleva) { j.lleva.position.copy(j.mano.localToWorld(Q.set(0, -.17 * (j.q.mano ?? 1), .07 * (j.q.mano ?? 1)))); cuerpo.worldToLocal(j.lleva.position); if (0) iq; j.lleva.position.copy(Q.set(0, -.17 * (j.q.mano ?? 1), .07 * (j.q.mano ?? 1)).applyQuaternion(j.mano.quaternion).add(P)); j.lleva.rotation.z = -j.l * (j.q.lleva.ladea ?? .06) + (j.x.x - r[0]) * .4; j.lleva.rotation.x = j.q.lleva.inclina ?? 0; } }
    for (const k of tics) k(t, m, dt);
  };
  // Hasta dónde llega, para encuadrarla.
  m.paso(.001, 0); m.boca0 = 0; raiz.updateMatrixWorld(true); const cj = new THREE.Box3(), c1 = new THREE.Box3(); for (const c of cabezas) c.cab.traverse(o => { if (o.isMesh && !o.geometry.isInstancedBufferGeometry && !o.isInstancedMesh && o.geometry.attributes.position.count > 30) { o.geometry.computeBoundingBox(); cj.union(c1.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } });
  m.alcance = { arriba: cj.max.y - raiz.position.y, lado: Math.max(cj.max.x, -cj.min.x) };
  return m;
}
// Distancia a la forma sin malla: sirve para buscar dónde van los ojos.
import { bultos } from '../engine/formas.js';
function fundirSolo(L, mats) { return bultos(L); }
function fundirMedia(E, r2, s, r, mt) { // media cáscara: un párpado
  const hueco = elipse(0, 0, 0, r2, r2, r2), k = r * .12, smax = (a, b) => { const q = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + q * q * k / 4; };
  return mediaCascara((x, y, z) => smax(smax(E(x, y, z), -hueco(x, y, z)), -s * y), r * 1.2, r / 9, mt);
}
import { mediaCascara } from '../engine/formas.js';

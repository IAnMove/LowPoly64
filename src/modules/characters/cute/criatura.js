// Monta cualquier marioneta a partir de datos: cuerpo, cabezas, miembros y piezas en el número y sitio que diga la ficha. El suelo está en y = 0.
import * as THREE from 'three';
import { dado, elipse } from '../engine/malla.js';
import { fundir, materia, vestida, bultos, centroDe, numCol } from './formas.js';
import { tejer } from './telas.js';
import { ojo, bordado, boquita, hilo, halo } from './cara.js';

const V = (...a) => new THREE.Vector3(...a), lim = (v, a, b) => Math.max(a, Math.min(b, v)), suave = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
class Muelle { constructor(v = 0, k = 120, c = 12) { this.x = this.meta = v; this.v = 0; this.k = k; this.c = c; } paso(dt) { this.v += ((this.meta - this.x) * this.k - this.v * this.c) * dt; this.x += this.v * dt; return this.x; } }
const lados = q => q.espejo ? [1, -1] : [1], refl = (a, l) => [a[0] * l, a[1], a[2]], BORDADOS = ['feliz', 'dormido', 'equis', 'raya'];

export function crear(f) {
  const az = dado(f.semilla ?? 5), raiz = new THREE.Group(), cuerpo = new THREE.Group(); raiz.add(cuerpo);
  const comun = { uLargoPelo: { value: 1 }, uTono: { value: 0 }, uViento: { value: V() }, uReloj: { value: 0 } }, mats = {}; for (const k in f.materias) mats[k] = materia(f.materias[k]);
  const mat = k => mats[k] || Object.values(mats)[0], luces = [], tics = [], cabezas = [], miembros = [], infla = { value: 0 };
  const rayoEn = solido => (o, d) => { const p = V(...o), w = V(...d).normalize(); for (let i = 0; i < 140; i++) { const s = solido(p.x, p.y, p.z); if (s < .0025) return p; p.addScaledVector(w, Math.min(.1, s * .75)); if (s > 3) return null; } return null; };
  const mancha = (L, rayo, C) => [].concat(L || []).flatMap(q => lados(q).map(l => { const d = V(...refl(q.dir || [.6, -.05, .75], l)).normalize(), p = q.en ? V(...refl(q.en, l)) : rayo(C.clone().addScaledVector(d, 2.4).toArray(), d.clone().negate().toArray()); return p && { p: p.toArray(), r: q.r ?? .1, c: q.color ?? 0xff8f9e, f: q.fuerza ?? .7 }; })).filter(Boolean);

  // Cose una pieza a una superficie: "dir" dice hacia dónde, y la pieza se posa donde toca.
  function anadir(q, { solido, centro, cose, libre = [] }) {
    const rayo = rayoEn(solido), C = V(...(q.centro || centro)); let malla;
    const pon = (dir, l, k = 1, giro = 0) => {
      const d = V(...dir).normalize(), p = q.en ? V(...refl(q.en, l)) : rayo(C.clone().addScaledVector(d, 2.6).toArray(), d.clone().negate().toArray()); if (!p) return;
      // Lo que se esparce por la cabeza deja libres los ojos y la boca.
      if (q.suelta && q.n > 1 && libre.some(([a, r]) => Math.hypot(p.x - a[0], p.y - a[1]) < r && p.z > 0)) return;
      const g = new THREE.Group(), o = new THREE.Group(); g.add(o); let x;
      if (q.t === 'hilo') { const c = q.puntos.map(P => P.map((a, i) => i === 0 ? a * l : a)); x = hilo([c], q.color ?? 0x4a2430, q.r ?? .01); }
      else { malla ||= fundir(q.formas, mats, { celda: q.celda }); if (l < 0) { const m = { ...malla }; x = tejer(m, comun, {}, q); x.scale.x = -1; } else x = tejer(malla, comun, {}, q); }
      if (q.brillo) { const h = halo(q.luz ?? 0xffe0a0, q.brillo, .35); x.add(h); luces.push({ o: h, c: q.luz ?? 0xffe0a0, f: q.brillo, y: 0 }); }
      o.add(x);
      // Un sombrero o una corona baja hasta que su aro apoya, en vez de quedarse en la punta.
      if (q.aro && q.posa === 'pie' && !q.en && !(q.n > 1) && d.y > .9) { const s = q.escala ?? 1, D = bultos(q.formas); let R = 0; for (let x = 0; x < 1.2; x += .02) if (D(x, .09, 0) < 0) R = x; const t = R * s > .14 && rayo([p.x + R * s * .82, p.y + 1, p.z], [0, -1, 0]); if (t) p.y = Math.max(p.y - .17, Math.min(p.y, t.y)); }
      if (q.posa) { const e = .004, n = V(solido(p.x + e, p.y, p.z) - solido(p.x - e, p.y, p.z), solido(p.x, p.y + e, p.z) - solido(p.x, p.y - e, p.z), solido(p.x, p.y, p.z + e) - solido(p.x, p.y, p.z - e)).normalize(); o.quaternion.setFromUnitVectors(q.posa === 'pie' ? V(0, 1, 0) : V(0, 0, 1), n); if (q.gira) o.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(q.gira[0], q.gira[1] * l, q.gira[2] * l + giro, 'YXZ'))); else if (giro) o.rotateZ(giro); }
      else if (q.gira) o.rotation.set(q.gira[0], q.gira[1] * l, q.gira[2] * l, 'YXZ');
      o.scale.setScalar(k * (q.escala ?? 1)); if (q.sube) p.y += q.sube; if (q.hunde) p.addScaledVector(d, -q.hunde);
      if (q.blando) { const s = new Muelle(0, 60, 5), s2 = new Muelle(0, 50, 4.5), fz = az() * 6; tics.push((t, m, dt) => { s.meta = comun.uViento.value.x * .9 * q.blando + Math.sin(t * 1.3 + fz) * .03 * q.blando; s2.meta = -comun.uViento.value.y * 1.3 * q.blando * l; g.rotation.z = s.paso(dt) + s2.paso(dt); g.rotation.x = Math.sin(t * 1.1 + fz) * .025 * q.blando; }); }
      if (q.bate) { const fz = l > 0 ? 0 : .15; tics.push((t, m) => { g.rotation.y = l * q.bate * (Math.sin(t * 1.7 + fz) * .35 + (.25 + m.aleteo) * Math.sin(t * (14 + m.aleteo * 6) + fz) * (m.aleteo > .05 ? 1 : Math.max(0, Math.sin(t * .6)) ** 6)); }); }
      cose(g, p);
    };
    if (q.n > 1) { const z = q.zona || {}, [a0, a1] = z.giro || [-3.14, 3.14], [e0, e1] = z.alza || [-.2, 1.3]; for (let i = 0; i < q.n; i++) { const t = (i + .5) / q.n, y = Math.sin(e0) + (Math.sin(e1) - Math.sin(e0)) * ((i * (z.parejo ? .5698 : .618) + .3) % 1), a = z.fila ? a0 + (a1 - a0) * t : a0 + (a1 - a0) * ((i * .7549 + az() * .12) % 1), Y = z.fila ? Math.sin((e0 + e1) / 2) : y, h = Math.sqrt(Math.max(0, 1 - Y * Y)); pon([Math.sin(a) * h * (q.ambos && i & 1 ? -1 : 1), Y, Math.cos(a) * h], 1, z.fila ? 1 : .8 + .4 * az(), q.posa && !z.fila ? az() * 6.28 : 0); } }
    else for (const l of lados(q)) pon(refl(q.dir || [0, 1, 0], l), l);
  }

  if (f.tronco) { const T = f.tronco, liso = bultos(T.formas), C = V(...(T.centro || centroDe(T.formas[0]))), m = fundir(T.formas, mats, { celda: T.celda, rubor: mancha(T.rubor, rayoEn(liso), C) }), p0 = C.toArray(); p0[2] += .3;
    cuerpo.add(tejer(m, comun, {}, { infla: { u: infla, p: p0, r: .4 } })); for (const q of f.piezas || []) anadir(q, { solido: m.solido, centro: C.toArray(), cose: (o, p) => { o.position.copy(p); cuerpo.add(o); } }); }

  // Miembro blando: sirve de cuello, brazo, pata, cola o tentáculo.
  const tubo = (r, largo, m, q = {}) => { const uB = { value: [V(), V(), V(), V()] }, u = { ...comun, uB, uLargo: { value: largo } }, R = [].concat(r), at = t => { if (R.length < 2) return R[0]; const k = t * (R.length - 1), i = Math.min(R.length - 2, Math.floor(k)); return R[i] + (R[i + 1] - R[i]) * (k - i); }, F = [], N = R.length < 3 && (R.length < 2 || Math.abs(R[0] - R[1]) < .02) ? 1 : Math.max(3, R.length * 2);
    const M = q.matPunta ? N : 1; for (let i = 0; i < Math.max(N, M); i++) { const n = Math.max(N, M); F.push({ t: 'hueso', a: [0, -largo * i / n, 0], b: [0, -largo * (i + 1) / n, 0], r: [at(i / n), at((i + 1) / n)], mat: q.matPunta && i >= n * .65 ? q.matPunta : m, k: i ? .012 : 0 }); }
    const g = fundir(F, mats, { celda: lim(Math.min(...R) * .22, .01, .02) }); for (let i = 0; i < g.loc.length / 3; i++) { g.loc[i * 3] = g.pos[i * 3]; g.loc[i * 3 + 1] = g.pos[i * 3 + 1] + largo / 2; g.loc[i * 3 + 2] = -g.pos[i * 3 + 2]; g.rh[i * 3] = R.reduce((a, b) => a + b) / R.length; g.rh[i * 3 + 1] = largo / 2; }
    cuerpo.add(tejer(g, u, { BRAZO: '' }, {})); return { uB, largo }; };

  for (const c of f.cabezas) {
    const e = c.escala ?? 1, cuello = new THREE.Group(), cab = new THREE.Group(), gr = c.boca?.forma === 'bocaza', B = { y: .4, z: 0, a: .12, curva: .3, max: .7, k: .04, ...(gr && c.boca) }; if (!gr) { B.a = 0; B.max = 0; }
    const uBoca = { value: new THREE.Vector4(B.y, B.z, 0, 0) }, uTajada = { value: new THREE.Vector3(Math.max(B.a, .01), B.curva, 9) }, u = { ...comun, uBoca, uTajada }, defs = gr ? { BOCA: '' } : {};
    cuello.scale.setScalar(e); cuello.position.set(...c.en); cuello.add(cab); cuerpo.add(cuello);
    const liso = bultos(c.formas), ray0 = rayoEn(liso), C = V(...(c.centro || centroDe(c.formas[0]))), ojos = [], huecos = [];
    for (const o of c.ojos || []) for (const l of lados(o)) { const d = V(...refl(o.dir || [.42, 0, .85], l)).normalize(), p = ray0(C.clone().addScaledVector(d, 2.4).toArray(), d.clone().negate().toArray()); if (!p) continue; const r = o.r ?? .1, bo = BORDADOS.includes(o.tipo), n = V(d.x * .65, d.y * .45, d.z * .5 + .6).normalize(); p.addScaledVector(d, bo ? .012 : -r * (o.hunde ?? .28)); ojos.push({ o, l, d, n, p, r, bo }); if (!bo && o.cuenca !== 0) huecos.push({ d: elipse(p.x, p.y, p.z, r * 1.16, r * 1.16 * (o.alto ?? 1.12), r * .96), k: r * .35 }); }
    const m = fundir(c.formas, mats, { boca: gr ? B : undefined, celda: c.celda, huecos, rubor: mancha(c.rubor, ray0, C), sinPelo: ojos.map(o => [o.p.x, o.p.y, o.p.z, o.r * (o.bo ? .6 : 1)]).concat(c.boca && !gr ? [[c.boca.x ?? 0, c.boca.y ?? .3, (ray0([c.boca.x ?? 0, c.boca.y ?? .3, 2.5], [0, 0, -1])?.z ?? .4), (c.boca.ancho ?? .13) * 1.02, 1]] : []) });
    cab.add(tejer(m, u, defs, { dentro: numCol(c.boca?.dentro ?? 0x8c2f45) }));
    const pegadas = [], pega = (o, p, lado) => { const g = new THREE.Group(); g.add(o); cab.add(g); pegadas.push({ g, p: V(p.x, p.y, p.z), lado }); return g; }, rayo = rayoEn(m.solido); let bq;
    if (c.boca && !gr) { bq = boquita(c.boca, rayo, comun); cab.add(bq); }
    if (gr) { const L = { largo: .3, ancho: .17, color: 0xff8296, ...c.boca.lengua }, o = tejer(fundir([{ t: 'bola', p: [0, .02, L.largo * .45], r: [L.ancho, .05, L.largo * .6], mat: 'l' }, { t: 'hueso', a: [0, .085, .02], b: [0, .085, L.largo * .8], r: .018, hueco: true, k: .03 }], { l: materia({ tipo: 'fieltro', color: L.color }) }), comun), w = new THREE.Group(); o.rotation.x = B.a; w.add(o); pega(w, V(0, B.y, B.z + .05), -1);
      for (let i = 0, n = c.boca.dientes ?? 0; i < n; i++) { const x = n > 1 ? (i / (n - 1) * 2 - 1) * .055 * n * .5 : 0, y0 = B.y + B.curva * x * x; let k = 1.4; while (k > .05 && m.solido(x, y0 + Math.sin(B.a) * k, B.z + Math.cos(B.a) * k) > 0) k -= .012; k -= .05; pega(tejer(fundir([{ t: 'caja', p: [0, -.02, 0], r: [.034, .045, .016], redondo: .014, mat: 'd' }], { d: materia({ tipo: 'fieltro', color: 0xfffaf0 }) }), comun), V(x, y0 + Math.sin(B.a) * k, B.z + Math.cos(B.a) * k), 1); } }
    const vivos = [];
    for (const { o, l, d, n, p, r, bo } of ojos) {
      const g = new THREE.Group(); g.quaternion.setFromUnitVectors(V(0, 0, 1), n); const alto = o.alto ?? 1.12, pv = []; let b, cierre, sueno;
      if (bo) { b = bordado(o.tipo, r, o.color, o.grueso); g.add(b); }
      else {
        const G = new THREE.Group(); G.scale.set(1, alto, .8); g.add(G); b = ojo({ ...o, r }); G.add(b); cierre = bordado('feliz', r * .85, o.hilo ?? 0x4a2a38, r * .12); sueno = bordado('dormido', r * .8, o.hilo ?? 0x4a2a38, r * .1); cierre.position.set(0, -r * .1, r * .84); sueno.position.set(0, r * .1, r * .84); cierre.visible = sueno.visible = false; g.add(cierre, sueno);
        if (o.parpado !== false) { const mp = mats[o.parpado] || mat(c.formas[0].mat), R = r * 1.1, k = r * .1, smax = (a, b) => { const q = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + q * q * k / 4; }, E = elipse(0, 0, 0, R, R, R), mt = { ...mp, nap: 0, hebra: undefined };
          for (const s of [1, -1]) { const q = tejer(vestida((x, y, z) => smax(E(x, y, z), -s * y), R * 1.1, r / 9, mt, .96), comun), h = new THREE.Group(); h.add(q); h.rotation.z = -l * (o.gesto ?? 0) * (s > 0 ? 1 : -.2); G.add(h); pv.push([q, s]);
            if (s > 0 && o.pestanas) q.add(hilo(Array.from({ length: o.pestanas }, (_, i) => { const a = l * (.55 + i * .32), P = V(Math.sin(a) * R, .0, Math.cos(a) * R); return [P.toArray(), P.clone().multiplyScalar(1.16).setY(.03 * r / .1).toArray(), P.clone().multiplyScalar(1.3).setY(.075 * r / .1).toArray()]; }), o.hilo ?? 0x4a2a38, r * .055)); } }
        if (o.brillo > .4) { const h = halo(o.iris, r * 5, .3); h.position.z = r; g.add(h); }
      }
      pega(g, p, 1); vivos.push({ b, g, pv, o, l, bo, cierre, sueno, x: new Muelle(0, 170, 20), y: new Muelle(0, 170, 20), base: n });
    }
    for (const q of c.piezas || []) anadir(q, { solido: m.solido, centro: C.toArray(), libre: [...ojos.map(o => [o.p.toArray(), o.r * 2.1]), ...(c.boca ? [[[c.boca.x ?? 0, c.boca.y ?? .3], (c.boca.ancho ?? .13) * 1.7]] : [])], cose: (o, p) => pega(o, p, q.abajo ? -1 : q.fijo ? 1 : undefined) });
    let nuca; if (c.cuello) nuca = { ...tubo(c.cuello.r ?? .12, c.cuello.largo ?? .6, c.cuello.mat || c.formas[0].mat, c.cuello), nace: V(...c.cuello.nace), comba: V(...(c.cuello.comba || [0, 0, 0])) };
    const eje = (v, k, c2) => new Muelle(v, k, c2);
    cabezas.push({ c, B, cuello, cab, uBoca, pegadas, vivos, nuca, bq, base: V(...c.en), gy: eje(0, 36, 9), gx: eje(0, 52, 10), gz: eje(0, 30, 7), px: eje(0, 20, 6), py: eje(0, 60, 9), boca: eje(0, 340, 28), fase: az() * 9, parpadeo: 1 + az() * 4, cierra: 0, sx: 0, sy: 0, salta: 0 });
  }

  for (const q of f.miembros || []) for (const l of lados(q)) {
    const R0 = [].concat(q.r ?? .09), rf = R0.at(-1), t = tubo(R0, q.largo ?? .45, q.mat, q), mano = new THREE.Group(), s = (q.mano ?? 1) * Math.max(rf, .05) * 11, F = [], fin = q.fin || 'manopla', mm = q.matMano || q.mat, mp = q.matPalma; cuerpo.add(mano); if (q.asoma) mano.userData.armEnd = .2 + rf * 2;
    if (fin === 'manopla') F.push({ t: 'bola', p: [0, -.05 * s, 0], r: [.105 * s, .115 * s, .09 * s], mat: mm }, { t: 'bola', p: [-l * .09 * s, -.02 * s, .035 * s], r: [.042 * s, .06 * s, .042 * s], mat: mm, k: .04 * s });
    else if (fin === 'dedos') { F.push({ t: 'bola', p: [0, -.04 * s, 0], r: [.09 * s, .09 * s, .065 * s], mat: mm }); const n = q.dedos ?? 3; for (let i = 0; i < n; i++) { const a = n > 1 ? (i / (n - 1) * 2 - 1) * .75 : 0; F.push({ t: 'hueso', a: [Math.sin(a) * .06 * s, -.07 * s, 0], b: [Math.sin(a) * .15 * s, -.05 * s - Math.cos(a) * .12 * s, .02 * s], r: [.038 * s, .042 * s], mat: mm, k: .03 * s }); } }
    else if (fin === 'pie') { F.push({ t: 'bola', p: [0, -.01 * s, .045 * s], r: [.11 * s, .085 * s, .15 * s], mat: mm }); if (mp) F.push({ t: 'silueta', fig: 'huella', p: [0, .005 * s, .185 * s], r: .075 * s, grosor: .02 * s, mat: mp, k: 0, gira: [-.15, 0, 0] }); }
    else if (fin === 'pezuna') F.push({ t: 'copa', p: [0, -.035 * s, 0], r: [.1 * s, .09 * s], alto: .1 * s, redondo: .03 * s, mat: mp || mm }, { t: 'caja', p: [0, -.04 * s, .1 * s], r: [.008 * s, .06 * s, .04 * s], redondo: .004, hueco: true, k: .015 * s });
    else if (fin === 'pompon') F.push({ t: 'bola', p: [0, -.03 * s, 0], r: .12 * s, mat: mp || mm });
    else if (fin === 'aleta') F.push({ t: 'silueta', fig: 'gota', p: [0, -.06 * s, 0], r: .16 * s, grosor: .045 * s, gira: [0, 0, 0], mat: mm });
    else if (fin === 'pez') F.push({ t: 'bola', p: [0, -.02 * s, 0], r: [.07 * s, .08 * s, .045 * s], mat: mm }, ...[1, -1].map(i => ({ t: 'bola', p: [i * .13 * s, -.12 * s, 0], r: [.19 * s, .075 * s, .035 * s], gira: [0, 0, -i * .6], mat: mm, k: .05 * s })));
    else if (FIN[fin]) F.push({ t: 'silueta', fig: fin, p: [0, -.08 * s, 0], r: .14 * s, grosor: .05 * s, mat: mp || mm });
    if (mp && (fin === 'manopla' || fin === 'dedos')) F.push({ t: 'silueta', fig: 'corazon', p: [0, -.05 * s, .078 * s], r: .045 * s, grosor: .018 * s, gira: [0, 0, 3.14], mat: mp, k: 0 });
    if (q.puno) F.push({ t: 'anillo', p: [0, .02 * s, 0], R: rf * .95, r: rf * .38, mat: q.puno, k: 0 });
    if (F.length) mano.add(tejer(fundir(F, mats, { celda: lim(.0095 * s, .006, .014) }), comun));
    let lleva; if (q.lleva && l === (q.lleva.lado ?? 1)) { lleva = new THREE.Group(); const L = q.lleva, x = tejer(fundir(L.formas, mats, { celda: L.celda }), comun); x.scale.setScalar(L.escala ?? 1); if (L.gira) x.rotation.set(...L.gira); lleva.add(x); if (L.brillo) { const h = halo(L.luz ?? 0xffe0a0, L.brillo, .4); h.position.set(...(L.foco || [0, .3, 0])); x.add(h); luces.push({ o: h, c: L.luz ?? 0xffe0a0, f: L.brillo, y: 0 }); } const X = L.formas.flatMap(f => { const p = f.p ?? [0, 0, 0], r = Math.max(...[].concat(f.r ?? .1), f.R ?? 0); return (f.a ? [f.a, f.b] : [p]).flatMap(v => [v[0] - r, v[0] + r]); }), fin = new THREE.Object3D(), k = L.escala ?? 1; fin.position.x = (Math.max(...X) + Math.min(...X)) / 2 * k; fin.userData.armEnd = (Math.max(...X) - Math.min(...X)) / 2 * k; lleva.add(fin); cuerpo.add(lleva); }
    const eje = k => new Muelle(0, k, q.freno ?? 8), rep = q.reposo || (q.apoya ? [q.nace[0] * 1.1, .07, q.nace[2] + .1] : [q.nace[0] + .2, q.nace[1] - .25, q.nace[2] + .15]), j = { q, l, rep, ...t, mano, lleva, s, a: V(...refl(q.nace, l)), x: eje(70), y: eje(70), z: eje(70), codo: V(...refl(q.codo || (q.apoya ? [.02, 0, .03] : [.05, -.05, 0]), l)), fase: az() * 6, i: miembros.length }; ['x', 'y', 'z'].forEach((k, i) => { j[k].x = j[k].meta = refl(rep, l)[i]; }); miembros.push(j);
  }

  const m = { f, raiz, cuerpo, cabezas, miembros, luces, largo: comun.uLargoPelo, tono: comun.uTono, mirar: V(0, 1, 9), habla: 0, energia: 0, golpe: 0, bocaMano: null, ojosMano: null, alegria: 0, nervio: 0, aleteo: 0, sube: new Muelle(1, 26, 7), bote: new Muelle(0, 90, 11), estira: new Muelle(0, 170, 9), alto: 0, fase: az() * 9, y0: 0, turno: 0, gesto: null };
  const X = V(), T = V(), Z = V(), P = V(), Q = V(), M = new THREE.Matrix4(), W = V(); let vy = 0, vx = 0, vh = 0, rie = 0;
  const cose4 = (uB, A, D, codo, tira) => { const [a, b, c, d] = uB.value; a.copy(A); d.copy(D); b.lerpVectors(A, D, .33).add(codo); c.lerpVectors(A, D, .7).addScaledVector(codo, .75).add(tira); T.subVectors(d, c).normalize(); X.crossVectors(Q.set(0, .02, 1), T).normalize(); Z.crossVectors(T, X); M.makeBasis(X, T.clone().negate(), Z); };
  m.silaba = a => { m.golpe = a; };
  // Gestos para vídeo: saltar, saludar, bailar, reir, dormir, asentir, negar.
  m.hacer = (tipo, dura) => { m.gesto = tipo ? { tipo, t0: null, dura: dura ?? { saltar: 1.5, saludar: 2.6, bailar: 6, reir: 2.6, dormir: 7, asentir: 1.6, negar: 1.8 }[tipo] ?? 2 } : null; };
  m.paso = (dt, t) => {
    dt = Math.min(dt, .05); const n = Math.max(1, Math.ceil(dt / .012)), h = dt / n, w = t + m.fase, hab = m.energia += ((m.habla ? 1 : 0) - m.energia) * Math.min(1, dt * 4); comun.uReloj.value = t; let G = m.gesto, g = {}, gt = 0;
    if (G) { G.t0 ??= t; gt = t - G.t0; if (gt > G.dura) { m.gesto = G = null; } else g[G.tipo] = Math.min(1, gt * 5, (G.dura - gt) * 4); }
    const flota = f.flota ?? 0, dorm = g.dormir || 0, baila = g.bailar || 0; let salto = 0, aplasta = 0; if (g.saltar) { const c = gt % .75; if (c < .16) aplasta = -.16 * Math.sin(c / .16 * Math.PI / 2); else if (c < .6) { const k = (c - .16) / .44; salto = 4 * k * (1 - k) * .42; aplasta = .1 * (1 - k); } else aplasta = -.13; }
    m.aleteo += ((salto > .02 || g.reir ? 1 : hab * .25) - m.aleteo) * Math.min(1, dt * 8); infla.value = (Math.sin(w * (dorm ? 1.1 : 1.9)) * .5 + .5) * (.016 + dorm * .025) + hab * .004;
    for (let i = 0; i < n; i++) { m.bote.meta = m.golpe * .022 * hab + Math.sin(w * 1.9) * .006 + baila * Math.abs(Math.sin(gt * 6.3)) * .05 + (g.reir || 0) * Math.abs(Math.sin(gt * 13)) * .025; m.bote.paso(h); m.sube.paso(h); m.estira.meta = aplasta + m.golpe * .025 * hab + baila * (Math.abs(Math.sin(gt * 6.3)) - .5) * .07 - dorm * .04; m.estira.paso(h); }
    m.alto = salto + flota * (1 + .22 * Math.sin(w * 1.4)); const y = m.y0 + m.alto - (1 - m.sube.x) * (f.hundir ?? 3); raiz.position.y = y; raiz.visible = m.sube.x > .03; const es = lim(m.estira.x, -.3, .3); cuerpo.scale.set(1 - es * .5, 1 + es, 1 - es * .5); cuerpo.position.y = 0; const bal = baila * Math.sin(gt * 6.3 + .4) * .11; cuerpo.rotation.set(0, Math.sin(w * .31) * .05 + baila * Math.sin(gt * 3.15) * .3, Math.sin(w * .53) * .012 + bal + (flota ? Math.sin(w * .9) * .04 : 0));
    rie += (Math.max(m.alegria, g.reir || 0, g.saltar ? .9 : 0) - rie) * Math.min(1, dt * 10); raiz.updateMatrixWorld(); let sx = 0;
    cabezas.forEach((c, ci) => {
      const v = c.fase + t, mia = cabezas.length === 1 || Math.floor(m.turno) % cabezas.length === ci, go = mia ? m.golpe : 0, q0 = c.c.quieta ? .3 : 1; c.boca.meta = m.bocaMano ?? Math.max(go, (g.reir || 0) * (.55 + .3 * Math.sin(gt * 13)), g.saltar ? .5 : 0, dorm * .18 * (1 + Math.sin(w * 1.1)));
      P.copy(m.mirar); cuerpo.worldToLocal(P).sub(c.cuello.position); P.y -= .5 * (c.c.escala ?? 1); const ay = Math.atan2(P.x, P.z), ax = -Math.atan2(P.y, Math.hypot(P.x, P.z)), des = 1 - dorm;
      c.gy.meta = ((lim(ay, -.7, .7) * .55 + Math.sin(v * .33) * .12 + Math.sin(v * .71) * .05) * des + (g.negar || 0) * Math.sin(gt * 11) * .4 + hab * Math.sin(v * 1.6) * .08) * q0 + (c.c.vuelve ?? 0); c.gx.meta = ((lim(ax, -.35, .35) * .5 + Math.sin(v * .61) * .035) * des - go * .07 + hab * .03 + dorm * (.26 + .04 * Math.sin(w * 1.1)) + (g.asentir || 0) * Math.sin(gt * 10) * .2 - (g.reir || 0) * .14) * q0 + (c.c.agacha ?? 0); c.gz.meta = (Math.sin(v * .43 + 1) * .07 + hab * Math.sin(v * 1.3) * .09 + dorm * .16 - bal * .8 + (g.saludar || 0) * .14) * q0 + (c.c.ladeo ?? 0);
      const su = (c.nuca ? 1 : .22) * q0; c.px.meta = Math.sin(v * .5) * .04 * su; c.py.meta = m.bote.x * .6 * q0 + Math.sin(v * .8) * .02 * su;
      for (let i = 0; i < n; i++) for (const k of ['gy', 'gx', 'gz', 'px', 'py', 'boca']) c[k].paso(h);
      c.cuello.position.set(c.base.x + c.px.x, c.base.y + c.py.x, c.base.z); c.cuello.rotation.set(c.gx.x, c.gy.x, c.gz.x, 'YXZ'); sx += c.gy.v + c.gz.v * 1.4;
      const o = lim(c.boca.x, 0, 1.15), B = c.B; if (c.bq) c.bq.userData.abre.value = o < .04 ? 0 : o; else { const o2 = Math.max(.015, o + (B.entre ?? .06)); c.uBoca.value.z = -B.a + .01 + o2 * B.max * .45; c.uBoca.value.w = -B.a + .01 + o2 * B.max * .8; }
      for (const q of c.pegadas) { const p = q.p; if (c.bq || !B.max) { q.g.position.copy(p); continue; } const y1 = B.y + B.curva * p.x * p.x, a = Math.atan2(p.y - y1, p.z - B.z), s = q.lado ?? Math.sign(a) * (1 - suave(1.3, 2.9, Math.abs(a))), k = s * (s > 0 ? c.uBoca.value.z : c.uBoca.value.w), dz = p.z - B.z, dy = p.y - y1, C = Math.cos(k), S = Math.sin(k); q.g.position.set(p.x, y1 + dz * S + dy * C, B.z + dz * C - dy * S); q.g.rotation.x = -k; }
      if (t > c.salta) { c.salta = t + .7 + Math.random() * 2.4; c.sx = (Math.random() - .5) * .3; c.sy = (Math.random() - .5) * .16; }
      if (t > c.parpadeo) { c.parpadeo = t + 1.6 + Math.random() * 4; c.cierra = 1; } c.cierra = Math.max(0, c.cierra - dt * 5); const pa = m.ojosMano ?? Math.max(dorm, Math.sin(Math.min(1, c.cierra) * Math.PI));
      for (const e of c.vivos) { if (e.bo) continue; const q = e.o; e.x.meta = lim(ay - c.gy.x, -.5, .5) * .5 + c.sx; e.y.meta = -lim(ax - c.gx.x, -.35, .35) * .5 + c.sy; for (let i = 0; i < n; i++) { e.x.paso(h); e.y.paso(h); } e.b.userData.mira.set(lim((e.x.x - e.base.x * .35) * .55, -.3, .3), lim((e.y.x - e.base.y * .3) * .5, -.25, .25)); const ab = q.abre ?? 1.05, feliz = rie > .5; e.cierre.visible = feliz; e.sueno.visible = !feliz && dorm > .85; const pq = feliz ? 1 : pa; for (const [p, s] of e.pv) { p.rotation.x = s > 0 ? -ab + (ab + .1) * pq : (q.abreBajo ?? 1.15) * (1 - pq * .97); p.visible = ((s > 0 ? ab : q.abreBajo ?? 1.15) < 1 || pq > .04); } }
      if (c.nuca) { W.set(0, 1, 0).applyEuler(c.cuello.rotation); P.copy(c.cuello.position).addScaledVector(W, (c.c.cuello.mete ?? .06)); cose4(c.nuca.uB, c.nuca.nace, P, c.nuca.comba, W.multiplyScalar(-(c.c.cuello.baja ?? .12))); }
    });
    const dh = Math.max(dt, .004); comun.uViento.value.lerp(T.set(-sx * .14 - (bal - vx) / dh * .12, -(y + m.bote.x + es * .8 - vy) / dh * .16, Math.sin(t * .7) * .05).clampScalar(-.6, .6), Math.min(1, dt * 9)); vy = y + m.bote.x + es * .8; vx = bal;
    for (const j of miembros) { const q = j.q, r = refl(j.rep, j.l), v = w + j.fase, cola = q.menea ?? 0, brazo = !q.apoya && !cola, a = brazo ? ((Math.sin(w * .8) > 0 ? 1 : -1) === j.l || !q.espejo ? hab : hab * .35) * (q.gesto ?? 1) : 0; j.x.meta = r[0]; j.y.meta = r[1]; j.z.meta = r[2];
      if (brazo) { const al = j.largo; j.x.meta += a * j.l * (.03 + .04 * Math.sin(v * 2.4)) + Math.sin(v * .9) * .01; j.y.meta += a * (.13 + .07 * Math.sin(v * 3.3)) + Math.sin(v * 1.2) * .01; j.z.meta += a * .06; if (g.saludar && j.l === 1 && j.i < 2) { j.x.meta += (j.a.x + al * .75 + Math.sin(gt * 11) * .13 - j.x.meta) * g.saludar; j.y.meta += (j.a.y + al * .85 - j.y.meta) * g.saludar; j.z.meta += .05; } const ar = Math.max(baila * (.5 + .5 * Math.sin(gt * 6.3 + (j.l > 0 ? 0 : 3.14))), g.saltar ? .9 : 0, (g.reir || 0) * .35); j.y.meta += ar * al * .9; j.x.meta += ar * j.l * al * .25; }
      if (cola) { const k = cola * (1 + (g.reir || 0) * 1.2 + (salto ? 1 : 0) + hab * .6); j.x.meta += Math.sin(t * 5 * (.5 + k * .5) + j.fase) * .12 * k; j.y.meta += Math.sin(t * 2.3 + j.fase) * .03 * k; }
      if (q.apoya) j.y.meta += (salto > .01 || flota ? Math.sin(w * 2.2 + j.l) * .015 - salto * .12 : 0); const kk = q.apoya ? 4 : 1; for (let i = 0; i < n; i++) { j.x.paso(h); j.y.paso(h); j.z.paso(h); } if (kk > 1 && !salto) { j.x.x = j.x.meta; j.z.x = j.z.meta; }
      P.set(j.x.x, j.y.x, j.z.x); if (q.apoya) P.y = Math.max(P.y, j.rep[1] - (flota ? .1 : 0)); const d = P.distanceTo(j.a); if (d > j.largo * 1.12) P.sub(j.a).setLength(j.largo * 1.12).add(j.a);
      cose4(j.uB, j.a, P, j.codo, q.apoya ? Q.set(0, .05, 0).clone() : cola ? Q.set(Math.sin(t * 2.6 + j.fase) * .05 * cola, .02, 0).clone() : Q.set(0, q.cae ?? .03, 0).clone());
      if (q.apoya) j.mano.rotation.set(0, j.l * (q.abre ?? .22), 0); else { if (q.palma !== undefined) j.mano.rotation.set(q.palma, 0, (q.abre ?? 0) * j.l); else j.mano.quaternion.setFromRotationMatrix(M); } j.mano.position.copy(P);
      if (j.lleva) { j.lleva.position.copy(Q.set(0, -.05 * j.s, .06 * j.s).applyQuaternion(j.mano.quaternion).add(P)); j.lleva.rotation.z = -j.l * (q.lleva.ladea ?? .1) + (j.x.x - r[0]) * .9; j.lleva.rotation.x = q.lleva.inclina ?? 0; } }
    for (const k of tics) k(t, m, dt);
  };
  // Cuánto ocupa, para encuadrarla.
  m.paso(.001, 0); raiz.updateMatrixWorld(true); const cj = new THREE.Box3(), c1 = new THREE.Box3(), mide = o => { if (o.isMesh && !o.geometry.isInstancedBufferGeometry && o.geometry.attributes.position.count > 30) { o.geometry.computeBoundingBox(); if (o.geometry.boundingBox.min.x === o.geometry.boundingBox.min.x) cj.union(c1.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } }; for (const c of cabezas) c.cab.traverse(mide); cuerpo.children[0]?.traverse(mide);
  m.alcance = { arriba: cj.max.y - raiz.position.y, lado: Math.max(cj.max.x, -cj.min.x) };
  return m;
}
const FIN = { corazon: 1, estrella: 1, flor: 1, hoja: 1, gota: 1, nube: 1, luna: 1 };

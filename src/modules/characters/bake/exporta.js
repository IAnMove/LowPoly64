// De una marioneta viva a un GLB corriente. La marioneta actúa cada clip con sus muelles y aquí se graba:
// lo que se mueve pasa a ser hueso, lo que ondea pasa a ser forma mezclada y lo que pinta el sombreado pasa a ser textura.
import * as THREE from 'three';
import { MeshoptSimplifier } from './meshopt_simplifier.js';
import { Glb, png, jpg } from './gltf.js';
import { cartas, colocar } from './cartas.js';
import { Captura, propio } from './captura.js';
import { CLIPS } from './gestos.js';

const V = (...a) => new THREE.Vector3(...a), lim = (v, a, b) => Math.max(a, Math.min(b, v)), suave = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const dado = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FPS = 30, NB = 9, REF = .1; // fotogramas por segundo, huesos por miembro blando, medida con que se graban las formas mezcladas
export const CALIDAD = {
  video: { capas: 9, hebras: 26000, malla: .5, textura: 2048, recorte: 2048 },
  escena: { capas: 4, hebras: 5000, malla: .13, textura: 1024, recorte: 1024 },
  juego: { capas: 4, hebras: 7000, malla: .22, textura: 1024, recorte: 1024 },
};

/* m: marioneta creada por cualquiera de los estilos. op: { renderer, silabas, calidad, clips, sonidos: [{ nombre, boca: Float32Array a 30 por segundo }], aviso(texto) } */
export async function exportar(m, op) {
  const Q = { ...CALIDAD[op.calidad || 'video'] }, di = async t => { op.aviso?.(t); await new Promise(r => setTimeout(r)); }, cap = new Captura(op.renderer), azar = Math.random;
  await MeshoptSimplifier.ready;
  if (m.f.sitio) m.f.sitio = [0, 0, 0]; if ('y0' in m) m.y0 = 0; m.raiz.position.set(0, 0, 0); m.sube.x = m.sube.meta = 1; m.sube.v = 0; const padre = m.raiz.parent; padre?.remove(m.raiz);
  const objs = []; m.raiz.traverse(o => objs.push(o)); const nObj = new Map(objs.map((o, i) => [o, i]));
  const varillas = new Set((m.brazos || []).map(j => j.var1)), mallas = objs.filter(o => (o.isMesh || o.isSprite) && !(o.material.colorWrite === false) && (op.varillas || !varillas.has(o)));
  // La felpa del estilo cute no enseña sus mandos: son los de la tela que tiene debajo, más la altura de la fibra.
  for (const o of mallas) if (!o.userData.u && o.geometry.attributes.aNap && o.geometry.isInstancedBufferGeometry) o.userData.u = { ...o.parent.userData.u, uNap: { value: .042 } };
  // Mandos del sombreado que hay que grabar.
  const bocas = new Map(), blandos = new Map(), soplos = new Map();
  for (const o of mallas) { const u = o.userData.u; if (!u) continue; const d = o.material.defines || {}; if ('BOCA' in d) bocas.set(u.uBoca, { u: u.uBoca, taj: u.uTajada.value }); if ('BRAZO' in d) blandos.set(u.uB, { u: u.uB, L: u.uLargo.value }); if (u.uInfla) soplos.set(u.uInfla, u.uInfla); }
  const B = [...bocas.values()], A = [...blandos.values()], I = [...soplos.keys()], mira = objs.filter(o => o.userData.mira?.isVector2), abre = mallas.filter(o => o.userData.abre && 'value' in o.userData.abre), viento = mallas.find(o => o.userData.u?.uViento)?.userData.u.uViento || { value: V() };

  // 1. Actuar y grabar.
  const manos = brazos(m), vistos = new Set(), tomas = [], ciclo = 2 * Math.PI / (m.f.compas || 6.2), guion = CLIPS.filter(c => (!op.clips || op.clips.includes(c.nombre)) && !(c.pies === 'andar' && !('accion' in m)) && !(c.usa && !m.f.usa)).map(c => c.pies && 'accion' in m ? { ...c, mueve: null, dur: c.pies === 'andar' ? ciclo * 2 : ciclo * 4 / 1.15 } : c.usa ? { ...c, dur: m.f.usa } : c); if (!guion.some(c => c.nombre === 'Idle')) guion.unshift(CLIPS[0]);
  for (const q of op.sonidos || []) guion.push({ nombre: q.nombre, dur: q.boca.length / FPS, sobre: q.boca });
  Math.random = dado(m.f.semilla ?? 77);
  try {
    let t = 3; for (let i = 0; i < 180; i++) m.paso(1 / 60, t += 1 / 60);
    for (const c of guion) { await di('Actuando: ' + c.nombre); [t] = actuar(c, t); }
  } finally { Math.random = azar; }

  function actuar(c, t0) {
    const S = c.dice && op.silabas(c.dice === 'frase' ? m.f.frase || 'Hola.' : c.dice, (m.f.voz?.ritmo ?? .16) * (c.ritmo ?? 1)), dur = c.dur ?? S.total + .5, n = Math.round(dur * FPS), extra = c.bucle ? 18 : 0, F = [];
    const base = (m.cabezas || []).map(k => ({ c: k.c, agacha: k.c.agacha ?? 0, vuelve: k.c.vuelve ?? 0, ladeo: k.c.ladeo ?? 0 })), repo = manos.map(j => [...j.d.reposo]); let t = t0; m.habla = S || c.sobre ? 1 : 0; const pies = 'accion' in m && c.pies; if (pies) { m.accion = c.pies; m.marcha = 0; for (let i = 0; i < 90; i++) m.paso(1 / 60, t += 1 / 60); } m.bocaMano = m.ojosMano = null;
    if ('usa' in m) { m.usa = c.usa ? 1 : 0; if (c.usa) m.usando = 1; }
    if (m.hacer && c.gesto && c.bucle) { m.hacer(c.gesto, 1e9); } if (c.bucle) for (let i = -24; i < 0; i++) cuadro(i / FPS, false); else descansa(); const propioG = m.hacer && c.gesto; if (propioG && !c.bucle) m.hacer(c.gesto, dur);
    for (let i = 0; i < n + extra; i++) cuadro(i / FPS, true);
    function cuadro(x, graba) {
      const k = { cabeceo: 0, giro: 0, ladeo: 0, der: null, izq: null, boca: null, ojos: null, mira: null }, xs = c.bucle ? (x % dur + dur) % dur : x; if (!(m.hacer && c.gesto)) c.mueve?.(xs, k);
      if (S) { const y = xs % S.total, a = S.findIndex(q => y >= q.t && y < q.t + q.d), q = S[a]; if (q) m.turno = a / 5; m.silaba(q && xs < S.total ? q.a * (y - q.t < q.d * .62 ? 1 : .14) : 0); }
      else if (c.sobre) { const v = c.sobre[lim(Math.round(x * FPS), 0, c.sobre.length - 1)] || 0; m.turno = Math.floor(x / 2); m.silaba(v); if (v < .05 && !(m.energia > .9)) m.habla = 1; }
      else { m.silaba(0); m.bocaMano = k.boca !== null && k.boca > .01 ? k.boca : null; }
      m.ojosMano = k.ojos; m.mirar.set(k.mira?.[0] ?? 0, (m.f.alturaMira ?? (m.hacer ? 1 : .7)) + (k.mira?.[1] ?? 0), 9);
      base.forEach(b => { b.c.agacha = b.agacha + k.cabeceo; b.c.vuelve = b.vuelve + k.giro; b.c.ladeo = b.ladeo + k.ladeo; });
      manos.forEach((j, i) => { const p = j.l > 0 ? k.izq : k.der, r = j.d.reposo, q = repo[i]; if (p && (!j.fija || j.suelta && c.suelta)) { r[0] = j.h[0] + p[0]; r[1] = j.h[1] + p[1]; r[2] = j.h[2] + p[2]; } else { r[0] = q[0]; r[1] = q[1]; r[2] = q[2]; } });
      for (let h = 0; h < 2; h++) { t += 1 / 60; m.paso(1 / 60, t); m.f.tic?.(m, t); }
      if (!m.cabezas && m.cuello && (k.cabeceo || k.giro || k.ladeo)) { const e = m.cuello.rotation; e.set(e.x + k.cabeceo, e.y + k.giro, e.z + k.ladeo, 'YXZ'); }
      if (graba) F.push(foto());
    }
    function descansa() { m.silaba(0); for (let i = 0; i < 30; i++) m.paso(1 / 60, t += 1 / 60); }
    base.forEach(b => Object.assign(b.c, { agacha: b.agacha, vuelve: b.vuelve, ladeo: b.ladeo })); manos.forEach((j, i) => repo[i].forEach((v, k) => { j.d.reposo[k] = v; })); m.habla = 0; m.bocaMano = m.ojosMano = null; m.silaba(0); m.hacer?.(null); if (pies) m.accion = 'quieto'; if (c.usa) m.usa = m.usando = 0;
    // El principio de un bucle se funde con lo que venía después del final.
    if (c.bucle) for (let i = 0; i < extra; i++) mezcla(F[i], F[n + i], 1 - (i / extra));
    F.length = n; if (c.bucle) F.push(F[0]);
    tomas.push({ nombre: c.nombre, F, bucle: !!c.bucle }); return [t];
  }
  // Una foto: posición, giro y tamaño de cada objeto, y los mandos del sombreado.
  function foto() {
    // La mirada pintada pasa a ser un giro del globo, y lo que se esconde pasa a ser tamaño casi cero.
    const T = new Float32Array(objs.length * 10), oc = new Set(); mira.forEach(o => { const q = o.userData.mira; o.rotation.set(-Math.asin(lim(q.y, -.6, .6)), Math.asin(lim(q.x, -.6, .6)), 0, 'YXZ'); }); objs.forEach((o, i) => { if (!o.visible) oc.add(i); else vistos.add(o); o.updateMatrix(); T.set([o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z], i * 10); });
    return { T, b: B.map(q => [q.u.value.z, q.u.value.w]), a: A.map(q => q.u.value.flatMap(p => [p.x, p.y, p.z])), v: viento.value.toArray(), i: I.map(u => u.value), oc, ab: abre.map(o => o.userData.abre.value) };
  }
  function mezcla(f, g, k) { if (k > .5) { f.oc = g.oc; f.ab = g.ab; }
    for (let i = 0; i < f.T.length; i += 10) { let s = 0; for (let j = 3; j < 7; j++) s += f.T[i + j] * g.T[i + j]; s = s < 0 ? -1 : 1; for (let j = 0; j < 10; j++) f.T[i + j] += ((j > 2 && j < 7 ? s : 1) * g.T[i + j] - f.T[i + j]) * k; const l = Math.hypot(...f.T.subarray(i + 3, i + 7)) || 1; for (let j = 3; j < 7; j++) f.T[i + j] /= l; }
    const m2 = (a, b) => a.forEach((v, i) => { Array.isArray(v) ? m2(v, b[i]) : a[i] = v + (b[i] - v) * k; }); m2(f.b, g.b); m2(f.a, g.a); m2(f.v, g.v); m2(f.i, g.i);
  }

  // 2. Huesos: solo los objetos que se mueven de verdad, las dos quijadas de cada boca y una cadena por miembro blando.
  const fi = tomas.find(q => q.nombre === 'Idle').F[0], f0 = { ...fi, oc: new Set(), todo: true }, movil = new Set([0]); for (const q of tomas) for (const f of q.F) for (const i of f.oc) if (vistos.has(objs[i])) movil.add(i);
  for (const q of tomas) for (const f of q.F) for (let i = 1; i < objs.length; i++) if (!movil.has(i)) for (let j = 0; j < 10; j++) if (Math.abs(f.T[i * 10 + j] - f0.T[i * 10 + j]) > 2e-4) { movil.add(i); break; }
  const deja = i => { let o = objs[i]; const M = new THREE.Matrix4(); while (!movil.has(nObj.get(o))) { M.premultiply(local(f0, nObj.get(o))); o = o.parent; } return [nObj.get(o), M]; };
  const usados = new Set([0]); for (const o of mallas) for (let q = objs[deja(nObj.get(o))[0]]; q; q = q === m.raiz ? null : q.parent) usados.add(nObj.get(q));
  const huesos = [], hObj = new Map(), nombres = new Set(), nombra = n => { let s = n, i = 2; while (nombres.has(s)) s = n + '_' + i++; nombres.add(s); return s; };
  const papel = o => o === m.raiz ? 'Root' : o === m.cuerpo ? 'Spine' : o === m.cuello || (m.cabezas || []).some(c => c.cuello === o) ? 'Head' : manos.find(j => j.mano === o) ? (j => (j.tipo === 'Tail' ? 'TailTip' : (j.l > 0 ? 'Left' : 'Right') + (j.tipo === 'Leg' ? 'Foot' : 'Hand')))(manos.find(j => j.mano === o)) : m.huesos?.get?.(o) || 'Part';
  objs.forEach((o, i) => { if (!movil.has(i) || !usados.has(i)) return; let p = o.parent, M = new THREE.Matrix4(); if (o !== m.raiz) { const [q, R] = deja(nObj.get(p)); p = q; M = R; } hObj.set(i, huesos.length); huesos.push({ nombre: nombra(papel(o)), padre: o === m.raiz ? -1 : hObj.get(p), en: f => M.clone().multiply(local(f, i)) }); });
  const deMalla = o => { const [i, M] = deja(nObj.get(o)); return [hObj.get(i), M]; }, hBoca = new Map(), hBrazo = new Map(), hCuelga = new Map();
  for (const o of mallas) {
    const u = o.userData.u, d = o.material.defines || {}; if (!u) continue; const [h, M] = deMalla(o);
    if ('BOCA' in d && !hBoca.has(u.uBoca)) { const n = B.findIndex(q => q.u === u.uBoca), v = u.uBoca.value, e = V(0, v.x, v.y); hBoca.set(u.uBoca, [h, ...[0, 1].map(k => huesos.push({ nombre: nombra(k ? 'Jaw' : 'UpperJaw'), padre: h, en: f => M.clone().multiply(new THREE.Matrix4().compose(e, new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -f.b[n][k] * (k ? -1 : 1)), V(1, 1, 1))) }) - 1)]); }
    if ('BRAZO' in d && !hBrazo.has(u.uB)) { const n = A.findIndex(q => q.u === u.uB), L = u.uLargo.value, j = manos.find(q => q.uB === u.uB), nom = !j ? 'Neck' : j.tipo === 'Tail' ? 'Tail' : (j.l > 0 ? 'Left' : 'Right') + (j.tipo || 'Arm'); hBrazo.set(u.uB, Array.from({ length: NB }, (_, k) => huesos.push({ nombre: nombra(nom), padre: h, en: f => M.clone().multiply(curva(f.a[n], k / (NB - 1), L)) }) - 1));
      // Lo que cuelga de una manga (pelo, plumas) sigue cayendo hacia abajo aunque el brazo suba: la punta va a un hueso que no gira.
      if (mallas.some(q => q.userData.u?.uB === u.uB && q.userData.u.uPeina)) hCuelga.set(u.uB, Array.from({ length: NB }, (_, k) => huesos.push({ nombre: nombra(nom + 'Hang'), padre: h, en: f => M.clone().multiply(new THREE.Matrix4().setPosition(V().setFromMatrixPosition(curva(f.a[n], k / (NB - 1), L)))) }) - 1)); }
  }
  // Boquitas bordadas: el hilo se pinta en cinco aperturas y en cada fotograma solo se ve una.
  const NIVEL = [0, .25, .5, .75, 1], hNivel = new Map(), salta = new Set(); abre.forEach((o, n) => { const [h, M] = deMalla(o); hNivel.set(o, NIVEL.map((v, k) => { const i = huesos.push({ nombre: nombra('Mouth' + k), padre: h, en: f => { const a = f.ab[n], e = f.todo || (a < .06 ? 0 : lim(Math.round(a * 4), 1, 4)) === k ? 1 : .001; return M.clone().scale(V(e, e, e)); } }) - 1; salta.add(i); return i; })); });
  const alto = { k: 1, y: 0 }, fuera = () => new THREE.Matrix4().makeTranslation(0, alto.y, 0).scale(V(alto.k, alto.k, alto.k));
  const mundo = f => { const W = []; huesos.forEach((h, i) => { W[i] = h.en(f); if (h.padre >= 0) W[i].premultiply(W[h.padre]); }); return W; }, W0 = mundo(f0);

  // 3. Geometría en la pose de reposo.
  const ponMandos = f => { B.forEach((q, i) => { q.u.value.z = f.b[i][0]; q.u.value.w = f.b[i][1]; }); A.forEach((q, i) => q.u.value.forEach((p, k) => p.fromArray(f.a[i], k * 3))); viento.value.fromArray(f.v); I.forEach((u, i) => { u.value = f.i[i]; }); };
  const cero = () => { B.forEach(q => { q.u.value.z = q.u.value.w = 0; }); A.forEach(q => q.u.value.forEach((p, k) => p.set(0, -q.L * k / 3, 0))); viento.value.set(0, 0, 0); I.forEach(u => { u.value = 0; }); mira.forEach(o => o.userData.mira.set(0, 0)); };
  ponMandos(f0); const grupos = new Map(), horno = [], tiras = [];
  // Qué huesos tiran de un punto dado en su forma sin deformar.
  const pesos = (o, h) => { const u = o.userData.u, d = o.material.defines || {};
    if ('BOCA' in d) { const [c, a, b] = hBoca.get(u.uBoca), y = u.uBoca.value.x, z = u.uBoca.value.y, t = u.uTajada.value; return (X, Y, Z) => { const f = Math.atan2(Y - y - t.y * X * X, Z - z), an = t.z ? .7 + 2.5 * suave(t.z * .85, t.z * 1.3, Math.abs(X)) : .7, s = lim(f / (t.x * an), -1, 1) * (1 - suave(1.3, 2.9, Math.abs(f))), w = Math.abs(s); return [[s > 0 ? a : b, w], [c, 1 - w]]; }; }
    if ('BRAZO' in d) { const H = hBrazo.get(u.uB), L = u.uLargo.value; return (X, Y) => { const t = lim(-Y / L, 0, 1) * (NB - 1), i = Math.min(NB - 2, t | 0); return [[H[i], 1 - t + i], [H[i + 1], t - i]]; }; }
    return () => [[h, 1]]; };
  const grupo = (clave, mat, mandos = []) => { if (!grupos.has(clave)) grupos.set(clave, { mat, mandos, pos: [], nor: [], col: [], uv: [], tan: [], jo: [], we: [], idx: [], mor: mandos.map(() => []), n: 0 }); return grupos.get(clave); };
  function mete(g, { pos, nor, col, uv, tan, idx, w, M, mor }) { // todo pasa al espacio del mundo en reposo
    const N = pos.length / 3, R = new THREE.Matrix3().getNormalMatrix(M), e = M.elements, voltea = M.determinant() < 0, P = new Float32Array(N * 3), O = new Float32Array(N * 3), J = new Uint8Array(N * 4), Wt = new Uint8Array(N * 4), p = V(); const G = g.mandos.map(() => new Float32Array(N * 3));
    for (let i = 0; i < N; i++) { p.fromArray(pos, i * 3).applyMatrix4(M).toArray(P, i * 3); p.fromArray(nor, i * 3).applyMatrix3(R).normalize().toArray(O, i * 3); const L = w(i); let r = 255; L.forEach(([h, v], k) => { v = k === L.length - 1 ? r : Math.min(r, Math.round(v * 255)); r -= v; J[i * 4 + k] = v ? h : 0; Wt[i * 4 + k] = v; });
      mor?.forEach((a, k) => { if (!a) return; const [x, y, z] = [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]; G[k].set([e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z], i * 3); }); }
    g.pos.push(P); g.nor.push(O); g.jo.push(J); g.we.push(Wt); if (col) g.col.push(col); if (uv) g.uv.push(uv); G.forEach((a, k) => g.mor[k].push(a));
    if (tan) { const T = new Float32Array(N * 4); for (let i = 0; i < N; i++) { p.set(tan[i * 3], tan[i * 3 + 1], tan[i * 3 + 2]).transformDirection(M); T.set([p.x, p.y, p.z, voltea ? -1 : 1], i * 4); } g.tan.push(T); }
    const X = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i += 3) { X[i] = idx[i] + g.n; X[i + 1] = idx[i + (voltea ? 2 : 1)] + g.n; X[i + 2] = idx[i + (voltea ? 1 : 2)] + g.n; } g.idx.push(X); g.n += N;
  }
  const color8 = (a, N, f = v => v) => { const c = new Uint16Array(N * 4); for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) c[i * 4 + k] = lim(f(a[i * 3 + k], i, k), 0, 1) * 65535; c[i * 4 + 3] = 65535; } return c; };
  const adelgaza = (g, meta, error, peso) => { const p = g.attributes.position.array, ix = new Uint32Array(g.index.array), n = g.attributes.normal.array, N = p.length / 3, extra = g.attributes.aCol || g.attributes.color, at = new Float32Array(N * 6); for (let i = 0; i < N; i++) { at.set(n.subarray(i * 3, i * 3 + 3), i * 6); if (extra) at.set(extra.array.subarray(i * 3, i * 3 + 3), i * 6 + 3); } return ix.length < 900 ? ix : MeshoptSimplifier.simplifyWithAttributes(ix, p, 3, at, 6, [peso, peso, peso, .5, .5, .5], null, Math.floor(ix.length * meta / 3) * 3, error)[0]; };
  const dif = (o, base, op2, aplica) => { aplica(1); const d = cap.vertices(o, op2).pos; aplica(0); for (let i = 0; i < d.length; i++) d[i] = (d[i] - base[i]); return d; };

  const pelos = mallas.filter(o => o.userData.u?.uL && o.userData.u.uPeina), totalPelo = pelos.reduce((s, o) => s + o.geometry.instanceCount, 0), kp = Math.min(1, Q.hebras / Math.max(1, totalPelo)); let nm = 0;
  for (const o of mallas) {
    if (!(nm++ % 6)) await di(`Copiando piezas: ${nm} de ${mallas.length}`);
    if (oculta(o)) continue;
    const [h, R] = deMalla(o), M = W0[h].clone().multiply(R), u = o.userData.u, mat = o.material, g = o.geometry, w0 = pesos(o, h);
    if (o.isSprite) { brillo(o, M, h); continue; }
    if (mat.isShaderMaterial) { llama(o, M, h); continue; }
    if (u?.uNap) { // forro de fibra: varias pieles, cada una con menos fibras
      const felpa = g.attributes.aNap?.array, entera = adelgaza(g, Q.malla, .002, .3), ix = felpa ? entera.filter((_, i) => { const t = i - i % 3; return felpa[entera[t]] + felpa[entera[t + 1]] + felpa[entera[t + 2]] > .15; }) : entera, r = compacta(ix, g.attributes.position.count), c = cap.vertices(o, { n: 1 }), crudo = g.attributes.position.array, den = g.attributes.aDen.array, a = g.attributes.aCol.array, nap = u.uNap.value, D = u.uDentro.value.toArray(), car = cartas(elige(crudo, r.de, 3), r.idx), de = car.de.map(i => r.de[i]), N = de.length, uv = car.uv.map(v => v * (u.uGrano?.value ?? 4.6)), giro = tono(u.uTono.value);
      const pos = elige(c.pos, de, 3), nor = elige(c.nor, de, 3), w = i => w0(crudo[de[i] * 3], crudo[de[i] * 3 + 1], crudo[de[i] * 3 + 2]);
      const col = color8(Float32Array.from({ length: N * 3 }, (_, i) => { const k = de[i / 3 | 0], q = den[k], den2 = suave(.012, .022, q), v = giro([a[k * 3], a[k * 3 + 1], a[k * 3 + 2]])[i % 3]; return v + (D[i % 3] * (1 - .75 * suave(.1, .42, q)) - v) * den2; }), N);
      for (let k = felpa ? 1 : 0; k < Q.capas; k++) { const t = k / (Q.capas - 1), P = pos.slice(); for (let i = 0; i < N; i++) { const l = nap * t * (felpa ? felpa[de[i]] : 1) * (1 - .8 * suave(0, .03, den[de[i]])); P[i * 3] += nor[i * 3] * l; P[i * 3 + 1] += nor[i * 3 + 1] * l - nap * .35 * t * t; P[i * 3 + 2] += nor[i * 3 + 2] * l; } mete(grupo('fibra' + k, { tipo: 'fibra', t }), { pos: P, nor, col, uv, idx: car.idx, w, M }); }
      continue;
    }
    if (g.isInstancedBufferGeometry && u?.uL) { // pelo y plumas
      const pluma = mat.defines.TIPO === 1, S = pluma ? 4 : 3, base = [], ix = []; for (let i = 0; i <= S; i++) if (i < S || pluma) base.push(-.5, i / S, 0, .5, i / S, 0); else base.push(0, 1, 0);
      const nv = base.length / 3; for (let i = 0; i < S; i++) { const b = i * 2; ix.push(b, b + 1, b + 2); if (b + 3 < nv) ix.push(b + 1, b + 3, b + 2); } const n = Math.max(1, Math.round(g.instanceCount * (pluma ? Math.max(kp, .8) : kp))), ancho = u.uW.value; u.uW.value = ancho / Math.sqrt(n / g.instanceCount); const op2 = { base: new Float32Array(base), n };
      const c = cap.vertices(o, op2), ejes = ['x', 'y', 'z'], v0 = viento.value.clone(), mor = ejes.map(k => dif(o, c.pos, op2, s => { viento.value.copy(v0); if (s) viento.value[k] += REF; })); u.uW.value = ancho;
      const p0 = g.attributes.iP.array, idx = new Uint32Array(n * ix.length * 2); for (let i = 0; i < n; i++) for (let k = 0; k < ix.length; k += 3) { const b = i * nv, q = (i * ix.length + k) * 2; idx.set([b + ix[k], b + ix[k + 1], b + ix[k + 2], b + ix[k], b + ix[k + 2], b + ix[k + 1]], q); }
      mete(grupo('pelo', { tipo: 'pelo' }, ejes.map(k => ['v', k])), { pos: c.pos, nor: c.nor, col: color8(c.col, n * nv, v => v * 1.25), idx, M, mor, w: i => { const k = (i / nv | 0) * 3, W = w0(p0[k], p0[k + 1], p0[k + 2]), C = hCuelga.get(u.uB); if (!C) return W; const t = .8 * base[i % nv * 3 + 1] ** .7, H = hBrazo.get(u.uB); return W.flatMap(([b, v]) => [[b, v * (1 - t)], [C[H.indexOf(b)], v * t]]); } }); continue;
    }
    if (hNivel.has(o)) { hNivel.get(o).forEach((b, k) => horno.push({ o, M: W0[b], h: b, w0: () => [[b, 1]], nivel: NIVEL[k] })); continue; }
    if (g.isInstancedBufferGeometry) { tiras.push({ o, M, h, w0 }); continue; }
    if (propio(mat) && g.index && !(mat.defines && 'USE_UV' in mat.defines && g.type === 'BufferGeometry' && mat.customProgramCacheKey().startsWith('lana'))) { horno.push({ o, M, h, w0 }); continue; }
    // Materiales corrientes: van tal cual.
    const N = g.attributes.position.count, idx = g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: N }, (_, i) => i), cc = g.attributes.color, lana = propio(mat), c = lana ? cap.vertices(o) : null, k = mat.color.toArray(), col = color8(lana ? c.col : Float32Array.from({ length: N * 3 }, (_, i) => k[i % 3] * (cc ? cc.array[(i / 3 | 0) * cc.itemSize + i % 3] : 1)), N), pos = new Float32Array(g.attributes.position.array), nor = new Float32Array(g.attributes.normal.array);
    const q = { tipo: 'liso', rug: mat.roughness ?? 1, met: mat.metalness ?? 0, barniz: mat.clearcoat || 0, luz: mat.emissive && mat.emissiveIntensity > 0 && mat.emissive.getHex() ? mat.emissive.clone().multiplyScalar(mat.emissiveIntensity).toArray() : null, doble: mat.side === THREE.DoubleSide, ...(mat.transparent && mat.opacity < 1 && { deja: mat.opacity }) }, dest = grupo('liso' + JSON.stringify(q), q), w = i => w0(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    if (o.isInstancedMesh) { const X = new THREE.Matrix4(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, X); mete(dest, { pos, nor, col, idx, w, M: M.clone().multiply(X) }); } } else mete(dest, { pos, nor, col, idx, w, M });
  }

  // 4. Texturas horneadas.
  const glb = new Glb(), tex = {};
  await di('Desplegando las telas y pieles');
  const opacas = [], recorte = [];
  for (const q of horno) {
    const g = q.o.geometry, corta = q.nivel !== undefined || q.o.material.side === THREE.DoubleSide, ojo = g.type === 'SphereGeometry', ix = ojo || corta ? new Uint32Array(g.index.array) : adelgaza(g, Q.malla, .003, .6), r = compacta(ix, g.attributes.position.count), crudo = g.attributes.position.array, car = cartas(elige(crudo, r.de, 3), r.idx);
    const s = V().setFromMatrixScale(q.M), esc = Math.cbrt(Math.abs(s.x * s.y * s.z)); q.car = car; q.de = car.de.map(i => r.de[i]); q.ojo = ojo; car.cajas.forEach(c => { c.k = esc * (q.nivel !== undefined ? 3 : ojo ? 2.6 : 'BOCA' in (q.o.material.defines || {}) ? 1.5 : 1); }); (corta ? recorte : opacas).push(q);
  }
  const barnizDe = m2 => Math.round((m2.clearcoat || 0) * 4) / 4;
  async function hornea(L, S, clave, cintas = []) {
    if (!L.length && !cintas.length) return; const cel = [];
    for (const q of cintas) { q.n = q.o.geometry.instanceCount; const a = q.o.geometry.attributes, A3 = a.iA.array, B3 = a.iB.array, r = a.iR.array; q.cajas = Array.from({ length: q.n }, (_, i) => ({ w: r[i * 4] * 1.1, h: Math.hypot(A3[i * 3] - B3[i * 3], A3[i * 3 + 1] - B3[i * 3 + 1], A3[i * 3 + 2] - B3[i * 3 + 2]) * 1.1, k: 1 })); cel.push(...q.cajas); }
    colocar([...L.flatMap(q => q.car.cajas), ...cel], S); const rt = cap.lienzo(S); let limpia = true; cero();
    for (const q of L) {
      const g0 = q.o.geometry, g = new THREE.BufferGeometry(), N = q.de.length, at = new Float32Array(N * 2); for (const k in g0.attributes) { const a = g0.attributes[k]; g.setAttribute(k, new THREE.BufferAttribute(elige(a.array, q.de, a.itemSize), a.itemSize)); }
      for (let i = 0; i < N; i++) { const c = q.car.cajas[q.car.carta[i]]; at[i * 2] = (c.x + q.car.uv[i * 2] * c.s) / S; at[i * 2 + 1] = (c.y + q.car.uv[i * 2 + 1] * c.s) / S; }
      g.setAttribute('aAt', new THREE.BufferAttribute(at, 2)); g.setAttribute('aTg', new THREE.BufferAttribute(q.car.dirU, 3)); g.setIndex(new THREE.BufferAttribute(q.car.idx, 1)); q.at = at; if (q.nivel !== undefined) q.o.userData.abre.value = q.nivel; cap.hornear(q.o.material, g, rt, limpia); limpia = false; g.dispose();
    }
    for (const q of cintas) { const g0 = q.o.geometry, g = new THREE.InstancedBufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); const nv = g0.attributes.position.count; g.setIndex(g0.index); g.instanceCount = q.n; g.setAttribute('aAt', new THREE.BufferAttribute(new Float32Array(nv * 2), 2)); g.setAttribute('aTg', new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); g.setAttribute('aCel', new THREE.InstancedBufferAttribute(new Float32Array(q.cajas.flatMap(c => [c.x / S, c.y / S, c.w * c.s / S, c.h * c.s / S])), 4)); cap.hornear(q.o.material, g, rt, limpia, true); limpia = false; }
    ponMandos(f0); const d = [0, 1, 2, 3].map(i => cap.lee(rt, i, Uint8Array)); rt.dispose(); cap.derrama(d, S); const abre = d[0]; for (let i = 3; i < abre.length; i += 4) if (abre[i] < 9) abre[i] = 0;
    // En glTF la primera fila de la imagen es v = 0, igual que al leer del lienzo.
    const luz = d[3].some((v, i) => i % 4 < 3 && v > 24), corta = clave === 'recorte'; tex[clave] = { color: glb.textura(corta ? await png(abre, S, S) : await jpg(abre, S, S), corta ? 'image/png' : 'image/jpeg', clave + '-color'), orm: glb.textura(await jpg(d[1], S, S, .88), 'image/jpeg', clave + '-orm') };
    if (!corta) tex[clave].normal = glb.textura(await jpg(d[2], S, S, .93), 'image/jpeg', clave + '-normal'); if (luz) tex[clave].luz = glb.textura(await jpg(lineal(d[3]), S, S), 'image/jpeg', clave + '-luz');
  }
  await di('Horneando las texturas'); await hornea(opacas, Q.textura, 'piel'); await hornea(recorte, Q.recorte, 'recorte', tiras);
  for (const q of [...opacas, ...recorte]) {
    const o = q.o, crudo = o.geometry.attributes.position.array, c = cap.vertices(o), pos = elige(c.pos, q.de, 3), nor = elige(c.nor, q.de, 3), inf = o.userData.u?.uInfla, n = inf ? I.indexOf(inf) : -1, vive = n >= 0 && tomas.some(t => t.F.some(f => Math.abs(f.i[n] - f0.i[n]) > .002)), corta = recorte.includes(q);
    const sopla = corta && q.nivel === undefined && ['x', 'y', 'z'].map(k => { const v = viento.value[k], a = dif(o, c.pos, undefined, s => { viento.value[k] = v + (s ? REF : 0); }); return elige(a, q.de, 3); }), ondea = sopla && sopla[0].some(v => Math.abs(v) > 1e-4);
    let mor; if (ondea) mor = sopla; else if (vive) { const v = inf.value, a = dif(o, c.pos, undefined, s => { inf.value = v + (s ? REF : 0); }); mor = [elige(a, q.de, 3)]; }
    const bz = q.ojo ? 1 : barnizDe(o.material); mete(grupo((corta ? 'recorte' : 'piel') + bz + (ondea ? 'v' : vive ? 'i' + n : ''), { tipo: 'horno', tex: corta ? 'recorte' : 'piel', barniz: bz, corta }, ondea ? ['x', 'y', 'z'].map(k => ['v', k]) : vive ? [['i', n]] : []), { pos, nor, uv: q.at, tan: corta ? null : tangentes(pos, nor, q.at, q.car.idx), idx: q.car.idx, M: q.M, mor, w: i => { const k = q.de[i] * 3; return q.w0(crudo[k], crudo[k + 1], crudo[k + 2]); } });
  }
  for (const q of tiras) {
    const c = cap.vertices(q.o), ejes = ['x', 'y', 'z'], v0 = viento.value.clone(), mor = ejes.map(k => dif(q.o, c.pos, undefined, s => { viento.value.copy(v0); if (s) viento.value[k] += REF; })), b = q.o.geometry.attributes.position.array, S = Q.recorte, ix = q.o.geometry.index.array, uv = new Float32Array(c.nv * c.ni * 2), idx = new Uint32Array(ix.length * c.ni);
    for (let i = 0; i < c.ni; i++) { const e = q.cajas[i]; for (let k = 0; k < c.nv; k++) { uv[(i * c.nv + k) * 2] = (e.x + (b[k * 3] + .5) * e.w * e.s) / S; uv[(i * c.nv + k) * 2 + 1] = (e.y + b[k * 3 + 1] * e.h * e.s) / S; } for (let k = 0; k < ix.length; k++) idx[i * ix.length + k] = ix[k] + i * c.nv; }
    mete(grupo('tiras', { tipo: 'horno', tex: 'recorte', barniz: 0, corta: true }, ejes.map(k => ['v', k])), { pos: c.pos, nor: c.nor, uv, idx, M: q.M, mor, w: () => [[q.h, 1]] });
  }

  // 5. Escribir el GLB. Se escala a 1,7 m de alto y se apoya en el suelo.
  await di('Escribiendo el archivo'); let y0 = 1e9, y1 = -1e9; for (const g of grupos.values()) if (g.mat.tipo !== 'halo') for (const P of g.pos) for (let i = 1; i < P.length; i += 3) { y0 = Math.min(y0, P[i]); y1 = Math.max(y1, P[i]); }
  alto.k = (op.alto ?? 1.7) / (y1 - y0); alto.y = -y0 * alto.k; const F = fuera(), uneT = (L, C) => { const s = new C(L.reduce((n, a) => n + a.length, 0)); let o = 0; for (const a of L) { s.set(a, o); o += a.length; } return s; };
  const mallasG = new Map(); let tri = 0, vert = 0, capa0;
  for (const [clave, g] of grupos) {
    if (!g.n) continue; const pos = uneT(g.pos, Float32Array), e = alto.k; for (let i = 0; i < pos.length; i += 3) { pos[i] *= e; pos[i + 1] = pos[i + 1] * e + alto.y; pos[i + 2] *= e; } const at = { POSITION: glb.dato(pos, 'VEC3', { destino: 34962, rango: true }) }; let indices;
    if (g.mat.tipo === 'fibra' && capa0) { for (const k in capa0.at) at[k] ??= capa0.at[k]; indices = capa0.indices; tri += capa0.n; vert += g.n; } else { // las capas de fibra solo se distinguen en la posición
    at.NORMAL = glb.dato(uneT(g.nor, Float32Array), 'VEC3', { destino: 34962 });
    if (g.tan.length) at.TANGENT = glb.dato(uneT(g.tan, Float32Array), 'VEC4', { destino: 34962 }); if (g.uv.length) at.TEXCOORD_0 = glb.dato(uneT(g.uv, Float32Array), 'VEC2', { destino: 34962 }); if (g.col.length) at.COLOR_0 = glb.dato(uneT(g.col, Uint16Array), 'VEC4', { destino: 34962, normalizado: true });
    at.JOINTS_0 = glb.dato(uneT(g.jo, Uint8Array), 'VEC4', { destino: 34962 }); at.WEIGHTS_0 = glb.dato(uneT(g.we, Uint8Array), 'VEC4', { destino: 34962, normalizado: true }); const idx = uneT(g.idx, Uint32Array); tri += idx.length / 3; vert += g.n; indices = glb.dato(idx, 'SCALAR', { destino: 34963 }); if (g.mat.tipo === 'fibra') capa0 = { at, indices, n: idx.length / 3 }; }
    const p = { attributes: at, indices, material: await materialG(clave, g.mat) }; if (g.mandos.length) p.targets = g.mor.map(L => { const a = uneT(L, Float32Array); for (let i = 0; i < a.length; i++) a[i] *= e; return { POSITION: glb.dato(a, 'VEC3', { destino: 34962, rango: true }) }; });
    const k = JSON.stringify(g.mandos); if (!mallasG.has(k)) mallasG.set(k, { mandos: g.mandos, prim: [] }); mallasG.get(k).prim.push(p);
  }
  const pon = (n, M) => { const p = V(), q = new THREE.Quaternion(), s = V(); M.decompose(p, q, s); n.translation = p.toArray(); n.rotation = q.toArray(); n.scale = s.toArray(); return n; }, nh = huesos.length, j = glb.j; if (nh > 255) throw Error('demasiados huesos: ' + nh);
  huesos.forEach(h => j.nodes.push(pon({ name: h.nombre }, h.en(fi)))); huesos.forEach((h, i) => { if (h.padre >= 0) (j.nodes[h.padre].children ||= []).push(i); });
  const ibm = new Float32Array(nh * 16); W0.forEach((W, i) => F.clone().multiply(W).invert().toArray(ibm, i * 16)); j.skins.push({ inverseBindMatrices: glb.dato(ibm, 'MAT4'), joints: huesos.map((_, i) => i), skeleton: 0 });
  const arm = j.nodes.push(pon({ name: 'Armature', children: [0] }, F)) - 1, hijos = [arm]; for (const q of mallasG.values()) { q.nodo = j.nodes.push({ name: q.mandos.length ? (q.mandos[0][0] === 'v' ? 'Pelo' : 'Cuerpo') : 'Piezas', mesh: j.meshes.push({ name: 'malla', primitives: q.prim, ...(q.mandos.length && { weights: q.mandos.map(() => 0), extras: { targetNames: q.mandos.map(([a, b]) => a === 'v' ? 'viento_' + b : 'respira') } }) }) - 1, skin: 0 }) - 1; hijos.push(q.nodo); }
  j.scenes.push({ name: m.f.nombre || 'Marioneta', nodes: [j.nodes.push({ name: m.f.nombre || 'Marioneta', children: hijos }) - 1] }); j.asset.extras = { nombre: m.f.nombre, que: m.f.que, clips: tomas.map(t => ({ nombre: t.nombre, bucle: t.bucle })) };
  // Clips: por hueso y propiedad, quitando los fotogramas que se adivinan con sus vecinos.
  const tiempos = new Map(), escala0 = huesos.map(h => V().setFromMatrixScale(h.en(fi)).toArray());
  for (const t of tomas) {
    const an = { name: t.nombre, samplers: [], channels: [] }, n = t.F.length, C = huesos.map(() => ({ t: new Float32Array(n * 3), r: new Float32Array(n * 4), s: new Float32Array(n * 3) })), p = V(), q = new THREE.Quaternion(), s = V();
    t.F.forEach((f, i) => huesos.forEach((h, k) => { h.en(f).decompose(p, q, s); const c = C[k]; if (i && q.x * c.r[i * 4 - 4] + q.y * c.r[i * 4 - 3] + q.z * c.r[i * 4 - 2] + q.w * c.r[i * 4 - 1] < 0) q.set(-q.x, -q.y, -q.z, -q.w); p.toArray(c.t, i * 3); q.toArray(c.r, i * 4); s.toArray(c.s, i * 3); }));
    const canal = (d, k, tol, nodo, camino, seco) => { const ks = seco ? Array.from({ length: n }, (_, i) => i).filter(i => !i || i === n - 1 || d[i * k] !== d[i * k - k]) : claves(d, k, n, tol), T = new Float32Array(ks.map(i => i / FPS)), id = T.join(); if (!tiempos.has(id)) tiempos.set(id, glb.dato(T, 'SCALAR', { rango: true })); const v = new Float32Array(ks.length * k); ks.forEach((i, z) => v.set(d.subarray(i * k, i * k + k), z * k)); const o = camino === 'rotation' ? Int16Array.from(v, x => Math.round(lim(x, -1, 1) * 32767)) : v; an.channels.push({ sampler: an.samplers.push({ input: tiempos.get(id), output: glb.dato(o, camino === 'weights' ? 'SCALAR' : k === 4 ? 'VEC4' : 'VEC3', { normalizado: camino === 'rotation' }), ...(seco && { interpolation: 'STEP' }) }) - 1, target: { node: nodo, path: camino } }); };
    C.forEach((c, k) => { canal(c.t, 3, 4e-4, k, 'translation'); canal(c.r, 4, 4e-4, k, 'rotation'); if (c.s.some((v, i) => Math.abs(v - escala0[k][i % 3]) > 1e-3)) canal(c.s, 3, 1e-3, k, 'scale', salta.has(k)); });
    for (const g of mallasG.values()) if (g.mandos.length) canal(new Float32Array(t.F.flatMap(f => g.mandos.map(([a, b]) => ((a === 'v' ? f.v['xyz'.indexOf(b)] - f0.v['xyz'.indexOf(b)] : f.i[b] - f0.i[b]) / REF)))), g.mandos.length, 4e-3, g.nodo, 'weights');
    j.animations.push(an);
  }
  if (padre) padre.add(m.raiz); const bytes = glb.fin(); return { bytes, datos: { base: -alto.y, nombre: m.f.nombre, triangulos: tri, vertices: vert, huesos: nh, clips: tomas.map(t => ({ nombre: t.nombre, segundos: (t.F.length - 1) / FPS, bucle: t.bucle })), mb: +(bytes.length / 1048576).toFixed(1) } };

  async function materialG(clave, q) {
    const M = { name: clave, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 } }, P = M.pbrMetallicRoughness;
    if (q.tipo === 'fibra') { tex.fibra ??= glb.textura(await png(fibra(512), 512, 512), 'image/png', 'fibra'); const v = (.5 + .62 * q.t + .06) * 1.12; P.baseColorFactor = [v, v, v, 1].map(x => Math.min(1, x)); P.baseColorTexture = { index: tex.fibra }; if (q.t) { M.alphaMode = 'MASK'; M.alphaCutoff = +(q.t * .97).toFixed(3); } glb.usa('KHR_materials_sheen'); M.extensions = { KHR_materials_sheen: { sheenColorFactor: [.45, .42, .4], sheenRoughnessFactor: .5 } }; }
    if (q.tipo === 'pelo') { P.roughnessFactor = .85; glb.usa('KHR_materials_sheen'); M.extensions = { KHR_materials_sheen: { sheenColorFactor: [.3, .28, .27], sheenRoughnessFactor: .5 } }; }
    if (q.tipo === 'liso') { P.roughnessFactor = q.rug; P.metallicFactor = q.met; if (q.doble) M.doubleSided = true; if (q.luz) emite(M, q.luz); if (q.deja) { M.alphaMode = 'BLEND'; P.baseColorFactor = [1, 1, 1, q.deja]; } }
    if (q.tipo === 'halo') { P.baseColorFactor = [0, 0, 0, 1]; P.baseColorTexture = { index: tex[q.img] ??= glb.textura(await png(q.pix(128), 128, 128), 'image/png', q.img) }; M.alphaMode = 'BLEND'; M.doubleSided = true; emite(M, q.luz); M.emissiveTexture = { index: tex[q.img] }; M.extras = { hocusBlend: 'additive' }; }
    if (q.tipo === 'horno') { const T = tex[q.tex]; P.baseColorTexture = { index: T.color }; P.metallicRoughnessTexture = { index: T.orm }; P.metallicFactor = 1; M.occlusionTexture = { index: T.orm }; if (T.normal !== undefined) M.normalTexture = { index: T.normal }; if (T.luz !== undefined) { emite(M, [4, 4, 4]); M.emissiveTexture = { index: T.luz }; } if (q.corta) { M.alphaMode = 'MASK'; M.alphaCutoff = .5; M.doubleSided = true; } }
    if (q.barniz) { glb.usa('KHR_materials_clearcoat'); M.extensions = { ...M.extensions, KHR_materials_clearcoat: { clearcoatFactor: q.barniz, clearcoatRoughnessFactor: q.barniz === 1 ? .05 : .25 } }; }
    return glb.j.materials.push(M) - 1;
  }
  function emite(M, c) { const k = Math.max(1, ...c); M.emissiveFactor = c.map(v => v / k); if (k > 1) { glb.usa('KHR_materials_emissive_strength'); M.extensions = { ...M.extensions, KHR_materials_emissive_strength: { emissiveStrength: k } }; } }
  // Halos y llamas: una lámina de luz de cara al público.
  function brillo(o, M, h) { const p = V().setFromMatrixPosition(M), s = V().setFromMatrixScale(M).x; lamina(p, s, s, 0, h, { tipo: 'halo', img: 'halo', luz: o.material.color.toArray(), pix: n => pixeles(n, (x, y) => { const v = Math.max(0, 1 - Math.hypot(x, y)) ** 2.6; return [1, 1, 1, v]; }) }); }
  function llama(o, M, h) { const p = V().setFromMatrixPosition(M), s = V().setFromMatrixScale(M).y; lamina(p, s * .55, s * 1.3, s * .5, h, { tipo: 'halo', img: 'llama', luz: [1.6, 1.6, 1.6], pix: n => pixeles(n, (x, y) => { y = (.5 - y / 2) * 1.15; const w = .62 * Math.sqrt(Math.max(0, y - .05)) * Math.max(0, 1 - y) ** .7 * 1.9, d = w > .01 ? 1 - suave(w * .25, w, Math.abs(x)) : 0, k = suave(.1, .9, d), z = suave(.05, .24, y); return [[.15, 1], [.25, .42 + .44 * k], [.9, .08 + .42 * k]].map(([a, b]) => a + (b - a) * z).concat(d * suave(.05, .09, y) * (y < 1)); }) }); }
  function lamina(p, w, a, sube, h, mat) { mete(grupo('halo' + mat.img + mat.luz.map(v => v.toFixed(2)), mat), { pos: new Float32Array([-w / 2, sube - a / 2, 0, w / 2, sube - a / 2, 0, w / 2, sube + a / 2, 0, -w / 2, sube + a / 2, 0]), nor: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), idx: [0, 1, 2, 0, 2, 3], M: new THREE.Matrix4().makeTranslation(p.x, p.y, p.z + .02), w: () => [[h, 1]] }); }
  function oculta(o) { for (let q = o; q && q !== m.raiz; q = q.parent) if (!vistos.has(q)) return true; return false; }
}

// Los brazos de cada estilo, con el mismo trato. Cada uno recibe su propia pose de descanso para poder moverlos por separado.
function brazos(m) {
  return [...(m.brazos || []).map(j => { j.b = { ...j.b, reposo: [...j.b.reposo] }; return { l: j.lado, d: j.b, uB: j.uB, mano: j.mano, h: [j.b.x, j.b.y, j.b.z ?? 0] }; }), ...(m.miembros || []).map(j => { if (j.rep) j.rep = [...j.rep]; else j.q = { ...j.q, reposo: [...j.q.reposo] }; const pata = !!(j.q.apoya || j.q.pierna || j.q.pata), cola = !!(j.q.cola || j.q.menea);
    return { l: j.l, d: j.rep ? { reposo: j.rep } : j.q, uB: j.uB, mano: j.mano, h: j.q.nace, fija: pata || cola || !!j.lleva || !!j.q?.firme, suelta: !!j.q?.suelta, tipo: pata ? 'Leg' : cola ? 'Tail' : 'Arm' }; })];
}
const local = (f, i) => { const T = f.T, o = i * 10, e = f.oc?.has(i) ? .001 : 1; return new THREE.Matrix4().compose(V(T[o], T[o + 1], T[o + 2]), new THREE.Quaternion(T[o + 3], T[o + 4], T[o + 5], T[o + 6]), V(T[o + 7] * e, T[o + 8] * e, T[o + 9] * e)); };
// Marco de un miembro blando en el punto t de su curva (la misma cuenta que hace el sombreado).
function curva(a, t, L) { const [A, B, C, D] = [0, 3, 6, 9].map(i => V().fromArray(a, i)), u = 1 - t, c = V().addScaledVector(A, u * u * u).addScaledVector(B, 3 * u * u * t).addScaledVector(C, 3 * u * t * t).addScaledVector(D, t * t * t), T = V().addScaledVector(V().subVectors(B, A), u * u).addScaledVector(V().subVectors(C, B), 2 * u * t).addScaledVector(V().subVectors(D, C), t * t), v = T.length() * 3 / L; T.normalize(); const X = V(0, .02, 1).cross(T).normalize(), Z = V().crossVectors(T, X); return new THREE.Matrix4().makeBasis(X, T.clone().multiplyScalar(-lim(v, .2, 3)), Z).setPosition(c); }
export function compacta(ix, N) { const mapa = new Int32Array(N).fill(-1), de = [], idx = new Uint32Array(ix.length); for (let i = 0; i < ix.length; i++) { if (mapa[ix[i]] < 0) { mapa[ix[i]] = de.length; de.push(ix[i]); } idx[i] = mapa[ix[i]]; } return { de, idx }; }
export function elige(a, de, k) { const s = new a.constructor(de.length * k); for (let i = 0; i < de.length; i++) for (let j = 0; j < k; j++) s[i * k + j] = a[de[i] * k + j]; return s; }
const tono = a => ([r, g, b]) => { if (Math.abs(a) < .001) return [r, g, b]; const k = .57735, c = Math.cos(a), s = Math.sin(a), d = k * (r + g + b) * k * (1 - c); return [r * c + (k * b - k * g) * s + d, g * c + (k * r - k * b) * s + d, b * c + (k * g - k * r) * s + d].map(v => Math.max(0, v)); };
export function tangentes(p, n, uv, idx) { const T = new Float32Array(p.length); for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], u1 = uv[b * 2] - uv[a * 2], v1 = uv[b * 2 + 1] - uv[a * 2 + 1], u2 = uv[c * 2] - uv[a * 2], v2 = uv[c * 2 + 1] - uv[a * 2 + 1], s = Math.sign(u1 * v2 - u2 * v1) || 1; for (let k = 0; k < 3; k++) { const d = ((p[b * 3 + k] - p[a * 3 + k]) * v2 - (p[c * 3 + k] - p[a * 3 + k]) * v1) * s; for (const q of [a, b, c]) T[q * 3 + k] += d; } }
  for (let i = 0; i < T.length; i += 3) { const d = T[i] * n[i] + T[i + 1] * n[i + 1] + T[i + 2] * n[i + 2]; for (let k = 0; k < 3; k++) T[i + k] -= n[i + k] * d; const l = Math.hypot(T[i], T[i + 1], T[i + 2]); if (l > 1e-12) for (let k = 0; k < 3; k++) T[i + k] /= l; else T[i] = 1; } return T; }
function claves(d, k, n, tol) { const S = [0]; let a = 0; for (let i = 2; i < n; i++) { let mal = false; for (let q = a + 1; q < i && !mal; q++) { const t = (q - a) / (i - a); for (let c = 0; c < k; c++) if (Math.abs(d[a * k + c] + (d[i * k + c] - d[a * k + c]) * t - d[q * k + c]) > tol) { mal = true; break; } } if (mal) { a = i - 1; S.push(a); } } if (n > 1) { let fijo = S.length === 1; if (fijo) for (let c = 0; c < k; c++) if (Math.abs(d[c] - d[(n - 1) * k + c]) > tol) fijo = false; S.push(n - 1); } return S; }
function lineal(d) { const s = new Uint8Array(d.length); for (let i = 0; i < d.length; i++) { if (i % 4 === 3) { s[i] = 255; continue; } const l = (d[i] / 255) ** 2; s[i] = 255 * (l <= .0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - .055); } return s; }
function pixeles(n, f) { const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = f((x + .5) / n * 2 - 1, (y + .5) / n * 2 - 1); for (let k = 0; k < 4; k++) d[(y * n + x) * 4 + k] = lim(c[k], 0, 1) * 255; } return d; }
// Dibujo de fibras que se repite: el color es el grumo y la transparencia, la altura de cada fibra.
function fibra(n) { const q = 20, az = dado(7), C = Float32Array.from({ length: q ** 3 * 4 }, (_, i) => i % 4 === 3 ? .45 + .55 * az() : az()), w = v => (v % q + q) % q, d = new Uint8Array(n * n * 4), Z = 9.5; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / n * q, Y = y / n * q, i = X | 0, j = Y | 0; let m = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) { const r = (w(i + a) + q * (w(j + b) + q * w(9 + e))) * 4, D = Math.hypot(i + a + C[r] - X, j + b + C[r + 1] - Y, 9 + e + C[r + 2] - Z); m = Math.max(m, C[r + 3] * (1 - D * .85)); } const g = 255 * (.93 + .07 * az()), o = (y * n + x) * 4; d[o] = d[o + 1] = d[o + 2] = g; d[o + 3] = lim(m * 1.176, 0, 1) * 255; } return d; }

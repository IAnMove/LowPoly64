// Sews a whole puppet out of its sheet: a body of any build, its clothes, the
// limbs with their pose, one or more heads, and the pieces that make it unique.
// It moves and speaks like the puppets of the theatre.
import * as THREE from 'three';
import { ellipsoid, capsule, box, ring, sculpt, touch } from '../mesh.js';
import { strands } from '../fabric.js';
import { Spring } from '../puppet.js';
import { dress, seat, sew } from './cloth.js';
import { garment, sleevesOf } from './clothes.js';
import { makeHead } from './head.js';
import { around, backwards, clamp, closeGaps, forms, ICONS, lerp, mix, path, print, sheet, smax, smin } from './shapes.js';

const V = (...a) => new THREE.Vector3(...a), T0 = V(), UNIT = 0.56;
const TONES = { deep: 80, low: 115, mid: 165, high: 225, squeaky: 300 };
// Where the hand goes from the shoulder, in lengths of the arm, and how far it moves when it talks.
const POSES = {
  front: [0.3, -0.58, 0.5, 1], down: [0.22, -0.9, 0.12, 0.5], low: [0.4, -0.66, 0.46, 0.5], hips: [0.06, -0.62, 0.22, 0.12], up: [0.32, 0.86, 0.14, 0.4], wave: [0.62, 0.42, 0.3, 0.9], wide: [0.96, 0.02, 0.18, 0.5],
  point: [0.12, -0.1, 0.96, 0.4], crossed: [-0.42, -0.5, 0.5, 0.1], chin: [-0.3, 0.05, 0.62, 0.15], hold: [0.16, -0.4, 0.74, 0.35], behind: [-0.1, -0.7, -0.5, 0.05],
};

const PLAYED = /\b(teclado|piano|xilofono|xilófono|marimba|bateria|batería|tambor|mesa|mostrador|puesto|keyboard|xylophone|drums?|drum ?kit|desk|table|counter|stall)\b/i; // They stand in front, never under who uses them.
const WORN_BELOW = /pat[ií]n|skate|rueda|wheel|esqu[ií]|\bskis?\b|zanco|stilt|rollerblade|snowshoe|raqueta/i;
const UMBRELLA = /paraguas|sombrilla|umbrella|parasol/i;
// A wide roof on a long handle, whatever its name.
const roof = q => !!q && (UMBRELLA.test(q.what ?? '') || q.forms.some(e => ['dome', 'cone'].includes(e.t) && e.r[0] * q.size > 0.9 && (e.p?.[1] ?? 0) > 1.2));
const VEHICLE = /\b(moto|motocicleta|bici|bicicleta|triciclo|scooter|coche|tractor|barca|barco|trineo|motorbike|bike|bicycle|motorcycle|car|boat|sled)\b(?!\s+(helmet|bell|basket|wheels?|horn|lights?|lamp|seat|chain|pump|gloves?|keys?|jacket)\b)/i;
const wheel = q => q.behind && !q.mirror && !q.n && /\b(cola|tail|abanico|fan)\b/i.test(q.what ?? '') && q.forms.some(p => p.t === 'sheet');
const TOPS = ['suit', 'tshirt', 'shirt', 'jumper', 'vest', 'jacket', 'coat', 'robe', 'dress', 'armour'], LOOSE = ['cape', 'scarf', 'bowtie', 'necklace', 'ruff', 'collar', 'tutu', 'skirt'];

/** The body as a distance, with the measures that the clothes ask for. */
function torso(b, legs) {
  const H = (legs ? 1.18 : 1.5) * b.height, S = 0.6;
  let d, top = 0, bottom = -H;
  if (b.custom && b.forms.length) {
    const F = forms(b.forms, { u: UNIT, color: b.color }); F.pieces = closeGaps(F.pieces); const box3 = around(F.pieces, 0, 3.2);
    d = (x, y, z) => { let e = 9; for (const p of F.pieces) e = p.k ? smin(e, p.d(x, y, z), p.k) : Math.min(e, p.d(x, y, z)); for (const c of F.cuts) e = Math.max(e, -c(x, y, z)); return e; };
    bottom = Math.min(-0.4, box3[1]);
    top = clamp(box3[4], -0.6, 0.6);
  } else if (b.stance === 'four') {
    const R = 0.42 * b.waist, l = 0.95 * b.height;
    bottom = -R * 2 - 0.1;
    const parts = [ellipsoid(0, -R - 0.02, 0.18, R * b.shoulders, R * 1.05, R * 1.05), ellipsoid(0, -R - 0.05, -l, R * b.hips, R, R), capsule([0, -R - 0.05 - b.belly * 0.12, 0.1], [0, -R - 0.06 - b.belly * 0.1, -l], R * 0.86, R * 0.84), capsule([0, -R, 0.2], [0, 0.06, 0.34], R * 0.62, R * 0.45)];
    d = (x, y, z) => parts.reduce((e, f) => smin(e, f(x, y, z), 0.16), 9);
  } else {
    // A turned shape through five widths, flattened from front to back.
    const K = b.square > 0.3 ? [[0, b.shoulders * 0.62], [0.1, b.shoulders * 0.93], [0.2, b.shoulders], [0.56, b.waist], [0.84, b.hips], [1, b.hips * 0.93]] : [[0, b.shoulders * 0.42], [0.09, b.shoulders * 0.78], [0.22, b.shoulders * 0.98], [0.54, b.waist], [0.82, b.hips], [1, b.hips * 0.85]], width = t => { t = clamp(t, 0, 1); let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const [a, b2] = [K[i], K[i + 1]], u = (t - a[0]) / (b2[0] - a[0]), slope = j => j < 1 || j > K.length - 2 ? 0 : (K[j + 1][1] - K[j - 1][1]) / (K[j + 1][0] - K[j - 1][0]), h = b2[0] - a[0], u2 = u * u, u3 = u2 * u; return ((2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * slope(i) + (3 * u2 - 2 * u3) * b2[1] + (u3 - u2) * h * slope(i + 1)) * S; };
    const pow = 2 + 5 * b.square, inv = 1 / pow;
    d = (x, y, z) => {
      const t = -y / H, w = width(t), k = b.square > 0.5 ? 0.8 : 0.68, bulge = b.belly * 0.3 * Math.exp(-(((t - 0.62) / 0.24) ** 2)), dz = Math.max(0.2, Math.min(0.72, w * k)) + bulge * 0.5, q = z - bulge * 0.5;
      const e = ((Math.abs(x / w) ** pow + Math.abs(q / dz) ** pow) ** inv - 1) * Math.min(w, dz) * 0.8;
      return smax(e, Math.max(y - 0.02, bottom - y), b.square > 0.5 ? 0.1 : 0.24);
    };
    if (b.forms.length) { const F = forms(b.forms, { u: UNIT, color: b.color }), plain = d; d = (x, y, z) => { let e = plain(x, y, z); for (const p of F.pieces) e = smin(e, p.d(x, y, z), Math.max(p.k, 0.02)); for (const c of F.cuts) e = Math.max(e, -c(x, y, z)); return e; }; }
  }
  const N = 60, y0 = top + 0.12, y1 = bottom - 0.12, table = f => { const T = Array.from({ length: N + 1 }, (_, i) => f(lerp(y0, y1, i / N))); return y => { const u = clamp((y - y0) / (y1 - y0), 0, 1) * N, i = Math.min(N - 1, u | 0); return lerp(T[i], T[i + 1], u - i); }; };
  // A ray that misses leaves a small measure, not a far one.
  const reach = (o, w) => { let t = 0; for (let i = 0; i < 120; i++) { const e = d(o[0] + w[0] * t, o[1], o[2] + w[2] * t); if (e < 0.004) return 3 - t; t += Math.max(0.006, e * 0.8); if (t > 3) break; } return 0.1; };
  return { d, top, bottom, rx: table(y => reach([3, y, 0], [-1, 0, 0])), front: table(y => reach([0, y, 3], [0, 0, -1])), back: table(y => reach([0, y, -3], [0, 0, 1])), frontAt: (x, y) => reach([x, y, 3], [0, 0, -1]) };
}

const HAND = {
  // Half the size of a head; the wrist is at the origin and the fingers go down.
  hand: s => [{ d: ellipsoid(0, -0.1, 0, 0.115, 0.13, 0.075) }, ...[-1, 0, 1].map(i => ({ d: capsule([i * 0.06, -0.17, 0], [i * 0.1, -0.31 + Math.abs(i) * 0.02, 0.045], 0.043, 0.046), k: 0.035 })), { d: capsule([-s * 0.08, -0.07, 0.02], [-s * 0.19, -0.15, 0.07], 0.042), k: 0.04 }],
  mitten: s => [{ d: ellipsoid(0, -0.15, 0, 0.13, 0.18, 0.09) }, { d: capsule([-s * 0.08, -0.08, 0.02], [-s * 0.18, -0.17, 0.06], 0.05), k: 0.04 }],
  fist: s => [{ d: ellipsoid(0, -0.12, 0, 0.15, 0.14, 0.13) }, ...[-1.5, -0.5, 0.5, 1.5].map(i => ({ d: ellipsoid(i * 0.062, -0.21, 0.05, 0.042, 0.05, 0.07), k: 0.02 })), { d: capsule([-s * 0.12, -0.08, 0.08], [s * 0.03, -0.12, 0.14], 0.04), k: 0.02 }],
  claw: s => [{ d: ellipsoid(0, -0.1, 0, 0.12, 0.13, 0.08) }, ...[-1, 0, 1].flatMap(i => [{ d: capsule([i * 0.06, -0.17, 0], [i * 0.12, -0.29, 0.05], 0.045), k: 0.03 }, { d: capsule([i * 0.12, -0.31, 0.06], [i * 0.14, -0.43, 0.11], 0.034, 0.008), nail: 1 }]), { d: capsule([-s * 0.08, -0.07, 0.02], [-s * 0.19, -0.15, 0.07], 0.042), k: 0.04 }],
  paw: () => [{ d: ellipsoid(0, -0.12, 0, 0.16, 0.15, 0.12) }, ...[-1, 0, 1].map(i => ({ d: ellipsoid(i * 0.085, -0.22, 0.04, 0.058, 0.065, 0.075), k: 0.025 }))],
  fin: s => [{ d: ellipsoid(s * 0.04, -0.24, 0, 0.17, 0.32, 0.045) }],
  wing: s => [0, 1, 2, 3].map(i => ({ d: ellipsoid(s * (0.02 + i * 0.09), -0.34 + i * 0.09, -0.01 * i, 0.075, 0.34 - i * 0.05, 0.04), k: 0.03 })),
  hoof: () => [{ d: capsule([0, -0.02, 0], [0, -0.17, 0], 0.115, 0.15), nail: 2 }],
  // A boxing glove: a big round fist with its thumb and a tight cuff.
  boxing: s => [{ d: ellipsoid(0, -0.24, 0.03, 0.19, 0.2, 0.18) }, { d: capsule([-s * 0.12, -0.12, 0.1], [-s * 0.13, -0.24, 0.17], 0.065), k: 0.025 }, { d: capsule([0, -0.06, 0], [0, 0.05, 0], 0.115), k: 0.02 }],
  pincer: () => [{ d: ellipsoid(0, -0.13, 0, 0.18, 0.17, 0.12) }, { d: path([[-0.08, -0.18, 0], [-0.2, -0.38, 0], [-0.02, -0.58, 0]], 0.12, 0.025), k: 0.05 }, { d: path([[0.09, -0.18, 0], [0.2, -0.34, 0], [0.07, -0.52, 0]], 0.09, 0.022), k: 0.04 }],
  hook: () => [{ d: ellipsoid(0, -0.04, 0, 0.11, 0.07, 0.11) }, { d: path([[0, -0.08, 0], [0, -0.26, 0], [0.12, -0.38, 0], [0.22, -0.26, 0]], 0.032, 0.014), hard: 1 }],
};
const NAIL = 0xf2e8d0;

// Rider and animal: two whole puppets that live as one. The rider sits on the back and goes where the animal goes.
export function sewPuppet(f) {
  // A thing that says where the body touches it: the body goes there.
  const under = f.body && !f.mount && f.pieces.find(q => !q.n && q.touch && (q.touch.seat || !q.mirror && (q.touch['right foot'] || q.touch['left foot'])));
  if (under) return f.body.stance === 'four' ? aboard(f, under) : resting(f, under);
  const cycle = f.body && f.legs?.count === 2 && f.body.stance !== 'four' && f.pieces.find(q => !q.n && !q.mirror && CYCLE.test(q.what ?? '') && q.forms.length > 4);
  if (cycle && !f.mount) return pedalling(f, cycle);
  if (!f.mount) return sew1(f);
  const steed = sew1({ ...f.mount, yaw: 1, place: [0, 0, 0] }), S = steed.torso, k = clamp(0.95 / (f.mount.scale ?? 1.25), 0.68, 1.1); let z = S ? S.long ? -0.6 * S.long : -0.12 : 0;
  let y = 1.6, wide = 0.5;
  if (S) { while (y > -0.8 && S.d(0, y, z) > 0) y -= 0.02; wide = 1.6; while (wide > 0.1 && S.d(wide, y - 0.25, z) > 0) wide -= 0.02; } else y = steed.top;
  // On its saddle or its shell, if it has one.
  steed.body.rotation.set(0, 0, 0);
  steed.root.updateMatrixWorld(true);
  const names = new Set(f.mount.pieces.filter(q => q.on === 'body' && q.behind && !q.mirror && !q.n).map(q => q.what)), floor = steed.body.getWorldPosition(V()), bare = y, seats = steed.body.children.filter(o => names.has(o.name));
  // The middle of a big shell is where one sits.
  for (const o of seats) { const e = new THREE.Box3().setFromObject(o), c = e.getCenter(V()), size = e.getSize(V()); if (size.x > wide * 1.2 && size.z > 0.6 && size.y > 0.6 && Math.abs(c.x - floor.x) < 0.3) z = c.z - floor.z; }
  const down = new THREE.Raycaster(V(0, 4, z).add(floor), V(0, -1, 0));
  for (const o of seats) o.traverse(e => { if (!e.isMesh) return; const skin = new THREE.Mesh(e.geometry); skin.matrixWorld.copy(e.matrixWorld); for (const hit of down.intersectObject(skin, false)) y = Math.max(y, hit.point.y - floor.y); });
  const m = sew1({ ...f, flies: false, legs: f.legs && { ...f.legs, count: Math.min(2, f.legs.count), pose: y - bare > 0.3 ? 'sit' : 'ride', astride: wide / k } }), up = new THREE.Group(), step = m.step;
  while (m.root.children.length) up.add(m.root.children[0]);
  up.scale.setScalar(k);
  up.position.set(0, y - (m.torso?.bottom ?? 0) * k - 0.06, z);
  steed.body.add(up);
  m.root.add(steed.root);
  steed.look = m.look;
  for (const arm of steed.arms) arm.rod.visible = false;
  m.step = (dt, t) => { steed.step(dt, t + 1.3); step(dt, t); };
  m.step(0.05, 0);
  m.root.position.y = 0;
  return m;
}
const UP = V(0, 1, 0), radians = turn => new THREE.Euler(...(turn ?? [0, 0, 0]).map(v => v * Math.PI / 180));
/** The points of `names` on a thing, in the units of the puppet. */
const points = (q, ...names) => names.map(k => q.touch[k]).filter(Boolean).map(p => V(...p).multiplyScalar(UNIT * q.size).applyEuler(radians(q.turn)));
const mean = L => L.reduce((sum, p) => sum.add(p), V()).divideScalar(L.length || 1);
/** The one at the left of the picture is for the first limb, so that they never cross. */
const pairUp = (L, name, q) => L.length > 1 ? [...L].sort((a, b) => a.x - b.x) : q.touch['left ' + name] ? [undefined, L[0]] : [L[0]];
// Who goes on four paws has all of them on the thing, that lies along its body.
function aboard(f, q) {
  const parts = f.pieces.filter(p => p === q || p.spot === 'ground' && !p.n && !p.touch && !p.beside), m = sew1({ ...f, flies: false, pieces: f.pieces.filter(p => !parts.includes(p)) }), machine = new THREE.Group(), still = { uLargoPelo: { value: 1 }, uTono: { value: 0 }, uViento: { value: V() } };
  for (const p of parts) {
    const F = forms(p.forms, { u: UNIT * p.size, color: p.color }), o = sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.03 * p.size, 0.018, 0.032) }, p.fabric, still, { color: p.color }), g = new THREE.Group();
    o.rotation.copy(radians(p.turn)); g.add(o); g.name = p.what; if (p !== q) g.position.set(...[p.shift?.[0] ?? 0, p.shift?.[1] ?? 0, p.deep ?? 0].map(v => v * UNIT * q.size));
    machine.add(g);
  }
  machine.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(machine), size = box.getSize(V()), across = size.x > size.z, paws = m.paws ?? { x: 0.3, front: 0.35, back: -0.8 }, P = points(q, 'right foot', 'left foot', 'right hand', 'left hand', 'seat'), top = Math.min(...P.map(p => p.y)) - box.min.y;
  const k = clamp(Math.max((paws.front - paws.back + 0.3) / Math.max(size.x, size.z), (paws.x * 2 + 0.35) / Math.min(size.x, size.z)), 0.7, 3), middle = box.getCenter(V()), inner = new THREE.Group();
  inner.add(...machine.children); inner.position.set(-middle.x, -box.min.y, -middle.z);
  const turned = new THREE.Group(); turned.add(inner); turned.rotation.y = across ? Math.PI / 2 : 0; turned.scale.setScalar(k); turned.position.z = (paws.front + paws.back) / 2;
  const deck = new THREE.Group(), up = new THREE.Group(); deck.add(turned); deck.rotation.y = f.yaw ?? 0.45;
  while (m.root.children.length) up.add(m.root.children[0]);
  up.position.y = top * k - (m.paws?.y ?? 0); m.root.add(deck, up);
  m.step(0.05, 0);
  m.root.position.y = 0;
  return m;
}
// Skirts and coats are gathered up, so that what carries their owner is seen.
const gathered = c => ['skirt', 'dress', 'coat', 'robe', 'tutu'].includes(c.kind) ? { ...c, kind: c.kind === 'robe' ? 'coat' : c.kind, length: Math.min(c.length, 1) * 0.6, wide: Math.min(c.wide, 1) * 0.72 } : c;
const onFloor = (f, up, machine) => { up.updateMatrixWorld(true); machine.updateMatrixWorld(true); for (const p of f.pieces) if (p.beside) up.traverse(o => { if (o.name !== p.what) return; const box = bulk(o), m = bulk(machine); o.position.y -= box.min.y; o.position.x += p.left ? Math.min(0, m.min.x - 0.1 - box.max.x) : Math.max(0, m.max.x + 0.1 - box.min.x); }); };
// The room a thing takes, without counting the loose hairs.
const bulk = o => { const box = new THREE.Box3(), v = V(); o.updateWorldMatrix(true, true); o.traverse(e => { const a = !e.geometry?.isInstancedBufferGeometry && e.geometry?.attributes.position; if (a) for (let i = 0; i < a.count; i += 1 + (a.count / 600 | 0)) box.expandByPoint(v.fromBufferAttribute(a, i).applyMatrix4(e.matrixWorld)); }); return box; };
// Whoever sits, rides or stands on something goes where it says: hips on the seat, hands on the grips and soles on the points.
function resting(f, q) {
  const seat = points(q, 'seat')[0], hands = points(q, 'right hand', 'left hand'), feet = points(q, 'right foot', 'left foot'), parts = f.pieces.filter(p => p === q || p.spot === 'ground' && !p.n && !p.touch && !p.beside);
  const leg = f.legs ? 0.64 * f.legs.length : 0, base = seat ?? mean(feet), ahead = mean(hands.length ? hands : feet).sub(base); ahead.y = 0; if (hands.length === 1 && Math.abs(ahead.x) > Math.abs(ahead.z)) ahead.x = 0; // One hand at the side does not say where it looks.
  const reach = seat && feet.length ? mean(feet.map(p => V(0, p.distanceTo(seat), 0))).y : 0, wide = torso(f.body, !!f.legs), spread = hands.length > 1 ? hands[0].distanceTo(hands[1]) : hands.length ? 2 * Math.abs(hands[0].x - base.x) : 0, beside = (seat || hands.length === 1) && spread > 0.3 && ahead.length() < spread * 0.75, k = clamp(Math.max(reach > 0.05 && leg ? leg * 0.92 / reach : 1, beside ? (wide.rx(lerp(wide.top, wide.bottom, 0.6)) * 2 + 0.3) / spread : 0), 0.55, 2.4), faces = ahead.length() > 0.12 && (seat || hands.length > 1) ? Math.atan2(ahead.x, ahead.z) : 0;
  const machine = new THREE.Group(), whole = new THREE.Group(), up = new THREE.Group(), still = { uLargoPelo: { value: 1 }, uTono: { value: 0 }, uViento: { value: V() } }; let low = 9;
  for (const p of parts) {
    const F = forms(p.forms, { u: UNIT * p.size, color: p.color }), o = sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.03 * p.size, 0.018, 0.032) }, p.fabric, still, { color: p.color }), g = new THREE.Group();
    o.rotation.copy(radians(p.turn)); g.add(o); g.name = p.what; if (p !== q) g.position.set(...[p.shift?.[0] ?? 0, p.shift?.[1] ?? 0, p.deep ?? 0].map(v => v * UNIT * q.size));
    machine.add(g);
  }
  machine.rotation.y = -faces; machine.scale.setScalar(k); machine.updateMatrixWorld(true);
  low = new THREE.Box3().setFromObject(machine).min.y; machine.position.y = -low;
  const there = p => p.clone().applyAxisAngle(UP, -faces).multiplyScalar(k).add(V(0, -low, 0)), S = there(base), soles = pairUp(feet.map(there), 'foot', q), grips = pairUp(hands.map(there), 'hand', q);
  // Whoever is inside something (a basket, a cockpit) looks out over the edge in front.
  const rays = new THREE.Raycaster(), seen = seat && ahead.length() > 0.45 * UNIT ? -0.8 : -0.35, sight = V(Math.sin(seen), 0, Math.cos(seen)), back = sight.clone().negate(); machine.updateMatrixWorld(true);
  const solid = (from, dir, far) => { rays.set(from, dir); rays.far = far; return rays.intersectObject(machine, true).find(e => !e.object.geometry.isInstancedBufferGeometry); }; // Loose hairs do not count.
  if (seat) {
    let rim = S.y + 0.1; const chest = lerp(wide.bottom, wide.top, 0.7) - wide.bottom, end = S.y + 5; let gap = 0;
    for (let y = rim; y < end && gap < 4; y += 0.06) if (solid(V(S.x, y, S.z).addScaledVector(sight, 3), back, 3)) { rim = y; gap = 0; } else gap++;
    const lift = rim < end - 0.3 ? rim - S.y - chest : 0; if (lift > 0) { S.y += lift; for (const p of soles) if (p) p.y += lift; }
  }
  // Hands that hold or work at something leave the arms of the chair.
  const busy = i => f.arms?.holds[i] || f.pieces.some(p => !parts.includes(p) && p.touch?.[i ? 'left hand' : 'right hand']);
  const bottom = wide.bottom, home = V(S.x, seat ? S.y - bottom - 0.04 : S.y + leg - bottom, S.z), inside = p => p && p.clone().sub(home);
  // Without points for the feet they hang forward from the seat, as far as the floor.
  if (seat && !feet.length) for (const s of [-1, 1]) soles[(s + 1) / 2] = V(S.x + s * 0.2, Math.max(0, S.y - leg * 0.75), S.z + 0.42);
  const m = sew1({ ...f, flies: false, pieces: f.pieces.filter(p => !parts.includes(p)), clothes: seat || feet.length ? f.clothes.map(gathered) : f.clothes, legs: f.legs && { ...f.legs, count: Math.min(2, f.legs.count), at: soles.map(inside) }, reach: grips.map((p, i) => busy(i) ? undefined : inside(p)) });
  while (m.root.children.length) up.add(m.root.children[0]);
  up.position.copy(home);
  // What lies beside the body rests on the seat, never inside it.
  up.updateMatrixWorld(true);
  if (seat) for (const p of f.pieces) if (['hip', 'belly', 'rump'].includes(p.spot) && !p.touch && !parts.includes(p)) up.traverse(o => {
    if (o.name !== p.what || !p.what) return; const box = bulk(o), size = box.getSize(V()); let beside = false; const s = p.left ? -1 : 1;
    // Someone small or a bundle goes beside, not inside who sits.
    if (p.spot === 'hip' && !p.mirror && Math.min(size.x, size.y, size.z) > 0.45) { const room = S.x + s * (wide.rx(lerp(wide.top, wide.bottom, 0.8)) + 0.3), dx = room + s * size.x / 2 - (box.min.x + box.max.x) / 2; beside = true; if (dx * s > 0) { o.position.x += dx; o.position.z += 0.15; box.translate(V(dx, 0, 0.15)); } }
    const c = box.getCenter(V()), hit = solid(V(c.x, c.y + 1.2, c.z), V(0, -1, 0), 1.2 + c.y - box.min.y);
    if (hit && hit.point.y > (beside ? box.min.y : c.y)) o.position.y += hit.point.y - box.min.y;
  });
  // Who goes with it stays on the floor, clear of the thing.
  onFloor(f, up, machine);
  // What hangs behind never reaches under the floor.
  if (seat) for (const p of f.pieces) if (p.spot === 'rump' && !p.touch && p.what) up.traverse(o => { if (o.name !== p.what) return; const box = bulk(o), top = o.getWorldPosition(V()).y; if (box.min.y < 0 && top > 0.2) o.scale.multiplyScalar(Math.max(0.35, top / (top - box.min.y))); });
  whole.add(machine, up); whole.position.y = f.flies ? 0.5 : 0;
  // A boat drawn from side to side is seen from the side.
  const size = around(forms(q.forms, { u: 1 }).pieces, 0, 5), across = !faces && size[3] - size[0] > 1.5 * (size[5] - size[2]);
  whole.rotation.y = seat && !across && ahead.length() > 0.45 * UNIT ? 0.8 : seat ? 0.35 : 0;
  m.root.add(whole);
  m.step(0.05, 0);
  m.root.position.y = 0;
  return m;
}
/** Whether the body can go to the points of a thing that is made apart: two legs or none, and no mount of its own. */
export const canPerch = f => Boolean(f.body) && !f.mount && f.body.stance !== 'four';
/**
 * On a thing that is not sewn with it. `touch` says where the body meets it, in the units of the puppet, from the
 * place where it stands and looking ahead: `y` is the height of the seat, `manos` and `pies` have the side as key.
 */
export function perch(f, touch) {
  const at = L => L && V(...L), seated = touch.sienta === true, wide = torso(f.body, !!f.legs), leg = f.legs ? 0.64 * f.legs.length : 0, y = touch.y ?? 0;
  const home = V(0, seated ? y - wide.bottom - 0.04 : y + leg - wide.bottom, 0), inside = p => p && p.clone().sub(home);
  const soles = [-1, 1].map(s => at(touch.pies?.[s])), grips = [-1, 1].map(s => at(touch.manos?.[s]));
  // Without points for the feet they hang forward from the seat, outside of what it is astride.
  if (seated) soles.forEach((p, i) => { soles[i] = p ?? V((i ? 1 : -1) * clamp((touch.ancho ?? 0) + 0.08, 0.2, 0.6), Math.max(0, y - leg * 0.75), 0.42); });
  // What it brought to sit on would be there twice.
  const own = q => q.touch && Object.keys(q.touch).some(key => key === 'seat' || /foot/.test(key)), kept = f.pieces.filter(q => !own(q));
  const busy = i => f.arms?.holds[i], feet = soles.some(Boolean), m = sew1({ ...f, flies: false, pieces: kept, clothes: seated || feet ? f.clothes.map(gathered) : f.clothes, legs: f.legs && { ...f.legs, count: Math.min(2, f.legs.count), ...(feet && { at: soles.map(inside) }) }, reach: grips.map((p, i) => busy(i) ? undefined : inside(p)) }), up = new THREE.Group();
  while (m.root.children.length) up.add(m.root.children[0]);
  up.position.copy(home);
  m.root.add(up);
  m.step(0.05, 0);
  m.root.position.y = 0;
  return m;
}
// A bicycle or a motorbike goes between the legs, with its rider on the saddle.
const NOT_IT = String.raw`(?!\s+(?:helmet|bell|basket|wheels?|horn|lights?|lamp|seat|chain|pump|gloves?|keys?|jacket)\b)`;
// In English the colour goes before the name: "red bicycle with a basket".
const CYCLE = new RegExp(String.raw`^\W*(?:(?:una?|la|el|a|the)\s+)?(?:moto|motocicleta|bici|bicicleta|triciclo|monociclo|vespa|(?:(?!(?:of|for|on|in)\b)[\w'-]+\s+){0,3}(?:motorbike|motorcycle|bike|bicycle|tricycle|unicycle|scooter))\b${NOT_IT}`, 'i');
function pedalling(f, cycle) {
  const parts = f.pieces.filter(q => q === cycle || q.spot === 'ground' && !q.n && !q.beside), H = 1.05 * f.body.height, machine = new THREE.Group(), whole = new THREE.Group(), up = new THREE.Group();
  const u = UNIT * cycle.size, drawn = parts.map(q => ({ q, F: forms(q.forms, { u: UNIT * q.size, color: q.color }), at: q === cycle ? [0, 0, 0] : [(q.shift?.[0] ?? 0) * u, (q.shift?.[1] ?? 0) * u, (q.deep ?? 0) * u] }));
  const e = around(drawn.find(p => p.q === cycle).F.pieces, 0, 3), across = e[3] - e[0] > e[5] - e[2], long = across ? e[3] - e[0] : e[5] - e[2], tall = e[4] - e[1], i = across ? 0 : 2;
  if (cycle.turn && cycle.spot !== 'ground') cycle.turn = undefined;
  const k = clamp(2.1 * H / Math.max(long, tall * 1.3), 0.6, 2.6), sill = /asiento|sill[ií]n|seat|saddle/i;
  // The handlebar is the highest thing drawn that is not the saddle, and it is in front.
  const middle = q => q.p ?? (q.a ? q.b[1] > q.a[1] ? q.b : q.a : q.path?.at(-1) ?? [0, 0, 0]), bar = [...cycle.forms].sort((a, b) => middle(b)[1] - middle(a)[1]).slice(0, 2).map(middle), named = drawn.find(p => p.q !== cycle && sill.test(p.q.what) && p.at[1] > 0.3 * tall);
  const ahead = named ? Math.sign((e[i] + e[i + 3]) / 2 - named.at[i]) || 1 : Math.sign((bar[0][i] + bar[1][i]) / 2) || 1, single = /monociclo|unicycle/i.test(cycle.what);
  for (const { q, F, at } of drawn) { const o = sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.03 * q.size, 0.018, 0.032) }, q.fabric, { uLargoPelo: { value: 1 }, uTono: { value: 0 }, uViento: { value: V() } }, { color: q.color }), g = new THREE.Group(); g.add(o); g.position.set(at[0], at[1], at[2]); g.name = q.what; if (q.turn) o.rotation.set(...q.turn.map(v => v * Math.PI / 180)); machine.add(g); }
  const seatY = named ? named.at[1] + 0.05 : e[1] + tall * (single ? 1 : /moto|vespa|scooter/i.test(cycle.what) ? 0.62  : /trici|tricycle/i.test(cycle.what) ? 0.56 : 0.84), seatZ = single ? 0 : named ? (named.at[i] - (e[i] + e[i + 3]) / 2) * ahead : -0.17 * long;
  machine.position.set(-(e[0] + e[3]) / 2, -e[1], -(e[2] + e[5]) / 2);
  const turned = new THREE.Group(); turned.add(machine); turned.scale.setScalar(k); turned.rotation.y = across ? -ahead * Math.PI / 2 : ahead > 0 ? 0 : Math.PI;
  const y = Math.max((seatY - e[1]) * k, 0.3), m = sew1({ ...f, flies: false, pieces: f.pieces.filter(q => !parts.includes(q)), legs: { ...f.legs, length: clamp(y / 0.64 * 1.05, 0.5, Math.max(0.5, f.legs.length)), pose: 'ride', astride: 0.12 }, arms: f.arms && { ...f.arms, pose: f.arms.pose.map((p, j) => f.arms.holds?.[j] || p === 'wave' || p === 'up' ? p : 'front') } });
  while (m.root.children.length) up.add(m.root.children[0]);
  up.position.set(0, y - m.torso.bottom - 0.04, seatZ * k); onFloor(f, up, turned);
  whole.add(turned, up); whole.rotation.y = 0.8; m.root.add(whole);
  m.step(0.05, 0);
  m.root.position.y = 0;
  return m;
}
function sew1(f) {
  const root = new THREE.Group(), body = new THREE.Group(), wind = { value: V() }, len = { value: 1 }, tone = { value: 0 }, shared = { uLargoPelo: len, uTono: tone, uViento: wind }, tics = [], heads = [], arms = [];
  root.add(body);
  const covering = [...f.clothes].reverse().find(c => sleevesOf(c) !== 'none');
  const lead = f.heads[0], b = f.body, four = b?.stance === 'four', worn = kind => f.clothes.find(c => c.kind === kind), below = b?.below && !['legs', 'none'].includes(b.below) ? b.below : undefined, legs = !below ? f.legs : undefined;
  // A striped or spotted skin goes on along the bare limbs, in rings if it is striped.
  const hide = c => b?.pattern && !covering && (c === undefined || c === b.color) && !['gradient'].includes(b.pattern.kind) ? { ...b.pattern, kind: b.pattern.kind === 'vstripes' ? 'stripes' : b.pattern.kind } : undefined;
  let B;
  if (b) {
    B = torso(b, legs || below === 'tentacles' || below === 'snail');
    B.neck = clamp(0.21 * f.neck.thick * Math.max(1, lead.size * 0.95), 0.1, Math.max(0.12, B.rx(B.top - 0.12) * 0.85));
    B.feet = legs ? B.bottom - 0.64 * legs.length : B.bottom;
    const bare = ['stripes', 'vstripes', 'checks'].includes(b.pattern?.kind) ? 0.62 : 1;
    const printed = print(b.pattern, b.color, 1.3, 0.032), half0 = b.pattern?.kind === 'gradient' ? (B.top + B.bottom) / 2 : 0, skin = (x, y, z) => printed(x, y - half0, z), chest = b.chest, mid = lerp(B.top, B.bottom, 0.56), H = B.top - B.bottom, paint = chest === undefined ? skin : (x, y, z) => z < 0 ? skin(x, y, z) : mix(chest, skin(x, y, z), (Math.hypot(x / (B.rx(mid) * 0.62 * bare), (y - mid) / (H * 0.4 * bare)) - 0.94) / 0.1);
    // The clothes are cut first: the fur of the body is combed down where they cover it.
    const half = f.clothes.some(c => ['trousers', 'shorts', 'trunks', 'overalls', 'skirt', 'dress', 'tutu', 'suit', 'robe'].includes(c.kind)), outfit = []; // With nothing below, the top comes down to the end.
    let layer = 0, dressed = false;
    for (const c of f.clothes) {
      const g = garment(c, B, { flies: f.flies, under: layer, bare: !dressed, whole: !half, head: 0.56 * lead.size * lead.wide });
      if (!g?.pieces.length) continue;
      if (TOPS.includes(c.kind)) dressed = true;
      if (!LOOSE.includes(c.kind)) layer = g.th;
      outfit.push([c, g]);
    }
    // What is sewn on goes over the clothes.
    const worn = outfit.filter(([c]) => !LOOSE.includes(c.kind) || ['skirt', 'tutu'].includes(c.kind)).map(([, g]) => g);
    B.dressed = (x, y, z) => worn.reduce((e, g) => { let v = 9; for (const p of g.pieces) v = Math.min(v, p.d(x, y, z)); for (const c of g.cuts) v = Math.max(v, -c(x, y, z)); return Math.min(e, v); }, B.d(x, y, z));
    const over = outfit.filter(([c]) => c.kind !== 'cape').map(([, g]) => g), inOutfit = (x, y, z) => over.some(g => g.pieces.some(p => p.d(x, y, z) < 0) && !g.cuts.some(q => q(x, y, z) < 0));
    B.inClothes = over.length ? inOutfit : undefined;
    const covered = (x, y, z) => outfit.some(([, g]) => g.pieces.some(p => p.d(x, y, z) < 0) && !g.cuts.some(q => q(x, y, z) < 0)) ? 0 : 1;
    // Free forms keep their own colour; the rest of the body takes the paint.
    const own = b.forms.length ? forms(b.forms, { u: UNIT, color: b.color }) : { pieces: [] }, P = [{ d: B.d, c: (x, y, z) => { if (b.forms.some(q => q.color !== undefined)) { let e = 0.03, c; for (const p of own.pieces) { const v = p.d(x, y, z); if (v < e) { e = v; c = p.c(x, y, z); } } if (c !== undefined) return c; } return paint(x, y, z); }, fur: covered }];
    // A neck of the body, up to the head.
    if (!four) P.push({ d: capsule([0, B.top - 0.2, 0], [0, B.top + 0.24, 0], B.neck), k: 0.1, c: f.neck.color, fur: 1 });
    const bx = around(P, 0.09, 3.2), m = sculpt({ pieces: P, box: bx, cell: clamp((bx[4] - bx[1]) / 52, 0.026, 0.045) });
    dress(m, body, b.fabric, shared, { color: b.color, tips: b.tips, area: 1.5 * clamp(B.rx(mid) / 0.6, 0.6, 1.6), seam: b.fabric === 'fleece' && !f.clothes.length ? 0.6 : 0 });
    for (const [c, g] of outfit) body.add(sew({ pieces: g.pieces, cuts: g.cuts, cell: g.fine ? 0.018 : 0.03, box: undefined }, g.fabric, shared, { color: c.color, area: 0.8, ...(c.kind === 'badge' && { small: true }) }));
  }
  const depthOf = 0.05;

  // Heads
  const crowd = f.heads.length, wide = Math.max(...f.heads.map(h => 0.56 * h.size * h.wide));
  f.heads.forEach((h, i) => {
    const neck = new THREE.Group(), long = h.neck ?? f.neck.length, off = crowd > 1 ? (i - (crowd - 1) / 2) : 0, len = b ? 0.62 * long + (crowd > 1 ? 0.25 + 0.18 * (i % 2) : 0) : 0, x = off * wide * 2.15;
    body.add(neck);
    if (four) neck.position.set(x, 0.02 + len, 0.42 + len * 0.35); else neck.position.set(x, b ? B.top - 0.1 + len : 0, 0);
    if (b && len > 0.05) {
      const r = B.neck * (crowd > 1 ? 0.8 : 1), to = neck.position, P = [{ d: path([[x * 0.35, B.top - 0.15, four ? 0.25 : 0], [x * 0.7, B.top + len * 0.45, (four ? 0.42 : 0) - len * 0.04], [to.x, to.y + 0.2, to.z]], r * 1.15, r * 0.92), c: print(h.pattern ?? b.pattern, f.neck.color, 0.8), fur: 1 }];
      body.add(sew({ pieces: P, cell: 0.03 }, h.fabric, shared, { color: f.neck.color, area: 0.35 * (1 + len) }));
    }
    const made = makeHead(h, neck, { shared, tics, seed: 9 + i });
    made.turn = crowd > 1 ? off * 0.16 : 0;
    // A long muzzle seen from the tip looks short: its owner stands a little in profile.
    made.side = crowd > 1 || f.body?.stance === 'four' ? 0 : clamp((Math.max(h.snout?.length ?? 0, h.beak && h.beak.kind !== 'bird' ? h.beak.length : 0) - 0.95) * 0.9, 0, 0.6);
    heads.push(made);
  });

  // Legs, or what it has in their place
  // Something without a body stands on legs that come out from under its head.
  const stand = B ?? (legs && { bottom: 0.12, feet: 0.12 - 0.64 * legs.length, rx: () => heads[0].W });
  const under = x => 3 - touch(heads[0].solid, [x, -3, 0], [0, 1, 0], 0.005, 120);
  const soles = [];
  if (stand) {
    const L = f.legs, trousers = worn('trousers') ?? worn('overalls') ?? worn('suit'), shorts = worn('shorts'), P = [], feet = [], skinColor = L?.color ?? trousers?.color ?? lead.color;
    if (legs) {
      const n = L.count, th = 0.125 * L.thick, len = 0.64 * L.length, col = print(L.pattern ?? (L.color === undefined && trousers ? trousers.pattern : shorts || trousers ? undefined : hide(skinColor)), skinColor, 0.5), fc = L.footColor ?? (['shoe', 'boot', 'heel'].includes(L.foot) ? 0x2c2630 : ['bird'].includes(L.foot) ? 0xf0962c : lead.color);
      for (let i = 0; i < n; i++) {
        const s = n === 1 ? 0 : i & 1 ? 1 : -1, row = Math.floor(i / 2), rows = Math.ceil(n / 2);
        let hip, knee, ankle;
        const to = L.at?.[i] ?? (L.at && n > 1 && L.at.find(Boolean)?.clone().setX(s * 0.18));
        if (to) {
          hip = [s * Math.max(th * 1.15, stand.rx(stand.bottom + 0.16) * 0.42), stand.bottom + 0.1, 0.02]; ankle = [to.x, to.y + 0.1, to.z - 0.08];
          const a = V(...hip), b = V(...ankle), along = b.clone().sub(a), d = along.length(), bend = V(s * 0.25, 0.35, 1), half = Math.max(len + 0.12, d) / 2; along.normalize(); bend.addScaledVector(along, -bend.dot(along)).normalize();
          knee = a.lerp(b, 0.5).addScaledVector(bend, Math.max(0.04, Math.sqrt(Math.max(0, half * half - d * d / 4)))).toArray();
        }
        else if (four) { const z = lerp(0.24, -0.95 * b.height, rows > 1 ? row / (rows - 1) : f.yaw ? 0.35 : 0), x = s * Math.max(0.12, stand.rx(-0.4) * 0.62); hip = [x, stand.bottom + 0.3, z]; knee = [x * 1.05, stand.bottom, z + 0.02]; ankle = [x * 1.05, stand.feet + 0.07, z]; }
        else if (n > 3) { const a = lerp(0.5, 2.5, rows > 1 ? row / (rows - 1) : 0.5), R = stand.rx(stand.bottom + 0.3); hip = [s * Math.sin(a) * R * 0.7, stand.bottom + 0.28, Math.cos(a) * R * 0.5]; knee = [s * Math.sin(a) * (R + 0.42 * L.length), stand.bottom + 0.26 * L.length, Math.cos(a) * (R + 0.35)]; ankle = [s * Math.sin(a) * (R + 0.62 * L.length), stand.feet + 0.06, Math.cos(a) * (R + 0.55)]; }
        else if (L.pose === 'ride') { const x = Math.max(L.astride + th * 0.7, th * 1.3); hip = [s * th * 1.2, stand.bottom + th, 0.06]; knee = [s * x, stand.bottom - 0.02, 0.24]; ankle = [s * (x + 0.04), Math.min(stand.bottom - 0.3, stand.bottom - len * 0.75), 0.16]; }
        else if (L.pose === 'sit') { const x = s * Math.max(th * 1.15, stand.rx(stand.bottom + 0.2) * 0.5); hip = [x, stand.bottom + th, 0.1]; knee = [x * 1.25, stand.bottom + th * 1.05, 0.3 + len * 0.5]; ankle = [x * 1.45, stand.bottom + th * 1.05, 0.35 + len]; }
        else { let x = s * Math.max(th * 1.08, stand.rx(stand.bottom + 0.16) * (L.pose === 'apart' ? 0.72 : 0.5)), up = stand.bottom + 0.14; if (!B) { while (Math.abs(x) > th * 1.2 && -under(x) > 0.4) x *= 0.9; up = clamp(-under(x) + 0.12, up, 1); } const k = f.flies ? 1 : 0, r = L.pose === 'run' ? s : 0; hip = [x, up, 0]; knee = [x * 1.04, stand.bottom - len * 0.42 + (r > 0 ? 0.12 : 0), 0.03 + r * 0.24 - k * 0.12]; ankle = [x * (L.pose === 'apart' ? 1.3 : 1.05), stand.feet + 0.1 + (r < 0 ? 0.1 : 0) + k * 0.05, r * 0.2 - k * (0.3 + 0.15 * s)]; }
        soles.push(ankle);
        const line = path([hip, knee, ankle], th * (L.foot === 'boot' ? 1 : 1.12), th * (['bird', 'hoof'].includes(L.foot) ? 0.62 : 0.86)), cutAt = shorts ? knee[1] + 0.06 : -9;
        P.push({ d: line, c: (x, y, z) => y > cutAt && shorts ? shorts.color : col(x - ankle[0], y - ankle[1], z - ankle[2]), fur: 1 });
        if (shorts) P.push({ d: (x, y, z) => smax(line(x, y, z) - 0.035, cutAt - y, 0.02), c: shorts.color, fur: 0 });
        const [x, y, z] = ankle, out = s * (0.05 + 0.07 * Math.max(0, (L.footSize ?? 1) - 1)), sit = L.pose === 'sit' && !four && n < 4, k = clamp(th / 0.125, 0.7, 1.5) * (L.footSize ?? 1), F = [];
        const a = (px, py, pz) => sit ? [x + px * k, y + pz * k * 0.9 + 0.02, z + 0.08 - py * k] : [x + px * k, y + py * k, z + pz * k], e3 = (rx, ry, rz) => sit ? [rx * k, rz * k, ry * k] : [rx * k, ry * k, rz * k];
        if (L.foot === 'shoe' || L.foot === 'boot' || L.foot === 'heel') { F.push({ d: ellipsoid(...a(out, 0, 0.11), ...e3(0.14, 0.11, 0.25)), c: fc }, { d: ellipsoid(...a(out, -0.075, 0.11), ...e3(0.15, 0.035, 0.26)), c: mix(fc, L.foot === 'shoe' ? 0xffffff : 0x000000, 0.45), k: 0.01 }); if (L.foot === 'boot') F.push({ d: (X, Yy, Zz) => smax(line(X, Yy, Zz) - 0.045, Yy - y - len * 0.42, 0.02), c: fc, k: 0.05 }, { d: (X, Yy, Zz) => Math.max(line(X, Yy, Zz) - 0.075, Math.abs(Yy - y - len * 0.42) - 0.035), c: mix(fc, 0xffffff, 0.25), k: 0.01 }); }
        else if (L.foot === 'paw' || L.foot === 'claw') { F.push({ d: ellipsoid(...a(out, -0.02, 0.09), ...e3(0.16, 0.1, 0.2)), c: fc }); for (const i of [-1, 0, 1]) F.push({ d: ellipsoid(...a(out + i * 0.09, -0.03, 0.25), ...e3(0.06, 0.07, 0.08)), c: fc, k: 0.03 }); if (L.foot === 'claw') for (const i of [-1, 0, 1]) F.push({ d: capsule(a(out + i * 0.09, -0.03, 0.31), a(out + i * 0.1, -0.06, 0.42), 0.034, 0.008), c: NAIL }); }
        else if (L.foot === 'bird') for (const i of [-1, 0, 1]) F.push({ d: capsule(a(0, -0.03, 0), a(i * 0.16, -0.07, 0.26), 0.045, 0.035), c: fc, k: 0.03 }); 
        else if (L.foot === 'flipper') F.push({ d: (X, Yy, Zz) => { const q = a(out, -0.05, 0), v = (Zz - q[2]) / 0.44, w = lerp(0.1, 0.22, clamp(v, 0, 1)); return sit ? ellipsoid(...a(out, -0.02, 0.2), ...e3(0.2, 0.05, 0.32))(X, Yy, Zz) : smax(smax(Math.abs(X - q[0]) - w, Math.abs(Yy - q[1]) - 0.04, 0.03), Math.max(-0.1 - (Zz - q[2]), Zz - q[2] - 0.44), 0.05); }, c: fc });
        else if (L.foot === 'hoof') F.push({ d: capsule(a(0, 0.05, 0), a(0, -0.06, 0.02), 0.09 * k, 0.125 * k), c: L.footColor ?? 0x3a2c28 });
        else if (L.foot === 'ball') F.push({ d: ellipsoid(...a(0, -0.02, 0.03), ...e3(0.15, 0.12, 0.16)), c: fc });
        feet.push(...F);
      }
      body.add(sew({ pieces: P, cell: 0.03 }, L.fabric ?? (trousers ? trousers.fabric ?? (trousers.kind === 'suit' ? 'satin' : 'felt') : b?.fabric ?? 'felt'), shared, { color: skinColor, area: 0.5 }));
      if (feet.length) body.add(sew({ pieces: feet, cell: 0.026 }, L.foot === 'paw' && ['fur', 'shag'].includes(b?.fabric) ? 'fur' : 'felt', shared, { area: 0.1, small: true }));
    }
    if (below) {
      const c = b.belowColor ?? b.color, y = B.bottom + 0.2, R = B.rx(y), Q = [], paint = print(b.belowColor === undefined ? b.pattern : { kind: 'stripes', color: mix(c, 0xffffff, 0.22), scale: 0.4 }, c, 1.2);
      if (below === 'fishtail') { Q.push({ d: path([[0, y + 0.15, 0], [0.02, y - 0.25, 0.04], [0.2, y - 0.72, 0.1], [0.62, y - 0.98, 0.18], [0.98, y - 0.85, 0.2]], R * 0.98, 0.1), c: paint, fur: 1 }); for (const a of [0.55, -0.75]) Q.push({ d: ((g, ca, sa) => (X, Yy, Zz) => { X -= 0.98; Yy -= y - 0.85; return g(X * ca + Yy * sa, Yy * ca - X * sa, Zz - 0.2); })(ellipsoid(0.32, 0, 0, 0.36, 0.17, 0.05), Math.cos(a + 0.5), Math.sin(a + 0.5)), c: mix(c, 0xffffff, 0.3), k: 0.04 }); }
      else if (below === 'snail') Q.push({ d: path([[0, y + 0.15, 0], [0, B.bottom + 0.1, 0.12], [0, B.bottom - 0.02, -0.4], [0, B.bottom - 0.06, -1], [0, B.bottom - 0.08, -1.5]], R * 0.92, 0.07), c: paint }, { d: ellipsoid(0, B.bottom - 0.08, 0.1, R * 1.15, 0.12, 0.6), c: paint, k: 0.12 });
      // Loose and wavy when it floats.
      else if (b.floats) for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.2, s = Math.sin(a), k = Math.cos(a), l = 1.15 + 0.5 * (i * 5 % 12) / 12, w = 0.11 * (i & 1 ? 1 : -1), at = (q, t, e) => [s * R * q + k * e, y + 0.12 - l * t, k * R * q * 0.8 - s * e]; Q.push({ d: path([at(0.6, 0, 0), at(0.8, 0.25, w), at(0.85, 0.5, -w), at(0.95, 0.75, w), at(1.05, 1, -w)], i % 3 ? 0.075 : 0.12, 0.025), c: paint, k: i ? 0.04 : 0 }); }
      else if (below === 'tentacles') for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2, s = Math.sin(a), k = Math.cos(a), w = 0.12 * (i & 1 ? 1 : -1), q = 0.95 + 0.2 * (i % 3) / 2; Q.push({ d: path([[s * R * 0.5, y + 0.1, k * R * 0.35], [s * (R * 0.9), y - 0.25, k * R * 0.8], [s * (R + 0.35) * q + k * w, B.bottom - 0.36, k * (R + 0.3) * q], [s * (R + 0.66) * q + k * w * 3, B.bottom - 0.32, k * (R + 0.55) * q - s * w * 3], [s * (R + 0.74) * q + k * w * 3.6, B.bottom - 0.16, k * (R + 0.6) * q - s * w * 3]], 0.17, 0.045), c: paint, k: i ? 0.05 : 0 }); }
      else if (below === 'coil') Q.push({ d: path([[0, y + 0.1, 0], [0, B.bottom - 0.1, 0.02], ...Array.from({ length: 17 }, (_, i) => { const a = 0.4 + i * 0.8, r = lerp(0.42, 0.95, i / 16); return [Math.sin(a) * r, B.bottom - 0.16 - 0.5 * Math.min(1, i / 11), Math.cos(a) * r * 0.9]; }), [1.3, B.bottom - 0.5, 0.9], [1.42, B.bottom - 0.2, 0.95]], Math.min(R, 0.34), 0.06), c: paint });
      else Q.push({ d: (X, Yy, Zz) => { const t = clamp((y + 0.3 - Yy) / 0.9, 0, 1), a = Math.atan2(X, Zz), q = Math.hypot(X, Zz * 1.15); return smax((q - lerp(R * 0.96, R * 1.25, t) * (1 + 0.1 * t * Math.cos(a * 7))) * 0.6, Math.max(Yy - y - 0.3, y - 0.6 - 0.09 * Math.cos(a * 7) - Yy), 0.04); }, c: paint });
      body.add(sew({ pieces: Q, cell: 0.034 }, b.fabric, shared, { color: c, area: 0.8 }));
    }
  }

  // Tail and wings
  const beat = [];
  if (f.tail) {
    const T = f.tail, c = T.color ?? b?.color ?? lead.color, y = B ? four ? -0.3 : B.bottom + 0.3 : 0.35, z = B ? four ? -0.95 * b.height - 0.35 * b.waist : -B.back(y) + 0.08 : -0.4, l = 0.85 * T.length, r = 0.1 * T.thick, k = T.curl, fan = T.tip === 'fan', P = fan || T.tip === 'plumes' ? [[0, 0, 0], [0, 0.12, -0.12]] : [[0, 0, 0], [0.32 * l, -0.12 * l * (1 - k), -0.3 * l], [0.8 * l, 0.12 * l + 0.25 * l * k, -0.22 * l], [lerp(1.25, 0.85, k) * l, lerp(0.12, 0.85, k) * l, 0], ...(k > 0.6 ? [[0.55 * l, 0.9 * l, 0.05]] : [])], e = P.at(-1), tip = T.tipColor ?? mix(c, 0xffffff, 0.35), g = new THREE.Group(), Q = [{ d: path(P, r, Math.max(0.03, r * 0.5)), c: print(T.pattern, c, 0.7) }];
    if (T.tip === 'ball') Q.push({ d: ellipsoid(...e, r * 1.7, r * 1.7, r * 1.7), c: tip, k: 0.03 });
    // An open fan stands behind the whole body, each feather with its eye.
    if (fan) {
      // Only birds have eyes on it: the fan of a lobster or a fish is plain.
      const proud = T.length >= 1 || /pavo|peacock|peahen|turkey/i.test(f.what ?? ''), plumage = proud && T.eyes && !['pincer', 'fin', 'tentacle'].includes(f.arms?.hand), R = proud ? 1.2 * Math.max(1, T.length) + 0.3 : 0.75 * T.length + 0.3, spread = proud ? 1.5 : 0.95, N = 13, eye = T.tipColor ?? 0x2f6fd0, leaf = Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2; return [Math.sin(a) * 0.24 * (1 + 0.3 * Math.cos(a)), Math.cos(a) * 0.52]; });
      for (let i = 0; i < N; i++) {
        const a = lerp(-spread, spread, i / (N - 1)), S = Math.sin(a), C = Math.cos(a), z = -0.14 - 0.045 * (i & 1), g2 = sheet(leaf, 0.03, 0.025), m = R * 0.72, tint = i & 1 ? mix(c, 0, 0.18) : c;
        Q.push({ d: (X, Yy, Zz) => g2(X * C - (Yy - 0.1) * S, X * S + (Yy - 0.1) * C - m, Zz - z), c: (X, Yy) => { if (!plumage) return tint; const d = Math.hypot(X * C - (Yy - 0.1) * S, (X * S + (Yy - 0.1) * C - m - 0.2) * 0.8); return d < 0.065 ? 0x1c1830 : d < 0.12 ? eye : d < 0.16 ? 0xf0c040 : tint; } }, { d: capsule([0, 0.05, z], [S * m, C * m + 0.1, z], 0.06, 0.035), c: mix(c, 0, 0.3) });
      }
    }
    // The tail of a rooster: long feathers that rise and fall behind.
    if (T.tip === 'plumes') for (let i = 0; i < 11; i++) {
      const a = lerp(-1.35, 1.35, i / 10), h = (1.15 + 0.7 * ((i * 0.382) % 1)) * l, o = (0.8 + 0.5 * ((i * 0.727) % 1)) * l, q = [[0, 0, 0], [Math.sin(a) * o * 0.75, h * 0.7, -0.3 * o], [Math.sin(a) * o * 1.15, h, -0.5 * o], [Math.sin(a) * o * 1.6, h * 0.62, -0.7 * o]];
      Q.push({ d: path(q, 0.06 + r * 0.55, 0.03), c: [c, tip, mix(c, 0, 0.3)][i % 3], k: 0.01 });
    }
    if (T.tip === 'arrow') Q.push({ d: at(sheet([[0, 1], [0.7, -0.4], [0.2, -0.25], [-0.2, -0.25], [-0.7, -0.4]].map(([a, d]) => [a * 0.24, d * 0.24]), 0.04), e), c: tip });
    if (T.tip === 'fin') Q.push({ d: at(sheet(ICONS.heart.map(([a, d]) => [a * 0.3, -d * 0.3]), 0.035), e), c: tip, k: 0.03 });
    if (T.tip === 'spikes') for (let i = 1; i < 7; i++) { const q = P[Math.min(P.length - 1, Math.round(i / 6 * (P.length - 1)))]; Q.push({ d: capsule([q[0] - 0.06 * (i & 1), q[1], q[2]], [q[0], q[1] + r + 0.2, q[2]], 0.07, 0.01), c: tip }); }
    g.add(sew({ pieces: Q, cell: 0.03 }, T.fabric ?? b?.fabric ?? lead.fabric, shared, { color: c, area: 0.25 }));
    if (T.tip === 'tuft') { const q = [{ d: ellipsoid(...e, r * 1.3, r * 1.3, r * 1.3), c: tip }], m = sculpt({ pieces: q, box: around(q), cell: 0.03 }); g.add(strands(m, shared, {}, { count: 1400, len: 0.26, width: 0.024, comb: [0.2, 0.6, 0], lift: 0.7, tips: mix(tip, 0xffffff, 0.3), blend: 0.3 })); }
    g.position.set(0, y, z);
    body.add(g);
    tics.push(t => { g.rotation.y = Math.sin(t * 1.7) * 0.14 + wind.value.x * 0.4; });
  }
  if (f.wings) {
    const W = f.wings, s = 1.35 * W.size, c = W.color ?? mix(b?.color ?? lead.color, 0xffffff, 0.2), c2 = W.color2 ?? mix(c, 0xffffff, 0.4), y = B ? lerp(B.top, B.bottom, 0.22) : 0.65, z = B ? -B.back(y) - 0.02 : -0.4;
    for (const l of [1, -1]) {
      const w = new THREE.Group(), g = new THREE.Group(), Q = [];
      if (W.kind === 'feather') for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) { const a = 0.35 + i * 0.27 + r * 0.1, q = (0.95 - r * 0.24) * (1 - i * 0.07) * s; Q.push({ d: capsule([0.1 * s, 0.05 * s, r * 0.035], [Math.sin(a) * q, Math.cos(a) * q * 0.85, r * 0.035], 0.05 * s, 0.1 * s), c: mix(c, c2, r / 2), k: 0.012 }); }
      else if (W.kind === 'bat') { Q.push({ d: at(sheet(ICONS.bat.map(([a, d]) => [(a + 0.9) * 0.62 * s, (d - 0.2) * 0.72 * s]), 0.02), [0, 0, 0]), c: c2 }); for (const [a, d] of [[1, 0.7], [0.75, -0.02], [0.1, -0.5]]) Q.push({ d: capsule([0, 0, 0.02], [(a + 0.9) * 0.62 * s, (d - 0.2) * 0.72 * s, 0.02], 0.05, 0.025), c }); }
      else if (W.kind === 'butterfly') { Q.push({ d: ellipsoid(0.5 * s, 0.38 * s, 0, 0.5 * s, 0.42 * s, 0.03), c: (X, Yy) => mix(c2, c, (Math.hypot(X / s - 0.56, Yy / s - 0.42) - 0.2) / 0.04) }, { d: ellipsoid(0.38 * s, -0.3 * s, 0, 0.36 * s, 0.32 * s, 0.03), c: (X, Yy) => mix(c2, c, (Math.hypot(X / s - 0.42, Yy / s + 0.3) - 0.14) / 0.04), k: 0.03 }); }
      else Q.push({ d: ellipsoid(0.6 * s, 0.22 * s, 0, 0.62 * s, 0.17 * s, 0.02), c }, { d: ellipsoid(0.48 * s, -0.12 * s, 0, 0.5 * s, 0.13 * s, 0.02), c: c2, k: 0.02 });
      g.add(sew({ pieces: Q, cell: 0.026 }, W.kind === 'insect' ? 'glass' : 'felt', shared, { color: c }));
      if (l < 0) g.scale.x = -1;
      w.add(g); w.position.set(l * 0.12, y, z); body.add(w);
      beat.push((t, e) => { w.rotation.y = l * (0.28 + Math.sin(t * (W.kind === 'insect' ? 22 : f.flies ? 5 : 1.6)) * (f.flies ? 0.32 : 0.09) + e * 0.12); });
    }
  }

  // Arms: soft sleeves that hang from springs
  const inHand = [], both = [];
  // The palm, not the wrist, is what arrives.
  const wrist = (goal, from, size, side) => { const p = goal.clone().addScaledVector(goal.clone().sub(from).normalize(), -0.2 * size); return [p.x * side, p.y, p.z]; };
  const aim = (arm, goal) => { arm.b.rest = wrist(goal, arm.a, arm.b.size, arm.side); arm.b.moves = 0.12; arm.x.x = arm.b.rest[0] * arm.side; arm.y.x = arm.b.rest[1]; arm.z.x = arm.b.rest[2]; };
  if (f.arms) {
    // An umbrella drawn hanging from its canopy is held by the handle.
    for (const q of f.arms.holds) if (q && !q.touch && roof(q)) { const e = around(forms(q.forms, { u: 1 }).pieces, 0, 5), up = -e[1] - 0.25 * (e[4] - e[1]); if (e[4] < 0.6 * (e[4] - e[1]) && e[4] - e[1] > 1 && !q.turn) { const lift = p => [p[0], p[1] + up, p[2]]; q.forms = q.forms.map(o => ({ ...o, ...(o.path ? { path: o.path.map(lift) } : o.a ? { a: lift(o.a), b: lift(o.b) } : { p: lift(o.p ?? [0, 0, 0]) }) })); } }
    const a = f.arms, h0 = heads[0], r = 0.098 * a.thick, L = (b ? 1.05 : 0.7) * a.length, bare = a.color ?? (b ? undefined : lead.color), sleeve = a.color === undefined && covering ? covering.color : bare ?? b?.color ?? lead.color, short = covering && sleevesOf(covering) === 'short', skin = b && b.color !== lead.color && !covering && a.color === undefined ? b.color : lead.color;
    const paint = print(a.pattern ?? (a.color === undefined && covering ? covering.pattern : hide(sleeve)), sleeve, 0.45), fabric = a.fabric ?? (covering && a.color === undefined ? covering.fabric ?? (covering.kind === 'jumper' ? 'knit' : covering.kind === 'suit' ? 'satin' : ['coat', 'robe'].includes(covering.kind) ? 'velvet' : 'felt') : b?.fabric ?? 'fleece'), gauze = r * 1.15 + (covering && !short ? 0.012 : 0);
    for (let i = 0; i < a.count; i++) {
      const side = i & 1 ? 1 : -1, row = Math.floor(i / 2), pose = POSES[a.pose[i] === 'down' && a.holds[i] ? 'low' : a.pose[i]], uB = { value: [V(), V(), V(), V()] }, u = { ...shared, uB, uLargo: { value: L } }, P = [{ d: capsule([0, -0.02, 0], [0, -L + 0.02, 0], gauze, r), c: short ? (x, y, z) => mix(paint(x, y, z), skin, (-y - L * 0.36) / 0.02) : paint, fur: 1 }];
      if (a.muscle) P.push({ d: ellipsoid(0, -L * 0.24, 0, r * (1.05 + 0.5 * a.muscle), L * 0.19, r * (1.05 + 0.5 * a.muscle)), c: P[0].c, k: 0.05 }, { d: ellipsoid(0, -L * 0.68, 0, r * (1 + 0.32 * a.muscle), L * 0.16, r * (1 + 0.32 * a.muscle)), c: P[0].c, k: 0.05 });
      if (short) P.push({ d: (x, y, z) => smax(Math.hypot(x, z) - r * 1.42, Math.max(y - 0.05, -L * 0.36 - y), 0.03), c: paint, fur: 1 });
      const R = r * (1.7 + a.muscle * 0.5), m = sculpt({ pieces: P, box: [-R, -L - r * 1.4, -R, R, r * 1.8, R], cell: 0.03 });
      const armor = ['metal', 'plastic'].includes(fabric) ? 'satin' : fabric;
      dress(m, body, armor, u, { defs: { BRAZO: '' }, color: sleeve, area: 0.28 });
      if (armor !== fabric) body.children.at(-1).material.metalness = fabric === 'metal' ? 0.6 : 0, Object.assign(body.children.at(-1).material, { roughness: 0.35, envMapIntensity: 1.1 });
      const hand = new THREE.Group(), size = clamp(0.72 + r * 2.6, 0.75, 1.5) * (b ? 1 : 0.85), hc = a.handColor ?? (a.hand === 'tentacle' ? sleeve : lead.color), gloved = a.handColor !== undefined && a.handColor !== lead.color && !['claw', 'paw', 'fin', 'wing', 'hoof', 'pincer', 'hook'].includes(a.hand);
      if (HAND[a.hand]) {
        const H = HAND[a.hand](side).map(q => ({ ...q, c: q.nail ? q.nail === 2 ? a.handColor ?? 0x3a2c28 : NAIL : q.hard ? 0xc8ccd4 : a.hand === 'hook' ? 0x4a3426 : hc, fabric: q.hard ? 'metal' : undefined }));
        if (gloved || covering && !short) H.push({ d: ring(0, 0, 0, r / size + 0.012, gloved ? 0.045 : 0.034), c: gloved ? hc : covering.color2 ?? mix(sleeve, 0xffffff, 0.2) });
        const g = sew({ pieces: H, cell: 0.021 }, a.hand === 'wing' ? 'feathers' : a.hand === 'boxing' ? 'satin' : ['paw'].includes(a.hand) && ['fur', 'shag'].includes(b?.fabric) ? 'fur' : 'felt', shared, { small: true, area: 0.06 });
        g.scale.setScalar(size * ({ pincer: 1.7, boxing: 1.35 }[a.hand] ?? 1)); hand.add(g);
      }
      const held = a.holds[i];
      if (held) { const F = forms(held.forms, { u: UNIT * held.size, color: held.color }); if (held.forms.length < 5 && ['path', 'limb'].includes(held.forms[0].t)) F.pieces = closeGaps(F.pieces, 3, true); // The bowl of a ladle is joined to its handle, which stays in the hand.
        const g = new THREE.Group(), o = sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.028 * held.size, 0.018, 0.03) }, held.fabric, shared, { color: held.color }); if (held.turn) o.rotation.set(...held.turn.map(v => v * Math.PI / 180)); if (held.touch) { const mine = points(held, i & 1 ? 'left hand' : 'right hand')[0]; if (mine) o.position.copy(mine).negate(); const other = points(held, i & 1 ? 'right hand' : 'left hand')[0]; if (other && i < 2 && !a.holds[1 - i]) both.push([i, other.sub(mine ?? V())]); } g.add(o); g.position.set(0, -0.2 * size, 0.09 * size); hand.add(g); g.name = held.what; inHand.push([g, side, roof(held) ? 0.34 : 0]); }
      const rod = new THREE.Group();
      // The picture leaves room for what it holds, too.
      const outer = held && !held.turn ? around(forms(held.forms, { u: UNIT * held.size }).pieces, 0, 3) : undefined, grip = held?.touch ? points(held, i & 1 ? 'left hand' : 'right hand')[0]?.x ?? 0 : 0;
      hand.userData.armEnd = outer ? clamp((side > 0 ? outer[3] - grip : grip - outer[0]) * 1.5 + 0.1, 0.2, 1.6) : true;
      body.add(hand, rod);
      const y = b ? four ? -0.22 : lerp(B.top, B.bottom, 0.15) - row * 0.3 : clamp(h0.eyeY - 0.36, 0.25, 0.8) - row * 0.2, x = b ? Math.max(0.1, B.rx(y) - r * 0.55) : Math.max(0.1, 3 - touch(h0.solid, [3, y, 0], [-1, 0, 0], 0.005, 120) - r * 0.5), k = i > 1 && a.count > 2 ? 0.9 : 1;
      let rest = [x + pose[0] * L * k, y + pose[1] * L * k + (row ? 0.12 * row : 0), pose[2] * L * k + (four ? 0.3 : 0)];
      // Two arms of one side that do the same open like a fan, so that all of them are seen.
      if (row && b && !four && a.pose[i] === a.pose[i - 2] && !['up', 'wave'].includes(a.pose[i])) { rest[0] += 0.42 * L * row; rest[1] += (a.count > 4 ? 0.25 : 0.5) * L * row; }
      if (a.pose[i] === 'hips' && b) { const q = lerp(B.top, B.bottom, 0.66); rest = [B.rx(q) + 0.06, q, 0.14]; }
      if (a.pose[i] === 'crossed' && b) rest = [-B.rx(y - 0.4) * 0.35, y - 0.38 - 0.1 * (i & 1), B.front(y - 0.42) + 0.14 + 0.1 * (i & 1)];
      // A long hand does not go through the floor.
      // Raised hands stay beside the head, not behind it.
      if (rest[1] > (b ? B.top : h0.eyeY) && ['up', 'wave'].includes(a.pose[i])) rest[0] = Math.max(rest[0], Math.min(h0.width * 0.95 + 0.22 * size, x + L * 0.95));
      if (b) rest[1] = Math.max(rest[1], B.feet + ({ wing: 0.7, fin: 0.58, pincer: 1 }[a.hand] ?? 0.36) * size);
      // What is held up stands beside the face, not in front of it.
      if (held && b && !four && a.pose[i] !== 'chin') {
        const q = around(forms(held.forms, { u: UNIT * held.size, color: held.color }).pieces, 0, 2), spin = new THREE.Euler(...(held.turn ?? [0, 0, 0]).map(v => v * Math.PI / 180)), box3 = new THREE.Box3().setFromPoints([0, 1, 2, 3, 4, 5, 6, 7].map(i => V(q[i & 1 ? 3 : 0], q[i & 2 ? 4 : 1], q[i & 4 ? 5 : 2]).applyEuler(spin))), e = [...box3.min.toArray(), ...box3.max.toArray()], face = h0.neck.position.y + h0.mouthY - 0.05, free = Math.min(h0.W * 0.8, L * 0.8 + x) - Math.min(0, e[0] * side, e[3] * side);
        if (e[4] - e[1] > 0.3 && rest[1] + e[4] > face && rest[1] + e[1] < h0.neck.position.y + h0.eyeY && rest[2] > 0.2) rest[0] = Math.max(rest[0], Math.min(free, x + L * 0.85));
      }
      // An umbrella covers the head of who carries it.
      if (held && b && !four && roof(held)) {
        const P = around(forms(held.forms, { u: UNIT * held.size, color: held.color }).pieces, 0, 3), wide = Math.max(P[3], -P[0]), tall = P[4], above = h0.neck.position.y + h0.top + 0.35;
        if (wide > 0.45 && tall > 0.6) rest = [Math.min(h0.W * 0.9 + 0.12, x + L * 0.7), clamp(above + 0.3 - tall * 0.94, y - L * 0.6, y + L * 0.75), 0.42];
      }
      const goal = !row && f.reach?.[i]; if (goal) rest = wrist(goal, V(x * side, y, 0), size, side);
      const spec = { x, y, z: b ? four ? 0.3 : 0 : 0.05, len: goal ? Math.min(L * 1.5, Math.max(L, Math.hypot(rest[0] - x, rest[1] - y, rest[2]) * 1.03)) : L, rest, moves: goal ? 0.12 : pose[3] * (held ? 0.5 : 1), row, size }, axis = v => { const s = new Spring(v, 90, 9); return s; };
      arms.push({ side, uB, hand, rod, x: axis(rest[0] * side), y: axis(rest[1]), z: axis(rest[2]), a: V(x * side, y, spec.z), b: spec });
    }
    // What is held with both hands: the other one goes to its place on it.
    // A long bar is held in the middle of the body, one hand at each side.
    for (const [i, away] of both) if (arms[1 - i] && Math.sign(away.x) === arms[1 - i].side && Math.abs(away.x) > 0.3) { const r = arms[i].b.rest; aim(arms[i], V(-away.x / 2, r[1] - away.y / 2 + 0.1, r[2] + 0.1)); }
    for (const [i, away] of both) if (arms[1 - i]) aim(arms[1 - i], V(arms[i].b.rest[0] * arms[i].side, arms[i].b.rest[1], arms[i].b.rest[2] + 0.1).add(away));
  }

  // Pieces of the body
  // What touches nothing: where it was drawn, or one after another in an arc from hand to hand.
  const thrown = [], airborne = (q, F, home) => {
    const k = heads[0], e = around(F.pieces, 0, 2), tall = (e[4] - e[1]) / 2, high = k.neck.position.y, loose = q.loose && !(q.many > 1);
    for (let c = 0; c < (q.many ?? 1); c++) for (const s of q.mirror ? [1, -1] : [1]) {
      const w = new THREE.Group(), i = thrown.length, o = sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.03 * q.size, 0.018, 0.032) }, q.fabric, shared, { color: q.color });
      if (q.turn) o.rotation.set(...q.turn.map(v => v * Math.PI / 180));
      o.position.y = -(e[1] + e[4]) / 2; w.add(o); w.name = q.what; home.add(w);
      let set;
      if (loose) {
        const [x, y, z] = q.loose.map(v => v * UNIT), at = [x * s, high + k.eyeY + y, z];
        if (Math.abs(at[0]) < k.W + (e[3] - e[0]) / 2 && at[1] < high + k.top + tall + 0.1 && at[1] > high) at[1] = high + k.top + tall + 0.12;
        set = t => w.position.set(at[0], at[1] + 0.04 * Math.sin(t * 2.3 + c + s), at[2]);
      } else {
        thrown.push(w);
        set = t => { const many = thrown.length, a = many > 1 ? lerp(-0.85, 0.85, i / (many - 1)) : 0.3, X = Math.max(k.W + 0.2, 0.55); w.position.set(a * X, high + k.top + 0.15 + tall + 0.12 + 0.38 * Math.cos(a * 1.4) + 0.05 * Math.sin(t * 5 + i * 2.1), 0.25); w.rotation.z = Math.sin(t * 1.3 + i) * 0.3; };
      }
      w.userData.set = set; set(0); for (const other of thrown) other.userData.set(0); tics.push(set);
    }
  };
  // Someone of some size drawn at the hip, but out of the body, is who goes with it: on the floor, beside.
  const company = q => { if (q.spot !== 'hip' || q.mirror || q.n || q.touch || f.legs?.at || Math.abs(q.shift?.[0] ?? 0) < 1) return q; const e = around(forms(q.forms, { u: UNIT * q.size }).pieces, 0, 3); return Math.min(e[3] - e[0], e[4] - e[1], e[5] - e[2]) > 0.45 ? { ...q, spot: 'ground', beside: true } : q; };
  if (!B) for (const q of f.pieces) {
    if (q.spot === 'air') { airborne(q, forms(q.forms, { u: UNIT * q.size, color: q.color }), root); continue; }
    const F = forms(q.forms, { u: UNIT * q.size, color: q.color }), o = sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.03 * q.size, 0.018, 0.032) }, q.fabric, shared, { color: q.color });
    o.position.set((q.shift?.[0] ?? 0) * heads[0].W, stand?.feet ?? 0, 0.3); o.name = q.what;
    const feet = q.touch && stand ? points({ ...q, turn: undefined }, 'right foot', 'left foot') : [];
    if (feet.length) { const p = mean(feet); o.position.set(-p.x, stand.feet - p.y, -p.z); } // A skateboard goes under the feet.
    if (q.beside) { const e = around(F.pieces, 0, 3), l = q.left ? -1 : 1, end = new THREE.Object3D(); o.position.set(l > 0 ? heads[0].W + 0.4 - e[0] : -heads[0].W - 0.4 - e[3], (stand?.feet ?? 0) - e[1], 0.1); end.position.x = (e[0] + e[3]) / 2; end.userData.armEnd = (e[3] - e[0]) / 2 + 0.4; o.add(end); }
    if (q.turn) o.rotation.set(...q.turn.map(v => v * Math.PI / 180));
    root.add(o);
  }
  const front = (x, y) => { let z = 2.4; for (let i = 0; i < 120 && z > 0; i++) { const e = B.dressed(x, y, z); if (e < 0.004) break; z -= Math.max(0.008, e * 0.8); } return Math.max(z, 0.02); };
  let apart = 0, stack = 0; const handled = [], floor = [], count = f.arms?.count ?? 0;
  if (B) for (const q of f.pieces.filter(p => p.on === 'body').map(company)) {
    let F = forms(q.forms, { u: UNIT * q.size, color: q.color });
    // What is ridden is as big as its rider, not a toy at the feet.
    if (q.spot === 'ground' && !q.n && VEHICLE.test(q.what ?? '')) {
      const e = around(F.pieces, 0, 2), k = clamp(2.2 * B.rx(lerp(B.top, B.bottom, 0.5)) / (e[3] - e[0]), 1, 1.8);
      if (k > 1.05) { q.size *= k; F = forms(q.forms, { u: UNIT * q.size, color: q.color }); }
    }
    // So are the drums of a drummer.
    if (q.spot === 'ground' && !q.n && /bater[ií]a|drum/i.test(q.what ?? '')) { const e = around(F.pieces, 0, 2.6), k = clamp(0.6 * (B.top - B.feet) / (e[4] - e[1]), 1, 1.7); if (k > 1.05) { q.size *= k; F = forms(q.forms, { u: UNIT * q.size, color: q.color }); } }
    // A nappy, a tutu or a rubber ring drawn round its middle goes round the hips, not at one side.
    const girth = around(F.pieces, 0, 3), round = !four && ['hip', 'waist'].includes(q.spot) && !q.mirror && !q.n && !q.turn && girth[3] - girth[0] > 1.1 * B.rx(lerp(B.top, B.bottom, 0.8)) && girth[5] - girth[2] > 0.6 * (girth[3] - girth[0]) && Math.abs(girth[0] + girth[3]) < 0.25 * (girth[3] - girth[0]);
    if (round) {
      const y = lerp(B.top, B.bottom, q.spot === 'hip' ? 0.9 : 0.65), w = new THREE.Group(), k = clamp(2.25 * B.rx(y) / (girth[3] - girth[0]), 0.5, 2);
      w.add(sew({ pieces: F.pieces, cuts: F.cuts, cell: 0.03 }, q.fabric, shared, { color: q.color }));
      w.scale.set(k, k * 0.85, k * 0.95); w.position.set(0, y - (girth[1] + girth[4]) / 2 * k * 0.85, 0); w.name = q.what; body.add(w);
      continue;
    }
    if (q.thrown && (q.spot === 'air' || f.arms)) { airborne(q, F, body); continue; }
    // Skates, skis and stilts go one under each foot.
    // Lines that follow the body: a chain, a garland, a scar.
    const drawnOn = q.hug && !q.n && !q.behind && !four && q.forms.filter(e => e.t === 'path');
    if (drawnOn?.length && drawnOn.length >= q.forms.length / 2) {
      const u = UNIT * q.size, y0 = lerp(B.top, B.bottom, clamp(q.at[1] - (q.shift?.[1] ?? 0) * 0.45, 0, 1)), lay = ([x, y], r = 0) => { const Y = clamp(y0 + y * u, B.bottom + 0.05, B.top), X = clamp((x + (q.shift?.[0] ?? 0)) * u, -B.rx(Y) * 0.94, B.rx(Y) * 0.94); return [X, Y, front(X, Y) + r * 0.6]; }, P = [];
      for (const e of drawnOn) { const L = []; e.path.forEach((p, i) => { const to = e.path[i + 1]; for (let c = 0; c < (to ? 4 : 1); c++) L.push(lay(to ? p.map((v, n) => lerp(v, to[n], c / 4)) : p, e.r[0] * u)); }); P.push({ d: path(L, e.r[0] * u, e.r[1] * u), c: e.color ?? q.color }); }
      for (const e of q.forms) if (e.t === 'ball') P.push({ d: ellipsoid(...lay(e.p, e.r[2]), ...e.r.map(v => v * u)), c: e.color ?? q.color });
      body.add(Object.assign(sew({ pieces: P, cell: 0.022 }, q.fabric, shared, { color: q.color }), { name: q.what })); continue;
    }
    const sole = q.touch && points(q, 'right foot', 'left foot')[0];
    if (q.mirror && !q.n && soles.length === 2 && !four && f.legs.pose !== 'sit' && (sole || !q.touch && q.spot === 'ground' && WORN_BELOW.test(q.what ?? ''))) {
      const e = around(F.pieces, 0, 3);
      for (const [x, y, z] of soles) { const w = new THREE.Group(), g = sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.03 * q.size, 0.018, 0.032) }, q.fabric, shared, { color: q.color }); if (sole) { g.rotation.copy(radians(q.turn)); g.position.copy(sole).negate(); } else g.position.set(-(e[0] + e[3]) / 2, -e[4], -(e[2] + e[5]) / 2); w.add(g); if (x < 0) w.scale.x = -1; w.position.set(x + Math.sign(x) * 0.05, y - (sole ? 0.1 : 0.07), z + 0.11); w.name = q.what; body.add(w); }
      continue;
    }
    // The many feet of a centipede, drawn outwards from the middle, come out of its sides.
    const N = q.n ?? 1, rows = N > 1 && q.mirror && !q.behind && q.spot !== 'ground' && Math.abs(q.shift?.[0] ?? 0) < 0.3 && (e => e[0] > -0.25 * UNIT && e[3] > 0.35 * UNIT && e[3] > e[4])(around(F.pieces, 0, 3)), side = rows || ['hip', 'flank', 'waist', 'shoulder'].includes(q.spot);
    // Many of the same go round the body or all over it. What was drawn growing up
    // points outwards; what was drawn hanging keeps hanging.
    // The spines of a hedgehog on four legs cover its back, from the neck to the tail, and come out of the fur.
    if (N > 7 && four && q.behind && q.forms.every(e => ['cone', 'limb', 'path'].includes(e.t))) {
      const e = around(F.pieces, 0, 2), tall = clamp((['fur', 'shag', 'feathers'].includes(b.fabric) ? 0.4 : 0.24) / (e[4] - e[1]), 1, 2.2), many = Math.max(N, 30), end = -0.95 * b.height - 0.15;
      const spine = () => sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.03 * q.size, 0.018, 0.032) }, q.fabric, shared, { color: q.color });
      for (let i = 0; i < many; i++) {
        const l = lerp(0.12, end, (i + 0.5) / many), a = (((i * 0.618) % 1) - 0.5) * 2.7, S = Math.sin(a), C = Math.cos(a), mid = -0.42 * b.waist - 0.05; let R = 2; while (R > 0.05 && B.d(S * R, mid + C * R, l) > 0) R -= 0.02;
        const w = new THREE.Group(); w.add(spine()); w.position.set(S * R, mid + C * R, l); w.scale.setScalar(tall); w.quaternion.setFromUnitVectors(V(0, 1, 0), V(S, C, -0.35).normalize()); w.name = q.what; body.add(w);
      }
      continue;
    }
    if (N > 1 && !four && ['around', 'all', 'front', 'top', 'back'].includes(q.area)) {
      const tips = q.forms.map(e => e.path?.at(-1) ?? e.b ?? e.p ?? [0, 0, 0]), flat = q.forms.every(e => e.t === 'sheet' && Math.min(...e.outline.map(o => o[1])) * e.r[1] < -0.08), rises = !flat && tips.reduce((n, e) => n + e[1], 0) > -0.05 * tips.length;
      for (let i = 0; i < N; i++) {
        const ring = q.area === 'around', t = ring ? Math.max(q.at[1], 0.09) : lerp(0.1, q.area === 'top' ? 0.3 : 0.92, (i + 0.5) / N), a = ring ? i / N * Math.PI * 2 : q.area === 'front' ? ((i * 0.618) % 1 - 0.5) * 2 : q.area === 'back' ? Math.PI + ((i * 0.618) % 1 - 0.5) * 3.9 : i * 2.39996, y = lerp(B.top, B.bottom, t), S = Math.sin(a), C = Math.cos(a);
        let r = 2.6; for (let k = 0; k < 90 && r > 0.02; k++) { const e = B.dressed(S * r, y, C * r); if (e < 0.005) break; r -= Math.max(0.01, e * 0.8); }
        const w = new THREE.Group(), g = new THREE.Group(); g.add(sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.03 * q.size, 0.018, 0.032) }, q.fabric, shared, { color: q.color }));
        if (rises) g.quaternion.setFromUnitVectors(V(0, 1, 0), V(0, 0, 1));
        w.add(g); w.rotation.y = a; w.position.set(S * r, y, C * r);
        seat(w, B.dressed, V(S, 0, C));
        w.name = q.what;
        body.add(w);
      }
      continue;
    }
    for (let i = 0; i < N; i++) for (const s of q.mirror ? [1, -1] : [side && (q.left || four) ? -1 : 1]) {
      const o = sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.03 * q.size, 0.018, 0.032) }, q.fabric, shared, { color: q.color }), g = new THREE.Group(), w = new THREE.Group(); g.add(o); w.add(g);
      // A thing drawn under the feet is something to stand on.
      const box = q.spot === 'ground' && !q.touch && !PLAYED.test(q.what ?? '') ? around(F.pieces, 0, 2) : undefined, wideBox = box && Math.abs(q.shift?.[0] ?? 0) < 0.3 && Math.max(box[3] - box[0], box[5] - box[2]) > 0.6, board = wideBox && box[4] - box[1] < 0.35, stands = wideBox && (board || !four && box[4] < 0.35 && box[4] - box[1] > 0.3);
      const t = N > 1 ? lerp(0.02, 0.95, i / (N - 1)) : clamp(q.at[1] - (q.shift?.[1] ?? 0) * 0.45, -0.05, 1.05), y = q.spot === 'ground' ? B.feet - (stands ? box[4] - 0.05 : 0) : lerp(B.top, B.bottom, t), fx = q.at[0] + (side ? 0 : q.shift?.[0] ?? 0);
      const x = (q.spot === 'ground' ? (q.shift?.[0] ?? 0) : q.spot === 'shoulder' ? 0.78 : side ? 1 : clamp(fx, -1.1, 1.1)) * B.rx(y) * s, z = stands ? 0 : q.spot === 'ground' ? Math.max(0.3, q.deep ?? 0) : q.spot === 'hip' && !four ? B.frontAt(x * 0.6, y) * 0.6 : four && ['hip', 'flank', 'waist'].includes(q.spot) ? -0.5 * b.height : side && Math.abs(fx) > 0.9 ? 0.05 : q.behind ? four ? -0.45 : -(B.back(y) * Math.sqrt(Math.max(0.1, 1 - (x / (B.rx(y) + 0.01)) ** 2)) + 0.03) : front(x, y);
      if (four && q.behind) { const load = f.pieces.filter(p => p.on === 'body' && p.behind && !p.n && !p.mirror), turn = load.indexOf(q), l = N > 1 ? lerp(0.1, -0.95 * b.height - 0.2, i / (N - 1)) : load.length > 1 && turn >= 0 ? lerp(-0.12, -0.9, turn / (load.length - 1)) * b.height : -0.45 * b.height; w.position.set(0, 0, l); let Y = 1.4; while (Y > -0.6 && B.d(0, Y, l) > 0) Y -= 0.02; w.position.y = Y; }
      else { w.position.set(x, q.spot === 'shoulder' ? y + 0.12 : y, q.spot === 'shoulder' ? q.size > 1.2 ? -0.12 : 0.14 : z); if (q.behind || q.n) w.rotation.y = q.behind && !wheel(q) && (q.mirror || !backwards(F.pieces)) ? Math.PI : 0; if (q.grow === 'out') w.quaternion.setFromUnitVectors(V(0, 1, 0), V(side ? s : 0, 0, side ? 0 : q.behind ? -1 : 1)); }
      // The bags of a pack animal hang one at each side.
      if (four && q.behind && q.mirror && Math.abs(q.shift?.[0] ?? 0) > 0.4) { const l = -0.45 * b.height, Y = w.position.y - 0.3 * b.height; let X = 1.6; while (X > 0.05 && B.d(X, Y, l) > 0) X -= 0.02; w.position.set(s * (X + 0.04), Y + 0.12, l); w.rotation.y = 0; }
      // A pair on the back opens outwards, each to its side.
      if (q.behind && q.mirror && !four ? s > 0 : s < 0) g.scale.x = -1;
      if (q.turn) o.rotation.set(...q.turn.map(v => v * Math.PI / 180));
      // What hangs from the back of who goes on four legs lies on top.
      // Unless it was drawn standing on its base, or as a thing with a front and a back: a saddle, a house.
      const load = four && q.behind && !q.mirror && around(F.pieces, 0, 2.6), upright = load && load[2] + load[5] > -0.3 * UNIT && load[4] - load[1] > 0.3 && (load[1] > -0.15 * (load[4] - load[1]) || load[5] - load[2] > 0.5 * (load[4] - load[1]) && load[3] - load[0] > 1.3 * UNIT);
      if (load) { g.rotation.x = upright ? 0 : Math.PI / 2; w.rotation.y = 0; }
      if (q.sway) tics.push(tt => { g.rotation.z = Math.sin(tt * 1.5) * 0.05 * q.sway + wind.value.x * 0.5 * q.sway; });
      // What stands on the floor in front stays clear of the body and its legs. A set of things moves together.
      if (q.beside) { const e = around(F.pieces, 0, 3), R = Math.max(...[0.3, 0.6, 1].map(t => B.rx(lerp(B.top, B.bottom, t)))) + (f.arms || f.clothes.length ? 0.4 : 0.2), l = q.mirror ? s : q.left ? -1 : 1; w.position.set(l > 0 ? R - (q.mirror ? Math.min(e[0], -e[3]) : e[0]) : -R - (q.mirror ? Math.max(e[3], -e[0]) : e[3]), B.feet - e[1], 0.1); const end = new THREE.Object3D(); end.position.x = (e[0] + e[3]) / 2 * (q.mirror ? s : 1); end.userData.armEnd = (e[3] - e[0]) / 2 + 0.1; w.add(end); }
      else if (q.spot === 'ground' && !four && !stands) { const e = around(F.pieces, 0, 2), reach = Math.min(1.2, e[5] - e[2]), wide = B.rx(lerp(B.top, B.bottom, 0.8)); if (Math.abs(w.position.x) < wide) apart = Math.max(apart, B.frontAt(0, lerp(B.top, B.bottom, 0.8)) + (count > 4 ? 0.75 : legs ? 0.18 : 0.1) - (w.position.z + e[2]), 0), floor.push(w); }
      // Who goes on four legs has the board along the body, as long as the legs need.
      if (board && four) { const e = [box[3] - box[0], box[5] - box[2]], k = clamp(1.5 * b.height / Math.max(...e), 1, 2); if (e[0] > e[1]) w.rotation.y = Math.PI / 2; w.scale.setScalar(k); w.position.set(0, B.feet - box[4] * k + 0.05, -0.4 * b.height); }
      if (q.spot !== 'ground') {
        const out = V(side ? s * 0.8 : 0, side ? 0.6 : four && q.behind ? 1 : 0, side || four && q.behind ? 0 : q.behind ? -1 : 1).normalize();
        seat(w, B.dressed, out);
        // A hose or a sash that an open coat would swallow goes over it.
        if (!side && !q.behind && !four && B.inClothes) {
          const P = []; w.updateMatrixWorld(true);
          w.traverse(e => { const a = !e.geometry?.isInstancedBufferGeometry && e.geometry?.attributes.position; if (a) for (let v = 0; v < a.count; v += 1 + (a.count / 200 | 0)) P.push(T0.fromBufferAttribute(a, v).applyMatrix4(e.matrixWorld).toArray()); });
          for (let k = 0; k < 24 && P.filter(v => B.inClothes(v[0], v[1], v[2] + k * 0.03)).length > P.length * 0.12; k++) w.position.z += 0.03;
        }
        // A sword or a bag at the hip hangs over a wide skirt, not inside it.
        if (q.spot === 'hip' && !four && B.inClothes) {
          const P = []; w.updateMatrixWorld(true);
          w.traverse(e => { const a = !e.geometry?.isInstancedBufferGeometry && e.geometry?.attributes.position; if (a) for (let v = 0; v < a.count; v += 1 + (a.count / 200 | 0)) P.push(T0.fromBufferAttribute(a, v).applyMatrix4(e.matrixWorld).toArray()); });
          for (let k = 0; k < 20 && P.filter(v => B.inClothes(v[0] + s * k * 0.03, v[1], v[2] + k * 0.02)).length > P.length * 0.2; k++) { w.position.x += s * 0.03; w.position.z += 0.02; }
        }
        // What is embraced stays under the mouth, so that the face is seen over it.
        if (!side && !q.behind && !four && b && q.forms.length && t < 0.75) {
          const k = heads[0], limit = k.neck.position.y + k.mouthY - 0.1, e = around(F.pieces, 0, 2), high = w.position.y + e[4], low = lerp(B.top, B.bottom, 0.8);
          if (high > limit && Math.max(e[3] - e[0], e[4] - e[1]) > 0.35 && w.position.y > low) { w.position.y = Math.max(low, w.position.y - (high - limit)); w.position.z = front(x, w.position.y); seat(w, B.dressed, out); }
        }
        // What stands on the shoulder leaves room for the head.
        if (q.spot === 'shoulder' && !four) { const k = heads[0], P = [], room = ['long', 'bob', 'braids', 'mop', 'pigtails'].includes(lead.hair?.style) ? 0.14 : 0.03; w.updateMatrixWorld(true); w.traverse(e => { const a = !e.geometry?.isInstancedBufferGeometry && e.geometry?.attributes.position; if (a) for (let v = 0; v < a.count; v += 1 + (a.count / 200 | 0)) P.push(T0.fromBufferAttribute(a, v).applyMatrix4(e.matrixWorld).toArray()); }); let dx = 0; const X0 = k.neck.position.x, Y0 = k.neck.position.y + k.eyeY, hiding = v => v[2] > 0 && v[0] * s + dx < X0 * s + k.W * 0.8 && Math.abs(v[1] - Y0) < k.W * 0.45; while (dx < 0.7 && (P.filter(hiding).length > P.length * 0.03 || dx < 0.35 && P.filter(v => k.solid(v[0] + dx * s - k.neck.position.x, v[1] - k.neck.position.y, v[2] - k.neck.position.z) < room).length > P.length * 0.02)) dx += 0.05; w.position.x += dx * s; for (let k = 0; dx > 0 && k < 16 && !P.some(v => B.d(v[0] + dx * s, v[1] - k * 0.04, v[2]) < 0.01); k++) w.position.y -= 0.04; }
      }
      // A shell, a tank or a house on the back is seen from the front: it grows until its
      // edge comes out behind the body, and what rides high comes out beside the head.
      if (q.behind && !four && N === 1) {
        const P = [], k = heads[0]; w.updateMatrixWorld(true);
        w.traverse(e => { const a = !e.geometry?.isInstancedBufferGeometry && e.geometry?.attributes.position; if (a) for (let v = 0; v < a.count; v += 1 + (a.count / 300 | 0)) P.push(T0.fromBufferAttribute(a, v).applyMatrix4(e.matrixWorld).sub(w.position).toArray()); });
        const seen = (scale, dx) => P.filter(([X0, Y0]) => { const X = Math.abs(X0 * scale + w.position.x + dx), Y = Y0 * scale + w.position.y; return Y > B.top ? X > k.W * 1.05 || Y > k.neck.position.y + k.top : X > B.rx(Math.max(Y, lerp(B.top, B.bottom, 0.6))) * 1.06 + (f.wings ? 0.45 : 0.06); }).length / P.length, big = P.length && Math.max(...P.map(v => Math.hypot(v[0], v[1]))) > 0.2;
        if (big && wheel(q)) {
          // The open tail of a peacock stands behind the head, facing us, and is seen all round it.
          const high = Math.max(...P.map(v => v[1])), up = k.neck.position.y + k.top + 0.15;
          w.position.y = Math.max(w.position.y, lerp(B.top, B.bottom, 0.6));
          w.scale.setScalar(clamp((up - w.position.y) / high, 1, 2.4));
        } else if (q.mirror) { let scale = 1; while (big && scale < 1.7 && seen(scale, 0) < 0.55) scale += 0.1; w.scale.setScalar(scale); }
        else if (big && (t > 0.12 || w.position.y + P.reduce((m, v) => m + v[1], 0) / P.length < B.top - 0.25)) { let scale = 1; while (scale < 2.1 && seen(scale, 0) < 0.36) scale += 0.1; w.scale.setScalar(scale); if (seen(scale, 0) < 0.16) { let dx = 0; while (dx < B.rx(w.position.y) * 1.15 && seen(scale, dx) < 0.45) dx += 0.05; w.position.x += dx; } }
        else if (big) { let dx = 0; while (dx < k.W * 1.3 && seen(1, dx) < 0.45) dx += 0.06; w.position.x += dx; if (dx) w.rotation.y = 0.25 * Math.sign(dx); }
        // However big it is, it stays behind: the face is never inside it.
        if (big && !wheel(q)) { const near = Math.max(...P.filter(v => v[1] * w.scale.y + w.position.y > lerp(B.top, B.bottom, 0.4)).map(v => v[2]), -9) * w.scale.z + w.position.z; if (near > -0.05) w.position.z -= Math.min(near + 0.05, 1.8); }
      }
      // What goes on top of a shell or a saddle stands on it, over the middle of the back.
      if (upright) { const l = -0.45 * b.height, under = q.shift?.[1] > 0.3 ? stack : 0; w.position.z = l; let Y = 1.4; while (Y > -0.6 && B.d(0, Y, l) > 0) Y -= 0.02; w.position.y = Y - 0.04 + under * 0.9 - (under ? load[1] : 0); stack = Math.max(stack, under + load[4]); }
      w.name = q.what;
      body.add(w);
      if (q.touch && f.arms && N === 1) handled.push({ q, w, o, s });
    }
  }

  for (const w of floor) w.position.z += Math.min(apart, 1.6);
  // A violin under the chin, a flute at the mouth: they are part of the head, and the hands go to them too.
  for (const k of heads) k.headGroup.traverse(o => { const e = o.userData.played; if (e && f.arms) handled.push({ q: { ...e.q, size: e.q.size * e.scale, spot: 'head' }, w: o, o, s: e.s }); });
  // The hands go to what they play or work at, and it comes near enough to be reached.
  for (const { q, w, o, s } of handled) {
    const names = q.mirror ? [s < 0 ? 'right hand' : 'left hand', s < 0 ? 'left hand' : 'right hand'] : ['right hand', 'left hand'], found = points({ ...q, turn: undefined }, ...names).slice(0, q.mirror ? 1 : 2);
    if (!found.length) continue;
    const where = () => { root.updateMatrixWorld(true); return found.map(p => body.worldToLocal(o.localToWorld(p.clone()))); }, use = L => q.mirror ? [[s < 0 ? 0 : 1, L[0]]] : pairUp(L, 'hand', q).map((p, i) => [i, p]).filter(e => e[1]);
    let L = use(where()), far = 0;
    for (const [i, p] of L) if (arms[i]) far = Math.max(far, p.distanceTo(arms[i].a) - arms[i].b.len * 1.02);
    if (far > 0.02 && q.spot === 'ground') { const e = w.position; e.z = Math.max(e.z - Math.min(far, 0.9), 0.25); L = use(where()); }
    // Over the clothes, never inside them.
    if (B && !four) for (const [, p] of L) for (let n = 0; n < 40 && p.z > -0.1 && B.dressed(p.x, p.y, p.z) < 0.13; n++) p.z += 0.03;
    for (const [i, p] of L) if (arms[i] && !f.arms.holds[i]) aim(arms[i], p);
  }

  // The life of the puppet: the same springs and the same rhythm as in the theatre.
  const m = { f: { ...f, name: f.name, voice: { tone: TONES[f.voice], wave: 0.8, pace: f.pace / 100 * -0.09 + 0.205 }, place: f.place ?? [0, 0, 0] }, root, len, tone, headGroup: heads[0].headGroup, neck: heads[0].neck, body, arms, wind, look: V(0, 1, 8), talking: 0, energy: 0, rise: new Spring(1, 60, 9), bob: new Spring(0, 130, 12), beat: 0, phase: (f.name.length * 1.7) % 11, mouthByHand: null };
  if (four && soles.length) { const Z = soles.map(a => a[2]); m.paws = { x: Math.max(...soles.map(a => Math.abs(a[0]))), front: Math.max(...Z) + 0.15, back: Math.min(...Z) - 0.1, y: stand.feet }; }
  // Places of the body for what is made elsewhere; they move with it.
  const place = (name, at, home = body) => { const o = new THREE.Object3D(); o.name = 'node ' + name; o.position.copy(at); home.add(o); return o; }, low = B ? B.bottom : -0.8;
  m.nodes = { head: heads[0].headGroup, seat: place('seat', V(0, low, 0)), lap: place('lap', V(0, low + 0.25, (B ? B.rz?.(low + 0.3) ?? 0.4 : 0.4) + 0.1)), 'right hand': arms.find(a => a.side < 0)?.hand, 'left hand': arms.find(a => a.side > 0)?.hand };
  const X = V(), T = V(), Zv = V(), Pv = V(), Mx = new THREE.Matrix4(), Q = V(), last = { y: 0 }, turnQ = new THREE.Quaternion(), upright = new THREE.Euler();
  m.syllable = a => { m.beat = a; };
  m.step = (dt, t) => {
    dt = Math.min(dt, 0.05);
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, w = t + m.phase, chat = m.energy += ((m.talking ? 1 : 0) - m.energy) * Math.min(1, dt * 5), ab = m.mouthByHand ?? m.beat, whose = crowd > 1 ? Math.floor(t / 1.7) % crowd : 0;
    root.updateMatrixWorld();
    m.bob.goal = m.beat * 0.085 * chat + Math.sin(w * 1.5) * (f.flies ? 0.07 : 0.014);
    heads.forEach((k, i) => {
      const q = k.life, mine = crowd === 1 || i === whose || !m.talking, v = w + i * 2.3;
      Pv.copy(m.look); body.worldToLocal(Pv).sub(k.neck.position); Pv.y -= k.eyeY;
      q.mouth.goal = m.mouthByHand !== null ? ab : mine ? ab : 0;
      q.gy.goal = clamp(Math.atan2(Pv.x, Pv.z), -0.75, 0.75) * 0.8 + (Math.sin(v * 0.47) * 0.16 + Math.sin(v * 1.13) * 0.07) * (1 - 0.4 * chat) + chat * Math.sin(v * 2.1) * 0.13 + k.turn * 0.6 + k.side;
      q.gx.goal = clamp(-Math.atan2(Pv.y, Math.hypot(Pv.x, Pv.z)), -0.4, 0.4) * 0.7 + Math.sin(v * 0.8) * 0.04 - (mine ? m.beat * 0.2 : 0) + chat * 0.07;
      q.gz.goal = Math.sin(v * 0.61 + 1) * 0.06 + chat * Math.sin(v * 1.7) * 0.11 + k.tilt - k.turn;
      for (let s = 0; s < n; s++) for (const e of ['mouth', 'gy', 'gx', 'gz']) q[e].step(h);
      k.neck.rotation.set(q.gx.x, q.gy.x, q.gz.x, 'YXZ');
      k.pose();
    });
    for (let s = 0; s < n; s++) { m.bob.step(h); m.rise.step(h); }
    const lead2 = heads[0].life;
    root.position.y = m.f.place[1] + m.bob.x - (1 - m.rise.x) * 2.6;
    body.rotation.z = -lead2.gz.x * 0.35 * (four || legs ? 0.4 : 1) + Math.sin(w * 0.9) * 0.015 + (f.flies && !b?.floats ? -0.22 : 0);
    // Who goes on four legs stands at an angle, so that the back and what it carries are seen.
    body.rotation.y = lead2.gy.x * 0.22 + (four ? f.yaw ?? 0.45 : 0);
    body.rotation.x = f.flies ? 0.12 : 0;
    root.visible = m.rise.x > 0.04;
    wind.value.lerp(T.set(-lead2.gy.v * 0.16 - lead2.gz.v * 0.1, (-(root.position.y - last.y) / Math.max(dt, 0.004)) * 0.22, lead2.gx.v * 0.1).clampScalar(-0.6, 0.6), Math.min(1, dt * 10));
    last.y = root.position.y;
    for (const tic of tics) tic(w, wind.value);
    for (const k of beat) k(w, m.beat);
    for (const j of arms) {
      const r = j.b.rest, l = j.side, active = ((Math.sin(w * 0.55 + j.b.row) > 0 ? 1 : -1) === l ? chat : chat * 0.15) * j.b.moves, L = j.b.len;
      j.x.goal = l * (r[0] + active * (0.12 + 0.1 * Math.sin(w * 3.1)));
      j.y.goal = r[1] + active * (0.42 * (r[1] > j.b.y ? 0.2 : 1) + 0.2 * Math.sin(w * 4.3 + l)) + m.beat * 0.1 * chat * j.b.moves - m.bob.x * 0.5;
      j.z.goal = r[2] + active * 0.16;
      for (let i = 0; i < n; i++) { j.x.step(h); j.y.step(h); j.z.step(h); }
      const [A, b1, b2, D] = j.uB.value;
      A.copy(j.a); D.set(j.x.x, j.y.x, j.z.x);
      const dist = A.distanceTo(D), so = Math.max(0.12, L * 1.12 - dist);
      if (dist > L) D.sub(A).setLength(L).add(A);
      b1.lerpVectors(A, D, 0.3); b1.x += l * so * 0.55; b1.y -= so * 0.4;
      b2.lerpVectors(A, D, 0.78); b2.x += l * so * 0.5; b2.y -= so * 0.75 * (D.y > A.y - 0.3 ? 1 : 0.2);
      T.subVectors(D, b2).normalize(); X.crossVectors(Q.set(0, 0.02, 1), T).normalize(); Zv.crossVectors(T, X);
      Mx.makeBasis(X, T.clone().negate(), Zv);
      j.hand.quaternion.setFromRotationMatrix(Mx);
      j.hand.position.copy(D);
    }
    // What the hand holds stays upright while the arm turns.
    for (const [g, l, lean] of inHand) { const arm = arms.find(a => a.hand === g.parent); g.quaternion.copy(arm.hand.quaternion).invert().multiply(turnQ.setFromEuler(upright.set(lean ? 0.05 : 0.12, 0, lean ? l * lean : -l * 0.12))); }
  };
  if (B) m.torso = { d: B.d, bottom: B.bottom, long: four ? 0.95 * b.height : 0 }; else m.top = heads[0].top ?? 1;
  // It is measured in its pose, not with the hands at its feet.
  for (let i = 0; i < 3; i++) m.step(0.05, 0);
  root.position.y = 0;
  return m;
}
const at = (f, [a, b, c]) => (x, y, z) => f(x - a, y - b, z - c);

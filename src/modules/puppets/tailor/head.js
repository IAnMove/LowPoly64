// The head: foam cut by a wide mouth, and everything that is sewn to it. What
// hugs the head (hair, masks, bands) bends with the mouth, like the foam itself.
import * as THREE from 'three';
import { ellipsoid, capsule, box, ring, cylinder, sculpt, touch, dice } from '../mesh.js';
import { strands, fleece, yarn } from '../fabric.js';
import { headShape } from '../card.js';
import { plastic, Spring } from '../puppet.js';
import { dress, sew, isHard, seat, weave } from './cloth.js';
import { around, backwards, clamp, closeGaps, forms, ICONS, lerp, mix, path, print, sheet, smax, smin } from './shapes.js';

const V = (...a) => new THREE.Vector3(...a), Y = V(0, 1, 0), Z = V(0, 0, 1);
const pupilMaterial = new THREE.MeshStandardMaterial({ color: 0x0b0a0c, roughness: 0.4 });
const smoothstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

const EARS = {
  human: () => [{ t: 'ball', p: [0.1, 0, 0], r: [0.15, 0.24, 0.1] }, { t: 'ball', p: [0.13, 0, 0.07], r: [0.08, 0.15, 0.05], inner: 1, k: 0 }],
  pointed: () => [{ t: 'limb', a: [0, 0, 0], b: [0.75, 0.35, -0.05], r: [0.2, 0.03] }, { t: 'limb', a: [0.08, 0.02, 0.1], b: [0.55, 0.25, 0.04], r: [0.11, 0.02], inner: 1, k: 0 }],
  cat: () => [{ t: 'sheet', p: [0, 0.25, 0], outline: [[-0.32, -0.35], [0.32, -0.35], [0.12, 0.5]], r: [1, 1, 0.09] }, { t: 'sheet', p: [0.01, 0.2, 0.09], outline: [[-0.2, -0.25], [0.2, -0.25], [0.08, 0.32]], r: [1, 1, 0.03], inner: 1, k: 0 }],
  round: () => [{ t: 'ball', p: [0, 0.2, 0], r: [0.34, 0.34, 0.12] }, { t: 'ball', p: [0, 0.18, 0.1], r: [0.21, 0.21, 0.05], inner: 1, k: 0 }],
  rabbit: () => [{ t: 'ball', p: [0.05, 0.7, 0], r: [0.2, 0.85, 0.1] }, { t: 'ball', p: [0.05, 0.7, 0.09], r: [0.11, 0.65, 0.04], inner: 1, k: 0 }],
  floppy: () => [{ t: 'path', path: [[-0.05, 0.1, 0], [0.3, 0.1, 0], [0.42, -0.35, 0.05], [0.36, -0.85, 0.1]], r: [0.13, 0.2] }],
  elephant: () => [{ t: 'ball', p: [0.62, -0.05, -0.1], r: [0.72, 0.85, 0.08] }, { t: 'ball', p: [0.6, -0.08, -0.02], r: [0.5, 0.62, 0.05], inner: 1, k: 0 }],
  pig: () => [{ t: 'sheet', p: [0.1, 0.2, 0.05], outline: [[-0.28, -0.25], [0.28, -0.25], [0.25, 0.35]], r: [1, 1, 0.08], turn: [25, 0, 0] }],
  cow: () => [{ t: 'ball', p: [0.42, 0, 0], r: [0.46, 0.2, 0.1], turn: [0, 0, -12] }, { t: 'ball', p: [0.42, 0, 0.08], r: [0.32, 0.11, 0.05], turn: [0, 0, -12], inner: 1, k: 0 }],
  bat: () => [{ t: 'sheet', p: [0.2, 0.4, 0], outline: [[-0.3, -0.45], [0.25, -0.4], [0.5, 0.65], [0, 0.35]], r: [1, 1, 0.06] }],
};
const EAR_AT = { human: [1, -0.05, -0.05], pointed: [1, 0.1, 0], cat: [0.62, 0.95, 0], round: [0.72, 0.85, 0], rabbit: [0.42, 1, -0.05], floppy: [0.75, 0.62, 0], elephant: [1, 0.15, -0.1], pig: [0.62, 0.9, 0], cow: [0.95, 0.5, 0], bat: [0.62, 0.8, -0.1] };

// Hats in units of half a head. They come down until their opening fits.
const HATS = {
  tophat: (c, e) => [{ t: 'cone', p: [0, -0.005, 0], r: [1.15, 1.15], h: 0.07, c }, { t: 'cone', p: [0, 0.025, 0], r: [0.7, 0.78], h: 0.95, c }, { t: 'cone', p: [0, 0.06, 0], r: [0.73, 0.73], h: 0.18, c: e }],
  witch: (c, e) => [{ t: 'cone', p: [0, -0.005, 0], r: [1.5, 1.4], h: 0.07, c }, { t: 'path', path: [[0, 0, 0], [0.02, 0.55, 0], [0.12, 1.1, 0], [0.42, 1.55, 0]], r: [0.76, 0.05], c, k: 0.08 }, { t: 'cone', p: [0, 0.09, 0], r: [0.79, 0.74], h: 0.16, c: e }],
  beret: (c, e) => [{ t: 'ball', p: [0.14, 0.12, 0], r: [1.02, 0.24, 0.98], turn: [0, 0, -10], c }, { t: 'limb', a: [0.14, 0.3, 0], b: [0.15, 0.48, 0], r: [0.05, 0.05], c }],
  chef: (c, e) => [{ t: 'cone', p: [0, -0.025, 0], r: [0.72, 0.7], h: 0.55, c }, ...[0, 1, 2, 3, 4, 5].map(i => ({ t: 'ball', p: [Math.sin(i * 1.047) * 0.5, 0.72, Math.cos(i * 1.047) * 0.5], r: [0.46, 0.34, 0.46], c })), { t: 'ball', p: [0, 0.85, 0], r: [0.5, 0.35, 0.5], c }],
  cowboy: (c, e) => [{ t: 'cone', p: [0, 0.005, 0], r: [1.25, 1.3], h: 0.07, c }, { t: 'path', path: [[1.15, 0.05, 0.75], [1.4, 0.26, 0], [1.15, 0.05, -0.75]], r: [0.09, 0.09], c, mirror: 1 }, { t: 'ball', p: [0, 0.3, 0], r: [0.72, 0.58, 0.7], c }, { t: 'ball', p: [0, 0.95, 0.1], r: [0.14, 0.28, 0.7], c, cut: 1 }, { t: 'cone', p: [0, 0.09, 0], r: [0.75, 0.75], h: 0.14, c: e }],
  sombrero: (c, e) => [{ t: 'cone', p: [0, -0.01, 0], r: [1.5, 1.7], h: 0.1, c }, { t: 'ring', p: [0, 0.14, 0], r: [1.6, 0.11], c: e }, { t: 'cone', p: [0, 0.0, 0], r: [0.74, 0.34], h: 1, c }, { t: 'cone', p: [0, 0.12, 0], r: [0.77, 0.72], h: 0.16, c: e }],
  straw: (c, e) => [{ t: 'cone', p: [0, -0.005, 0], r: [1.45, 1.4], h: 0.07, c }, { t: 'cone', p: [0, 0.025, 0], r: [0.74, 0.68], h: 0.55, c }, { t: 'cone', p: [0, 0.06, 0], r: [0.77, 0.77], h: 0.16, c: e }],
  pirate: (c, e) => [{ t: 'sheet', p: [0, 0.32, 0.3], outline: [[-1.35, -0.15], [-0.85, 0.3], [-0.4, 0.72], [0, 0.84], [0.4, 0.72], [0.85, 0.3], [1.35, -0.15], [0.7, -0.28], [0, -0.32], [-0.7, -0.28]], r: [1, 1, 0.1], c }, { t: 'ball', p: [0, 0.12, 0], r: [0.78, 0.5, 0.74], c }, { t: 'sheet', p: [0, 0.38, 0.42], outline: ICONS.cross, r: [0.2, 0.2, 0.05], turn: [0, 0, 45], c: e, k: 0 }],
  fireman: (c, e) => [{ t: 'ball', p: [0, 0.12, -0.05], r: [0.92, 0.72, 0.95], c }, { t: 'cone', p: [0, -0.02, -0.15], r: [1.18, 1.1], h: 0.08, c }, { t: 'limb', a: [0, 0.72, 0.55], b: [0, 0.86, -0.6], r: [0.1, 0.1], c: e }, { t: 'sheet', p: [0, 0.4, 0.92], outline: ICONS.shield, r: [0.26, 0.3, 0.05], c: e }],
  helmet: (c, e) => [{ t: 'ball', p: [0, 0, -0.05], r: [1.08, 0.95, 1.1], c }, { t: 'ball', p: [0, -0.75, 0.2], r: [1.6, 0.72, 1.6], c, cut: 1 }, { t: 'path', path: [[0, 0.55, 0.85], [0, 0.98, 0.2], [0, 0.9, -0.5], [0, 0.2, -1.12]], r: [0.09, 0.09], c: e }],
  cap: (c, e) => [{ t: 'dome', p: [0, 0, 0], r: [0.95, 0.6, 0.95], c }, { t: 'ball', p: [0, 0.02, 1.12], r: [0.72, 0.06, 0.66], turn: [6, 0, 0], c: e, k: 0.02 }, { t: 'ball', p: [0, 0.6, 0], r: [0.09, 0.07, 0.09], c: e }],
  beanie: (c, e) => [{ t: 'dome', p: [0, 0, 0], r: [0.95, 0.78, 0.95], c }, { t: 'ring', p: [0, 0.05, 0], r: [0.88, 0.14], c: e }, { t: 'ball', p: [0, 0.88, 0], r: [0.22, 0.22, 0.22], c: e, fabric: 'towel' }],
  bowler: (c, e) => [{ t: 'cone', p: [0, -0.015, 0], r: [1.1, 1.16], h: 0.09, c }, { t: 'dome', p: [0, 0, 0], r: [0.76, 0.74, 0.76], c }, { t: 'cone', p: [0, 0.07, 0], r: [0.78, 0.78], h: 0.14, c: e }],
  turban: (c, e) => [{ t: 'ring', p: [0, 0.1, 0], r: [0.68, 0.3], c }, { t: 'ring', p: [0, 0.38, 0], r: [0.48, 0.3], turn: [8, 0, 14], c }, { t: 'ball', p: [0, 0.5, 0], r: [0.5, 0.35, 0.5], c }, { t: 'ball', p: [0, 0.3, 0.9], r: [0.13, 0.16, 0.09], c: e, fabric: 'plastic' }],
  graduation: (c, e) => [{ t: 'cone', p: [0, -0.05, 0], r: [0.72, 0.7], h: 0.3, c }, { t: 'box', p: [0, 0.32, 0], r: [0.95, 0.045, 0.95], turn: [0, 45, 0], c }, { t: 'path', path: [[0, 0.4, 0], [0.9, 0.4, 0.4], [1.02, -0.2, 0.45]], r: [0.035, 0.05], c: e }],
};
const HAT_FABRIC = { helmet: 'metal', fireman: 'plastic', beanie: 'knit', straw: 'towel', sombrero: 'fleece' };
const HAT_COLOR = { crown: 0xf0b93a, tiara: 0xe9d9a0, cowboy: 0x8a5a34, sombrero: 0xd9a24a, glasses: 0x26232a, monocle: 0xe0b040, goggles: 0xb98a3e, headphones: 0x2b2a33, bubble: 0xd5dae4, veil: 0xf4f0ea, chef: 0xfff8ea, straw: 0xe6c46a, helmet: 0xb9bfca, fireman: 0xd8352f, pirate: 0x26232a, witch: 0x3a2456, tophat: 0x26232a, bowler: 0x26232a, graduation: 0x26232a };

const HAIR = {
  // front, side and back: how low it comes, from -1 (chin) to 1 (top); swell; and how the hair is combed
  short: { side: 0.02, back: -0.5, vol: 0.055, len: 0.19, comb: [0, -0.6, -0.1], lift: 0.4, count: 9500 },
  slick: { side: 0.05, back: -0.55, vol: 0.05, len: 0.2, comb: [0, -0.25, -1.3], lift: 0.12, wavy: 0.1, count: 6500 },
  quiff: { side: 0.1, back: -0.45, vol: 0.05, len: 0.16, comb: [0, -0.2, -1.2], lift: 0.2, wavy: 0.15, count: 5500 },
  sidepart: { side: 0.05, back: -0.5, vol: 0.055, len: 0.2, comb: [1.2, -0.35, -0.3], lift: 0.15, wavy: 0.15, count: 6000 },
  long: { side: -0.6, back: -1, vol: 0.07, len: 0.34, comb: [0, -1.2, -0.1], lift: 0.2, wavy: 0.35, count: 8000 },
  bob: { side: -0.5, back: -0.65, vol: 0.13, len: 0.16, comb: [0, -1.1, 0], lift: 0.2, wavy: 0.15, count: 8000 },
  afro: { side: -0.15, back: -0.45, vol: 0.27, len: 0.07, comb: [0, 0, 0], lift: 1.2, wavy: 2.5, count: 9000 },
  curls: { side: 0, back: -0.45, vol: 0.06, curls: true }, bun: { side: 0.02, back: -0.55, vol: 0.05, len: 0.12, comb: [0, 0.7, -0.9], lift: 0.12, count: 6000 },
  mop: { side: -0.15, back: -0.5, vol: 0.06, len: 0.32, comb: [0, -0.7, 0.1], lift: 0.75, count: 5500 },
  mohawk: { side: 1, back: -0.5, vol: 0.05, len: 0.36, comb: [0, 0.7, -0.1], lift: 1.3, wavy: 0.15, count: 2200, strip: 0.1, width: 0.034 },
  spikes: { side: 0.2, back: -0.4, vol: 0.03, len: 0.32, comb: [0, 0.6, -0.1], lift: 1.5, wavy: 0.1, count: 2600, width: 0.04 },
  tuft: { side: 1, back: 1, vol: 0.03, len: 0.32, comb: [0, 0.6, 0], lift: 1, count: 700, spot: 0.16, width: 0.034 },
  mane: { ring: true, vol: 0.17, len: 0.4, comb: [0, -0.1, -0.25], lift: 1.1, wavy: 0.5, count: 9000 },
  horsemane: { crest: true, vol: 0.09, len: 0.42, comb: [0.75, -0.7, -0.15], lift: 0.45, wavy: 0.3, count: 5200 },
  bald: { side: -0.2, back: -0.5, vol: 0.05, len: 0.16, comb: [0, -0.5, -0.3], lift: 0.6, count: 4000, crownless: true },
};
Object.assign(HAIR, { ponytail: HAIR.slick, pigtails: HAIR.sidepart, braids: HAIR.sidepart, tower: HAIR.bun, mullet: { ...HAIR.short, back: -1 }, fringe: { ...HAIR.short, side: -0.1 } });

/** Makes one head and hangs it from `neck`. */
export function makeHead(h, neck, { shared, tics, seed = 9 }) {
  const headGroup = new THREE.Group(), U = 0.56 * h.size, custom = h.shape === 'custom' && h.forms.length > 0;
  // The copper helmet of a diver drawn as part of the head is a shell of its own over it: shiny, and with no hair on top.
  const HARD = ['metal', 'plastic', 'glass'], shell = !custom && !isHard(h.fabric) && h.forms.some(q => ['ball', 'dome'].includes(q.t) && HARD.includes(q.fabric) && q.r[0] > h.wide * 0.95) ? h.forms.filter(q => HARD.includes(q.fabric)) : [];
  if (shell.length) h = { ...h, forms: h.forms.filter(q => !shell.includes(q)), hair: undefined };
  // A head of its own shape is measured, so that the face finds its place on it.
  const own0 = custom && around(closeGaps(forms(h.forms.filter(q => !q.cut), { u: U }).pieces), 0, 3), A = custom ? clamp((own0[4] - own0[1]) / 2, 0.2, 1.6) : 0.53 * h.size * h.tall, W = custom ? clamp((own0[3] - own0[0]) / 2, 0.2, A * 1.5) : U * h.wide, F = custom ? clamp(own0[5], 0.15, 1.2) : 0.5 * h.size * h.deep, middle = custom ? (own0[4] + own0[1]) / 2 : 0, cy = A + 0.08, c0 = [0, cy, 0], top = cy + A, size = [W, A, F];
  neck.add(headGroup);
  const M = h.mouth, by = cy - A + 2 * A * M.at, wide = { small: 0.32, medium: 0.08, huge: -0.05 }[M.size], bz = wide * F, curve = M.smile * 0.28 * Math.min(1, 0.5 / W);
  const mouth = { y: by, z: bz, a: 0.3, curve, k: 0.05 }, open = { small: 0.6, medium: 0.72, huge: 0.82 }[M.size];
  const uBoca = { value: new THREE.Vector4(by, bz, 0, 0) }, uCab = { ...shared, uBoca, uTajada: { value: new THREE.Vector2(mouth.a, curve) } };
  const angle = (x, y, z) => Math.atan2(y - by - curve * x * x, z - bz);
  // Long hair stays away from the lips and the eyes.
  const shorter = q => (x, y, z) => { const a = Math.abs(angle(x, y, z)); return z > bz && a < 0.5 ? 0.08 * q : z > bz && a < 0.85 ? 0.35 * q : z > F * 0.45 && Math.abs(x) < W * 0.62 && y < top - A * 0.25 ? 0.38 * q : q; };
  // A muzzle is thought of with the mouth closed. Here its halves open to the pose in which it is sewn.
  const opened = f => (x, y, z) => { const y0 = by + curve * x * x, v = y - y0, u = z - bz, a = Math.min(0.3, Math.abs(Math.atan2(v, u))) * Math.sign(v) * clamp((u + 0.15) / 0.3, 0, 1), c = Math.cos(a), s = Math.sin(a); return f(x, y0 + v * c - u * s, bz + u * c + v * s); };
  const sewnLips = M.lips !== undefined && !h.beak && !h.snout && !h.muzzle && h.eyes?.lashes !== undefined, lips = f => M.lips === undefined || h.beak || sewnLips ? f : (x, y, z) => { const a = angle(x, y, z); return a > -0.41 && a < 0.4 && z > F * 0.5 && Math.abs(x) < W * 0.62 ? M.lips : f(x, y, z); };
  const inPlace = f => (x, y, z) => f(x, y - cy, z), skin = print(h.pattern, h.color, W * 2, 0.027), face = h.face, bare = ['stripes', 'vstripes', 'checks'].includes(h.pattern?.kind) ? 0.62 : 1; // Stripes are seen round the muzzle: a zebra is its stripes.
  // The paler face is painted on, with a soft edge, and does not change the shape.
  // The disc of an owl, the patch of a clown: a felt cut-out as big as the face is its colour, so that the eyes and the beak stay in front.
  const mask = h.pieces.find(q => q.spot === 'face' && !q.n && !q.mirror && !q.turn && q.forms.length === 1 && q.forms[0].t === 'sheet' && Math.hypot(...(q.shift ?? [0, 0]).slice(0, 2)) < 0.25 && (m => m[3] - m[0] > W * 0.9)(around(forms(q.forms, { u: U * q.size }).pieces, 0, 2)));
  const plain = face === undefined ? inPlace(skin) : (x, y, z) => { const e = Math.hypot(x / (W * 0.78 * bare), (y - by - A * 0.42 * bare) / (A * 0.86 * bare)); return z < 0 ? skin(x, y - cy, z) : mix(face, skin(x, y - cy, z), (e - 0.92) / 0.12); };
  const cut = mask && forms(mask.forms, { u: U * mask.size }).pieces[0], cutZ = mask && (mask.forms[0].p?.[2] ?? 0) * U * mask.size, tint = mask?.forms[0].color ?? mask?.color;
  const paint = lips(cut ? (x, y, z) => z < 0 ? plain(x, y, z) : mix(tint, plain(x, y, z), cut.d(x - (mask.shift?.[0] ?? 0) * W, y - cy - (mask.shift?.[1] ?? 0) * A, cutZ) / 0.03 + 0.5) : plain);

  const own = custom ? [] : h.shape === 'jaw' ? [{ d: ellipsoid(0, cy + A * 0.2, -F * 0.04, W * 0.92, A * 0.8, F * 0.95) }, { d: box(0, cy - A * 0.52, F * 0.12, W * 0.74, A * 0.44, F * 0.72, A * 0.28), k: 0.16 }]
    : h.shape === 'wide' ? [{ d: ellipsoid(0, cy, 0, W * 1.3, A * 0.8, F * 1.05) }] : h.shape === 'heart' ? [{ d: ellipsoid(0, cy + A * 0.2, 0, W, A * 0.8, F) }, { d: ellipsoid(0, cy - A * 0.5, F * 0.08, W * 0.5, A * 0.5, F * 0.6), k: 0.25 }] : headShape(h.shape, c0, size);
  const pieces = own.map(p => ({ ...p, c: paint, fur: shorter(1) })), cuts = [];
  // The face of a clock, the glass of a porthole: a plate drawn in front comes out of the head with all it carries.
  const drawn = () => {
    const level = q => (q.p ?? q.a ?? q.path?.[0] ?? [0, 0, 0])[2], plate = custom ? undefined : h.forms.find(q => !q.cut && q.t === 'cone' && Math.abs(Math.abs(q.turn?.[0] ?? 0) - 90) < 20 && Math.max(...q.r) > 0.4 && Math.hypot(q.p[0], q.p[1]) < 0.35 && q.p[2] > 0.1);
    if (!plate) return h.forms;
    const up = (F + 0.08 - around(forms([plate], { u: U }).pieces, 0, 3)[5]) / U, lift = p => [p[0], p[1], p[2] + up], ink = p => [p[0], p[1], p[2] + up + 0.06];
    return up <= 0 ? h.forms : h.forms.map(q => { if (level(q) < level(plate) - 0.01) return q; const to = q === plate ? lift : ink; return { ...q, ...(q.p && { p: to(q.p) }), ...(q.a && { a: to(q.a), b: to(q.b) }), ...(q.path && { path: q.path.map(to) }) }; });
  };
  if (h.forms.length) { const f = forms(drawn(), { u: U, at: [0, cy - middle, 0], color: h.color }); if (custom) f.pieces = closeGaps(f.pieces); for (const p of f.pieces) pieces.push({ ...p, k: pieces.length ? p.k || 0.02 : 0, c: h.forms.some(q => q.color !== undefined) ? p.c : paint, fur: p.fabric ? 0 : shorter(0.6), fabric: undefined }); cuts.push(...f.cuts); }
  let tip = F, slim = W;
  if (h.snout) {
    const s = h.snout, l = s.length * U, w = s.width * W, t = s.height * A, hc = s.color ?? mix(h.color, 0xffffff, 0.3);
    pieces.push({ d: opened(ellipsoid(0, by + 0.05, F * 0.5 + l * 0.42, w, Math.max(0.15, t), F * 0.4 + l * 0.62)), k: 0.12, c: lips((x, y, z) => mix(h.color, hc, (z - F * 0.55) / 0.12)), fur: shorter(0.45) });
    tip = F * 0.9 + l * 1.03; slim = w;
  }
  if (h.beak) {
    const s = h.beak, l = s.length * U, w = s.width * W, hc = s.color, c = () => hc, big = s.kind === 'long' ? clamp(1 + (s.length - 1.2) * (s.width - 0.5) * 2, 1, 1.75) : 1; // The beak of a toucan is as stout as it is long.
    if (s.kind === 'duck') pieces.push({ d: opened(ellipsoid(0, by, F * 0.75 + l * 0.4, Math.max(0.22, w), 0.11, 0.3 + l * 0.55)), k: 0.05, c, fur: 0 });
    else pieces.push({ d: opened(ellipsoid(0, by + 0.02, F * 0.72, Math.max(0.16, w * 0.75), (s.kind === 'hooked' ? 0.24 : 0.18) * big, 0.36)), k: 0.03, c, fur: 0 }, { d: opened(capsule([0, by + 0.02, F * 0.85], [0, by - (s.kind === 'hooked' ? 0.09 : 0.02), F + l * 0.85], Math.min(0.17 * big, w * 0.5), (s.kind === 'long' ? 0.03 : 0.05) * big * big)), k: 0.08, c, fur: 0 });
    tip = F + l; slim = Math.min(W, w);
  }
  const E = h.eyes, n = E.count; let er = clamp(0.155 * E.size * h.size * clamp(W / 0.52, 0.8, 1.25), 0.05, Math.min(W * (n > 2 ? 0.34 : 0.46), A * 0.5));
  const hoops = h.pieces.filter(q => q.spot === 'face' && !q.n && !q.mirror && q.shift && q.forms.some(p => p.t === 'ring' && p.axis === 'z')), step = hoops.length === n && n > 2 ? Math.min(...hoops.flatMap((q, i) => hoops.slice(i + 1).map(p => Math.hypot((q.shift[0] - p.shift[0]) * W, (q.shift[1] - p.shift[1]) * A)))) : 0;
  let lamps = step > 0.2 && hoops.map(q => [q.shift[0] * W, cy + q.shift[1] * A, undefined, q.forms.find(p => p.t === 'ring').color ?? q.color]);
  // Or drawn with the head: as many shining discs in a column as eyes.
  const lights = !lamps && n > 2 && h.forms.filter(q => q.fabric === 'glow' && q.p && !q.mirror && Math.abs(q.p[0]) < 0.1 && q.p[2] > 0), gap = lights?.length === n && Math.min(...lights.flatMap((q, i) => lights.slice(i + 1).map(p => Math.abs(q.p[1] - p.p[1])))) * U;
  if (gap > 0.15) { lamps = lights.map(q => [0, cy - middle + q.p[1] * U, F + 0.18, q.color ?? h.color]); er = Math.min(er, gap * 0.4); }
  if (lamps && step) { er = Math.min(er, step * 0.38); for (const q of hoops) q.size = er * 1.16 / (q.forms.find(p => p.t === 'ring').r[0] * U); }
  // Where the eyes go: one, two, three in a triangle, or rows.
  const places = [];
  const mid = E.height !== undefined ? cy - A + 2 * A * E.height : by + (top - by) * (h.shape === 'cone' ? 0.4 : 0.56), low = by + 0.1 + er * 0.85 + (h.snout ? h.snout.height * A * 0.55 : h.beak ? 0.1 : 0), ey = E.place === 'top' || E.place === 'stalks' ? top : clamp(Math.max(mid, low), by + 0.08, top + er * 0.3); let gx = Math.max(er * 1.02, Math.min(er * 1.02 + E.gap * U * 0.5, W * 0.66));
  // A head that narrows upwards, a volcano or a pear, carries them where it still has room.
  const room = custom && n === 2 && E.place !== 'top' && E.place !== 'stalks' ? pieces.filter(p => p.d(0, ey, 0) < 0).reduce((m, p) => { let x = 0; while (x < W && p.d(x, ey, 0) < 0) x += 0.02; return Math.max(m, x); }, 0) : 0;
  if (room > 0.1 && gx > room * 0.62) { er = Math.min(er, room * 0.62); gx = Math.max(er * 1.02, room * 0.55); }
  if (E.place === 'top' || E.place === 'stalks') {
    const lift = E.place === 'stalks' ? U * 0.75 : er * 0.3, X = Math.max(gx, W * (E.place === 'stalks' ? 0.42 : 0.4));
    for (let i = 0; i < n; i++) { const x = n === 1 ? 0 : lerp(-X, X, i / (n - 1)), y = cy + A * Math.sqrt(Math.max(0.1, 1 - (x / W) ** 2)) + lift; places.push([x, y, F * 0.25]); const root = cy + A * 0.6; pieces.push(E.place === 'stalks' ? { d: capsule([x * 0.8, root, 0], [x, y - er * 0.4, F * 0.2], er * 0.5, er * 0.45), k: 0.08, c: paint, fur: 0.3 } : { d: ellipsoid(x, y - er * 0.25, F * 0.25 - er * 0.5, er * 1.1, er * 1.12, er), k: 0.06, c: paint, fur: 0.3 }); }
  } else if (E.place === 'sides') for (let i = 0; i < n; i++) places.push([(i & 1 ? 1 : -1) * W, ey + Math.floor(i / 2) * er * 2, null]);
  else if (n === 1) places.push([0, ey]);
  else if (n === 2) places.push([-gx, ey], [gx, ey]);
  // The lamps of a traffic light: as many big rings on the face as eyes, one eye in each.
  else if (lamps) places.push(...lamps);
  else if (n === 3) { const high = Math.min(ey + er * 0.95, top - er * 1.25), y = Math.max(by + 0.08 + er * 0.7, Math.min(ey, high - er * 0.8)), x = Math.max(gx, er * (h.brows ? 1.9 : 1.7)); places.push([-x, y], [0, Math.max(high, y + er * 0.8)], [x, y]); }
  else { const row = Math.ceil(n / 2); for (let i = 0; i < n; i++) { const r = i < row ? 0 : 1, k = r ? i - row : i, m = r ? n - row : row; places.push([(k - (m - 1) / 2) * er * 2.15, ey + r * er * 1.95]); } }

  const deep = around(pieces, 0.14, 3.2);
  const mc = sculpt({ pieces, cuts, mouth, box: [deep[0], Math.min(deep[1], -0.12), deep[2], deep[3], deep[4], deep[5] + 0.12], cell: clamp((deep[4] - deep[1]) / 62, 0.022, 0.034) });
  const ownFur = !['fleece', 'felt', 'velvet', 'satin', 'towel', 'knit', 'metal', 'plastic', 'glow', 'glass'].includes(h.fabric);
  // Hard heads keep the skin of the cloth, because only the cloth bends with the mouth.
  const hard = isHard(h.fabric), w = weave(hard ? 'satin' : h.fabric, { color: h.color, tips: h.tips, area: 1.6 * clamp((W * A) / 0.3, 0.5, 2), seam: ownFur || hard ? 0 : 0.6 }), foam = fleece(mc, uCab, { BOCA: '' }, w.fleece);
  if (hard) Object.assign(foam.material, h.fabric === 'metal' ? { metalness: 0.55, roughness: 0.38, envMapIntensity: 1.1 } : { roughness: 0.3, envMapIntensity: 0.9 });
  headGroup.add(foam);
  for (const f of w.fur ?? []) headGroup.add(strands(mc, uCab, { BOCA: '' }, f));

  if (shell.length) {
    // The round window of the helmet leaves both eyes and the nose inside.
    const wide = Math.max(...places.map(p => Math.abs(p[0]))) + er * 1.05, seen = shell.map(q => q.t === 'ring' && q.axis === 'z' && Math.abs(q.p[0]) < 0.2 && q.r[0] * U > W * 0.3 && q.r[0] * U < wide ? { ...q, r: [wide / U, ...q.r.slice(1)], p: [0, (ey - er * 0.45 - cy) / U, q.p[2]] } : q);
    const f = forms(seen, { u: U, color: h.color }); headGroup.add(moved(sew({ pieces: f.pieces, cuts: f.cuts, cell: 0.03 }, shell[0].fabric, shared, {}), c0));
  }

  // What is sewn on follows the turn of the mouth where it is sewn.
  const attached = [];
  const turnAt = (x, y, z, side) => { const y0 = by + curve * x * x, a = Math.atan2(y - y0, z - bz), s = side ?? Math.sign(a) * (1 - smoothstep(1.3, 2.9, Math.abs(a))); return s * (s > 0 ? uBoca.value.z : uBoca.value.w); };
  const attach = (o, p, side) => { const g = new THREE.Group(); g.add(o); headGroup.add(g); attached.push({ g, p: V(...p), side }); return g; };
  /** Something modelled in the space of the head, turned as a rigid thing round `p`. */
  const fixed = (o, p, side) => { o.position.set(-p[0], -p[1], -p[2]); return attach(o, p, side); };
  const surfaceAt = (x, y) => 3.2 - touch(mc.solid, [x, y, 3.2], [0, 0, -1], 0.003, 110);
  // On a snout what is above the mouth rests on the upper jaw: not in the gap between both, nor in the air over the tip.
  const landed = (x, y) => { let z = surfaceAt(x, y); if (h.snout && y > by) { const inGap = () => angle(x, y, z) < mouth.a + 0.06; for (let k = 0; k < 30 && inGap(); k++) { y += 0.02; z = surfaceAt(x, y); } for (let k = 0; k < 14 && mc.solid(x, y, z) > 0.02 && !inGap(); k++) { y -= 0.02; z = surfaceAt(x, y); } } return [y, z]; };
  const cast = (o, d) => cast0(o, d), cast0 = (o, d) => { const w = V(...d).normalize(); return V(...o).addScaledVector(w, touch(mc.solid, o, w.toArray(), 0.003, 110)); };
  const normal = p => { const e = 0.02, s = mc.solid; return V(s(p.x + e, p.y, p.z) - s(p.x - e, p.y, p.z), s(p.x, p.y + e, p.z) - s(p.x, p.y - e, p.z), s(p.x, p.y, p.z + e) - s(p.x, p.y, p.z - e)).normalize(); };
  /** Half the width of the head at a height. */
  const halfWidth = y => 3 - touch(mc.solid, [3, y, 0], [-1, 0, 0], 0.003, 110);
  const hug = (P, fabric, op) => { const m = sculpt({ pieces: P, cuts: op?.cuts, box: op?.box ?? [deep[0] - 0.12, deep[1] - 0.05, deep[2] - 0.12, deep[3] + 0.12, deep[4] + 0.16, deep[5] + 0.12], cell: op?.cell ?? 0.028 }), g = new THREE.Group(); dress(m, g, isHard(fabric) ? 'satin' : fabric, uCab, { defs: { BOCA: '' }, color: P[0].c, area: 0.4, ...op }); if (isHard(fabric)) g.traverse(o => { if (o.userData.u) Object.assign(o.material, { metalness: fabric === 'metal' ? 0.7 : 0, roughness: 0.32, envMapIntensity: 1.1 }); }); headGroup.add(g); return m; };

  // Tongue, teeth, cheeks
  {
    const l = Math.min(0.75, (tip - bz) * 0.62), tw = h.beak ? 0.09 : Math.min(slim * 0.46, 0.24), t = sew({ pieces: [{ d: ellipsoid(0, 0, l * 0.5, tw, 0.035, l * 0.55), c: M.tongue }], box: [-tw - 0.06, -0.1, -0.12, tw + 0.06, 0.1, l * 1.05 + 0.1], cell: 0.024 }, 'felt', shared), g = new THREE.Group(), q = new THREE.Group();
    t.position.y = 0.035; g.rotation.x = 0.3; g.add(t); q.add(g); attach(q, [0, by, bz + 0.06], -1);
  }
  if (M.teeth !== 'none' && !h.beak) {
    const down = M.teeth === 'tusks', s = down ? -1 : 1, span = slim * (h.snout ? 0.6 : 0.36), X = M.teeth === 'one' ? [0.03] : M.teeth === 'two' ? [-0.055, 0.055] : M.teeth === 'row' ? [-1, -0.5, 0, 0.5, 1].map(v => v * span) : M.teeth === 'sharp' ? [-1, -0.67, -0.33, 0, 0.33, 0.67, 1].map(v => v * span) : [-span * 0.85, span * 0.85];
    for (const x of X) {
      const y0 = by + curve * x * x, zz = surfaceAt(x, y0 + s * 0.2), yb = y0 + s * Math.max(0.06, (zz - bz) * 0.31 + 0.015), z = surfaceAt(x, yb) - 0.05, sharp = !['two', 'row', 'one'].includes(M.teeth), c = 0xfff3d8;
      attach(sew({ pieces: [sharp ? { d: capsule([0, 0.02, 0], [0, -s * (M.teeth === 'sharp' ? 0.1 : 0.13), 0.02], 0.045, 0.014), c } : { d: box(0, -s * 0.03, 0, M.teeth === 'row' ? span * 0.23 : 0.05, M.teeth === 'row' ? 0.055 : 0.075, 0.028, 0.02), c }], cell: 0.016 }, 'felt', shared), [x, yb, z], s);
    }
  }
  // The lips of a person are two strips of felt, full in the middle and fine at the corners.
  if (sewnLips) {
    const w = W * (M.size === 'small' ? 0.38 : 0.52), high = 0.045 * h.size;
    for (const up of [1, -1]) hug([{ d: (x, Yy, Zz) => {
      if (Zz < bz + 0.05) return 0.3;
      const k = 1 - (x / w) ** 2, full = high * Math.max(0, k) ** 0.6 * (up > 0 ? 0.8 - 0.3 * Math.exp(-((x / (w * 0.16)) ** 2)) : 1), a = angle(x, Yy, Zz) * up, out = Math.hypot(Yy - by - curve * x * x, Zz - bz);
      return Math.max(mc.solid(x, Yy, Zz) - 0.03 * Math.max(0.2, k), (a - mouth.a) * out - full, (mouth.a - 0.12 - a) * out, (Math.abs(x) - w) * 0.8);
    }, c: M.lips }], 'felt', { box: [-w - 0.05, by - high * 2 - F * 0.45, bz, w + 0.05, by + high * 2 + F * 0.45, deep[5] + 0.06], cell: 0.016 });
  }
  if (h.cheeks !== undefined && !h.beak) for (const s of [-1, 1]) { const x = s * W * 0.62, y = Math.max(by + 0.13, Math.min(by + curve * x * x + 0.31 * (surfaceAt(x, by + 0.2) - bz) + 0.09 * h.size, Math.max(by + 0.13, ey - er * 0.6))); hug([{ d: (X, Yy, Zz) => Zz < 0 ? 0.3 : Math.max(mc.solid(X, Yy, Zz) - 0.012, Math.hypot(X - x, (Yy - y) * 1.15) - 0.095 * h.size), c: h.cheeks }], 'felt', { box: [x - 0.16, y - 0.16, 0, x + 0.16, y + 0.16, deep[5]], cell: 0.016 }); }

  // Eyes
  const slant = { asleep: 0, wide: 0, sleepy: 0.02, angry: -0.3, sad: 0.34, happy: 0.12, neutral: 0.08 }[E.mood], droop = { asleep: -0.72, wide: 0.86, sleepy: 0.02, angry: 0.34, sad: 0.3, happy: 0.62, neutral: 0.5 }[E.mood], lid = E.lid ?? (E.mood === 'asleep' ? mix(h.color, 0, 0.1) : ['sleepy', 'angry', 'sad'].includes(E.mood) ? mix(h.color, 0, 0.28) : undefined), eyes = [], several = places.length > 2;
  for (const [x, y, z0, lit] of places) {
    const g = new THREE.Group(), s = Math.sign(x), side = E.place === 'sides', p = side ? cast([s * 3, y, F * 0.58], [-s, 0, 0]) : null, button = E.kind === 'button', glow = E.kind === 'glow';
    const flat = ownFur ? 0.03 : 0, z = side ? p.z : z0 ?? surfaceAt(x, y) - er * (button ? 0.35 : 0.12) + flat, px = side ? p.x + s * er * 0.05 : x;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(er, 36, 24), button ? plastic(E.iris ?? 0x15120f, 0.12) : glow ? new THREE.MeshStandardMaterial({ color: lit ?? E.iris ?? E.white, emissive: lit ?? E.iris ?? 0xffe070, emissiveIntensity: 1.3 }) : plastic(E.white));
    ball.castShadow = ball.receiveShadow = true;
    g.add(ball);
    // The lamp of a traffic light looks too.
    if (glow && lit !== undefined) { const dark = new THREE.Mesh(new THREE.SphereGeometry(er * 1.024, 28, 10, 0, 7, 0, 0.36), pupilMaterial); dark.rotation.x = Math.PI / 2; g.add(dark); }
    if (!button && !glow) {
      const look = new THREE.Group(), a = E.pupil, disc = (r, an, m) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 10, 0, 7, 0, an), m); o.rotation.x = Math.PI / 2; look.add(o); return o; };
      if (E.iris !== undefined) disc(er * 1.012, Math.min(1.1, a * 1.75), plastic(E.iris, 0.2));
      const dark = disc(er * 1.024, a, pupilMaterial);
      if (E.kind === 'slit') dark.scale.x = 0.36;
      look.rotation.set(0.02, side ? -s * 0.35 : -s * 0.13, 0);
      g.add(look);
    }
    // The lid is a cap of felt over the ball, cut where the mood asks.
    if (lid !== undefined) { const cut = droop * er, q = sew({ pieces: [{ d: (x, y, z) => smax(Math.hypot(x, y, z) - er * 1.1, cut - y - Math.max(0, -z) * 0.6, 0.012), c: lid }], box: [-1, -1, -1, 1, 1, 1].map(v => v * er * 1.25), cell: er / 9 }, 'felt', shared); q.rotation.set(-0.12, 0, -s * slant); g.add(q); }
    // Lashes: a fan of curved hairs over a dark line that follows the edge of the eye.
    if (E.lashes !== undefined) {
      const ink = new THREE.MeshStandardMaterial({ color: mix(E.lashes, 0x100a0c, 0.6), roughness: 0.9 }), rim = 1.13 * er, at = (a, r, z) => V(Math.sin(a) * r, Math.cos(a) * r, z), o = s || 1, line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-0.9, -0.3, 0.35, 0.95, 1.5].map(a => at(a * o, rim * 0.98, er * 0.34))), 24, er * 0.055, 6), ink);
      g.add(line);
      for (const k of [0, 1, 2, 3, 4]) { const a = o * (0.05 + k * 0.33), long = er * (0.26 + k * 0.05); g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(a, rim * 0.97, er * 0.34), at(a + o * 0.05, rim + long * 0.6, er * 0.62), at(a + o * 0.14, rim + long, er * 0.66)]), 8, er * 0.042, 5), ink)); }
    }
    g.scale.z = 0.85;
    g.rotation.y = side ? s * 1.05 : s * clamp(Math.abs(x) / W, 0, 1) * 0.25;
    attach(g, [px, y, z], 1);
    eyes.push({ x: px, y, z: side ? p.z : z, s });
  }
  if (h.brows && eyes.length) for (const e of eyes.length === 1 ? [{ ...eyes[0], s: 0 }] : eyes.filter(q => q.s && Math.abs(q.y - Math.max(...eyes.map(r => r.y))) < er * 2.1)) {
    const y = e.y + er * (E.lashes !== undefined ? 1.42 : E.mood === 'angry' ? 1.12 : 1.32), l = er * (several ? 0.75 : 1.05), fine = E.lashes !== undefined, t = 0.036 * h.brows.thick * h.size * (fine ? 0.55 : 1), a = h.brows.angle * 0.5 * (e.s || 0), P = [{ d: path([[-l, -0.02 * h.size, -0.05], [0, 0.045 * h.size, 0.02], [l, -0.02 * h.size, -0.05]], t, t), c: h.brows.color }];
    const m = sculpt({ pieces: P, box: around(P, 0.05, 0.5), cell: 0.02 }), g = new THREE.Group();
    dress(m, g, 'fur', shared, { color: h.brows.color, area: 0.03, hair: { len: 0.06 * h.brows.thick * (fine ? 0.45 : 1), count: 260, comb: [(e.s || 1) * 0.9, 0.2, 0], width: 0.02 } });
    g.rotation.z = -a;
    attach(g, [e.x, y, Math.max(e.z + er * 0.3, surfaceAt(e.x, Math.min(y, top - 0.02))) + 0.03], 1);
  }

  // Nose
  if (h.nose && !h.beak) {
    const N = h.nose, s = 0.115 * N.size * h.size, c = N.color ?? (N.shape === 'human' || N.shape === 'hooked' ? mix(h.color, 0xc04030, 0.16) : mix(h.color, 0xe8502c, 0.45)), end = h.snout && ['cat', 'dog', 'ball', 'button', 'pig', 'flat'].includes(N.shape);
    const y0 = end ? by + Math.max(0.15, h.snout.height * A) * 0.62 + 0.03 : clamp(by + (ey - by) * 0.42, by + 0.1 + s * 0.5, Math.max(by + 0.12, ey)), [y, z] = landed(0, y0);
    const P = {
      ball: [{ d: ellipsoid(0, 0, 0, s * 1.1, s * 0.95, s * 0.95), c }], button: [{ d: ellipsoid(0, 0, 0, s * 0.8, s * 0.62, s * 0.7), c }], flat: [{ d: ellipsoid(0, 0, 0, s * 1.6, s * 0.7, s * 0.6), c }],
      long: [{ d: capsule([0, 0, -0.05], [0, -0.04, 0.12 + s * 2.6], s * 0.7, s * 0.85), c }], human: [{ d: capsule([0, s * 1.3, -s * 0.5], [0, 0, s * 0.35], s * 0.42, s * 0.72), c }, { d: ellipsoid(s * 0.5, -s * 0.15, 0, s * 0.42, s * 0.4, s * 0.4), c, k: 0.03 }, { d: ellipsoid(-s * 0.5, -s * 0.15, 0, s * 0.42, s * 0.4, s * 0.4), c, k: 0.03 }],
      hooked: [{ d: path([[0, s * 1.5, -s * 0.4], [0, s * 0.8, s * 1.1], [0, -s * 0.5, s * 1.5]], s * 0.5, s * 0.42), c }], pig: [{ d: (x, Yy, Zz) => Math.max(Math.hypot(x / 1.25, Yy) - s * 1.25, Math.abs(Zz) - 0.07), c: (x, Yy) => Math.hypot(Math.abs(x) - s * 0.55, Yy) < s * 0.3 ? mix(c, 0, 0.6) : c }],
      cat: [{ d: sheet([[-s, s * 0.6], [s, s * 0.6], [0, -s * 0.8]], 0.05, 0.02), c }], dog: [{ d: ellipsoid(0, 0, 0, s * 1.2, s * 0.85, s * 0.8), c: N.color ?? 0x2a2226 }],
    }[N.shape];
    attach(sew({ pieces: P, cell: 0.02 }, 'fleece', shared), [0, y, z + s * 0.2], 1);
  }
  if (h.ears) {
    // Who has a long muzzle, a horse or a wolf, carries pointed ears upright.
    const e = h.ears, k = Math.min(e.size, e.shape === 'elephant' ? 1.7 : 9) * U, up = e.shape === 'pointed' && h.snout?.length > 0.9, shape = up ? 'cat' : e.shape, high = up ? [0.42, 1, -0.05] : EAR_AT[e.shape],
      // Under a hat the ears of an animal come out at its sides.
      under = high[1] > 0.55 && h.wear.some(w => (HATS[w.kind] || w.kind === 'hood')), at = under ? [1, 0.36, 0.02] : high, inner = e.inner ?? mix(e.color, 0xf08a90, 0.5);
    for (const s of [1, -1]) {
      const F2 = forms(EARS[shape]().map(q => ({ p: [0, 0, 0], k: 0.03, ...q, color: q.inner ? inner : e.color })), { u: k }), g = sew({ pieces: F2.pieces, cell: 0.024 }, ownFur ? 'fur' : isHard(h.fabric) ? 'metal' : 'fleece', shared, { small: true });
      const y = clamp(cy + at[1] * A, by, top), p = at[1] > 0.55 ? cast([at[0] * W, 3.4, at[2] * F], [0, -1, 0]) : cast([3, at[1] < 0.3 ? Math.max(ey - er * 0.2, by + 0.1) : y, at[2] * F - 0.03], [-1, 0, 0]);
      if (at[1] > 0.55) p.y -= 0.03;
      const o = new THREE.Group(); o.add(g); if (up) o.scale.set(0.7, 1.15, 1); if (s < 0) o.scale.x *= -1;
      if (under) { o.rotation.z = -s * (shape === 'rabbit' ? 1.75 : 1.15); p.x -= 0.06; p.y += 0.02; }
      attach(o, [p.x * s, p.y, p.z]);
    }
  }

  // Hair, beard and moustache
  let wig; const hairAt = Math.max(ey + er * 1.12, cy + A * 0.3);
  if (h.hair) {
    const q = h.hair, S = HAIR[q.style === 'mane' && (E.place === 'sides' || h.snout?.length > 1.25) ? 'horsemane' : q.style], c = q.color, light = q.tips ?? mix(c, 0xffffff, 0.28), vol = S.vol * q.volume * h.size, az = dice(seed), covered = h.wear.some(w => HATS[w.kind] || w.kind === 'hood');
    const front = q.style === 'fringe' || q.fringe ? ey + er * 0.72 : Math.min(hairAt, top - A * 0.12), side = cy + A * S.side, back = cy + A * S.back;
    const limit = a => a < 1.1 ? front : a < 1.75 ? lerp(front, side, smoothstep(1.1, 1.6, a)) : lerp(side, back, smoothstep(1.75, 2.5, a));
    const d = (x, y, z) => {
      const a = Math.atan2(Math.abs(x), z), e = mc.solid(x, y, z) - vol;
      if (S.ring) return Math.max(e, z - F * 0.38 + Math.max(0, y - cy) * 0.1, -z - F * 0.75, -(Math.hypot(x / W, (y - cy) / A) - 0.84) * 0.5);
      if (S.crest) return Math.max(e, Math.abs(x) - 0.13 * h.size, z > 0 ? front - A * 0.1 - y : by - A * 0.6 - y);
      if (S.strip) return Math.max(e, Math.abs(x) - S.strip, a < 1.5 ? front - y : back - y);
      if (S.spot) return Math.max(e, Math.hypot(x, z) - S.spot, cy - y);
      return smax(e, Math.max((limit(a) - y) * 0.7, S.crownless ? y - cy - A * 0.42 : -9), 0.03);
    };
    const len = (S.len ?? 0.2) * (['long', 'mop', 'spikes', 'mohawk', 'tuft', 'horsemane', 'mane', 'bob'].includes(q.style) ? clamp(q.length, 0.4, 1.8) : 1) * h.size;
    // What grows over the face ends above the eyes.
    const brow = ey + er * (q.style === 'mop' ? 0.1 : 0.55), clear = (x, y, z) => { const a = Math.atan2(Math.abs(x), z); return S.crest && z > -F * 0.1 ? 0.35 : S.ring || S.strip || S.spot || S.crest || a > 1.25 ? 1 : lerp(clamp((y - brow) / len, 0.1, 1), 1, smoothstep(0.95, 1.25, a)); };
    const m = hug([{ d, c, fur: clear }], S.curls ? 'towel' : 'fleece', { cell: 0.03, box: [deep[0] - vol - 0.1, deep[1], deep[2] - vol - 0.1, deep[3] + vol + 0.1, deep[4] + vol + 0.1, Math.min(deep[5], F + vol + 0.2)] });
    const lay = (mesh, into, u, defs, more) => { if (mesh.idx.length) into.add(strands(mesh, u, defs, { count: S.count ?? 5000, len, width: S.width ?? 0.026, comb: S.comb ?? [0, -0.7, 0], lift: S.lift ?? 0.4, wavy: S.wavy ?? 0.4, tips: light, blend: 0.3, ...more })); };
    if (!S.curls) lay(m, headGroup, uCab, { BOCA: '' });
    else if (m.idx.length) {
      const C = [];
      for (let i = 0; i < 170; i++) { const k = ((az() * m.pos.length / 3) | 0) * 3, o = V(m.pos[k], m.pos[k + 1], m.pos[k + 2]), nn = V(m.nor[k], m.nor[k + 1], m.nor[k + 2]); if (o.z > F * 0.7 && o.y < front + 0.03) continue; const r = (0.05 + az() * 0.04) * q.volume, u = V(az() - 0.5, az() - 0.5, az() - 0.5).cross(nn).normalize(), w = u.clone().cross(nn), L = []; for (let s = 0; s < 15; s++) L.push(o.clone().addScaledVector(nn, 0.01 + s * 0.009).addScaledVector(u, Math.cos(s * 0.86) * r).addScaledVector(w, Math.sin(s * 0.86) * r)); C.push(new THREE.CatmullRomCurve3(L)); }
      const y = yarn(C, c, 0.022); fixed(y, [0, cy + A * 0.5, -0.05], 1);
    }
    // Locks: tails, braids, quiffs and curtains of hair, each one along its curve.
    const lock = (P, r0, r1, o = {}) => {
      const f = [{ d: path(P, r0, r1), c, fur: 1 }], g = new THREE.Group(), mm = sculpt({ pieces: f, box: around(f, 0.05), cell: 0.03 });
      dress(mm, g, 'fleece', shared, { color: c });
      const [a, b] = [V(...P[0]), V(...P.at(-1))], dir = b.sub(a).normalize();
      lay(mm, g, shared, {}, { count: 2600, len: o.len ?? 0.2, comb: o.comb ?? dir.multiplyScalar(1.2).toArray(), lift: 0.25, wavy: 0.25, ...o });
      const w = new THREE.Group(); w.add(g); g.position.set(-P[0][0], -P[0][1], -P[0][2]);
      const s = attach(w, P[0], o.side ?? 1); if (o.sway) tics.push((t, wind) => { w.rotation.z = wind.x * 0.6 * o.sway + Math.sin(t * 1.3) * 0.02; w.rotation.x = -wind.y * 0.5 * o.sway; }); return s;
    };
    const L = q.length;
    if (q.style === 'quiff' && !covered) lock([[-W * 0.4, front + 0.02, F * 0.68], [-W * 0.1, top + 0.08 * q.volume, F * 0.72], [W * 0.42, top + 0.05, F * 0.35]], 0.12 * q.volume, 0.08, { len: 0.18, comb: [0.6, 0.5, -0.8] });
    if (q.style === 'sidepart' && !covered) lock([[-W * 0.42, top - A * 0.1, F * 0.4], [0, top - A * 0.03, F * 0.66], [W * 0.62, front + 0.02, F * 0.55]], 0.09, 0.05, { len: 0.16 });
    if (q.style === 'long' || q.style === 'mullet') { const y1 = cy - A - 0.45 * L * h.size; for (const x of [-0.72, -0.25, 0.25, 0.72]) lock([[x * W * 1.05, cy + A * 0.25, -F * (Math.abs(x) > 0.5 ? 0.42 : 0.85)], [x * W * 1.3, cy - A * 0.6, -F * (Math.abs(x) > 0.5 ? 0.45 : 0.9)], [x * W * 1.35, y1, -F * 0.62]], 0.14, 0.09, { len: 0.26, sway: 0.4 }); }
    if (q.style === 'ponytail') lock([[0, cy + A * 0.75, -F * 0.75], [W * 0.5, cy + A * 0.95, -F * 1.35], [W * 1.15, cy + A * 0.1, -F * 1.25], [W * 1.3, cy - A * (0.5 + 0.55 * L), -F * 0.9]], 0.1, 0.14, { len: 0.26, sway: 1, comb: [0.1, -1, 0] });
    if (q.style === 'pigtails') for (const s of [-1, 1]) lock([[s * W * 0.86, cy + A * 0.4, -F * 0.15], [s * W * 1.35, cy + A * 0.35, -F * 0.1], [s * W * 1.5, cy - A * 0.45 * L, 0.02]], 0.09, 0.13, { len: 0.24, sway: 1, comb: [0, -1, 0] });
    if (q.style === 'braids') for (const s of [-1, 1]) {
      const P = [], N2 = Math.round(4 + 4 * L); for (let i = 0; i <= N2; i++) P.push({ d: ellipsoid(s * W * (0.98 + 0.06 * Math.sin(i * 2)), cy - A * 0.15 - i * 0.13, F * 0.18 + i * 0.022, 0.1, 0.085, 0.09), c: i === N2 - 1 ? 0xd8352f : c, k: i ? 0.015 : 0 });
      fixed(sew({ pieces: P, cell: 0.024 }, 'knit', shared), [s * W * 0.98, cy - A * 0.1, F * 0.18], undefined);
    }
    // A tall wig: rolls of hair one over another, narrower as they rise, with curls at the sides.
    if (q.style === 'tower' && !h.wear.some(w => HATS[w.kind] && !['crown', 'tiara'].includes(w.kind) || w.kind === 'hood')) {
      const tall = (0.75 + 0.45 * L) * h.size * Math.sqrt(q.volume), n = Math.max(3, Math.round(tall / 0.26)), P = [], step = tall / n;
      for (let i = 0; i < n; i++) { const r = W * lerp(0.92, 0.5, i / (n - 1)); P.push({ d: ellipsoid(0.03 * Math.sin(i * 2.3), i * step, 0, r, step * 0.72, r * 0.86), c: i % 2 ? c : mix(c, 0x000000, 0.05), k: 0.03, fur: 1 }); }
      const mm = sculpt({ pieces: P, box: around(P, 0.06), cell: 0.034 }), g = new THREE.Group(); dress(mm, g, 'fleece', shared, { color: c });
      lay(mm, g, shared, {}, { count: 5200, len: 0.13, comb: [1.1, 0.15, 0], lift: 0.12, wavy: 0.3 }); attach(g, [0, top - A * 0.12, -F * 0.12], 1); wig = (x, y, z) => { let e = 9; for (const o of P) e = Math.min(e, o.d(x, y - top + A * 0.12, z + F * 0.12)); return e; };
      for (const s of [-1, 1]) { const R = 0.13 * h.size, e = [0, 1, 2].map(i => ({ d: ellipsoid(0, -i * R * 1.5, 0, R * 1.25, R * 0.85, R), c, k: 0.02 })); attach(sew({ pieces: e, cell: 0.026 }, 'fleece', shared), [s * W * 1.02, cy + A * 0.05, -F * 0.05], 1); }
    }
    if (q.style === 'bun' && !h.pieces.some(e => e.spot === 'top' && !e.n && !e.mirror && e.forms.some(o => ['cone', 'dome'].includes(o.t) && Math.max(...[].concat(o.r)) * e.size > 0.55))) { const r = 0.2 * q.volume * h.size, p = [0, top + r * 0.45, -F * 0.3], f = [{ d: ellipsoid(0, 0, 0, r, r * 0.9, r), c }], mm = sculpt({ pieces: f, box: around(f), cell: 0.028 }), g = new THREE.Group(); dress(mm, g, 'fleece', shared, { color: c }); lay(mm, g, shared, {}, { count: 1800, len: 0.12, comb: [0.6, 0, 0.4], lift: 0.2 }); attach(g, p, 1); }
  }
  if (h.beard && !h.beak) {
    const q = h.beard, short = /short|goatee|stubble|braid|plait|trenza/.test(q.style), goat = /goatee|perilla/.test(q.style), len = (short ? 0.12 : 0.4) * q.size;
    const d = (x, y, z) => { const yl = by + curve * x * x - 0.05 - Math.max(0, z - bz) * 0.3, up = by + (ey - by) * 0.75; return Math.max(mc.solid(x, y, z) - 0.03, goat ? Math.abs(x) - W * 0.3 : -9, z > F * 0.35 ? y - (Math.abs(x) > slim * 0.72 && !goat ? up : yl) : y - up, -z - 0.02, cy - A * 1.2 - y); };
    const m = hug([{ d, c: q.color, fur: 1 }], 'fleece', { cell: 0.03 });
    if (m.idx.length) headGroup.add(strands(m, uCab, { BOCA: '' }, { count: goat ? 1200 : 4200, len, width: 0.026, comb: [0, -0.9, 0.25], lift: 0.45, wavy: 0.6, tips: mix(q.color, 0xffffff, 0.3), blend: 0.35 }));
  }
  if (h.beard && !h.beak && /braid|plait|trenza/.test(h.beard.style)) {
    const q = h.beard, n = Math.round(4 + 3 * q.size), r = 0.115 * h.size;
    for (const s of [-1, 1]) { const x = s * W * 0.34, y = by - A * 0.28, z = surfaceAt(x, y) + 0.05, P = []; for (let i = 0; i <= n; i++) P.push({ d: ellipsoid(0.03 * Math.sin(i * 2) * s, -i * r * 1.35, i * 0.012, r * lerp(1.15, 0.8, i / n), r * 0.88, r), c: i === n - 1 ? mix(q.color, 0x000000, 0.45) : q.color, k: i ? 0.015 : 0 }); attach(sew({ pieces: P, cell: 0.024 }, 'knit', shared), [x, y, z], -1); }
  }
  if (h.moustache && !h.beak) {
    const q = h.moustache, s = q.size * h.size, y = by + Math.max(0.12, (surfaceAt(0, by + 0.2) - bz) * 0.31 + 0.02), z = surfaceAt(0, y) + 0.03, up = /curl|handle|up/.test(q.style) ? 0.12 : -0.06, P = [-1, 1].map(l => ({ d: path([[l * 0.03, 0, 0.01], [l * 0.16 * s, 0.03, 0], [l * 0.34 * s, up * s, -0.07]], 0.06 * s, 0.022 * s), c: q.color, fur: 1 }));
    const m = sculpt({ pieces: P, box: around(P, 0.05, 0.9), cell: 0.022 }), g = new THREE.Group();
    dress(m, g, 'fleece', shared, { color: q.color, small: true });
    g.add(strands(m, shared, {}, { count: 1100, len: 0.08 * s, width: 0.022, comb: [0, -0.5, 0.2], tips: mix(q.color, 0xffffff, 0.3), blend: 0.3 }));
    attach(g, [0, y, z], 1);
  }

  // Loose pieces and hats
  let crown = wig; // The hat, as a solid; or a wig as tall as a hat.
  const top3 = (x, y, z) => Math.min(mc.solid(x, y, z), crown(x, y, z)), onHat = (o, d) => { const w = V(...d).normalize(); return V(...o).addScaledVector(w, touch(top3, o, w.toArray(), 0.003, 160)); };
  // A cut-out drawn round its middle lies on the skin; petals and spines stand out from it.
  const flat = q => q.area !== 'around' && q.forms.every(e => e.t === 'sheet' && Math.min(...e.outline.map(o => o[1])) * e.r[1] < -0.08);
  const helmet = h.wear.some(w => w.kind === 'helmet'), onTop = q => crown && (['top', 'crown'].includes(q.spot) || helmet && q.spot === 'forehead');
  // What hangs from the nape is seen at one side of it, and what is on the nose goes over the nose.
  const seenFrom = q => q.spot === 'nape' && !q.n && !q.mirror && q.dir && Math.abs(q.dir[0]) < 0.1 && widest(forms(q.forms, { u: U * q.size, color: q.color }).pieces) < W * 0.5 ? { ...q, dir: [q.left ? -0.8 : 0.8, -0.15, -0.6] } : q;
  function place(q, F2, { settle = false, over = settle } = {}) {
    const u = U * q.size, R0 = settle ? widest(F2.pieces) : 0;
    const make = () => sew({ pieces: F2.pieces, cuts: F2.cuts, cell: clamp(u * 0.045, 0.018, 0.03) }, q.fabric, shared, { color: q.color });
    const put = (dir, s, turn = 1, scale = 1) => {
      const cast = onTop(q) && (!settle || wig) ? onHat : cast0, D = V(dir[0] * s, dir[1], dir[2]), origin = V(D.x * W, cy + D.y * A, D.z * F), n0 = V(D.x / W, D.y / A, D.z / F).normalize(); let p = cast(origin.clone().addScaledVector(n0, 2.4 + W).toArray(), n0.clone().negate().toArray());
      if (dir[1] === 1 && !dir[0] && !dir[2]) p = cast([clamp((q.shift?.[0] ?? 0) * W, -W * 0.8, W * 0.8) * s, 3.6, -(q.shift?.[1] ?? 0) * F * 0.5], [0, -1, 0]);
      else if (q.shift) { p.x += D.x && Math.abs(D.x) > 0.6 ? 0 : q.shift[0] * W * (q.mirror || q.dir?.[0] ? s : 1); p.y += q.shift[1] * A; if (D.z > 0.3) [p.y, p.z] = landed(p.x, p.y); }
      // Tears come out of the eyes and run down over the mouth, however open it is.
      const eye = !q.n && (q.tear || /l[aá]grima|\btears?\b/i.test(q.what ?? '')) && eyes.filter(e => q.mirror || q.shift ? e.s === (Math.sign((q.dir?.[0] || q.shift?.[0] || 1)) * s || 1) : true)[0];
      if (eye) { const w = new THREE.Group(), o = make(), y = eye.y - er * 0.75, high = around(F2.pieces, 0, 3)[4]; o.scale.x = s; w.scale.setScalar(0.7); w.add(o); let z = surfaceAt(eye.x + eye.s * er * 0.35, y); for (let k = 0; k < 6; k++) z = Math.max(z, surfaceAt(eye.x + eye.s * er * 0.35, y - k * 0.08) || 0); attach(Object.assign(w, { name: q.what }), [eye.x + eye.s * er * 0.35, y - high * 0.7, z + 0.03], 1); return p; }
      // A lamp on a helmet sits on its front.
      if (onTop(q) && q.spot === 'forehead') p = onHat([(q.shift?.[0] ?? 0) * W * 0.5, Math.max(ey + er, cy + A * 0.15) + W * 0.45, 3.6], [0, 0, -1]);
      if (settle && !wig && R0 > U * 0.4) { let y = p.y; const floor = eyes.length && E.place !== 'top' ? Math.min(top - 0.02, Math.max(...eyes.map(e => e.y)) + er * (h.brows ? 1.6 : 0.95)) : cy + A * 0.3; while (y > floor && halfWidth(y) < R0 * 0.93) y -= 0.02; p.y = y + (h.hair && !['mohawk', 'tuft'].includes(h.hair.style) ? 0.05 : 0); p.z -= F * 0.04; }
      const o = make(), g = new THREE.Group(); g.add(o);
      if (q.touch) o.userData.played = { q, s, scale: h.size };
      if (s < 0) g.scale.x = -1;
      const w = new THREE.Group(); w.add(g);
      if (q.turn) o.rotation.set(...q.turn.map(v => v * Math.PI / 180));
      // A star drawn round its middle stands on top of the head, not half inside it.
      if (q.spot === 'top' && !q.n && q.forms.every(e => e.t === 'sheet')) { const low = Math.min(...F2.pieces.map(e => around([e], 0, 2)[1])); if (low < -0.1 * u) p.y -= low * 0.75; }
      const nn = normal(p), grow = q.grow ?? (q.n ? flat(q) ? 'face' : 'out' : D.z < -0.5 ? 'behind' : undefined);
      if (grow === 'out') w.quaternion.setFromUnitVectors(Y, nn); else if (grow === 'face') w.quaternion.setFromUnitVectors(Z, nn); else if (grow === 'behind' && !backwards(F2.pieces)) w.rotation.y = Math.PI;
      w.scale.setScalar(scale);
      p.addScaledVector(nn, settle ? 0 : -0.015);
      // What stands on the head never hides the eyes: it goes up until they look out.
      if (over && !q.rim && eyes.length && !(onTop(q) && q.spot === 'forehead')) { const free = Math.max(...eyes.map(e => e.y)) + er * (E.place === 'sides' ? 0.5 : 0.75) + (['shag', 'fur', 'feathers'].includes(q.fabric) ? 0.33 : 0); let k = 0; while (k < 40 && eyes.some(e => [-0.6, 0, 0.6].some(i => hides(F2.pieces, e.x + i * er - p.x, free - p.y, e.z - p.z)))) { p.y += 0.03; k++; } }
      // Neither do the stripes of a face: they sink until the eyes look out.
      if (!over && !q.n && q.spot === 'face' && eyes.length && q.mirror && !q.forms.some(e => e.t === 'ring')) { let k = 0; while (k < 30 && eyes.some(e => [-0.45, 0, 0.45].some(i => [-0.3, 0.3].some(j => covers(F2.pieces, e.x + i * er - p.x, e.y + j * er - p.y, e.z + er * 0.8 - p.z))))) { p.z -= 0.03; k++; } if (k) { attach(Object.assign(w, { name: q.what ?? '' }), p.toArray(), p.y > by + curve * p.x * p.x ? 1 : -1); return p; } }
      if (q.rim) p.set(0, cy, F * 0.35); else if (q.belt) p.set(0, cy, 0); else if (!(settle && !wig && R0 > U * 0.4)) { w.position.copy(p); seat(w, onTop(q) ? top3 : mc.solid, nn); p.copy(w.position); w.position.set(0, 0, 0); }
      if (q.sway) tics.push((t, wind) => { o.rotation.z = (q.turn?.[2] ?? 0) * Math.PI / 180 + wind.x * 0.8 * q.sway + Math.sin(t * 1.4) * 0.03 * q.sway; o.rotation.x = (q.turn?.[0] ?? 0) * Math.PI / 180 - wind.y * 0.8 * q.sway; });
      attach(Object.assign(w, { name: q.what ?? '' }), p.toArray(), p.z > 0.1 * F ? (p.y > by + curve * p.x * p.x ? 1 : -1) : undefined);
      return p;
    };
    let last; if (q.n) scatter(q, put); else for (const s of q.mirror ? [1, -1] : [q.left && q.dir[0] ? -1 : 1]) last = put(onTop(q) && q.spot === 'crown' ? [q.dir[0], 0.8, 0.4] : q.dir, s); // On a hat they grow where they are seen.
    return last;
  }
  /** Is there something of `P` in front of this point, or just below it? */
  const hides = (P, x, y, z) => { for (let d = 0; d < 2.2; d += 0.05) for (const v of [0, -0.12, -0.24]) if (P.some(p => p.d(x, y + v, z + d) < 0)) return true; return false; };
  const covers = (P, x, y, z) => { for (let d = 0; d < 1.2; d += 0.04) if (P.some(p => p.d(x, y, z + d) < 0)) return true; return false; };
  const widest = P => { let r = 0; for (let x = 0; x < 2; x += 0.02) if (P.some(p => p.d(x, 0.02, 0) < 0 || p.d(-x, 0.02, 0) < 0)) r = x; return r; };
  // Hats first: what grows on top of the head grows on the hat.
  const hatted = h.wear.filter(w => HATS[w.kind] || w.kind === 'hood'); for (const w of hatted) wear(w);
  // The brass rims of a diver, the hoops of an owl: a pair of rings near the eyes goes round them.
  const rims = q => {
    // The rings of a planet go round it, wherever they were pinned.
    if (!q.n && !q.mirror && ['side', 'ear', 'face', 'temple', 'cheek', 'back'].includes(q.spot) && q.forms.every(p => p.t === 'ring' && p.axis === 'y' && p.r[0] * q.size * U > W * 0.95)) return { ...q, belt: true, size: Math.max(q.size, W * 1.3 / (Math.max(...q.forms.map(p => p.r[0])) * U)) };
    // The furry edge of a hood, the petals of a sunflower: a ring round the whole face stays outside it.
    const edge = ['face', 'forehead'].includes(q.spot) && !q.mirror && !q.n && q.forms.find(p => p.t === 'ring' && p.axis === 'z' && Math.hypot(p.p[0], p.p[1]) < 0.3);
    if (edge && edge.r[0] * q.size * U > W * 0.62) return { ...q, rim: true, size: q.size * clamp(W * 1.08 / (edge.r[0] * q.size * U), 1, 1.7) };
    const e = eyes.find(v => v.s === 1), loop = q.spot === 'face' && q.mirror && q.shift && q.forms.find(p => p.t === 'ring' && p.axis === 'z');
    if (!e || !loop || Math.hypot(q.shift[0] * W - e.x, cy + q.shift[1] * A - e.y) > er * 2.2) return q;
    return { ...q, shift: [e.x / W, (e.y - cy) / A], size: Math.max(q.size, er * 1.12 / (loop.r[0] * U)) };
  };
  // A wreath lies on the top of the head, all round it, and not round the face.
  const wreath = q => q.n && q.area === 'around' && ['top', 'crown', 'forehead'].includes(q.spot) ? { ...q, wreath: true, forms: centred(q.forms) } : q;
  // Leaves drawn already at their place in the ring are brought back to its middle: the ring is made here.
  const centred = F => { const L = F.map(e => e.p ?? e.a ?? e.path?.[0] ?? [0, 0, 0]), x = L.reduce((n, p) => n + p[0], 0) / L.length, z = L.reduce((n, p) => n + p[2], 0) / L.length; if (Math.hypot(x, z) < 0.35) return F; const back = p => [p[0] - x, p[1], p[2] - z]; return F.map(e => ({ ...e, ...(e.p && { p: back(e.p) }), ...(e.a && { a: back(e.a), b: back(e.b) }), ...(e.path && { path: e.path.map(back) }) })); };
  // Garlands, chains and climbing plants lie along the head: where it is too narrow for them they fall until it is wide enough.
  const GARLAND = /guirnalda|garland|espumill|tinsel|enredadera|hiedra|\bivy|cadena|chain|ristra|tira de luces|string of|fairy lights/i, CRACK = /\b(estr[ií]as?|grietas?|vetas?|(r[ií]os? de )?lava|cicatri\w+|arrugas?|cracks?|veins?|scars?|wrinkles?)\b/i;
  // A line that crosses the mouth is two: one goes with each lip.
  const apartFromMouth = L => { const parts = []; let one; for (const p of L) { const a = angle(...p); if (p[2] > bz && Math.abs(a) < 0.36) { one = undefined; continue; } const low = a < 0; if (!one || one.low !== low) parts.push(one = { low, points: [] }); one.points.push(p); } return parts.filter(p => p.points.length > 1); };
  const drape = q => {
    const line = !q.n && !q.mirror && !q.turn && ['top', 'crown', 'forehead', 'face', 'cheek', 'cheeks', 'nose'].includes(q.spot) && (q.hug || GARLAND.test(q.what ?? '') || q.spot === 'face' && CRACK.test(q.what ?? '')) && q.forms.filter(e => e.t === 'path'); if (!line?.length || line.length < q.forms.length / 2) return false;
    const k = U * q.size, y0 = cy + A * (q.spot === 'face' ? 0 : 0.35), g = new THREE.Group(), P = [], low = [];
    const lay = ([x, y]) => { let X = clamp(x * k, -W * 0.92, W * 0.92), Y = clamp(y0 + y * k, cy - A * 0.8, top - 0.05); while (Y > cy - A * 0.8 && halfWidth(Y) < Math.abs(X) * 1.04) Y -= 0.03; X = clamp(X, -halfWidth(Y) * 0.96, halfWidth(Y) * 0.96); return [X, Y, surfaceAt(X, Y) + 0.01]; };
    for (const e of line) { const L = []; for (let i = 0; i < e.path.length - 1; i++) for (let j = 0; j < 4; j++) L.push(lay(e.path[i].map((v, n) => lerp(v, e.path[i + 1][n], j / 4)))); L.push(lay(e.path.at(-1))); for (const part of apartFromMouth(L)) (part.low ? low : P).push({ d: path(part.points, e.r[0] * k, e.r[1] * k), c: e.color ?? q.color }); }
    // What hangs from it, lights or baubles, goes along with it.
    for (const e of q.forms) if (e.t === 'ball') { const at = lay(e.p); P.push({ d: ellipsoid(...at, ...e.r.map(v => v * k)), c: e.color ?? q.color }); }
    for (const [part, side] of [[P, 1], [low, -1]]) if (part.length) attach(Object.assign(sew({ pieces: part, cell: 0.022 }, q.fabric, shared, { color: q.color }), { name: q.what }), [0, 0, 0], side);
    return true;
  };
  // A hat made of forms is a hat too: what goes on top after it stands on it.
  const brim = q => q.spot === 'top' && !q.n && !q.mirror ? widest(forms(q.forms, { u: U * q.size }).pieces) : 0, broad = crown ? undefined : [...h.pieces].sort((a, b) => brim(b) - brim(a)).find(q => brim(q) > W * 0.5);
  for (const q of (broad ? [broad, ...h.pieces.filter(q => q !== broad)] : h.pieces).filter(q => q !== mask && !drape(q)).map(seenFrom).map(rims).map(wreath)) {
    const F2 = forms(q.forms, { u: U * q.size, color: q.color }), p = place(q, F2, { settle: q.spot === 'top' && !q.n && !q.mirror && !q.shift, over: ['top', 'crown', 'forehead'].includes(q.spot) && !q.n });
    if (broad && !crown && p && q.what === broad.what && q.spot === 'top') crown = (x, y, z) => { let e = 9; for (const k of F2.pieces) e = Math.min(e, k.d(x - p.x, y - p.y, z - p.z)); return e; };
  }
  for (const w of h.wear) if (!hatted.includes(w)) wear(w);

  function wear(w) {
    const c = w.color ?? HAT_COLOR[w.kind] ?? 0xd8352f, e = w.color2 ?? (['tophat', 'bowler', 'pirate'].includes(w.kind) ? 0xf0ead8 : mix(c, 0xffffff, 0.55)), front = eyes.filter(q => q.s || eyes.length === 1), zMax = Math.max(...eyes.map(q => q.z), F * 0.8), metal = col => new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.5 });
    if (HATS[w.kind]) {
      const L = HATS[w.kind](c, e).map(q => ({ p: [0, 0, 0], k: 0.03, ...q, color: q.c, r: q.r, round: 0.3, cut: q.cut ? true : undefined, axis: 'y' })), fabric = w.fabric ?? HAT_FABRIC[w.kind] ?? 'felt', helm = w.kind === 'helmet';
      const wide = Math.max(W, F) * w.size, F2 = forms(L, { u: helm ? wide : U * w.size * clamp(W / U, 0.75, 1.5) });
      // Eyes on top of the head look out in front of the helmet.
      if (helm && E.place === 'top' && eyes.length) { fixed(moved(sew({ pieces: F2.pieces, cuts: F2.cuts }, fabric, shared), [0, Math.max(...eyes.map(q => q.y)) - er * 0.2, Math.min(...eyes.map(q => q.z)) - wide * 0.95]), [0, cy + A * 0.4, 0], 1); return; }
      if (helm) { const hy = Math.max(Math.min(Math.max(ey + er * 0.95 + wide * 0.15, cy + A * 0.15), top - wide * 0.2), Math.min(ey + er * 0.8 + wide * 0.12, top - wide * 0.02)); // The rim never comes down over the eyes.
        crown = (x, y, z) => { let e = 9; for (const q of F2.pieces) if (!q.cut) e = Math.min(e, q.d(x, y - hy, z)); return e; }; fixed(moved(sew({ pieces: F2.pieces, cuts: F2.cuts }, fabric, shared), [0, hy, 0]), [0, cy + A * 0.4, 0], 1); return; }
      const p = place({ size: w.size, fabric, color: c, dir: [0, 1, 0], turn: [w.kind === 'sombrero' ? -13 : -4, 0, w.kind === 'beret' ? 0 : -4] }, F2, { settle: true });
      crown = (x, y, z) => { let e = 9; for (const q of F2.pieces) e = Math.min(e, q.d(x - p.x, y - p.y, z - p.z)); return e; };
      return;
    }
    const band = (y, half, t, more, col = c, fabric = w.fabric ?? 'felt', cell) => hug([{ d: (x, Yy, Zz) => { const q = Math.max(mc.solid(x, Yy, Zz) - t, Math.abs(Yy - y) - half); return more ? Math.max(q, more(x, Yy, Zz)) : q; }, c: col }], fabric, { box: [deep[0] - 0.12, y - half - 0.2, deep[2] - 0.12, deep[3] + 0.12, y + half + 0.2, Math.min(deep[5], F + 0.4) + 0.12], cell: cell ?? 0.022 });
    switch (w.kind) {
      case 'mask': {
        const half = er * 1.42 * w.size, r = er * 0.92;
        hug([{ d: (x, Yy, Zz) => { const a = Math.abs(x) / W, dy = Yy - ey - a * a * 0.16, lim = Zz > F * 0.1 ? half * (1 - 0.25 * a * a) - (Math.abs(x) < 0.12 ? (0.12 - Math.abs(x)) * (dy < 0 ? 1.4 : 0.5) : 0) : 0.05; return Math.max(mc.solid(x, Yy, Zz) - 0.035, Math.abs(dy) - lim, h.snout ? Zz - F * 0.96 : -9); }, c }], w.fabric ?? 'felt', { cuts: front.map(q => (x, Yy) => Math.hypot(x - q.x, Yy - q.y) - r), box: [deep[0] - 0.12, ey - half - 0.2, deep[2] - 0.12, deep[3] + 0.12, ey + half + 0.35, deep[5]], cell: 0.018 });
        break;
      }
      case 'headband': band(Math.min(top - A * 0.18, Math.max(ey + er * 1.45, cy + A * 0.42)), 0.07 * w.size, 0.06); if (w.badge) { const y = Math.min(top - A * 0.18, Math.max(ey + er * 1.45, cy + A * 0.42)); attach(sew({ pieces: [{ d: sheet(ICONS[w.badge].map(([a, b]) => [a * 0.13, b * 0.13]), 0.03), c: e }], cell: 0.016 }, 'metal', shared), [0, y, surfaceAt(0, y) + 0.07], 1); } break;
      case 'hood': { crown = (x, y, z) => mc.solid(x, y, z) - 0.075 * w.size - Math.max(0, y - cy) * 0.12; const r = [W * 0.86, A * 0.86], y0 = cy - A * 0.02; hug([{ d: (x, Yy, Zz) => mc.solid(x, Yy, Zz) - 0.075 * w.size - Math.max(0, Yy - cy) * 0.12, c: (x, Yy, Zz) => Zz > 0 && Math.hypot(x / r[0], (Yy - y0) / r[1]) < 1.1 ? e : c }], w.fabric ?? 'fleece', { cuts: [(x, Yy, Zz) => Zz < 0 ? 0.3 : (Math.hypot(x / r[0], (Yy - y0) / r[1]) - 1) * 0.4] }); break; }
      case 'crown': case 'tiara': {
        const high = E.place === 'top' && eyes.length > 1, R = Math.max(0.2, Math.min(W * 0.72, halfWidth(top - A * 0.22), high ? Math.abs(eyes[0].x) * 0.8 : 9)) * (high ? Math.min(1, w.size) : w.size), tall = (w.kind === 'tiara' ? 0.16 : 0.27) * h.size, half = w.kind === 'tiara', P = [{ d: (x, Yy, Zz) => { const q = Math.hypot(x, Zz), a = Math.atan2(x, Zz); return Math.max(Math.abs(q - R - Yy * 0.12) - 0.03, -Yy - 0.05, (Yy - tall * (half ? 0.4 + 0.9 * Math.max(0, Math.cos(a)) : 0.75) - tall * 0.45 * Math.cos(a * 7)) * 0.6, half ? -Zz : -9); }, c }, ...[0, 1, 2, 3, 4, 5, 6].filter(i => !half || [0, 1, 6].includes(i)).map(i => { const a = i * Math.PI * 2 / 7; return { d: ellipsoid(Math.sin(a) * (R + 0.03), tall * 0.3, Math.cos(a) * (R + 0.03), 0.04, 0.05, 0.03), c: w.color2 ?? 0xd8352f, fabric: 'plastic' }; })];
        const o = sew({ pieces: P, cell: 0.02 }, w.fabric ?? 'metal', shared); o.rotation.x = half ? -0.2 : -0.08; attach(o, [0, high ? eyes[0].y + er * 0.55 : top - A * 0.2 + (h.hair ? 0.05 : 0), high ? -R * 0.35 : -F * 0.06], 1); break;
      }
      case 'glasses': case 'goggles': case 'monocle': {
        // Only dark glass hides the eyes.
        const G = new THREE.Group(), clear = new THREE.Color(e).getHSL({}).l > 0.45, gog = w.kind === 'goggles', L = w.kind === 'monocle' ? front.slice(-1) : front, r = er * (gog ? 1.32 : 1.24) * w.size, z = zMax + er * (gog ? 0.55 : 0.9);
        for (const q of L) { const a = new THREE.Mesh(new THREE.TorusGeometry(r, gog ? 0.045 : 0.02, 10, 40), metal(c)); a.position.set(q.x, q.y, z); a.castShadow = true; G.add(a); if (w.color2 !== undefined || gog) { const l = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshStandardMaterial({ color: e, roughness: 0.08, metalness: 0.2, transparent: true, opacity: clear ? 0.16 : gog ? 0.35 : 0.8 })); l.position.set(q.x, q.y, z); G.add(l); } if (!gog && q.s && w.kind !== 'monocle') { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, z + 0.1), metal(c)); p.rotation.x = Math.PI / 2; p.position.set(q.x + q.s * r, q.y + 0.02, z / 2 - 0.05); G.add(p); } }
        if (L.length === 2) { const l = Math.max(0.02, L[1].x - L[0].x - 2 * r), p = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, l + 0.03), metal(c)); p.rotation.z = Math.PI / 2; p.position.set(0, ey + 0.02, z); G.add(p); }
        if (w.kind === 'monocle' && L[0]) { const k = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(L[0].x + r, L[0].y, z), V(L[0].x + r + 0.1, by, z), V(L[0].x + r, cy - A - 0.05, F * 0.7)]), 20, 0.01, 6), metal(c)); G.add(k); }
        if (gog) band(ey, 0.05, 0.05, null, mix(c, 0, 0.5));
        fixed(G, [0, ey, zMax], 1); break;
      }
      case 'eyepatch': { const q = w.right ? front[0] : front.at(-1); if (q) { const o = sew({ pieces: [{ d: ellipsoid(0, 0, 0, er * 1.12, er * 1.1, 0.05), c: w.color ?? 0x26232a }] }, 'felt', shared); attach(o, [q.x, q.y, q.z + er * 0.85], 1); band(ey + 0.02, 9, 0.03, (x, Yy, Zz) => Math.abs((Yy - ey - (x - q.x) * -0.35)) - 0.022 , w.color ?? 0x26232a, 'felt', 0.02); } break; }
      case 'headphones': { const R = W + 0.06, y = Math.max(ey - er * 0.2, by + 0.12), P = [{ d: path([[-R, y, -0.05], [-R * 0.86, cy + A * 0.78, -0.05], [0, top + 0.1, -0.05], [R * 0.86, cy + A * 0.78, -0.05], [R, y, -0.05]], 0.05, 0.05), c }, ...[-1, 1].flatMap(s => [{ d: rotX(cylinder(0, 0, 0, 0.24 * w.size, 0.09, 0.04), s * (W + 0.05), y, -0.05), c, k: 0.02 }, { d: rotX(cylinder(0, 0, 0, 0.15 * w.size, 0.13, 0.03), s * (W + 0.08), y, -0.05), c: e }])]; fixed(sew({ pieces: P, cell: 0.024 }, w.fabric ?? 'plastic', shared), [0, cy + A * 0.4, -0.05], 1); break; }
      case 'bubble': {
        const R = Math.max(W, A, tip * 0.8) * 1.32 * w.size, o = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.8 })), P = [{ d: ring(0, 0, 0, R * 0.62, 0.1), c }, { d: ring(0, 0.1, 0, R * 0.66, 0.05), c: e }];
        o.position.y = cy; headGroup.add(o); const b = sew({ pieces: P, cell: 0.03 }, w.fabric ?? 'metal', shared); b.position.y = cy - R * 0.8; headGroup.add(b); break;
      }
      case 'halo': { const o = new THREE.Mesh(new THREE.TorusGeometry(W * 0.62, 0.035, 12, 48), new THREE.MeshStandardMaterial({ color: w.color ?? 0xffe070, emissive: w.color ?? 0xffd040, emissiveIntensity: 1 })); o.rotation.x = Math.PI / 2 - 0.2; attach(o, [0, top + 0.28, -0.05], 1); break; }
      case 'bow': case 'flower': { const s = 0.26 * w.size * h.size, P = w.kind === 'bow' ? [{ d: ellipsoid(-s * 0.75, 0, 0, s * 0.8, s * 0.55, s * 0.3), c }, { d: ellipsoid(s * 0.75, 0, 0, s * 0.8, s * 0.55, s * 0.3), c }, { d: ellipsoid(0, 0, 0.04, s * 0.28, s * 0.32, s * 0.3), c: e }] : [{ d: sheet(ICONS.flower.map(([a, b]) => [a * s, b * s]), 0.04), c }, { d: ellipsoid(0, 0, 0.04, s * 0.32, s * 0.32, 0.06), c: w.color2 ?? 0xf6c232 }], x = W * 0.5, p = cast([x, 3.4, F * 0.3], [0, -1, 0]); const o = sew({ pieces: P }, w.fabric ?? 'felt', shared); o.rotation.set(-0.3, 0.2, -0.4); attach(o, [p.x, p.y + 0.06, p.z + 0.05], 1); break; }
      case 'veil': { const low = cy - A * 1.7; hug([{ d: (x, Yy, Zz) => { const q = Math.hypot(x, Zz), t = clamp((top - Yy) / (top - low), 0, 1), r = W * (0.75 + t * 0.6) * (1 + 0.04 * Math.cos(Math.atan2(x, Zz) * 11) * t), dome = Yy > cy ? Math.abs(mc.solid(x, Yy, Zz) - 0.09) - 0.02 : (Math.abs(q - r) - 0.025) * 0.7; return Math.max(dome, Zz - F * 0.12, low - Yy); }, c }], w.fabric ?? 'satin', { box: [-W * 1.6, low - 0.1, -W * 1.6, W * 1.6, top + 0.2, F * 0.3], cell: 0.026 }); break; }
    }
  }
  function scatter(q, put) {
    // Spines come out of the fur, and there are never just a few of them on the nape.
    const spines = q.n > 7 && ['back', 'top', 'all'].includes(q.area) && q.forms.every(e => e.t === 'cone'), box = spines && around(forms(q.forms, { u: U * q.size }).pieces, 0, 2), long = spines ? clamp((ownFur ? 0.34 : 0.26) / (box[4] - box[1]), 1, 3) : 1;
    const az = dice(seed + 4), N = spines ? Math.max(q.n, q.area === 'top' ? 14 : 28) : q.n;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N; let a, y;
      if (q.area === 'line' && ['side', 'ear', 'temple', 'cheek'].includes(q.spot)) { const e = lerp(0.55, -0.85, t); for (const s of q.mirror ? [1, -1] : [q.left ? -1 : 1]) put([Math.sqrt(1 - e * e), e, 0.15], s); continue; }
      if (q.area === 'line') { a = Math.PI; y = lerp(1, -0.7, t); const z = -Math.cos(t * 2.4 - 0.4), k = Math.sin(lerp(1.9, -0.6, t)); put([0.001, k, -Math.cos(lerp(1.9, -0.6, t))], 1, 1, 1 - 0.35 * Math.abs(t - 0.4)); continue; }
      if (q.wreath) { a = t * Math.PI * 2; put([Math.sin(a) * 0.6, 0.8, Math.cos(a) * 0.6], 1); continue; }
      if (q.area === 'around') { a = t * Math.PI * 2; put([Math.sin(a), Math.cos(a), 0.02], 1); continue; }
      const turn = i * 2.39996;
      if (q.area === 'top') { y = lerp(0.98, 0.45, t); a = turn; } else if (q.area === 'front') { y = lerp(0.8, -0.8, t); a = (az() - 0.5) * 2; } else if (q.area === 'all') { y = lerp(0.95, -0.8, t); a = turn; } else { y = lerp(0.97, -0.55, t); a = Math.PI + (((turn % (Math.PI * 2)) / Math.PI) - 1) * 1.75 * Math.min(1, 1.2 - y * 0.5); }
      const r = Math.sqrt(1 - y * y), d = [Math.sin(a) * r, y, Math.cos(a) * r];
      if (d[2] > 0.35 && Math.abs(d[0]) < 0.62 && d[1] < 0.62 && q.area !== 'front') continue;
      put(d, 1, 1, (0.8 + 0.35 * az()) * long);
    }
  }

  // The life of the head
  const life = { mouth: new Spring(0, 420, 30), gy: new Spring(0, 55, 10), gx: new Spring(0, 90, 11), gz: new Spring(0, 50, 8) };
  function pose(by2) {
    const o = Math.max(0.02, life.mouth.x + 0.045);
    uBoca.value.z = -mouth.a + 0.012 + o * open * 0.55;
    uBoca.value.w = -mouth.a + 0.012 + o * open * 0.75;
    for (const c of attached) { const p = c.p, a = turnAt(p.x, p.y, p.z, c.side), y0 = by + curve * p.x * p.x, dz = p.z - bz, dy = p.y - y0, C = Math.cos(a), S = Math.sin(a); c.g.position.set(p.x, y0 + dz * S + dy * C, bz + dz * C - dy * S); c.g.rotation.x = -a; }
  }
  return { headGroup, neck, life, pose, solid: mc.solid, top: deep[4], width: Math.max(-deep[0], deep[3]), eyeY: eyes.length ? eyes[0].y : cy, mouthY: by, front: F, W, tip, tilt: h.tilt * Math.PI / 180 };
}
const moved = (o, p) => { const g = new THREE.Group(); o.position.set(p[0], p[1], p[2]); g.add(o); const w = new THREE.Group(); w.add(g); return w; };
const rotX = (f, x0, y0, z0) => (x, y, z) => f(y - y0, x - x0, z - z0);

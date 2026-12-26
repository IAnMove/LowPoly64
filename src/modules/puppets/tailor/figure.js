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

export function sewPuppet(f) {
  const root = new THREE.Group(), body = new THREE.Group(), wind = { value: V() }, len = { value: 1 }, tone = { value: 0 }, shared = { uLargoPelo: len, uTono: tone, uViento: wind }, tics = [], heads = [], arms = [];
  root.add(body);
  const lead = f.heads[0], b = f.body, four = b?.stance === 'four', worn = kind => f.clothes.find(c => c.kind === kind), below = b?.below && !['legs', 'none'].includes(b.below) ? b.below : undefined, legs = !below ? f.legs : undefined;
  let B;
  if (b) {
    B = torso(b, legs || below === 'tentacles' || below === 'snail');
    B.neck = clamp(0.21 * f.neck.thick * Math.max(1, lead.size * 0.95), 0.1, Math.max(0.12, B.rx(B.top - 0.12) * 0.85));
    B.feet = legs ? B.bottom - 0.64 * legs.length : B.bottom;
    const printed = print(b.pattern, b.color, 1.3, 0.032), half0 = b.pattern?.kind === 'gradient' ? (B.top + B.bottom) / 2 : 0, skin = (x, y, z) => printed(x, y - half0, z), chest = b.chest, mid = lerp(B.top, B.bottom, 0.56), H = B.top - B.bottom, paint = chest === undefined ? skin : (x, y, z) => z < 0 ? skin(x, y, z) : mix(chest, skin(x, y, z), (Math.hypot(x / (B.rx(mid) * 0.62), (y - mid) / (H * 0.4)) - 0.94) / 0.1);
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
  const covering = [...f.clothes].reverse().find(c => sleevesOf(c) !== 'none'), depthOf = 0.05;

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
  if (stand) {
    const L = f.legs, trousers = worn('trousers') ?? worn('overalls') ?? worn('suit'), shorts = worn('shorts'), P = [], feet = [], skinColor = L?.color ?? trousers?.color ?? lead.color;
    if (legs) {
      const n = L.count, th = 0.125 * L.thick, len = 0.64 * L.length, col = print(L.pattern ?? (L.color === undefined ? trousers?.pattern : undefined), skinColor, 0.5), fc = L.footColor ?? (['shoe', 'boot', 'heel'].includes(L.foot) ? 0x2c2630 : ['bird'].includes(L.foot) ? 0xf0962c : lead.color);
      for (let i = 0; i < n; i++) {
        const s = n === 1 ? 0 : i & 1 ? 1 : -1, row = Math.floor(i / 2), rows = Math.ceil(n / 2);
        let hip, knee, ankle;
        if (four) { const z = lerp(0.24, -0.95 * b.height, rows > 1 ? row / (rows - 1) : 0), x = s * Math.max(0.12, stand.rx(-0.4) * 0.62); hip = [x, stand.bottom + 0.3, z]; knee = [x * 1.05, stand.bottom, z + 0.02]; ankle = [x * 1.05, stand.feet + 0.07, z]; }
        else if (n > 3) { const a = lerp(0.5, 2.5, rows > 1 ? row / (rows - 1) : 0.5), R = stand.rx(stand.bottom + 0.3); hip = [s * Math.sin(a) * R * 0.7, stand.bottom + 0.28, Math.cos(a) * R * 0.5]; knee = [s * Math.sin(a) * (R + 0.42 * L.length), stand.bottom + 0.26 * L.length, Math.cos(a) * (R + 0.35)]; ankle = [s * Math.sin(a) * (R + 0.62 * L.length), stand.feet + 0.06, Math.cos(a) * (R + 0.55)]; }
        else if (L.pose === 'sit') { const x = s * Math.max(th * 1.15, stand.rx(stand.bottom + 0.2) * 0.5); hip = [x, stand.bottom + th, 0.1]; knee = [x * 1.25, stand.bottom + th * 1.05, 0.3 + len * 0.5]; ankle = [x * 1.45, stand.bottom + th * 1.05, 0.35 + len]; }
        else { let x = s * Math.max(th * 1.08, stand.rx(stand.bottom + 0.16) * (L.pose === 'apart' ? 0.72 : 0.5)), up = stand.bottom + 0.14; if (!B) { while (Math.abs(x) > th * 1.2 && -under(x) > 0.4) x *= 0.9; up = clamp(-under(x) + 0.12, up, 1); } const k = f.flies ? 1 : 0, r = L.pose === 'run' ? s : 0; hip = [x, up, 0]; knee = [x * 1.04, stand.bottom - len * 0.42 + (r > 0 ? 0.12 : 0), 0.03 + r * 0.24 - k * 0.12]; ankle = [x * (L.pose === 'apart' ? 1.3 : 1.05), stand.feet + 0.1 + (r < 0 ? 0.1 : 0) + k * 0.05, r * 0.2 - k * (0.3 + 0.15 * s)]; }
        const line = path([hip, knee, ankle], th * (L.foot === 'boot' ? 1 : 1.12), th * (['bird', 'hoof'].includes(L.foot) ? 0.62 : 0.86)), cutAt = shorts ? knee[1] + 0.06 : -9;
        P.push({ d: line, c: (x, y, z) => y > cutAt && shorts ? shorts.color : col(x - ankle[0], y - ankle[1], z - ankle[2]), fur: 1 });
        if (shorts) P.push({ d: (x, y, z) => smax(line(x, y, z) - 0.035, cutAt - y, 0.02), c: shorts.color, fur: 0 });
        const [x, y, z] = ankle, out = s * 0.05, sit = L.pose === 'sit' && !four && n < 4, k = clamp(th / 0.125, 0.7, 1.5), F = [];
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
      const plumage = !['pincer', 'fin', 'tentacle'].includes(f.arms?.hand), R = 1.2 * Math.max(1, T.length) + 0.3, N = 13, eye = T.tipColor ?? 0x2f6fd0, leaf = Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2; return [Math.sin(a) * 0.24 * (1 + 0.3 * Math.cos(a)), Math.cos(a) * 0.52]; });
      for (let i = 0; i < N; i++) {
        const a = lerp(-1.5, 1.5, i / (N - 1)), S = Math.sin(a), C = Math.cos(a), z = -0.14 - 0.045 * (i & 1), g2 = sheet(leaf, 0.03, 0.025), m = R * 0.72, tint = i & 1 ? mix(c, 0, 0.18) : c;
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
  const inHand = [];
  if (f.arms) {
    const a = f.arms, h0 = heads[0], r = 0.098 * a.thick, L = (b ? 1.05 : 0.7) * a.length, bare = a.color ?? (b ? undefined : lead.color), sleeve = a.color === undefined && covering ? covering.color : bare ?? b?.color ?? lead.color, short = covering && sleevesOf(covering) === 'short', skin = b && b.color !== lead.color && !covering && a.color === undefined ? b.color : lead.color;
    const paint = print(a.pattern ?? (a.color === undefined ? covering?.pattern : undefined), sleeve, 0.45), fabric = a.fabric ?? (covering && a.color === undefined ? covering.fabric ?? (covering.kind === 'jumper' ? 'knit' : covering.kind === 'suit' ? 'satin' : ['coat', 'robe'].includes(covering.kind) ? 'velvet' : 'felt') : b?.fabric ?? 'fleece'), gauze = r * 1.15 + (covering && !short ? 0.012 : 0);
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
      if (held) { const F = forms(held.forms, { u: UNIT * held.size, color: held.color }), g = new THREE.Group(), o = sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.028 * held.size, 0.018, 0.03) }, held.fabric, shared, { color: held.color }); if (held.turn) o.rotation.set(...held.turn.map(v => v * Math.PI / 180)); g.add(o); g.position.set(0, -0.2 * size, 0.09 * size); hand.add(g); g.name = held.what; inHand.push([g, side]); }
      const rod = new THREE.Group();
      body.add(hand, rod);
      const y = b ? four ? -0.22 : lerp(B.top, B.bottom, 0.15) - row * 0.3 : clamp(h0.eyeY - 0.36, 0.25, 0.8) - row * 0.2, x = b ? Math.max(0.1, B.rx(y) - r * 0.55) : Math.max(0.1, 3 - touch(h0.solid, [3, y, 0], [-1, 0, 0], 0.005, 120) - r * 0.5), k = i > 1 && a.count > 2 ? 0.9 : 1;
      let rest = [x + pose[0] * L * k, y + pose[1] * L * k + (row ? 0.12 * row : 0), pose[2] * L * k + (four ? 0.3 : 0)];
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
      const spec = { x, y, z: b ? four ? 0.3 : 0 : 0.05, len: L, rest, moves: pose[3] * (held ? 0.5 : 1), row }, axis = v => { const s = new Spring(v, 90, 9); return s; };
      arms.push({ side, uB, hand, rod, x: axis(rest[0] * side), y: axis(rest[1]), z: axis(rest[2]), a: V(x * side, y, spec.z), b: spec });
    }
  }

  // Pieces of the body
  if (!B) for (const q of f.pieces) {
    const F = forms(q.forms, { u: UNIT * q.size, color: q.color }), o = sew({ pieces: F.pieces, cuts: F.cuts, cell: clamp(0.03 * q.size, 0.018, 0.032) }, q.fabric, shared, { color: q.color });
    o.position.set((q.shift?.[0] ?? 0) * heads[0].W, stand?.feet ?? 0, 0.3);
    if (q.turn) o.rotation.set(...q.turn.map(v => v * Math.PI / 180));
    root.add(o);
  }
  const front = (x, y) => { let z = 2.4; for (let i = 0; i < 120 && z > 0; i++) { const e = B.dressed(x, y, z); if (e < 0.004) break; z -= Math.max(0.008, e * 0.8); } return Math.max(z, 0.02); };
  let apart = 0; const floor = [], count = f.arms?.count ?? 0;
  if (B) for (const q of f.pieces.filter(p => p.on === 'body')) {
    const F = forms(q.forms, { u: UNIT * q.size, color: q.color }), side = ['hip', 'flank', 'waist', 'shoulder'].includes(q.spot), N = q.n ?? 1;
    // Many of the same go round the body or all over it. What was drawn growing up
    // points outwards; what was drawn hanging keeps hanging.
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
      const box = q.spot === 'ground' ? around(F.pieces, 0, 2) : undefined, wideBox = box && Math.abs(q.shift?.[0] ?? 0) < 0.3 && Math.max(box[3] - box[0], box[5] - box[2]) > 0.6, board = wideBox && box[4] - box[1] < 0.35, stands = wideBox && (board || !four && box[4] < 0.35 && box[4] - box[1] > 0.3);
      const t = N > 1 ? lerp(0.02, 0.95, i / (N - 1)) : clamp(q.at[1] - (q.shift?.[1] ?? 0) * 0.45, -0.05, 1.05), y = q.spot === 'ground' ? B.feet - (stands ? box[4] - 0.05 : 0) : lerp(B.top, B.bottom, t), fx = q.at[0] + (side ? 0 : q.shift?.[0] ?? 0);
      const x = (q.spot === 'ground' ? (q.shift?.[0] ?? 0) : q.spot === 'shoulder' ? 0.78 : side ? 1 : clamp(fx, -1.1, 1.1)) * B.rx(y) * s, z = stands ? 0 : q.spot === 'ground' ? Math.max(0.3, q.deep ?? 0) : q.spot === 'hip' && !four ? B.frontAt(x * 0.6, y) * 0.6 : side && Math.abs(fx) > 0.9 ? 0.05 : q.behind ? four ? -0.45 : -(B.back(y) * Math.sqrt(Math.max(0.1, 1 - (x / (B.rx(y) + 0.01)) ** 2)) + 0.03) : front(x, y);
      if (four && q.behind) { const load = f.pieces.filter(p => p.on === 'body' && p.behind && !p.n && !p.mirror), turn = load.indexOf(q), l = N > 1 ? lerp(0.1, -0.95 * b.height - 0.2, i / (N - 1)) : load.length > 1 && turn >= 0 ? lerp(-0.12, -0.9, turn / (load.length - 1)) * b.height : -0.45 * b.height; w.position.set(0, 0, l); let Y = 1.4; while (Y > -0.6 && B.d(0, Y, l) > 0) Y -= 0.02; w.position.y = Y; }
      else { w.position.set(x, q.spot === 'shoulder' ? y + 0.12 : y, q.spot === 'shoulder' ? 0.14 : z); if (q.behind || q.n) w.rotation.y = q.behind && !wheel(q) && (q.mirror || !backwards(F.pieces)) ? Math.PI : 0; if (q.grow === 'out') w.quaternion.setFromUnitVectors(V(0, 1, 0), V(side ? s : 0, 0, side ? 0 : q.behind ? -1 : 1)); }
      // A pair on the back opens outwards, each to its side.
      if (q.behind && q.mirror && !four ? s > 0 : s < 0) g.scale.x = -1;
      if (q.turn) o.rotation.set(...q.turn.map(v => v * Math.PI / 180));
      // What hangs from the back of who goes on four legs lies on top.
      if (four && q.behind && !q.mirror) { g.rotation.x = Math.PI / 2; w.rotation.y = 0; }
      if (q.sway) tics.push(tt => { g.rotation.z = Math.sin(tt * 1.5) * 0.05 * q.sway + wind.value.x * 0.5 * q.sway; });
      // What stands on the floor in front stays clear of the body and its legs. A set of things moves together.
      if (q.spot === 'ground' && !four && !stands) { const e = around(F.pieces, 0, 2), reach = Math.min(1.2, e[5] - e[2]), wide = B.rx(lerp(B.top, B.bottom, 0.8)); if (Math.abs(w.position.x) < wide) apart = Math.max(apart, B.frontAt(0, lerp(B.top, B.bottom, 0.8)) + (count > 4 ? 0.75 : legs ? 0.18 : 0.1) - (w.position.z + e[2]), 0), floor.push(w); }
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
      }
      w.name = q.what;
      body.add(w);
    }
  }

  for (const w of floor) w.position.z += Math.min(apart, 1.6);

  // The life of the puppet: the same springs and the same rhythm as in the theatre.
  const m = { f: { ...f, name: f.name, voice: { tone: TONES[f.voice], wave: 0.8, pace: f.pace / 100 * -0.09 + 0.205 }, place: f.place ?? [0, 0, 0] }, root, len, tone, headGroup: heads[0].headGroup, neck: heads[0].neck, body, arms, wind, look: V(0, 1, 8), talking: 0, energy: 0, rise: new Spring(1, 60, 9), bob: new Spring(0, 130, 12), beat: 0, phase: (f.name.length * 1.7) % 11, mouthByHand: null };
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
    body.rotation.z = -lead2.gz.x * 0.35 * (four || legs ? 0.4 : 1) + Math.sin(w * 0.9) * 0.015 + (f.flies ? -0.22 : 0);
    // Who goes on four legs stands at an angle, so that the back and what it carries are seen.
    body.rotation.y = lead2.gy.x * 0.22 + (four ? 0.45 : 0);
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
    for (const [g, l] of inHand) { const arm = arms.find(a => a.hand === g.parent); g.quaternion.copy(arm.hand.quaternion).invert().multiply(turnQ.setFromEuler(upright.set(0.12, 0, -l * 0.12))); }
  };
  // It is measured in its pose, not with the hands at its feet.
  for (let i = 0; i < 3; i++) m.step(0.05, 0);
  root.position.y = 0;
  return m;
}
const at = (f, [a, b, c]) => (x, y, z) => f(x - a, y - b, z - c);

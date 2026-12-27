// Soft shapes for sewing: distance functions out of the plain forms of a card,
// felt cut-outs, and the patterns printed on the cloth.
import { ellipsoid, capsule, box, ring } from '../mesh.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smax = (a, b, k) => { const q = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + (q * q * k) / 4; };
export const smin = (a, b, k) => -smax(-a, -b, k);

// Colours are mixed in a few steps: the mesh keeps one colour for each vertex and this softens the edge of a pattern.
export const mix = (a, b, t) => {
  t = Math.round(clamp(t, 0, 1) * 8) / 8;
  const c = s => Math.round(lerp((a >> s) & 255, (b >> s) & 255, t));
  return (c(16) << 16) | (c(8) << 8) | c(0);
};
const edge = (v, w) => clamp(v / w + 0.5, 0, 1);

const WAVES = [[1, 0.35, 0.2], [-0.4, 1, 0.3], [0.3, -0.5, 1], [0.8, 0.6, -0.7]];
/** The colour of each point. `size` is the measure of the thing that is printed. */
export function print(pattern, base, size = 1, cell = 0.03) {
  const { kind, color = mix(base, 0xffffff, 0.5), scale = 1 } = pattern ?? {}, s = size * 0.3 * scale, w = cell * 1.3;
  const wave = v => Math.asin(Math.sin(v * Math.PI / s)) * s / Math.PI;
  switch (kind) {
    case 'stripes': return (x, y) => mix(base, color, edge(wave(y), w));
    case 'vstripes': return (x, y, z) => mix(base, color, edge(wave(Math.atan2(x, z) * size * 0.62), w));
    case 'checks': return (x, y, z) => mix(base, color, (edge(wave(y), w) + edge(wave(Math.atan2(x, z) * size * 0.5), w)) / 2);
    case 'diamonds': return (x, y, z) => { const a = Math.atan2(x, z) * size * 0.5; return mix(base, color, edge(wave(y + a) * wave(y - a) * 5, w * 3)); };
    case 'dots': return (x, y, z) => {
      const row = Math.round(y / s), a = Math.atan2(x, z) * size * 0.5 + (row & 1 ? s / 2 : 0);
      return mix(base, color, edge(s * 0.26 - Math.hypot(y - row * s, a - Math.round(a / s) * s), w));
    };
    case 'spots': return (x, y, z) => {
      let v = 0;
      for (const [a, b, c] of WAVES) v += Math.sin((x * a + y * b + z * c) * 2.6 / s + a * 5 + b * 3);
      return mix(base, color, edge((v - 0.9) * s * 0.3, w));
    };
    case 'gradient': return (x, y) => mix(base, color, 0.5 - y / size);
    default: return () => base;
  }
}
export const PATTERNS = ['vstripes', 'stripes', 'checks', 'diamonds', 'dots', 'spots', 'gradient'];

/** Distance to a closed outline, negative inside. */
export function polygon(P) {
  return (x, y) => {
    let d = Infinity, inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [ax, ay] = P[i], [bx, by] = P[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0, 1), dx = wx - ex * t, dy = wy - ey * t;
      d = Math.min(d, dx * dx + dy * dy);
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    }
    return (inside ? -1 : 1) * Math.sqrt(d);
  };
}
const turnabout = (n, f) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, r = f(a, i); return [Math.sin(a) * r, Math.cos(a) * r]; });
export const ICONS = {
  star: turnabout(10, (a, i) => i % 2 ? 0.45 : 1),
  heart: Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2; return [Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16]; }),
  bolt: [[0.15, 1], [-0.6, -0.1], [-0.08, -0.1], [-0.3, -1], [0.6, 0.25], [0.08, 0.25], [0.5, 1]],
  moon: [...Array.from({ length: 14 }, (_, i) => { const a = -2.5 + i / 13 * 5; return [-Math.cos(a) * 0.95 + 0.25, Math.sin(a)]; }), ...Array.from({ length: 11 }, (_, i) => { const a = 2 - i / 10 * 4; return [-Math.cos(a) * 0.65 + 0.42, Math.sin(a) * 0.72]; })],
  flower: turnabout(40, a => 0.72 + 0.28 * Math.cos(a * 5)),
  sun: turnabout(32, (a, i) => i % 4 < 2 ? 1 : 0.68),
  drop: turnabout(28, a => 0.62 + 0.38 * Math.max(0, Math.cos(a)) ** 6),
  leaf: Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2; return [Math.sin(a) * 0.5 * (1 - 0.35 * Math.cos(a)), Math.cos(a)]; }),
  circle: turnabout(28, () => 1),
  shield: [[-0.85, 0.85], [0, 1], [0.85, 0.85], [0.8, 0], [0.5, -0.6], [0, -1], [-0.5, -0.6], [-0.8, 0]],
  diamond: [[0, 1], [0.75, 0], [0, -1], [-0.75, 0]],
  square: [[-0.9, 0.9], [0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]],
  cross: [[-0.3, 1], [0.3, 1], [0.3, 0.3], [1, 0.3], [1, -0.3], [0.3, -0.3], [0.3, -1], [-0.3, -1], [-0.3, -0.3], [-1, -0.3], [-1, 0.3], [-0.3, 0.3]],
  crown: [[-1, 0.7], [-0.5, 0.05], [0, 0.95], [0.5, 0.05], [1, 0.7], [0.8, -0.7], [-0.8, -0.7]],
  wing: [[-0.9, 0.5], [-0.2, 0.95], [0.6, 0.8], [1, 0.3], [0.7, 0.2], [0.75, -0.15], [0.4, -0.15], [0.35, -0.5], [0, -0.4], [-0.2, -0.75], [-0.6, -0.3]],
  bat: [[-0.9, 0.2], [-0.1, 0.9], [1, 0.7], [0.75, 0.1], [0.55, -0.35], [0.35, -0.1], [0.1, -0.6], [-0.1, -0.2], [-0.5, -0.5]],
  note: [[-0.1, 1], [0.7, 0.7], [0.7, 0.35], [0.12, 0.55], [0.12, -0.6], [-0.05, -0.92], [-0.45, -0.95], [-0.62, -0.65], [-0.4, -0.38], [-0.1, -0.4]],
};
ICONS.lightning = ICONS.bolt;

/** A frustum that stands on y = 0. */
const frustum = (R, r, l) => (x, y, z) => {
  const q = Math.hypot(x, z), s = Math.hypot(l, R - r);
  return smax(((q - R + (R - r) * y / l) * l) / s, Math.max(-y, y - l), Math.min(0.05, l * 0.3));
};
export const sheet = (outline, thick, round = 0.012) => {
  const f = polygon(outline);
  return (x, y, z) => { const a = f(x, y) + round, b = Math.abs(z) - thick + round; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - round; };
};
// A soft curve through the points, as a chain of capsules.
export function path(P, r0, r1) {
  const at = i => P[clamp(i, 0, P.length - 1)], pts = [], n = Math.max(3, Math.ceil(20 / P.length));
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < n; k++) {
    const t = k / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    pts.push([0, 1, 2].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)));
  }
  pts.push(P.at(-1));
  const L = pts.slice(1).map((q, i) => capsule(pts[i], q, lerp(r0, r1, i / (pts.length - 1)), lerp(r0, r1, (i + 1) / (pts.length - 1))));
  const mid = pts[pts.length >> 1], far = Math.max(...pts.map(q => Math.hypot(...q.map((v, i) => v - mid[i])))) + Math.max(r0, r1);
  return (x, y, z) => {
    // From far away the ball around it is enough.
    const o = Math.hypot(x - mid[0], y - mid[1], z - mid[2]) - far;
    if (o > 0.4) return o;
    let d = 9;
    for (const f of L) d = Math.min(d, f(x, y, z));
    return d;
  };
}
const turned = (d, [x0, y0, z0], turn) => {
  const [a, b, c] = turn.map(v => -v * Math.PI / 180), [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return (x, y, z) => {
    x -= x0; y -= y0; z -= z0;
    [x, y] = [x * cc - y * sc, x * sc + y * cc];
    [x, z] = [x * cb + z * sb, z * cb - x * sb];
    [y, z] = [y * ca - z * sa, y * sa + z * ca];
    return d(x + x0, y + y0, z + z0);
  };
};
/** One form of the card, in units of `u`, as a distance. */
export function solid(q, u = 1) {
  const m = v => v.map(n => n * u), p = m(q.p), r = m(q.r);
  let d;
  switch (q.t) {
    case 'limb': d = capsule(m(q.a), m(q.b), r[0], r[1]); break;
    case 'path': d = path(q.path.map(m), r[0], r[1]); break;
    case 'box': d = box(...p, ...r, Math.min(...r) * q.round); break;
    case 'cone': { const f = frustum(r[0], r[1], q.h * u); d = (x, y, z) => f(x - p[0], y - p[1], z - p[2]); break; }
    case 'ring': d = ring(...p, r[0], r[1], q.axis); break;
    case 'dome': { const e = ellipsoid(0, 0, 0, ...r); d = (x, y, z) => smax(e(x - p[0], y - p[1], z - p[2]), p[1] - y, 0.03); break; }
    case 'sheet': { const f = sheet(q.outline.map(o => [o[0] * r[0], o[1] * r[1]]), Math.max(0.018, r[2])); d = (x, y, z) => f(x - p[0], y - p[1], z - p[2]); break; }
    default: d = ellipsoid(...p, ...r);
  }
  if (q.turn) d = turned(d, q.t === 'limb' ? m(q.a) : q.t === 'path' ? m(q.path[0]) : p, q.turn);
  return d;
}
/** Every form with its colour, its twin and what it carves, ready for `sculpt`. */
export function forms(list, { u = 1, at = [0, 0, 0], color = 0x888888, cell = 0.026, fur = 1 } = {}) {
  const pieces = [], cuts = [];
  for (const q of list) {
    const f = solid(q, u), d = (x, y, z) => f(x - at[0], y - at[1], z - at[2]), size = Math.max(0.12, ...q.r.map(v => v * u * 2)), c = print(q.pattern, q.color ?? color, size, cell);
    const middle = q.t === 'limb' || q.t === 'path' ? [0, 0, 0] : q.p.map(v => v * u);
    const tint = (x, y, z) => c(x - at[0] - middle[0], y - at[1] - middle[1], z - at[2] - middle[2]);
    for (const s of q.mirror ? [1, -1] : [1]) {
      const e = s > 0 ? d : (x, y, z) => d(-x, y, z);
      if (q.cut) cuts.push(e);
      else pieces.push({ d: e, c: s > 0 ? tint : (x, y, z) => tint(-x, y, z), k: pieces.length ? q.k * u : 0, fur: q.fur ?? (Math.max(...(q.t === 'path' ? [1] : q.r)) * u < 0.07 ? 0 : fur), fabric: q.fabric });
    }
  }
  return { pieces, cuts };
}
/** The box where a shape lives, found by probing it. */
export function around(pieces, m = 0.06, R = 2.6) {
  const B = [R, R, R, -R, -R, -R], s = 0.1;
  for (let x = -R; x <= R; x += s) for (let y = -R * 1.7; y <= R; y += s) for (let z = -R; z <= R; z += s) for (const p of pieces) if (p.d(x, y, z) < s * 0.87) {
    B[0] = Math.min(B[0], x); B[1] = Math.min(B[1], y); B[2] = Math.min(B[2], z); B[3] = Math.max(B[3], x); B[4] = Math.max(B[4], y); B[5] = Math.max(B[5], z);
    break;
  }
  // A swing or a rope that goes on over the edge is looked for farther away.
  if (R === 2.6 && Math.max(...B.slice(3), -B[0], -B[2]) > R - s * 1.5) return around(pieces, m, 4.5);
  return B[0] > B[3] ? [-0.1, -0.1, -0.1, 0.1, 0.1, 0.1] : B.map((v, i) => v + (i < 3 ? -m : m));
}

/** The things that stack up touch each other: a gap left between two layers is closed. */
export function closeGaps(pieces, R = 3, down = false) {
  const L = pieces.map(p => { const b = around([p], 0, R); return { p, lo: b[1], hi: b[4] }; }).sort((a, b) => b.hi - a.hi), move = new Map();
  let low = L[0]?.lo, up = 0;
  for (const q of L.slice(1)) { const gap = low - (q.hi + up); if (gap > 0.02) up += gap + 0.06; move.set(q.p, up); low = Math.min(low, q.lo + up); }
  const drop = down ? move.get(pieces[0]) ?? 0 : 0;
  return pieces.map(p => { const m = (move.get(p) ?? 0) - drop; return m ? { ...p, d: (x, y, z) => p.d(x, y - m, z), ...(typeof p.c === 'function' && { c: (x, y, z) => p.c(x, y - m, z) }) } : p; });
}

/** Whether a piece was drawn growing away from us, as a tail is thought of, and not from its own seam. */
export const backwards = pieces => { const e = around(pieces, 0, 2); return -e[2] > 0.3 && -e[2] > 2 * Math.max(e[5], 0.1); };

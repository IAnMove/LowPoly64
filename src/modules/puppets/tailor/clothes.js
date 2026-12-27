// Clothes. They have no patterns of their own size: each one covers the body that
// it finds, whatever its shape, so the same coat fits a stick and a barrel.
import { capsule, ellipsoid, box, ring } from '../mesh.js';
import { clamp, ICONS, lerp, mix, print, sheet, smax, smin } from './shapes.js';

const SLEEVED = { shirt: 'long', jumper: 'long', suit: 'long', jacket: 'long', coat: 'long', robe: 'long', tshirt: 'short', dress: 'short' };
export const sleevesOf = c => c.sleeves ?? SLEEVED[c.kind] ?? 'none';
// What is worn under and over what.
const LAYER = { suit: 0.02, tshirt: 0.022, shirt: 0.022, jumper: 0.034, trousers: 0.026, shorts: 0.026, trunks: 0.03, skirt: 0.03, tutu: 0.03, dress: 0.03, overalls: 0.042, vest: 0.046, armour: 0.05, band: 0.07, jacket: 0.055, robe: 0.055, coat: 0.062, belt: 0.075, apron: 0.07, sash: 0.075 };

/** One garment as { pieces, cuts, fabric }. `B` is the body: { d, rx, front, back, top, bottom, feet, neck }. */
export function garment(c, B, { flies, under = 0, bare = false, whole = false, head = 0.5 } = {}) {
  // Each garment goes over the one before.
  const at = t => lerp(B.top, B.bottom, t), th = clamp(under + 0.024, LAYER[c.kind] ?? 0.05, 0.17), H = B.top - B.bottom, c2 = c.color2 ?? mix(c.color, 0xffffff, 0.45);
  const paint = print(c.pattern, c.color, 1.2, 0.03), P = [], cuts = [];
  const cover = (from, to, extra = 0, col = paint, more) => ({ d: (x, y, z) => { const e = smax(smax(B.d(x, y, z) - (th + extra) * 0.8, y - from, 0.03), to - y, 0.03); return more ? smax(e, more(x, y, z), 0.02) : e; }, c: col });
  const skirt = (y0, y1, wide, { n = 9, fold = 0.09, bend = 0.8, col = paint } = {}) => {
    // However wide it is asked, it falls like cloth instead of lying like a plate.
    const R = Math.min(wide, Math.max(B.rx(y0) * 1.3, (y0 - y1) * 1.35 + 0.15));
    const r0 = B.rx(y0) + th * 0.7, k = clamp(B.front(y0) / Math.max(0.1, B.rx(y0)), 0.62, 1), zk = t => lerp(k, 0.85, t);
    // A big belly pushes the cloth out: it never comes through it.
    return { d: (x, y, z) => { const t = clamp((y0 - y) / (y0 - y1), 0, 1), q = z / zk(t), a = Math.atan2(x, q); return smax(smin((Math.hypot(x, q) - lerp(r0, R, t ** bend) * (1 + fold * t * Math.cos(a * n))) * 0.62, B.d(x, y, z) - th * 0.8, 0.06), Math.max(y - y0, y1 - y), 0.03); }, c: col };
  };
  const opening = (top, low, hem = low) => (x, y, z) => { const t = (B.top - y) / H, w = t < 0.5 ? lerp(top, low, clamp(t / 0.42, 0, 1)) : lerp(low, hem, clamp((t - 0.5) / 0.7, 0, 1)); return z < 0 ? -0.2 : w - Math.abs(x); };
  const lapels = (top, low) => {
    for (const s of [1, -1]) P.push(cover(at(-0.02), at(0.4), 0.025, c2, (x, y, z) => { const t = clamp((B.top - y) / H / 0.4, 0, 1), i = lerp(top, low, t); return z < 0 ? 0.2 : Math.max(i - s * x - 0.01, s * x - i - lerp(0.2, 0.02, t)); }));
  };
  const neckline = r => cuts.push((x, y, z) => Math.max(Math.hypot(x, z * 1.1) - r, B.top - 0.22 - y));
  const hem = c.length * H * 0.42, ground = B.feet + 0.06;
  // With nothing under it, a jacket is worn closed.
  const open = bare ? [0.12, -0.01, -0.01] : [0.27, 0.06, 0.2], buttonsDown = n => { for (let i = 0; i < n; i++) { const y = at(0.34 + i * 0.16); P.push({ d: ellipsoid(0, y, B.front(y) + th + 0.01, 0.034, 0.034, 0.022), c: mix(c2, 0x000000, 0.2) }); } };
  let fabric = c.fabric ?? 'felt';
  switch (c.kind) {
    case 'suit': P.push(cover(at(-0.05), at(1.1))); neckline(B.neck + 0.03); fabric = c.fabric ?? 'satin'; break;
    case 'tshirt': P.push(cover(at(-0.02), at(whole ? 1.1 : c.length * 0.78))); neckline(B.neck + 0.07); break;
    case 'shirt':
      P.push(cover(at(-0.02), at(whole ? 1.1 : c.length * 0.78)));
      P.push({ d: ring(0, B.top + 0.05, 0.02, B.neck + 0.05, 0.05), c: c2, k: 0.02 });
      for (let i = 0; i < 4; i++) { const y = at(0.14 + i * 0.16); P.push({ d: ellipsoid(0, y, B.front(y) + 0.03, 0.028, 0.028, 0.02), c: mix(c2, 0x000000, 0.25) }); }
      break;
    case 'jumper': P.push(cover(at(-0.02), at(whole ? 1.1 : c.length * 0.8)), { d: ring(0, B.top + 0.05, 0, B.neck + 0.05, 0.075), c: c.color2 ?? c.color, k: 0.04 }, cover(at(whole ? 0.93 : c.length * 0.8), at(whole ? 1 : c.length * 0.87), 0.02, c.color2 ?? c.color)); fabric = c.fabric ?? 'knit'; break;
    case 'trunks': P.push(cover(at(0.74), at(1.1), 0, paint, (x, y) => at(1) - 0.04 + Math.abs(x) * 0.3 - y)); break;
    case 'trousers': case 'shorts': P.push(cover(at(0.68), at(1.1))); break;
    case 'overalls':
      P.push(cover(at(0.66), at(1.1)), cover(at(0.24), at(0.7), 0, paint, (x, y, z) => z < 0 ? 0.2 : Math.abs(x) - B.rx(at(0.4)) * 0.52));
      for (const s of [1, -1]) P.push(cover(at(-0.05), at(0.72), 0, paint, (x, y, z) => Math.abs(s * x - B.rx(at(0.2)) * (z < 0 ? 0.3 : 0.42)) - 0.055), { d: ellipsoid(s * B.rx(at(0.2)) * 0.42, at(0.28), B.front(at(0.28)) + 0.06, 0.05, 0.05, 0.025), c: c.color2 ?? 0xe8c050 });
      break;
    case 'belt': {
      const y = at(0.7);
      P.push(cover(y + 0.075 * c.size, y - 0.075 * c.size), { d: box(0, y, B.front(y) + 0.09, 0.13 * c.size, 0.1 * c.size, 0.035, 0.03), c: c.color2 ?? 0xf0c040, fabric: 'metal' });
      fabric = c.fabric ?? 'satin';
      break;
    }
    case 'vest': P.push(cover(at(-0.02), at(0.82), 0, paint, opening(...(bare ? [0.12, -0.01, -0.01] : [0.2, 0.035, 0.12])))); lapels(bare ? 0.12 : 0.2, bare ? 0 : 0.035); if (bare) buttonsDown(3); break;
    case 'jacket': P.push(cover(at(-0.02), at(whole ? 1.1 : 0.86), 0, paint, opening(...open))); lapels(open[0], open[1]); if (bare) buttonsDown(3); break;
    case 'coat': case 'robe': {
      const low = c.kind === 'robe' ? ground : Math.max(ground, at(0.7) - hem * 1.35), w = c.kind === 'robe' ? [0.12, 0.01, 0.01] : bare ? [0.12, -0.01, 0.06] : [0.25, 0.05, 0.3];
      P.push(cover(at(-0.02), at(0.76), 0, paint, opening(...w)));
      const s = skirt(at(0.62), low, Math.max(B.rx(at(0.62)), B.rx(at(0.9))) * 1.2 * c.wide + 0.06, { n: 7, fold: 0.05 }), cut = opening(...w);
      P.push({ ...s, k: 0.03, d: (x, y, z) => { const e = s.d(x, y, z); return smax(Math.max(e, c.kind === 'coat' ? -e - 0.06 : -9), cut(x, y, z), 0.02); } });
      if (c.kind === 'coat' || c.color2 !== undefined) lapels(w[0], w[1]);
      fabric = c.fabric ?? 'velvet';
      break;
    }
    case 'dress': {
      const y0 = at(0.52), low = Math.max(ground, y0 - H * 0.62 * c.length);
      P.push(cover(at(0.06), at(0.6)), { ...skirt(y0, low, Math.max(B.rx(at(0.55)) * 1.75, B.rx(at(0.85)) * 1.25) * c.wide), k: 0.05 });
      if (c.color2 !== undefined) P.push({ ...skirt(low + 0.09, low - 0.01, Math.max(B.rx(at(0.55)) * 1.78, B.rx(at(0.85)) * 1.28) * c.wide, { col: c2, bend: 0.3 }) }, cover(y0 + 0.05, y0 - 0.06, 0.05, c2));
      neckline(B.neck + 0.12);
      break;
    }
    case 'skirt': { const y0 = at(0.6); P.push(skirt(y0, Math.max(ground, y0 - H * 0.5 * c.length), Math.max(B.rx(y0) * 1.6, B.rx(at(0.85)) * 1.2) * c.wide), cover(y0 + 0.07, y0 - 0.05, 0.03, c.color2 ?? c.color)); break; }
    case 'tutu':
      for (let i = 0; i < 3; i++) {
        const w = B.rx(at(0.72)), R = Math.min((w + 0.42) * c.wide, w * 1.9 + 0.1) * (1 - i * 0.12), y = at(0.7) - i * 0.07;
        P.push({ d: (x, Y, z) => { const a = Math.atan2(x, z), q = Math.hypot(x, z); return Math.max(q - R * (1 + 0.05 * Math.cos(a * 13)), Math.abs(Y - y + (q / R) ** 2 * 0.12 - 0.05 * Math.sin(a * 13 + i) * q / R) - 0.03) * 0.6; }, c: i % 2 ? c2 : paint });
      }
      break;
    case 'apron': {
      const w = B.rx(at(0.6)) * 0.72, low = Math.max(ground, at(0.62) - hem * 1.3), z = y => Math.max(B.front(Math.max(y, at(0.85))), B.front(at(0.62))) + 0.05;
      P.push(cover(at(0.2), at(0.64), 0, paint, (x, y, q) => q < 0 ? 0.2 : Math.abs(x) - w * 0.72), cover(at(0.57), at(0.64), 0.02, c2));
      P.push({ d: (x, y, q) => smax(smax(Math.abs(q - z(y) + x * x * 0.35) * 0.7 - 0.035, Math.abs(x) - w * 1.1, 0.03), Math.max(y - at(0.6), low - y), 0.03), c: paint, k: 0.03 });
      for (const s of [1, -1]) P.push(cover(at(-0.05), at(0.24), 0, c2, (x, y, q) => Math.abs(s * x - w * 0.5) - 0.045));
      break;
    }
    case 'armour':
      P.push(cover(at(0), at(0.6)), cover(at(0.6), at(0.66), 0.03, c2), cover(at(0.66), at(0.9)));
      for (const s of [1, -1]) { const y = at(0.12), x = B.rx(y); P.push({ d: ellipsoid(s * x, y + 0.06, 0, 0.26, 0.2, 0.26), c: c.color, k: 0.01 }, { d: ellipsoid(s * (x + 0.05), y - 0.06, 0, 0.24, 0.16, 0.24), c: c2, k: 0.01 }); }
      P.push({ d: capsule([0, at(0.1), B.front(at(0.1)) + 0.03], [0, at(0.56), B.front(at(0.56)) + 0.03], 0.035), c: c2, k: 0.03 });
      neckline(B.neck + 0.06);
      fabric = c.fabric ?? 'metal';
      break;
    case 'cape': {
      const y0 = B.top - 0.04, low = Math.max(ground, y0 - (B.top - B.feet) * 0.86 * (flies ? Math.max(c.length, 0.95) : c.length)), S = B.rx(at(0.12)), fat = Math.max(...[0.3, 0.5, 0.7, 0.9].map(t => B.rx(at(t)))), wide = Math.max(S * 1.45, fat * (flies ? 1.6 : 1.38), 0.5) * Math.max(c.wide, 0.9), inside = c.color2 ?? mix(c.color, 0, 0.3);
      const zc = (x, t) => -lerp(B.back(at(0.15)), Math.max(B.back(at(0.7)), 0.2), Math.min(1, t * 1.6)) - 0.07 - t * (flies ? 1.0 : 0.3) + 0.05 * t * Math.sin(x * 10 + 1);
      P.push({ d: (x, y, z) => { const t = clamp((y0 - y) / (y0 - low), 0, 1), X = x - (flies ? t * 0.55 : 0), w = lerp(S * 0.78, wide, t ** (flies ? 0.45 : 0.6)), round = 0.25 * (1 - t) * (X / w) ** 2; return smax(smax(Math.abs(z - zc(X, t) - round) * 0.62 - 0.026, Math.abs(X) - w, 0.04), Math.max(y - y0, low + 0.05 * Math.sin(X * 10) - y), 0.03); }, c: (x, y, z) => z > zc(x - (flies ? clamp((y0 - y) / (y0 - low), 0, 1) * 0.55 : 0), clamp((y0 - y) / (y0 - low), 0, 1)) ? inside : c.color });
      // It rests on the shoulders and closes at the neck.
      P.push(cover(B.top + 0.1, at(0.1), 0.03, c.color, (x, y, z) => z < 0 ? -0.2 : 0.1 + (B.top - y) * 1.6 - Math.abs(x)));
      for (const s of [1, -1]) P.push({ d: ellipsoid(s * 0.2, at(0.06), B.front(at(0.06)) + 0.06, 0.06, 0.06, 0.04), c: 0xf0c040, fabric: 'metal' });
      if (c.collar) for (const s of [1, -1]) P.push({ d: (x, y, z) => { const a = Math.atan2(s * x, -z), t = (y - B.top) / 0.62, r = lerp(B.neck + 0.12, Math.max(head, B.neck) + 0.14, clamp(t * 2.2, 0, 1)) + t * 0.12; return smax(Math.abs(Math.hypot(x, z) - r) * 0.7 - 0.026, Math.max(-t * 0.6 - 0.05, y - B.top - 0.3 - 0.34 * clamp((a - 0.4) / 1.3, 0, 1), s * -x, a - 1.75), 0.02); }, c: (x, y, z) => Math.hypot(x, z) < lerp(B.neck + 0.12, Math.max(head, B.neck) + 0.14, clamp((y - B.top) / 0.62 * 2.2, 0, 1)) + (y - B.top) / 0.62 * 0.12 ? inside : c.color });
      break;
    }
    case 'scarf': { const R = B.neck + 0.1, col = print(c.pattern ?? (c.color2 !== undefined ? { kind: 'stripes', color: c2 } : undefined), c.color, 0.6), y = B.top + 0.07, z = B.front(at(0.3)); P.push({ d: ring(0, y, 0.02, R, 0.115), c: c.pattern || c.color2 !== undefined ? (x, Y, q) => mix(c.color, c2, clamp(Math.sin(Math.atan2(x, q) * 8) * 3 + 0.5, 0, 1)) : c.color }, { d: capsule([0.16, y - 0.05, R + 0.08], [0.24, y - 0.6 * c.length, Math.max(z, R) + 0.1], 0.085, 0.12), c: col, k: 0.05 }); fabric = c.fabric ?? 'knit'; break; }
    case 'bowtie': { const y = B.top - 0.05, z = Math.max(B.front(y - 0.08), B.neck) + 0.09, s = c.size; for (const e of [1, -1]) P.push({ d: ellipsoid(e * 0.14 * s, y, z, 0.15 * s, 0.11 * s, 0.06), c: paint }); P.push({ d: ellipsoid(0, y, z + 0.03, 0.055 * s, 0.06 * s, 0.06), c: c2 }); break; }
    case 'tie': P.push(cover(at(0.02), at(clamp(0.6 * c.length, 0.3, 1)), 0.035, print(c.pattern, c.color, 0.5), (x, y, z) => { const t = clamp((B.top - y) / (H * 0.6 * c.length), 0, 1); return z < 0 ? 0.2 : Math.abs(x) - (t > 0.86 ? 0.13 * (1 - t) / 0.14 : lerp(0.05, 0.13, t)); }), { d: ellipsoid(0, at(0.03), B.front(at(0.04)) + 0.07, 0.085, 0.075, 0.06), c: mix(c.color, 0, 0.12), k: 0.02 }); break;
    case 'necklace': for (let i = 0; i < 17; i++) { const a = -1.6 + 3.2 * i / 16, x = Math.sin(a) * (B.neck + 0.14), y = B.top - 0.04 - 0.24 * c.length * Math.cos(a); P.push({ d: ellipsoid(x, y, Math.max(B.frontAt(x, y), 0.1) + 0.06, 0.05 * c.size, 0.05 * c.size, 0.05 * c.size), c: c.color }); } fabric = c.fabric ?? 'plastic'; break;
    case 'ruff': case 'collar': { const R = (B.neck + (c.kind === 'ruff' ? 0.3 : 0.17)) * c.size, y = B.top + 0.04; P.push({ d: (x, Y, z) => { const a = Math.atan2(x, z), q = Math.hypot(x, z); return Math.max(q - R, Math.abs(Y - y + q * 0.18 - 0.06 * Math.sin(a * 14) * q / R) - 0.05) * 0.6; }, c: c.color }); break; }
    case 'sash': P.push(cover(at(-0.05), at(0.95), 0, paint, (x, y) => Math.abs((x + (y - at(0.42)) * -0.75) * 0.8) - 0.09 * c.size)); break;
    case 'buttons': for (let i = 0; i < 4; i++) { const y = at(0.18 + i * 0.17); P.push({ d: ellipsoid(0, y, B.front(y) + 0.06, 0.06 * c.size, 0.06 * c.size, 0.03), c: c.color }); } fabric = c.fabric ?? 'plastic'; break;
    case 'band': P.push(cover(at(Math.min(c.from, c.to)), at(Math.max(c.from, c.to)))); break;
    case 'badge': {
      const back = c.on === 'back', y = at(c.on === 'belly' ? 0.6 : c.on === 'shoulder' ? 0.15 : 0.3) + c.at[1] * 0.4, x0 = (c.on === 'shoulder' ? 0.6 : c.at[0]) * B.rx(y), s = 0.27 * c.size * clamp(B.rx(at(0.25)) / 0.62, 0.7, 1.4);
      const lay = (o, k, extra, col) => { const f = sheet(o.map(([a, b]) => [a * s * k, b * s * k]), 5); return cover(at(-0.1), at(1.1), extra, col, (x, Y, z) => (back ? z > 0 : z < 0) ? 0.2 : f((back ? -1 : 1) * (x - x0), Y - y, 0)); };
      if (c.behind) P.push(lay(ICONS[c.behind], 1.45, 0.035, c2));
      P.push(lay(c.outline, 1, c.behind ? 0.065 : 0.045, c.color));
      break;
    }
    default: return undefined;
  }
  return { pieces: P, cuts, fabric, th, fine: ['badge', 'tie', 'belt', 'necklace', 'buttons', 'bowtie'].includes(c.kind) };
}

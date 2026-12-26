// Small models know that a keyboard has keys, but often leave them inside the
// machine. Details that nobody would see come out to the surface they belong to.
import { Euler, Matrix4, Vector3 } from 'three';

const triple = text => { const n = text?.split(',').map(Number); return n?.length === 3 && n.every(Number.isFinite) ? n : undefined; };
const short = value => +value.toFixed(1);

function solid(row) {
  const [main, ...marks] = row.split('|'), words = main.trim().split(/\s+/), kind = words[2], twin = words[0]?.endsWith('*');
  if (['box', 'ball', 'cyl', 'cone'].includes(kind) && words.length <= 6) {
    const at = triple(words[3]), size = triple(words[4]), turn = words[5] ? triple(words[5]) : [0, 0, 0];
    if (!at || !size || !turn || size.some(v => v <= 0)) return;
    const spin = new Matrix4().makeRotationFromEuler(new Euler(...turn.map(v => v * Math.PI / 180))), back = spin.clone().transpose();
    const [a, b, c] = size.map(v => v / 2), p = new Vector3();
    const holds = (x, y, z) => {
      p.set(x - at[0], y - at[1], z - at[2]).applyMatrix4(back);
      if (kind === 'box') return Math.abs(p.x) < a && Math.abs(p.y) < b && Math.abs(p.z) < c;
      if (kind === 'ball') return (p.x / a) ** 2 + (p.y / b) ** 2 + (p.z / c) ** 2 < 1;
      const wide = kind === 'cone' ? (b - p.y) / (2 * b) : 1;
      return Math.abs(p.y) < b && (p.x / a) ** 2 + (p.z / c) ** 2 < wide * wide;
    };
    return { words, marks, kind, at, size, spin, twin, holds, volume: size[0] * size[1] * size[2] };
  }
  if (kind === 'pad') {
    const [z, depth] = (words[3] ?? '').split(',').map(Number), outline = words.slice(4).map(word => word.split(',').map(Number));
    if (!(depth > 0) || !Number.isFinite(z) || outline.length < 3 || outline.some(q => q.length !== 2 || !q.every(Number.isFinite))) return;
    const wide = axis => Math.max(...outline.map(q => q[axis])) - Math.min(...outline.map(q => q[axis]));
    const holds = (x, y, w) => {
      if (Math.abs(w - z) >= depth / 2) return false;
      let inside = false;
      for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
        const [ax, ay] = outline[i], [bx, by] = outline[j];
        if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
      }
      return inside;
    };
    return { twin, holds, volume: wide(0) * wide(1) * depth };
  }
}

// Every copy of a repeated part, by rows: each row can come out by itself.
function rowsOf(part) {
  const mark = part.marks.find(text => /^\s*(row|grid)\b/.test(text));
  if (!mark) return [{ copies: [[0, 0, 0]] }];
  const [kind, ...numbers] = mark.trim().split(/[\s,]+/), n = numbers.map(Number);
  if (!n.every(Number.isFinite)) return;
  const times = (step, k) => step.map(v => v * k), add = (a, b) => a.map((v, i) => v + b[i]);
  if (kind === 'row') return n.length === 4 && n[0] > 0 && n[0] <= 16 ? [{ copies: Array.from({ length: n[0] }, (_, i) => times(n.slice(1), i)) }] : undefined;
  const [across, down, ...steps] = n;
  if (steps.length !== 6 || !(across >= 1 && across <= 16 && down >= 1 && down <= 16)) return;
  return Array.from({ length: down }, (_, j) => {
    const off = times(steps.slice(3), j - (down - 1) / 2);
    return { off, mark: ` grid ${across},1 ${steps.slice(0, 3)} 0,0,0`, copies: Array.from({ length: across }, (_, i) => add(off, times(steps.slice(0, 3), i - (across - 1) / 2))) };
  });
}

// A hoop is written as seen from the front. One as low as a rim is lying down.
function lay(row) {
  const words = typeof row === 'string' ? row.split('|')[0].trim().split(/\s+/) : [], size = words[2] === 'ring' && (words.length === 5 || words.length === 6 && /^(-?90,0,0|0,-?90,0)$/.test(words[5])) && triple(words[4]);
  if (!size) return row;
  const [w, h, d] = size, flat = h < Math.min(w, d) * 0.4 ? [w, d, h, '90,0,0'] : w < Math.min(h, d) * 0.4 ? [d, h, w, '0,90,0'] : undefined;
  // Laid down by its measures and turned as well: said twice, meant once.
  if (words[5]) return flat && words[5].replace('-', '') === flat[3] ? row.replace(words[4], () => String(flat.slice(0, 3))) : row;
  return flat ? row.replace(words[4], () => `${flat.slice(0, 3)} ${flat[3]}`) : row;
}

// "cyl 0,50,0 100,100,30 90,0,0" is a wheel with the measures of the finished thing: turned once more it would be a slab.
function disc(row) {
  const words = typeof row === 'string' ? row.split('|')[0].trim().split(/\s+/) : [], size = words[2] === 'cyl' && words.length === 6 && triple(words[4]), round = (a, b) => Math.abs(a - b) <= Math.max(a, b) * 0.12;
  if (!size) return row;
  const [w, h, d] = size, own = /^-?90,0,0$/.test(words[5]) && round(w, h) && !round(w, d) ? [w, d, h] : /^0,0,-?90$/.test(words[5]) && round(h, d) && !round(w, d) ? [h, w, d] : undefined;
  return own ? row.replace(words[4], () => String(own)) : row;
}

// The rim of a wheel that is seen from the front, turned like the wheel. A ring already looks to the front.
function upright(draw) {
  const parts = draw.map(row => { const words = typeof row === 'string' ? row.split('|')[0].trim().split(/\s+/) : []; return words.length === 6 && /^-?90,0,0$/.test(words[5]) ? { kind: words[2], at: triple(words[3]), size: triple(words[4]), turn: words[5] } : {}; });
  const wheels = parts.filter(({ kind, at, size }) => kind === 'cyl' && at && size && size[1] < size[0] * 0.6);
  return draw.map((row, i) => {
    const { kind, at, size, turn } = parts[i];
    const own = kind === 'ring' && at && size && wheels.some(other => Math.abs(other.at[0] - at[0]) < 2 && Math.abs(other.at[1] - at[1]) < 2 && other.size[0] > size[0] * 0.85 && other.size[1] < size[0] * 0.7);
    return own ? row.replace(' ' + turn, '') : row;
  });
}

// A ring of beads has at most sixteen.
const few = row => typeof row === 'string' ? row.replace(/(\|\s*orbit\s+)(\d+)/, (all, head, n) => n > 16 && n <= 99 ? head + 16 : all) : row;

// Two slopes that lean the wrong way make a V in place of a roof.
function pitch(draw) {
  const slopes = draw.map((row, i) => {
    const words = typeof row === 'string' ? row.split('|')[0].trim().split(/\s+/) : [];
    if (!/roof|tejad|techo|gable|alero/i.test(words[0]) || words[2] !== 'box' || words.length !== 6) return;
    const at = triple(words[3]), size = triple(words[4]), turn = triple(words[5]);
    if (!at || !size || !turn) return;
    const axis = Math.abs(turn[2]) >= 8 && !turn[0] ? 2 : Math.abs(turn[0]) >= 8 && !turn[2] ? 0 : -1;
    return axis < 0 ? undefined : { i, words, at, size, turn, axis, side: axis === 2 ? 0 : 2, twin: words[0].endsWith('*') };
  }).filter(Boolean);
  const result = [...draw];
  // A cone on top that points down is a roof upside down.
  draw.forEach((text, i) => {
    if (typeof text === 'string' && /^\s*\S*(roof|cap|tejad|techo|spire|aguja|chapitel)\S*\s+\S\s+cone\s/i.test(text)) result[i] = text.replace(/\s-?180,0,0(?=\s*(\||$))/, '');
  });
  for (const one of slopes) {
    const { i, words, at, size, turn, axis, side } = one, pair = slopes.find(other => other !== one && other.axis === axis && other.turn[axis] * turn[axis] < 0 && Math.abs(other.at[side] + at[side]) < 3 && Math.abs(other.at[1] - at[1]) < 3);
    if (!pair && !(one.twin && axis === 2)) continue;
    // Seen from the front, the right slope goes down to the right; the front one, down to the front.
    const down = axis === 2 ? -1 : 1, place = [...at], lean = [...turn];
    if (Math.abs(at[side]) < 3) place[side] = short(Math.sign(turn[axis]) * down * size[side] / 2 * Math.cos(turn[axis] * Math.PI / 180) * 0.94);
    else lean[axis] = Math.sign(at[side]) * down * Math.abs(turn[axis]);
    if (String(place) === String(at) && String(lean) === String(turn)) continue;
    result[i] = [[...words.slice(0, 3), place, words[4], lean].join(' '), ...draw[i].split('|').slice(1)].join(' |');
  }
  return result;
}

// "row" starts at the part and "grid" is centred on it. Models mix them up, and
// the copies end in the air: the reading that keeps them on the thing is the right one.
function anchor(part, covers) {
  const mark = part.marks.find(text => /^\s*(row|grid)\b/.test(text)) ?? 'row 1 0,0,0', small = Math.min(...part.size) <= 6 && Math.max(...part.size) <= 30;
  const [kind, ...n] = mark.trim().split(/[\s,]+/).map((v, i) => i ? Number(v) : v), rows = rowsOf(part);
  if (!rows || !covers.length) return;
  const half = kind === 'row' ? n.slice(1).map(v => -v * (n[0] - 1) / 2) : [0, 1, 2].map(k => n[2 + k] * (n[0] - 1) / 2 + n[5 + k] * (n[1] - 1) / 2);
  const reach = part.size.map(v => v / 2 + 1.5), sides = [-1, 0, 1].flatMap(a => [-1, 0, 1].flatMap(b => [-1, 0, 1].map(c => new Vector3(a * reach[0], b * reach[1], c * reach[2]).applyMatrix4(part.spin))));
  const loose = shift => rows.flatMap(({ copies }) => copies).filter(copy => !sides.some(p => {
    const [x, y, z] = [0, 1, 2].map(k => part.at[k] + copy[k] + shift[k] + p.getComponent(k));
    return covers.some(other => other.holds(x, y, z) || other.twin && other.holds(-x, y, z));
  })).length;
  const now = loose([0, 0, 0]), count = rows.flatMap(({ copies }) => copies).length;
  if (!now) return;
  if (loose(half) < now / 2) return half;
  if (now < count || !small) return;
  // All of it hangs a little in front of the thing: it goes back to touch it.
  const thin = part.kind === 'box' ? [2, 1, 0].find(axis => part.size[axis] === Math.min(...part.size)) : 1, way = new Vector3().setComponent(thin, 1).applyMatrix4(part.spin);
  const main = [0, 1, 2].sort((a, b) => Math.abs(way.getComponent(b)) - Math.abs(way.getComponent(a)))[0];
  if (way.getComponent(main) * (main === 1 ? 1 : part.at[main]) > 0) way.negate();
  for (let far = 1; far <= 16; far++) {
    const [best] = [[0, 0, 0], half].map(read => read.map((v, k) => v + way.getComponent(k) * far)).map(shift => ({ shift, left: loose(shift) })).sort((a, b) => a.left - b.left);
    if (best.left < count / 2) return best.shift;
  }
}

// A big mass that hangs over the rest, with nothing in between, comes down to it.
function settle(draw) {
  const parts = draw.map(text => typeof text === 'string' ? solid(text) : undefined), boxes = parts.map((part, i) => {
    if (!part?.at) return;
    const wide = [0, 1, 2].map(k => [0, 1, 2].reduce((sum, j) => sum + Math.abs(new Vector3().setComponent(j, 1).applyMatrix4(part.spin).getComponent(k)) * part.size[j] / 2, 0));
    const rows = rowsOf(part)?.flatMap(({ copies }) => copies) ?? [[0, 0, 0]], end = (k, f) => f(...rows.map(copy => copy[k])) + part.at[k];
    return { i, volume: part.volume, min: [0, 1, 2].map(k => end(k, Math.min) - wide[k]), max: [0, 1, 2].map(k => end(k, Math.max) + wide[k]) };
  });
  // Tubes and turned shapes may be what holds it.
  const others = draw.flatMap((text, i) => {
    const heights = boxes[i] || typeof text !== 'string' ? [] : text.split('|')[0].trim().split(/\s+/).slice(3).map(word => +word.split(',')[1]).filter(Number.isFinite);
    return heights.length ? [[Math.min(...heights), Math.max(...heights)]] : [];
  });
  const meet = (a, b) => [0, 1, 2].every(k => a.min[k] <= b.max[k] + 2 && b.min[k] <= a.max[k] + 2), group = new Map();
  const spread = (box, id) => { group.set(box, id); for (const other of boxes) if (other && !group.has(other) && meet(box, other)) spread(other, id); };
  let count = 0;
  for (const box of [...boxes].filter(Boolean).sort((a, b) => a.min[1] - b.min[1])) if (!group.has(box)) spread(box, count++);
  const members = id => [...group].filter(([, g]) => g === id).map(([box]) => box), weight = id => members(id).reduce((sum, box) => sum + box.volume, 0), ground = members(0);
  let result = draw;
  for (let id = 1; id < count; id++) {
    const above = members(id), low = Math.min(...above.map(box => box.min[1]));
    if (weight(id) < weight(0) * 0.2) continue;
    const under = ground.filter(box => box.max[1] <= low && above.some(top => [0, 2].every(k => top.min[k] < box.max[k] && box.min[k] < top.max[k]))), gap = low - Math.max(...under.map(box => box.max[1]));
    if (!(gap > 2 && gap <= 40) || others.some(([from, to]) => from < low + 2 && to > low - gap - 2)) continue;
    result = result.map((text, i) => {
      if (!above.some(box => box.i === i)) return text;
      const words = [...parts[i].words];
      words[3] = parts[i].at.map((v, k) => short(k === 1 ? v - gap - 0.5 : v)).join(',');
      return [words.join(' '), ...parts[i].marks].join(' |');
    });
  }
  return result;
}

/** How much of a heap or a hill was drawn under the ground: a share of its whole height. */
export function sunk(draw) {
  let low = 0, high = 0;
  for (const text of draw) {
    const part = typeof text === 'string' ? solid(text) : undefined;
    if (!part?.at) continue;
    const [, y] = part.at, half = part.size[1] / 2;
    high = Math.max(high, y + half);
    if (part.kind === 'ball' && y - half < -4) low = Math.min(low, y - half);
  }
  const share = -low / (high - low || 1);
  return share > 0 && share < 0.56 ? share : 0;
}

/** The same strokes, with the thin details that were buried on top of what covered them. */
export function surfaceDetails(draw) {
  draw = settle(pitch(upright(draw.map(row => few(lay(disc(row)))))));
  const all = draw.map(text => typeof text === 'string' ? solid(text) : undefined), copied = part => part.marks?.some(text => /^\s*(row|grid|orbit)\b/.test(text));
  draw = draw.map((text, i) => {
    const part = all[i], half = part?.at && !(part.twin && copied(part)) && !part.marks.some(mark => /^\s*orbit\b/.test(mark)) && anchor(part, all.filter((other, k) => other && k !== i && !copied(other)));
    if (!half) return text;
    const words = [...part.words];
    words[3] = part.at.map((v, k) => short(v + half[k])).join(',');
    return [words.join(' '), ...part.marks].join(' |');
  });
  const parts = draw.map(row => typeof row === 'string' ? solid(row) : undefined), done = [];
  const repeated = part => part?.marks?.some(text => /^\s*(row|grid|orbit)\b/.test(text));
  // Feet belong under the thing.
  const floor = Math.min(...parts.filter(part => part?.at).map(part => part.at[1] - part.size[1] / 2));
  return draw.flatMap((row, i) => {
    // A wide thin part, such as a roof or a shelf, may be sunk on purpose.
    const part = parts[i], rows = part?.at && !part.marks.some(text => /^\s*(orbit|hole)\b/.test(text)) && Math.min(...part.size) <= (repeated(part) ? 12 : 6) && part.at[1] - part.size[1] / 2 > floor + 2 && (repeated(part) || Math.max(...part.size) <= 20) && rowsOf(part);
    if (!rows) return [row];
    const covers = parts.filter((other, k) => other && k !== i && !repeated(other) && other.volume > part.volume * 4);
    const inside = (x, y, z) => covers.some(other => other.holds(x, y, z) || other.twin && other.holds(-x, y, z)) || done.some(holds => holds(x, y, z));
    // It looks out along its thinnest side, or upright when it is round.
    const thin = part.kind === 'box' ? [2, 1, 0].filter(axis => part.size[axis] === Math.min(...part.size)) : [1], outs = thin.map(axis => new Vector3().setComponent(axis, 1).applyMatrix4(part.spin)), [out] = outs;
    // On a side or at the back, outwards is away from the middle.
    for (const out of outs) if (Math.abs(out.x) > 0.7 ? out.x * part.at[0] < 0 : Math.abs(out.z) > 0.7 && part.at[2] < -8 ? out.z > 0 : out.y + out.z < 0) out.negate();
    const half = part.size[thin[0]] / 2, ways = [...outs, ...part.kind === 'ball' || Math.abs(out.x) > 0.7 ? [new Vector3(0, 0, 1), new Vector3(0, 1, 0)] : []];
    const most = repeated(part) ? 26 : 6;
    let moved = false;
    const placed = rows.map(({ copies, off, mark }) => {
      const from = copies.map(copy => new Vector3(...copy).add(new Vector3(...part.at)));
      const hidden = (way, far) => from.filter(p => inside(p.x + way.x * far, p.y + way.y * far, p.z + way.z * far)).length;
      // Fins that wrap a cylinder already show at the front and at the ends.
      const shows = [0, 1, 2].some(axis => axis !== thin[0] && [-1, 1].some(side => {
        const way = new Vector3().setComponent(axis, side).applyMatrix4(part.spin);
        return way.y > -0.5 && (way.z > -0.5 || part.at[2] < 0) && part.size[axis] > 2 && hidden(way, part.size[axis] / 2 - 0.4) < copies.length / 2;
      }));
      let best = { far: 0 };
      if (!shows && hidden(out, half * 0.9) > copies.length / 2) {
        const reach = way => { for (let far = half; far < half + most; far += 0.5) if (hidden(way, far) <= copies.length * 0.2) return far + half * 0.4; return Infinity; };
        best = ways.map(way => ({ way, far: reach(way) })).sort((a, b) => a.far - b.far)[0];
        // What is drawn towards the front and has a long way up comes out through the front.
        const front = new Vector3(0, 0, 1);
        if (part.at[2] > 4 && best.far > 8 && reach(front) * 2 < best.far) best = { way: front, far: reach(front) };
        if (!Number.isFinite(best.far)) best = { far: 0 };
      }
      if (best.far) moved = true;
      const shift = best.far ? best.way.clone().multiplyScalar(best.far) : new Vector3();
      return { off, mark, shift };
    });
    if (rows.length > 1 || repeated(part)) {
      // What stands on these copies later finds them where they are now.
      const spots = rows.flatMap(({ copies }, j) => copies.map(copy => copy.map((v, k) => v + placed[j].shift.getComponent(k))));
      done.push((x, y, z) => spots.some(([a, b, c]) => part.holds(x - a, y - b, z - c)));
    }
    if (!moved) return [row];
    const put = (off, shift, name, mark) => {
      const words = [...part.words];
      words[0] = name;
      words[3] = part.at.map((v, k) => short(v + (off?.[k] ?? 0) + shift.getComponent(k))).join(',');
      const marks = mark ? part.marks.map(text => /^\s*grid\b/.test(text) ? mark : text) : part.marks;
      return [words.join(' '), ...marks].join(' |');
    };
    // One movement for all keeps the grid whole.
    const same = placed.every(({ shift }) => shift.distanceTo(placed[0].shift) < 0.6);
    if (placed.length === 1 || same) return [put(null, placed[0].shift, part.words[0])];
    const id = part.words[0].replaceAll('*', '');
    return placed.map(({ off, shift, mark }, j) => put(off, shift, j ? `${id}R${j + 1}${part.twin ? '*' : ''}` : part.words[0], mark));
  });
}

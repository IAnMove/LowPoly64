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
  const words = typeof row === 'string' ? row.split('|')[0].trim().split(/\s+/) : [], size = words[2] === 'ring' && words.length === 5 && triple(words[4]);
  if (!size) return row;
  const [w, h, d] = size, flat = h < Math.min(w, d) * 0.4 ? [w, d, h, '90,0,0'] : w < Math.min(h, d) * 0.4 ? [d, h, w, '0,90,0'] : undefined;
  return flat ? row.replace(words[4], () => `${flat.slice(0, 3)} ${flat[3]}`) : row;
}

/** The same strokes, with the thin details that were buried on top of what covered them. */
export function surfaceDetails(draw) {
  draw = draw.map(lay);
  const parts = draw.map(row => typeof row === 'string' ? solid(row) : undefined), done = [];
  const repeated = part => part?.marks?.some(text => /^\s*(row|grid|orbit)\b/.test(text));
  // Feet belong under the thing.
  const floor = Math.min(...parts.filter(part => part?.at).map(part => part.at[1] - part.size[1] / 2));
  return draw.flatMap((row, i) => {
    // A wide thin part, such as a roof or a shelf, may be sunk on purpose.
    const part = parts[i], rows = part?.at && !part.marks.some(text => /^\s*(orbit|hole)\b/.test(text)) && Math.min(...part.size) <= 6 && part.at[1] - part.size[1] / 2 > floor + 2 && (repeated(part) || Math.max(...part.size) <= 20) && rowsOf(part);
    if (!rows) return [row];
    const covers = parts.filter((other, k) => other && k !== i && !repeated(other) && other.volume > part.volume * 4);
    const inside = (x, y, z) => covers.some(other => other.holds(x, y, z) || other.twin && other.holds(-x, y, z)) || done.some(holds => holds(x, y, z));
    // It looks out along its thinnest side, or upright when it is round.
    const thin = part.kind === 'box' ? [2, 1, 0].find(axis => part.size[axis] === Math.min(...part.size)) : 1, out = new Vector3().setComponent(thin, 1).applyMatrix4(part.spin);
    // On a side or at the back, outwards is away from the middle.
    if (Math.abs(out.x) > 0.7 ? out.x * part.at[0] < 0 : Math.abs(out.z) > 0.7 && part.at[2] < -8 ? out.z > 0 : out.y + out.z < 0) out.negate();
    const half = part.size[thin] / 2, ways = [out, new Vector3(0, 0, 1), new Vector3(0, 1, 0)].slice(0, part.kind === 'ball' || Math.abs(out.x) > 0.7 ? 3 : 1);
    const most = repeated(part) ? 26 : 6;
    let moved = false;
    const placed = rows.map(({ copies, off, mark }) => {
      const from = copies.map(copy => new Vector3(...copy).add(new Vector3(...part.at)));
      const hidden = (way, far) => from.filter(p => inside(p.x + way.x * far, p.y + way.y * far, p.z + way.z * far)).length;
      let best = { far: 0 };
      if (hidden(out, half * 0.9) > copies.length / 2) {
        const reach = way => { for (let far = half; far < half + most; far += 0.5) if (hidden(way, far) <= copies.length * 0.2) return far + half * 0.4; return Infinity; };
        best = ways.map(way => ({ way, far: reach(way) })).sort((a, b) => a.far - b.far)[0];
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
    const id = part.words[0].replace('*', '');
    return placed.map(({ off, shift, mark }, j) => put(off, shift, j ? `${id}R${j + 1}${part.twin ? '*' : ''}` : part.words[0], mark));
  });
}

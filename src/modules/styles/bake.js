// Prepares the textures that the styles need from any unwrapped model: its
// clean colours without painted eyes, and how far each point is from the next
// colour, with the stitches and rivets that run along those borders.
// It works on plain arrays, so it runs in a worker and in the tests.
export const ATLAS = 1024;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Exact distance from every texel to the closest one of the set, and which.
export function nearest(inside, width, height = width) {
  const far = 1e12, total = width * height, down = new Float64Array(total), row = new Int32Array(total);
  for (let x = 0; x < width; x++) {
    let last = -1;
    for (let y = 0; y < height; y++) {
      const i = y * width + x;
      if (inside[i]) last = y;
      row[i] = last;
    }
    last = -1;
    for (let y = height - 1; y >= 0; y--) {
      const i = y * width + x;
      if (inside[i]) last = y;
      if (last >= 0 && (row[i] < 0 || last - y < y - row[i])) row[i] = last;
      down[i] = row[i] < 0 ? far : (y - row[i]) ** 2;
    }
  }
  const distance = new Float32Array(total).fill(1e6), from = new Int32Array(total).fill(-1);
  const hull = new Int32Array(width), start = new Float64Array(width + 1);
  for (let y = 0; y < height; y++) {
    const o = y * width;
    let k = -1;
    for (let x = 0; x < width; x++) {
      if (down[o + x] >= far) continue;
      let at = -Infinity;
      while (k >= 0) {
        const q = hull[k];
        at = (down[o + x] + x * x - down[o + q] - q * q) / (2 * (x - q));
        if (at > start[k]) break;
        k--;
        at = -Infinity;
      }
      hull[++k] = x;
      start[k] = at;
      start[k + 1] = Infinity;
    }
    if (k < 0) continue;
    for (let x = 0, j = 0; x < width; x++) {
      while (start[j + 1] < x) j++;
      const q = hull[j];
      distance[o + x] = Math.sqrt((x - q) ** 2 + down[o + q]);
      from[o + x] = row[o + q] * width + q;
    }
  }
  return { distance, from };
}

function blur(source, size, sigma) {
  const r = Math.ceil(sigma * 3), kernel = Float32Array.from({ length: r + 1 }, (_, i) => Math.exp(-i * i / (2 * sigma * sigma)));
  const sum = kernel.reduce((s, v, i) => s + v * (i ? 2 : 1), 0), k = kernel.map(v => v / sum);
  let from = source, to = new Float32Array(size * size);
  for (const [step, across] of [[1, size], [size, 1]]) {
    for (let line = 0; line < size; line++) {
      const o = line * across;
      for (let i = 0; i < size; i++) {
        let v = from[o + i * step] * k[0];
        for (let d = 1; d <= r; d++) {
          if (i - d >= 0) v += from[o + (i - d) * step] * k[d];
          if (i + d < size) v += from[o + (i + d) * step] * k[d];
        }
        to[o + i * step] = v;
      }
    }
    if (step === 1) { from = to; to = new Float32Array(size * size); }
  }
  return to;
}

// Median of a 7 by 7 window, with a histogram that slides along each row.
function median(source, size, r = 3) {
  const out = new Uint8Array(size * size), count = new Uint16Array(256);
  for (let y = 0; y < size; y++) {
    count.fill(0);
    const y0 = Math.max(0, y - r), y1 = Math.min(size - 1, y + r);
    let total = 0, below = 0, m = 128;
    const column = (x, sign) => {
      for (let j = y0; j <= y1; j++) {
        const v = source[j * size + x];
        count[v] += sign;
        total += sign;
        if (v < m) below += sign;
      }
    };
    for (let x = 0; x < r; x++) column(x, 1);
    for (let x = 0; x < size; x++) {
      if (x + r < size) column(x + r, 1);
      if (x - r - 1 >= 0) column(x - r - 1, -1);
      const half = total >> 1;
      while (below > half) below -= count[--m];
      while (below + count[m] <= half) below += count[m++];
      out[y * size + x] = m;
    }
  }
  return out;
}

const curve = v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
const linear = Float32Array.from({ length: 256 }, (_, i) => i / 255 <= .04045 ? i / 255 / 12.92 : ((i / 255 + .055) / 1.055) ** 2.4);
export function toLab(r, g, b) {
  const [R, G, B] = [linear[r], linear[g], linear[b]];
  const x = curve((.4124 * R + .3576 * G + .1805 * B) / .95047), y = curve(.2126 * R + .7152 * G + .0722 * B), z = curve((.0193 * R + .1192 * G + .9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function random(seed) {
  let s = seed >>> 0;
  return () => (s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296;
}
const gap = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const closest = (list, c) => {
  let best = 0, d = Infinity;
  for (let q = 0; q < list.length; q++) { const e = gap(list[q], c); if (e < d) { d = e; best = q; } }
  return best;
};

// Few flat colours. Light and shadow painted on the same colour join it.
function palette(samples, merge) {
  const next = random(2), centres = [samples[0]];
  const near = Float64Array.from(samples, c => gap(c, samples[0]));
  for (let q = 0; q < 15; q++) {
    let pick = 0;
    if (q % 2) near.forEach((d, i) => { if (d > near[pick]) pick = i; });
    else {
      let left = next() * near.reduce((s, v) => s + v, 0);
      while (pick < near.length - 1 && (left -= near[pick]) > 0) pick++;
    }
    centres.push([...samples[pick]]);
    samples.forEach((c, i) => { near[i] = Math.min(near[i], gap(c, samples[pick])); });
  }
  let weight = centres.map(() => 0);
  for (let turn = 0; turn < 20; turn++) {
    const sum = centres.map(() => [0, 0, 0]);
    weight = centres.map(() => 0);
    for (const c of samples) { const q = closest(centres, c); weight[q]++; for (let a = 0; a < 3; a++) sum[q][a] += c[a]; }
    centres.forEach((c, q) => { if (weight[q]) centres[q] = sum[q].map(v => v / weight[q]); });
  }
  while (centres.length > 1) {
    let best = Infinity, x = 0, y = 1;
    for (let i = 0; i < centres.length; i++) for (let j = i + 1; j < centres.length; j++) {
      const d = gap(centres[i], centres[j]);
      if (d < best) { best = d; x = i; y = j; }
    }
    // Colours without texels never stay.
    if (best > merge * merge && weight[x] && weight[y]) break;
    const all = weight[x] + weight[y] || 1;
    centres[x] = centres[x].map((v, a) => (v * weight[x] + centres[y][a] * weight[y]) / all);
    weight[x] += weight[y];
    centres.splice(y, 1);
    weight.splice(y, 1);
  }
  return centres;
}

// Where each texel lies on the resting body, and which way it looks.
export function unwrap({ position, normal, uv, index, lid }, size = ATLAS) {
  const total = size * size, place = new Float32Array(total * 3), facing = new Float32Array(total * 3), covered = new Uint8Array(total);
  let flat = 0, solid = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    const ax = uv[a * 2] * size, ay = uv[a * 2 + 1] * size, bx = uv[b * 2] * size - ax, by = uv[b * 2 + 1] * size - ay, cx = uv[c * 2] * size - ax, cy = uv[c * 2 + 1] * size - ay;
    const area = bx * cy - cx * by, e = [0, 1, 2].map(k => position[b * 3 + k] - position[a * 3 + k]), f = [0, 1, 2].map(k => position[c * 3 + k] - position[a * 3 + k]);
    solid += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2;
    flat += Math.abs(area) / 2;
    if (Math.abs(area) < 1e-9) continue;
    const shut = lid && (lid[a] > .3 || lid[b] > .3 || lid[c] > .3);
    // A hair past the edge, in texels, or a large face would paint over its neighbours.
    const slack = -Math.min(.02, .7 * Math.max(Math.hypot(bx, by), Math.hypot(cx, cy), Math.hypot(bx - cx, by - cy)) / Math.abs(area));
    const x0 = clamp(Math.floor(ax + Math.min(0, bx, cx)) - 1, 0, size - 1), x1 = clamp(Math.ceil(ax + Math.max(0, bx, cx)) + 1, 0, size - 1);
    const y0 = clamp(Math.floor(ay + Math.min(0, by, cy)) - 1, 0, size - 1), y1 = clamp(Math.ceil(ay + Math.max(0, by, cy)) + 1, 0, size - 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5 - ax, py = y + .5 - ay, u = (px * cy - cx * py) / area, v = (bx * py - px * by) / area, w = 1 - u - v;
      if (u < slack || v < slack || w < slack) continue;
      const q = y * size + x;
      for (let k = 0; k < 3; k++) {
        place[q * 3 + k] = position[a * 3 + k] * w + position[b * 3 + k] * u + position[c * 3 + k] * v;
        facing[q * 3 + k] = normal[a * 3 + k] * w + normal[b * 3 + k] * u + normal[c * 3 + k] * v;
      }
      covered[q] = shut ? 0 : 1;
    }
  }
  return { place, facing, covered, scale: Math.sqrt(flat / (solid || 1)) };
}

// Distance in the eye's own shape: 1 at its rim. A painted brow counts as rim.
function eyeRing(eyes, x, y, z) {
  let best = Infinity;
  for (const { at, w, h, n, brow } of eyes) {
    const d = [x - at[0], y - at[1], z - at[2]], out = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
    if (Math.abs(out) > 2.2 * Math.max(w, h)) continue;
    const flat = [d[0] - out * n[0], d[1] - out * n[1], d[2] - out * n[2]], up = flat[1], across = Math.sqrt(Math.max(0, flat[0] ** 2 + flat[2] ** 2));
    best = Math.min(best, brow && up > .5 * h && up < 2.1 * h && across < 1.65 * w ? 1 : Math.hypot(across / w, up / h));
  }
  return best;
}

function components(label, covered, size) {
  const id = new Int32Array(label.length).fill(-1), list = [], queue = new Int32Array(label.length);
  for (let s = 0; s < label.length; s++) {
    if (!covered[s] || id[s] >= 0) continue;
    let head = 0, tail = 0;
    queue[tail++] = s;
    id[s] = list.length;
    while (head < tail) {
      const q = queue[head++], x = q % size;
      for (const n of [x > 0 ? q - 1 : -1, x < size - 1 ? q + 1 : -1, q - size, q + size])
        if (n >= 0 && n < label.length && covered[n] && id[n] < 0 && label[n] === label[s]) { id[n] = list.length; queue[tail++] = n; }
    }
    list.push(queue.slice(0, tail));
  }
  return { id, list };
}

// A speck takes the colour around it. A small island of the unwrap that
// touches no other colour is not a speck.
function joinSpecks(label, covered, face, size, count) {
  const { id, list } = components(label, covered, size);
  list.forEach((texels, k) => {
    if (texels.length >= (face[texels[0]] ? 55 : 340)) return;
    const votes = new Int32Array(count);
    let touching = 0;
    for (const q of texels) {
      const x = q % size, y = (q - x) / size;
      for (let j = Math.max(0, y - 2); j <= Math.min(size - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(size - 1, x + 2); i++) {
        const n = j * size + i;
        if (covered[n] && id[n] !== k && Math.abs(i - x) + Math.abs(j - y) <= 2) { votes[label[n]]++; touching++; }
      }
    }
    if (touching > 6) { const best = votes.indexOf(Math.max(...votes)); for (const q of texels) label[q] = best; }
  });
}

// Lines where a field crosses a level, as chains of points.
export function contours(field, size, level) {
  const links = new Int32Array(size * size * 4).fill(-1), used = [];
  const join = (a, b) => {
    for (const [p, q] of [[a, b], [b, a]]) {
      if (links[p * 2] < 0) { links[p * 2] = q; used.push(p); } else links[p * 2 + 1] = q;
    }
  };
  for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
    const q = y * size + x, a = field[q] > level, b = field[q + 1] > level, c = field[q + size + 1] > level, d = field[q + size] > level;
    if (a === b && b === c && c === d) continue;
    const top = q * 2, left = q * 2 + 1, bottom = (q + size) * 2, right = (q + 1) * 2 + 1, cut = [];
    if (a !== b) cut.push(top);
    if (b !== c) cut.push(right);
    if (c !== d) cut.push(bottom);
    if (d !== a) cut.push(left);
    join(cut[0], cut[1]);
    if (cut.length === 4) join(cut[2], cut[3]);
  }
  const point = e => {
    const q = e >> 1, o = e & 1 ? size : 1, t = (level - field[q]) / (field[q + o] - field[q]), x = q % size, y = (q - x) / size;
    return o === 1 ? [x + t, y] : [x, y + t];
  };
  const seen = new Uint8Array(size * size * 2), out = [];
  const walk = start => {
    if (seen[start]) return;
    const line = [];
    let at = start;
    while (at >= 0 && !seen[at]) {
      seen[at] = 1;
      line.push(point(at));
      const [p, q] = [links[at * 2], links[at * 2 + 1]];
      at = p >= 0 && !seen[p] ? p : q;
    }
    out.push(line);
  };
  for (const e of used) if (links[e * 2 + 1] < 0) walk(e);
  for (const e of used) walk(e);
  return out;
}

function stamp(target, size, channel, [ax, ay], [bx, by], radius) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1, r = radius + 1;
  for (let y = Math.max(0, Math.floor(Math.min(ay, by) - r)); y <= Math.min(size - 1, Math.max(ay, by) + r); y++)
    for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - r)); x <= Math.min(size - 1, Math.max(ax, bx) + r); x++) {
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / l, 0, 1), d = Math.hypot(x - ax - t * dx, y - ay - t * dy), i = (y * size + x) * 4 + channel;
      target[i] = Math.max(target[i], 255 * clamp(radius + .5 - d, 0, 1));
    }
}
// Evenly spaced marks along every line at one distance from the border.
function marks(target, size, channel, field, level, { on, off, radius, allowed }) {
  for (const line of contours(field, size, level)) {
    const length = [0];
    for (let i = 1; i < line.length; i++) length.push(length[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const total = length.at(-1);
    if (total < 4 * (on + off)) continue;
    let k = 0;
    const at = s => {
      while (k > 0 && length[k] > s) k--;
      while (k < length.length - 2 && length[k + 1] < s) k++;
      const t = (s - length[k]) / (length[k + 1] - length[k] || 1);
      return [0, 1].map(a => line[k][a] + (line[k + 1][a] - line[k][a]) * t);
    };
    for (let s = off; s < total - on; s += on + off) {
      const middle = at(s + on / 2);
      if (!allowed(clamp(Math.floor(middle[1]), 0, size - 1) * size + clamp(Math.floor(middle[0]), 0, size - 1))) continue;
      for (let i = 0; i < 4; i++) stamp(target, size, channel, at(s + on * i / 4), at(s + on * (i + 1) / 4), radius);
    }
  }
}

// Loose pieces share no edge in the unwrap. Their borders are found in space:
// where a surface of another colour comes this close.
function bordersInSpace(label, covered, place, facing, size, span, reach) {
  const close = .011 * span, total = covered.length, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let q = 0; q < total; q++) if (covered[q]) for (let a = 0; a < 3; a++) { const v = place[q * 3 + a]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); }
  // Cells by number, with an empty row on every side.
  const grid = step => { const n = [0, 1].map(a => Math.floor((hi[a] - lo[a]) / step) + 3), at = v => v.map((x, a) => Math.floor((x - lo[a]) / step) + 1); return { across: [1, n[0], n[0] * n[1]], id: v => { const [x, y, z] = at(v); return x + n[0] * (y + n[1] * z); } }; };
  const around = ({ across: [x, y, z] }) => { const list = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) list.push(i * x + j * y + k * z); return list; };
  const fine = grid(close), coarse = grid(reach), cells = new Map(), point = q => [place[q * 3], place[q * 3 + 1], place[q * 3 + 2]];
  for (let q = 0; q < total; q++) if (covered[q]) {
    const id = fine.id(point(q));
    let cell = cells.get(id);
    if (!cell) cells.set(id, cell = new Map());
    // One sample for each colour and side of a thin panel.
    const side = [0, 1, 2].reduce((s, a) => s * 3 + Math.round(facing[q * 3 + a]) + 1, 0), key = label[q] * 27 + side;
    if (!cell.has(key)) cell.set(key, q);
  }
  // A pane on a wall never meets it, however close they lie. The sides of the
  // pane do, and they draw its outline.
  const stacked = (p, q) => Math.abs([0, 1, 2].reduce((s, a) => s + facing[p * 3 + a] * facing[q * 3 + a], 0)) > .8;
  const wide = new Map(), near = around(fine), far = around(coarse), meet = (a, b, own, next) => {
    const m = a.map((v, k) => (v + b[k]) / 2), home = coarse.id(m);
    if (!wide.has(home)) wide.set(home, []);
    wide.get(home).push([m[0], m[1], m[2], own, next]);
  };
  // Colours that share a face of one piece are neighbours in its picture.
  for (const step of [1, size]) for (let q = 0; q + step < total; q++) {
    if (!covered[q] || !covered[q + step] || label[q] === label[q + step]) continue;
    const a = point(q), b = point(q + step);
    if (Math.hypot(...b.map((v, k) => v - a[k])) < close) meet(a, b, label[q], label[q + step]);
  }
  for (const [id, cell] of cells) for (const step of near) {
    const next = cells.get(id + step);
    if (next) for (const q of cell.values()) for (const p of next.values()) if (label[p] > label[q]) {
      const a = point(q), b = point(p);
      if (!stacked(p, q) && Math.hypot(...b.map((v, k) => v - a[k])) < close * 1.5) meet(a, b, label[q], label[p]);
    }
  }
  const memo = new Map(), other = label.slice(), distance = new Float32Array(total).fill(1e6);
  for (let q = 0; q < total; q++) if (covered[q]) {
    const own = label[q], id = coarse.id(point(q)), key = id * 256 + own;
    let list = memo.get(key);
    if (!list) memo.set(key, list = far.flatMap(step => (wide.get(id + step) ?? []).filter(b => b[3] === own || b[4] === own)));
    let best = reach * reach;
    const x = place[q * 3], y = place[q * 3 + 1], z = place[q * 3 + 2];
    for (const b of list) {
      const d = (b[0] - x) ** 2 + (b[1] - y) ** 2 + (b[2] - z) ** 2;
      if (d < best) { best = d; other[q] = b[3] === own ? b[4] : b[3]; distance[q] = Math.sqrt(d); }
    }
  }
  return { distance, other };
}

const middle = list => list.sort((a, b) => a - b)[list.length >> 1] ?? 0;

/**
 * @param model position, normal, uv, index and lid of the resting mesh
 * @param image RGBA of the atlas, `size` texels wide, first row at v = 0
 * @param span the length that stands for a person's height
 * @param eyes where eyes are painted: `{at, n, w, h, brow}`
 * @param colours names of the colours of the design, as hex, when they are known
 * @param loose the model is made of separate pieces
 */
export function bakeStyleMaps(model, image, { size = ATLAS, span, eyes = [], colours: known = [], coarse = false, loose = false }) {
  const total = size * size, { place, facing, covered, scale } = unwrap(model, size);
  // Texels beyond the edge of a chart repeat the last clean one.
  const core = new Uint8Array(total);
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
    const q = y * size + x;
    core[q] = covered[q] && covered[q - 1] && covered[q + 1] && covered[q - size] && covered[q + size] ? 1 : 0;
  }
  if (!core.includes(1)) core.set(covered);
  const clean = nearest(core, size).from, channels = [0, 1, 2].map(() => new Uint8Array(total)), light = coarse ? .26 : .42;
  const lookup = new Map();
  for (let q = 0; q < total; q++) {
    const i = Math.max(0, clean[q]) * 4, key = image[i] << 16 | image[i + 1] << 8 | image[i + 2];
    let c = lookup.get(key);
    if (!c) { const [l, a, b] = toLab(image[i], image[i + 1], image[i + 2]); lookup.set(key, c = [l * 2.55, a + 128, b + 128].map(v => clamp(Math.round(v), 0, 255))); }
    for (let k = 0; k < 3; k++) channels[k][q] = c[k];
  }
  const smooth = channels.map(c => loose ? c : median(c, size)), lab = q => [smooth[0][q] / 2.55 * light, smooth[1][q], smooth[2][q]];

  // Eyes and what surrounds them
  const ring = new Float32Array(total).fill(1e6), face = new Uint8Array(total);
  const rim = 1.34, around = rim + .45;
  if (eyes.length) {
    const mid = [0, 1, 2].map(a => eyes.reduce((s, e) => s + e.at[a], 0) / eyes.length), wide = Math.max(...eyes.map(e => Math.hypot(...e.at.map((v, a) => v - mid[a])) + 2.2 * Math.max(e.w, e.h)));
    for (let q = 0; q < total; q++) if (covered[q]) {
      const [x, y, z] = [place[q * 3], place[q * 3 + 1], place[q * 3 + 2]];
      if (Math.hypot(x - mid[0], y - mid[1], z - mid[2]) > wide || facing[q * 3 + 2] < 0) continue;
      face[q] = 1;
      ring[q] = eyeRing(eyes, x, y, z);
    }
  }
  const good = [];
  for (let q = 0; q < total; q++) if (covered[q] && ring[q] >= rim) good.push(q);
  const pick = random(5), samples = Array.from({ length: Math.min(14000, good.length) }, () => lab(good[Math.floor(pick() * good.length)]));
  const merge = loose ? 7 : coarse ? 14.5 : 12.5, colours = [], memo = new Map();
  for (const name of known) {
    const [l, a, b] = toLab(...[1, 3, 5].map(i => parseInt(name.slice(i, i + 2), 16))), c = [l * light, a + 128, b + 128];
    if (colours.every(other => gap(other, c) > 36)) colours.push(c);
  }
  // What the author did not name is found among the texels that fit no name.
  const strange = colours.length ? samples.filter(c => gap(colours[closest(colours, c)], c) > 900) : samples;
  if (!colours.length || strange.length > .015 * samples.length) colours.push(...palette(strange.length ? strange : [[0, 0, 0]], merge));
  let label = new Uint8Array(total);
  for (let q = 0; q < total; q++) {
    const key = smooth[0][q] << 16 | smooth[1][q] << 8 | smooth[2][q];
    let c = memo.get(key);
    if (c === undefined) memo.set(key, c = closest(colours, lab(q)));
    label[q] = c;
  }
  if (eyes.length) {
    // The colours around an eye close over the gap it leaves. Lashes and brows
    // reach further above it, and there is no nose to spare there.
    const open = new Uint8Array(total), low = Math.min(...eyes.map(e => e.at[1])), far = 2.5;
    const parts = [[q => place[q * 3 + 1] >= low, far], [q => place[q * 3 + 1] < low, around]];
    for (let q = 0; q < total; q++) open[q] = covered[q] && ring[q] >= rim ? 1 : 0;
    for (const [here, reach] of parts) {
      const seen = colours.map(() => 0), near = [];
      for (let q = 0; q < total; q++) if (open[q] && ring[q] < reach && here(q)) { near.push(q); seen[label[q]]++; }
      for (const q of near) if (seen[label[q]] < .2 * near.length) open[q] = 0;
    }
    const { from } = nearest(open, size), before = label.slice();
    for (let q = 0; q < total; q++) if (covered[q] && !open[q] && from[q] >= 0) label[q] = before[from[q]];
  }
  if (!loose) {
    // Neighbours vote, gently on the face, so borders come out smooth.
    const best = [0, 1].map(() => new Float32Array(total).fill(-1)), voted = [0, 1].map(() => new Uint8Array(total));
    for (let c = 0; c < colours.length; c++) {
      const own = Float32Array.from(label, (v, q) => v === c && covered[q] ? 1 : 0);
      [4.4, 3].forEach((sigma, k) => {
        if (k && !eyes.length) return;
        const soft = blur(own, size, sigma);
        for (let q = 0; q < total; q++) if (soft[q] > best[k][q]) { best[k][q] = soft[q]; voted[k][q] = c; }
      });
    }
    label = Uint8Array.from(label, (_, q) => voted[face[q]][q]);
    for (let turn = 0; turn < 2; turn++) joinSpecks(label, covered, face, size, colours.length);
  }

  // The colour of each area is the median of what was painted there
  const area = colours.map(() => 0), values = colours.map(() => [[], [], []]), every = Math.max(1, Math.floor(good.length / 60000));
  for (let q = 0; q < total; q++) if (covered[q]) area[label[q]]++;
  for (let g = 0; g < good.length; g += every) { const q = good[g], i = Math.max(0, clean[q]) * 4; for (let k = 0; k < 3; k++) values[label[q]][k].push(image[i + k]); }
  const paint = values.map(v => v.map(middle));

  // Borders between colours
  const unit = scale * span / 1.2; // texels in one metre of a 1.2 m person
  let distance, other;
  if (loose) {
    ({ distance, other } = bordersInSpace(label, covered, place, facing, size, span, .055 * span / 1.2));
    for (let q = 0; q < total; q++) distance[q] *= scale;
  } else {
    const inner = new Uint8Array(total), edge = new Uint8Array(total), beside = label.slice();
    for (let y = 2; y < size - 2; y++) for (let x = 2; x < size - 2; x++) {
      const q = y * size + x;
      inner[q] = covered[q] && covered[q - 1] && covered[q + 1] && covered[q - 2] && covered[q + 2] && covered[q - size] && covered[q + size] && covered[q - 2 * size] && covered[q + 2 * size]
        && covered[q - size - 1] && covered[q - size + 1] && covered[q + size - 1] && covered[q + size + 1] ? 1 : 0;
    }
    for (const step of [1, size]) for (let q = 0; q + step < total; q++)
      if (inner[q] && inner[q + step] && label[q] !== label[q + step]) { edge[q] = 1; beside[q] = label[q + step]; }
    const found = nearest(edge, size);
    distance = found.distance;
    other = label.slice();
    for (let q = 0; q < total; q++) if (found.from[q] >= 0) { const e = found.from[q]; other[q] = label[q] === label[e] ? beside[e] : label[e]; }
  }
  const outside = nearest(covered.map(v => v ? 0 : 1), size).distance, fill = nearest(covered, size).from;
  const above = q => area[label[q]] < area[other[q]] ? 1 : 0;
  const flat = new Uint8Array(total * 4), detail = new Uint8Array(total * 4), field = Float32Array.from(distance, (v, q) => covered[q] ? v : 0);
  const deep = q => outside[q] > 5 && !face[q];
  marks(detail, size, 0, field, .016 * unit, { on: .026 * unit, off: .017 * unit, radius: Math.max(.75, .0038 * unit), allowed: q => deep(q) && above(q) });
  marks(detail, size, 1, field, .020 * unit, { on: .001 * unit, off: .062 * unit, radius: Math.max(.75, .0085 * unit), allowed: deep });
  for (let q = 0; q < total; q++) {
    const s = Math.max(0, fill[q]), c = paint[label[s]], i = q * 4;
    flat[i] = c[0]; flat[i + 1] = c[1]; flat[i + 2] = c[2]; flat[i + 3] = 255;
    detail[i + 2] = above(s) ? 255 : 0;
    detail[i + 3] = 255 * Math.min(1, distance[s] / (.055 * unit));
  }

  const hex = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const skin = [[], [], []], iris = [];
  for (let q = 0; q < total; q++) if (face[q] && covered[q]) {
    const x = place[q * 3], y = place[q * 3 + 1], r = eyeRing(eyes, x, y, place[q * 3 + 2]), i = Math.max(0, clean[q]) * 4;
    // The skin beside and below: above there may be hair or a hat.
    if (r > rim && r < around + .3 && eyes.every(e => y < e.at[1])) paint[label[q]].forEach((v, k) => skin[k].push(v));
    else if (r > .3 && r < .6) iris.push([image[i], image[i + 1], image[i + 2]]);
  }
  const strong = iris.map(c => [Math.max(...c) - Math.min(...c), c]).sort((a, b) => b[0] - a[0]).slice(0, Math.ceil(iris.length * .25)).map(v => v[1]);
  const features = { skin: skin[0].length ? hex(skin.map(middle)) : '#c08e72', iris: strong.length ? hex([0, 1, 2].map(k => middle(strong.map(c => c[k])))) : '#4a3322' };
  return { size, flat, detail, colours: paint.map(hex), ...features };
}

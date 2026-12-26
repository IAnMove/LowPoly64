// Real replies often hold a stroke or two that the drawing rules refuse. A newly
// asked object keeps all the others, instead of paying for a second reply.
import { checkData } from '../objects/template-source.js';

const FIELDS = ['name', 'palette', 'anchors', 'draw'];
const PADS = /^(\s*[a-zA-Z][\w-]*\*?\s+\S+\s+(?:pad|padxz|padyz)\s+-?[\d.]+,)-(?=[\d.])/;

const ALIAS = { cuboid: 'box', cube: 'box', caja: 'box', cubo: 'box', sphere: 'ball', bola: 'ball', esfera: 'ball', cylinder: 'cyl', cylindro: 'cyl', cilindro: 'cyl', cono: 'cone', torus: 'ring', hoop: 'ring', anillo: 'ring', tube: 'path' };
const numbers = word => (word ?? '').split(',').map(Number);
const all = list => list.length > 0 && list.every(Number.isFinite);
const SOLIDS = new Set(['box', 'ball', 'cyl', 'cone', 'ring', 'path', 'pad', 'padxz', 'padyz', 'Y', 'Z', 'B', ...Object.keys(ALIAS)]);

// "trunk w Y 0,0,0,20 0,40,0,14": one measure is a round slice, and nine are too many.
function shaped(row) {
  const [main, ...marks] = row.split('|');
  let words = main.trim().split(/\s+/);
  if (SOLIDS.has(words[1]) && words[2]?.length === 1 && !SOLIDS.has(words[2])) words.splice(1, 2, words[2], words[1]);
  if (Object.hasOwn(ALIAS, words[2])) words[2] = ALIAS[words[2]];
  if (/^(box|ball|cyl|cone|ring)$/.test(words[2]) && all(numbers(words[4])) && numbers(words[4]).some(Boolean)) words[4] = numbers(words[4]).map(n => Math.max(1, Math.abs(n))).join(',');
  // "path 0,50,10 0,20,10 4": the thickness is at the end, once for all.
  if (words[2] === 'path' && all(numbers(words.at(-1))) && numbers(words.at(-1)).length === 1 && words.slice(3, -1).every(word => numbers(word).length === 3)) words = [...words.slice(0, 3), ...words.slice(3, -1).map(word => word + ',' + words.at(-1))];
  if (/^pad(xz|yz)?$/.test(words[2])) {
    const outline = words.slice(4).filter(word => numbers(word).length === 2);
    words = [...words.slice(0, 3), numbers(words[3]).length === 1 ? words[3] + ',4' : words[3], ...outline.filter((word, i) => word !== outline[i - 1] && (i < outline.length - 1 || word !== outline[0]))];
  }
  // A round body that lies down: its slices advance along x or towards the viewer.
  if (words[2] === 'Y') {
    const rows = words.slice(3).map(numbers), still = k => rows.every(n => n[k] === rows[0][k]), moves = k => rows.every((n, i) => !i || n[k] !== rows[i - 1][k]);
    if (rows.length > 1 && rows.every(n => n.length === 5 && all(n)) && still(1)) {
      if (moves(2)) words[2] = 'Z';
      else if (moves(0)) words = [...words.slice(0, 2), 'path', ...rows.map(([x, y, z, w, d]) => [x, y, z, Math.round((w + d) / 2)].join(','))];
    }
  }
  if (/^[YZB]$/.test(words[2])) {
    const rows = words.slice(3).map(word => word.split(',')), rising = rows.every((n, i) => !i || +n[1] > +rows[i - 1][1]);
    const slices = rows.map(n => {
      return n.length === 4 ? [...n, n[3]].join(',') : n.length === 3 && words[2] === 'Y' && rising ? [n[0], n[1], 0, n[2], n[2]].join(',') : n.join(',');
    });
    words = [...words.slice(0, 3), ...slices.length > 8 ? Array.from({ length: 8 }, (_, i) => slices[Math.round(i * (slices.length - 1) / 7)]) : slices];
  }
  // Only the first repetition counts: the second one would draw over its copies.
  const twice = marks.findIndex(mark => /^\s*(row|grid|orbit)\b/.test(mark));
  return [words.join(' '), ...marks.filter((mark, i) => i <= twice || !/^\s*(row|grid|orbit)\b/.test(mark)).map(steps)].filter(Boolean).join(' |');
}

// "grid 3,2 22,20,0": one step for both ways. "grid 3,3 0,0,-34 0,0,34": twice the same way.
function steps(mark) {
  const [kind, count, ...rest] = mark.trim().split(/\s+/);
  if (kind === 'row' && rest.length && all(numbers(rest[0])) && !numbers(rest[0]).some(Boolean)) return '';
  if (kind !== 'grid') return mark;
  const [n, m] = numbers(count);
  let [across = [0, 0, 0], down = [0, 0, 0]] = rest.map(numbers);
  if (!(n >= 1 && m >= 1) || ![across, down].every(step => step.length === 3 && all(step))) return mark;
  const some = step => step.some(Boolean), split = step => {
    const ways = [0, 1, 2].filter(k => step[k]);
    return ways.length > 1 ? [step.map((v, k) => k === ways[0] ? v : 0), step.map((v, k) => k === ways[0] ? 0 : v)] : undefined;
  };
  if (n > 1 && m > 1 && !(some(across) && some(down))) {
    const both = split(some(across) ? across : down);
    if (!both) return `row ${some(across) ? n : m},${some(across) ? across : down}`;
    [across, down] = both;
  }
  if (n > 1 && !some(across) && some(down)) [across, down] = [down, across];
  if (m > 1 && !some(down) && some(across)) [across, down] = [down, across];
  // A crown of battlements: the other way of the same floor.
  if (n > 1 && m > 1 && some(across) && some(down) && ['0,1', '1,2', '0,2'].every(pair => { const [a, b] = numbers(pair); return !(across[a] * down[b] - across[b] * down[a]); })) down = across[1] ? [Math.abs(across[1]), 0, 0] : [-across[2], 0, across[0]];
  return `grid ${n},${m} ${across} ${down}`;
}

// Letters that the palette forgot: glass for a window, a middle grey for the rest.
function forgotten(palette, draw) {
  const found = Object.create(null);
  for (const row of draw) {
    const [id, letter] = row.trim().split(/\s+/);
    if (/^[a-zA-Z]$/.test(letter ?? '') && !Object.hasOwn(palette, letter)) found[letter] ??= /^(win|vent|glass|crist|pane)/i.test(id) ? '#7FB2CC glass' : '#8C8F94 paint';
  }
  return { ...palette, ...found };
}

// Slips with one possible meaning: "*knob", "base * s", "tuft*g", "key*2", "x=40,y=14" and a slab of negative depth.
const tidy = row => shaped(row.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\s*\*\s*([a-zA-Z][\w-]*)(?=\s)/, '$1*').replace(/^(\s*[a-zA-Z][\w-]*)\s+\*(?=\s)/, '$1*').replace(/^(\s*[a-zA-Z][\w-]*)\*(?=[a-zA-Z]\s+[a-zA-Z]\s+[a-zA-Z])/, '$1-').replace(/^(\s*[a-zA-Z][\w-]*)\*(?=[a-zA-Z]\s)/, '$1* ').replace(/^(\s*[a-zA-Z][\w-]*)\*(?=\d+\s)/, '$1-')
  .replace(/([\s,])[xyz]=(?=[-+.\d])/g, '$1').replace(PADS, '$1'));

// "0,48,±27" is one part on each side.
const sides = row => row.includes('±') ? [row.replaceAll('±', ''), row.replaceAll('±', '-').replace(/^(\s*[a-zA-Z][\w-]*)/, '$1-b')] : [row];

// "goteo c ball 30,40,0 9,9,9 | orbit 12,y,goteo": what goes round itself goes round the thing it touches.
function wheels(draw) {
  const solids = draw.map(row => {
    const [id, , shape, at, size] = row.split('|', 1)[0].trim().split(/\s+/), p = at?.split(',').map(Number), s = size?.split(',').map(Number);
    return /^(box|ball|cyl|cone|ring)$/.test(shape) && p?.length === 3 && s?.length === 3 && [...p, ...s].every(Number.isFinite) ? { id: id.replaceAll('*', ''), p, s } : { id: id?.replaceAll('*', '') };
  });
  return draw.map((row, i) => row.replace(/\|\s*orbit\s+(\d+)\s*,\s*([xyz])\s*(?:,\s*([\w-]+))?[^|]*/, (all, n, axis, centre) => {
    const own = solids[i], k = 'xyz'.indexOf(axis), flat = [0, 1, 2].filter(a => a !== k);
    if (!own.p || (centre && solids.slice(0, i).some(({ id }) => id === centre))) return all;
    // The nearest round it: a spoke starts at the middle of its wheel, a cherry is at the edge of its cake.
    const away = ({ p, s }) => {
      const far = Math.hypot(...flat.map(a => own.p[a] - p[a])), edge = Math.max(...flat.map(a => s[a])) / 2;
      return far < 1 ? 0 : Math.abs(far - edge) + Math.max(0, Math.abs(own.p[k] - p[k]) - s[k] / 2);
    };
    const round = solids.slice(0, i).filter(other => other.p && other.id !== own.id).sort((a, b) => away(a) - away(b))[0];
    return round ? `| orbit ${n},${axis},${round.id} ` : '';
  }).trimEnd());
}

// "spokes m box -40,22,0 2,30,2 | orbit 8,z,hub" with the bar centred on its hub: every copy would fall on another one.
// Each copy is half of the bar, from the hub to the rim.
function spokes(draw) {
  const centres = new Map();
  return draw.map(row => {
    const [main, ...marks] = row.split('|'), words = main.trim().split(/\s+/), numbers = text => text?.split(',').map(Number) ?? [], at = numbers(words[3]), size = numbers(words[4]);
    const known = at.length === 3 && at.every(Number.isFinite);
    if (known) centres.set(words[0].replaceAll('*', ''), at);
    const [, count, axis, name] = marks.map(mark => mark.match(/^\s*orbit\s+(\d+)\s*,\s*([xyz])\s*,\s*([\w-]+)/)).find(Boolean) ?? [], hub = centres.get(name);
    if (!known || !hub || hub === at || !/^(box|cyl)$/.test(words[2]) || size.length !== 3 || !size.every(v => v > 0) || words[5] || count % 2) return row;
    const k = 'xyz'.indexOf(axis), flat = [0, 1, 2].filter(a => a !== k), long = flat.sort((a, b) => size[b] - size[a])[0];
    if (flat.some(a => Math.abs(at[a] - hub[a]) > 0.5) || size[long] < size[flat[1]] * 3) return row;
    const half = size.map((v, a) => a === long ? v / 2 : v), place = at.map((v, a) => a === long ? v + size[long] / 4 : v);
    return [[...words.slice(0, 3), place.join(','), half.join(',')].join(' ') + ' ', ...marks].join('|');
  });
}

// Two parts called the same: the second one gets a name of its own.
function named(draw) {
  const seen = new Set();
  return draw.map(row => row.replace(/^\s*([a-zA-Z][\w-]*)/, id => {
    let own = id;
    for (let n = 0; seen.has(own); n++) own = id + 'bcdefghijk'[n % 10].repeat(1 + Math.floor(n / 10));
    seen.add(own);
    return own;
  }));
}

// The outline of a big part crosses itself: its silhouette is better than a hole.
function silhouette(row) {
  const [main, ...marks] = row.split('|'), words = main.trim().split(/\s+/), start = /^pad(xz|yz)?$/.test(words[2]) ? 4 : Infinity;
  const points = words.slice(start).map(word => word.split(',').map(Number));
  if (points.length < 5 || points.some(p => p.length !== 2 || !p.every(Number.isFinite))) return;
  const wide = axis => Math.max(...points.map(p => p[axis])) - Math.min(...points.map(p => p[axis]));
  if (Math.max(wide(0), wide(1)) < 45) return;
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = list => list.reduce((line, p) => {
    while (line.length > 1 && (line.at(-1)[0] - line.at(-2)[0]) * (p[1] - line.at(-2)[1]) <= (line.at(-1)[1] - line.at(-2)[1]) * (p[0] - line.at(-2)[0])) line.pop();
    return [...line, p];
  }, []).slice(0, -1);
  const outline = [...half(points), ...half([...points].reverse())];
  return outline.length > 2 && outline.length < points.length ? [[...words.slice(0, 4), ...outline.map(p => p.join(','))].join(' '), ...marks].join(' |') : undefined;
}

// The reader of strokes gives a row; the assembly that follows, the name of a part.
function refused(draw, error) {
  if (error?.code === 'INVALID_DRAWING') return Number(error.path?.match(/^\/draw\/(\d+)$/)?.[1] ?? -1);
  const part = error?.cause?.details?.[0]?.part;
  return part ? draw.findIndex(row => row.trim().split(/[\s*]/, 1)[0] === part) : -1;
}

// Tries the reply without what `build` refuses. Gives up when a quarter would be lost.
export function mendDrawing(value, build) {
  if (!Array.isArray(value?.draw) || value.draw.length > 96) return;
  const rows = value.draw.filter(row => typeof row === 'string');
  if (!rows.length) return;
  checkData(value);
  const draw = spokes(named(wheels(rows.flatMap(sides).map(tidy)))), most = Math.max(1, Math.floor(draw.length / 4));
  const input = Object.fromEntries(FIELDS.filter(key => key in value).map(key => [key, value[key]]));
  if (input.palette && typeof input.palette === 'object') input.palette = forgotten(input.palette, draw);
  for (let lost = 0, step = 0; step < 32; step++) {
    try { return build({ ...input, draw }); }
    catch (error) {
      const row = refused(draw, error);
      if (!draw[row]) return;
      const marks = draw[row].split('|'), simple = silhouette(draw[row]);
      // Copies in the same place are one part.
      const single = /se solapan/.test(error.message) && marks.filter(mark => !/^\s*(row|orbit)\b/.test(mark)).join('|');
      const alone = single && (single === draw[row] ? single.replace(/^(\s*[\w-]+)\*/, '$1') : single);
      if (alone && alone !== draw[row]) { draw[row] = alone; continue; }
      if (Number.isInteger(error.paintIndex) && marks.length > error.paintIndex + 1) { marks.splice(error.paintIndex + 1, 1); draw[row] = marks.join('|').trimEnd(); }
      else if (simple) draw[row] = simple;
      else if (++lost > most) return;
      else draw.splice(row, 1);
    }
  }
}

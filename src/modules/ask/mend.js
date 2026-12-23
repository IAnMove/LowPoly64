// Real replies often hold a stroke or two that the drawing rules refuse. A newly
// asked object keeps all the others, instead of paying for a second reply.
import { checkData } from '../objects/template-source.js';

const FIELDS = ['name', 'palette', 'anchors', 'draw'];
const PADS = /^(\s*[a-zA-Z][\w-]*\*?\s+\S+\s+(?:pad|padxz|padyz)\s+-?[\d.]+,)-(?=[\d.])/;

const ALIAS = { cuboid: 'box', cube: 'box', sphere: 'ball', cylinder: 'cyl', torus: 'ring' };
const SOLIDS = new Set(['box', 'ball', 'cyl', 'cone', 'ring', 'path', 'pad', 'padxz', 'padyz', 'Y', 'Z', 'B', ...Object.keys(ALIAS)]);

// "trunk w Y 0,0,0,20 0,40,0,14": one measure is a round slice, and nine are too many.
function shaped(row) {
  const [main, ...marks] = row.split('|');
  let words = main.trim().split(/\s+/);
  if (SOLIDS.has(words[1]) && words[2]?.length === 1 && !SOLIDS.has(words[2])) words.splice(1, 2, words[2], words[1]);
  if (Object.hasOwn(ALIAS, words[2])) words[2] = ALIAS[words[2]];
  if (/^[YZB]$/.test(words[2])) {
    const rows = words.slice(3).map(word => word.split(',')), rising = rows.every((n, i) => !i || +n[1] > +rows[i - 1][1]);
    const slices = rows.map(n => {
      return n.length === 4 ? [...n, n[3]].join(',') : n.length === 3 && words[2] === 'Y' && rising ? [n[0], n[1], 0, n[2], n[2]].join(',') : n.join(',');
    });
    words = [...words.slice(0, 3), ...slices.length > 8 ? Array.from({ length: 8 }, (_, i) => slices[Math.round(i * (slices.length - 1) / 7)]) : slices];
  }
  return [words.join(' '), ...marks].join(' |');
}

// Slips with one possible meaning: "*knob", "base * s", "tuft*g", "key*2", "x=40,y=14" and a slab of negative depth.
const tidy = row => shaped(row.replace(/^\s*\*\s*([a-zA-Z][\w-]*)(?=\s)/, '$1*').replace(/^(\s*[a-zA-Z][\w-]*)\s+\*(?=\s)/, '$1*').replace(/^(\s*[a-zA-Z][\w-]*)\*(?=[a-zA-Z]\s+[a-zA-Z]\s+[a-zA-Z])/, '$1-').replace(/^(\s*[a-zA-Z][\w-]*)\*(?=[a-zA-Z]\s)/, '$1* ').replace(/^(\s*[a-zA-Z][\w-]*)\*(?=\d+\s)/, '$1-')
  .replace(/([\s,])[xyz]=(?=[-+.\d])/g, '$1').replace(PADS, '$1'));

// "0,48,±27" is one part on each side.
const sides = row => row.includes('±') ? [row.replaceAll('±', ''), row.replaceAll('±', '-').replace(/^(\s*[a-zA-Z][\w-]*)/, '$1-b')] : [row];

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
  if (!Array.isArray(value?.draw) || !value.draw.length || value.draw.length > 96 || value.draw.some(row => typeof row !== 'string')) return;
  checkData(value);
  const draw = value.draw.flatMap(sides).map(tidy), most = Math.floor(draw.length / 4);
  const input = Object.fromEntries(FIELDS.filter(key => key in value).map(key => [key, value[key]]));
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

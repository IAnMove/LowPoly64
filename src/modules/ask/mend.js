// Real replies often hold a stroke or two that the drawing rules refuse. A newly
// asked object keeps all the others, instead of paying for a second reply.
import { checkData } from '../objects/template-source.js';

const FIELDS = ['name', 'palette', 'anchors', 'draw'];
const PADS = /^(\s*[a-zA-Z][\w-]*\*?\s+\S+\s+(?:pad|padxz|padyz)\s+-?[\d.]+,)-(?=[\d.])/;

// Slips with one possible meaning: "*knob", "x=40,y=14" and a slab of negative depth.
const tidy = row => row.replace(/^\s*\*\s*([a-zA-Z][\w-]*)(?=\s)/, '$1*').replace(/([\s,])[xyz]=(?=[-+.\d])/g, '$1').replace(PADS, '$1');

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
  const draw = value.draw.map(tidy), most = Math.floor(draw.length / 4);
  const input = Object.fromEntries(FIELDS.filter(key => key in value).map(key => [key, value[key]]));
  for (let lost = 0, step = 0; step < 24; step++) {
    try { return build({ ...input, draw }); }
    catch (error) {
      const row = refused(draw, error);
      if (!draw[row]) return;
      const marks = draw[row].split('|');
      if (Number.isInteger(error.paintIndex) && marks.length > error.paintIndex + 1) { marks.splice(error.paintIndex + 1, 1); draw[row] = marks.join('|').trimEnd(); }
      else if (++lost > most) return;
      else draw.splice(row, 1);
    }
  }
}

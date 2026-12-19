// Tileable linear maps. The fixed grid is independent of model-supplied
// dimensions and shared by every piece of the same material. No external
// images, unbounded allocations, randomness or renderer are needed.
import { gameSurface } from './game-surface.js';

const side = 128;
const wrap = (i) => i & (side - 1);
const offset = (x, y) => wrap(y) * side + wrap(x);
const byte = (x) => Math.round(255 * Math.max(0, Math.min(1, x)));
const tau = Math.PI * 2;

function noise(x, y, seed) {
  let k = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ seed;
  k = Math.imul(k ^ (k >>> 16), 0x7feb352d);
  return ((k ^ (k >>> 15)) >>> 0) / 4294967296 - .5;
}

// Wrap each octave independently, including its interpolation neighbours.
function mottling(x, y, size) {
  const count = side / size, u = x / size, v = y / size;
  const i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
  const a = fx * fx * (3 - 2 * fx), b = fy * fy * (3 - 2 * fy);
  const next = (i + 1) % count, above = (j + 1) % count;
  return ((1 - a) * noise(i, j, size) + a * noise(next, j, size)) * (1 - b) +
    ((1 - a) * noise(i, above, size) + a * noise(next, above, size)) * b;
}

function grain(kind, x, y, fine, medium, broad) {
  const u = x * tau / side, v = y * tau / side;
  switch (kind) {
    case 'metal': {
      const brush = noise(x >> 4, y, 35) * .22 + noise(0, y, 16) * .26;
      const score = Math.abs(Math.sin(v * 3 - u * 2 + Math.sin(u))) < .059 && medium > .09;
      return brush + .22 * fine + .17 * broad - (score ? .74 : 0);
    }
    case 'cloth':
      return .34 * Math.sin(32 * u) * Math.cos(32 * v) + .21 * Math.sin(16 * (u + v)) + .15 * fine;
    case 'leather':
      return .34 * fine + .62 * medium + .28 * broad - .36 * Math.exp(-Math.abs(medium) * 32);
    case 'stone': return fine * .49 + medium * .84 + broad * 1.08 - (fine > .4 ? .35 : 0);
    case 'wood':
      return .41 * Math.sin(19 * v + Math.sin(3 * u) + 2.6 * broad) + medium * .28 + fine * .2;
    case 'fur': return .62 * noise(wrap(x + Math.round(2 * Math.sin(2 * v + u))), y >> 4, 17) + .35 * medium;
    case 'leaf': return .24 * Math.sin(15 * v + 5 * Math.abs(Math.sin(u))) + .2 * fine;
    case 'rubber': return .24 * Math.sin(32 * (u - v)) + .36 * fine + medium * .28;
    case 'paint': return fine * .29 + medium * .28 + broad * .24;
    default: return fine * .46 + medium * .21;
  }
}

export function gameRelief(kind, artwork) {
  if (!gameSurface('ps3', kind)?.normalScale) return;
  const heights = new Float32Array(side * side);
  const normal = new Uint8Array(4 * side * side);
  const orm = new Uint8Array(normal.length);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const fine = noise(x, y, 77), medium = mottling(x, y, 4), broad = mottling(x, y, 16);
    const i = offset(x, y), h = grain(kind, x, y, fine, medium, broad);
    heights[i] = h;
    const pit = Math.max(0, -h);
    orm[4 * i] = byte(1 - .25 * pit);
    orm[4 * i + 1] = byte((kind === 'metal' ? .66 : .84) + .25 * broad + .14 * fine + .24 * pit);
    orm[4 * i + 2] = byte(1 - (kind === 'metal' ? .52 : .18) * pit);
    orm[4 * i + 3] = 255;
  }
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const dx = heights[offset(x - 1, y)] - heights[offset(x + 1, y)];
    const dy = heights[offset(x, y - 1)] - heights[offset(x, y + 1)];
    const inv = .5 / Math.hypot(dx, dy, 1);
    const i = 4 * offset(x, y);
    normal[i] = byte(.5 + dx * inv);
    normal[i + 1] = byte(.5 + dy * inv);
    normal[i + 2] = byte(.5 + inv);
    normal[i + 3] = 255;
  }
  const tile = { width: side, height: side, normal, orm };
  if (!artwork) return tile;
  return embossed(tile, artwork);
}

// Bake a shallow bevel into painted lines. Sample the final base map so
// the edge still lines up after a custom UV layout or reopening a project.
// Unlike the repeating grain, opposite borders of a decal must never meet.
function embossed(tile, {width, height, data}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1 ||
      width>960 || height>640 || data?.length!==4*width*height) return tile;
  const normal = new Uint8Array(data.length), orm = new Uint8Array(data.length);
  const luminance = new Float32Array(width*height);
  for (let i=0;i<luminance.length;i++) {
    luminance[i] = (data[i*4]*.28+data[i*4+1]*.6+data[i*4+2]*.12)/255;
  }
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const p=y*width+x, t=4*p;
    const k=4*offset(Math.floor(side*x/width), Math.floor(side*y/height));
    const a=luminance[x ? p-1 : p], b=luminance[x<width-1 ? p+1 : p];
    const c=luminance[y ? p-width : p], d=luminance[y<height-1 ? p+width : p];
    const dx=(tile.normal[k]/127.5-1)*.62+1.75*(a-b);
    const dy=(tile.normal[k+1]/127.5-1)*.62+1.75*(c-d);
    const s=.5/Math.hypot(dx,dy,1);
    normal[t]=byte(.5+dx*s);
    normal[t+1]=byte(.5+dy*s);
    normal[t+2]=byte(.5+s);
    normal[t+3]=255;
    const pit=Math.min(.48,Math.max(0,(a+b+c+d)*.25-luminance[p]));
    orm[t]=Math.round(tile.orm[k]*(1-pit*.73));
    orm[t+1]=Math.min(255,Math.round(tile.orm[k+1]+pit*64));
    orm[t+2]=tile.orm[k+2];
    orm[t+3]=255;
  }
  return {width,height,normal,orm};
}

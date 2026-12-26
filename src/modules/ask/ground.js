// The floor of a sculpted place, and its walls: relief, shine and colour worked out here,
// so that the ground is as fine as what stands on it. No pictures are downloaded.
import { Glb, jpg } from '../characters/bake/gltf.js';

export const TILE = 4; // metres that a picture covers before it repeats
const { floor, abs, min, max, sin, cos, PI, hypot } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const linear = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const wrap = (v, n) => ((v % n) + n) % n;
const dice = (x, y, s = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s + 11, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Smooth noise that repeats every `n` cells.
function noise(x, y, n, s = 0) {
  const i = floor(x), j = floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), i0 = wrap(i, n), i1 = wrap(i + 1, n), j0 = wrap(j, n), j1 = wrap(j + 1, n);
  return (dice(i0, j0, s) * (1 - a) + dice(i1, j0, s) * a) * (1 - b) + (dice(i0, j1, s) * (1 - a) + dice(i1, j1, s) * a) * b;
}
const cloud = (x, y, n, turns, s = 0) => { let all = 0, share = 0.5, sum = 0; for (let k = 0; k < turns; k++) { all += share * noise(x * n, y * n, n, s + k); sum += share; share *= 0.5; n *= 2; } return all / sum; };
// Distance to the nearest scattered point and to the next one, and which point it is.
function cells(x, y, n, s = 0) {
  x *= n; y *= n;
  const i = floor(x), j = floor(y);
  let one = 9, two = 9, id = 0;
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
    const p = wrap(i + a, n), q = wrap(j + b, n), d = hypot(i + a + dice(p, q, s) - x, j + b + dice(p, q, s + 1) - y);
    if (d < one) { two = one; one = d; id = dice(p, q, s + 2); } else if (d < two) two = d;
  }
  return [one, two, id];
}

// Each kind: height in metres, tone (1 is its own colour), share of the second colour and roughness.
// `u` and `v` go from 0 to 1 over TILE metres.
const slab = (a, b, w, d, edge) => soft(0, edge, min(a * w, (1 - a) * w, b * d, (1 - b) * d));
const KINDS = {
  sand: { colour: '#D9B27A', other: '#B98B58', at(u, v) {
    const bend = cloud(u, v, 3, 3), wave = sin(2 * PI * (v * 14 + bend * 3.2)), calm = 0.35 + 0.65 * soft(0.35, 0.6, cloud(u, v, 2, 2, 9)), grain = dice(floor(u * 1024), floor(v * 1024), 4);
    return [0.011 * calm * wave + 0.03 * bend + 0.0012 * grain, 0.93 + 0.08 * calm * wave + 0.07 * (grain - 0.5), 0.55 * soft(0.45, 0.75, cloud(u, v, 5, 3, 20)), 0.96];
  } },
  snow: { colour: '#DEE8F3', other: '#AFC6E0', at(u, v) {
    const big = cloud(u, v, 3, 4), fine = cloud(u, v, 48, 2, 7), spark = dice(floor(u * 1024), floor(v * 1024), 5) > 0.996 ? 1 : 0;
    return [0.09 * big + 0.006 * fine, 0.98 + 0.03 * fine, 0.6 * soft(0.62, 0.3, big), 0.86 - 0.5 * spark];
  } },
  ice: { colour: '#8DBBD2', other: '#F6FBFF', at(u, v) {
    const [a, b] = cells(u + 0.05 * cloud(u, v, 6, 3), v + 0.05 * cloud(u, v, 6, 3, 5), 5, 3), crack = 1 - soft(0, 0.035, b - a), veil = cloud(u, v, 4, 4, 12);
    return [0.004 * veil - 0.004 * crack, 0.86 + 0.2 * veil, clamp(0.75 * crack + 0.5 * soft(0.5, 0.8, veil)), 0.1 + 0.3 * crack + 0.2 * soft(0.5, 0.8, veil)];
  } },
  concrete: { colour: '#9A9894', other: '#6F6D6B', at(u, v) {
    const big = cloud(u, v, 4, 5), grain = cloud(u, v, 128, 2, 3), [a, b] = cells(u + 0.12 * cloud(u, v, 5, 4), v + 0.12 * cloud(u, v, 5, 4, 5), 2, 6), crack = (1 - soft(0, 0.02, b - a)) * soft(0.5, 0.6, cloud(u, v, 3, 2, 33)), chip = soft(0.68, 0.74, cloud(u, v, 26, 2, 12));
    return [0.05 * big + 0.004 * grain - 0.01 * crack - 0.006 * chip, 0.84 + 0.24 * big + 0.16 * (grain - 0.5) - 0.35 * crack - 0.1 * chip, 0.6 * soft(0.5, 0.75, cloud(u, v, 6, 4, 17)), 0.94];
  } },
  rock: { colour: '#6E675F', other: '#4A4642', at(u, v) {
    const [a, b, id] = cells(u + 0.06 * cloud(u, v, 5, 3), v + 0.06 * cloud(u, v, 5, 3, 4), 6, 8), big = cloud(u, v, 4, 5, 2), seam = 1 - soft(0, 0.12, b - a);
    return [0.12 * big + 0.06 * id - 0.05 * seam, 0.72 + 0.35 * big + 0.12 * (id - 0.5) - 0.22 * seam, soft(0.45, 0.7, cloud(u, v, 7, 4, 30)), 0.92];
  } },
  paving: { colour: '#A9A49B', other: '#7C766E', at(u, v) {
    const rows = 8, r = floor(v * rows), across = wrap(u * 6 + (r % 2) * 0.5, 6), c = floor(across), id = dice(c, wrap(r, rows), 2), face = slab(across - c, v * rows - r, TILE / 6, TILE / rows, 0.045), wear = cloud(u, v, 24, 3, 6);
    return [0.02 * face + 0.004 * id + 0.004 * wear, (0.5 + 0.5 * face) * (0.86 + 0.24 * id) * (0.88 + 0.22 * wear), 0.5 * soft(0.55, 0.8, cloud(u, v, 5, 3, 8)), 0.9 - 0.12 * face];
  } },
  tile: { colour: '#D3CABB', other: '#565A66', at(u, v) {
    const n = 8, c = floor(u * n), r = floor(v * n), id = dice(c, r, 2), face = slab(u * n - c, v * n - r, TILE / n, TILE / n, 0.012), vein = cloud(u + 0.1 * cloud(u, v, 5, 3), v, 7, 4, 14);
    return [0.006 * face, (0.55 + 0.45 * face) * (0.93 + 0.08 * id) * (0.92 + 0.12 * vein), (c + r) % 2 ? 0.92 : 0, face > 0.5 ? 0.2 + 0.12 * vein : 0.85];
  } },
  wood: { colour: '#A87647', other: '#6B4426', at(u, v) {
    const rows = 22, r = floor(v * rows), own = dice(r, 0, 3), along = wrap(u * 2 + own * 2, 2), c = floor(along), id = dice(c, r, 5), face = slab(along - c, v * rows - r, TILE / 2, TILE / rows, 0.007);
    const y = v * rows - r, sway = noise(u * 12 + 0, r * 3 + id * 9, 12, 7), lines = 0.5 + 0.5 * sin(2 * PI * (y * 5 + sway * 2.6 + id * 7)), hair = noise(u * 32, v * 1024, 1024, 9);
    return [0.006 * face + 0.0012 * lines + 0.0008 * hair, (0.35 + 0.65 * face) * (0.8 + 0.36 * id) * (0.93 + 0.1 * hair), 0.42 * lines * (0.5 + sway) + 0.25 * id * own, 0.5 + 0.2 * hair];
  } },
  water: { colour: '#2E7F93', other: '#0F4660', at(u, v) {
    let h = 0;
    for (const [a, b, t, k] of [[2, 3, 0, 1], [-3, 4, 1.7, 0.7], [5, 6, 0.6, 0.45], [-7, 9, 3.1, 0.3], [11, 5, 5, 0.22]]) h += k * sin(2 * PI * (a * u + b * v) + t + 2.4 * cloud(u, v, 4, 2, a + 20));
    const fine = cloud(u, v, 14, 3, 6);
    return [0.012 * h + 0.03 * fine, 0.96 + 0.05 * h, 0.3 * soft(0.9, -1.4, h), 0.1];
  } },
  grass: { colour: '#6C8F3C', other: '#4B6A2B', at(u, v) {
    const big = cloud(u, v, 5, 4), lean = 0.05 * cloud(u, v, 9, 2, 5), blade = noise((u + lean) * 220, v * 60, 220 * 60, 3) * 0.6 + noise((u - lean) * 90 + v * 90, v * 160, 90 * 160, 8) * 0.4;
    return [0.03 * big + 0.02 * blade, 0.7 + 0.42 * blade, soft(0.35, 0.7, big), 0.95];
  } },
  plaster: { colour: '#FFFFFF', other: '#E4DED6', at(u, v) {
    const hand = cloud(u + 0.05 * cloud(u, v, 4, 2), v, 7, 4), fine = cloud(u, v, 64, 2, 5);
    return [0.012 * hand + 0.002 * fine, 0.94 + 0.08 * hand, 0.7 * soft(0.45, 0.75, cloud(u, v, 3, 4, 9)), 0.9];
  } },
};

/** The three pictures of a kind of surface, as RGBA of `S` by `S` that repeat without a seam. */
export function paintGround(kind, { colour, S = 1024 } = {}) {
  const { at, colour: own, other } = KINDS[kind], a = rgb(colour ?? own), dark = rgb(other), mine = rgb(own);
  // With a colour of one's own, the second tone keeps its distance from the first.
  const b = colour ? a.map((v, k) => clamp(v * clamp(dark[k] / max(0.05, mine[k]), 0.35, 1.6))) : dark;
  const height = new Float32Array(S * S), skin = new Uint8Array(S * S * 4), orm = new Uint8Array(S * S * 4), normal = new Uint8Array(S * S * 4);
  for (let j = 0, i = 0; j < S; j++) for (let x = 0; x < S; x++, i++) {
    const [h, tone, mix, rough] = at(x / S, j / S);
    height[i] = h;
    for (let k = 0; k < 3; k++) skin[i * 4 + k] = 255 * clamp((a[k] + (b[k] - a[k]) * mix) * tone);
    orm[i * 4] = 255; orm[i * 4 + 1] = 255 * clamp(rough, 0.04, 1); skin[i * 4 + 3] = orm[i * 4 + 3] = 255;
  }
  const step = TILE / S * 2;
  for (let j = 0, i = 0; j < S; j++) for (let x = 0; x < S; x++, i++) {
    const dx = (height[j * S + (x + 1) % S] - height[j * S + (x + S - 1) % S]) / step, dy = (height[((j + 1) % S) * S + x] - height[((j + S - 1) % S) * S + x]) / step, l = hypot(dx, dy, 1);
    normal[i * 4] = 127.5 - 127.5 * dx / l; normal[i * 4 + 1] = 127.5 + 127.5 * dy / l; normal[i * 4 + 2] = 127.5 + 127.5 / l; normal[i * 4 + 3] = 255;
  }
  return { skin, orm, normal };
}

// Broad patches, so that the repetition of the picture is not seen.
const patch = (x, z) => 0.6 * noise(x / 5 + 400, z / 5 + 400, 1e6, 60) + 0.4 * noise(x / 1.7 + 900, z / 1.7 + 900, 1e6, 61);
const grid = (nu, nv, at) => {
  const pos = [], uv = [], tint = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = at(i / nu, j / nv); pos.push(...p.pos); uv.push(...p.uv); tint.push(...p.tint); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  return { pos, uv, tint, idx };
};
const join = list => { const all = { pos: [], uv: [], tint: [], idx: [] }; for (const one of list) { const n = all.pos.length / 3; for (const key of ['pos', 'uv', 'tint']) for (const v of one[key]) all[key].push(v); for (const i of one.idx) all.idx.push(i + n); } return all; };
function normals({ pos, idx }) {
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], u = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), v = [0, 1, 2].map(k => pos[c + k] - pos[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const p of [a, b, c]) for (let k = 0; k < 3; k++) nor[p + k] += n[k];
  }
  for (let i = 0; i < nor.length; i += 3) { const l = hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; for (let k = 0; k < 3; k++) nor[i + k] /= l; }
  return nor;
}

function floorMesh(reach, wide = 1, shore = -Infinity) {
  const far = t => Math.sign(t) * (reach * 1.6 * abs(t) + 440 * abs(t) ** 5);
  return grid(52, 52, (i, j) => {
    // The sea starts where the floor ends: one under the other would show through.
    const x = far(i * 2 - 1), z = max(shore, far(j * 2 - 1)), fade = 1 - soft(reach, reach * 4, hypot(x, z)), tone = 0.9 + fade * 0.34 * (patch(x, z) - 0.5);
    return { pos: [x, 0, z], uv: [x / TILE / wide, z / TILE / wide], tint: [tone, tone, tone] };
  });
}

// Three walls seen from inside, with their skirting and their moulding.
function wallMesh([w, h, d], colour) {
  const own = rgb(colour).map(linear), dark = own.map(v => v * 0.42), list = [];
  for (const [ax, az, bx, bz] of [[-w / 2, d / 2, -w / 2, -d / 2], [-w / 2, -d / 2, w / 2, -d / 2], [w / 2, -d / 2, w / 2, d / 2]]) {
    const long = hypot(bx - ax, bz - az), nx = -(bz - az) / long, nz = (bx - ax) / long;
    // From the floor up: how far it stands out, and its colour.
    const line = [[0, 0.035, dark], [0.13, 0.035, dark], [0.15, 0.012, dark], [0.15, 0, own], [h - 0.13, 0, own], [h - 0.13, 0.02, dark], [h - 0.05, 0.06, dark], [h, 0.06, dark]];
    for (let k = 0; k + 1 < line.length; k++) {
      const [y0, out0, tone] = line[k], [y1, out1] = line[k + 1], many = y1 - y0 > 0.5 ? 6 : 1;
      if (y1 === y0 && out0 === out1) continue;
      list.push(grid(12, many, (i, j) => {
        const out = out0 + (out1 - out0) * j, y = y0 + (y1 - y0) * j, x = ax + (bx - ax) * i, z = az + (bz - az) * i;
        // Corners and the foot of a wall get less light.
        const corner = 0.72 + 0.28 * soft(0, 0.9, min(i, 1 - i) * long) * soft(-0.3, 0.7, y) * soft(-0.4, 0.6, h - y);
        return { pos: [x + nx * out, y, z + nz * out], uv: [(i * long + ax) / TILE, y / TILE], tint: tone.map(v => v * corner) };
      }));
    }
  }
  // The ceiling is only seen from inside.
  list.push(grid(10, 10, (i, j) => { const x = (i - 0.5) * w, z = -d / 2 + j * (d + 8), tone = 0.35 + 0.25 * soft(0, 1.2, min(w / 2 - abs(x), z + d / 2)); return { pos: [x, h, z], uv: [x / TILE, z / TILE], tint: own.map((v, k) => tone * (0.45 * v + [0.55, 0.5, 0.43][k])) }; }));
  for (const one of list) for (let i = 0; i < one.idx.length; i += 3) [one.idx[i + 1], one.idx[i + 2]] = [one.idx[i + 2], one.idx[i + 1]];
  return join(list);
}

// The wall of a cave: a rough curve that leans over the place.
function caveMesh([w, h, d]) {
  const wall = grid(72, 18, (i, j) => {
    const turn = PI * (1.12 - 1.24 * i), up = j * 1.25, lump = 1.7 * (cloud(i * 0.9, j * 0.6, 9, 4, 40) - 0.5) + 0.5 * (cloud(i * 0.9, j * 0.6, 30, 2, 44) - 0.5), lean = 1 - 0.42 * up * up;
    const cx = cos(turn), cz = -sin(turn), box = 1 / max(abs(cx), abs(cz)) ** 0.55, x = cx * box * (w / 2 + 0.6) * lean, z = cz * box * (d / 2 + 0.6) * lean, y = up * h, tone = 0.62 + 0.5 * soft(0, 0.5, j) * (1 - 0.6 * j) + 0.3 * lump * 0.4;
    return { pos: [x + cx * lump, y + 0.5 * lump * j, z + cz * lump], uv: [i * (w + d) * 1.3 / TILE, y / TILE], tint: [tone, tone, tone] };
  });
  for (let i = 0; i < wall.idx.length; i += 3) [wall.idx[i + 1], wall.idx[i + 2]] = [wall.idx[i + 2], wall.idx[i + 1]];
  return wall;
}

// Real blades where they can be seen, never through what stands there.
function blades(reach, boxes, colour, count = 30000) {
  const light = rgb(colour ?? '#86AC48').map(linear), pos = [], tint = [], nor = [], idx = [], size = clamp(reach / 13, 0.6, 2.2);
  for (let i = 0; i < count; i++) {
    const tuft = floor(i / 5), turn = dice(tuft, 1, 70) * 2 * PI, away = reach * 1.3 * dice(tuft, 2, 70) ** 0.75, x = cos(turn) * away + (dice(i, 3, 70) - 0.5) * 0.16 * size, z = sin(turn) * away + (dice(i, 4, 70) - 0.5) * 0.16 * size;
    const thick = patch(x, z);
    if (thick < 0.3 + 0.2 * dice(tuft, 5, 70) || boxes.some(b => x > b[0] && x < b[2] && z > b[1] && z < b[3])) continue;
    const tall = (0.05 + 0.1 * dice(i, 6, 70)) * size * (0.6 + thick), yaw = (dice(i, 7, 70) - 0.5) * 2, half = 0.009 * size, lean = (dice(i, 8, 70) - 0.5) * tall, n = pos.length / 3, tone = 0.7 + 0.6 * dice(tuft, 9, 70), warmth = dice(tuft, 10, 70);
    pos.push(x - cos(yaw) * half, 0, z + sin(yaw) * half, x + cos(yaw) * half, 0, z - sin(yaw) * half, x + lean, tall, z + lean * 0.4);
    for (const share of [0.38, 0.38, 1]) tint.push(light[0] * tone * share * (0.85 + 0.4 * warmth), light[1] * tone * share, light[2] * tone * share * 0.9);
    nor.push(-0.25, 0.92, 0.3, 0.25, 0.92, 0.3, 0, 0.94, 0.34);
    idx.push(n, n + 1, n + 2);
  }
  return { pos, tint, nor, idx };
}

/** A GLB with the floor and, when there are, its walls. `boxes` are the footprints [x, z, x, z] where no grass grows. */
export async function groundGlb({ kind = 'concrete', colour, reach = 12, boxes = [], room, wall, cave, shore, S = 1024 }) {
  const glb = new Glb(), primitives = [], sheets = new Map();
  const cloth = async (name, tone) => {
    const key = name + (tone ?? '');
    if (!sheets.has(key)) {
      const { skin, orm, normal } = paintGround(name, { colour: tone, S }), [a, b, c] = await Promise.all([jpg(skin, S, S), jpg(orm, S, S, 0.85), jpg(normal, S, S, 0.9)]);
      const picture = (bytes, title) => ({ index: glb.textura(bytes, 'image/jpeg', title) });
      sheets.set(key, { name, pbrMetallicRoughness: { baseColorTexture: picture(a, key), metallicRoughnessTexture: picture(b, key + ' orm'), metallicFactor: 0, roughnessFactor: 1 }, normalTexture: picture(c, key + ' normal') });
    }
    return sheets.get(key);
  };
  const put = ({ pos, uv, tint, idx, nor }, material, name) => {
    const attributes = { POSITION: glb.dato(new Float32Array(pos), 'VEC3', { destino: 34962, rango: true }), NORMAL: glb.dato(nor ? new Float32Array(nor) : normals({ pos, idx }), 'VEC3', { destino: 34962 }), COLOR_0: glb.dato(new Float32Array(tint), 'VEC3', { destino: 34962 }) };
    if (uv) attributes.TEXCOORD_0 = glb.dato(new Float32Array(uv), 'VEC2', { destino: 34962 });
    primitives.push([name, { attributes, indices: glb.dato(new Uint32Array(idx), 'SCALAR', { destino: 34963 }), material: glb.j.materials.push(material) - 1 }]);
  };
  put(floorMesh(reach, kind === 'water' ? clamp(reach / 4, 1.5, 6) : reach > 18 ? 1.6 : 1, shore === undefined ? undefined : shore - 0.6), await cloth(kind, colour), 'floor');
  if (kind === 'grass') { const all = blades(reach, boxes, colour); if (all.idx.length) put(all, { name: 'blades', doubleSided: true, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.9 } }, 'blades'); }
  if (room) put(cave ? caveMesh(room) : wallMesh(room, wall ?? '#B5AE94'), await cloth(cave ? 'rock' : 'plaster', cave ? '#' + rgb(wall ?? '#6E675F').map((v, k) => floor(255 * (v * 0.45 + [0.47, 0.44, 0.4][k] * 0.55)).toString(16).padStart(2, '0')).join('') : undefined), 'walls');
  const sea = clamp(reach / 3, 3, 9);
  if (shore !== undefined) put(grid(24, 24, (i, j) => { const x = (i * 2 - 1) * 150, z = shore - 150 * (1 - j) ** 2; return { pos: [x, 0.03, z], uv: [x / TILE / sea, z / TILE / sea], tint: [1, 1, 1] }; }), await cloth('water'), 'sea');
  glb.j.meshes.push(...primitives.map(([name, one]) => ({ name, primitives: [one] })));
  glb.j.nodes.push(...primitives.map(([name], i) => ({ name, mesh: i })));
  glb.j.scenes.push({ nodes: primitives.map((_, i) => i) });
  return glb.fin();
}
export const GROUNDS = Object.keys(KINDS).filter(kind => kind !== 'plaster');

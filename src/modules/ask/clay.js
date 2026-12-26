// The finish of the puppets for a drawn object. The pieces of one material that
// touch become one continuous surface, with soft edges where they meet, and each
// surface gets a material with relief instead of a flat colour. What goes where
// is still what the model drew: nothing here knows what the object is.
import { Box3, CatmullRomCurve3, Matrix4, Quaternion, Vector3 } from 'three';
import { fundir, materia } from '../characters/engine/formas.js';

const { abs, hypot, max, min, sqrt } = Math, clamp = (v, a, b) => max(a, min(b, v));
/** Every object is worked at this size, its largest side, and then given back its own. */
export const WORKSIZE = 2;

// ---- Distances to each solid, around its own centre. `h` is half of its size.
const box = ([a, b, c], r) => (x, y, z) => {
  const p = abs(x) - a + r, q = abs(y) - b + r, s = abs(z) - c + r;
  return hypot(max(p, 0), max(q, 0), max(s, 0)) + min(0, max(p, q, s)) - r;
};
const ball = ([a, b, c]) => (x, y, z) => {
  const k = hypot(x / a, y / b, z / c), g = hypot(x / a / a, y / b / b, z / c / c);
  return g < 1e-6 ? -min(a, b, c) : k * (k - 1) / g;
};
// A closed outline in the plane: distance to its edge, negative inside.
const flat = outline => {
  const n = outline.length;
  return (x, y) => {
    let near = Infinity, side = 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = outline[i], [bx, by] = outline[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0, 1), dx = wx - ex * t, dy = wy - ey * t;
      near = min(near, dx * dx + dy * dy);
      const below = y >= ay, above = y < by, left = ex * wy > ey * wx;
      if ((below && above && left) || (!below && !above && !left)) side = -side;
    }
    return side * sqrt(near);
  };
};
const slab = (outline, half, r) => {
  const edge = flat(outline);
  return (x, y, z) => {
    const p = edge(x, y) + r, q = abs(z) - half + r;
    return hypot(max(p, 0), max(q, 0)) + min(0, max(p, q)) - r;
  };
};
// A profile that turns around y, squashed in z when it is not round.
const turned = (profile, squash, r) => {
  const edge = flat([...profile, ...profile.map(([x, y]) => [-x, y]).reverse()]);
  return (x, y, z) => (edge(hypot(x, z / squash), y) + r - r) * min(1, squash);
};
const ring = ([a, b, tube]) => {
  const radius = a - tube, squash = b / a;
  return (x, y, z) => hypot(hypot(x, y / squash) - radius, z) - tube;
};
const tube = points => {
  const links = points.slice(1).map(([p, q, s, R], i) => {
    const [a, b, c, r] = points[i], X = p - a, Y = q - b, Z = s - c;
    return [a, b, c, r, X, Y, Z, R - r, X * X + Y * Y + Z * Z || 1];
  });
  return (x, y, z) => {
    let near = 9;
    for (const [a, b, c, r, X, Y, Z, grow, long] of links) {
      const t = clamp(((x - a) * X + (y - b) * Y + (z - c) * Z) / long, 0, 1);
      near = min(near, hypot(x - a - X * t, y - b - Y * t, z - c - Z * t) - r - grow * t);
    }
    return near;
  };
};
// Corners cut twice: a cushion has no points.
const soften = outline => {
  let line = outline;
  for (let pass = 0; pass < 2; pass++) line = line.flatMap(([x, y], i) => {
    const [a, b] = line[(i + 1) % line.length], k = 0.22;
    return [[x + (a - x) * k, y + (b - y) * k], [a + (x - a) * k, b + (y - b) * k]];
  });
  return line;
};
const lathe = (points, squash, r) => turned(points, squash, r);

// The solid of one piece from its row in the design. `h` is half of its size.
function solid(part, h) {
  const thin = min(...h), edge = clamp(thin * 0.3, 0.004, 0.04), top = h[1];
  const around = (low, high) => {
    const r = min(edge, thin * 0.6), k = 0.7;
    const profile = [[0, -top], [low - r, -top], [low - r + r * k, -top + r * (1 - k)], [low, -top + r], [high, top - r], [high - r + r * k, top - r * (1 - k)], [max(0, high - r), top], [0, top]];
    return lathe(profile.filter(([x], i) => x > 0 || i === 0 || i === 7).map(([x, y]) => [max(x, 0), y]), h[2] / h[0], 0);
  };
  switch (part.shape) {
    case 'box': case 'bevel': return box(h, edge);
    case 'sphere': return ball(h);
    case 'cylinder': return around(h[0], h[0]);
    case 'cone': return around(h[0], min(h[0] * 0.08, 0.02));
    case 'ring': return ring(h);
    case 'loft': {
      if (!part.sections?.length || part.sections.some(([, , , x, z]) => x || z)) return;
      const line = part.sections.map(([t, wide]) => [max(0.002, wide * h[0]), (t * 2 - 1) * top]);
      return lathe([[0, line[0][1]], ...line, [0, line.at(-1)[1]]], h[2] / h[0], 0);
    }
    case 'extrude': {
      if (!part.outline || part.holes?.length) return;
      const xs = part.outline.map(p => p[0]), ys = part.outline.map(p => p[1]), x0 = min(...xs), y0 = min(...ys), wide = max(...xs) - x0, tall = max(...ys) - y0;
      const outline = part.outline.map(([x, y]) => [((x - x0) / wide * 2 - 1) * h[0], ((y - y0) / tall * 2 - 1) * h[1]]);
      const room = min(h[0], h[1]) * 0.5;
      return part.inflate ? slab(soften(outline), h[2], min(h[2] * 0.85, room)) : slab(outline, h[2], min(edge, h[2] * 0.6));
    }
  }
}

// ---- What the model draws on a face: a thin layer that follows the surface, so a frame, a label or a line has a little body.
const LAYER = 0.012;
const oval = ([u, v, w, d]) => (x, y) => { const k = hypot((x - u) / w, (y - v) / d), g = hypot((x - u) / w / w, (y - v) / d / d); return g < 1e-6 ? -min(w, d) : k * (k - 1) / g; };
function drawn({ op, points }, part, [w, h]) {
  const pairs = list => Array.from({ length: list.length >> 1 }, (_, i) => [list[i * 2] * w, list[i * 2 + 1] * h]);
  if (op === 'oval') return oval([points[0] * w, points[1] * h, max(0.004, points[2] * w / 2), max(0.004, points[3] * h / 2)]);
  if (op === 'fill' && points.length > 5) return flat(pairs(points));
  if (op === 'ink') { const half = max(0.006, points[0] * min(w, h) / 2), line = tube(pairs(points.slice(1)).map(([x, y]) => [x, y, 0, half])); return (x, y) => line(x, y, 0); }
  if (op !== 'border') return;
  const [wide, inset] = points.map(v => v * 2 * min(w, h)), round = part.shape === 'sphere' || part.shape === 'ring';
  let edge = round ? oval([0, 0, w, h]) : flat([[-w, -h], [w, -h], [w, h], [-w, h]]);
  if (part.outline) {
    const xs = part.outline.map(p => p[0]), ys = part.outline.map(p => p[1]), x0 = min(...xs), y0 = min(...ys), a = max(...xs) - x0, b = max(...ys) - y0, line = part.outline.map(([x, y]) => [((x - x0) / a * 2 - 1) * w, ((y - y0) / b * 2 - 1) * h]);
    edge = flat(part.inflate ? soften(line) : line);
  }
  return (x, y) => abs(edge(x, y) + inset + wide / 2) - max(0.006, wide / 2);
}
function layers(part, h, host, flip) {
  return (part.marks ?? []).flatMap(mark => {
    const shape = drawn(mark, part, h);
    if (!shape) return [];
    const side = flip ? -1 : 1, front = /box|bevel/.test(part.shape) ? h[2] - 0.02 : 0;
    return { color: mark.color, key: JSON.stringify(mark), distance: (x, y, z) => max(shape(x * side, y), abs(host(x, y, z)) - LAYER, front - z), limits: [[-h[0] - LAYER, h[0] + LAYER], [-h[1] - LAYER, h[1] + LAYER], [front, h[2] + LAYER]] };
  });
}

// ---- Materials. Relief, pores, cracks, scales, weave, roughness, metal and light that passes.
const matter = (arr, por, gri, tej, rug, met, san) => ({ arr, por, gri, esc: 0, tej, rug, met, san });
const MATERIALS = {
  paint: matter(0.03, 0.08, 0, 0, 0.36, 0, 0.05), metal: matter(0.05, 0.12, 0.03, 0, 0.32, 0.92, 0), wood: matter(0.06, 0.1, 0, 0, 0.62, 0, 0.05),
  cloth: matter(0.12, 0, 0, 1, 0.92, 0, 0.1), leather: matter(0.45, 0.5, 0.1, 0, 0.5, 0, 0.05), rubber: matter(0.05, 0.25, 0, 0, 0.72, 0, 0), stone: matter(0.3, 0.5, 0.75, 0, 0.9, 0, 0),
  leaf: matter(0.5, 0.3, 0, 0, 0.58, 0, 0.5), paper: matter(0.1, 0.1, 0, 0, 0.9, 0, 0.2), fur: matter(0.3, 0.2, 0, 1, 0.95, 0, 0.2), skin: matter(0.3, 0.25, 0, 0, 0.55, 0, 0.6), light: matter(0, 0, 0, 0, 0.4, 0, 1), glass: matter(0, 0, 0, 0, 0.06, 0, 0.2),
};
export const matterOf = ({ material, color }) => materia({ tipo: 'piel', ...(MATERIALS[material] ?? MATERIALS.paint), color, brillo: material === 'light' ? 1 : 0 });

const partOf = (node, parts) => {
  for (; node; node = node.parent) {
    const found = node.name && parts.filter(({ name }) => node.name.startsWith(name)).sort((a, b) => b.name.length - a.name.length)[0];
    if (found) return found;
  }
};
const overlap = (a, b, air) => [0, 1, 2].every(k => a[k][0] <= b[k][1] + air && b[k][0] <= a[k][1] + air);

/**
 * The meshes of a built design as solids at work size.
 * Returns `solids`, what has no solid of its own as `rest`, and `back`, the matrix to the size of the object.
 */
function solidsOf(group, design) {
  group.updateMatrixWorld(true);
  const whole = new Box3().setFromObject(group, true), side = max(...whole.getSize(new Vector3()).toArray()), scale = WORKSIZE / side, middle = whole.getCenter(new Vector3());
  const work = new Matrix4().makeScale(scale, scale, scale).multiply(new Matrix4().makeTranslation(-middle.x, -whole.min.y, -middle.z));
  const solids = [], rest = [];
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const part = partOf(mesh, design.parts), matrix = work.clone().multiply(mesh.matrixWorld);
    if (!part) { rest.push({ mesh, matrix }); return; }
    const at = new Vector3(), turn = new Quaternion(), size = new Vector3();
    matrix.decompose(at, turn, size);
    mesh.geometry.computeBoundingBox();
    const own = mesh.geometry.boundingBox, h = own.getSize(new Vector3()).multiply(size).multiplyScalar(0.5).toArray().map(abs), centre = own.getCenter(new Vector3()).multiply(size);
    const flip = matrix.determinant() < 0, place = new Matrix4().compose(at, turn, new Vector3(1, 1, 1));
    let distance, limits, thin = min(...h);
    if (part.shape === 'sweep' && part.path?.length > 1) {
      // The path is written in the space of the object; a copy is the same path moved.
      const points = part.path.map(([x, y, z]) => new Vector3(x, y, z)), box0 = new Box3().setFromPoints(points), mid = box0.getCenter(new Vector3());
      const curve = new CatmullRomCurve3(points, false, 'centripetal'), steps = (points.length - 1) * 5, last = part.path.length - 2;
      const line = Array.from({ length: steps + 1 }, (_, i) => {
        const p = curve.getPoint(i / steps).sub(mid).multiplyScalar(scale), u = i / steps * (last + 1), k = min(last, u | 0), wide = part.path[k][3] + (part.path[k + 1][3] - part.path[k][3]) * (u - k);
        if (flip) p.x = -p.x;
        return [p.x + centre.x, p.y + centre.y, p.z + centre.z, wide * scale / 2];
      });
      distance = tube(line);
      limits = [0, 1, 2].map(k => [min(...line.map(p => p[k] - p[3])), max(...line.map(p => p[k] + p[3]))]);
      thin = max(...line.map(p => p[3]));
    } else {
      distance = solid(part, h);
      if (distance) for (const { color, key, distance: d, limits: own2 } of layers(part, h, distance, flip)) {
        const { x: X, y: Y, z: Z } = centre, material = design.parts.find(other => other.color === color)?.material ?? 'paint', name = part.name + color;
        solids.push({ part: { name, shape: 'mark', color, material: material === 'glass' || material === 'light' || material === 'wood' ? 'paint' : material }, distance: (x, y, z) => d(x - X, y - Y, z - Z), limits: own2.map(([a, b], k) => [a + centre.getComponent(k), b + centre.getComponent(k)]), place, thin: LAYER, volume: h[0] * h[1] * LAYER * 0.01, twin: name + key + (flip ? '-' : '') });
      }
      if (part.shape === 'ring') thin = h[2];
      if (distance) { const d = distance, { x: X, y: Y, z: Z } = centre; distance = (x, y, z) => d(x - X, y - Y, z - Z); limits = [0, 1, 2].map(k => [centre.getComponent(k) - h[k], centre.getComponent(k) + h[k]]); }
    }
    if (!distance) { rest.push({ mesh, matrix, part }); return; }
    // The grain of the wood runs along the piece. A wide one is made of boards.
    const long = h.indexOf(max(...h)), broad = [...h].sort((a, b) => b - a)[1] > 0.2 && /box|bevel|extrude/.test(part.shape);
    const grain = part.material === 'wood' ? new Vector3().setComponent(long, 1).applyQuaternion(turn).multiplyScalar(broad ? 1.5 : 1).toArray() : undefined;
    solids.push({ part, grain, distance, limits, place, thin, volume: h[0] * h[1] * h[2], twin: part.name + (flip ? '-' : '') });
  });
  for (const one of solids) {
    const [a, b, c, , e, f, g, , i, j, k, , x0, y0, z0] = one.place.clone().invert().elements, d = one.distance;
    one.world = (x, y, z) => d(a * x + e * y + i * z + x0, b * x + f * y + j * z + y0, c * x + g * y + k * z + z0);
    const all = new Box3(new Vector3(...one.limits.map(l => l[0])), new Vector3(...one.limits.map(l => l[1]))).applyMatrix4(one.place);
    one.bounds = [0, 1, 2].map(k2 => [all.min.getComponent(k2), all.max.getComponent(k2)]);
  }
  const house = glasshouse(solids);
  for (const one of solids) one.clear = seeThrough(one, solids) || house.has(one);
  return { solids, rest, back: work.invert() };
}

// A tank with its fish, a jar, a greenhouse, a ray of light: what is inside must be seen.
const RAY = /beam|\bray|rayo|\bhaz|holog/i;
function seeThrough(one, solids) {
  const { material, name } = one.part, inside = 0.02;
  if (material === 'light') return RAY.test(name ?? '');
  return material === 'glass' && solids.some(other => other !== one && other.part.material !== 'glass' && other.part.shape !== 'mark' && other.volume < one.volume * 0.5
    && other.bounds.every(([a, b], k) => a > one.bounds[k][0] - inside && b < one.bounds[k][1] + inside) && one.world(...other.bounds.map(([a, b]) => (a + b) / 2)) < -other.thin * 0.5);
}

// Panes that close a space of their own, like those of a greenhouse: the walls are glass, and there are things in it.
function glasshouse(solids) {
  const panes = solids.filter(({ part }) => part.material === 'glass'), none = new Set();
  if (panes.length < 4) return none;
  const all = [0, 1, 2].map(k => [min(...panes.map(({ bounds: b }) => b[k][0])), max(...panes.map(({ bounds: b }) => b[k][1]))]), [w, h, d] = all.map(([a, b]) => b - a);
  const glazed = panes.reduce((sum, { bounds: b }) => { const [, m, l] = b.map(([a, c]) => c - a).sort((x, y) => x - y); return sum + m * l; }, 0);
  if (glazed < 0.55 * 2 * (w * h + d * h)) return none;
  const inside = solids.some(({ part, bounds: b, volume }) => part.material !== 'glass' && part.shape !== 'mark' && volume < w * h * d / 8 * 0.2 && b.every(([a, c], k) => k === 1 ? a < all[k][1] : a > all[k][0] + (all[k][1] - all[k][0]) * 0.08 && c < all[k][1] - (all[k][1] - all[k][0]) * 0.08));
  return inside ? new Set(panes) : none;
}

// Pieces of one material that touch each other.
function families(solids) {
  const left = new Set(solids), result = [];
  for (const seed of solids) {
    if (!left.delete(seed)) continue;
    const family = [seed];
    for (const one of family) for (const other of left) if (other.part.color === one.part.color && other.part.material === one.part.material && other.clear === one.clear && overlap(one.bounds, other.bounds, 0.002)) { left.delete(other); family.push(other); }
    result.push(family);
  }
  return result;
}

/** One surface for each family of pieces, in the format of the skin of the characters. */
export function sculpt(group, design, { detail = 1 } = {}) {
  const { solids, rest, back } = solidsOf(group, design), cache = new Map(), surfaces = [];
  // What is near a point, whoever it belongs to: corners between two materials are dark too.
  const near = (x, y, z, reach) => {
    let d = reach;
    for (const { bounds: b, world, clear } of solids) if (!clear && max(b[0][0] - x, x - b[0][1], b[1][0] - y, y - b[1][1], b[2][0] - z, z - b[2][1]) < d) d = min(d, world(x, y, z));
    return d;
  };
  for (const family of families(solids)) {
    const { part } = family[0], skin = matterOf(part), alone = family.length === 1;
    const form = one => ({ t: 'libre', d: alone ? one.distance : one.world, B: alone ? one.limits : one.bounds, mat: 'own', k: alone ? 0 : min(0.05, one.thin * 0.55) });
    const list = family.sort((a, b) => b.volume - a.volume).map(form), side = [0, 1, 2].map(k => max(...list.map(f => f.B[k][1])) - min(...list.map(f => f.B[k][0])));
    const cells = clamp(min(max(...side) / 44, min(...family.map(one => one.thin)) * 0.42), 0.0035, 0.02) / detail;
    let mesh = alone && cache.get(family[0].twin);
    if (!mesh) { mesh = fundir(list, { own: skin }, { celda: cells }); if (alone) cache.set(family[0].twin, mesh); }
    if (alone) mesh = moved(mesh, family[0].place);
    const bulk = family.reduce((sum, one) => sum + one.volume, 0);
    lift(mesh, solids.filter(one => one.volume > bulk && !one.clear && !family.includes(one)));
    shade(mesh, near);
    if (part.material === 'wood') mesh.veta = grained(mesh, family);
    surfaces.push({ mesh, part, clear: family[0].clear, buried: bury(mesh, solids.filter(one => !one.clear && !family.includes(one)), cells) });
  }
  return { surfaces, rest, back };
}

// Each point takes the grain of the piece it is on.
function grained({ pos }, family) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    let near = Infinity, own = family[0];
    if (family.length > 1) for (const one of family) { const d = abs(one.world(pos[i], pos[i + 1], pos[i + 2])); if (d < near) { near = d; own = one; } }
    out.set(own.grain, i);
  }
  return out;
}

function moved(mesh, matrix) {
  const copy = { ...mesh, idx: mesh.idx.slice(), pos: mesh.pos.slice(), nor: mesh.nor.slice(), ex: mesh.ex.slice() }, p = new Vector3();
  for (let i = 0; i < copy.pos.length; i += 3) {
    p.fromArray(copy.pos, i).applyMatrix4(matrix).toArray(copy.pos, i);
    p.fromArray(copy.nor, i).transformDirection(matrix).toArray(copy.nor, i);
  }
  return copy;
}

// A stripe drawn a hair above its host, or level with it, would flicker through it: it comes out a little.
const PROUD = 0.01;
function lift({ pos, nor }, hosts) {
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    let out = 0;
    for (const { bounds: b, world } of hosts) {
      if (max(b[0][0] - x, x - b[0][1], b[1][0] - y, y - b[1][1], b[2][0] - z, z - b[2][1]) > PROUD) continue;
      const d = world(x, y, z), e = 0.004;
      if (d <= -0.7 * PROUD || d >= PROUD || PROUD - d <= out) continue;
      // Only where both run side by side. Where they cross there is nothing to separate.
      const same = (world(x + e, y, z) - d) * nor[i] + (world(x, y + e, z) - d) * nor[i + 1] + (world(x, y, z + e) - d) * nor[i + 2];
      if (same > 0.93 * e) out = PROUD - d;
    }
    if (out) for (let k = 0; k < 3; k++) pos[i + k] += nor[i + k] * out;
  }
}

// Light that reaches each point with all the pieces in place.
function shade({ pos, nor, ex }, near) {
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z, a, b, c] = [pos[i], pos[i + 1], pos[i + 2], nor[i], nor[i + 1], nor[i + 2]];
    const close = clamp(near(x + a * 0.05, y + b * 0.05, z + c * 0.05, 0.05) / 0.05, 0, 1), far = clamp(near(x + a * 0.17, y + b * 0.17, z + c * 0.17, 0.17) / 0.17, 0, 1);
    ex[i] = close * 0.45 + far * 0.55;
  }
}

// Triangles inside another piece are never seen: they would only take room in the texture.
function bury(mesh, others, cell) {
  const { pos, idx } = mesh, hidden = new Uint8Array(pos.length / 3), deep = -cell * 1.5;
  for (let i = 0; i < hidden.length; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    hidden[i] = others.some(({ bounds: b, world, part }) => part.material !== 'glass' && x > b[0][0] && x < b[0][1] && y > b[1][0] && y < b[1][1] && z > b[2][0] && z < b[2][1] && world(x, y, z) < deep) ? 1 : 0;
  }
  const keep = [];
  for (let i = 0; i < idx.length; i += 3) if (!(hidden[idx[i]] && hidden[idx[i + 1]] && hidden[idx[i + 2]])) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  const lost = idx.length - keep.length;
  mesh.idx = new Uint32Array(keep);
  return lost / 3;
}

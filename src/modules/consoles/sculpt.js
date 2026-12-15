// Bake small, named props to the editor's native custom geometry. Facet colours
// are stable when the same template moves from the preview to a saved scene.
import {
  BoxGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  Euler,
  Vector3,
  Quaternion,
  Color,
  Matrix4,
} from 'three';

export function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const cube = new BoxGeometry();
const stone = new IcosahedronGeometry(1, 0);
const cylinders = new Map();
const up = new Vector3(0, 1, 0);
const sun = new Vector3(-0.54, 0.87, 0.43).normalize();
const angle = new Euler(),
  matrix = new Matrix4(),
  scale = new Vector3(),
  position = new Vector3(),
  turn = new Quaternion();
const a = new Vector3(),
  b = new Vector3(),
  c = new Vector3(),
  normal = new Vector3(),
  tint = new Color();
function cylinder(top, bottom, count) {
  const key = [top, bottom, count].join('/');
  if (!cylinders.has(key)) cylinders.set(key, new CylinderGeometry(top, bottom, 1, count));
  return cylinders.get(key);
}
const round = (n) => Math.round(n * 10000) / 10000;

export function modelKit(name, seed, palette = {}) {
  const pieces = [],
    random = randomSequence(seed);
  const used = new Map();
  let geometry, colors, indices;
  function part(label, x, y, z, draw) {
    const id = (used.get(label) || 0) + 1;
    used.set(label, id);
    geometry = { type: 'custom', vertices: [], faces: [] };
    colors = [];
    indices = new Map();
    draw();
    if (!geometry.faces.length) return;
    pieces.push({
      name: id === 1 ? label : label + '_' + id,
      position: [x, y, z],
      materialType: 'Basic',
      color: '#ffffff',
      geometry,
      faceColors: colors,
    });
  }

  function draw(geo, color, x, y, z, sx, sy, sz, rotation, lit = true) {
    if (rotation?.isQuaternion) turn.copy(rotation);
    else turn.setFromEuler(angle.set(...(rotation || [0, 0, 0])));
    matrix.compose(position.set(x, y, z), turn, scale.set(sx, sy, sz));
    const pos = geo.attributes.position,
      index = geo.index;
    const ids = [];
    for (let j = 0; j < pos.count; j++) {
      a.fromBufferAttribute(pos, j).applyMatrix4(matrix);
      const vertex = [round(a.x), round(a.y), round(a.z)],
        key = vertex.join(',');
      if (!indices.has(key)) {
        indices.set(key, geometry.vertices.length);
        geometry.vertices.push(vertex);
      }
      ids.push(indices.get(key));
    }
    const total = index?.count || pos.count;
    for (let i = 0; i < total; i += 3) {
      const face = index
        ? [ids[index.getX(i)], ids[index.getX(i + 1)], ids[index.getX(i + 2)]]
        : [ids[i], ids[i + 1], ids[i + 2]];
      a.fromArray(geometry.vertices[face[0]]);
      b.fromArray(geometry.vertices[face[1]]);
      c.fromArray(geometry.vertices[face[2]]);
      normal.crossVectors(b.sub(a), c.sub(a));
      if (normal.lengthSq() < 1e-16) continue;
      normal.normalize();
      tint.set(palette[color] ?? color);
      if (lit) tint.multiplyScalar(0.69 + 0.4 * normal.dot(sun) + 0.12 * normal.y);
      colors.push('#' + tint.getHexString());
      geometry.faces.push(face);
    }
  }
  function box(color, x, y, z, w, h, d, rotation) {
    draw(cube, color, x, y, z, w, h, d, rotation);
  }
  function glow(color, x, y, z, w, h, d, rotation) {
    draw(cube, color, x, y, z, w, h, d, rotation, false);
  }
  function post(color, x, y, z, bottom, top, h, sides = 8, rotation, depth = 1) {
    draw(cylinder(top, bottom, sides), color, x, y, z, 1, h, depth, rotation);
  }
  function rock(color, x, y, z, w, h = w, d = w, rotation) {
    draw(stone, color, x, y, z, w, h, d, rotation);
  }
  function beam(color, from, to, width, depth = width) {
    const axis = new Vector3(...to).sub(new Vector3(...from));
    const length = axis.length();
    const middle = from.map((n, i) => (n + to[i]) * 0.5);
    draw(cube, color, ...middle, width, length, depth, turn.setFromUnitVectors(up, axis.normalize()));
  }
  function disk(color, x, y, z, rx, rz, sides = 10) {
    post(color, x, y, z, rx, rx, 0.009, sides, undefined, rz / rx);
  }
  return { definition: { name, pieces }, part, box, glow, post, rock, beam, disk, random };
}

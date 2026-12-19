import { BufferAttribute, Vector3 } from 'three';

export function surfaceShade(mesh, curved = false) {
  const type = mesh.userData.geometryType;
  if (['sphere', 'torus', 'cube', 'capsule', 'cone', 'plane'].includes(type)) return 'native';
  if (type === 'cylinder') return mesh.geometry.parameters.radialSegments < 8 ? 'hard' : 'native';
  if (curved || type === 'limbLoft' || type === 'lathe') return 'soft';
  return 'hard';
}

// Average only across shallow creases. Use geometric positions to see past
// UV seams. Keep a second index at a sharp edge so smoothing a lamp shade
// doesn't turn its end cap into a dome. Triangle order and UVs are untouched.
export function gameNormals(geometry, shade) {
  if (shade === 'native' || !geometry?.attributes.normal) return;
  const { position } = geometry.attributes, index = geometry.index?.array;
  const n = position.count, count = index?.length ?? n;
  const ids = [], faces = [], vertices = new Map(), splits = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const at = (i) => index ? index[i] : i;
  const key = Array.from({ length: n }, (_, i) =>
    [position.getX(i), position.getY(i), position.getZ(i)].map(x => Math.round(x * 1e6)).join('/'));
  for (let i = 0; i < count; i += 3) {
    a.fromBufferAttribute(position, at(i));
    b.fromBufferAttribute(position, at(i + 1));
    c.fromBufferAttribute(position, at(i + 2));
    const area = b.sub(a).cross(c.sub(a)), unit = area.clone().normalize();
    if (!area.lengthSq()) unit.set(0, 1, 0);
    for (let j = 0; j < 3; j++) {
      const id = at(i + j);
      let groups = vertices.get(key[id]);
      if (!groups) vertices.set(key[id], groups = []);
      const threshold = shade === 'soft' ? .53 : .99999;
      let group = groups.find(g => g.dir.dot(unit) > threshold);
      if (!group) {
        group = { dir: unit, sum: new Vector3(), copies: new Map() };
        groups.push(group);
      }
      group.sum.add(area);
      if (!group.copies.has(id)) {
        const out = ids[id] ? n + splits.push(id) - 1 : id;
        ids[out] = group;
        group.copies.set(id, out);
      }
      faces.push(group.copies.get(id));
    }
  }
  if (splits.length) {
    for (const [name, attr] of Object.entries(geometry.attributes)) {
      const { itemSize: w, array } = attr;
      const data = new array.constructor((n + splits.length) * w);
      data.set(array);
      splits.forEach((v, i) => data.set(array.subarray(v * w, (v + 1) * w), (n + i) * w));
      geometry.setAttribute(name, new BufferAttribute(data, w, attr.normalized));
    }
    geometry.setIndex(faces);
  }
  const normals = geometry.attributes.normal;
  for (let i = 0; i < normals.count; i++) {
    const g = ids[i];
    const dir = g?.sum.lengthSq() ? g.sum.normalize() : g?.dir;
    if (dir) normals.setXYZ(i, dir.x, dir.y, dir.z);
    else normals.setXYZ(i, 0, 1, 0);
  }
  normals.needsUpdate = true;
}

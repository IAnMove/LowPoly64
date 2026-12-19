import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

// Compute in exported UV space so both merged and editable GLBs have
// explicit handedness even if the importer cannot synthesize tangents.
export function tangentArray({ positions, normals, uvs, indices }) {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  // Three accepts ordinary arrays or a BufferAttribute as the index.
  geo.setIndex(indices ? Array.from(indices) : Array.from({length: positions.length / 3}, (_, i) => i));
  geo.computeTangents();
  const { normal, tangent } = geo.attributes;
  const n = new Vector3(), t = new Vector3();
  // Unreferenced poles and collapsed charts have no UV derivative. Pick a
  // perpendicular unit vector to keep the stream valid for strict loaders.
  for (let i = 0; i < tangent.count; i++) {
    t.fromBufferAttribute(tangent, i);
    if (t.lengthSq() > .99 && t.lengthSq() < 1.01) continue;
    n.fromBufferAttribute(normal, i);
    if (Math.abs(n.y) < .9) t.set(0, 1, 0);
    else t.set(1, 0, 0);
    t.cross(n).normalize();
    tangent.setXYZW(i, t.x, t.y, t.z, 1);
  }
  geo.dispose();
  return tangent.array;
}

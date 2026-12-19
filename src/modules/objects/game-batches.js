import { tangentArray } from './glb-tangents.js';
import { Matrix3, Vector3 } from 'three';
import { gameAtlas } from './game-atlas.js';
import { printFor } from './print-map.js';

// A rotation followed by settling on the ground can leave sub-picometre
// residues around zero. Preserve the same bounds and float bytes across
// browser and Node builds without rounding ordinary model coordinates.
const coordinate=value=>Math.abs(value)<1e-12 ? 0 : value;

function append(batch, mesh, origin, card, size) {
  const { attributes: { position, normal, uv, color }, index } = mesh.geometry;
  const base = batch.positions.length / 3;
  const matrix = new Matrix3().getNormalMatrix(mesh.matrixWorld);
  const p = new Vector3(), n = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    if (origin) p.sub(origin);
    n.fromBufferAttribute(normal, i).applyNormalMatrix(matrix);
    if (!n.lengthSq()) n.set(0, 1, 0);
    batch.positions.push(coordinate(p.x), coordinate(p.y), coordinate(p.z));
    batch.normals.push(n.x, n.y, n.z);
    batch.uvs.push((card.x + uv.getX(i) * card.w) / size, 1 - (card.y + uv.getY(i) * card.h) / size);
    if (color) {
      batch.hasTint = true;
      batch.colors.push(color.getX(i), color.getY(i), color.getZ(i));
    } else batch.colors.push(1, 1, 1);
  }
  const mirrored = mesh.matrixWorld.determinant() < 0;
  const length = index?.count ?? position.count;
  const at = i => base + (index ? index.getX(i) : i);
  for (let i = 0; i < length; i += 3)
    batch.indices.push(at(i), at(i + (mirrored ? 2 : 1)), at(i + (mirrored ? 1 : 2)));
}

// Bake each rigid set into the coordinate space of its own driver. Never
// merge across pivots, including the counter-rotated carrier of an orbit.
export function gameBatches(writer, ctx, parents, texture, lod = 0, replacements) {
  const { doc, accessor } = writer;
  const { size, cards, bump } = gameAtlas(writer, ctx.group, texture, 2048 >> lod);
  const batches = new Map();
  for (const { part, children, perCopy } of ctx.rows) {
    for (const [i, pivot] of children.entries()) {
      const parent = parents.get(pivot.name);
      const owner = parent?.children ?? doc.scenes[0].nodes;
      if (!batches.has(owner)) batches.set(owner, {
        positions: [], normals: [], uvs: [], colors: [], indices: [], parts: [],
      });
      const batch = batches.get(owner), mesh = pivot.children[0];
      const firstTriangle = batch.indices.length / 3;
      append(batch, replacements?.get(mesh) ?? mesh, parent?.origin, cards.get(printFor(mesh).id), size);
      batch.parts.push({ id: pivot.name, part: part.name, copy: Math.floor(i / perCopy) + 1,
        firstTriangle, triangles: batch.indices.length / 3 - firstTriangle });
    }
  }
  let triangles = 0;
  for (const [owner, batch] of batches) {
    triangles += batch.indices.length / 3;
    const attributes = {
      POSITION: accessor(batch.positions, 3, 34962, true),
      NORMAL: accessor(batch.normals, 3, 34962),
      TEXCOORD_0: accessor(batch.uvs, 2, 34962),
    };
    if (batch.hasTint) attributes.COLOR_0 = accessor(batch.colors, 3, 34962);
    if (bump) attributes.TANGENT = accessor(tangentArray(batch), 4, 34962);
    const primitive = { attributes, material: 0, indices: accessor(batch.indices, 1, 34963) };
    const mesh = doc.meshes.push({ primitives: [primitive] }) - 1;
    const name = owner === doc.scenes[0].nodes ? 'rv_static' : 'rv_motion_' + (mesh + 1);
    owner.push(doc.nodes.push({ name, mesh, extras: { retrovisor_parts: batch.parts } }) - 1);
  }
  return { game: true, batches: batches.size, atlas: size, ...(lod ? {lod, triangles} : {}) };
}

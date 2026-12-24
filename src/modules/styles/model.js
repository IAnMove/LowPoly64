// Reads any model of the editor as one skin: its triangles at rest, the node
// that moves each of them and its colours. Nothing in the model is changed.
import { Color, Matrix3, Matrix4, Vector3 } from 'three';
import { texturePixels } from '../objects/glb-triangles.js';

// What a style can prepare. A heavier model is lightened first, in ../reduce.
export const MAX_TRIANGLES = 90000;

export const shown = (mesh, root) => {
  for (let node = mesh; node && node !== root; node = node.parent) if (!node.visible) return false;
  return true;
};
export function modelMeshes(root) {
  const list = [];
  root.traverse(node => {
    if (!node.isMesh || !node.geometry?.attributes.position || !shown(node, root)) return;
    const materials = [node.material].flat();
    if (materials.every(m => !m || m.visible === false || m.transparent && m.opacity < .08)) return;
    list.push(node);
  });
  return list;
}

// "Fundir y animar" writes one mesh with an atlas of its own. It is used as it is.
export const isFused = meshes => meshes.length === 1 && meshes[0].isSkinnedMesh && !!meshes[0].material?.map
  && meshes[0].skeleton.bones.some(b => b.name === 'root') && !!meshes[0].geometry.index;

/** `geometries` has the lighter copy of some meshes.
 * @returns arrays by corner: three corners per triangle, nothing shared */
export function readModel(root, meshes = modelMeshes(root), geometries = new Map()) {
  root.updateMatrixWorld(true);
  const position = [], normal = [], joint = [], weight = [], group = [], tint = [], uv = [], image = [], fine = [], images = [], known = new Map(), bones = [], inverses = [];
  const bone = (node, inverse) => { bones.push(node); inverses.push(inverse); return bones.length - 1; };
  const p = new Vector3(), n = new Vector3(), c = new Color(), flat = new Matrix3();
  let open = [...geometries.values()].some(g => g.userData.open);
  meshes.forEach((mesh, id) => {
    const g = geometries.get(mesh) ?? mesh.geometry, { position: at, normal: facing, color, uv: map, skinIndex, skinWeight } = g.attributes, count = g.index?.count ?? at.count;
    const list = [mesh.material].flat(), spans = Array.isArray(mesh.material) && g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }];
    const copies = mesh.isInstancedMesh ? mesh.count : 1, skinned = mesh.isSkinnedMesh && skinIndex && skinWeight;
    if (position.length / 9 + copies * count / 3 > MAX_TRIANGLES) throw new RangeError('TOO_LARGE');
    for (let copy = 0; copy < copies; copy++) {
      const matrix = new Matrix4();
      let own, first;
      if (skinned) {
        // Bones keep their own binding. The first one says where it lies now.
        const { skeleton } = mesh, k = Math.max(0, skeleton.bones.findIndex(b => !skeleton.bones.includes(b.parent)));
        matrix.multiplyMatrices(skeleton.bones[k].matrixWorld, skeleton.boneInverses[k]);
        const back = matrix.clone().invert();
        first = bones.length;
        skeleton.bones.forEach((b, i) => bone(b, skeleton.boneInverses[i].clone().multiply(back)));
        matrix.multiply(mesh.bindMatrix);
      } else {
        matrix.copy(mesh.matrixWorld);
        if (mesh.isInstancedMesh) { const m = new Matrix4(); mesh.getMatrixAt(copy, m); matrix.multiply(m); }
        own ??= bone(mesh, mesh.matrixWorld.clone().invert());
      }
      flat.getNormalMatrix(matrix);
      const mirrored = matrix.determinant() < 0;
      for (const span of spans) {
        const material = list[span.materialIndex] ?? list[0];
        if (!material || material.visible === false) continue;
        if (material.side !== undefined && material.side !== 0) open = true;
        const texture = map && material.map?.image ? material.map : undefined;
        if (texture && !known.has(texture)) { known.set(texture, images.length); images.push(texturePixels(texture)); }
        for (let i = span.start; i + 2 < Math.min(count, span.start + span.count); i += 3) {
          const corners = (mirrored ? [0, 2, 1] : [0, 1, 2]).map(k => g.index ? g.index.getX(i + k) : i + k), where = [], sum = [0, 0, 0];
          for (const v of corners) {
            p.fromBufferAttribute(at, v).applyMatrix4(matrix);
            where.push(p.clone());
            if (color && material.vertexColors) [color.getX(v), color.getY(v), color.getZ(v)].forEach((x, a) => { sum[a] += x / 3; });
          }
          const face = where[1].clone().sub(where[0]).cross(where[2].clone().sub(where[0]));
          if (!(face.length() > 1e-14)) continue;
          face.normalize();
          corners.forEach((v, k) => {
            position.push(where[k].x, where[k].y, where[k].z);
            if (facing && !material.flatShading) { n.fromBufferAttribute(facing, v).applyMatrix3(flat).normalize(); if (!(n.lengthSq() > .5)) n.copy(face); } else n.copy(face);
            normal.push(n.x, n.y, n.z);
            if (skinned) for (let j = 0; j < 4; j++) { joint.push(first + skinIndex.getComponent(v, j)); weight.push(skinWeight.getComponent(v, j)); }
            else { joint.push(own, 0, 0, 0); weight.push(1, 0, 0, 0); }
            if (texture) { p.set(map.getX(v), map.getY(v), 1); if (texture.matrixAutoUpdate) texture.updateMatrix(); p.applyMatrix3(texture.matrix); uv.push(p.x, p.y); } else uv.push(0, 0);
          });
          c.copy(material.color ?? new Color(1, 1, 1));
          if (color && material.vertexColors) { c.r *= sum[0]; c.g *= sum[1]; c.b *= sum[2]; }
          c.convertLinearToSRGB();
          tint.push(c.r * 255, c.g * 255, c.b * 255);
          image.push(texture ? known.get(texture) : -1);
          group.push(id);
          fine.push(g.userData.fine ? 1 : 0);
        }
      }
    }
  });
  if (!position.length) throw new RangeError('EMPTY');
  return { bones, inverses, open, data: {
    position: Float32Array.from(position), normal: Float32Array.from(normal), joint: Uint16Array.from(joint), weight: Float32Array.from(weight), group: Uint32Array.from(group), fine: Uint8Array.from(fine),
    texels: { tint: Float32Array.from(tint), uv: Float32Array.from(uv), image: Int32Array.from(image), images },
  } };
}

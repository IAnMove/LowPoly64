import { buildPieceGroups } from '../viewport/piece-groups.js';
import { paintUVs } from '../viewport/paint-uv.js';
import { gameNormals } from '../viewport/game-normals.js';
import { compileObject } from './object-design.js';
import { disposeObject } from './object-review.js';
import { printFor } from './print-map.js';

function count(mesh) {
  const geo = mesh.geometry;
  return geo.index?.count ?? geo.attributes.position.count;
}

// Only resample the analytic contours. Keep the master assembly's placement,
// pivots and painted atlas, even where a coarser ring changes a contact point.
export function gameLOD(ctx, lod, exportMeshes) {
  const { design, group } = ctx;
  const finish = lod === 1 && design.finish === 'ps3' ? 'ps2plus' : 'ps2';
  let definition;
  try {
    definition = compileObject({ ...design, finish });
  } catch (error) {
    // Surface-constrained pieces may require the original tessellation.
    // In that case keep every mesh and still reduce the texture budget.
    if (error.code !== 'INVALID_OBJECT_RECIPE') throw error;
    return exportMeshes();
  }
  const { pieces } = definition;
  if (pieces.length !== group.children.length ||
      pieces.some((piece,i) => piece.name !== group.children[i].name)) return exportMeshes();

  const reduced = buildPieceGroups(definition);
  try {
    const replacements = new Map();
    for (const [i, node] of reduced.children.entries()) {
      const original = group.children[i].children[0], mesh = node.children[0];
      if (pieces[i].print || count(mesh) >= count(original)) continue;
      const type = mesh.userData.geometryType;
      if (type !== 'sphere' && type !== 'torus') paintUVs(mesh.geometry);
      gameNormals(mesh.geometry, printFor(original).surface.shade);
      mesh.matrixWorld.copy(original.matrixWorld);
      replacements.set(original, mesh);
    }
    return exportMeshes(replacements);
  } finally {
    disposeObject(reduced);
  }
}

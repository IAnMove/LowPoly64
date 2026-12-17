import * as THREE from 'three';
import {
  cloneGeometryParams,
  normalizeGeometryDefinition,
} from './custom-geometries.js';
import { applyVertexColors } from './vertex-colors.js';
import { paintUVs } from './paint-uv.js';
import { GEOMETRY_BUILDERS } from './geometry-builders.js';

const MAX_TEMPLATE_PARENT_DEPTH = 12;

function cloneMetadataValue(value) {
  if (Array.isArray(value)) return value.map((entry) => cloneMetadataValue(entry));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, cloneMetadataValue(entry)])
    );
  }
  return value;
}

function applyTemplatePieceMetadata(target, piece) {
  if (!target?.userData || !piece || typeof piece !== 'object') return;
  if (typeof piece.role === 'string' && piece.role.trim()) {
    target.userData.role = piece.role.trim();
  }
  if (piece.featureSlab && typeof piece.featureSlab === 'object') {
    target.userData.featureSlab = cloneMetadataValue(piece.featureSlab);
  }
}

// Keep pivot transforms, vertex gradients and geometry identical for the editor
// and offline compilers. Only the editor supplies textures and shader hooks.
function lambert(_type, { color, vertexColors, opacity, flatShading = true }) {
  return new THREE.MeshLambertMaterial({ color, vertexColors: !!vertexColors, opacity, flatShading });
}

export function buildPieceGroups(def, {
  currentMaterialType = 'Lambert', createMaterial = lambert, applyFaceColors, decorate,
} = {}) {
  const group = new THREE.Group();
  group.userData.name = def.name || 'GROUP';

  // First pass: create all PivotGroups flat
  const pivotMap = new Map(); // name → pivotGroup
  const pieces = def.pieces || [];

  pieces.forEach((piece, i) => {
    const geometryDef = normalizeGeometryDefinition(piece.geometry);
    const geoType = geometryDef.type;
    const builder = GEOMETRY_BUILDERS[geoType];
    if (!builder) {
      console.warn(`Unknown geometry type: ${geoType}`);
      return;
    }

    const pieceName = piece.name || `PIECE_${i + 1}`;
    const pos = piece.position || [0, 0, 0];
    const pivot = piece.pivot || pos;

    // Create PivotGroup at pivot point
    const pivotGroup = new THREE.Group();
    pivotGroup.userData.name = pieceName;
    pivotGroup.userData.isPivot = true;
    pivotGroup.name = pieceName;
    pivotGroup.position.set(pivot[0], pivot[1], pivot[2]);
    applyTemplatePieceMetadata(pivotGroup, piece);

    // Create mesh with offset from pivot
    if (geoType !== 'label') {
      const geometry = builder(geometryDef.params);
      if (geometryDef.params.uvLayout==='atlas6') paintUVs(geometry);
      // Apply face colors first (converts to non-indexed), then vertex colors
      const hasFC = piece.faceColors && applyFaceColors?.(geometry, piece.faceColors);
      const hasVC = (piece.vertexColors && applyVertexColors(geometry, piece.vertexColors)) || hasFC;
      const mat = createMaterial(['Basic', 'Lambert', 'Phong', 'Standard'].includes(piece.materialType) ? piece.materialType : currentMaterialType, {
        color: piece.color || '#ffcc00',
        flatShading: piece.flatShading === false ? false : undefined,
        vertexColors: hasVC,
        opacity: piece.opacity !== undefined ? piece.opacity : 1,
      });
      const mesh = new THREE.Mesh(geometry, mat);
      if (geoType === 'plane') {
        mesh.userData.svgRenderMode = 'plane';
        mesh.material.side = THREE.DoubleSide;
        if (pieceName === 'FACE_DECAL' || piece.decal) {
          mesh.material.transparent = true;
          mesh.material.alphaTest = 0.01;
        }
        mesh.material.needsUpdate = true;
      }
      mesh.userData.geometryType = geoType;
      mesh.userData.geometryParams = cloneGeometryParams(geometry.parameters || geometryDef.params);
      applyTemplatePieceMetadata(mesh, piece);
      if (hasVC) mesh.userData.vertexColors = piece.vertexColors;
      if (hasFC) mesh.userData.faceColorArray = piece.faceColors;
      mesh.position.set(pos[0] - pivot[0], pos[1] - pivot[1], pos[2] - pivot[2]);
      decorate?.(mesh, piece, pieceName);
      pivotGroup.add(mesh);
    } else {
      pivotGroup.userData.geometryType = 'label';
      pivotGroup.userData.geometryParams = {};
    }

    if (piece.rotation) {
      pivotGroup.rotation.set(piece.rotation[0], piece.rotation[1], piece.rotation[2]);
    }
    if (piece.scale) {
      pivotGroup.scale.set(piece.scale[0], piece.scale[1], piece.scale[2]);
    }

    group.add(pivotGroup);
    pivotMap.set(pieceName, pivotGroup);
  });

  // Second pass: re-parent pieces with `parent` field
  pieces.forEach((piece) => {
    if (!piece.parent) return;
    const pieceName = piece.name;
    const child = pivotMap.get(pieceName);
    const parent = pivotMap.get(piece.parent);
    if (!child || !parent) {
      if (!parent) console.warn(`Parent "${piece.parent}" not found for piece "${pieceName}"`);
      return;
    }
    // Depth check: count ancestors
    let depth = 0;
    let ancestor = parent;
    while (ancestor && ancestor.userData.isPivot) {
      depth++;
      ancestor = ancestor.parent?.userData?.isPivot ? ancestor.parent : null;
    }
    if (depth >= MAX_TEMPLATE_PARENT_DEPTH) {
      console.warn(`Nesting too deep for piece "${pieceName}", max ${MAX_TEMPLATE_PARENT_DEPTH} levels. Skipping re-parent.`);
      return;
    }
    // Compute parent's accumulated position in root-group space
    function absPos(node) {
      const p = new THREE.Vector3();
      let c = node;
      while (c && c !== group) { p.add(c.position); c = c.parent; }
      return p;
    }
    const childAbsPos = child.position.clone();
    const parentAbsPos = absPos(parent);
    // Re-parent: remove from root group, add to parent pivotGroup
    group.remove(child);
    parent.add(child);
    // Convert child position from root-space to parent-local-space
    child.position.copy(childAbsPos).sub(parentAbsPos);
  });

  return group;
}

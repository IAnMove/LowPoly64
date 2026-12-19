import { isGameArt } from '../shared/game-art.js';
import { gameLOD } from './game-lod.js';
import { gameBatches } from './game-batches.js';
import { gameRelief } from '../shared/game-relief.js';
import { Vector3 } from 'three';
import { invalid } from './object-assembly.js';
import { serializedTransform } from './object-review.js';
import { resultHeader, summary, withObject } from './object-report.js';
import { printPixels } from './print-art.js';
import { printFor } from './print-map.js';
import { checkData } from './template-source.js';
import { glbWriter } from './glb-writer.js';
import { tangentArray } from './glb-tangents.js';
import { jointNodes } from './glb-joints.js';
import { zlibSync } from 'three/addons/libs/fflate.module.js';
import { rgbPng } from './rgb-png.js';

function texture({ doc, block }, image, pixels = printPixels(image), normal = false) {
  const { width, height } = image;
  const rgb = new Uint8Array(3 * width * height);
  // Indexed artwork and workshop UVs start at the bottom. PNG and glTF
  // start at the top. Flip both once, including the two unprinted rows.
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const src = (y * width + x) * 4;
    const offset = ((height - 1 - y) * width + x) * 3;
    rgb[offset] = pixels[src];
    // Our flipped V axis also reverses tangent-space +Y.
    rgb[offset + 1] = normal ? 255 - pixels[src + 1] : pixels[src + 1];
    rgb[offset + 2] = pixels[src + 2];
  }
  doc.samplers ??= [];
  const linear=image.filter==='linear',magFilter=linear?9729:9728;
  let sampler=doc.samplers.findIndex(s=>s.magFilter===magFilter);
  if(sampler<0)sampler=doc.samplers.push({magFilter,minFilter:linear?9987:9728,wrapS:33071,wrapT:33071})-1;
  const bufferView = block(rgbPng(width, height, rgb, zlibSync));
  const source = (doc.images ??= []).push({ bufferView, mimeType: 'image/png' }) - 1;
  return { index: (doc.textures ??= []).push({ source, sampler }) - 1 };
}

function physicalMaterial(writer, material, print, maps) {
  const { kind, normalScale, emission, metalness, roughness, decorated } = print.surface;
  const pbr = material.pbrMetallicRoughness;
  pbr.metallicFactor = metalness;
  pbr.roughnessFactor = roughness;
  if (emission) {
    material.emissiveFactor = [emission, emission, emission];
    material.emissiveTexture = pbr.baseColorTexture;
  }
  if (!normalScale) return;
  const key=decorated ? print.id : kind;
  if (!maps.has(key)) {
    const src = print.image;
    const artwork = decorated && {width:src.width,height:src.height,data:printPixels(src)};
    const { width, height, normal, orm } = gameRelief(kind, artwork);
    const image = { width, height, filter: 'linear' };
    maps.set(key, {
      normal: texture(writer, image, normal, true),
      packed: texture(writer, image, orm),
    });
  }
  const { normal, packed } = maps.get(key);
  pbr.metallicRoughnessTexture = packed;
  material.occlusionTexture = packed;
  material.normalTexture = { ...normal, scale: normalScale };
}

function geometry(writer) {
  const { doc, accessor } = writer;
  const materials = new Map(), meshes = new Map(), maps = new Map();
  return (mesh) => {
    const print = printFor(mesh), color = mesh.material.color;
    const name = print?.id ?? 'lambert-' + color.getHexString();
    if (!materials.has(name)) {
      const pbrMetallicRoughness = {
        metallicFactor: 0, roughnessFactor: 1,
        ...(print ? { baseColorTexture: texture(writer, print.image) } : { baseColorFactor: [...color.toArray(), 1] }),
      };
      const material = { name, pbrMetallicRoughness };
      if (print?.surface) physicalMaterial(writer, material, print, maps);
      materials.set(name, doc.materials.push(material) - 1);
    }
    const { attributes: { position, uv, color: tint }, index } = mesh.geometry;
    // In glTF, omitting NORMAL asks importers for flat face normals, just
    // like the editor's flat-shaded Lambert material, even on a shared rim.
    const attributes = { POSITION: accessor(position.array, 3, 34962, true) };
    if (print?.surface) attributes.NORMAL = accessor(mesh.geometry.attributes.normal.array, 3, 34962);
    if (tint) attributes.COLOR_0 = accessor(tint.array, tint.itemSize, 34962);
    if (print) {
      const uvs = uv.array.map((n, i) => i % 2 ? 1 - n : n);
      attributes.TEXCOORD_0 = accessor(uvs, 2, 34962);
      if (print.surface?.normalScale) attributes.TANGENT = accessor(tangentArray({
        positions: position.array, normals: mesh.geometry.attributes.normal.array, uvs, indices: index?.array,
      }), 4, 34962);
    }
    const primitive = { attributes, material: materials.get(name) };
    if (index) primitive.indices = accessor(index.array, 1, 34963);
    const key = JSON.stringify(primitive);
    if (!meshes.has(key)) meshes.set(key, doc.meshes.push({ primitives: [primitive] }) - 1);
    return meshes.get(key);
  };
}

function editableMeshes(writer, ctx, parents) {
  const { doc } = writer;
  const getMesh = geometry(writer);
  for (const { part, children, perCopy } of ctx.rows) {
    for (const [i, pivot] of children.entries()) {
      const parent = parents.get(pivot.name);
      const mesh = pivot.children[0];
      const position = new Vector3().setFromMatrixPosition(mesh.matrixWorld);
      if (parent) position.sub(parent.origin);
      // Inferred ground contact depends on rotated extremities.
      // Leave fixed origins and the actual editor transforms untouched.
      const translation = position.toArray();
      const node = {
        name: pivot.name, mesh: getMesh(mesh),
        translation: ctx.design.origin ? translation : translation.map(serializedTransform),
        rotation: pivot.quaternion.toArray().map(serializedTransform), scale: pivot.scale.toArray(),
        extras: { retrovisor_id: pivot.name, retrovisor_part: part.name, retrovisor_copy: Math.floor(i / perCopy) + 1 },
      };
      (parent?.children ?? doc.scenes[0].nodes).push(doc.nodes.push(node) - 1);
    }
  }
}

// The same GLB bytes in the editor and an offline process. Render a clean
// model from the recipe so UI overlays or a preview pose cannot leak in.
export function buildObjectGLB(input, options = {}) {
  return withObject(input, 'exportGLB', (ctx) => {
    checkData(options);
    if (!options || typeof options !== 'object' || Array.isArray(options) ||
        Object.entries(options).some(([key, value]) => key === 'lod' ? ![0,1,2].includes(value) :
          !['animation', 'game'].includes(key) || typeof value !== 'boolean'))
      invalid('/options', 'Use game and animation (true or false). Optional game lod is 0, 1 or 2.', undefined, 'INVALID_OPTION');
    if (options.lod !== undefined && !options.game)
      invalid('/options/lod', 'Choose game:true to export a level of detail.', undefined, 'INVALID_OPTION');
    if (options.game && !isGameArt(ctx.design.finish))
      invalid('/options/game', 'Choose finish ps2plus or ps3 for a game atlas.', undefined, 'INVALID_OPTION');
    const writer = glbWriter(ctx.group.name);
    const { doc } = writer;
    const parents = jointNodes(writer, ctx, options.animation !== false);
    const pack = replacements => gameBatches(writer, ctx, parents, texture, options.lod, replacements);
    const gameStats = options.lod ? gameLOD(ctx, options.lod, pack) : options.game ? pack() : {};
    if (!options.game) editableMeshes(writer, ctx, parents);
    const glb = writer.finish();
    const { pieceCount, triangles, issues, bounds } = summary(ctx, 'exportGLB');
    const result = {
      ...resultHeader, operation: 'exportGLB', ok: true, issues,
      stats: { pieces: pieceCount, triangles, joints: ctx.joints.length,
        animations: doc.animations?.length ?? 0, textures: doc.images?.length ?? 0,
        materials: doc.materials.length, bytes: glb.length, ...gameStats },
    };
    // The session keeps the exact normalized recipe behind a successful
    // export. Neither the source nor binary arrays belong in a JSON reply.
    return Object.defineProperties(result, {
      glb: { value: glb },
      bounds: { value: bounds },
      design: { value: ctx.design },
    });
  });
}

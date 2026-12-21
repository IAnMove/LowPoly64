import { buildSkinGLB } from '../../src/modules/objects/object-skin.js';

// One skinned mesh instead of an editable assembly. Same Buffer contract
// as exportGLB. The recipe remains the source for any later change.
export function skinGLB(input, options = {}) {
  const built = buildSkinGLB(input, options);
  if (!built.ok) return built;
  const { glb } = built;
  return Object.defineProperty({ ...built }, 'glb', {
    value: Buffer.from(glb.buffer, glb.byteOffset, glb.byteLength),
  });
}

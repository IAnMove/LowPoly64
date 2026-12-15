import { buildObjectGLB } from '../../src/modules/objects/object-glb.js';

// Retain the public Node Buffer contract without copying binary data.
// An application chooses when and where to save the result.
export function exportGLB(input, options = {}) {
  const built = buildObjectGLB(input,options);
  if (!built.ok) return built;
  const { glb } = built;
  return Object.defineProperty({ ...built }, 'glb', {
    value:Buffer.from(glb.buffer,glb.byteOffset,glb.byteLength),
  });
}

// Loaded only when a browser requests canvas materials. The same geometry
// can be sampled and assembled by Node with the default Lambert material.
export { createMaterial } from '../shared/materials.js';
export { configureTexture, rememberTextureTransform, setRetroFilter } from '../shared/textures.js';

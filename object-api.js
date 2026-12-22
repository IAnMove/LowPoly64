// Public Node ESM entry point. Importing it never starts the editor or a server.
export { capabilities, compile, inspect, repair, revise } from './src/modules/objects/object-api.js';
export { draw } from './src/modules/objects/object-drawing.js';
export { drawingGuide } from './src/modules/agent/drawing-guide.js';
export { renderViews } from './server/objects/render-views.js';
export { renderCatalog } from './server/objects/render-catalog.js';
export { matchReference } from './server/objects/match-reference.js';
export { sampleMotion } from './server/objects/sample-motion.js';
export { decorate } from './src/modules/objects/object-detail.js';
export { exportGLB } from './server/objects/export-glb.js';
export { skinGLB } from './server/objects/skin-glb.js';
export { figure, figureGuide } from './src/modules/objects/figure-plan.js';
export { buildRetroMesh as retroMesh } from './src/modules/objects/retro-mesh.js';
export { edit } from './src/modules/objects/object-edit.js';
export { styles } from './src/modules/objects/object-catalog.js';
export { createObjectSession } from './server/objects/object-session.js';

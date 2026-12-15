// Public Node ESM entry point. Importing it never starts the editor or a server.
export { capabilities, compile, inspect, repair, revise } from './src/modules/objects/object-api.js';
export { renderViews } from './server/objects/render-views.js';
export { renderCatalog } from './server/objects/render-catalog.js';
export { matchReference } from './server/objects/match-reference.js';
export { sampleMotion } from './server/objects/sample-motion.js';
export { decorate } from './src/modules/objects/object-detail.js';

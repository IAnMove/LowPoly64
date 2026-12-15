import { COMPONENTS } from './object-components.js';
import { SHAPES } from './object-schema.js';
import { scalePart } from './object-scale.js';

// Substitute one local shape without moving its root, detaching dependent
// parts or copying the model. The replacement owns its appearance.
const placement = new Set(['name','size','at','rotation','attach','mirror','mirrorAbout','repeat','radial']);

export function swapPart(recipe,part,target,fail) {
  if (typeof target!=='string') fail('Name a component or basic shape.');
  const module=recipe.modules?.some(m=>m.name===target);
  const component=module || Object.hasOwn(COMPONENTS,target);
  if (!component && (!SHAPES.includes(target) || target==='lathe'))
    fail('Choose a component, local module or basic shape.', 'UNKNOWN_COMPONENT');
  if (!part.size && !part.use) fail('Replace spans, bands and paths with a full declaration.');
  if (part.size===undefined) scalePart(recipe,part,1,fail);
  for (const key of Object.keys(part)) if (!placement.has(key)) delete part[key];
  if (component) part.use=target;
  else part.shape=target;
}

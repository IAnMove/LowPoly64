import { compileObject } from './object-design.js';

// Size is defined before orientation. Measuring an instance's grounded world
// bounds here would swap axes for an attached wheel and include every repeat.
export function scalePart(recipe, part, factor, fail) {
  const values = Array.isArray(factor) ? factor : [factor,factor,factor];
  if (values.length !== 3 || !values.every((v) => Number.isFinite(v) && v > 0))
    fail('Scale by a positive factor or three positive XYZ factors.');
  let size = part.size;
  if (size === undefined && part.use) {
    const source = compileObject({
      name:'measure', parts:[{ name:'sample', use:part.use }],
      ...(recipe.modules ? {modules:recipe.modules} : {}),
    });
    size = source.layout[0].size;
  }
  if (!Array.isArray(size) || size.length !== 3 || !size.every(Number.isFinite) || part.shape === 'solid')
    fail('Scale a component, a module or a shape with size. Edit cuts and paths directly.');
  part.size = values.map((v, i) => v * size[i]);
}

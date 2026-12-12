import Ajv from 'ajv';
import { assemble, invalid } from './object-assembly.js';
import { COMPONENTS } from './object-components.js';
import { extrude, loft } from './object-forms.js';
import { bevel } from '../viewport/bevel.js';
import { OBJECT_SCHEMA, recipeErrors } from './object-schema.js';

const validate = new Ajv({ allErrors: true }).compile(OBJECT_SCHEMA);

export function isObjectRecipe(value) {
  return (
    value?.format === 'retrovisor-object' ||
    (value?.format === undefined && Array.isArray(value?.parts) && !value.pieces)
  );
}

export function reviseObject(base, changes, remove = []) {
  if (!base) {
    if (remove.length) invalid('/remove', 'requires a base preview.');
    return changes;
  }
  const parts = new Map(base.parts.map((part) => [part.name, part]));
  const modules = new Map((base.modules || []).map((module) => [module.name, module]));
  const seen = new Set();
  for (const module of changes.modules || []) {
    if (seen.has(module.name)) invalid('/modules', 'Conflicting changes to ' + module.name);
    seen.add(module.name);
    modules.set(module.name, module);
  }
  for (const name of remove) {
    if (!parts.delete(name)) invalid('/remove', 'Unknown part ' + name);
  }
  const changed = new Set();
  for (const part of changes.parts || []) {
    if (changed.has(part.name) || remove.includes(part.name))
      invalid('/parts', 'Conflicting changes to ' + part.name);
    changed.add(part.name);
    parts.set(part.name, part);
  }
  return {
    ...base,
    ...changes,
    palette: { ...base.palette, ...changes.palette },
    parts: [...parts.values()],
    ...(modules.size ? { modules: [...modules.values()] } : {}),
  };
}

function geometryFor(part, path) {
  const [width, height, depth] = part.size;
  if (part.profile && part.shape !== 'lathe') invalid(path + '/profile', 'Only lathe uses a profile.');
  const shape = (type, params, scale) => ({ geometry: { type, params }, ...(scale ? { scale } : {}) });
  switch (part.shape) {
    case 'extrude':
      return { geometry: extrude(part, path, invalid), asymmetric: true };
    case 'loft':
      return { geometry: loft(part, path, invalid), asymmetric: true };
    case 'box':
      return shape('cube', { width, height, depth });
    case 'bevel':
      return { geometry: bevel(part.size) };
    case 'wedge':
      return shape('wedge', { width, height, depth });
    case 'pyramid':
      return shape('pyramid', { width: 1, height }, [width, 1, depth]);
    case 'taper':
      return shape(
        'taperedBox',
        {
          widthBottom: 1,
          depthBottom: 1,
          height,
          widthTop: 0.72,
          depthTop: 0.72,
        },
        [width, 1, depth],
      );
    case 'cylinder':
      return shape('cylinder', { radiusTop: 0.5, radiusBottom: 0.5, height, radialSegments: 8 }, [
        width,
        1,
        depth,
      ]);
    case 'hex':
      return shape('cylinder', { radiusTop: 0.5, radiusBottom: 0.5, height, radialSegments: 6 }, [
        (width * 2) / Math.sqrt(3),
        1,
        depth,
      ]);
    case 'cone':
      return shape('cone', { radius: 0.5, height, radialSegments: 8 }, [width, 1, depth]);
    case 'sphere':
      return shape('sphere', { radius: 0.5, widthSegments: 8, heightSegments: 6 }, part.size);
    case 'ring':
      return shape('torus', { radius: 2, tube: 0.5, radialSegments: 4, tubularSegments: 12 }, [
        width / 5,
        height / 5,
        depth,
      ]);
    case 'hoop':
      return shape('torus', { radius: 14.5, tube: 0.5, radialSegments: 4, tubularSegments: 12 }, [
        width / 30,
        height / 30,
        depth,
      ]);
    case 'lathe': {
      const points = part.profile;
      if (
        !points ||
        points[0][1] !== 0 ||
        points.at(-1)[1] !== 1 ||
        !points.some(([radius]) => radius === 1) ||
        points.some(
          ([radius, y], i) => (i && y <= points[i - 1][1]) || (i && i < points.length - 1 && !radius),
        )
      ) {
        invalid(
          path + '/profile',
          'Use [radius,height] pairs with height increasing from 0 to 1, maximum radius 1 and positive interior radii.',
        );
      }
      return shape('lathe', { points: points.map(([r, y]) => [r / 2, (y - 0.5) * height]), segments: 8 }, [
        width,
        1,
        depth,
      ]);
    }
  }
}

export function compileObject(recipe) {
  if (!validate(recipe)) {
    const errors = recipeErrors(validate.errors, recipe).map((error) => ({
      path:
        (error.instancePath || '') +
          (error.params.additionalProperty ? '/' + error.params.additionalProperty : '') || '/',
      message:
        error.message +
        (error.params.allowedValues ? ' (' + error.params.allowedValues.join(', ') + ')' : ''),
    }));
    invalid(errors[0].path, errors[0].message, errors);
  }
  const assembled = assemble(recipe, geometryFor);
  if (recipe.motion) {
    const { target, pivot, kind, amount } = recipe.motion;
    const row = assembled.layout.find(item => item.name === target);
    if (!row) invalid('/motion/target', 'Choose an existing root part.');
    if (pivot && !assembled.layout.some(item => item.name === pivot))
      invalid('/motion/pivot', 'Choose an existing root part.');
    if (pivot && recipe.motion.independent) invalid('/motion/pivot', 'Use a shared pivot or independent centers.');
    if (row.pieces > (kind === 'lift' ? 64 : 32)) invalid('/motion/target', 'Choose a smaller assembly (64 tracks maximum).');
    if (amount === 0 || (kind === 'lift' && Math.abs(amount) > 100))
      invalid('/motion/amount', 'Use a nonzero amount. Maximum travel is 100.');
  }
  return assembled;
}

// Derive the catalog from the finished geometry, including all internal copies.
let catalog;
export function getComponentList() {
  return (catalog ??= Object.entries(COMPONENTS).map(([id, { es, en }]) => {
    const [{ size, triangles, pieces }] = compileObject({
      name: id,
      parts: [{ name: 'sample', use: id }],
    }).layout;
    return { id, es, en, size, triangles, pieces };
  }));
}

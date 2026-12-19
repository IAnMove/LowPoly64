import Ajv from 'ajv';
import { invalid } from './object-assembly.js';
import { assembleAsset } from './asset-geometry.js';
import { COMPONENTS } from './object-components.js';
import { extrude, loft } from './object-forms.js';
import { bevel } from '../viewport/bevel.js';
import { rectangularSolid } from './solid.js';
import { OBJECT_SCHEMA, recipeErrors } from './object-schema.js';

const validate = new Ajv({ allErrors: true }).compile(OBJECT_SCHEMA);

export function isObjectRecipe(value) {
  return (
    value?.format === 'retrovisor-object' ||
    (value?.format === undefined && (Array.isArray(value?.parts) || typeof value?.template === 'string'
      || typeof value?.program === 'string') && !value.pieces)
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
    if (!parts.delete(name)) invalid('/remove', 'Unknown part ' + name,undefined,'UNKNOWN_PART');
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
    palette: { ...(changes.style ? {} : base.palette), ...changes.palette },
    parts: [...parts.values()],
    ...(modules.size ? { modules: [...modules.values()] } : {}),
  };
}

function geometryFor(part, path, tier = 0) {
  const [width, height, depth] = part.size;
  if (part.shape !== 'lathe' && (part.capBottom!==undefined || part.capTop!==undefined))
    invalid(path + (part.capBottom!==undefined?'/capBottom':'/capTop'), 'Only lathe uses flat end caps.');
  if (part.profile && part.shape !== 'lathe') invalid(path + '/profile', 'Only lathe uses a profile.');
  if (part.chamfer !== undefined && part.shape !== 'bevel') invalid(path + '/chamfer','Only bevel uses a chamfer.');
  if (part.colors && !part.repeat && !part.radial) invalid(path + '/colors','Provide a row, grid or radial array to cycle colors.');
  const shape = (type, params, scale) => ({ geometry: { type, params }, ...(scale ? { scale } : {}) });
  switch (part.shape) {
    case 'solid':
      return { geometry: rectangularSolid(part, path, invalid), asymmetric: true };
    case 'extrude':
      return { geometry: extrude(part, path, invalid, tier), asymmetric: true };
    case 'loft':
      return { geometry: loft(part, path, invalid), asymmetric: true };
    case 'box':
      return shape('cube', { width, height, depth });
    case 'bevel':
      return { geometry: bevel(part.size,part.chamfer) };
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
      return shape('lathe', {
        points: points.map(([r, y]) => [r / 2, (y - 0.5) * height]), segments: 8,
        ...(part.capTop ? { capTop:true } : {}),
        ...(part.capBottom ? { capBottom:true } : {}),
      }, [width, 1, depth]);
    }
  }
}

export function compileObject(recipe) {
  if (!validate(recipe)) {
    const errors = recipeErrors(validate.errors, recipe).map((error) => ({
      path:
        (error.instancePath || '') +
          (error.params.additionalProperty !== undefined
            ? '/' + error.params.additionalProperty.replaceAll('~','~0').replaceAll('/','~1') : '') || '/',
      keyword: error.keyword,
      params: error.params,
      message:
        error.message +
        (error.params.allowedValues ? ' (' + error.params.allowedValues.join(', ') + ')' : ''),
    }));
    invalid(errors[0].path, errors[0].message, errors);
  }
  const assembled = assembleAsset(recipe, geometryFor);
  if (recipe.motion) {
    const drives = [recipe.motion, ...(recipe.motion.followers || [])];
    const targets = new Set(drives.map((d) => d.target));
    if (targets.size !== drives.length)
      invalid('/motion/followers', 'Each moving assembly needs a unique target.');
    // A hub spinning in place retains a stationary center. A set of
    // surface-mounted spokes may explicitly use that same center.
    function sharesAxle(target,pivot,drive) {
      const part=recipe.parts.find(p=>p.name===target);
      const hub=drives.find(d=>d.target===pivot);
      return part?.attach?.surface && part.attach.to===pivot && part.radial?.pivot===pivot &&
        part.radial.axis===drive.axis && hub?.axis===drive.axis && !drive.pivotFace &&
        drive.kind==='spin' && hub.kind==='spin' && !hub.independent && !hub.pivotFace &&
        (!hub.pivot || hub.pivot===hub.target);
    }
    let cost = 0;
    drives.forEach(({ target, pivot, pivotFace, kind, amount, independent }, index) => {
      const path = index ? '/motion/followers/' + (index - 1) : '/motion';
      const row = assembled.layout.find((item) => item.name === target);
      if (!row) invalid(path + '/target', 'Choose an existing root part.');
      if (pivot && !assembled.layout.some((item) => item.name === pivot))
        invalid(path + '/pivot', 'Choose an existing root part.');
      if (pivotFace && !['hinge','swing','spin'].includes(kind))
        invalid(path+'/pivotFace','A face pivot supports hinge, swing and spin.');
      if (pivot && (independent || (pivot !== target && targets.has(pivot) && !sharesAxle(target,pivot,drives[index]))))
        invalid(path + '/pivot', 'Use a stationary pivot or independent centers.');
      if (kind === 'orbit' && (!pivot || pivot === target))
        invalid(path + '/pivot', 'Orbit needs a separate pivot.');
      if (kind === 'orbit') {
        const anchor = assembled.layout.find((item) => item.name === pivot);
        if (row.center.every((v, i) => 'xyz'[i] === (drives[index].axis || 'y') || v === anchor.center[i]))
          invalid(path + '/pivot', 'Choose a pivot off the orbit axis.');
      }
      cost += row.pieces * (kind === 'lift' || kind === 'orbit' ? 1 : 2);
      if (cost > 64) invalid(path + '/target', 'Choose a smaller assembly (64 tracks maximum).',undefined,'GEOMETRY_LIMIT');
      if (amount === 0 || (kind === 'lift' && Math.abs(amount) > 100))
        invalid(path + '/amount', 'Use a nonzero amount. Maximum travel is 100.',undefined,'OUT_OF_RANGE');
    });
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

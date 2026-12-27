// A drawing can be anywhere on its grid. What is built from it has its origin in the middle of its base.
import { buildObject, disposeObject, objectSource } from '../objects/object-review.js';

/** The named points of a drawing, in centimetres, seen from the origin of the thing that is built from it. */
export function fromBase(points, design) {
  if (!points || typeof points !== 'object') return points;
  const built = buildObject(design), { baseCenter } = objectSource(built);
  disposeObject(built);
  return Object.fromEntries(Object.entries(points).map(([name, at]) => [name, Array.isArray(at) ? at.map((v, axis) => v - 100 * (baseCenter[axis] ?? 0)) : at]));
}

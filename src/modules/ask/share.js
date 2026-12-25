// One thing carried by several characters: they stand around it, face it and
// have it between their hands.
import { Quaternion, Vector3 } from 'three';
import { state } from '../shared/state.js';
import { selectMesh } from '../viewport/selection.js';
import { around, bounds, comeForward, freeSpot } from './place.js';

const UP = new Vector3(0, 1, 0);

// Where the hands of a character are, seen from its own feet: how high and how far ahead.
function reach(group) {
  group.updateMatrixWorld(true);
  const hands = [], at = group.getWorldPosition(new Vector3());
  group.traverse(node => { if (/^(Left|Right)Hand$/.test(node.name)) hands.push(node.getWorldPosition(new Vector3())); });
  const box = bounds(group), size = box.getSize(new Vector3());
  if (hands.length < 2) return { ahead: size.z / 2, high: size.y * 0.4, wide: size.x };
  const middle = hands.reduce((sum, hand) => sum.add(hand), new Vector3()).divideScalar(hands.length);
  return { ahead: Math.hypot(middle.x - at.x, middle.z - at.z), high: middle.y - at.y, wide: size.x };
}

/** Moves `thing` and its `carriers` together. `spots` are the places that the scene kept for the carriers. */
export function share(thing, carriers, spots = []) {
  const all = [thing, ...carriers], others = state.userObjects.children.filter(group => !all.includes(group));
  const target = state.orbitControls.target, toCamera = state.camera.position.clone().sub(target).setY(0);
  if (toCamera.lengthSq() < 1e-6) toCamera.set(0, 0, 1);
  toCamera.normalize();
  // First everything around the origin: the long side of the thing runs across the view.
  for (const group of all) { group.position.set(0, 0, 0); group.quaternion.identity(); }
  let box = bounds(thing), size = box.getSize(new Vector3());
  if (size.z > size.x * 1.15) {
    thing.rotation.y = Math.PI / 2;
    box = bounds(thing);
    size = box.getSize(new Vector3());
  }
  const hands = carriers.map(reach), side = i => i % 2 ? 1 : -1, high = [-1, 1].map(s => {
    const mine = hands.filter((_, i) => side(i) === s);
    return mine.reduce((sum, hand) => sum + hand.high, 0) / mine.length;
  });
  const grip = Math.min(size.x * 0.08, 0.12), rows = Math.ceil(carriers.length / 2);
  carriers.forEach((group, i) => {
    const row = Math.floor(i / 2) - (rows - 1) / 2;
    group.rotation.y = -side(i) * Math.PI / 2;
    group.position.set(side(i) * (size.x / 2 - grip + hands[i].ahead), 0, row * Math.max(hands[i].wide * 1.05, size.z * 0.6));
  });
  // Held a little under its middle. When one end is higher, it leans.
  const lean = Math.max(-0.5, Math.min(0.5, Math.atan2(high[1] - high[0], Math.max(size.x, 0.1))));
  const middle = box.getCenter(new Vector3()), hold = new Vector3(middle.x, box.min.y + size.y * 0.42, middle.z);
  const tilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), lean);
  thing.quaternion.premultiply(tilt);
  thing.position.set(0, Math.max((high[0] + high[1]) / 2, size.y * 0.42 + 0.02), 0).sub(hold.applyQuaternion(tilt));
  // Then the whole set goes to its place, turned a little to the camera.
  const turn = new Quaternion().setFromAxisAngle(UP, Math.atan2(toCamera.x, toCamera.z) + 0.3);
  for (const group of all) { group.position.applyQuaternion(turn); group.quaternion.premultiply(turn); }
  const whole = bounds(...all), half = whole.getSize(new Vector3()).multiplyScalar(0.5), centre = whole.getCenter(new Vector3());
  const kept = spots.filter(Boolean), mean = key => kept.reduce((sum, spot) => sum + spot[key], 0) / kept.length;
  const spot = kept.length ? { x: mean('x'), y: mean('y'), z: mean('z') } : null, walls = around(others, half.y * 2);
  const { x, z } = spot ? comeForward(spot, half, walls, toCamera) : others.length ? freeSpot(half, walls, target, toCamera) : { x: 0, z: 0 };
  for (const group of all) {
    group.position.add(new Vector3(x - centre.x, (spot?.y ?? 0) - whole.min.y, z - centre.z));
    group.updateMatrixWorld(true);
  }
  selectMesh(thing);
}

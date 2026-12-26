// Gives each thing of a place its own ground. Models say where things stand
// before they know how wide they are, and two houses end up in the same place.
import { Box3, Vector3 } from 'three';

const SAMPLES = 5, CROWDED = 0.3, WAYS = 16, STEP = 0.5, FAR = 60;
const at = i => (i + 0.5) / SAMPLES, point = new Vector3();

/** The box of each piece of a thing. One that was sculpted is a single mesh and remembers those of its pieces. */
export function boxesOf(group) {
  const boxes = [];
  const visit = node => {
    if (node.userData.clay?.boxes) for (const [min, max] of node.userData.clay.boxes) boxes.push(new Box3(new Vector3(...min), new Vector3(...max)).applyMatrix4(node.matrixWorld));
    else if (node.isMesh && !node.userData.isProxy) boxes.push(new Box3().setFromObject(node, true));
    else node.children.forEach(visit);
  };
  visit(group);
  return boxes.filter(box => !box.isEmpty());
}

// The solid parts of a group. A tent, an arch or a table is open between them.
export function solids(group) {
  group.updateWorldMatrix(true, true);
  const box = new Box3(), parts = [];
  for (const own of boxesOf(group)) {
    parts.push(own);
    box.union(own);
  }
  return { box, parts };
}

// How much of one thing is inside another, from 0 to 1.
export function buried(small, big) {
  if (!small.box.intersectsBox(big.box)) return 0;
  const near = big.parts.filter(part => part.intersectsBox(small.box));
  if (!near.length) return 0;
  const { min, max } = small.box;
  let inside = 0;
  for (let i = 0; i < SAMPLES; i++) for (let j = 0; j < SAMPLES; j++) for (let k = 0; k < SAMPLES; k++) {
    point.set(min.x + (max.x - min.x) * at(i), min.y + (max.y - min.y) * at(j), min.z + (max.z - min.z) * at(k));
    if (near.some(part => part.containsPoint(point))) inside++;
  }
  return inside / SAMPLES ** 3;
}

const plan = ({ box }) => (box.max.x - box.min.x) * (box.max.z - box.min.z);
const height = ({ box }) => box.max.y - box.min.y;
// A road, a square or a lake is there to have things on it.
const isGround = thing => height(thing) < 0.35 || height(thing) < Math.sqrt(plan(thing)) * 0.12;
const shifted = ({ box, parts }, x, z) => { const by = new Vector3(x, 0, z); return { box: box.clone().translate(by), parts: parts.map(part => part.clone().translate(by)) }; };
const crowds = (a, b) => (plan(a) < plan(b) ? buried(a, b) : buried(b, a)) > CROWDED;
// Between two that had to be parted there is a passage, wider between buildings.
const apart = (a, b) => {
  const gap = Math.min(4, Math.min(height(a), height(b)) * 0.15);
  return a.box.max.x + gap <= b.box.min.x || b.box.max.x + gap <= a.box.min.x || a.box.max.z + gap <= b.box.min.z || b.box.max.z + gap <= a.box.min.z;
};

// The way to a free place, the nearest one, better sideways or back than towards the viewer.
function wayOut(thing, others) {
  let best;
  for (let far = STEP; far <= FAR && !(best && far >= best.cost); far += STEP)
    for (let i = 0; i < WAYS; i++) {
      const angle = i / WAYS * Math.PI * 2, x = Math.cos(angle) * far, z = Math.sin(angle) * far, cost = far * (z > 0.01 ? 1 + 0.6 * z / far : 1);
      if (best && cost >= best.cost) continue;
      const moved = { box: thing.box.clone().translate(point.set(x, 0, z)) };
      if (others.every(other => apart(moved, other))) best = { x, z, cost };
    }
  return best;
}

// Where each thing has to move, as { x, z }. The widest ones choose first, and
// what stands on another thing goes with it.
export function spread(things) {
  const moves = things.map(() => ({ x: 0, z: 0 })), settled = [];
  const onFloor = things.map(thing => thing.box.min.y < 0.3), loose = things.map((_, i) => i).filter(i => onFloor[i] && !isGround(things[i])).sort((a, b) => plan(things[b]) - plan(things[a]));
  for (const i of loose) {
    let thing = things[i];
    if (settled.some(other => crowds(thing, other))) {
      const way = wayOut(thing, settled);
      if (way) {
        moves[i] = { x: way.x, z: way.z };
        thing = shifted(thing, way.x, way.z);
      }
    }
    settled.push(thing);
  }
  things.forEach((thing, i) => {
    if (onFloor[i]) return;
    thing.box.getCenter(point);
    const under = loose.filter(j => things[j].box.min.x < point.x && things[j].box.max.x > point.x && things[j].box.min.z - 0.3 < point.z && things[j].box.max.z + 0.3 > point.z)
      .sort((a, b) => Math.abs(things[a].box.max.y - thing.box.min.y) - Math.abs(things[b].box.max.y - thing.box.min.y))[0];
    if (under !== undefined) moves[i] = { ...moves[under] };
  });
  return moves;
}

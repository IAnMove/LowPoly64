import { Box3, Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { compileAnimation } from '../animation/animation.js';

// Pick the equivalent XYZ angles nearest to the preceding key. A continuous
// turn must not reverse direction at the Euler wrap boundary.
function continuousEuler(q, previous) {
  const { x, y, z } = new Euler().setFromQuaternion(q);
  const turn = 2 * Math.PI;
  const choices = [[x,y,z], [x + Math.PI, Math.PI - y, z + Math.PI]];
  const distance = vector => vector.reduce((sum, n, i) => sum + (n - previous[i]) ** 2, 0);
  return choices.map(vector => vector.map((n,i) => n + turn * Math.round((previous[i]-n) / turn)))
    .sort((a,b) => distance(a) - distance(b))[0];
}

export function bindObjectMotion(group, layout, motion, copies = 1) {
  const { target, pivot = target, kind, axis = 'y', seconds = 2, amount } = motion;
  const assemblies = new Map();
  let start = 0;
  for (const row of layout) {
    assemblies.set(row.name, group.children.slice(start, start + row.pieces));
    start += row.pieces;
  }
  const nodes = assemblies.get(target);
  const count = motion.independent ? copies : 1;
  const perCopy = nodes.length / count;
  const centers = Array.from({ length:count }, (_, index) => {
    const bounds = new Box3();
    const anchors = motion.independent ? nodes.slice(index * perCopy, (index + 1) * perCopy) : assemblies.get(pivot);
    for (const node of anchors) bounds.expandByObject(node, true);
    return bounds.getCenter(new Vector3());
  });
  const direction = new Vector3();
  direction[axis] = 1;
  const tracks = [];
  const steps = 32;
  for (const [index, node] of nodes.entries()) {
    const center = centers[Math.floor(index / perCopy)];
    const position = [], rotation = [];
    let angles = node.rotation.toArray().slice(0, 3);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, time = seconds * t;
      const p = node.position.clone();
      if (kind === 'lift') {
        p.addScaledVector(direction, (amount ?? .3) * .5 * (1 - Math.cos(2 * Math.PI * t)));
      } else {
        const degrees = kind === 'spin' ? (amount < 0 ? -360 : 360) * t : (amount ?? 35) * Math.sin(2 * Math.PI * t);
        const q = new Quaternion().setFromAxisAngle(direction, MathUtils.degToRad(degrees));
        p.sub(center).applyQuaternion(q).add(center);
        angles = continuousEuler(q.multiply(node.quaternion), angles);
        rotation.push({ time, value: angles });
      }
      position.push({ time, value: p.toArray() });
    }
    if (!rotation.length || position.some(key => key.value.some((v, i) => Math.abs(v - position[0].value[i]) > 1e-7)))
      tracks.push({ target: node.name, property: 'position', keyframes: position });
    if (rotation.length) tracks.push({ target: node.name, property: 'rotation', keyframes: rotation });
  }
  const definition = { name: target + '_' + kind, duration: seconds, loop: true, tracks };
  group.userData.animations = [definition];
  group.userData.animationClips = [compileAnimation(definition, group)];
}

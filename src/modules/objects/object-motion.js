import { Box3, Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { compileAnimation } from '../animation/animation.js';

// Pick the equivalent XYZ angles nearest to the preceding key. A continuous
// turn must not reverse direction at the Euler wrap boundary.
function continuousEuler(q, previous) {
  const { x, y, z } = new Euler().setFromQuaternion(q);
  const turn = 2 * Math.PI;
  const choices = [
    [x, y, z],
    [x + Math.PI, Math.PI - y, z + Math.PI],
  ];
  const distance = (vector) => vector.reduce((sum, n, i) => sum + (n - previous[i]) ** 2, 0);
  return choices
    .map((vector) => vector.map((n, i) => n + turn * Math.round((previous[i] - n) / turn)))
    .sort((a, b) => distance(a) - distance(b))[0];
}

export function bindObjectMotion(group, layout, motion, copies = 1) {
  const assemblies = new Map();
  let start = 0;
  for (const row of layout) {
    assemblies.set(row.name, group.children.slice(start, start + row.pieces));
    start += row.pieces;
  }
  const tracks = [motion, ...(motion.followers || [])].flatMap((drive) =>
    driveTracks(
      assemblies,
      drive,
      motion.seconds ?? 2,
      copies instanceof Map ? copies.get(drive.target) : copies,
    ),
  );
  const definition = {
    name: motion.target + '_' + motion.kind,
    duration: motion.seconds ?? 2,
    loop: true,
    tracks,
  };
  group.userData.animations = [definition];
  group.userData.animationClips = [compileAnimation(definition, group)];
}

function driveTracks(assemblies, motion, seconds, copies) {
  const { target, pivot = target, kind, axis = 'y', amount, cycles = 1 } = motion;
  const nodes = assemblies.get(target);
  const count = motion.independent ? copies : 1;
  const perCopy = nodes.length / count;
  const centers = Array.from({ length: count }, (_, index) => {
    const bounds = new Box3();
    const anchors = motion.independent
      ? nodes.slice(index * perCopy, (index + 1) * perCopy)
      : assemblies.get(pivot);
    for (const node of anchors) bounds.expandByObject(node, true);
    return bounds.getCenter(new Vector3());
  });
  const direction = new Vector3();
  direction[axis] = 1;
  const tracks = [];
  const origin = new Box3();
  if (kind === 'orbit') for (const node of nodes) origin.expandByObject(node, true);
  const crank = origin.getCenter(new Vector3()).sub(centers[0]);
  const steps = 32 * cycles;
  for (const [index, node] of nodes.entries()) {
    const center = centers[Math.floor(index / perCopy)];
    const position = [],
      rotation = [];
    let angles = node.rotation.toArray().slice(0, 3);
    for (let i = 0; i <= steps; i++) {
      const t = (i * cycles) / steps,
        time = (seconds * i) / steps;
      const p = node.position.clone();
      if (kind === 'lift') {
        p.addScaledVector(direction, (amount ?? 0.3) * 0.5 * (1 - Math.cos(2 * Math.PI * t)));
      } else {
        const degrees =
          kind === 'spin' || kind === 'orbit'
            ? (amount < 0 ? -360 : 360) * t
            : kind === 'hinge'
              ? (amount ?? 90) * 0.5 * (1 - Math.cos(2 * Math.PI * t))
              : (amount ?? 35) * Math.sin(2 * Math.PI * t);
        const q = new Quaternion().setFromAxisAngle(direction, MathUtils.degToRad(degrees));
        if (kind === 'orbit') p.add(crank.clone().applyQuaternion(q).sub(crank));
        else p.sub(center).applyQuaternion(q).add(center);
        if (kind !== 'orbit') {
          angles = continuousEuler(q.multiply(node.quaternion), angles);
          rotation.push({ time, value: angles });
        }
      }
      position.push({ time, value: p.toArray() });
    }
    if (
      !rotation.length ||
      position.some((key) => key.value.some((v, i) => Math.abs(v - position[0].value[i]) > 1e-7))
    )
      tracks.push({ target: node.name, property: 'position', keyframes: position });
    if (rotation.length) tracks.push({ target: node.name, property: 'rotation', keyframes: rotation });
  }
  return tracks;
}

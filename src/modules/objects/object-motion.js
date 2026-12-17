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
  const joints = [];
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
      joints,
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
  return joints;
}

const faceAxis = {
  left:['x','min'], right:['x','max'], bottom:['y','min'], top:['y','max'], back:['z','min'], front:['z','max'],
};

// A single inclined door rotates about the center of its *local* edge.
// A multi-piece module has no shared local frame, so use its assembly bounds.
function pivotPoint(nodes, face) {
  const box = new Box3();
  if (face && nodes.length===1) {
    const mesh=nodes[0].children[0];
    const [axis,end]=faceAxis[face];
    box.setFromBufferAttribute(mesh.geometry.attributes.position);
    const point=box.getCenter(new Vector3());
    point[axis]=box[end][axis];
    return point.applyMatrix4(mesh.matrixWorld);
  }
  for (const node of nodes) box.expandByObject(node,true);
  const point=box.getCenter(new Vector3());
  if (face) {
    const [axis,end]=faceAxis[face];
    point[axis]=box[end][axis];
  }
  return point;
}

// Shared by the editor and the binary exporter. Lift samples are in scene
// units and every other drive uses degrees around a fixed assembly axis.
export function driveFrames({ kind, travel, seconds, cycles }) {
  // Keep the 240-key editor limit, including the final key. Every
  // quarter-cycle remains an exact sample for hinges and swings.
  const steps = (cycles<=6 ? 32 : 24) * cycles;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = (i * cycles) / steps;
    const value = kind === 'spin' || kind === 'orbit' ? travel * t
      : kind === 'swing' ? travel * Math.sin(2 * Math.PI * t)
      : travel * 0.5 * (1 - Math.cos(2 * Math.PI * t));
    return { time: (seconds * i) / steps, value };
  });
}

function driveTracks(assemblies, motion, seconds, copies, joints) {
  const { target, pivot = target, kind, axis = 'y', amount, cycles = 1 } = motion;
  const nodes = assemblies.get(target);
  const count = motion.independent ? copies : 1;
  const perCopy = nodes.length / count;
  const centers = Array.from({ length: count }, (_, index) => {
    const anchors = motion.independent
      ? nodes.slice(index * perCopy, (index + 1) * perCopy)
      : assemblies.get(pivot);
    return pivotPoint(anchors,motion.pivotFace);
  });
  const direction = new Vector3();
  direction[axis] = 1;
  const travel = kind === 'spin' || kind === 'orbit' ? (amount < 0 ? -360 : 360)
    : amount ?? (kind === 'lift' ? 0.3 : kind === 'hinge' ? 90 : 35);
  const range = kind === 'swing' ? [-Math.abs(travel), Math.abs(travel)] : [Math.min(0, travel), Math.max(0, travel)];
  centers.forEach((point, index) => {
    joints.push({
      target, kind, axis, direction: direction.toArray(), pivot: point.toArray(), range, travel, seconds, cycles,
      unit: kind === 'lift' ? 'scene unit' : 'degrees',
      ...(motion.pivotFace ? {pivotFace:motion.pivotFace} : {}),
      pieces: nodes.slice(index * perCopy, (index + 1) * perCopy).map((node) => node.name),
    });
  });
  const tracks = [];
  const origin = new Box3();
  if (kind === 'orbit') for (const node of nodes) origin.expandByObject(node, true);
  const crank = origin.getCenter(new Vector3()).sub(centers[0]);
  const frames = driveFrames({ kind, travel, seconds, cycles });
  for (const [index, node] of nodes.entries()) {
    const center = centers[Math.floor(index / perCopy)];
    const position = [],
      rotation = [];
    let angles = node.rotation.toArray().slice(0, 3);
    for (const { time, value } of frames) {
      const p = node.position.clone();
      if (kind === 'lift') {
        p.addScaledVector(direction, value);
      } else {
        const q = new Quaternion().setFromAxisAngle(direction, MathUtils.degToRad(value));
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

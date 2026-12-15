import { Box3, MathUtils, Quaternion, Vector3 } from 'three';
import { driveFrames } from '../../src/modules/objects/object-motion.js';

// Rigid objects need editable transform parents. One pivot per assembly or
// independent copy lets Blender rotate a whole wheel with a single control.
export function jointNodes(writer, { group, joints }, animation) {
  const { doc, accessor } = writer;
  const byName = new Map(group.children.map((node) => [node.name, node]));
  const parents = new Map();
  const clip = { name: group.userData.animations?.[0]?.name, samplers: [], channels: [] };
  const names = new Set(byName.keys());
  function node(name, translation, extras, children = doc.scenes[0].nodes) {
    while (names.has(name)) name += '_';
    names.add(name);
    const item = { name, translation, children: [], extras };
    const index = doc.nodes.push(item) - 1;
    children.push(index);
    return { index, children: item.children };
  }
  function channel(index, path, input, values) {
    const output = accessor(values, path === 'rotation' ? 4 : 3);
    const sampler = clip.samplers.push({ input, output, interpolation: 'LINEAR' }) - 1;
    clip.channels.push({ sampler, target: { node: index, path } });
  }
  for (const [i, joint] of joints.entries()) {
    const { target, axis, direction, pivot, pieces, range, seconds, kind, cycles, travel, unit } = joint;
    const center = new Vector3(...pivot), vector = new Vector3(...direction);
    const control = node('rv_joint_' + (i + 1) + '_' + target, pivot, {
      retrovisor_role: 'joint', retrovisor_target: target, retrovisor_axis: axis,
      retrovisor_kind: kind, retrovisor_pivot: pivot, retrovisor_range: range,
      retrovisor_seconds: seconds, retrovisor_cycles: cycles, retrovisor_travel: travel,
      retrovisor_unit: unit, ...(joint.pivotFace ? { retrovisor_face: joint.pivotFace } : {}),
    });
    let parent = control, origin = center;
    if (kind === 'orbit') {
      // A crank revolves about the stationary pivot. Counter-rotate its
      // carrier so the transported assembly retains its orientation.
      const bounds = new Box3();
      for (const id of pieces) bounds.expandByObject(byName.get(id), true);
      origin = bounds.getCenter(new Vector3());
      parent = node('rv_carrier_' + (i + 1), origin.clone().sub(center).toArray(),
        { retrovisor_role: 'carrier' }, control.children);
    }
    for (const id of pieces) parents.set(id, { children: parent.children, origin });
    if (!animation) continue;
    const frames = driveFrames(joint);
    const input = accessor(frames.map(({ time }) => time), 1, undefined, true);
    if (kind === 'lift') {
      channel(control.index, 'translation', input, frames.flatMap(({ value }) =>
        center.clone().addScaledVector(vector, value).toArray()));
    } else {
      const rotations = (sign) => frames.flatMap(({ value }) =>
        new Quaternion().setFromAxisAngle(vector, sign * MathUtils.degToRad(value)).toArray());
      channel(control.index, 'rotation', input, rotations(1));
      if (kind === 'orbit') channel(parent.index, 'rotation', input, rotations(-1));
    }
  }
  if (clip.channels.length) doc.animations = [clip];
  return parents;
}

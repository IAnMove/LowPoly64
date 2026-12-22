import * as THREE from 'three';

const quaternion = (euler) => new THREE.Quaternion().setFromEuler(euler);

// Moves several objects with one gizmo. Everything is measured from the start
// of the drag and in world axes, so pieces inside a rotated or scaled group
// follow the gizmo on screen instead of the axes of their group.
export function beginMultiTransform(objects, proxy) {
  const start = {
    position: proxy.position.clone(),
    turn: quaternion(proxy.rotation).invert(),
    scale: proxy.scale.clone(),
  };
  const depth = (object) => {
    let count = 0;
    for (let node = object.parent; node; node = node.parent) count += 1;
    return count;
  };
  // Parents first: a selected child of a selected group needs its new place.
  const items = [...objects].sort((a, b) => depth(a) - depth(b)).map((object) => {
    object.updateWorldMatrix(true, false);
    return {
      object,
      position: object.getWorldPosition(new THREE.Vector3()),
      turn: object.getWorldQuaternion(new THREE.Quaternion()),
      scale: object.scale.clone(),
    };
  });

  const place = (object, position) => {
    object.parent.updateWorldMatrix(true, false);
    object.position.copy(object.parent.worldToLocal(position));
  };

  return function apply(mode) {
    if (mode === 'translate') {
      const delta = proxy.position.clone().sub(start.position);
      for (const { object, position } of items) place(object, position.clone().add(delta));
    } else if (mode === 'rotate') {
      const turn = quaternion(proxy.rotation).multiply(start.turn);
      for (const item of items) {
        const offset = item.position.clone().sub(start.position).applyQuaternion(turn);
        place(item.object, offset.add(start.position));
        const parentTurn = item.object.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
        item.object.quaternion.copy(parentTurn.multiply(turn).multiply(item.turn));
      }
    } else if (mode === 'scale') {
      const factor = proxy.scale.clone();
      for (const axis of ['x', 'y', 'z']) factor[axis] = start.scale[axis] ? factor[axis] / start.scale[axis] : 1;
      for (const { object, position, scale } of items) {
        object.scale.copy(scale).multiply(factor);
        place(object, position.clone().sub(start.position).multiply(factor).add(start.position));
      }
    }
  };
}

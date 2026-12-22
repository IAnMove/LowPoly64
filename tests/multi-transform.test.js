import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { beginMultiTransform } from '../src/modules/viewport/multi-transform.js';

const near = (actual, expected, message) => expected.forEach((value, i) =>
  assert.ok(Math.abs(actual.getComponent(i) - value) < 1e-9, `${message}: ${actual.toArray()} vs ${expected}`));
const world = (object) => { object.updateWorldMatrix(true, false); return object.getWorldPosition(new THREE.Vector3()); };

function rotatedGroup() {
  const scene = new THREE.Group(), group = new THREE.Group(), a = new THREE.Object3D(), b = new THREE.Object3D(), proxy = new THREE.Object3D();
  group.position.set(5, 0, 0);
  group.rotation.y = Math.PI / 2;
  group.scale.setScalar(2);
  a.position.set(1, 0, 0);
  b.position.set(-1, 0, 0);
  scene.add(group);
  group.add(a, b);
  proxy.position.set(5, 0, 0);
  return { scene, group, a, b, proxy };
}

test('pieces of a rotated and scaled group follow the gizmo in world axes', () => {
  const { a, b, proxy } = rotatedGroup();
  near(world(a), [5, 0, -2], 'start');
  const apply = beginMultiTransform([a, b], proxy);
  proxy.position.x += 1;
  apply('translate');
  proxy.position.x += 1;
  apply('translate');
  near(world(a), [7, 0, -2], 'a');
  near(world(b), [7, 0, 2], 'b');
});

test('turning a selection spins it around the gizmo and keeps every piece rigid', () => {
  const { a, b, proxy } = rotatedGroup();
  const before = a.getWorldQuaternion(new THREE.Quaternion());
  const apply = beginMultiTransform([a, b], proxy);
  proxy.rotation.z = Math.PI / 2;
  proxy.rotation.x = 0;
  apply('rotate');
  near(world(a), [5, 0, -2], 'on the axis');
  const turn = new THREE.Quaternion().setFromEuler(proxy.rotation);
  assert.ok(a.getWorldQuaternion(new THREE.Quaternion()).angleTo(turn.multiply(before)) < 1e-7);
  proxy.rotation.set(0, Math.PI / 2, 0);
  apply('rotate');
  near(world(a), [3, 0, 0], 'a quarter turn');
});

test('a selected child of a selected group moves once, and scale spreads from the gizmo', () => {
  const { scene, group, a, proxy } = rotatedGroup();
  const free = new THREE.Object3D();
  free.position.set(9, 0, 0);
  scene.add(free);
  let apply = beginMultiTransform([a, group], proxy);
  proxy.position.x += 1;
  apply('translate');
  near(world(a), [6, 0, -2], 'child');
  proxy.position.x -= 1;
  apply('translate');
  apply = beginMultiTransform([free], proxy);
  proxy.scale.setScalar(2);
  apply('scale');
  near(world(free), [13, 0, 0], 'spread');
  assert.equal(free.scale.x, 2);
});

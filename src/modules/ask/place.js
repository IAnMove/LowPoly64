// Finds free floor for a new model, as near as possible to where the camera looks.
import { Box3, Raycaster, Vector3 } from 'three';
import { state } from '../shared/state.js';
import { bestShot } from './shot.js';
import { boxesOf } from './room.js';
import { frameBounds } from '../viewport/scene-review.js';
import { editCamera, editLighting } from '../viewport/scene-settings.js';

const DOWN = new Vector3(0, -1, 0);

// A floor is wide and low: standing on it is not a collision.
const isFloor = box => box.max.y < 0.35 && Math.min(box.max.x - box.min.x, box.max.z - box.min.z) > 1.5;

// Whether a thing of this size fits in a spot, and whether the camera would see it there.
function judge(half, obstacles, toCamera) {
  // Grass and pebbles are stepped over, and what is under the ground does not count.
  const walls = obstacles.filter(box => !box.isEmpty() && !isFloor(box) && box.max.y > Math.min(0.3, half.y * 0.3));
  // What would hide half of the newcomer from the camera, up to a few metres in front.
  const screens = walls.filter(box => box.max.y > half.y);
  const seen = (x, z) => screens.every(b => {
    for (let far = 0.25; far < 8; far += 0.25) {
      const px = x + toCamera.x * far, pz = z + toCamera.z * far;
      if (px + half.x * 0.5 > b.min.x && px - half.x * 0.5 < b.max.x && pz > b.min.z && pz < b.max.z) return false;
    }
    return true;
  });
  const clear = (x, z) => walls.every(b => x + half.x < b.min.x || x - half.x > b.max.x || z + half.z < b.min.z || z - half.z > b.max.z);
  return { clear, seen };
}

export function freeSpot(half, obstacles, target, toCamera) {
  const { clear, seen } = judge(half, obstacles, toCamera);
  const side = new Vector3(toCamera.z, 0, -toCamera.x), step = Math.max(0.35, Math.max(half.x, half.z) * 0.6);
  // Towards the camera first, so that nothing in the scene hides the newcomer.
  for (let ring = 0; ring <= 24; ring++)
    for (let ahead = ring; ahead >= -ring; ahead--)
      for (const across of Math.abs(ahead) === ring ? Array.from({ length: 2 * ring + 1 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2)) : [-ring, ring]) {
        const x = target.x + (toCamera.x * ahead + side.x * across) * step, z = target.z + (toCamera.z * ahead + side.z * across) * step;
        if (clear(x, z) && seen(x, z)) return { x, z };
      }
  return { x: target.x + toCamera.x * step * 25, z: target.z + toCamera.z * step * 25 };
}

// The bones of a character only follow a move when they are asked to.
export function bounds(...groups) {
  const box = new Box3();
  for (const group of groups) {
    group.updateMatrixWorld(true);
    group.traverse(node => { if (node.isSkinnedMesh) node.skeleton.update(); });
    box.expandByObject(group, true);
  }
  return box;
}

// The newcomers of a place are its protagonists: closer, with what surrounds them.
export function approach(groups, { flying, room, hosts = [], landmark } = {}) {
  const focus = groups.map(group => bounds(group)).filter(box => !box.isEmpty());
  if (!focus.length) return;
  const { aspect } = state.camera, people = groups.filter(group => group.userData.character).length;
  const largest = Math.max(2, ...focus[0].getSize(new Vector3()).toArray());
  // Who flies needs the depth of the place around; one alone, some air; a big thing already fills the picture.
  const fov = flying ? 52 : state.camera.fov, margin = flying ? 0.8 : groups.length === state.userObjects.children.length ? 0.1 : people === 1 && groups.length === 1 ? Math.max(0.3, 0.75 - 0.08 * largest) : people === groups.length ? 0.6 : 0.4;
  // From the front, the chair of who sits is hidden behind the body.
  const view = bestShot({ focus, own: groups, groups: [...state.userObjects.children], margin, below: flying ? 0.7 : 0, fov, aspect, room, hosts, landmark, faces: people > 0, profile: people > 0 && groups.every(group => group.userData.character && new Vector3(0, 0, 1).applyQuaternion(group.quaternion).z < -0.3), flank: groups.length === 1 && people === 1 && Math.abs(groups[0].rotation.y) < 0.3 && (lengthwise(groups[0]) || Boolean(groups[0].userData.character?.plan?.monta)) });
  if (!view) return;
  editCamera({ position: view.position, target: view.target, fov: view.fov });
  // The haze was measured for the first camera: what is big is seen from farther.
  const fog = state.stage?.lighting?.fog, far = new Vector3(...view.position).distanceTo(new Vector3(...view.target));
  // Water and smoke stay thick, but not in front of the protagonist.
  const [near, last] = state.stage?.lighting?.world ? [1, 3.4] : [0.5, 2.6];
  if (Array.isArray(fog) && far * near * 0.81 > fog[0]) editLighting({ fog: [far * near, Math.max(fog[1], far * last)] });
}

// One thing alone. A bicycle is its side; a plane or a house need their depth, and what is
// low and wide is seen from higher.
export function present(group) {
  const box = bounds(group), { x, y, z } = box.getSize(new Vector3());
  if (box.isEmpty()) return;
  const camera = state.camera.clone(false), deep = Math.min(1, z / Math.max(x, 0.01)), flat = Math.min(1, Math.max(0, 1.2 - y / Math.max(Math.min(x, z), 0.01)));
  camera.fov = 34;
  camera.position.set(0.3 + 0.5 * deep, 0.2 + 0.3 * flat * deep, 1);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  const view = frameBounds(camera, box, 1.12);
  if (view) editCamera(view);
}

// Several things without a place stand in a row, and two that meet look at each other.
export function lineUp(groups, { close = false, round = false } = {}) {
  // Who plays cards or sits by a fire makes a circle, open towards who looks.
  const party = groups.filter(group => group.userData.character);
  if (round && party.length > 2) {
    const middle = groups.filter(group => !party.includes(group)), wide = Math.max(...party.map(group => bounds(group).getSize(new Vector3()).x)), core = middle.length ? Math.max(...middle.map(group => { const { x, z } = bounds(group).getSize(new Vector3()); return Math.max(x, z) / 2; })) : 0;
    const arc = 3.9, reach = Math.max(core + wide * 0.45, wide * 1.12 * (party.length - 1) / arc);
    const put = (group, x, z) => { const box = bounds(group), centre = box.getCenter(new Vector3()); group.position.add(new Vector3(x - centre.x, -box.min.y, z - centre.z)); group.updateMatrixWorld(true); };
    middle.forEach(group => put(group, 0, 0));
    party.forEach((group, i) => { const angle = Math.PI + (i / (party.length - 1) - 0.5) * arc; group.rotation.y = angle + Math.PI; put(group, Math.sin(angle) * reach, Math.cos(angle) * reach); });
    return;
  }
  // Turned before they are measured: a dragon that looks at its knight must not lie on top of him.
  if (groups.length === 2 && groups.every(one => one.userData.character)) groups.forEach((group, i) => { group.rotation.y += (i ? -1 : 1) * (close || lengthwise(group) ? 1.15 : 0.6); });
  // A pot goes between the two who cook in it, not behind one of them.
  const things = groups.filter(group => !group.userData.character);
  if (groups.length === 3 && things.length === 1) groups = [...groups.filter(group => group !== things[0])].toSpliced(1, 0, things[0]);
  // A dog and its five sheep: the flock in two rows behind, and the one who is alone in front of it.
  const kind = group => group.userData.character?.plan?.nombre, flock = groups.filter(group => kind(group) && groups.filter(other => kind(other) === kind(group)).length > 3);
  if (flock.length && groups.length > flock.length && groups.length - flock.length < 3) {
    const row = Math.ceil(flock.length / 2), leaders = groups.filter(group => !flock.includes(group)), wide = Math.max(...flock.map(group => { const { x, z } = bounds(group).getSize(new Vector3()); return Math.max(x, z); }));
    const put = (group, x, z) => { const box = bounds(group), middle = box.getCenter(new Vector3()); group.position.add(new Vector3(x - middle.x, -box.min.y, z - middle.z)); group.updateMatrixWorld(true); };
    flock.forEach((group, i) => { group.rotation.y += (i % 3 - 1) * 0.35; put(group, ((i % row) - (row - 1) / 2 + (i < row ? 0 : 0.5)) * wide * 0.85, i < row ? 0 : -wide * 0.95); });
    leaders.forEach((group, i) => { group.rotation.y += 0.7; put(group, (i - (leaders.length - 1) / 2) * wide * 1.1 - wide * row * 0.42, wide * 0.85); });
    return;
  }
  // The eggs of a dragon are a clutch at its feet, big enough to be seen, and not a row of dots.
  const alike = groups.filter(group => !group.userData.character && groups.filter(other => !other.userData.character && other.name === group.name).length > 2), others = groups.filter(group => !alike.includes(group));
  if (alike.length > 2 && others.length === 1 && others[0].userData.character) {
    const [keeper] = others;
    if (!lengthwise(keeper)) keeper.rotation.y += 0.35;
    const own = bounds(keeper), tall = own.getSize(new Vector3()), large = Math.max(tall.x, tall.y, tall.z), one = Math.max(...bounds(alike[0]).getSize(new Vector3()).toArray()), grow = Math.max(1, 0.16 * large / one);
    if (one < 0.5 * large) {
      const step = one * grow * 0.8, x0 = own.min.x - step * 0.4, z0 = own.max.z - step * 0.2;
      alike.forEach((group, i) => {
        group.scale.multiplyScalar(grow);
        group.rotation.y += i * 1.3;
        const angle = i * 2.4, far = step * Math.sqrt(i) * 0.95, box = bounds(group), middle = box.getCenter(new Vector3());
        group.position.add(new Vector3(x0 + Math.sin(angle) * far - middle.x, own.min.y - box.min.y, z0 + Math.cos(angle) * far - middle.z));
        group.updateMatrixWorld(true);
      });
      return;
    }
  }
  const boxes = groups.map(group => bounds(group)), widths = boxes.map(box => box.max.x - box.min.x), gap = Math.min(1.5, Math.min(...widths) * (close ? -0.18 : 0.25)); // who dances or hugs does it with the hands on the other
  let x = -(widths.reduce((sum, width) => sum + width, 0) + gap * (groups.length - 1)) / 2;
  groups.forEach((group, i) => {
    const middle = boxes[i].getCenter(new Vector3());
    group.position.x += x + widths[i] / 2 - middle.x;
    group.position.z -= middle.z;
    group.position.y -= boxes[i].min.y;
    group.updateMatrixWorld(true);
    x += widths[i] + gap;
  });
}

// What was put together takes more room than its first piece: the others step aside, each a list of what goes together.
export function makeRoom(cluster, others) {
  const box = bounds(...cluster), middle = (box.min.x + box.max.x) / 2;
  for (const side of [-1, 1]) {
    let edge = side < 0 ? box.min.x : box.max.x;
    const row = others.map(groups => ({ groups, own: bounds(...groups) })).filter(({ own }) => ((own.min.x + own.max.x) / 2 < middle ? -1 : 1) === side).sort((a, b) => side * (a.own.min.x - b.own.min.x));
    for (const { groups, own } of row) {
      const gap = 0.12 * (own.max.x - own.min.x), push = side < 0 ? Math.min(0, edge - gap - own.max.x) : Math.max(0, edge + gap - own.min.x);
      for (const group of groups) { group.position.x += push; group.updateMatrixWorld(true); }
      edge = side < 0 ? own.min.x + push : own.max.x + push;
    }
  }
}

// Where one is under a thing: between the legs of a table, inside a ray of light, at the foot
// of a tree. What has no such room goes up.
function below(host, box, { x, z, half, tall }) {
  const low = new Box3(), point = new Vector3();
  let blocked = false, ray = false, foot = false;
  host.traverseVisible(node => {
    if (!node.isMesh || node.userData.isProxy) return;
    const { position } = node.geometry.attributes, open = node.material.transparent;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
      if (point.y > box.min.y + tall * 1.05) continue;
      if (open) { ray = true; continue; }
      foot = true;
      low.expandByPoint(point);
      if (Math.abs(point.x - x) < half[0] && Math.abs(point.z - z) < half[1]) blocked = true;
    }
  });
  if (ray && !blocked) return { lift: Math.min(tall * 0.35, (box.max.y - box.min.y) * 0.12) };
  if (foot && !blocked) return {};
  if (foot && low.max.z + half[1] < box.max.z) return { z: low.max.z };
  // A tree has its roots in the ground: nobody lifts it, one stands before the trunk.
  if (foot && low.min.y < box.min.y + tall * 0.1 && Math.max(low.max.x - low.min.x, low.max.z - low.min.z) < 0.75 * (box.max.x - box.min.x)) return { z: low.max.z - half[1] * 0.4 };
  return { raise: tall * 1.35 };
}

// A leaf, a rug or a raft drawn like a picture on a wall: who is on it needs it lying down, and wide enough for all.
const FLAT = /(^|[^a-z])(hojas?|nenufar|alfombra|manta|toalla|estera|balsa|nube|lily|leaf|pad|rug|carpet|mat|blanket|towel|raft|cloud)(?=$|[^a-z])/;
export function layFlat(host, guests) {
  const on = guests.filter(({ how }) => how === 'on'), name = String(host.name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (!on.length || !FLAT.test(name)) return;
  const before = bounds(host), size = before.getSize(new Vector3());
  if (size.z < 0.3 * Math.min(size.x, size.y)) host.rotation.x -= Math.PI / 2;
  host.updateMatrixWorld(true);
  const now = bounds(host).getSize(new Vector3()), room = on.reduce((sum, { group }) => sum + bounds(group).getSize(new Vector3()).x, 0) * 1.25;
  if (now.y < 0.5 * now.x && now.x < room) host.scale.multiplyScalar(Math.min(20, room / now.x));
  host.updateMatrixWorld(true);
  host.position.y += before.min.y - bounds(host).min.y;
  host.updateMatrixWorld(true);
}

/** Puts each guest on, under or over its host, side by side, looking at the viewer. */
export function gather(host, guests) {
  host.updateMatrixWorld(true);
  layFlat(host, guests);
  const box = bounds(host), size = box.getSize(new Vector3()), middle = box.getCenter(new Vector3());
  // A cart and its oxen, a car and who runs after it: in line, all looking the same way.
  for (const how of ['pulling', 'pushing', 'chasing']) {
    const list = guests.filter(guest => guest.how === how).map(({ group }) => group), along = size.x > size.z ? 'x' : 'z', across = along === 'x' ? 'z' : 'x', turn = along === 'x' ? Math.PI / 2 : 0;
    if (list.length) list.forEach((group, i) => {
      group.rotation.y = turn;
      group.updateMatrixWorld(true);
      const own = bounds(group), half = own.getSize(new Vector3()).multiplyScalar(0.5), row = Math.floor(i / 2), pair = Math.min(2, list.length - row * 2);
      const spot = { [across]: middle[across] + (pair === 2 ? (i % 2 - 0.5) * half[across] * 2.3 : 0),
        // The shafts reach between who pulls.
        [along]: how === 'pulling' ? box.max[along] - size[along] * 0.12 + half[along] * (1 + row * 2.2) : how === 'pushing' ? box.min[along] + half[along] * 0.1 - half[along] * (1 + row * 2.2) : box.min[along] - half[along] * (1.5 + row * 2.4) };
      group.position.x += spot.x - (own.min.x + own.max.x) / 2;
      group.position.z += spot.z - (own.min.z + own.max.z) / 2;
      group.position.y += box.min.y - own.min.y;
      group.updateMatrixWorld(true);
    });
  }
  // A lion through its hoop: half of it is already out at the other side.
  for (const { group } of guests.filter(guest => guest.how === 'through').slice(0, 1)) {
    group.rotation.y = 0;
    group.updateMatrixWorld(true);
    let own = bounds(group).getSize(new Vector3());
    if (own.x > own.z * 1.2) { group.rotation.y = Math.PI / 2; group.updateMatrixWorld(true); own = bounds(group).getSize(new Vector3()); }
    if (size.z > size.x * 1.2) { host.rotation.y += Math.PI / 2; host.updateMatrixWorld(true); }
    const ring = bounds(host).getSize(new Vector3()), wide = 1.5 * Math.max(own.x, own.y);
    if (Math.min(ring.x, ring.y) < wide) { host.scale.multiplyScalar(wide / Math.min(ring.x, ring.y)); host.updateMatrixWorld(true); }
    const frame = bounds(host), mine = bounds(group), centre = frame.getCenter(new Vector3());
    host.position.y += box.min.y - frame.min.y;
    group.position.add(centre.sub(mine.getCenter(new Vector3()))).y += box.min.y - frame.min.y + 0.04 * (frame.max.y - frame.min.y);
    // Seen half from the side, or the hoop is a line and the lion a head.
    for (const one of [host, group]) {
      one.position.sub(middle).applyAxisAngle(new Vector3(0, 1, 0), 0.9).add(middle);
      one.rotation.y += 0.9;
      one.updateMatrixWorld(true);
    }
  }
  // Up a tree, holding on to its trunk where it is seen, and not lost on top of the leaves.
  for (const { group } of guests.filter(guest => guest.how === 'up')) {
    const own = bounds(group), half = own.getSize(new Vector3()).multiplyScalar(0.5), high = box.min.y + size.y * 0.36, ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1));
    // The trunk is what the ray finds near the middle, in front.
    let at;
    for (const y of [0, 0.25, -0.25, 0.5]) for (const x of [0, 0.1, -0.1, 0.2, -0.2]) {
      ray.ray.origin.set(middle.x + x * size.x, high + half.y * y, box.max.z + 1);
      const hit = ray.intersectObject(host, true).find(({ object }) => object.visible && !object.userData.isProxy);
      if (hit && !at) at = hit.point;
    }
    at ??= new Vector3(middle.x, high, middle.z);
    group.position.add(new Vector3(at.x - (own.min.x + own.max.x) / 2, high - half.y - own.min.y, at.z - half.z * 0.35 - own.min.z));
    group.updateMatrixWorld(true);
  }
  // A fish in its bowl swims in the middle, and fits.
  const afloat = guests.filter(guest => guest.within && guest.flies);
  afloat.forEach(({ group }, i) => {
    const own = bounds(group).getSize(new Vector3());
    if (own.z > own.x * 1.2 && size.x >= size.z) { group.rotation.y += Math.PI / 2.4; group.updateMatrixWorld(true); bounds(group).getSize(own); }
    group.scale.multiplyScalar(Math.min(0.6 * size.x / afloat.length / own.x, 0.5 * size.y / own.y, 0.6 * size.z / own.z));
    group.updateMatrixWorld(true);
    group.position.add(middle.clone().add(new Vector3((i - (afloat.length - 1) / 2) * size.x * 0.6 / afloat.length, 0, 0)).sub(bounds(group).getCenter(new Vector3())));
    group.updateMatrixWorld(true);
  });
  guests = guests.filter(guest => !afloat.includes(guest));
  for (const how of ['on', 'under', 'over']) {
    const list = guests.filter(guest => guest.how === how).map(({ group }) => group);
    if (!list.length) continue;
    // Whoever leaps something long is seen from the side, and in a bath one lies along it.
    for (const group of list) if (how === 'over' || guests.find(guest => guest.group === group).within) {
      const own = bounds(group).getSize(new Vector3());
      if (own.z > own.x * 1.3 && size.x > size.z) { group.rotation.y += Math.PI / 2; group.updateMatrixWorld(true); }
    }
    for (const group of list) if (guests.find(guest => guest.group === group).within) {
      const own = bounds(group).getSize(new Vector3()), fits = Math.min(0.95 * size.x / own.x, 1.1 * size.z / own.z);
      if (fits < 1) { group.scale.multiplyScalar(Math.max(0.4, fits)); group.updateMatrixWorld(true); }
    }
    const boxes = list.map(group => bounds(group)), wide = Math.max(...boxes.map(one => one.max.x - one.min.x)), deep = Math.max(...boxes.map(one => one.max.z - one.min.z)), tall = Math.max(...boxes.map(one => one.max.y - one.min.y));
    const across = Math.max(1, Math.min(list.length, how === 'on' ? Math.floor(size.x * 0.9 / (wide * 1.05)) || 1 : list.length)), rows = Math.ceil(list.length / across), step = how === 'on' ? Math.min(wide * 1.7, size.x * 0.85 / across) : wide * 1.2;
    const shelter = how === 'under' && below(host, box, { x: middle.x, z: middle.z, half: [wide * across / 2, deep / 2], tall });
    if (shelter?.raise) { host.position.y += shelter.raise; host.updateMatrixWorld(true); }
    // One at each end of a seesaw, face to face; in a canoe, one behind the other.
    const [ends] = how === 'on' && list.length > 1 ? list.map(group => guests.find(guest => guest.group === group).ends) : [];
    if (ends === 'forward' || ends && list.length === 2) {
      const long = size.x >= size.z ? 'x' : 'z', body = Math.max(...boxes.map(one => one.max.z - one.min.z));
      // Close together in a long boat, and smaller when they do not fit on a sled.
      const room = size[long] * 0.72, need = body * list.length * 0.8, fits = ends === 'forward' && need > room ? Math.max(0.5, room / need) : 1, reach = Math.min(size[long] * 0.5, body * fits * 0.85 * (list.length - 1));
      if (fits < 1) for (const group of list) { group.scale.multiplyScalar(fits); group.updateMatrixWorld(true); }
      list.forEach((group, i) => {
        const side = ends === 'facing' ? i ? 1 : -1 : 0, ahead = long === 'x' ? Math.PI / 2 : 0;
        group.rotation.y = side ? long === 'x' ? -side * Math.PI / 2 : i ? Math.PI : 0 : ahead;
        group.updateMatrixWorld(true);
        const own = bounds(group), half = own.getSize(new Vector3()).multiplyScalar(0.5), at = { x: middle.x, z: middle.z };
        // In a boat they sit in line and look ahead.
        at[long] += side ? size[long] * side * 0.42 : (i / (list.length - 1) - 0.5) * reach;
        const top = (side ? standing(at, half, [host], 0.3, false) : undefined) ?? new Raycaster(new Vector3(at.x, box.max.y + 1, at.z), DOWN).intersectObject(host, true).find(({ object }) => object.visible && !object.userData.isProxy)?.point.y ?? box.max.y;
        // It rests on its seat, not on the tip of the oar nor on its feet.
        const here = group.getWorldPosition(new Vector3()), seat = new Raycaster(new Vector3(here.x, own.min.y - 1, here.z), new Vector3(0, 1, 0)).intersectObject(group, true).find(({ object }) => object.visible && !object.userData.isProxy)?.point.y ?? own.min.y;
        group.position.add(new Vector3(at.x - here.x, top - Math.min(seat, own.min.y + half.y * 0.8), at.z - here.z));
        group.updateMatrixWorld(true);
      });
      continue;
    }
    list.forEach((group, i) => {
      const row = Math.floor(i / across), inRow = Math.min(across, list.length - row * across), own = boxes[i], half = own.getSize(new Vector3()).multiplyScalar(0.5);
      const x = middle.x + (i % across - (inRow - 1) / 2) * step;
      let z = middle.z + ((rows - 1) / 2 - row) * deep * 1.05, y = how === 'over' ? box.max.y + tall * 0.25 : shelter ? box.min.y + (shelter.lift ?? 0) : undefined;
      if (shelter?.z !== undefined) z = shelter.z + half.z * 1.05;
      if (how === 'on' && guests.find(guest => guest.group === group).within) {
        // A cow is not lost in the basket of its balloon.
        const small = 0.36 * size.x / Math.max(half.x, half.z) / 2;
        if (list.length === 1 && size.y > half.y * 6 && small > 1) { group.scale.multiplyScalar(small); group.updateMatrixWorld(true); own.copy(bounds(group)); own.getSize(half).multiplyScalar(0.5); }
        // In a bath or a basket, not on its rim: the feet go under the water or among what fills it.
        const hits = new Raycaster(new Vector3(x, box.max.y + 1, z), new Vector3(0, -1, 0)).intersectObject(host, true).filter(({ object, face }) => object.visible && !object.userData.isProxy && (!face || face.normal.clone().transformDirection(object.matrixWorld).y > 0.3));
        // In the basket of a balloon, and not on top of it: the lowest floor with room over it.
        const roof = new Vector3(0, 1, 0), open = ({ point }) => !new Raycaster(point.clone().add(new Vector3(0, 0.03, 0)), roof, 0, half.y * 1.5).intersectObject(host, true).some(({ object }) => object.visible && !object.userData.isProxy);
        const deepIn = hits.filter(hit => open(hit) && size.y > half.y * 4).at(-1), hit = deepIn ?? hits[0];
        y = deepIn && deepIn !== hits[0] ? deepIn.point.y : Math.max(box.min.y + size.y * 0.1, (hit?.point.y ?? box.max.y) - Math.min(size.y * 0.22, half.y * 0.5));
      } else if (how === 'on') {
        // The middle may be taken by what it carries: a drum riser, a cabin, a mast.
        for (const ahead of [0, 0.15, 0.3, -0.15]) {
          const top = standing({ x, z: z + size.z * ahead }, half, [host], 0.5, false);
          if (top !== undefined && (y === undefined || top < y - 0.05)) { y = top; if (ahead) z += size.z * ahead; break; }
        }
        y ??= box.max.y;
      }
      group.position.x += x - (own.min.x + own.max.x) / 2;
      group.position.y += y - own.min.y;
      group.position.z += z - (own.min.z + own.max.z) / 2;
      group.updateMatrixWorld(true);
    });
  }
  // A broom with its witch and her cat is up in the air, and so are they.
  const aloft = guests.filter(guest => guest.flies && guest.how === 'on').map(({ group }) => group);
  if (aloft.length) {
    const lift = 0.7 * Math.max(...aloft.map(group => bounds(group).getSize(new Vector3()).y));
    for (const group of [host, ...aloft]) { group.position.y += lift; group.updateMatrixWorld(true); }
  }
}

const UP = 0.7;
// The surface on which a thing of this size can stand: a ring, a roof, a sofa. `reach` is
// how much of its footprint must be held, as a share of its half.
export function standing({ x, y = 0 , z }, half, others, reach, floor = true) {
  const levels = (px, pz) => {
    const down = new Raycaster(new Vector3(px, 500, pz), DOWN), normal = new Vector3();
    const found = down.intersectObjects(others, true).filter(({ object, face }) => !object.userData.isProxy && object.visible && (!face || normal.copy(face.normal).transformDirection(object.matrixWorld).y > UP)).map(({ point }) => point.y);
    return [...found.filter(top => top > 0.02), ...floor ? [0] : []];
  };
  const near = half.y * 0.3, tall = half.y * 2, middle = levels(x, z);
  const around = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, k]) => levels(x + half.x * reach * i, z + half.z * reach * k));
  // Nothing over the head either: the underside of an arch or of a roof.
  const roomy = top => !new Raycaster(new Vector3(x, top + 0.02, z), new Vector3(0, 1, 0), 0, tall * 0.92).intersectObjects(others, true).some(({ object }) => !object.userData.isProxy && object.visible);
  const free = middle.filter(top => roomy(top) && !middle.some(other => other > top + 0.04 && other < top + tall) && around.filter(list => list.some(other => Math.abs(other - top) < Math.max(0.09, near))).length >= 3);
  return free.sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];
}

// The height of a heap, a nest or a bush under the middle of who lies on it.
function over({ x, z }, half, others) {
  const tops = [-0.5, -0.25, 0, 0.25, 0.5].flatMap(i => [-0.5, 0, 0.5].map(k => new Raycaster(new Vector3(x + half.x * i, 500, z + half.z * k), DOWN)
    .intersectObjects(others, true).find(({ object }) => !object.userData.isProxy && !object.userData.isTerrain && object.visible)?.point.y ?? 0)).filter(y => y > 0.05).sort((a, b) => a - b);
  // Some of it may be a wall or a roof.
  return tops.length > 4 ? tops[Math.floor(tops.length * 0.6)] : undefined;
}

// `size` is the largest measure that the thing should have.
export function resize(group, size) {
  const measure = bounds(group).getSize(new Vector3());
  if (size) group.scale.multiplyScalar(size / Math.max(measure.x, measure.y, measure.z, 0.01));
}

// The place that the scene keeps for a protagonist, or some steps towards the camera
// when a wall crosses it or hides it.
export function comeForward(spot, half, obstacles, toCamera) {
  const tall = obstacles.filter(box => box.max.y > half.y * 0.7), { clear, seen } = judge(half.clone().multiplyScalar(0.8), tall, toCamera);
  for (let far = 0; far <= 12; far += 0.5) {
    const x = spot.x + toCamera.x * far, z = spot.z + toCamera.z * far;
    if (clear(x, z) && seen(x, z)) return { x, z };
  }
  return { x: spot.x, z: spot.z };
}

// Who flies needs open air: nothing where it is nor between it and the camera. It goes
// towards the camera, and when that is not enough, over the roofs.
export function openAir(spot, half, obstacles, toCamera) {
  const tops = obstacles.map(box => box.max.y).filter(top => top > 6).sort((a, b) => a - b), middle = tops[tops.length >> 1] ?? 0;
  const low = Math.max(half.y * 2, 1.5), first = spot.y > low ? spot.y : Math.max(low, middle * 0.45), roof = Math.max(first, ...obstacles.map(box => box.max.y + half.y));
  const air = half.clone().multiplyScalar(1.15), view = Math.max(10, Math.max(half.x, half.y, half.z) * 9);
  let best;
  for (const y of [first, first * 1.35, first * 1.8, roof]) {
    const near = obstacles.filter(box => box.max.y > y - half.y && box.min.y < y + half.y * 3);
    for (let far = 0; far <= 30; far += 1) {
      const cost = far + (y - first) * 0.8;
      if (best && cost >= best.cost) break;
      const x = spot.x + toCamera.x * far, z = spot.z + toCamera.z * far;
      let open = true;
      for (let ahead = 0; open && ahead <= view; ahead += 0.5) {
        const px = x + toCamera.x * ahead, pz = z + toCamera.z * ahead;
        open = near.every(b => px + air.x < b.min.x || px - air.x > b.max.x || pz + air.z < b.min.z || pz - air.z > b.max.z);
      }
      if (open) best = { x, y, z, cost };
    }
  }
  return best ?? { x: spot.x, y: roof, z: spot.z };
}

export function around(others, height) {
  const obstacles = [];
  for (const other of others) {
    other.updateWorldMatrix(true, true);
    if (other.userData.clay?.boxes) { obstacles.push(...boxesOf(other).filter(own => own.min.y < Math.max(0.5, height))); continue; }
    other.traverseVisible(node => {
      if (!node.isMesh || node.userData.isTerrain || node.userData.isProxy) return;
      const own = new Box3().setFromObject(node);
      // What hangs overhead does not stand in the way.
      if (own.min.y < Math.max(0.5, height)) obstacles.push(own);
    });
  }
  return obstacles;
}

// A long body, like that of a horse, is not understood from the front.
export function lengthwise(group, ratio = 1.2) {
  const { x, z } = bounds(group).getSize(new Vector3()), body = group.userData.character?.plan?.cuerpo?.postura;
  return z > x * ratio || /^(a cuatro patas|tumbado|corriendo)/.test(body ?? '');
}

// Somebody who sits, with a stool right there, sits on the stool and not beside it.
export function sitDown(group, others) {
  const { plan } = group.userData.character ?? {};
  if (plan?.cuerpo?.postura !== 'sentado' || plan.monta) return false;
  const own = bounds(group), tall = own.max.y - own.min.y, here = group.getWorldPosition(new Vector3());
  let best;
  for (const box of others.flatMap(boxesOf)) {
    const top = (box.max.y - own.min.y) / tall, wide = box.max.x - box.min.x, deep = box.max.z - box.min.z;
    const x = Math.min(Math.max(here.x, box.min.x + 0.15 * tall), box.max.x - 0.15 * tall), z = Math.min(Math.max(here.z, box.min.z + 0.15 * tall), box.max.z - 0.15 * tall), far = Math.hypot(x - here.x, z - here.z);
    if (top < 0.15 || top > 0.4 || Math.min(wide, deep) < 0.2 * tall || Math.max(wide, deep) > 1.8 * tall || far > 0.6 * tall || best && far >= best.far) continue;
    // Nothing lies on it: neither a back that crosses it nor what a table carries.
    if (new Raycaster(new Vector3(x, box.max.y + 0.6 * tall, z), DOWN, 0, 0.55 * tall).intersectObjects(others, true).some(({ object }) => object.visible && !object.userData.isProxy)) continue;
    best = { x, z, far, y: box.max.y };
  }
  if (!best) return false;
  const hips = new Raycaster(new Vector3(here.x, own.min.y - 1, here.z), new Vector3(0, 1, 0)).intersectObject(group, true).find(({ object }) => object.visible && !object.userData.isProxy)?.point.y ?? own.min.y;
  group.position.add(new Vector3(best.x - here.x, best.y - Math.min(hips, own.min.y + tall * 0.4), best.z - here.z));
  group.updateMatrixWorld(true);
  return true;
}

/** What is played from its far side: a piano, an organ. */
export const KEYS = /piano|organ|teclado|keyboard|clavic|harpsi/i;
// Turned almost in profile, the hands on the keys are seen, and so is the face.
export function atTheKeys(group, piece) {
  const centre = bounds(piece).getCenter(new Vector3()), old = piece.rotation.y;
  piece.rotation.y = 0;
  piece.updateMatrixWorld(true);
  const flat = bounds(piece), deep = (flat.max.z - flat.min.z) / 2, turn = old + (old > 0.2 ? -1.25 : 1.25);
  piece.rotation.y = turn;
  piece.updateMatrixWorld(true);
  const moved = bounds(piece).getCenter(new Vector3());
  piece.position.x += centre.x - moved.x;
  piece.position.z += centre.z - moved.z;
  piece.updateMatrixWorld(true);
  group.rotation.y = 0;
  group.position.set(0, 0, 0);
  const own = bounds(group), far = deep + (own.max.z - own.min.z) * 0.22, middle = own.getCenter(new Vector3());
  group.rotation.y = turn;
  const shift = middle.setY(0).applyAxisAngle(new Vector3(0, 1, 0), turn);
  group.position.set(centre.x - Math.sin(turn) * far - shift.x, -own.min.y, centre.z - Math.cos(turn) * far - shift.z);
  group.updateMatrixWorld(true);
}

// Who lies on a hill lies on the belly: a beard or an arm that hangs does not hold the body up.
function layDown(group, others) {
  const box = bounds(group), size = box.getSize(new Vector3()), gaps = [];
  const seen = ({ object }) => object.visible && !object.userData.isProxy;
  for (const i of [-0.25, 0, 0.25]) for (const k of [-0.15, 0, 0.15]) {
    const x = (box.min.x + box.max.x) / 2 + i * size.x, z = (box.min.z + box.max.z) / 2 + k * size.z;
    const belly = new Raycaster(new Vector3(x, box.min.y - 0.5, z), new Vector3(0, 1, 0)).intersectObject(group, true).find(seen)?.point.y;
    if (belly === undefined) continue;
    const ground = new Raycaster(new Vector3(x, belly + 0.3 * size.y, z), DOWN).intersectObjects(others, true).find(seen)?.point.y;
    if (ground !== undefined) gaps.push(belly - ground);
  }
  gaps.sort((a, b) => a - b);
  const gap = gaps[Math.floor(gaps.length * 0.4)];
  if (gap > 0.05 * size.y) { group.position.y -= Math.min(gap, size.y); group.updateMatrixWorld(true); }
}

export function settle(group, others, size, place) {
  resize(group, size);
  let box = bounds(group);
  const measure = box.getSize(new Vector3());
  const target = state.orbitControls.target, toCamera = state.camera.position.clone().sub(target).setY(0);
  if (toCamera.lengthSq() < 1e-6) toCamera.set(0, 0, 1);
  toCamera.normalize();
  if (place) {
    const long = group.userData.character && lengthwise(group, 1.35) && Math.abs(place.turn) < 40;
    group.rotation.y += (long ? (place.turn < 0 || !place.turn && place.x > 0.5 ? -50 : 50) : place.turn) * Math.PI / 180;
    group.position.set(0, 0, 0);
    box = bounds(group);
    // A train goes along its bridge, a boat along its canal.
    if (place.on && place.host && !group.userData.character) {
      const own = box.getSize(new Vector3()), road = place.host.max.clone().sub(place.host.min);
      if (Math.max(own.x, own.z) > 1.5 * Math.min(own.x, own.z) && Math.max(road.x, road.z) > 2 * Math.min(road.x, road.z) && own.x > own.z !== road.x > road.z && Math.max(own.x, own.z) > 1.2 * Math.min(road.x, road.z)) {
        group.rotation.y += Math.PI / 2;
        box = bounds(group);
      }
    }
    const half = box.getSize(new Vector3()).multiplyScalar(0.5);
    // It stands on what is there: a stage, a roof, the seat that was asked for.
    let top;
    if (place.at && place.piece && KEYS.test(place.at) && group.userData.character) return atTheKeys(group, place.piece);
    if (place.at && place.host) {
      const { min, max } = place.host, tall = max.y - min.y > measure.y * 0.62, side = place.turn > 0 ? -1 : 1;
      // Behind drums, a counter or a desk; beside what would hide more than their legs, and turned to it.
      if (tall) { group.rotation.y += (-55 * side - place.turn) * Math.PI / 180; box = bounds(group); }
      group.position.set((tall ? (side > 0 ? max.x : min.x) + side * half.x * 0.9 : (min.x + max.x) / 2) - (box.min.x + box.max.x) / 2,
        -box.min.y, (tall ? (min.z + max.z) / 2 + half.z * 0.4 : min.z - half.z * 0.55) - (box.min.z + box.max.z) / 2);
      group.updateMatrixWorld(true);
      return;
    }
    if (place.on) {
      // The very middle may be a cushion, a rope or a gap: some steps to each side too.
      const w = place.wide ?? { x: 0, z: 0 };
      for (const [i, k] of [[0, 0], [0, 0.12], [0, 0.24], [0.2, 0.1], [-0.2, 0.1], [0, -0.15], [0.3, 0], [-0.3, 0]]) {
        const spot = { ...place, x: place.x + w.x * i, z: place.z + w.z * k };
        top = standing(spot, half, others, 0.45, false);
        if (top !== undefined) { place = spot; break; }
      }
      top ??= over(place, half, others) ?? standing(place, half, others, 0.5);
    } else if (!place.flies) top = standing(place, half, others, place.y > 0.1 ? 0.8 : 1.4);
    // The water of a river has waves and stones: what floats on it is held all the same.
    if (top === undefined && !place.on && !place.flies && place.y > 0.05) {
      const under = over(place, half, others);
      if (under < place.y + 0.3) top = under;
    }
    const { x, z, y = place.y } = place.flies ? openAir(place, half, around(others, Infinity), toCamera) : top > 0.05 ? { ...place, y: top } : place.y > 0.5 ? place : { ...comeForward(place, half, around(others, measure.y), toCamera), y: 0 };
    group.position.set(x - (box.min.x + box.max.x) / 2, y - box.min.y, z - (box.min.z + box.max.z) / 2);
    group.updateMatrixWorld(true);
    if (!place.flies && !place.on) sitDown(group, others);
    if (place.on && /^tumbado/.test(group.userData.character?.plan?.cuerpo?.postura ?? '')) layDown(group, others);
    return;
  }
  const spot = freeSpot(measure.clone().multiplyScalar(0.5), around(others, measure.y), target, toCamera);
  const ray = new Raycaster(new Vector3(spot.x, 500, spot.z), DOWN), hit = ray.intersectObjects(others, true).find(({ point }) => point.y < 0.6);
  const middle = box.getCenter(new Vector3());
  group.position.x += spot.x - middle.x;
  group.position.z += spot.z - middle.z;
  group.position.y += (hit?.point.y ?? 0) - box.min.y;
  group.updateMatrixWorld(true);
}

// The points of the joins become places in the scene, and the body adapts to them.
import { Matrix4, Quaternion, Raycaster, Vector3 } from 'three';
import { bounds, gather, makeRoom } from './place.js';
import { flat } from './joins.js';

const UP = new Vector3(0, 1, 0), seen = ({ object }) => object.visible && !object.userData.isProxy;
const triple = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite) ? new Vector3(...value) : undefined;

/** A named point of something built, in the world: its own, or a place of its body when it is a character. */
export function pointOf(host, name, points) {
  host.updateMatrixWorld(true);
  const wanted = flat(name), key = Object.keys(points ?? {}).find(one => flat(one) === wanted), own = triple(points?.[key]);
  if (own) return host.localToWorld(own.multiplyScalar(0.01));
  const box = bounds(host), size = box.getSize(new Vector3()), middle = box.getCenter(new Vector3());
  if (host.userData.character) {
    const node = pattern => { let found; host.traverse(one => { if (!found && pattern.test(one.name)) found = one; }); return found?.getWorldPosition(new Vector3()); };
    // The model's right hand is the character's own.
    const hand = /right/.test(wanted) ? node(/^RightHand$/) ?? node(/^RightArm_9$/) : /left|hand/.test(wanted) ? node(/^LeftHand$/) ?? node(/^LeftArm_9$/) : undefined, head = node(/^Head$/) ?? middle;
    const other = wanted === 'arms' && (node(/^RightHand$/) ?? node(/^RightArm_9$/));
    if (other && hand) return hand.add(other).multiplyScalar(0.5);
    if (/hand|arm/.test(wanted) && hand) return hand;
    // An octopus gives what it has: somewhere in front of it, at half its height.
    if (/hand|arm|tentacle|paw|wing|claw/.test(wanted)) return middle.clone().addScaledVector(new Vector3(0, 0, 1).applyQuaternion(host.getWorldQuaternion(new Quaternion())), Math.max(size.x, size.z) * 0.5 + 0.06 * size.y);
    const across = new Vector3(1, 0, 0).applyQuaternion(host.getWorldQuaternion(new Quaternion())), side = /right/.test(wanted) ? -1 : /left/.test(wanted) ? 1 : 0;
    // Astride the neck, behind the head.
    if (/shoulders|neck/.test(wanted)) return head.clone().setY(head.y + 0.4 * (box.max.y - head.y)).add(new Vector3(0, 0, -0.12 * size.y).applyQuaternion(host.getWorldQuaternion(new Quaternion())));
    // On who sits, the lap is over its thighs, in front of its belly.
    if (/lap|knee|thigh/.test(wanted)) {
      const thighs = [node(/^LeftLeg_3$/), node(/^RightLeg_3$/)].filter(Boolean), one = /knee/.test(wanted) && side ? thighs[side > 0 ? 0 : 1] : undefined;
      if (thighs.length) {
        const on = one ?? thighs.reduce((sum, at) => sum.add(at), new Vector3()).divideScalar(thighs.length);
        return new Raycaster(on.clone().addScaledVector(UP, 0.1 * size.y), new Vector3(0, -1, 0), 0, 0.2 * size.y).intersectObject(host, true).find(seen)?.point ?? on;
      }
    }
    const at = /head|hat/.test(wanted) ? head : /shoulder/.test(wanted) ? head.clone().addScaledVector(across, (side || 1) * size.y * 0.13) : middle;
    const hit = new Raycaster(new Vector3(at.x, box.max.y + 1, at.z), new Vector3(0, -1, 0)).intersectObject(host, true).find(seen);
    return hit?.point ?? new Vector3(at.x, box.max.y, at.z);
  }
  // It was asked for and never given: the top, where it can be stood on.
  const hit = new Raycaster(new Vector3(middle.x, box.max.y + 1, middle.z), new Vector3(0, -1, 0)).intersectObject(host, true).find(seen);
  return hit?.point ?? new Vector3(middle.x, box.max.y, middle.z);
}

/** Those who sit on one thing need room between them: it grows until they have it. */
export function roomFor(host, seats) {
  let grow = 1;
  seats.forEach((one, i) => seats.slice(i + 1).forEach(other => {
    const way = ({ seat, hands }) => hands?.clone().sub(seat).setY(0), a = way(one), b = way(other), tall = (one.tall + other.tall) / 2;
    const between = other.seat.clone().sub(one.seat), faced = a && b && a.dot(b) < 0 && a.dot(between) > 0, apart = between.length();
    if (apart > 0.01) grow = Math.max(grow, (faced ? 1.35 : 0.42) * tall / apart);
  }));
  if (grow <= 1.02) return;
  const floor = bounds(host).min.y;
  host.scale.multiplyScalar(Math.min(2.2, grow));
  host.updateMatrixWorld(true);
  host.position.y += floor - bounds(host).min.y;
  host.updateMatrixWorld(true);
}

const across = (host, from, way, far) => new Raycaster(from, way, 0, far).intersectObject(host, true).filter(seen);
/** The surface below or above a point, when it was given a little inside or over it. */
function onto(host, point, tall) {
  const hits = across(host, point.clone().addScaledVector(UP, tall * 0.25), new Vector3(0, -1, 0), tall * 0.5);
  const near = hits.sort((a, b) => Math.abs(a.point.y - point.y) - Math.abs(b.point.y - point.y))[0];
  return near ? new Vector3(point.x, near.point.y, point.z) : point;
}

/**
 * How the body of who touches `host` must be: `touch` goes in its card, in metres from the place where it
 * sits or stands, and `matrix` says where that is in the world. `at` holds the points by part of the body.
 */
export function touching(host, at, tall, way, hanging) {
  // A wall with holds for the hands and the feet is climbed with them, and not hugged like a trunk.
  if (at.belly && (at.hands || at['right hand']) && (at.feet || at['right foot'])) at = { ...at, belly: undefined };
  const seat = at.seat ?? at.bottom, both = at.hands, floor = bounds(host).min.y;
  const hands = [at['right hand'], at['left hand']].filter(Boolean), feet = [at['right foot'], at['left foot']].filter(Boolean);
  const centre = list => list.reduce((sum, one) => sum.add(one), new Vector3()).divideScalar(list.length);
  const reach = both ?? (hands.length ? centre(hands) : undefined), middle = bounds(host).getCenter(new Vector3());
  let from, ahead, hug = false, hangs = false;
  const out = at.belly && outward(host, at.belly), open = out && !across(host, at.belly.clone().addScaledVector(UP, 0.16 * tall).addScaledVector(out, 0.05 * tall), out.clone().negate(), 0.4 * tall).length;
  if (open) {
    // On the edge of a window: the feet inside, and half of the body out.
    ahead = out;
    from = at.belly.clone().addScaledVector(out, -0.12 * tall).addScaledVector(UP, -0.45 * tall);
  } else if (at.belly) {
    // Against a trunk, holding it from the side where the point is.
    hug = true;
    ahead = middle.clone().sub(at.belly).setY(0);
    if (ahead.lengthSq() < 1e-6) ahead.set(-1, 0, 0);
    ahead.normalize();
    from = at.belly.clone().addScaledVector(ahead, -0.17 * tall).addScaledVector(UP, -0.16 * tall);
  } else if (seat) {
    from = onto(host, seat, tall);
    ahead = at.facing?.clone().sub(from) ?? reach?.clone().sub(from) ?? (feet.length ? centre(feet).sub(from) : undefined);
    ahead?.setY(0);
    if (!ahead || ahead.length() < 0.06 * tall) ahead = way?.clone() ?? new Vector3(0, 0, 1).applyQuaternion(host.getWorldQuaternion(new Quaternion()));
  } else {
    const stands = feet.length ? centre(feet) : at.feet;
    ahead = (reach ?? middle).clone().sub(stands ?? middle).setY(0);
    if (!stands) {
      // From outside, on the side where the thing is held.
      ahead = middle.clone().sub(reach ?? middle).setY(0);
      if (ahead.length() < 0.05 * tall) ahead.set(0, 0, 1).applyQuaternion(host.getWorldQuaternion(new Quaternion())).negate();
    }
    // Up a wall: against it, with its face to the rock.
    const climbs = stands && reach && reach.y - stands.y > 0.3 * tall && Math.hypot(reach.x - stands.x, reach.z - stands.z) < 0.3 * tall;
    if (climbs) ahead.copy(outward(host, stands)).negate();
    if (!stands && at.facing) ahead.copy(at.facing).sub(reach).setY(0);
    if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, 1);
    ahead.normalize();
    from = climbs ? stands.clone().addScaledVector(ahead, -0.22 * tall) : stands ? onto(host, stands, tall) : reach.clone().addScaledVector(ahead, -0.24 * tall).setY(floor);
    // Its hand is far over its head: it hangs from there.
    if (!stands && (hanging || reach.y - floor > 1.25 * tall)) from = reach.clone().addScaledVector(ahead, -0.2 * tall).addScaledVector(UP, -1.12 * tall), hangs = true;
  }
  ahead.normalize();
  // Too far for its arms: it comes nearer on the seat, and leans for the rest.
  const farthest = [both, ...hands].filter(Boolean).map(point => ({ out: point.clone().sub(from).dot(ahead), up: point.y - from.y }));
  let lean = 0;
  if (!hug && farthest.length) {
    const shoulder = (seat ? 0.32 : 0.7) * tall, arm = 0.34 * tall, need = Math.max(...farthest.map(({ out, up }) => out - Math.sqrt(Math.max(0, arm ** 2 - Math.min(arm, Math.abs(up - shoulder)) ** 2))));
    if (need > 0) {
      const slide = Math.min(need * 0.4, 0.2 * tall), nearer = onto(host, from.clone().addScaledVector(ahead, slide), tall);
      if (!seat || Math.abs(nearer.y - from.y) < 0.08 * tall) from = nearer.addScaledVector(UP, seat ? 0 : from.y - nearer.y);
      lean = Math.min(0.34 * tall, need - slide * (seat && Math.abs(nearer.y - from.y) >= 0.08 * tall ? 0 : 1));
    }
  }
  const turn = new Quaternion().setFromAxisAngle(UP, Math.atan2(ahead.x, ahead.z)), side = new Vector3(1, 0, 0).applyQuaternion(turn), ground = seat || hug ? floor : from.y, base = new Vector3(from.x, ground, from.z);
  const local = point => { const p = point.clone().sub(base).applyQuaternion(turn.clone().invert()); return [p.x, p.y, p.z]; };
  // What is under it decides if it sits astride or with its legs together.
  const low = from.clone().addScaledVector(UP, -0.05 * tall), wide = across(host, low.clone().addScaledVector(side, tall), side.clone().negate(), tall)[0], edge = across(host, low.clone().addScaledVector(ahead, 3 * tall), ahead.clone().negate(), 3 * tall), near = across(host, from.clone().addScaledVector(UP, -0.04 * tall), ahead, 3 * tall)[0];
  const width = wide ? tall - wide.distance : 0.03 * tall, front = edge[0] ? 3 * tall - edge[0].distance : 0.1 * tall;
  const touch = { ...(lean > 0 && { inclina: lean }), y: Math.max(0, from.y - ground), ...((seat || hug) && { sienta: true }), ancho: Math.max(0.02 * tall, width), delante: front, borde: Math.min(front, near?.distance || front) };
  // Seen from inside, its right hand is at x negative.
  const pair = (one, two, shared, apart) => {
    const found = { ...(one && { [-1]: local(one) }), ...(two && { 1: local(two) }) };
    if (shared && !one && !two) { const [x, y, z] = local(shared); found[1] = [x + apart, y, z]; found[-1] = [x - apart, y, z]; }
    return Object.keys(found).length ? found : undefined;
  };
  touch.manos = pair(at['right hand'], at['left hand'], both, 0.045 * tall);
  touch.pies = pair(at['right foot'], at['left foot'], at.feet, 0.06 * tall);
  if (hug) {
    const trunk = across(host, at.belly.clone().addScaledVector(ahead, 0.1 * tall).addScaledVector(side, tall), side.clone().negate(), tall)[0], half = Math.min(0.3 * tall, trunk ? tall - trunk.distance : 0.1 * tall);
    Object.assign(touch, { abraza: true, ancho: half, delante: 0.5 * tall, manos: { 1: [half, touch.y + 0.34 * tall, 0.3 * tall], [-1]: [-half, touch.y + 0.34 * tall, 0.3 * tall] }, pies: { 1: [half, Math.max(0, touch.y - 0.02 * tall), 0.3 * tall], [-1]: [-half, Math.max(0, touch.y - 0.02 * tall), 0.3 * tall] } });
  }
  return { touch, ahead, hangs, matrix: new Matrix4().compose(base, turn, new Vector3(1, 1, 1)) };
}

/** How far each hand and foot ended from the point it was sent to, in metres. */
export function missed(group, at) {
  group.updateMatrixWorld(true);
  const node = name => { let found; group.traverse(one => { if (one.name === name) found = one; }); return found?.getWorldPosition(new Vector3()); };
  const gaps = {};
  for (const [body, name] of [['right hand', 'RightHand'], ['left hand', 'LeftHand'], ['right foot', 'RightFoot'], ['left foot', 'LeftFoot']]) if (at[body]) { const here = node(name); if (here) gaps[body] = here.distanceTo(at[body]); }
  return gaps;
}

/** The point of a drawn thing goes to a point of another: the cake on its table, the lamp from its hook. */
export function placedAt(group, own, target, points) {
  const box = bounds(group), middle = box.getCenter(new Vector3());
  const from = own && own !== 'middle' && own !== 'bottom' && Object.keys(points ?? {}).length ? pointOf(group, own, points) : own === 'middle' ? middle : new Vector3(middle.x, box.min.y, middle.z);
  group.position.add(target.clone().sub(from));
  group.updateMatrixWorld(true);
}

/** A body that does not bend goes whole to where it was to sit, stand or hold on. */
export function stiff(group, { touch, matrix, ahead, hangs }, at) {
  matrix.decompose(group.position, group.quaternion, new Vector3());
  group.updateMatrixWorld(true);
  const box = bounds(group), tall = box.max.y - box.min.y, reach = at.hands ?? at['right hand'] ?? at['left hand'];
  const low = hangs && reach ? reach.y - 0.95 * tall : group.position.y + touch.y - (touch.abraza ? 0.3 * tall : 0);
  group.position.y += low - box.min.y;
  group.updateMatrixWorld(true);
  if (touch.abraza) press(group, at.belly, ahead);
}

/** Puts all the guests on their hosts, and the assemblies one beside another. */
export function assemble(guests, free) {
  // Whoever is on somebody who is on something goes with all of them.
  const path = part => { const list = [part]; while (list.at(-1).host && list.length < 12) list.push(list.at(-1).host); return list; }, root = part => path(part).at(-1);
  const hosts = [...new Set(guests.map(part => part.host))].sort((a, b) => path(a).length - path(b).length);
  for (const host of hosts) {
    if (host.lifted !== undefined) { host.groups[0].position.y = host.lifted; host.groups[0].updateMatrixWorld(true); }
    const own = guests.filter(part => part.host === host), loose = own.filter(part => !part.placed);
    if (loose.length) gather(host.groups[0], loose.flatMap(part => part.groups.map(group => ({ group, within: part.within, ends: part.ends, how: part.how, flies: part.flies }))));
    for (const part of own) followHost(part);
  }
  // One that moves takes everything it carries with it. Of two horses, each has its own rider.
  const under = new Map(guests.flatMap(part => part.groups.map((group, i) => [group, part.placed?.[i]?.host ?? part.host.groups[0]])));
  const base = group => { let one = group; for (let left = 12; under.has(one) && left; left--) one = under.get(one); return one; };
  const clusters = new Map(free.map(group => [group, [group]]));
  for (const group of under.keys()) clusters.get(base(group))?.push(group);
  for (const cluster of clusters.values()) if (cluster.length > 1) makeRoom(cluster, [...clusters.values()].filter(other => other !== cluster));
  return new Set(hosts.map(root));
}

/** Who hangs is where its hand is. */
export function hang(group, at) {
  const [body, name] = at['left hand'] && !at['right hand'] ? ['left hand', 'LeftHand'] : [at['right hand'] ? 'right hand' : 'hands', 'RightHand'];
  let hand;
  group.traverse(one => { if (one.name === name || !hand && one.name === name.replace('Hand', 'Arm_9')) hand = one; });
  if (!hand || !at[body]) return;
  group.position.add(at[body].clone().sub(hand.getWorldPosition(new Vector3())));
  group.updateMatrixWorld(true);
}

/** An umbrella goes as high and as wide as it takes to cover those who are under it, and its handle to a hand. */
export function shelter(group, handle, people) {
  const tall = Math.max(...people), box = bounds(group), size = box.getSize(new Vector3()), over = Math.max(0.05, box.max.y - handle.y);
  const grow = Math.min(3, Math.max(1, 0.8 * tall / over, 0.75 * people.reduce((sum, one) => sum + one, 0) / Math.max(size.x, 0.05)));
  group.scale.multiplyScalar(grow);
  group.position.y += 0.6 * tall - (group.position.y + (handle.y - group.position.y) * grow);
  group.updateMatrixWorld(true);
}

/** A baby in the arms of its mother: against her chest, looking where she looks. */
export function inArms(group, holder, hands) {
  group.quaternion.copy(holder.getWorldQuaternion(new Quaternion()));
  group.updateMatrixWorld(true);
  const box = bounds(group), size = box.getSize(new Vector3());
  group.position.add(hands.clone().addScaledVector(UP, 0.25 * size.y).sub(box.getCenter(new Vector3())));
  group.updateMatrixWorld(true);
}

// The side of a wall where a point is, seen from outside.
function outward(host, point) {
  const { max, min } = bounds(host), far = max.clone().sub(min).length() + 1;
  // A spike somewhere else makes the whole wall look thicker: what counts is its surface in front of the point.
  const sides = [[max.z - point.z, 0, 1], [max.x - point.x, 1, 0], [point.x - min.x, -1, 0], [point.z - min.z, 0, -1]].map(([edge, x, z]) => {
    const way = new Vector3(x, 0, z), hit = across(host, point.clone().addScaledVector(way, far), way.clone().negate(), 2 * far)[0];
    return { way, away: hit ? Math.abs(far - hit.distance) : far + edge };
  }).sort((a, b) => a.away - b.away);
  return sides[0].way;
}

/** Who hangs has room under its feet: the bar of a trapeze is not on the floor. */
export function hangHigh(group, point, tall) {
  group.position.y += Math.max(0, bounds(group).min.y + 1.4 * tall - point.y);
  group.updateMatrixWorld(true);
}

/** Seen from its back nobody is understood: the thing turns with whoever holds it until the face is seen. */
export function showFace(top, guests) {
  const ways = guests.map(group => new Vector3(0, 0, 1).applyQuaternion(group.getWorldQuaternion(new Quaternion())));
  if (!ways.length || !ways.every(({ z }) => z < -0.3)) return false;
  const [{ x, z }] = ways, wanted = (top.userData.character ? 1.4 : 0.9) * (x < 0 ? -1 : 1), centre = bounds(top, ...guests).getCenter(new Vector3()), turn = new Quaternion().setFromAxisAngle(UP, wanted - Math.atan2(x, z));
  top.position.sub(centre).applyQuaternion(turn).add(centre);
  top.quaternion.premultiply(turn);
  top.updateMatrixWorld(true);
  return true;
}

/** Beside who holds the umbrella, looking the same way. */
export function besideHolder(group, holder, i = 0) {
  group.quaternion.copy(holder.getWorldQuaternion(new Quaternion()));
  group.updateMatrixWorld(true);
  const way = new Vector3(i % 2 ? -1 : 1, 0, 0).applyQuaternion(group.quaternion), half = one => { const { x, z } = bounds(one).getSize(new Vector3()); return (Math.abs(way.x) * x + Math.abs(way.z) * z) / 2; };
  const from = bounds(holder), to = from.getCenter(new Vector3()).addScaledVector(way, (half(holder) + half(group)) * (0.95 + Math.floor(i / 2))), own = bounds(group), centre = own.getCenter(new Vector3());
  group.position.add(new Vector3(to.x - centre.x, from.min.y - own.min.y, to.z - centre.z));
  group.updateMatrixWorld(true);
}

/** After its host has moved, who is joined to it goes to its place again. */
export function followHost(part) {
  part.placed?.forEach(({ host, matrix }, i) => {
    host.updateMatrixWorld(true);
    const group = part.groups[i];
    if (!group) return;
    host.matrixWorld.clone().multiply(matrix).decompose(group.position, group.quaternion, group.scale);
    group.updateMatrixWorld(true);
  });
}

/** Who holds on to a trunk touches it with its belly, however thick it is. */
export function press(group, point, ahead) {
  const box = bounds(group), size = box.getSize(new Vector3()), front = [];
  const across = new Vector3(-ahead.z, 0, ahead.x), here = group.getWorldPosition(new Vector3());
  for (const y of [0.35, 0.5]) for (const x of [0, 0.06, -0.06]) {
    const from = new Vector3(here.x, box.min.y + size.y * y, here.z).addScaledVector(across, x * size.y).addScaledVector(ahead, 3 * size.y);
    const hit = new Raycaster(from, ahead.clone().negate(), 0, 6 * size.y).intersectObject(group, true).find(seen);
    if (hit) front.push(3 * size.y - hit.distance);
  }
  if (!front.length) return;
  front.sort((a, b) => a - b);
  const belly = front[Math.floor(front.length / 2)], wall = point.clone().sub(here).dot(ahead);
  group.position.addScaledVector(ahead, wall - belly + 0.03 * size.y);
  group.updateMatrixWorld(true);
}

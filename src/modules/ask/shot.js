// The first look at what has been made: the protagonists whole, not behind
// anything, and with their place around them. Several cameras are tried.
import { Box3, PerspectiveCamera, Ray, Raycaster, Vector2, Vector3 } from 'three';
import { frameBounds } from '../viewport/scene-review.js';
import { boxesOf } from './room.js';

const SIDES = [0.3, -0.3, 0.05, 0.7, -0.7, 1.1, -1.1], RISES = [0.2, 0.1, 0.34, 0.55, 0.85];
const FLANKS = [0.95, -0.95, 0.7, -0.7, 1.2, -1.2]; // of a body longer than wide
const PROFILES = [1.7, -1.7, 1.5, -1.5, 1.3, -1.3]; // of who looks into the scene, at a window or at a desk
const HEAVY = 6000;
const spread = [-0.8, -0.4, 0, 0.4, 0.8];

// What can hide something. Of what has too many triangles, its box is enough.
function screens(groups) {
  const list = [];
  for (const group of groups) if (group.userData.clay?.boxes) { if (group.visible) for (const box of boxesOf(group)) list.push({ box }); }
  else group.traverseVisible?.(node => {
    if (!node.isMesh || node.userData.isProxy) return;
    const { geometry, material } = node;
    if ([material].flat().every(m => m?.transparent && m.opacity < 0.6)) return;
    const box = new Box3().setFromObject(node, node.isSkinnedMesh);
    if (box.isEmpty()) return;
    const count = (geometry.index ?? geometry.attributes.position).count / 3;
    list.push({ box, node: node.isSkinnedMesh || node.isInstancedMesh || count > HEAVY ? undefined : node });
  });
  return list;
}

const ray = new Raycaster(), line = new Ray(), hit = new Vector3();
function nearest(from, direction, list, far) {
  line.set(from, direction);
  let best = far;
  for (const { box, node } of list) {
    if (box.containsPoint(from)) return 0;
    const at = line.intersectBox(box, hit)?.distanceTo(from) ?? Infinity;
    if (at >= best) continue;
    if (!node) { best = at; continue; }
    ray.set(from, direction);
    ray.far = best;
    const found = ray.intersectObject(node, false)[0];
    if (found) best = Math.min(best, found.distance);
  }
  return best;
}

/**
 * Where to look from. `focus` are the boxes that must be seen whole, `margin` the air
 * around them as a share of their size (less for small ones far apart), `hosts` what they stand on or use, `groups`
 * everything that could be in between, `faces` that they have a face, which is not
 * seen from high above, `flank` that it is a long body to be seen from the side, `profile` that all of
 * them look away from the front.
 */
export function bestShot({ focus, own = [], groups, margin = 0.4, fov = 38, aspect = 1.6, room, below = 0, hosts = [], landmark, faces = false, flank = false, profile = false }) {
  const box = focus.reduce((all, one) => all.union(one), new Box3());
  if (box.isEmpty()) return;
  const size = box.getSize(new Vector3()), long = Math.max(size.x, size.y, size.z), air = focus.length > 1 ? Math.min(long * margin, Math.max(long * 0.2, size.y * 1.2)) : long * margin, framed = box.clone().expandByVector(new Vector3(air, 0, air * 0.5));
  framed.max.y += air * 0.6;
  framed.min.y -= Math.min(air * below, Math.max(0, framed.min.y));
  // The bridge, the drums or the heap where they are is part of the picture, as far as it fits.
  const near = box.clone().expandByScalar(Math.max(size.x, size.y, size.z) * 0.7);
  for (const host of hosts) if (host.intersectsBox(near)) framed.union(host.clone().intersect(near));
  // The lighthouse of its keeper, the organ of who plays it: as much of it as leaves the protagonist in sight.
  if (landmark) framed.union(landmark.clone().intersect(box.clone().expandByVector(new Vector3(size.y * 2, size.y * 3.4, size.y * 5))));
  const others = screens(groups.filter(group => !own.includes(group)));
  const points = focus.flatMap(one => {
    const middle = one.getCenter(new Vector3()), half = one.getSize(new Vector3()).multiplyScalar(0.5);
    return [[0, 0], [0, 0.7], [0, -0.6], [0.6, 0.2], [-0.6, 0.2]].map(([x, y]) => middle.clone().add(new Vector3(half.x * x, half.y * y, half.z * 0.2)));
  });
  let best;
  for (const [i, rise] of (below ? RISES.slice(0, 3) : RISES).entries()) for (const [j, side] of (profile ? PROFILES : flank ? FLANKS : SIDES).entries()) {
    // The walls of a room are only behind.
    if (room && Math.abs(side) > (profile ? 1.4 : flank ? 1 : 0.7)) continue;
    const camera = new PerspectiveCamera(fov, aspect, 0.1, 2000);
    camera.position.set(Math.sin(side), rise, Math.cos(side));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    const view = frameBounds(camera, framed, 1.02);
    if (!view) continue;
    camera.position.fromArray(view.position);
    if (camera.position.y < 0.25) continue;
    camera.updateMatrixWorld(true);
    const away = camera.position.distanceTo(framed.getCenter(new Vector3()));
    if (others.some(({ box }) => box.distanceToPoint(camera.position) < Math.min(0.4, away * 0.05))) continue;
    let seen = 0;
    for (const point of points) {
      const way = point.clone().sub(camera.position), far = way.length();
      if (nearest(camera.position, way.normalize(), others, far) >= far * 0.985) seen++;
    }
    // Nor do they hide one another: a cook behind a pot is no picture of a cook.
    let hidden = 0;
    for (const [n, one] of focus.entries()) {
      // The horns of a tall one that show over a head are not the tall one.
      for (const high of [0.35, 0.55, 0.75]) {
        const eye = one.getCenter(new Vector3()).setY(one.min.y + high * (one.max.y - one.min.y)), way = eye.clone().sub(camera.position), far = way.length();
        if (focus.some((other, m) => m !== n && !other.containsPoint(eye) && nearest(camera.position, way.clone().normalize(), [{ box: other }], far) < far * 0.985)) hidden += high > 0.7 ? 0.6 : 0.2;
      }
    }
    // What fills the rest of the picture: things behind are company, things right in front are in the way.
    let company = 0, blocks = 0, left = 0, right = 0;
    if (own.length || groups.length > 1) for (const x of spread) for (const y of spread) {
      ray.setFromCamera(new Vector2(x, y), camera);
      const at = nearest(camera.position, ray.ray.direction.clone(), others, away * 8);
      if (at < away * 0.55) blocks++;
      else if (at < away * 8) {
        // A wall right beside is less company than a street that goes far.
        const worth = at < away * 1.6 ? 0.5 : 1;
        company += worth;
        if (x < 0) left += worth; else if (x > 0) right += worth;
      }
    }
    const n = spread.length ** 2, score = 4 * seen / points.length - 2 * hidden / focus.length + (own.length ? 1.2 : 0.3) * Math.min(1, company / n / 0.6) + (own.length ? 0.9 * Math.min(1, Math.min(left, right) / n / 0.2) : 0) - 2.5 * blocks / n - i * 0.12 - j * 0.06 - (faces ? 3.5 * Math.max(0, rise - 0.34) : 0);
    if (!best || score > best.score) best = { ...view, score, seen: seen / points.length };
  }
  return best && { position: best.position, target: best.target, fov: best.fov, seen: best.seen };
}

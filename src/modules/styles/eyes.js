// Eyes built in the material of each style, on top of a clean face.
import * as T from 'three';
import { moods } from '../objects/skin-face.js';

// `ball(radius, depth, colour, forward, right, up, material)` adds one flattened ball.
const EYES = {
  clay: { brow: true, lid: .62, size: 1.02, make({ R, ball, iris }) {
    ball(R, R * .42, '#f3eee2', 0);
    ball(R * .60, R * .26, iris, R * .24);
    ball(R * .36, R * .2, '#17120f', R * .36);
    ball(R * .15, R * .10, '#fffdf6', R * .50, -R * .2, R * .22);
  } },
  psx: { brow: true, lid: .60, size: 1.15, make({ R, ball, iris }) {
    ball(R, R * .40, '#fff8ea', 0);
    ball(R * .62, R * .26, iris, R * .24);
    ball(R * .42, R * .2, '#0d0a0a', R * .36);
    ball(R * .2, R * .12, '#ffffff', R * .50, -R * .2, R * .24);
  } },
  felt: { brow: true, lid: .80, size: 1.12, make({ R, ball, side }) {
    ball(R, R * .72, '#fbf6ea', R * .1, 0, 0, { roughness: .35, clearcoat: .3 });
    ball(R * .40, R * .14, '#0c0a0c', R * .76, -side * R * .12, -R * .04, { roughness: .9 });
  } },
  crochet: { size: 1, make({ R, ball }) {
    ball(R * .86, R * .72, '#0b090c', R * .18, 0, 0, { roughness: .10, clearcoat: 1 });
    ball(R * .2, R * .1, '#ffffff', R * .80, -R * .26, R * .32, { light: true });
    ball(R * .09, R * .06, '#ffffff', R * .82, R * .22, -R * .22, { light: true });
  } },
  tin: { brow: true, size: 1.05, make({ R, ball }) {
    const m = { roughness: .2, clearcoat: 1 };
    ball(R * 1.08, R * .20, '#0b0a0c', 0, 0, 0, m);
    ball(R * .95, R * .20, '#fdf6e4', R * .05, 0, 0, m);
    ball(R * .56, R * .16, '#0b0a0c', R * .12, 0, -R * .12, m);
    ball(R * .17, R * .1, '#fdf6e4', R * .22, -R * .16, R * .14, m);
  } },
  paper: { brow: true, size: 1.02, lift: .3, make({ R, ball, iris }) {
    const m = { roughness: 1 };
    ball(R, R * .1, '#fbf6e8', 0, 0, 0, m);
    ball(R * .62, R * .1, iris, R * .15, 0, -R * .06, m);
    ball(R * .38, R * .1, '#1b1418', R * .30, 0, -R * .06, m);
    ball(R * .14, R * .1, '#ffffff', R * .45, -R * .16, R * .14, m);
  } },
  porcelain: { size: 1, make({ R, ball }) {
    const m = { roughness: .12, clearcoat: 1 };
    ball(R, R * .26, '#122a78', 0, 0, 0, m);
    ball(R * .88, R * .26, '#f4f3ec', R * .04, 0, 0, m);
    ball(R * .52, R * .2, '#1a3d9c', R * .12, 0, 0, m);
    ball(R * .28, R * .16, '#050c30', R * .2, 0, 0, m);
    ball(R * .12, R * .08, '#ffffff', R * .32, -R * .14, R * .18, m);
  } },
  wood: { brow: true, lid: .58, size: 1, make({ R, ball, iris }) {
    const m = { roughness: .25, clearcoat: .6 };
    ball(R * 1.12, R * .3, '#6b3f1f', 0, 0, 0, { roughness: .8 });
    ball(R * .94, R * .4, '#f3e8d0', R * .06, 0, 0, m);
    ball(R * .5, R * .2, iris, R * .32, 0, 0, m);
    ball(R * .27, R * .14, '#120d0b', R * .42, 0, 0, m);
  } },
  shadow: { size: .95, lift: .5, make({ R, ball }) {
    ball(R * 1.12, R * .2, '#050202', 0, 0, 0, { light: true });
    ball(R * .90, R * .2, new T.Color(1.7, 1.15, .52), R * .3, 0, 0, { light: true });
    ball(R * .42, R * .2, '#050202', R * .6, -R * .2, 0, { light: true });
  } },
};
const SIDE_TURN = { shadow: 1.35, paper: 1.1 };

const enamel = (color, more) => new T.MeshPhysicalMaterial({ color, roughness: .5, ...more });
// A black pupil would hide on a black iris.
function visible(iris) {
  const c = new T.Color(iris), hsl = c.getHSL({}, T.SRGBColorSpace);
  return hsl.l < .22 ? c.setHSL(hsl.h, Math.min(.6, Math.max(.35, hsl.s)), .27, T.SRGBColorSpace) : c;
}

/** Builds the eyes of `actor` in one style and hangs them from its head. */
export function buildEyes(actor, style, { surface, pin }) {
  const kind = EYES[style], { eyes, k, quadruped } = actor;
  if (!kind || !eyes.length) return { eyes: [], parts: [] };
  const middle = eyes.reduce((s, e) => s + e.at.x, 0) / eyes.length, made = [], parts = [];
  const sideways = quadruped ? SIDE_TURN[style] ?? 0 : 0;
  for (const eye of eyes) {
    // Seen from the side, a flat animal shows one eye.
    if (sideways && eyes.some(other => other !== eye && other.at.x > eye.at.x)) continue;
    const R = eye.w * k * kind.size, side = Math.sign(eye.at.x - middle) || 1, turned = Math.atan2(eye.n.x, eye.n.z);
    const yaw = sideways || (Math.abs(turned) > .6 ? turned : 0), ahead = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    let at;
    if (yaw) at = eye.at.clone().addScaledVector(ahead, (sideways ? 4 : .6) * R / k);
    else {
      for (const [x, y] of [[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.4]]) {
        const hit = surface(eye.at.x + x * R / k, eye.at.y + y * R / k);
        if (hit && (!at || hit.z > at.z)) at = hit;
      }
      if (!at) continue;
      at.x = eye.at.x;
      at.y = eye.at.y;
    }
    const g = new T.Group();
    kind.make({ R, side, iris: visible(eye.iris), ball(radius, depth, color, forward, right = 0, up = 0, { light, ...more } = {}) {
      const b = new T.Mesh(new T.SphereGeometry(1, 40, 28), light ? new T.MeshBasicMaterial({ color }) : enamel(color, more));
      b.scale.set(radius, radius, depth);
      b.position.set(right, up, forward);
      g.add(b);
    } });
    const [, , , , tilt] = moods[eye.mood] ?? moods.calm, frown = Math.max(-.3, Math.min(.34, tilt + .08));
    if (kind.lid) {
      const lid = new T.Mesh(new T.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * .33), enamel(eye.skin, { roughness: .85, side: T.DoubleSide }));
      lid.scale.set(R * 1.05, R * 1.05, kind.lid * R * 1.08);
      lid.rotation.set(.24, 0, side * (eye.brow ? frown : -.05) * .8);
      g.add(lid);
    }
    g.rotation.y = yaw;
    g.position.z = .002 + (kind.lift ?? 0) * R;
    g.userData.tall = Math.max(.95, Math.min(1.4, eye.h / eye.w * .98));
    g.scale.y = g.userData.tall;
    made.push(g);
    parts.push(pin(actor.bones.head ?? eye.bone.parent, at, g));
    const above = kind.brow && eye.brow && !yaw && surface(eye.at.x + side * R * .12 / k, eye.at.y + R * 1.42 / k);
    if (above) {
      const brow = new T.Mesh(new T.CapsuleGeometry(R * .17, R * 1.25, 6, 14), enamel(eye.brow, { roughness: .8 })), hold = new T.Group();
      brow.rotation.z = Math.PI / 2 + side * frown;
      brow.position.z = .012 + R * .06;
      hold.add(brow);
      parts.push(pin(actor.bones.head ?? eye.bone.parent, above, hold));
    }
  }
  return { eyes: made, parts };
}

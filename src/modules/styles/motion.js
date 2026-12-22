// How each style moves the whole figure, on top of the clip that it plays.
import { Euler, Quaternion } from 'three';

const E = new Euler(),
  Q = new Quaternion(),
  bend = (b, x, y, z) => b && b.quaternion.multiply(Q.setFromEuler(E.set(x, y, z)));

// The time shown at clock c. Stop motion holds each pose, clockwork snaps to the next.
export function pacedTime(id, c, fps) {
  let t = c;
  if (fps < 24) {
    const f = fps,
      n = Math.floor(c * f),
      k = c * f - n;
    t = n / f;
    if (id === 'tin') {
      const e = Math.min(1, k / 0.45);
      t = (n + e * e * (3 - 2 * e) + Math.sin(k * 18) * Math.exp(-k * 7) * 0.12) / f;
    }
  }
  return id === 'crochet' ? c * 0.72 : t;
}
// c is the real clock and t the paced one. squash is the group around the figure, B its bones.
export function sway(id, { squash, B, c, t, look }) {
  switch (id) {
    case 'felt': {
      const s = Math.sin(c * 5.2);
      squash.position.y = 0.03 * Math.abs(s);
      squash.rotation.z = 0.05 * Math.sin(c * 2.6);
      bend(B.head, 0.16 * Math.sin(c * 5.2 - 0.9), 0.12 * Math.sin(c * 1.7), 0.16 * Math.sin(c * 2.6 - 0.8));
      bend(B.arm_left, 0.25 * Math.sin(c * 5.2 - 1.6), 0, 0.2 * Math.sin(c * 5.2 - 1.2));
      bend(B.arm_right, 0.25 * Math.sin(c * 5.2 - 1.9), 0, -0.2 * Math.sin(c * 5.2 - 1.5));
      break;
    }
    case 'tin':
      squash.rotation.z = 0.065 * Math.sin(t * 6.2);
      squash.rotation.y = 0.05 * Math.sin(t * 3.1);
      break;
    case 'paper':
      squash.rotation.z = 0.045 * Math.sin(t * 3);
      squash.position.y = 0.012 + 0.012 * Math.sin(t * 6);
      break;
    case 'crochet': {
      const s = 0.035 * Math.sin(c * 5.4);
      squash.scale.set(1 - s * 0.6, 1 + s, 1 - s * 0.6);
      squash.rotation.z = 0.03 * Math.sin(c * 2.7);
      bend(B.head, 0, 0, 0.09 * Math.sin(c * 2.7 - 0.7));
      break;
    }
    case 'porcelain': {
      const k = (c * look.fps) % 1;
      squash.position.y = 0.03 * Math.max(0, 1 - k * 4) * Math.min(1, k * 20);
      squash.rotation.y = 0.09 * Math.sin(Math.floor(c * look.fps) * 2.4);
      break;
    }
    case 'wood': {
      const s = Math.abs(Math.sin(c * 4.2));
      squash.position.y = 0.025 + 0.05 * s;
      squash.rotation.z = 0.05 * Math.sin(c * 2.1);
      bend(B.head, 0.1 * Math.sin(c * 4.2 - 0.8), 0, 0.12 * Math.sin(c * 2.1 - 0.9));
      bend(B.arm_left_low, 0.18 * Math.sin(c * 8.4), 0, 0);
      bend(B.arm_right_low, 0.18 * Math.sin(c * 8.4 + 1), 0, 0);
      bend(B.leg_left_low, 0.22 * s, 0, 0);
      bend(B.leg_right_low, 0.22 * (1 - s), 0, 0);
      break;
    }
    case 'shadow':
      squash.rotation.z = 0.04 * Math.sin(t * 2.6);
      squash.position.y = 0.01 * Math.sin(t * 9);
      break;
  }
}

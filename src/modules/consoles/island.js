import { modelKit } from './sculpt.js';
import { consoleTemplates } from './templates.js';

const milk = '#fff0b8',
  timber = '#975038',
  wood = '#c9793e',
  dark = '#562937',
  leaf = '#52b849',
  shadow = '#529935',
  lemon = '#ffdf43',
  berry = '#f04a31';
const quarter = Math.PI / 2;
function buildMill({ part, post, box, rock, beam, disk }, x, z) {
  part('MOLINO', x, 0, z, () => {
    disk(shadow, 0.18, 0.014, 0, 2.09, 1.44);
    post(timber, 0, 0.19, 0, 1.51, 1.45, 0.38, 10);
    post(milk, 0, 1.55, 0, 1.42, 0.98, 2.8, 10);
    for (const h of [0.42, 2.69, 2.88])
      post(wood, 0, h, 0, h > 1 ? 1.143 : 1.46, h > 1 ? 1.121 : 1.445, 0.139, 10);
    post('#9f322b', 0, 3.01, 0, 1.459, 1.379, 0.202, 10);
    post(berry, 0, 3.63, 0, 1.428, 0.106, 1.245, 10);
    post('#ffba3c', 0, 4.19, 0, 0.21, 0.197, 0.16, 8);
    post(timber, 0, 4.51, 0, 0.055, 0.055, 0.68, 6);
    box('#f84939', 0.288, 4.68, 0, 0.58, 0.277, 0.055, [0, 0, 0.11]);
    box(milk, 0, 0.646, 1.312, 1.083, 1.329, 0.14);
    box(timber, 0, 0.624, 1.407, 0.82, 1.215, 0.116);
    for (let i = -2; i <= 2; i++) box(wood, 0.146 * i, 0.62, 1.491, 0.121, 1.148, 0.075);
    for (const h of [0.24, 0.837]) box(timber, 0, h, 1.555, 0.85, 0.084, 0.045);
    rock(lemon, 0.219, 0.562, 1.627, 0.079);
    for (const s of [-1, 1]) {
      const tx = s * 0.86;
      box(timber, tx, 1.695, 0.826, 0.531, 0.729, 0.138, [0, s * 0.61, 0]);
      box('#57bbcf', tx + s * 0.049, 1.704, 0.91, 0.434, 0.545, 0.082, [0, s * 0.61, 0]);
      box(milk, tx + s * 0.094, 1.704, 0.987, 0.499, 0.056, 0.076, [0, s * 0.61, 0]);
      box(milk, tx + s * 0.094, 1.704, 0.987, 0.056, 0.601, 0.076, [0, s * 0.61, 0]);
    }
  });
  part('ASPAS', x, 2.91, z + 1.64, () => {
    for (let n = 0; n < 4; n++) {
      const a = n * quarter + 0.49;
      function paddle(color, across, r, w, h, depth, offset) {
        box(
          color,
          Math.sin(a) * r + Math.cos(a) * across,
          Math.cos(a) * r - Math.sin(a) * across,
          offset,
          w,
          h,
          depth,
          [0, 0, -a],
        );
      }
      paddle(timber, 0, 1.026, 0.138, 2.113, 0.125, 0.04);
      paddle(milk, 0.286, 1.4, 0.47, 1.27, 0.071, 0);
      paddle(berry, 0.288, 1.865, 0.48, 0.137, 0.081, 0.013);
      for (const k of [0.792, 1.324, 2.021]) paddle(wood, 0.286, k, 0.56, 0.076, 0.094, 0.044);
    }
    post(dark, 0, 0, 0.09, 0.345, 0.345, 0.227, 10, [quarter, 0, 0]);
    post(lemon, 0, 0, 0.25, 0.25, 0.16, 0.16, 8, [quarter, 0, 0]);
  });
}
function tree({ part, post, beam, rock, disk }, x, z, s) {
  part('FRUTAL', x, 0, z, () => {
    disk(shadow, 0.11, 0.019, 0.09, s * 1.32, s * 0.695);
    post('#8d492d', 0, s * 0.823, 0, 0.321 * s, 0.18 * s, 1.81 * s, 7);
    for (const k of [-1, 1]) beam(timber, [0, 0.75 * s, 0], [k * 0.58 * s, 1.817 * s, 0.02], 0.205 * s);
    for (const [offset, hue, y, r] of [
      [-0.61, '#5abc3f', 1.882, 0.99],
      [0.601, '#82d43c', 1.884, 1.036],
      [0, '#a0de3b', 2.657, 1.015],
      [0.027, '#6dca37', 2.077, 0.85],
    ]) {
      rock(hue, s * offset, y * s, offset === 0.027 ? 0.518 * s : 0, r * s, r * s, r * s, [0.22, 0.199, 0]);
    }
    for (const [dx, dy, dz] of [
      [0.32, 2.54, 0.871],
      [-0.63, 1.81, 0.814],
      [0.92, 1.921, 0.816],
      [-0.27, 2.016, 1.237],
    ]) {
      rock('#ff5638', s * dx, s * dy, s * dz, 0.151 * s, 0.167 * s, 0.156 * s);
      rock(milk, s * (dx - 0.052), s * (dy + 0.042), s * (dz + 0.121), 0.03 * s);
    }
  });
}
function flowers({ part, post, rock, random }, x, z, count) {
  part('FLORES', x, 0, z, () => {
    for (let i = 0; i < count; i++) {
      const dx = (random() - 0.5) * 1.483,
        dz = (random() - 0.5) * 0.713,
        h = 0.18 + random() * 0.25;
      const hue = [milk, '#ff7289', '#fef1cf', lemon][i % 4];
      post('#378742', dx, h * 0.5, dz, 0.02, 0.019, h, 4);
      for (let j = 0; j < 5; j++) {
        const a = (j * Math.PI * 2) / 5;
        rock(hue, dx + 0.075 * Math.sin(a), h + 0.073 * Math.cos(a), dz, 0.064, 0.069, 0.048);
      }
      rock('#ffab11', dx, h, dz + 0.045, 0.051);
    }
  });
}
const harvest = {
  '#5abc3f': '#d04c26',
  '#82d43c': '#ee6824',
  '#a0de3b': '#ffab25',
  '#6dca37': '#ee782a',
  '#92d646': '#e0aa41',
  '#559c32': '#b97628',
  '#529935': '#a15322',
  '#52b849': '#aa4033',
  '#6dbd31': '#c4561b',
  '#bee54e': '#ffd563',
  '#6cb931': '#c98a31',
  '#ff5638': '#ae183d',
  '#f04a31': '#2f8584',
  '#f84939': '#218798',
  '#9f322b': '#265065',
};
function pumpkins({ part, rock, post, disk }, x, z, s) {
  part('CALABAZAS', x, 0, z, () => {
    for (const [dx, dz, r] of [
      [0, 0, s],
      [s * 1.36, 0.123, s * 0.66],
      [-s * 1.376, -0.146, s * 0.724],
    ]) {
      disk('#b46427', dx, 0.016, dz, 1.04 * r, 0.79 * r);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        rock(
          i % 2 ? '#f66318' : '#ff8626',
          dx + Math.sin(a) * r * 0.49,
          r * 0.664,
          dz + Math.cos(a) * r * 0.49,
          r * 0.483,
          r * 0.718,
          r * 0.487,
        );
      }
      post('#57813e', dx, r * 1.31, dz, r * 0.155, r * 0.121, 0.618 * r, 5, [0.06, 0, 0.232]);
    }
  });
}
export function islandDefinition(variant) {
  const autumn = variant === 'autumn';
  const kit = modelKit('Isla Bellota', 64, autumn ? harvest : {});
  const { part, box, post, rock, beam, disk, random } = kit;
  // A single rolling plateau with a warm band of earth below the grass.
  part('ISLA', 0, 0, -0.963, () => {
    for (const [h, t, bottom, top, col] of [
      [-2.36, 1.25, 4.4, 6.8, '#8c5744'],
      [-1.306, 1.137, 6.773, 7.235, '#ba7042'],
      [-0.66, 0.312, 7.22, 7.37, '#d49045'],
      [-0.321, 0.468, 7.355, 7.555, '#559c32'],
      [-0.09, 0.18, 7.58, 7.522, '#92d646'],
    ]) {
      post(col, 0, h, 0, bottom, top, t, 16, undefined, 0.769);
    }
  });
  part('SENDERO', 0, 0, 0, () => {
    for (let i = -10; i < 11; i++) {
      const x = i * 0.607,
        z = 0.81 * Math.sin(x * 0.77) - 0.127;
      disk(i % 3 === 1 ? '#f9cf72' : '#efc86a', x, 0.012 + i * 0.00031, z, 0.713, 0.659, 9);
      for (let j = 0; j < 4; j++)
        disk(
          j % 2 ? '#dac26a' : '#ffe19a',
          x + (random() - 0.5) * 0.483,
          0.031 + random() * 0.004,
          z + (random() - 0.5) * 0.879,
          0.028 + random() * 0.077,
          0.042,
          5,
        );
    }
    for (let i = 0; i < 5; i++)
      disk('#f8d47c', -3.08 + i * 0.283, 0.031 + i * 0.001, -3 + i * 0.434, 0.626, 0.51, 9);
  });
  buildMill(kit, -3.29, -4.29);
  tree(kit, 4.46, -3.61, 1.232);
  tree(kit, 5.96, -1.517, 0.857);
  tree(kit, -6.09, -1.69, 0.868);
  for (const [x, z, h] of [
    [-5.89, 0.641, 0.532],
    [5.941, 0.845, 0.631],
    [2.613, -3.78, 0.728],
    [-0.94, -3.48, 0.419],
    [1.29, -3.47, 0.447],
    [-4.82, -2.536, 0.417],
  ]) {
    part('MATORRAL', x, 0, z, () => {
      for (const s of [-1, 0, 1])
        rock(s === 0 ? leaf : '#6dbd31', s * h * 0.913, h * 0.61, 0, h, h * (s ? 0.91 : 1.351), h, [0, 0.23, 0]);
    });
  }
  part('VALLA', 0, 0, -3.02, () => {
    for (let i = 0; i < 5; i++) {
      const x = -0.61 + i * 1.068;
      box(wood, x, 0.4, 0, 0.192, 0.8, 0.182);
      post('#ffbe62', x, 0.863, 0, 0.147, 0.05, 0.15, 4, [0, Math.PI / 4, 0]);
      if (i < 4) for (const y of [0.25, 0.622]) box('#d88b41', x + 0.533, y, -0.011, 1.112, 0.149, 0.115);
    }
  });
  part('LETRERO', 3.43, 0, -2.48, () => {
    box(timber, 0, 0.71, 0, 0.189, 1.4, 0.176);
    box(wood, 0, 1.172, 0.057, 1.39, 0.534, 0.12, [0, 0, 0.048]);
    box(milk, -0.028, 1.183, 0.143, 0.616, 0.077, 0.064);
    for (const s of [-1, 1]) box(milk, -0.305, 1.18 + s * 0.092, 0.149, 0.283, 0.078, 0.059, [0, 0, s * 0.733]);
  });
  for (let i = 0; i < 8; i++)
    part('HIERBAS', 0, 0, 0, () => {
      for (let n = 0; n < 25; n++) {
        const x = 12.53 * random() - 6.265,
          z = 6.352 * random() - 2.867;
        if (
          (x / 7) ** 2 + ((z + 0.961) / 5.247) ** 2 > 0.963 ||
          Math.abs(z - 0.812 * Math.sin(x * 0.77) + 0.127) < 0.768
        )
          continue;
        const edge = Math.abs(x) > 5.41 || z > 2.811 || z < -2.11;
        const h = edge ? 0.233 : 0.079;
        const tone = random() > 0.5 ? '#bee54e' : '#6cb931';
        for (const s of [1, -1])
          post(tone, x + s * h * 0.255, h * 0.46, z, 0.311 * h, 0, h * (1 + random() * 0.347), 3, [
            0,
            0,
            -s * 0.415,
          ]);
      }
    });
  for (const [x, z] of [
    [-5.33, 1.978],
    [5.34, 1.96],
    [-2.675, 3.134],
    [2.63, 3.17],
    [-1.12, -2.676],
    [2.01, -2.683],
    [-4.721, -1.813],
  ])
    flowers(kit, x, z, 5);
  if (autumn) {
    pumpkins(kit, -4.52, -2.531, 0.46);
    pumpkins(kit, 2.666, -2.48, 0.357);
    pumpkins(kit, -3.92, 2.902, 0.416);
    pumpkins(kit, 4.612, 2.364, 0.347);
    part('HOJAS', 0, 0, 0, () => {
      for (let i = 0; i < 96; i++) {
        const x = random() * 12 - 6,
          z = random() * 5.93 - 2.69;
        if ((x / 7) ** 2 + ((z + 0.961) / 5.247) ** 2 > 0.97) continue;
        rock(['#b73929', '#ec7624', '#ffd23c'][i % 3], x, 0.048, z, 0.14, 0.019, 0.079, [0, i * 0.764, 0]);
      }
    });
  }
  for (const [i, [x, z]] of consoleTemplates.n64.spots.entries()) {
    part('FICHA_' + i, x, 0.634, z, () => {
      post('#ffb71f', 0, -0.055, 0, 0.176, 0.275, 0.337, 8);
      post('#ffd137', 0, -0.278, 0, 0.05, 0.182, 0.122, 8);
      post('#985124', 0, 0.156, 0, 0.306, 0.284, 0.118, 8);
      post('#d9792c', 0, 0.251, 0, 0.291, 0.13, 0.103, 8);
      post('#683827', 0, 0.334, 0, 0.051, 0.037, 0.186, 5, [0, 0, -0.24]);
      rock('#acfb47', 0.125, 0.356, 0, 0.144, 0.079, 0.076, [0, 0, 0.473]);
      rock('#fff7c1', -0.088, 0.021, 0.239, 0.043, 0.057, 0.036);
    });
  }
  return kit.definition;
}

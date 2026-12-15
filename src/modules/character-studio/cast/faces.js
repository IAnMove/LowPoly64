import { palette } from './catalog.js';

export function addCastHead(p, rootY, { gem, ring, poly }, colors) {
  const { ink, skin, cloth, cream, gold, white, boot, leather, trim, scarf } = colors;
  const F = 'HEAD';
  const hair = palette[p.hairColor];
  const ps = p.body.startsWith('psx'),
    big = p.body === 'psx_heavy',
    round = p.body === 'n64_round';
  // Scale the same features to the selected head profile.
  const cx = 0,
    cy = rootY + (round ? 1.02 : big ? 0.89 : ps ? 0.82 : 0.95);
  const rx = (round ? 1.21 : big ? 1.09 : ps ? 0.77 : 1.045) * (p.head === 'broad' ? 1.087 : 1),
    ry = round ? 1.19 : ps ? 0.938 : 1.09,
    rz = rx * 0.92;
  const face = (key, col, rows, N = 8) =>
    ring(
      F,
      key,
      col,
      cx,
      cy,
      0,
      rows.map(([y, x, z, dx = 0, dz = 0]) => [y * ry, x * rx, z * rz, dx * rx, dz * rz]),
      N,
    );
  const coord = ([x, y, z]) => [x * rx, cy + y * ry, z * rz];
  const jewel = (key, col, x, y, z, b, t, u, dx = 0, dz = 0, N = 5) =>
    gem(F, key, col, ...coord([x, y, z]), rx * b, ry * t, rz * u, rx * dx, rz * dz, N);
  const flat = (label, col, points, z, flip = false) =>
    poly(
      F,
      label,
      col,
      points.map(([x, y]) => coord([x, y, z])),
      flip,
    );
  const circle = (k, col, x, y, z, u, v, N = 8) =>
    flat(
      k,
      col,
      Array.from({ length: N }, (_, j) => [
        x + u * Math.cos(((j + 0.5) * 2 * Math.PI) / N),
        y + v * Math.sin(((j + 0.5) * 2 * Math.PI) / N),
      ]),
      z,
    );
  const jaw = big || p.head === 'square' ? 0.87 : p.head === 'long' ? 0.44 : 0.615;
  face('Cara', skin, [
    [-0.862, jaw, 0.646, 0, 0.085],
    [-0.48, 1, 0.96],
    [0.36, 1, 0.96],
    [0.78, 0.805, 0.78],
    [0.94, 0.48, 0.5],
  ]);
  const sleepy = p.eyes.includes('sleepy'),
    stern = p.eyes === 'narrow',
    wide = p.eyes === 'wide';
  const slope = stern ? 0.051 : sleepy ? -0.034 : p.eyes === 'bright' ? 0 : -0.018;
  for (const s of [-1, 1]) {
    if (p.ears === 'point') {
      jewel('Oreja', skin, s * 0.98, -0.134, 0, 0.36, 0.315, 0.226, s * 0.47, -0.06);
      flat(
        'Interior',
        '#d06a5a',
        [
          [s * 0.96, -0.28],
          [s * 1.35, 0.106],
          [s * 0.99, -0.09],
        ],
        0.156,
        s < 0,
      );
    } else jewel('Oreja', skin, s * 0.964, -0.11, 0, 0.218, 0.269, 0.25);
    const x = s * 0.315,
      y = -0.111,
      t = stern ? 0.14 : sleepy ? 0.12 : wide ? 0.251 : 0.212;
    if (p.glasses === 'patch' && s === 1) {
      flat(
        'Correa',
        ink,
        [
          [-0.42, 0.37],
          [0.61, -0.236],
          [0.69, -0.153],
          [-0.25, 0.42],
        ],
        0.937,
      );
      circle('Parche', ink, x, y, 0.95, 0.249, 0.25);
      circle('Tachuela', gold, x + 0.115, y + 0.115, 0.962, 0.035, 0.035, 4);
    } else {
      if (p.glasses === 'round') {
        circle('Montura', ink, x, y, 0.913, 0.279, 0.312);
        circle('Vidrio', '#d1f4ee', x, y, 0.92, 0.223, 0.26);
        if (s > 0)
          flat(
            'Puente',
            ink,
            [
              [-0.1, -0.063],
              [0.1, -0.063],
              [0.1, 0.02],
              [-0.1, 0.02],
            ],
            0.938,
          );
      } else if (p.glasses === 'square') {
        flat(
          'Montura',
          ink,
          [
            [x - 0.274, y - 0.267],
            [x + 0.23, y - 0.267],
            [x + 0.29, y + 0.227],
            [x - 0.28, y + 0.227],
          ],
          0.913,
        );
        flat(
          'Vidrio',
          '#b2e8ee',
          [
            [x - 0.202, y - 0.193],
            [x + 0.176, y - 0.193],
            [x + 0.206, y + 0.165],
            [x - 0.211, y + 0.165],
          ],
          0.92,
        );
        if (s > 0)
          flat(
            'Puente',
            ink,
            [
              [-0.1, -0.063],
              [0.1, -0.063],
              [0.1, 0.02],
              [-0.1, 0.02],
            ],
            0.938,
          );
      }
      circle('Ojo', ink, x, y, 0.942, 0.174, t * 1.106);
      circle('Blanco', white, x, y - 0.01, 0.95, 0.155, t);
      circle('Iris', ink, x - s * 0.016, y, 0.961, 0.121, t * 0.978);
      circle('Brillo', white, x - 0.043, y + 0.32 * t, 0.972, 0.039, 0.043, 6);
      flat(
        'Ceja',
        hair,
        [
          [x - 0.166, y + t + 0.065 - s * slope],
          [x + 0.166, y + t + 0.065 + s * slope],
          [x + 0.166, y + t + 0.124 + s * slope],
          [x - 0.166, y + t + 0.124 - s * slope],
        ],
        0.928,
      );
    }
    if (!ps) circle('Rubor', '#ee805c', s * 0.473, -0.344, 0.91, 0.1, 0.042, 6);
  }
  jewel('Nariz', skin, 0, -0.284, 0.89, 0.078, 0.083, 0.079);
  const grin = p.mouth === 'grin',
    frown = p.mouth.includes('frown'),
    pout = p.mouth.includes('pout');
  if (grin) {
    flat(
      'Sonrisa',
      ink,
      [
        [-0.297, -0.426],
        [-0.13, -0.62],
        [0.107, -0.62],
        [0.283, -0.426],
      ],
      0.911,
    );
    flat(
      'Dientes',
      cream,
      [
        [-0.226, -0.449],
        [-0.146, -0.516],
        [0.131, -0.516],
        [0.226, -0.449],
      ],
      0.919,
    );
  } else if (pout) circle('Boca', leather, 0, -0.513, 0.915, 0.073, 0.057, 6);
  else {
    const dy = frown ? -0.079 : p.mouth === 'neutral' ? 0 : 0.078;
    for (const s of [-1, 1])
      flat(
        'Labio',
        ink,
        [
          [0, -0.56],
          [s * 0.179, -0.549 + dy],
          [s * 0.184, -0.5 + dy],
          [0, -0.51],
        ],
        0.911,
        s < 0,
      );
  }
  const spike = p.hair.includes('spike'),
    sleek = p.hair.includes('slick'),
    buzz = p.hair.includes('buzz');
  if (p.hair !== 'bald') {
    face('Pelo', hair, [
      [0.32, 1.05, 1.034],
      [0.67, 1.02, 1],
      [0.97, 0.756, 0.71, 0, -0.129],
      [1.06, 0.387, 0.44, 0, -0.178],
    ]);
    face('Nuca', hair, [
      [-0.799, 0.728, 0.427, 0, -0.399],
      [-0.432, 1.019, 0.629, 0, -0.416],
      [0.533, 1.057, 0.726, 0, -0.35],
      [0.846, 0.831, 0.653, 0, -0.313],
    ]);
    for (const s of [-1, 1])
      jewel('Patilla', hair, s * 0.787, 0.305, 0.47, 0.213, 0.496, 0.245, -s * 0.116, -0.111);
    if (!buzz && !['witch', 'cap', 'sailor', 'beanie'].includes(p.hat)) {
      for (let k = -2; k <= 2; k++) {
        const j = Math.abs(k);
        if (spike || sleek)
          jewel(
            'Cresta',
            hair,
            k * 0.325,
            0.799 - 0.069 * j,
            0.53,
            0.36,
            (spike ? 0.59 : 0.42) - 0.038 * j,
            0.411,
            k * 0.136,
            sleek ? -0.73 : -0.19,
            4,
          );
        else
          jewel(
            'Flequillo',
            hair,
            k * 0.301,
            0.49 - 0.02 * j,
            0.891 - j * 0.099,
            0.304,
            0.289 + (k % 2 ? 0.045 : -0.084),
            0.198,
            0.21,
            -0.18,
          );
      }
    }
    if (p.hair === 'bob') {
      for (const s of [-1, 1])
        jewel('Melena', hair, s * 0.842, -0.099, -0.278, 0.345, 0.837, 0.58, -s * 0.18, -0.125);
    } else if (p.hair === 'braids') {
      for (const s of [-1, 1]) {
        for (let k = 0; k < 5; k++)
          jewel(
            'Trenza',
            hair,
            s * (1.043 - 0.052 * k + (k % 2 ? 0.065 : 0)),
            0.054 - 0.304 * k,
            -0.334 - 0.149 * k,
            0.272 - 0.014 * k,
            0.267,
            0.264,
          );
        jewel('Lazo', gold, s * 0.84, -1.292, -0.936, 0.167, 0.135, 0.168);
        jewel('Mechon', hair, s * 0.83, -1.466, -0.971, 0.209, 0.206, 0.21);
      }
    } else if (p.hair.includes('pony')) {
      const lift = p.hair === 'low_pony' ? -0.21 : 0.74;
      jewel('Coleta', hair, 0, lift, -1.19, 0.57, 0.811, 0.56);
      jewel('Lazo', gold, 0, lift + 0.11, -0.91, 0.522, 0.198, 0.37);
    }
  }
  if (p.hat === 'acorn') {
    face('Bellota', '#c66c30', [
      [0.36, 1.066, 1.08],
      [0.69, 1.17, 1.19],
      [1.03, 0.99, 1.03],
      [1.275, 0.54, 0.59],
    ]);
    face('BandaBellota', '#803a26', [
      [0.35, 1.112, 1.12],
      [0.5, 1.19, 1.22],
      [0.62, 1.2, 1.22],
    ]);
    face('BordeBellota', gold, [
      [0.354, 1.13, 1.16],
      [0.412, 1.17, 1.2],
    ]);
    face(
      'Tallo',
      leather,
      [
        [1.2, 0.168, 0.18],
        [1.48, 0.11, 0.128, 0.05, 0],
        [1.56, 0.084, 0.105, 0.144, 0],
      ],
      6,
    );
    for (const s of [-1, 1]) {
      jewel(
        'Brote',
        s > 0 ? '#adf152' : '#59b93a',
        s * 0.42,
        1.426,
        -0.044,
        0.404,
        0.157,
        0.281,
        s * 0.32,
        0.14,
        5,
      );
      for (let n = 0; n < 2; n++)
        jewel(
          'Mota',
          cream,
          s * (0.24 + 0.43 * n),
          0.89 - 0.12 * n,
          1.025 - 0.183 * n,
          0.071,
          0.081,
          0.061,
          0,
          0,
          4,
        );
    }
    jewel('Broche', gold, 0, 0.5, 1.115, 0.146, 0.161, 0.065);
  } else if (p.hat === 'headset') {
    face('Diadema', ink, [
      [0.445, 1.12, 1.106],
      [0.623, 1.126, 1.108],
    ]);
    face('BandaLuz', '#5fead8', [
      [0.446, 1.132, 1.127],
      [0.491, 1.141, 1.127],
    ]);
    for (const s of [-1, 1]) {
      jewel('Casco', ink, s * 1.025, 0.004, 0.04, 0.32, 0.446, 0.454, 0, 0, 8);
      jewel('Auricular', cloth, s * 1.207, 0.016, 0.04, 0.221, 0.36, 0.36, 0, 0, 8);
      jewel('Anillo', cream, s * 1.329, 0.019, 0.04, 0.133, 0.251, 0.23, 0, 0, 6);
      jewel('LuzAudio', '#6cfaff', s * 1.414, 0.018, 0.04, 0.089, 0.132, 0.134, 0, 0, 6);
    }
    face(
      'Antena',
      ink,
      [
        [0.132, 0.05, 0.052, 1.201, 0],
        [0.94, 0.037, 0.043, 1.239, -0.24],
      ],
      4,
    );
    jewel('Led', '#ff5974', 1.24, 0.965, -0.24, 0.078, 0.09, 0.072);
  } else if (p.hat === 'witch') {
    face(
      'Ala',
      cloth,
      [
        [0.51, 1.52, 1.49],
        [0.63, 1.54, 1.49],
      ],
      10,
    );
    face('Copa', cloth, [
      [0.59, 1.077, 1.078],
      [1.21, 0.737, 0.76, -0.059, -0.08],
      [1.67, 0.405, 0.412, 0.114, 0],
      [1.87, 0.19, 0.192, 0.464, 0],
      [1.82, 0.048, 0.063, 0.811, 0.01],
    ]);
    face('Banda', ink, [
      [0.65, 1.065, 1.077],
      [0.882, 0.962, 0.961, -0.034, -0.021],
    ]);
    jewel('Hebilla', gold, 0, 0.754, 0.967, 0.192, 0.176, 0.067);
  } else if (p.hat === 'beanie') {
    face('Gorro', cloth, [
      [0.381, 1.101, 1.131],
      [0.894, 0.997, 1.026],
      [1.192, 0.55, 0.635],
    ]);
    face('Vuelta', cream, [
      [0.348, 1.135, 1.162],
      [0.543, 1.129, 1.174],
    ]);
    jewel('Pompon', cream, 0, 1.286, 0, 0.278, 0.246, 0.265);
  } else if (p.hat === 'cap' || p.hat === 'sailor') {
    const cap = p.hat === 'cap';
    face('Gorra', cap ? cloth : cream, [
      [0.42, 1.102, 1.124],
      [0.845, 1.071, 1.039],
      [1.136, 0.72, 0.781, 0, -0.072],
    ]);
    face('Banda', cap ? trim : palette.navy, [
      [0.37, 1.126, 1.145],
      [0.566, 1.12, 1.141],
    ]);
    if (cap)
      face('Visera', cloth, [
        [0.364, 0.91, 0.571, 0, 0.844],
        [0.464, 0.892, 0.586, 0, 0.828],
      ]);
    jewel('Escudo', gold, 0, 0.72, 1.039, 0.135, 0.162, 0.073);
  } else if (p.hat === 'goggles') {
    face('Cinta', leather, [
      [0.39, 1.134, 1.164],
      [0.618, 1.132, 1.161],
    ]);
    for (const s of [-1, 1]) {
      circle('Aro', boot, s * 0.345, 0.527, 1.133, 0.339, 0.315);
      circle('Laton', gold, s * 0.345, 0.527, 1.143, 0.291, 0.274);
      circle('Cristal', '#146481', s * 0.345, 0.527, 1.154, 0.231, 0.222);
      circle('Reflejo', '#96fafd', s * 0.345 - 0.069, 0.599, 1.16, 0.101, 0.054, 5);
    }
  } else if (p.hat === 'leaf') {
    jewel('Hoja', '#66ba39', 0.68, 0.684, 0.81, 0.235, 0.431, 0.204, 0.37, -0.174, 4);
    jewel('Brote', '#b8ea4c', 0.61, 0.733, 0.78, 0.116, 0.396, 0.147, -0.174, -0.112, 4);
    jewel('Flor', gold, 0.53, 0.462, 0.935, 0.126, 0.133, 0.136);
  } else if (p.hat === 'band') {
    face('Cinta', scarf, [
      [0.31, 1.103, 1.121],
      [0.533, 1.109, 1.123],
    ]);
    jewel('Nudo', scarf, -0.979, 0.469, -0.03, 0.242, 0.225, 0.21);
  }
}

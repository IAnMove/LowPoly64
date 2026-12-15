import { addCastHead } from './faces.js';
import { GENERATED_CHARACTER_MOLDS } from '../../../data/templates/generated-character-molds.js';
import { AVATAR_BODY_PRESETS } from '../../../data/avatar/catalog/body-presets.js';
import { resolveCast, palette, complexions } from './catalog.js';

// The six original Retrovisor molds define the joint positions. The costume is
// drawn facing +Z and converted to the molds' local -Z space at the boundary.
export function createCastDefinition(input) {
  const p = resolveCast(input);
  const preset = AVATAR_BODY_PRESETS.find((b) => b.id === p.body);
  const base = GENERATED_CHARACTER_MOLDS.find((m) => m.id === preset.moldId);
  const pieces = base.slots.flatMap((slot) =>
    slot.pieces
      .filter((o) => o.template === 'LABEL' || o.name === 'HEAD')
      .map((o) => ({
        name: o.name,
        parent: o.parent,
        position: (o.pivot || o.offset).slice(),
        geometry: { type: 'label' },
      })),
  );
  const lite = p.detail === 'lite';
  const skin = complexions[p.skin],
    cloth = palette[p.jacket];
  const at = (n) => pieces.find((t) => t.name === n).position;
  const Y = (n) => at(n)[1],
    X = (n) => at(n)[0];

  const ink = '#251d37',
    cream = '#fff1c3',
    gold = '#ffb32b',
    sole = '#2c1f38',
    boot = p.boots === 'brown' ? '#83442f' : palette[p.boots],
    leather = '#5c2d2d',
    seam = '#ead09a',
    coral = '#ff634e',
    white = '#fffbed',
    ocean = '#22dfcc';
  const big = p.body === 'psx_heavy',
    round = p.body === 'n64_round',
    dark = p.jacket === 'navy';
  const trim = dark ? gold : cream,
    pants = palette[p.pants];
  const h = Y('Hips'),
    shoulder = Y('Left_Upper_Arm'),
    a = shoulder - h,
    arm = X('Left_Upper_Arm'),
    leg = X('Left_Upper_Leg'),
    w = arm * 0.79,
    d = w * 0.63;
  // Stable per-part names let edits preserve unrelated manual changes.
  const counts = new Map();
  const piece = (parent, label, color, v, f, flat = false) => {
    const center = [0, 1, 2].map((i) => v.reduce((s, q) => s + q[i], 0) / v.length);
    const local = ([x, y, z]) => [-x, y, -z];
    const pts = v.map((u) => local(u.map((s, k) => s - center[k])));
    const n = (counts.get(label) || 0) + 1;
    counts.set(label, n);
    pieces.push({
      name: label === label.toUpperCase() ? label : label + '_' + n,
      parent,
      geometry: { type: 'custom', vertices: pts, faces: f },
      position: local(center),
      color,
      materialType: flat ? 'Basic' : 'Lambert',
    });
  };
  const ring = (parent, label, color, x, y, z, rows, N = 6) => {
    if (lite && N !== 8 && N > 4) N = 4;
    const v = [],
      f = [];
    rows.forEach(([dy, rx, rz, dx = 0, dz = 0], j) => {
      for (let i = 0; i < N; i++) {
        const t = (Math.PI * (i * 2 + 1)) / N,
          b = (j - 1) * N + i,
          k = (j - 1) * N + ((i + 1) % N);
        v.push([x + dx + Math.sin(t) * rx, y + dy, z + dz + Math.cos(t) * rz]);
        if (j) f.push([b, k, k + N], [b, k + N, b + N]);
      }
    });
    const m = v.length - N;
    for (let j = 1; j < N - 1; j++) f.push([0, j + 1, j], [m, m + j, m + j + 1]);
    piece(parent, label, color, v, f);
  };
  const block = (parent, label, color, x, y, z, wx, hy, dz, top = 1, dx = 0, offset = 0) =>
    ring(
      parent,
      label,
      color,
      x,
      y,
      z,
      [
        [-hy / 2, 0.707107 * wx, 0.707107 * dz],
        [hy / 2, 0.707107 * wx * top, 0.707107 * dz * top, dx, offset],
      ],
      4,
    );
  const gem = (parent, label, col, x, y, z, r, t, b, dx = 0, dz = 0, N = 5) => {
    if (lite) {
      piece(
        parent,
        label,
        col,
        [
          [x, y - t, z],
          [x - r, y, z],
          [x, y, z + b],
          [x + r, y, z],
          [x, y, z - b],
          [x + dx, y + t, z + dz],
        ],
        [
          [0, 2, 1],
          [0, 3, 2],
          [0, 4, 3],
          [0, 1, 4],
          [1, 2, 5],
          [2, 3, 5],
          [3, 4, 5],
          [4, 1, 5],
        ],
      );
      return;
    }
    ring(
      parent,
      label,
      col,
      x,
      y,
      z,
      [
        [-t, r * 0.32, b * 0.32],
        [-t * 0.1, r, b],
        [t, r * 0.4, b * 0.4, dx, dz],
      ],
      N,
    );
  };
  function poly(parent, label, col, vs, flip = false, flat = true) {
    const vertices = flip ? [...vs].reverse() : vs;
    const f = [];
    for (let k = 1; k < vs.length - 1; k++) f.push([0, k, k + 1]);
    piece(parent, label, col, vertices, f, flat);
  }
  // Independent palette for boots, gloves and trousers preserves contrast.
  ring(
    'Hips',
    'PELVIS',
    pants,
    0,
    h,
    0,
    [
      [-0.17, w * 0.87, d * 0.83],
      [0.24, w * 0.93, d],
    ],
    8,
  );
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'Left_' : 'Right_',
      suffix = s < 0 ? '_L' : '_R';
    const knee = Y(side + 'Lower_Leg'),
      ank = Y(side + 'Foot'),
      lx = leg * s,
      ux = arm * s;
    const B = side + 'Lower_Leg',
      U = side + 'Upper_Arm',
      D = side + 'Lower_Arm',
      H = side + 'Hand',
      F = side + 'Foot';
    const b = leg * 0.79,
      glove = big ? 0.36 : round ? 0.31 : 0.265;
    ring(
      side + 'Upper_Leg',
      'Calzon',
      pants,
      lx,
      knee,
      0,
      [
        [-0.09, b * 0.86, b * 0.97],
        [h - knee + 0.09, b * 1.08, b * 1.22],
      ],
      6,
    );
    ring(
      B,
      'Bota',
      boot,
      lx,
      ank,
      0,
      [
        [-0.03, b * 0.83, b],
        [0.72 * (knee - ank), b, b * 1.04],
        [knee - ank + 0.07, b * 0.89, b],
      ],
      6,
    );
    ring(
      B,
      'Vuelta',
      gold,
      lx,
      knee - 0.12,
      0,
      [
        [-0.14, b * 1.13, b * 1.18],
        [-0.035, b * 1.16, b * 1.23],
      ],
      6,
    );
    const soleH = ank * 0.44;
    ring(
      F,
      'Suela',
      sole,
      lx,
      0,
      b * 0.64,
      [
        [0, b * 1.18, 1.91 * b],
        [soleH, b * 1.19, 1.94 * b],
      ],
      6,
    );
    ring(
      F,
      'FOOT' + suffix,
      boot,
      lx,
      soleH,
      b * 0.64,
      [
        [0, b * 1.2, 1.91 * b],
        [ank * 0.8, b * 1.18, b * 1.68],
        [ank * 1.4, b * 0.87, b * 1.03, 0, -b * 0.53],
      ],
      6,
    );
    const e = Y(D),
      hand = Y(H);
    ring(
      U,
      'Manga',
      cloth,
      ux,
      e,
      0,
      [
        [-0.06, glove * 0.91, glove],
        [shoulder - e - 0.1, glove * 1.1, glove * 1.2],
        [shoulder - e + 0.12, glove * 0.8, glove * 0.83],
      ],
      6,
    );
    ring(
      U,
      'Ribete',
      trim,
      ux,
      e,
      0,
      [
        [0.04, glove * 1.02, glove * 1.1],
        [0.18, glove * 1.08, glove * 1.16],
      ],
      6,
    );
    ring(
      D,
      'Antebrazo',
      p.outfit === 'flight' ? ink : skin,
      ux,
      hand,
      0,
      [
        [0.09, glove * 0.78, glove * 0.87],
        [e - hand + 0.08, glove * 0.82, glove * 0.89],
      ],
      6,
    );
    ring(
      D,
      'Puno',
      leather,
      ux,
      hand,
      0,
      [
        [0, glove * 0.92, glove],
        [0.34, glove, glove * 1.12],
      ],
      6,
    );
    ring(
      D,
      'Hilo',
      gold,
      ux,
      hand,
      0,
      [
        [0.21, glove * 1.02, glove * 1.12],
        [0.28, glove * 1.04, glove * 1.14],
      ],
      6,
    );
    ring(
      H,
      'HAND' + suffix,
      boot,
      ux,
      hand,
      0,
      [
        [-glove * 1.35, glove * 0.65, glove * 0.74],
        [-glove * 0.64, glove * 1.04, glove * 1.09],
        [0.074, glove * 0.87, glove * 0.9],
      ],
      6,
    );
    gem(
      H,
      'Pulgar',
      boot,
      ux - s * glove * 0.53,
      hand - 0.005,
      glove * 0.66,
      glove * 0.5,
      glove * 0.65,
      glove * 0.49,
    );
  }
  const S = 'Spine',
    P = 'Hips';
  const torso = (key, col, rows) =>
    ring(
      S,
      key,
      col,
      0,
      h,
      0,
      rows.map(([yy, k]) => [a * yy, w * k, d * k]),
      8,
    );
  torso('TORSO', cloth, [
    [0.06, 0.91],
    [0.68, 1.09],
    [0.94, 1.13],
    [1.04, 0.7],
  ]);
  ring(
    'Neck',
    'Cuello',
    skin,
    0,
    shoulder,
    0,
    [
      [-0.08, 0.31, 0.32],
      [0.48, 0.3, 0.33],
    ],
    6,
  );
  const line = (key, col, xy, z = 0.99) =>
    poly(
      S,
      key,
      col,
      xy.map(([x, y]) => [w * x, h + a * y, d * z]),
    );
  if (p.outfit === 'petals') {
    torso('Jubon', cloth, [
      [-0.12, 1.21],
      [0.27, 0.96],
    ]);
    torso('Ruedo', cream, [
      [-0.144, 1.225],
      [-0.077, 1.194],
    ]);
    for (const s of [-1, 1]) {
      block(S, 'Tirante', boot, 0.36 * s * w, h + 0.655 * a, 1.009 * d, 0.117, 0.714 * a, 0.067, 1, s * w * 0.128);
      gem(S, 'Boton', gold, 0.354 * s * w, h + 0.668 * a, d * 1.1, 0.087, 0.094, 0.074);
      gem(
        S,
        'Solapa',
        '#9adc43',
        0.196 * s * w,
        h + 0.614 * a,
        d * 1.1,
        0.141 * w,
        0.182 * a,
        0.073,
        s * w * 0.204,
        0,
        4,
      );
    }
    block(S, 'Tallo', cream, 0, h + a * 0.47, d * 1.06, 0.055, 0.32 * a, 0.069);
  } else if (p.outfit === 'flight') {
    const light = '#5ef9ea';
    line(
      'Camiseta',
      ink,
      [
        [-0.28, 0.19],
        [0.29, 0.19],
        [0.372, 0.96],
        [-0.372, 0.96],
      ],
      1.038,
    );
    for (const s of [-1, 1]) {
      block(
        S,
        'Solapa',
        cream,
        s * 0.319 * w,
        h + a * 0.562,
        d * 1.044,
        0.126 * w,
        0.782 * a,
        0.063,
        0.97,
        s * w * 0.1,
      );
      block(S, 'Hombro', ink, s * w * 0.99, h + a * 0.935, 0, w * 0.563, 0.254, d * 1.54, 0.858);
      block(S, 'Baliza', light, s * w * 0.99, h + a * 0.949, d * 0.772, w * 0.286, 0.081, 0.042);
      block(
        S,
        'Banda',
        cloth,
        s * w * 0.578,
        h + 0.085,
        -0.35 * d,
        0.657 * w,
        0.761,
        0.646 * d,
        0.81,
        s * w * 0.128,
      );
    }
    block(S, 'Cierre', palette.grey, 0, h + 0.54 * a, d * 1.049, 0.043, 0.72 * a, 0.05);
    block(S, 'Placa', ink, 0.495 * w, h + 0.624 * a, d * 1.03, 0.345 * w, 0.236, 0.08);
    block(S, 'Identificador', light, 0.495 * w, h + 0.646 * a, d * 1.13, 0.263 * w, 0.062, 0.044);
  } else if (p.outfit === 'poncho') {
    const stripes = [
      [0.34, 1.66, trim],
      [0.395, 1.61, cloth],
      [0.47, 1.51, gold],
      [0.515, 1.47, cloth],
      [0.72, 1.39, trim],
      [0.76, 1.35, cloth],
      [0.94, 1.26, cloth],
      [1.05, 0.67],
    ];
    for (let i = 1; i < stripes.length; i++) torso('Poncho', stripes[i - 1][2], [stripes[i - 1], stripes[i]]);
    for (let k = -2; k <= 2; k++) {
      const x = k * 0.48,
        z = k === 0 ? 1.556 : Math.abs(k) === 1 ? 1.53 : 1.19;
      line(
        'Fleco',
        trim,
        [
          [x - 0.14, 0.345],
          [x, 0.262],
          [x + 0.14, 0.345],
        ],
        z,
      );
    }
  } else {
    const mono = p.outfit === 'overalls';
    const panel = mono ? pants : p.outfit === 'apron' ? cream : p.outfit === 'coat' ? ink : trim;
    line(
      'Pechera',
      panel,
      [
        [-0.36, 0.2],
        [0.36, 0.2],
        [0.43, 0.68],
        [-0.43, 0.68],
      ],
      1.032,
    );
    for (const s of [1, -1]) {
      block(
        S,
        'Tirante',
        mono ? pants : boot,
        s * w * 0.315,
        h + a * 0.785,
        d * 1.032,
        w * 0.133,
        a * 0.42,
        0.08,
        1,
        s * w * 0.075,
      );
      block(S, 'Remache', gold, s * w * 0.313, h + a * 0.625, d * 1.135, 0.106, 0.106, 0.042);
    }
    line(
      'Bolsillo',
      mono ? cloth : boot,
      [
        [-0.24, 0.49],
        [0, 0.426],
        [0.24, 0.49],
        [0.24, 0.59],
        [-0.24, 0.59],
      ],
      1.083,
    );
    if (p.outfit === 'apron') {
      torso('Delantal', cream, [
        [-0.12, 1.02],
        [0.16, 0.98],
      ]);
    } else if (p.outfit === 'tunic') {
      torso('Tunica', cloth, [
        [-0.21, 1.27],
        [0.17, 0.95],
      ]);
      torso('Borde', trim, [
        [-0.25, 1.3],
        [-0.19, 1.28],
      ]);
    } else if (p.outfit === 'coat') {
      torso('Faldon', cloth, [
        [-0.14, 1.19],
        [0.29, 0.97],
      ]);
      for (const s of [1, -1])
        block(S, 'Hombrera', gold, s * w, shoulder + 0.06, 0, w * 0.66, 0.22, d * 1.5, 0.82);
    }
  }
  const scarf = { red: '#dd3044', teal: ocean, collar: ink, cream, yellow: gold }[p.scarf] || cloth;
  if (p.scarf !== 'none')
    ring(
      S,
      'Bufanda',
      scarf,
      0,
      shoulder,
      0,
      [
        [-0.2, w * 0.84, d * 1.25],
        [-0.07, w * 0.92, d * 1.39],
        [0.19, w * 0.72, d * 1.14],
      ],
      8,
    );
  if (!['none', 'collar'].includes(p.scarf)) {
    line(
      'Pico',
      scarf,
      [
        [-0.46, 0.98],
        [0.07, 0.72],
        [0.53, 0.96],
      ],
      1.36,
    );
    block(S, 'Lazo', scarf, -w * 0.71, shoulder - 0.08, -0.09, w * 0.39, 0.32, 0.28, 0.62, -w * 0.33, -0.32);
  }
  ring(
    P,
    'Cinto',
    leather,
    0,
    h,
    0,
    [
      [0.05, w * 0.99, d * 1.105],
      [0.304, w * 1.025, d * 1.115],
    ],
    8,
  );
  block(P, 'Hebilla', gold, 0, h + 0.182, d * 1.077, w * 0.56, 0.26, 0.09);
  block(P, 'HebillaInterior', sole, 0, h + 0.182, d * 1.18, w * 0.316, 0.127, 0.05);
  const medal = (col, xy, off = 0) =>
    poly(
      P,
      'Insignia',
      col,
      xy.map(([x, y]) => [x * w * 0.212, h + 0.182 + y * 0.132, d * 1.18 + 0.035 + off]),
    );
  if (p.badge === 'wings') {
    for (const s of [-1, 1])
      medal(
        cream,
        [
          [0.02, -0.33],
          [0.6, -0.12],
          [0.91, 0.57],
          [0.06, 0.25],
        ]
          .map(([x, y]) => [x * s, y])
          [s < 0 ? 'reverse' : 'slice'](),
      );
  } else if (p.badge === 'anchor') {
    medal(cream, [
      [-0.7, 0.23],
      [0, -0.48],
      [0.7, 0.23],
      [0, -0.11],
    ]);
    medal(
      cream,
      [
        [-0.095, -0.29],
        [0.095, -0.29],
        [0.095, 0.49],
        [-0.095, 0.49],
      ],
      0.002,
    );
  } else if (p.badge === 'leaf')
    medal(ocean, [
      [-0.53, -0.42],
      [-0.18, -0.48],
      [0.51, 0.51],
      [-0.22, 0.34],
    ]);
  else if (p.badge === 'star') {
    medal(cream, [
      [-0.6, -0.25],
      [0.6, -0.25],
      [0, 0.62],
    ]);
    medal(
      cream,
      [
        [0.6, 0.25],
        [-0.6, 0.25],
        [0, -0.62],
      ],
      0.002,
    );
  } else
    medal(p.badge === 'wheel' ? seam : gold, [
      [0, -0.54],
      [0.57, 0],
      [0, 0.54],
      [-0.57, 0],
    ]);
  if (p.belt === 'lantern') {
    const x = w * 0.67,
      y = h - 0.22,
      z = d * 1.27;
    block(P, 'Asa', leather, x, h + 0.1, z, 0.105, 0.27, 0.136);
    for (const s of [-1, 1])
      ring(
        P,
        'Laton',
        gold,
        x,
        y + s * 0.245,
        z,
        [
          [-0.069, 0.25, 0.235],
          [0.069, 0.203, 0.19],
        ],
        6,
      );
    ring(
      P,
      'Luz',
      '#fff172',
      x,
      y,
      z,
      [
        [-0.206, 0.185, 0.165],
        [0.206, 0.185, 0.165],
      ],
      6,
    );
    pieces.at(-1).materialType = 'Basic';
    poly(P, 'Destello', white, [
      [x - 0.073, y, z + 0.171],
      [x, y - 0.142, z + 0.171],
      [x + 0.073, y, z + 0.171],
      [x, y + 0.142, z + 0.171],
    ]);
    for (const s of [-1, 1]) block(P, 'Farol', boot, x + s * 0.158, y, z + 0.07, 0.045, 0.413, 0.053);
  } else if (p.belt === 'tools') {
    for (const s of [-1, 1]) {
      block(P, 'Estuche', boot, s * w * 0.65, h + 0.048, d * 0.82, 0.31, 0.46, 0.24);
      block(P, 'Mango', gold, s * w * 0.65, h + 0.33, d * 0.82, 0.105, 0.25, 0.11);
      block(P, 'Llave', palette.grey, s * w * 0.65, h + 0.45, d * 0.82, 0.19, 0.145, 0.115);
    }
  } else if (p.belt !== 'buckle') {
    if (p.belt === 'seeds')
      for (let i = 0; i < 3; i++)
        gem(P, 'Semilla', gold, -w * (0.39 + i * 0.135), h + 0.11, d * 1.098, 0.07, 0.115, 0.065);
    block(P, 'Cartera', boot, w * 0.69, h + 0.088, d * 0.83, 0.38, 0.45, 0.27, 0.95);
    block(P, 'Solapa', gold, w * 0.69, h + 0.185, d * 0.83 + 0.127, 0.35, 0.092, 0.064);
  }
  if (p.pack === 'wicker') {
    const z = -d - 0.35,
      bb = w * 0.82,
      sz = a * 0.88;
    block(S, 'Cesta', '#bd6f31', 0, h + sz * 0.75, z, 2 * bb, sz, 0.84, 1.08);
    for (let i = 0; i < 6; i++)
      block(
        S,
        'Mimbre',
        i % 2 ? '#f2b954' : '#e49848',
        0,
        h + sz * (0.28 + 0.155 * i),
        z,
        bb * (2.06 + 0.028 * i),
        sz * 0.077,
        0.966,
        0.997,
      );
    for (const s of [-1, 1])
      block(S, 'Cinta', leather, s * bb * 0.61, h + sz * 0.75, z - 0.49, bb * 0.17, sz * 1.04, 0.073);
    ring(
      S,
      'Tapa',
      boot,
      0,
      h + sz * 1.25,
      z,
      [
        [0, bb * 1.46, 0.68],
        [0.125, bb * 1.52, 0.69],
      ],
      4,
    );
  } else if (p.pack === 'flowers') {
    ring(
      S,
      'Tiesto',
      '#dc6038',
      0,
      h + a * 0.46,
      -d - 0.21,
      [
        [0, w * 0.58, 0.35],
        [a * 0.45, w * 0.86, 0.525],
      ],
      6,
    );
    for (const s of [-1, 0, 1]) {
      const y = shoulder + 0.29 - Math.abs(s) * 0.23;
      block(S, 'Tallo', '#67b03b', s * 0.38, y - 0.36, -d - 0.25, 0.072, 0.75, 0.08, 1, s * 0.15);
      for (let i = 0; i < 5; i++)
        gem(
          S,
          'Petalo',
          s ? cream : coral,
          s * 0.47 + Math.cos(i * 1.257) * 0.15,
          y + Math.sin(i * 1.257) * 0.15,
          -d - 0.25,
          0.13,
          0.135,
          0.09,
        );
      gem(S, 'Polen', gold, s * 0.47, y, -d - 0.32, 0.12, 0.12, 0.11);
    }
  }
  if (p.pack === 'pod') {
    ring(
      S,
      'Semillero',
      '#be5e25',
      0,
      h + a * 0.608,
      -d - 0.33,
      [
        [-0.41 * a, w * 0.34, 0.207],
        [-0.135 * a, w * 0.716, 0.482],
        [0.18 * a, w * 0.721, 0.484],
        [0.28 * a, w * 0.69, 0.42],
      ],
      8,
    );
    ring(
      S,
      'Tapa',
      leather,
      0,
      h + a * 0.864,
      -d - 0.33,
      [
        [-0.092, w * 0.806, 0.554],
        [0.135, w * 0.81, 0.555],
        [0.283, w * 0.42, 0.279],
      ],
      8,
    );
    block(S, 'HebillaBolsa', gold, 0, h + a * 0.76, -d - 0.826, 0.225, 0.235, 0.084);
  } else if (p.pack === 'radio') {
    const z = -d - 0.235;
    block(S, 'Emisora', ink, 0, h + a * 0.65, z, w * 1.283, 0.816 * a, 0.563);
    block(S, 'Frontal', palette.grey, 0, h + a * 0.648, z - 0.285, w * 1.157, 0.733 * a, 0.063);
    block(S, 'Pantalla', ink, 0, h + a * 0.772, z - 0.327, 0.959 * w, 0.27 * a, 0.041);
    for (let i = 0; i < 5; i++)
      block(
        S,
        'Nivel',
        '#63ffe5',
        w * (i - 2) * 0.162,
        h + a * (0.706 + 0.015 * i),
        z - 0.353,
        0.09 * w,
        a * (0.047 + 0.03 * i),
        0.026,
      );
    for (let i = 0; i < 3; i++)
      block(S, 'Rejilla', ink, 0, h + a * (0.37 + 0.079 * i), z - 0.335, 0.83 * w, 0.065, 0.031);
    block(S, 'AntenaRadio', ink, w * 0.48, h + a * 1.082, z, 0.068, 0.765, 0.064);
    block(S, 'Testigo', coral, w * 0.48, h + a * 1.082 + 0.394, z, 0.087, 0.113, 0.082);
  } else if (p.pack === 'mail') {
    block(S, 'Saca', boot, 0, h + a * 0.69, -d - 0.24, 1.55 * w, 0.91 * a, 0.61, 1.08);
    block(S, 'Sobre', cream, 0, h + a * 0.72, -d - 0.55, 1.25 * w, 0.53 * a, 0.068);
    for (const s of [-1, 1])
      block(S, 'Sello', coral, s * w * 0.32, h + a * 0.816, -d - 0.603, 0.08, a * 0.24, 0.03, 1, s * w * 0.58);
    block(S, 'Lacre', coral, 0, h + a * 0.697, -d - 0.614, 0.214, 0.207, 0.04);
  } else if (p.pack === 'tank') {
    for (const s of [-1, 1]) {
      const x = s * 0.385 * w;
      ring(
        S,
        'Deposito',
        gold,
        x,
        h + a * 0.27,
        -d - 0.25,
        [
          [0, w * 0.29, w * 0.28],
          [a * 0.07, w * 0.365, w * 0.36],
          [a * 0.73, w * 0.365, w * 0.36],
          [a * 0.8, w * 0.22, w * 0.22],
        ],
        6,
      );
      for (const f of [0.34, 0.81])
        ring(
          S,
          'Cincha',
          boot,
          x,
          h + a * f,
          -d - 0.25,
          [
            [0, w * 0.381, w * 0.379],
            [0.113, w * 0.381, w * 0.379],
          ],
          6,
        );
    }
  } else if (p.pack === 'roll') {
    block(S, 'Mochila', boot, 0, h + a * 0.58, -d - 0.245, 1.37 * w, a * 0.76, 0.68);
    block(S, 'Esterilla', ocean, 0, h + a * 0.96, -d - 0.296, w * 1.92, 0.46, 0.56);
    for (const s of [-1, 1])
      block(S, 'Cincha', leather, s * w * 0.52, h + a * 0.96, -d - 0.296, 0.115, 0.49, 0.61);
  }
  addCastHead(
    p,
    Y('Head'),
    { gem, ring, poly },
    { ink, skin, cloth, cream, gold, white, boot, leather, trim, scarf },
  );
  // Include every accessory in the same animation slot as its anchor.
  const slotMap = Object.fromEntries(base.slots.map((slot) => [slot.slotId, []]));
  const slots = new Map(base.slots.flatMap((slot) => slot.pieces.map((piece) => [piece.name, slot.slotId])));
  for (const o of pieces) {
    const id = slots.get(o.name) || slots.get(o.parent);
    slotMap[id].push(o.name);
    slots.set(o.name, id);
  }
  return {
    name: p.name,
    pieces,
    archetype: base.archetype,
    slotMap,
    slotBindings: structuredClone(base.slotBindings),
    skeletonId: base.skeletonId,
    animationProfile: base.animationProfile,
  };
}

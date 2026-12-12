import { TAU, pair, warm, brass, ink, wood, oak, ivory, chamfer } from './kit.js';

// Two shallow crowns and a closed rim. Shared vertices keep all five points
// joined to the center when the animated pickup spins in silhouette.
function starGeometry() {
  const vertices = [
      [0, 0, 0.198],
      [0, 0, -0.198],
    ],
    faces = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.48 : 1.034;
    const angle = Math.PI / 2 + (i * TAU) / 10;
    const x = r * Math.cos(angle),
      y = r * Math.sin(angle);
    const z = i % 2 ? 0.129 : 0.056;
    vertices.push([x, y, z], [x, y, -z]);
    const a = 2 + i * 2,
      b = 2 + ((i + 1) % 10) * 2;
    faces.push([0, a, b], [1, b + 1, a + 1], [a, a + 1, b + 1], [a, b + 1, b]);
  }
  return { type: 'custom', params: { vertices, faces } };
}

export function props(id, { pieces, get, box, cut, drum, wheel, oval, turn, rail }) {
  const jade = '#36bdb1';
  const face = { rotation: [Math.PI / 2, 0, 0] };
  if (id === 'barrel') {
    turn(
      'BODY',
      [
        [0, -1.25],
        [0.97, -1.24],
        [1.13, -0.84],
        [1.22, 0],
        [1.13, 0.84],
        [0.97, 1.24],
        [0, 1.25],
      ],
      [0, 1.25, 0],
      oak,
      {},
      12,
    );
    for (const [name, y, r] of [
      ['TOP_RING', 2.24, 1.11],
      ['MID_RING', 1.25, 1.225],
      ['BOT_RING', 0.26, 1.11],
    ])
      wheel(name, r, 0.072, [0, y, 0], ink, face);
    drum('LID', 0.879, 0.9, 0.08, [0, 2.48, 0], '#d19762', {}, 12);
    drum('BUNG', 0.109, 0.127, 0.1, [0.42, 2.54, 0.02], wood);
    for (const s of [-0.54, -0.17, 0.19, 0.54])
      box('SEAM_' + s, [0.028, 0.017, Math.sqrt(0.74 - s * s) * 2], [s, 2.52, 0], wood);
  }
  if (id === 'crate') {
    get('BODY').color = oak;
    for (const s of pair) {
      for (const z of pair) box('POST_' + s + '_' + z, [0.2, 2.1, 0.2], [s * 0.96, 1, z * 0.96], wood);
      for (const y of [0.105, 1.895]) {
        box('RAIL_X_' + s + '_' + y, [2.07, 0.21, 0.17], [0, y, s * 0.994], wood);
        box('RAIL_Z_' + s + '_' + y, [0.17, 0.21, 2.07], [s * 0.994, y, 0], wood);
      }
      rail('BRACE_' + s, [s * 1.012, 0.21, -0.81], [s * 1.012, 1.79, 0.81], 0.128, '#f3bb70');
    }
    for (const s of pair) box('TOP_PLANK_' + s, [0.96, 0.07, 1.85], [0.49 * s, 2.01, 0], '#cf8754');
  }
  if (id === 'chest') {
    for (const s of pair) {
      cut('LID_STRAP_' + s, [0.2, 0.88, 1.69], [s * 0.81, 1.64, 0], brass, { parent: 'LID' });
      box('STRAP_' + s, [0.19, 1.21, 0.09], [s * 0.81, 0.61, 0.828], brass);
      for (const y of [0.27, 1.69])
        drum(
          'STUD_' + s + '_' + y,
          0.058,
          0.058,
          0.08,
          [s * 0.81, y, 0.873],
          warm,
          { ...face, parent: y > 1 ? 'LID' : 'BODY' },
          6,
        );
    }
    box('PLINTH', [2.29, 0.17, 1.69], [0, 0.085, 0], ink);
    box('KEYHOLE', [0.105, 0.18, 0.04], [0, 0.98, 0.91], ink);
    get('LID').color = oak;
  }
  if (id === 'lamp-post') {
    cut('LANTERN_FRAME', [0.87, 0.14, 0.87], [0.85, 2.87, 0], ink);
    get('LANTERN_GLASS').materialType = 'Basic';
    get('LANTERN_GLASS').opacity = 0.82;
    for (const s of pair)
      for (const t of pair)
        box('BAR_' + s + '_' + t, [0.062, 0.89, 0.062], [0.85 + s * 0.31, 3.34, t * 0.31], ink);
    cut('CORNICE', [0.91, 0.12, 0.91], [0.85, 3.8, 0], brass);
    drum('BASE_CAP', 0.32, 0.49, 0.43, [0, 0.4, 0], ink);
    drum('COLLAR', 0.231, 0.233, 0.18, [0, 0.71, 0], warm);
    rail('BRACE', [0, 3.47, 0], [0.54, 4.2, 0], 0.115, ink);
  }
  if (id === 'car_cm') {
    const parent = 'CHASSIS';
    for (const s of pair) {
      for (const t of pair)
        cut('SIDE_PANE_' + s + '_' + t, [0.083, 0.56, 0.82], [s * 1.014, 1.22, -0.22 + 0.47 * t], '#79bed5', {
          parent,
        });
      box('SKIRT_' + s, [0.08, 0.12, 2.1], [s * 1.24, 0.39, 0], ink, { parent });
      box('PULL_' + s, [0.075, 0.064, 0.265], [s * 1.254, 0.655, 0.24], ivory, { parent });
    }
    for (const p of pieces) if (/^(HEADLIGHT|TAILLIGHT)/.test(p.name)) p.position[2] *= 1.05;
    for (let i = 0; i < 5; i++)
      box('GRILLE_' + i, [0.112, 0.21, 0.07], [(i - 2) * 0.178, 0.58, -2.324], ink, { parent });
  }
  if (id === 'potion') {
    turn(
      'BOTTLE',
      [
        [0, -0.55],
        [0.31, -0.54],
        [0.536, -0.27],
        [0.56, 0],
        [0.465, 0.248],
        [0.19, 0.47],
        [0.17, 0.71],
      ],
      [0, 0.57, 0],
      '#b3e4ed',
      { opacity: 0.4 },
    );
    turn(
      'LIQUID',
      [
        [0, -0.44],
        [0.28, -0.43],
        [0.48, -0.17],
        [0.53, 0.1],
        [0.48, 0.21],
        [0, 0.215],
      ],
      [0, 0.51, 0],
      '#da458b',
    );
    drum('SEAL', 0.23, 0.23, 0.12, [0, 1.35, 0], brass);
    wheel('CORD', 0.175, 0.032, [0, 1.214, 0], wood, face);
    cut('LABEL', [0.33, 0.35, 0.08], [0, 0.56, 0.539], ivory);
    for (const s of pair)
      box('CROSS_' + s, s < 0 ? [0.206, 0.064, 0.03] : [0.064, 0.206, 0.03], [0, 0.56, 0.582], '#b03943');
  }
  if (id === 'portal' || id === 'crystal_switch') {
    const main = id === 'portal';
    if (main) {
      get('RING_OUTER').geometry.params.radialSegments = 5;
      get('RING_INNER').geometry.params.radialSegments = 4;
    }
    const n = main ? 10 : 6,
      r = main ? 1.79 : 0.82;
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n;
      box(
        'GLYPH_' + i,
        [0.18, 0.18, 0.12],
        main ? [r * Math.sin(a), 2.42 + r * Math.cos(a), 0.21] : [r * Math.sin(a), 0.33, r * Math.cos(a)],
        i % 2 ? jade : warm,
        { rotation: [0, 0, 0.785] },
      );
    }
  }
  if (id === 'coin' || id === 'red_coin') {
    const gold = id === 'coin';
    const r = gold ? 0.769 : 0.543,
      y = gold ? 1.5 : 1;
    const c = gold ? ivory : '#ffd3af';
    for (const s of pair) {
      wheel('RIM_' + s, r, r * 0.084, [0, y + s * r * 0.167, 0], c, { ...face, parent: 'COIN' }, 14);
      cut(
        'STAMP_' + s,
        [r * 0.69, 0.074, r * 0.69],
        [0, y + s * r * 0.212, 0],
        gold ? '#e38d20' : '#d43b47',
        { rotation: [0, 0.785, 0], parent: 'COIN' },
      );
    }
    if (!gold) get('COIN').rotation = [Math.PI / 2, 0, 0];
    if (gold) {
      const emblem = get('EMBLEM');
      emblem.pivot = emblem.position = [0, 1.707, 0];
      emblem.rotation = [0, 0.785, 0];
      emblem.color = ivory;
    }
  }
  if (id === 'checkpoint') {
    const tail = get('FLAG_TAIL');
    tail.pivot = tail.position;
    tail.rotation = [0, 0, -Math.PI / 2];
    for (const s of pair)
      box('CREST_' + s, [0.27, 0.27, 0.074], [0.715, 3.02, s * 0.039], ivory, {
        parent: 'FLAG',
        rotation: [0, 0, 0.785],
      });
    for (const y of [0.58, 2.58, 3.45]) drum('COLLAR_' + y, 0.143, 0.143, 0.108, [0, y, 0], warm);
  }
  if (id === 'key') {
    cut('GEM', [0.354, 0.354, 0.17], [0, 2.11, 0], jade, { rotation: [0, 0, 0.785], parent: 'KEY_HEAD' });
    for (const y of [0.64, 1.64])
      box('COLLAR_' + y, [0.32, 0.095, 0.16], [0, y, 0], warm, { parent: 'KEY_SHAFT' });
  }
  if (id === 'question_block') {
    const mark = (name, w, h, x, y) => box(name, [w, h, 0.09], [x, y, 0.825], ivory, { parent: 'BLOCK' });
    mark('MARK_TOP', 0.72, 0.19, 0, 1.465);
    mark('MARK_FRONT', 0.19, 0.385, 0.28, 1.28);
    mark('MARK_SIDE', 0.47, 0.182, 0.13, 1.081);
    mark('MARK_FOOT', 0.2, 0.19, 0, 0.518);
    mark('HOOK', 0.183, 0.246, 0, 0.888);
    mark('TIP', 0.165, 0.168, -0.278, 1.317);
  }
  if (id === 'item_box')
    for (const s of pair)
      for (const t of pair)
        box('STRUT_' + s + '_' + t, [0.126, 1.69, 0.126], [0.81 * s, 1, 0.81 * t], jade, { parent: 'RIG' });
  if (id === 'star_pickup') {
    const parent = 'RIG';
    get('CORE').geometry = starGeometry();
    for (const [i, name] of ['TOP', 'LEFT', 'BOTTOM', 'FRONT', 'RIGHT'].entries()) {
      const a = (i * TAU) / 5;
      const p = oval(
        'POINT_' + name,
        [0.049, 0.156, 0.034],
        [-0.619 * Math.sin(a), 1.2 + 0.619 * Math.cos(a), 0.112],
        ivory,
        { parent, rotation: [0, 0, a] },
        5,
        3,
      );
      p.pivot = p.position;
    }
    const back = cut('POINT_BACK', [0.436, 0.436, 0.089], [0, 1.2, -0.18], '#eb952b', {
      parent,
      rotation: [0, 0, Math.PI / 4],
    });
    back.pivot = back.position;
    for (const s of pair) {
      const eye = oval('EYE_' + (s < 0 ? 'L' : 'R'), [0.073, 0.153, 0.056], [s * 0.166, 1.238, 0.181], ink, {
        parent,
      });
      eye.pivot = eye.position;
      oval('GLINT_' + s, [0.026, 0.036, 0.023], [s * 0.166 - 0.01, 1.29, 0.233], ivory, { parent }, 5, 3);
      oval('BLUSH_' + s, [0.078, 0.041, 0.044], [0.306 * s, 1.095, 0.159], '#f68e47', { parent });
    }
  }
  if (id === 'campfire' || id === 'torch') {
    const p = get('FLAME_OUTER'),
      h = p.geometry.params.height;
    for (const s of pair) {
      const size = h * (s < 0 ? 0.46 : 0.63);
      drum(
        'TONGUE_' + s,
        0.012,
        h * 0.165,
        size,
        [s * h * 0.24, p.position[1] - 0.02, 0],
        '#ff8730',
        { parent: 'FLAME_OUTER', rotation: [0, 0, -s * 0.44], materialType: 'Basic' },
        5,
      );
    }
    get('FLAME_INNER').position[2] += 0.216 * h;
    get('FLAME_INNER').materialType = 'Basic';
  }
  if (id === 'signpost') {
    get('BOARD_ARROW').rotation = [0, 0, -Math.PI / 2];
    get('BOARD_ARROW').geometry.params = { width: 0.72, height: 0.67, depth: 0.12 };
    for (const s of pair) rail('ARROW_' + s, [0.85, 2.6 + 0.19 * s, 0.085], [1.21, 2.6, 0.085], 0.081, ivory);
    box('LINE', [0.95, 0.081, 0.081], [0.66, 2.6, 0.085], ivory);
  }
  if (id === 'ladder')
    for (const p of pieces.filter((p) => p.name.startsWith('RUNG'))) {
      p.geometry.params.width = 1.29 + (p.position[1] - 2.1) * 0.12;
      for (const s of pair)
        box(
          p.name + '_PEG_' + s,
          [0.068, 0.068, 0.07],
          [(s * p.geometry.params.width) / 2, p.position[1], 0.094],
          warm,
        );
    }
  if (id === 'spring_pad')
    for (let i = 0; i < 4; i++)
      wheel('COIL_' + i, 0.45, 0.06, [0, 0.45 + i * 0.211, 0], ink, { ...face, parent: 'SPRING' }, 8);
  if (['pressure_plate', 'button', 'lever', 'spike_trap', 'breakable_tablet'].includes(id)) {
    const base = get('BASE');
    if (base) {
      const { width: w, depth: d, height: h } = base.geometry.params;
      if (w && d)
        for (const s of pair)
          for (const t of pair)
            box(
              'CLIP_' + s + '_' + t,
              [w * 0.155, h * 0.85, d * 0.162],
              [s * w * 0.429, base.position[1], t * d * 0.431],
              warm,
            );
    }
  }
  if (id === 'bumper') {
    drum('SLEEVE', 0.93, 1, 0.16, [0, 0.38, 0], ink, {}, 12);
    wheel('ACCENT', 0.49, 0.051, [0, 0.725, 0], warm, face);
  }
  if (id === 'treasure_pile')
    for (let i = 0; i < 9; i++) {
      const a = (TAU * i) / 9;
      drum(
        'TOKEN_' + i,
        0.181,
        0.181,
        0.07,
        [Math.sin(a) * 0.844, 0.44, Math.cos(a) * 0.844],
        i % 2 ? warm : ivory,
        { rotation: [0.2, 0, 0.17] },
        7,
      );
    }
  for (const p of pieces) {
    if (p.name.includes('_PEG_') || p.name.startsWith('HEADLIGHT')) continue;
    if (
      /^(BODY|BASE|LID|BLOCK|TABLET|BUTTON|TOP|RIM|CHASSIS|CABIN|HEADLIGHT|BUMPER|BAND|LOCK|SHIELD|CORE|HANDLE|WRAP|ARM|GRIP|TRIM|PLATE|GUARD|BOARD|RUNG|RAIL|PANEL|SOCKET|FRAME)/.test(
        p.name,
      )
    )
      chamfer(p);
  }
}

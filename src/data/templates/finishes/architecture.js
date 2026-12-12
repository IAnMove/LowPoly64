import { TAU, pair, sidename, warm, ink, wood, oak, ivory, chamfer, mix } from './kit.js';

const stone = '#858b99',
  dark = '#574044',
  glass = '#4ca0aa',
  red = '#b64736',
  teal = '#317c7c';
const roofs = {
  barn: '#4f6075',
  blacksmith: '#465162',
  chapel: '#447089',
  cottage: '#ae5338',
  dojo: '#344958',
  house: '#b94737',
  inn: '#397071',
  library: '#527794',
  manor: '#765265',
  shop: '#4b7395',
  tavern: '#92383a',
  temple: '#548884',
  townhouse: '#c36542',
  warehouse: '#51607a',
  watermill: '#8f4640',
};

// Place trim from the facade dimensions, so a change to the original building
// keeps its windows, lintels and roof seated on the same walls.
function building(id, { pieces, get, box, cut, rail, drum }) {
  const roofColor = roofs[id];
  const frames = pieces.filter((p) => /^(BODY(_LOW|_MAIN|_TOP)?|WALLS|WING_[LR])$/.test(p.name));
  for (const p of frames) {
    const { width: w, depth: d, height: h } = p.geometry.params;
    const [x, y, z] = p.position;
    const floor = y - h / 2,
      top = y + h / 2;
    const tag = p.name + '_';
    const wing = p.name.startsWith('WING');
    const lower = p.name === 'BODY_LOW';
    const trim = id === 'temple' || id === 'chapel' ? '#d8b887' : dark;
    p.color =
      id === 'barn'
        ? '#b94132'
        : id === 'blacksmith'
          ? stone
          : id === 'temple'
            ? '#eee1c6'
            : id === 'warehouse'
              ? '#aab4b6'
              : wing
                ? '#dfbfa1'
                : '#f1d6ac';
    box(tag + 'PLINTH', [w + 0.13, 0.22, d + 0.13], [x, floor + 0.11, z], lower ? wood : stone);
    for (const s of pair)
      for (const t of pair)
        box(
          tag + 'TIMBER_' + s + '_' + t,
          [0.155, h, 0.155],
          [x + s * (w / 2 - 0.025), y, z + t * (d / 2 - 0.025)],
          trim,
        );
    box(tag + 'BEAM', [w + 0.19, 0.18, d + 0.18], [x, top - 0.08, z], trim);
    if (!lower) {
      const roof = get(
        wing ? 'ROOF_' + p.name.at(-1) : id === 'manor' ? 'ROOF_MAIN' : id === 'dojo' ? 'ROOF_LOW' : 'ROOF',
      );
      const rw = w + (id === 'dojo' ? 1.36 : 0.73),
        rd = d + 0.76;
      const rh = roof.geometry.params.height;
      roof.geometry = { type: 'pyramid', params: { width: rw, height: rh } };
      roof.rotation = [0, 0, 0];
      roof.scale = [1, 1, rd / rw];
      roof.position = [x, top + rh / 2 + 0.1, z];
      roof.color = roofColor;
      box(tag + 'EAVE', [rw, 0.16, rd], [x, top + 0.036, z], mix(roofColor, ink, 0.42));
      if (!wing && id !== 'dojo') {
        const f = 0.7;
        box(
          tag + 'TILE_COURSE',
          [rw * f + 0.1, 0.085, rd * f + 0.1],
          [x, top + rh * (1 - f) + 0.12, z],
          mix(roofColor, ink, 0.23),
        );
      }
    }
    if (!wing && d > 3 && id !== 'watermill') {
      for (const s of pair)
        for (const t of pair) {
          const at = [x + (s * w) / 2, y + 0.15, z + t * d * 0.236];
          const wh = Math.min(1.15, h * 0.48);
          box(tag + 'SIDE_FRAME_' + s + '_' + t, [0.13, wh + 0.17, 0.86], at, trim);
          box(
            tag + 'SIDE_PANE_' + s + '_' + t,
            [0.085, wh, 0.68],
            [at[0] + s * 0.062, at[1], at[2]],
            id === 'tavern' ? warm : glass,
          );
          box(tag + 'SIDE_BAR_' + s + '_' + t, [0.11, 0.08, 0.72], [at[0] + s * 0.068, at[1], at[2]], ivory);
        }
    }
    if (wing || (id === 'inn' && !lower)) {
      for (const s of pair)
        box(tag + 'BAY_' + s, [0.56, 0.84, 0.12], [x + s * w * 0.21, y, z + d / 2], glass);
    }
  }
  for (const p of [...pieces]) {
    const [x, y, z] = p.position;
    const { width: w, height: h } = p.geometry.params || {};
    if (/^(WINDOW(_L|_R)?|WIN_(LOW|TOP)_[LR]|LOFT)$/.test(p.name)) {
      p.color = id === 'inn' || id === 'tavern' ? warm : glass;
      box(p.name + '_FRAME', [w + 0.21, h + 0.22, 0.118], [x, y, z - 0.025], dark);
      box(p.name + '_SILL', [w + 0.31, 0.105, 0.27], [x, y - h / 2 - 0.063, z + 0.05], oak);
      box(p.name + '_MULLION', [0.074, h, 0.065], [x, y, z + 0.055], ivory);
      box(p.name + '_TRANSOM', [w, 0.073, 0.065], [x, y + 0.035, z + 0.055], ivory);
    }
    if (p.name === 'DOOR') {
      p.color = id === 'shop' || id === 'cottage' ? teal : wood;
      box('CASING', [w + 0.27, h + 0.15, 0.125], [x, y + 0.07, z - 0.022], dark);
      box('LINTEL', [w + 0.41, 0.155, 0.25], [x, y + h / 2 + 0.127, z + 0.02], oak);
      for (const s of pair) box('STILE_' + s, [0.073, h, 0.065], [x + s * w * 0.39, y, z + 0.065], oak);
      cut('STEP', [w + 0.47, 0.14, 0.53], [x, 0.07, z + 0.21], stone);
      drum(
        'DOOR_PULL',
        0.07,
        0.07,
        0.092,
        [x + w * 0.28, y, z + 0.11],
        warm,
        { rotation: [Math.PI / 2, 0, 0] },
        6,
      );
    }
  }
  const chimney = get('CHIMNEY');
  if (chimney) {
    const [x, y, z] = chimney.position,
      w = chimney.geometry.params.width;
    const h = y + chimney.geometry.params.height / 2;
    box('CHIMNEY_CAP', [w + 0.18, 0.22, w + 0.18], [x, h, z], red);
    box('CHIMNEY_FLUE', [w * 0.7, 0.05, w * 0.7], [x, h + 0.11, z], ink);
  }
  if (get('AWNING')) {
    const p = get('AWNING'),
      [x, y, z] = p.position,
      w = p.geometry.params.width;
    p.position[2] += 0.42;
    p.rotation = [0.22, 0, 0];
    p.color = id === 'shop' ? teal : red;
    for (let i = -3; i <= 3; i++) {
      if (i % 2 === 0)
        box('STRIPE_' + i, [w / 7, 0.042, 1.02], [x + (i * w) / 7, y + 0.103, z + 0.444], ivory, {
          rotation: [0.22, 0, 0],
        });
      box('FRINGE_' + i, [w / 7, 0.24, 0.1], [x + (i * w) / 7, y - 0.18, z + 0.89], i % 2 ? p.color : ivory);
    }
  }
  if (id === 'barn') {
    get('DOOR_BAR').rotation[2] = -0.93;
    get('DOOR_BAR').geometry.params.width = 2.36;
    get('DOOR_BAR').color = ivory;
    box('BRACE', [2.36, 0.16, 0.11], [0, 1.26, 2.57], ivory, { rotation: [0, 0, 0.93] });
    get('HAY').position = [1.76, 0.19, 2.67];
  }
  if (id === 'library')
    for (const s of pair) {
      const column = get('COLUMN_' + sidename(s));
      column.position = [s * 0.86, 1.09, 2.64];
      column.geometry.params.height = 2.18;
    }
  if (id === 'blacksmith') {
    get('FORGE').position = [1.26, 0.55, 2.39];
    get('FIRE').position = [1.26, 1.43, 2.46];
    box('HEARTH', [1.74, 0.19, 0.95], [1.26, 1.07, 2.4], ink);
  }
  if (id === 'warehouse') {
    get('CRATE_STACK').position = [1.96, 0.55, 3.04];
    for (let i = 0; i < 6; i++) box('SLAT_' + i, [2.36, 0.06, 0.055], [0, 0.21 + 0.38 * i, 2.727], stone);
  }
  if (id === 'watermill') {
    const parent = 'WHEEL_RIG';
    get('WHEEL_SPOKE_H').rotation = [Math.PI / 2, 0, 0];
    for (let i = 0; i < 10; i++) {
      const a = (i * TAU) / 10;
      box('PADDLE_' + i, [0.47, 0.16, 0.37], [2.54, 1.48 + 1.02 * Math.cos(a), 1.02 * Math.sin(a)], oak, {
        rotation: [a, 0, 0],
        parent,
      });
    }
    drum('AXLE', 0.22, 0.22, 0.71, [2.55, 1.48, 0], warm, { parent, rotation: [0, 0, Math.PI / 2] });
  }
  if (id === 'chapel') {
    get('WINDOW_ROSE').color = glass;
    for (const s of pair)
      rail('TRACERY_' + s, [-0.39, 3.22 + s * 0.39, 3.76], [0.39, 3.22 - s * 0.39, 3.76], 0.07, ivory);
  }
}

function towers(id, { get, box, cut, drum, wheel }) {
  if (id === 'lighthouse') {
    for (let i = 0; i < 3; i++) {
      const y = 2 + i * 2.35,
        r = 1.65 - (y - 1.1) * 0.075;
      drum('STRIPE_' + i, r - 0.04, r + 0.04, 1.02, [0, y, 0], red, {}, 12);
    }
    drum('BALCONY', 1.64, 1.29, 0.34, [0, 8.29, 0], ink, {}, 12);
    get('LANTERN').color = warm;
    for (const x of pair)
      for (const z of pair) box('POST_' + x + '_' + z, [0.12, 1.21, 0.12], [x * 0.93, 9, z * 0.93], ink);
    get('BEAM').opacity = 0.31;
  }
  if (id === 'windmill') {
    for (const s of pair) {
      box('CANVAS_Y_' + s, [0.56, 1.83, 0.08], [s * 0.31, 4.5 + s * 1.45, 1.66], ivory, {
        parent: 'SAIL_RIG',
      });
      box('CANVAS_X_' + s, [1.83, 0.56, 0.08], [s * 1.45, 4.5 - s * 0.31, 1.66], ivory, {
        parent: 'SAIL_RIG',
      });
    }
    drum('EAVE', 1.71, 1.61, 0.21, [0, 5.78, 0], dark);
    drum('FOOTING', 1.81, 1.91, 0.51, [0, 0.255, 0], stone);
    get('HUB').color = warm;
  }
  if (id === 'guard_tower') {
    box('GALLERY', [3.31, 1.1, 3.31], [0, 7.73, 0], dark);
    for (const s of pair)
      for (const t of pair) box('SUPPORT_' + s + '_' + t, [0.22, 1.1, 0.22], [1.63 * s, 7.74, 1.63 * t], oak);
    get('TOP_RING').position[1] = 7.24;
  }
  if (id === 'wizard_tower') {
    for (let i = 0; i < 3; i++)
      drum('BAND_' + i, 2.08 - 0.13 * i, 2.1 - 0.13 * i, 0.23, [0, 0.81 + i * 2.51, 0], '#704484', {}, 12);
    drum('CROWN', 2.11, 1.73, 0.41, [0, 7.41, 0], warm, {}, 12);
    get('CRYSTAL').position[1] = 10.52;
    get('WINDOW').position[2] = 1.91;
  }
  if (id === 'observatory') {
    drum('BRASS_DOME_RIM', 2.91, 2.91, 0.21, [0, 2.81, 0], warm, {}, 12);
    get('TELESCOPE_BODY').position = [0.38, 4.87, 2.21];
    get('TELESCOPE_BODY').color = oak;
    drum('LENS', 0.35, 0.35, 0.17, [0.72, 5.53, 3.03], ink, { rotation: [0.92, 0.38, 0] });
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) * TAU) / 8;
      box('SLIT_' + i, [0.36, 0.78, 0.28], [2.95 * Math.sin(a), 1.7, 2.95 * Math.cos(a)], glass, {
        rotation: [0, a, 0],
      });
    }
  }
  if (id === 'tower' || id === 'gatehouse') {
    const height = id === 'tower' ? 6.22 : 5.63;
    const span = id === 'tower' ? 4.2 : 2.6;
    for (const x of id === 'tower' ? [0] : [-2.9, 2.9]) {
      box('PARAPET_' + x, [span + 0.24, 0.29, span + 0.27], [x, height, 0], stone);
      for (let j = -1; j <= 1; j++)
        box(
          'MERLON_' + x + '_' + j,
          [0.55, 0.61, 0.55],
          [x + j * span * 0.39, height + 0.32, span * 0.42],
          stone,
        );
      for (const s of pair)
        box(
          'LOOP_' + x + '_' + s,
          [0.19, 0.78, 0.08],
          [x + s * span * 0.28, height * 0.66, span / 2 + (id === 'tower' ? 0 : 0.1)],
          ink,
        );
    }
    if (id === 'tower') get('FLAG_POLE').position[1] = 7.12;
  }
  if (get('DOOR')) {
    const [x, y, z] = get('DOOR').position;
    const { width: w, height: h } = get('DOOR').geometry.params;
    cut('ENTRY_FRAME', [w + 0.32, h + 0.15, 0.19], [x, y + 0.07, z - 0.05], ink);
    wheel('RING_PULL', 0.11, 0.033, [x + 0.22, y, z + 0.088], warm, {}, 8);
  }
}

export function architecture(id, k) {
  const { pieces, get, box, cut, drum, rail } = k;
  if (Object.hasOwn(roofs, id)) return building(id, k);
  if (
    ['lighthouse', 'tower', 'windmill', 'wizard_tower', 'guard_tower', 'gatehouse', 'observatory'].includes(
      id,
    )
  )
    return towers(id, k);
  if (id.startsWith('road_segment')) {
    const east = id !== 'road_segment_straight',
      southOnly = id.endsWith('corner');
    for (const p of pieces) {
      if (p.name.startsWith('ROAD')) p.color = '#485264';
      if (p.name.startsWith('GROUND')) p.color = '#92ae60';
      if (p.name.startsWith('SHOULDER')) p.color = '#d0b694';
    }
    if (southOnly) {
      box('ROAD_SOUTH', [3.4, 0.08, 4.7], [0, 0.28, 0.65], '#485264');
      box('ROAD_EAST', [1.3, 0.08, 3.4], [2.35, 0.28, 0], '#485264');
    }
    if (get('ROAD_BRANCH')) box('ROAD_BRANCH', [1.3, 0.08, 3.4], [2.35, 0.28, 0], '#485264');
    const ends = [[0, 1]];
    if (!southOnly) ends.push([0, -1]);
    if (east) ends.push([1, 0]);
    if (id.endsWith('crossroad')) ends.push([-1, 0]);
    for (const [x, z] of ends)
      for (const s of pair) {
        const along = east ? 1.31 : 3;
        box(
          'EDGE_' + x + '_' + z + '_' + s,
          x ? [along, 0.018, 0.07] : [0.07, 0.018, along],
          [x * (3 - along / 2) + z * s * 1.54, 0.329, z * (3 - along / 2) + x * s * 1.54],
          ivory,
        );
      }
    return;
  }
  if (id === 'bridge') {
    for (const s of pair) {
      cut('RAIL_' + sidename(s), [0.25, 0.21, 6], [s * 1.5, 2.12, 0], wood);
      box('MID_RAIL_' + s, [0.17, 0.145, 5.91], [s * 1.5, 1.6, 0], oak);
      box('JOIST_' + s, [0.28, 0.6, 6], [s * 1.25, 0.7, 0], wood);
      for (const t of pair) box('PIER_' + s + '_' + t, [0.42, 1.12, 0.52], [s * 1.25, 0.56, t * 2.25], stone);
    }
    for (let i = 0; i < 12; i++)
      box('TREAD_' + i, [3.07, 0.105, 0.46], [0, 1.161, (i - 5.5) * 0.5], i % 2 ? oak : '#c6875e');
  }
  if (id === 'rotating_bridge') {
    drum('COLLAR', 0.68, 0.59, 0.22, [0, 0.88, 0], warm);
    for (const s of pair)
      for (let j = 0; j < 5; j++)
        box('SLAT_' + s + '_' + j, [0.54, 0.075, 1.35], [s * (0.78 + j * 0.61), 1.27, 0], oak, {
          parent: 'ARM',
        });
  }
  if (id === 'stairs')
    for (const p of [...pieces]) {
      const [x, y, z] = p.position;
      box(p.name + '_RISER', [2.97, y, 0.94], [x, y / 2, z], stone);
      cut(p.name + '_NOSE', [3.12, 0.104, 0.21], [x, y + 0.174, z + 0.43], warm);
    }
  if (id === 'fence')
    for (const s of pair)
      for (let j = 0; j < 4; j++) {
        const x = s * (0.25 + 0.5 * j);
        cut('PICKET_' + s + '_' + j, [0.32, 1.72, 0.15], [x, 1.03, 0.095], oak);
        box('FASTENER_' + s + '_' + j, [0.061, 0.061, 0.05], [x, 1.59, 0.18], ink);
      }
  if (id === 'archway' || id === 'column') {
    for (const x of id === 'column' ? [0] : [-1.45, 1.45]) {
      for (const y of [0.22, id === 'column' ? 3.26 : 2.92])
        cut('COLLAR_' + x + '_' + y, [0.99, 0.23, 1.01], [x, y, 0], warm);
      if (id === 'archway') rail('BRACE_' + x, [x, 2.19, 0], [x * 0.34, 3.15, 0], 0.28, stone);
    }
    if (id === 'column')
      for (let j = 0; j < 8; j++) {
        const a = (j * TAU) / 8;
        drum(
          'FLUTE_' + j,
          0.064,
          0.082,
          2.84,
          [0.388 * Math.sin(a), 1.74, 0.388 * Math.cos(a)],
          ivory,
          {},
          5,
        );
      }
  }
  if (id === 'well') {
    drum('WATER', 1.13, 1.13, 0.13, [0, 1.24, 0], glass, {}, 12);
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      box(
        'COPING_' + i,
        [0.6, 0.24, 0.36],
        [1.21 * Math.sin(a), 1.32, 1.21 * Math.cos(a)],
        i % 2 ? stone : '#a5adb4',
        { rotation: [0, a, 0] },
      );
    }
    drum('ROPE', 0.032, 0.032, 1.1, [0, 2.56, 0], oak);
    drum('BUCKET', 0.33, 0.245, 0.59, [0, 1.85, 0], wood);
  }
  if (id === 'warp_pipe') {
    for (const y of [0.14, 1.73]) drum('BAND_' + y, 1.13, 1.16, 0.145, [0, y, 0], teal, {}, 12);
    drum('LIP', 1.25, 1.28, 0.07, [0, 2.164, 0], '#78cb57', {}, 12);
  }
  if (id.startsWith('wall') || id.startsWith('house_kit')) {
    for (const p of [...pieces]) {
      const { width: w, height: h, depth: d } = p.geometry.params || {};
      if (/PARAPET/.test(p.name)) {
        const [x, y, z] = p.position;
        box(p.name + '_SUPPORT', [w, 0.34, d], [x, y - 0.295, z], stone);
      }
      if (p.geometry.type !== 'cube' || h < 1.6 || w < 1.8) continue;
      const [x, y, z] = p.position;
      for (let j = 0; j < 3; j++)
        for (const s of pair) {
          box(
            p.name + '_STONE_' + s + '_' + j,
            [w * 0.17, 0.215, 0.055],
            [x + s * w * (j % 2 ? 0.28 : 0.34), y - h * 0.31 + j * 0.29, z + d / 2],
            j % 2 ? '#9c9994' : '#757886',
          );
        }
    }
    if (id === 'house_kit_roof')
      for (const s of pair)
        for (let j = 0; j < 2; j++)
          box('COURSE_' + s + '_' + j, [0.13, 0.118, 4.62], [s * (0.79 + j * 0.78), 4.34 - j * 0.59, 0], red);
  }
  if (id === 'window')
    for (const s of pair)
      for (let j = -2; j <= 2; j++)
        box('LOUVER_' + s + '_' + j, [0.44, 0.106, 0.08], [s * 1.25, j * 0.252, 0.104], teal, {
          parent: 'SHUTTER_' + sidename(s),
          rotation: [0.21, 0, 0],
        });
  if (id === 'gate' || id === 'door' || id === 'star_door')
    for (const s of pair) {
      const parent = id === 'door' ? 'DOOR' : 'DOOR_' + sidename(s);
      const x = id === 'door' ? s * 0.33 : s * 0.73;
      for (const j of pair)
        box(
          'BAND_' + s + '_' + j,
          [id === 'door' ? 0.52 : 1.33, 0.105, 0.085],
          [x, 1.45 + j * 1.06, 0.124],
          id === 'gate' ? ink : oak,
          { parent },
        );
      if (id === 'star_door') {
        const star = get('STAR_' + sidename(s));
        star.rotation = [Math.PI / 2, 0.785, 0];
        star.position = [x, 1.73, 0.124];
        star.pivot = star.position;
        box('DIAMOND_' + s, [0.762, 0.762, 0.084], [x, 1.73, 0.092], warm, {
          parent,
          rotation: [0, 0, 0.785],
        });
      }
    }
  if (id === 'floor_tile' || id === 'floating_platform') {
    const flying = id === 'floating_platform';
    const d = flying ? 1.88 : 1.147;
    for (const s of pair)
      for (const t of pair)
        box(
          'INLAY_' + s + '_' + t,
          [0.289, 0.067, 0.289],
          [d * s, flying ? 1.465 : 0.206, d * t],
          flying ? teal : warm,
          { rotation: [0, 0.785, 0], ...(flying ? { parent: 'TOP_TILE' } : {}) },
        );
    if (flying) drum('MOUNT', 0.822, 0.695, 0.18, [0, 0.771, 0], ink, { parent: 'PLATFORM' });
  }
  for (const p of pieces) {
    if (
      /^(FRAME|PANEL|BASE|STEP|PLATFORM|CROSS|TOP|RIM|BORDER|POST|TRIM|CAP|MERLON|PILLAR|CORNER|BEAM|PANEL|GATE|RAIL|.*BUTTRESS)/.test(
        p.name,
      )
    )
      chamfer(p, 0.11);
  }
}

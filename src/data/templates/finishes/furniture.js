import { pair, sidename, warm, brass, ink, wood, oak, ivory, chamfer } from './kit.js';

export function furniture(id, { pieces, get, cut, box, drum, wheel }) {
  const pine = '#63392e';
  const blue = '#26777c';
  const teal = '#4ba697';
  const red = '#b54e3f';
  for (const p of pieces) {
    if (p.geometry.type === 'cube' && !p.name.startsWith('SHELF')) chamfer(p);
    if (p.name.startsWith('LEG')) p.color = pine;
  }
  if (id === 'bed') {
    get('MATTRESS').color = '#e9ceab';
    cut('QUILT', [3.08, 0.38, 3.54], [0, 1.66, 0.74], blue);
    cut('FOLDED_HEM', [3.12, 0.18, 0.54], [0, 1.87, -0.84], teal);
    for (const s of pair) {
      cut(
        'PILLOW_' + s,
        [1.34, 0.4, 1.08],
        [s * 0.715, 1.75, -1.69],
        ivory,
        { rotation: [0.11, 0, 0] },
        0.32,
      );
      box('WOVEN_BAND_' + s, [3.09, 0.39, 0.09], [0, 1.662, 1.99 + s * 0.13], warm);
      cut('POST_' + s, [0.26, 2.38, 0.29], [s * 1.48, 1.25, -2.5], pine);
    }
    cut('FOOT_RAIL', [3.16, 0.52, 0.18], [0, 0.91, 2.52], oak);
  }
  if (id === 'bench') {
    for (const s of pair) {
      box('UPRIGHT_' + s, [0.16, 1.42, 0.15], [1.3 * s, 1.38, -0.46], ink, { rotation: [-0.09, 0, 0] });
      drum('BOLT_' + s, 0.05, 0.05, 0.045, [1.3 * s, 2, -0.31], warm, { rotation: [Math.PI / 2, 0, 0] }, 6);
      cut('SHOE_' + s, [0.32, 0.15, 1], [1.3 * s, 0.075, 0], ink);
      get(s < 0 ? 'LEG_L' : 'LEG_R').color = ink;
    }
    cut('LOW_BACK', [3.2, 0.27, 0.15], [0, 1.66, -0.41], oak);
    for (const i of [-1, 0, 1])
      cut('BOARD_' + i, [3.24, 0.09, 0.306], [0, 1.22, i * 0.333], i ? oak : '#cd8853');
  }
  if (id === 'chair') {
    cut('BACKREST', [0.28, 0.45, 3.08], [-1.3, 3.76, 0], blue);
    get('SEAT').color = blue;
    cut('CUSHION', [2.55, 0.29, 2.82], [0.16, 1.24, 0], warm, {}, 0.34);
    for (let i = -2; i <= 2; i++)
      cut('SPINDLE_' + i, [0.19, 2.68, 0.22], [-1.31, 2.35, i * 0.63], i % 2 ? teal : blue);
    for (const s of pair) box('STRETCHER_' + s, [2.42, 0.13, 0.14], [0, 0.42, s * 1.2], oak);
  }
  if (id === 'desk') {
    get('TOP').color = oak;
    for (const s of pair) cut('PLINTH_' + s, [0.4, 0.28, 2.04], [s * 1.85, 0.14, 0], pine);
    box('BACK_RAIL', [3.5, 0.57, 0.17], [0, 1.8, -0.81], wood);
    cut('DRAWER_FACE', [1.56, 0.68, 0.16], [0.98, 1.55, 0.94], '#bd7751');
    box('DRAWER_SUPPORT', [0.12, 0.84, 1.82], [0.22, 1.66, 0], pine);
    cut('HANDLE', [0.55, 0.11, 0.14], [0.98, 1.55, 1.075], warm);
    cut('WRITING_MAT', [1.98, 0.045, 1.22], [-0.69, 2.37, 0], blue);
    box('PAPER', [0.76, 0.032, 1.01], [-0.63, 2.4, 0.03], ivory, { rotation: [0, -0.12, 0] });
  }
  if (id === 'stool') {
    drum('PAD', 0.84, 0.99, 0.23, [0, 1.735, 0], red, {}, 12);
    wheel('PIPING', 0.96, 0.045, [0, 1.67, 0], warm, { rotation: [Math.PI / 2, 0, 0] });
    for (const s of pair) {
      box('RAIL_Z_' + s, [1.2, 0.12, 0.1], [0, 0.52, s * 0.6], oak);
      box('RAIL_X_' + s, [0.1, 0.12, 1.2], [s * 0.6, 0.52, 0], oak);
    }
  }
  if (id === 'table') {
    get('TABLETOP').color = oak;
    for (const s of pair) {
      box('APRON_Z_' + s, [4.18, 0.39, 0.19], [0, 2.16, s * 2], wood);
      box('APRON_X_' + s, [0.19, 0.39, 4.18], [s * 2, 2.16, 0], wood);
      for (const z of pair) drum('FERRULE_' + s + '_' + z, 0.268, 0.268, 0.25, [2 * s, 0.165, 2 * z], brass);
    }
    for (let i = -2; i <= 2; i++)
      cut('BOARD_' + i, [0.97, 0.085, 4.94], [i * 0.99, 2.718, 0], i % 2 ? '#d18a53' : '#c47a44');
  }
  if (id === 'bookshelf') {
    box('BACK', [2.8, 3.9, 0.12], [0, 2, -0.68], pine);
    const colors = [blue, red, ivory, '#394866', oak, teal, '#74384a'];
    for (let row = 0; row < 3; row++) {
      let x = -1.29;
      for (let j = 0; j < 7; j++) {
        const h = 0.55 + ((j * 5 + row * 2) % 7) * 0.047;
        const w = 0.21 + ((j + row) % 3) * 0.06;
        const y = 0.6 + row;
        const key = row + '_' + j;
        box('VOLUME_' + key, [w, h, 0.78], [x + w / 2, y + h / 2, 0.165], colors[(row * 2 + j) % 7]);
        if (j % 2 === 0) box('SPINE_' + key, [w, 0.04, 0.018], [x + w / 2, y + h * 0.78, 0.56], warm);
        x += w + 0.018;
      }
    }
    cut('CORNICE', [3.48, 0.21, 1.66], [0, 4.1, 0], oak);
  }
  if (id === 'cabinet') {
    cut('CORNICE', [2.42, 0.21, 1.38], [0, 3.62, 0], oak);
    cut('PLINTH', [2.36, 0.21, 1.31], [0, 0.105, 0], pine);
    for (const s of pair) {
      const door = 'DOOR_' + sidename(s);
      for (let j = 0; j < 2; j++) {
        const y = j ? 2.45 : 0.97;
        const h = j ? 1.54 : 1.04;
        cut('PANEL_' + s + '_' + j, [0.82, h, 0.06], [0.54 * s, y, 0.68], wood, { parent: door });
        cut('INSET_' + s + '_' + j, [0.68, h - 0.14, 0.052], [0.54 * s, y, 0.71], oak, { parent: door });
        box('HINGE_' + s + '_' + j, [0.15, 0.095, 0.07], [1.02 * s, y, 0.685], brass, { parent: door });
      }
    }
  }
  if (id === 'altar') {
    box('GOLD_FILLET', [2.69, 0.105, 1.9], [0, 1.685, 0], warm);
    for (const s of pair)
      for (const z of pair)
        cut('PILLAR_' + s + '_' + z, [0.22, 1.25, 0.22], [1.075 * s, 1.08, z * 0.79], ink);
    drum('SOCKET', 0.49, 0.61, 0.16, [0, 1.97, 0], brass);
    for (const s of pair)
      box('RUNE_' + s, [0.16, 0.63, 0.1], [s * 0.17, 1.08, 0.82], '#8fe7de', { rotation: [0, 0, -s * 0.59] });
  }
}

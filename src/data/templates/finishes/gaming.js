import { kit, pair, warm, ink, ivory, mix } from './kit.js';

const black = '#202539',
  white = '#e5e9e9',
  red = '#ef494a',
  blue = '#4374dd',
  green = '#59c997';
const face = { rotation: [Math.PI / 2, 0, 0] };
const buttons = [green, red, blue, warm];

// A handheld screen is built from editable layers instead of a bitmap. The
// picture stays legible when the model is exported without external textures.
function display(k, name, x, y, z, w, h, theme = 'day') {
  const { box, cut, put, drum } = k;
  const colors =
    theme === 'mono'
      ? ['#a8bd6d', '#506f48', '#31483d', '#d5dd87']
      : theme === 'night'
        ? ['#585ca2', '#423873', '#23274b', '#fff7cd']
        : theme === 'sunset'
          ? ['#f68d76', '#92507d', '#483761', '#ffe3a3']
          : ['#63c1cc', '#3d7c8f', '#294a68', '#ffdc78'];
  cut(name + '_FRAME', [w + 0.105, h + 0.105, 0.086], [x, y, z], black);
  box(name, [w, h, 0.036], [x, y, z + 0.046], colors[0]);
  drum(
    name + '_SUN',
    h * 0.161,
    h * 0.161,
    0.023,
    [x + w * 0.231, y + h * 0.147, z + 0.066],
    colors[3],
    face,
    10,
  );
  if (theme === 'night') {
    [0.37, 0.61, 0.45, 0.236, 0.315, 0.491].forEach((ratio, i) => {
      const bx = x + (w * (i - 2.5)) / 6;
      box(
        name + '_TOWER_' + i,
        [w / 6, h * ratio, 0.023],
        [bx, y + (h * (ratio - 1)) / 2, z + 0.081],
        colors[1 + (i % 2)],
      );
      if (i !== 3)
        box(
          name + '_WINDOW_' + i,
          [w * 0.047, h * 0.065, 0.014],
          [bx, y + h * (ratio - 0.607), z + 0.099],
          colors[3],
        );
    });
  } else
    for (const s of pair) {
      const height = h * (s < 0 ? 0.65 : 0.43);
      put(
        name + '_PEAK_' + s,
        { type: 'wedge', params: { width: w * 0.65, height, depth: 0.024 } },
        [x + s * w * 0.164, y - h * 0.473 + height * 0.5, z + 0.073 + s * 0.014],
        colors[s < 0 ? 1 : 2],
      );
    }
  box(name + '_HORIZON', [w, h * 0.136, 0.04], [x, y - h * 0.431, z + 0.092], colors[2]);
}

function dpad({ box }, x, y, z, w, vertical = false) {
  box('PAD_X', [w, vertical ? w * 0.318 : 0.084, vertical ? 0.082 : w * 0.318], [x, y, z], black);
  box('PAD_Y', [w * 0.317, vertical ? w : 0.09, vertical ? 0.09 : w], [x, y, z], black);
}

function handheld(id, k, c) {
  const { cut, box, drum } = k;
  const vmu = id === 'dreamcast_vmu';
  const tall = vmu || id.includes('game_boy_');
  const advance = id === 'game_boy_advance',
    portable = !tall || advance;
  const mono = id === 'game_boy_handheld' || vmu;
  const width = vmu ? 0.9 : portable ? 3.23 : 1.84;
  const h = vmu ? 1.52 : portable ? 1.48 : 3.08;
  const depth = portable ? 0.32 : vmu ? 0.24 : 0.42;
  const z = depth / 2;
  cut('BODY', [width, h, depth], [0, h / 2, 0], c, {}, 0.34);
  cut('REAR_SHELL', [width - 0.052, h - 0.07, 0.16], [0, h / 2, -z + 0.006], mix(c, ink, 0.23));
  const padX = portable ? 1.14 : vmu ? 0.199 : 0.473;
  const y = portable ? 0.7 : vmu ? 0.52 : 0.891;
  if (id === 'switch_handheld')
    for (const s of pair)
      cut('GRIP_' + s, [0.56, h, 0.365], [1.365 * s, h / 2, 0], s < 0 ? '#29aadb' : red, {}, 0.33);
  display(
    k,
    'SCREEN',
    0,
    portable ? 0.794 : vmu ? 1.034 : 2.189,
    z + 0.012,
    portable ? 1.54 : vmu ? 0.536 : 1.29,
    portable ? 0.946 : vmu ? 0.393 : 1.01,
    mono
      ? 'mono'
      : id === 'ps_vita_handheld' || id === 'game_boy_color_handheld'
        ? 'night'
        : id === 'psp_handheld' || advance
          ? 'sunset'
          : 'day',
  );
  dpad(k, -padX, y, z + 0.038, vmu ? 0.3 : 0.477, true);
  const two = tall && !id.includes('switch');
  for (let i = 0; i < (two ? 2 : 4); i++) {
    const [dx, dy] = two
      ? [
          [0.122, 0.053],
          [-0.122, -0.053],
        ][i]
      : [
          [0, -0.17],
          [0.17, 0],
          [0, 0.17],
          [-0.17, 0],
        ][i];
    const r = vmu ? 0.063 : two ? 0.108 : 0.079;
    drum(
      'ACTION_' + i,
      r,
      r,
      0.089,
      [padX + dx * (vmu ? 0.56 : 1), y + dy, z + 0.046],
      two ? '#a1325d' : buttons[i],
      face,
      8,
    );
  }
  for (const s of pair) {
    cut(
      'MENU_' + s,
      [vmu ? 0.119 : 0.19, 0.052, 0.061],
      [s * (vmu ? 0.09 : 0.162), portable ? 0.174 : vmu ? 0.18 : 0.45, z + 0.023],
      portable ? white : ink,
      { rotation: [0, 0, portable ? 0 : 0.28] },
    );
    if (portable) cut('SHOULDER_' + s, [0.64, 0.098, 0.24], [s * 1.14, h - 0.003, -0.06], mix(c, ink, 0.43));
  }
  if (!vmu)
    for (let i = 0; i < 5; i++) {
      box(
        'SPEAKER_' + i,
        [0.034, portable ? 0.124 : 0.216, 0.025],
        [(portable ? 1.08 : 0.426) + i * 0.079, (portable ? 0.257 : 0.236) + i * 0.021, z + 0.008],
        black,
        { rotation: [0, 0, 0.24] },
      );
    }
}

function clamshell(k, c, stereo) {
  const { cut, box, drum } = k;
  cut('BOTTOM', [2.39, 0.24, 1.56], [0, 0.12, 0], c);
  cut('LID', [2.39, 1.55, 0.18], [0, 1.01, -0.706], c);
  display(k, 'UPPER_LCD', 0, 1.016, -0.609, stereo ? 1.98 : 1.56, 1.04, stereo ? 'night' : 'day');
  cut('LOWER_FRAME', [1.24, 0.088, 1.038], [0, 0.242, 0.043], black);
  box('LOWER_LCD', [1.121, 0.026, 0.92], [0, 0.293, 0.043], '#99d6dc');
  for (let i = -1; i <= 1; i++)
    box('ROW_' + i, [0.68, 0.016, 0.088], [0, 0.31, 0.06 + i * 0.196], i ? white : blue);
  drum('HINGE', 0.12, 0.12, 2.1, [0, 0.234, -0.638], mix(c, ink, 0.21), { rotation: [0, 0, Math.PI / 2] });
  dpad(k, -0.909, 0.27, stereo ? 0.348 : 0.12, 0.362);
  if (stereo) drum('CIRCLE_PAD', 0.166, 0.18, 0.07, [-0.909, 0.265, -0.133], white);
  buttons.forEach((v, i) =>
    drum(
      'KEY_' + i,
      0.07,
      0.07,
      0.077,
      [0.903 + 0.152 * Math.cos((i * Math.PI) / 2), 0.269, 0.1 + 0.152 * Math.sin((i * Math.PI) / 2)],
      v,
      {},
      7,
    ),
  );
}

function controller(id, k, c) {
  const { box, cut, drum } = k;
  const n64 = id === 'n64_controller',
    nes = id === 'nes_controller',
    snes = id === 'snes_controller';
  const retro = nes || snes || id === 'genesis_controller';
  const cube = id === 'gamecube_controller',
    xbox = id === 'xbox_duke_controller',
    dream = id === 'dreamcast_controller';
  const ps = id.startsWith('ps') || id.startsWith('dualshock');
  cut('BODY', [2.58, 0.309, nes ? 1.24 : 1.06], [0, 0.342, 0], c, {}, 0.28);
  if (nes) cut('FACE_PLATE', [2.426, 0.068, 1.04], [0, 0.496, 0], ink);
  for (const s of pair) {
    if (!nes) {
      drum('WING_' + s, 0.558, 0.511, 0.327, [s * 0.927, 0.358, 0.024], c, {}, 10);
      drum('RIM_' + s, 0.465, 0.482, 0.065, [s * 0.927, 0.534, 0.024], mix(c, black, 0.258), {}, 10);
    }
    if (!retro) {
      cut(
        'GRIP_' + s,
        [0.516, 0.404, 1.159],
        [s * (n64 ? 0.99 : 1.124), 0.247, 0.556],
        c,
        { rotation: [0.164, n64 ? 0 : s * 0.272, 0] },
        0.38,
      );
      box('SHOULDER_' + s, [0.582, 0.243, 0.252], [s * 0.885, 0.317, -0.524], mix(c, black, 0.53));
    }
  }
  const padY = nes ? 0.554 : 0.606;
  if (id === 'genesis_controller') {
    cut('START_BEZEL', [0.658, 0.082, 0.302], [0, 0.504, -0.107], black);
    box('RED_ACCENT', [0.386, 0.031, 0.072], [0, 0.548, -0.162], red);
  }
  if (nes) for (const s of pair) box('STRIPE_' + s, [0.614, 0.023, 0.103], [0, 0.536, 0.342 * s], '#79808b');
  if (n64)
    for (const x of [-0.99, 0, 0.99])
      for (let i = 0; i < 3; i++) {
        const z = (x === 0 ? 1.012 : 0.812) + 0.085 * i;
        box(
          'GRIP_RIB_' + x + '_' + i,
          [0.333, 0.039, 0.037],
          [x, (x === 0 ? 0.468 : 0.448) - (z - (x === 0 ? 0.704 : 0.556)) * 0.153, z],
          mix(c, ink, 0.396),
        );
      }
  if (n64) cut('CENTER_GRIP', [0.5, 0.396, 1.35], [0, 0.261, 0.704], c, { rotation: [0.139, 0, 0] }, 0.36);
  const stick = (name, x, z, base, color) => {
    drum(name + '_SOCKET', 0.179, 0.197, 0.086, [x, base, z], black, {}, 8);
    drum(name + '_STEM', 0.087, 0.089, 0.129, [x, base + 0.073, z], ink, {}, 7);
    drum(name, 0.144, 0.158, 0.083, [x, base + 0.151, z], color, {}, 9);
  };
  if (cube || xbox || dream) stick('LEFT_STICK', -0.959, -0.052, 0.58, cube ? white : ink);
  dpad(
    k,
    cube || xbox || dream ? -0.516 : -0.911,
    cube || xbox || dream ? 0.54 : padY,
    cube || xbox || dream ? 0.307 : 0,
    nes ? 0.537 : 0.505,
  );
  if (n64) stick('STICK', 0, 0.516, 0.488, '#c7c7cb');
  if (cube || xbox) stick('RIGHT_STICK', 0.576, 0.388, 0.514, cube ? warm : black);
  if (id === 'dualshock_2_controller')
    for (const s of pair) {
      drum('POD_' + s, 0.267, 0.257, 0.231, [0.438 * s, 0.353, 0.437], c);
      stick('STICK_' + s, 0.438 * s, 0.437, 0.502, ink);
    }
  let keys = ps ? [blue, red, green, '#ef95ba'] : buttons;
  if (nes) keys = [red, red];
  if (snes) keys = ['#a49fd6', '#7465b6', '#7762b4', '#b9acdc'];
  if (n64) keys = [warm, warm, warm, warm, green, blue];
  if (id === 'genesis_controller') keys = [black, black, black];
  keys.forEach((v, i) => {
    const dx = [0, 0.228, 0, -0.228, -0.293, -0.467][i],
      dz = [0.217, 0, -0.217, 0, 0.371, 0.215][i];
    const x = keys.length <= 3 ? 0.931 + (i - (keys.length - 1) / 2) * 0.319 : 0.927 + dx + (n64 ? 0.153 : 0);
    const z = keys.length <= 3 ? 0.09 - i * 0.104 : dz - (n64 ? 0.098 : 0);
    const r = n64 ? 0.086 : nes ? 0.138 : 0.114;
    drum('BUTTON_' + i, r, r, 0.112, [x, padY - (i >= 4 ? 0.056 : 0.01), z], v, {}, n64 ? 6 : 8);
  });
  if (dream) displaySlot(k);
  else if (xbox || n64)
    drum('START', xbox ? 0.282 : 0.132, xbox ? 0.284 : 0.135, 0.082, [0, 0.523, 0], xbox ? green : red);
  else
    for (const s of pair)
      cut('MENU_' + s, [0.223, 0.075, 0.09], [s * 0.183, 0.532, 0], nes ? white : mix(c, white, 0.27), {
        rotation: [0, 0.33, 0],
      });
}

function displaySlot({ cut, box }) {
  cut('VMU_FRAME', [0.68, 0.143, 0.952], [0, 0.534, -0.094], white);
  box('VMU_LCD', [0.518, 0.045, 0.416], [0, 0.609, -0.148], '#7e9983');
}

function cartridge(id, { cut, box }, c, p) {
  const { width: w, height: h, depth: d } = p;
  const n64 = id === 'n64_cartridge';
  const top = h + (n64 ? 0.31 : 0);
  cut('BODY', [w, h, d], [0, h / 2, 0], c);
  if (n64) cut('CROWN', [w * 0.76, 0.49, d - 0.021], [0, h + 0.062, 0], c);
  const accent = id.startsWith('ps1')
    ? red
    : id.startsWith('snes')
      ? '#8261ba'
      : n64
        ? green
        : id.startsWith('nes')
          ? '#d34a31'
          : blue;
  const z = d / 2;
  cut('LABEL', [w * 0.762, h * 0.476, 0.046], [0, h * 0.522, z + 0.012], ivory);
  box('LABEL_STRIPE', [w * 0.733, h * 0.092, 0.02], [0, h * 0.66, z + 0.04], accent);
  if (id === 'nes_cartridge')
    for (let i = 0; i < 7; i++)
      box(
        'RIDGE_' + i,
        [w * 0.161, 0.046, 0.061],
        [-w * 0.388, h * (0.78 - i * 0.083), z + 0.044],
        mix(c, black, 0.352),
      );
  if (n64)
    for (const s of pair)
      cut(
        'SHOULDER_' + s,
        [w * 0.109, h * 0.962, d + 0.028],
        [s * w * 0.444, h * 0.495, 0],
        mix(c, white, 0.206),
      );
  for (let i = 0; i < 3; i++)
    box(
      'PRINT_' + i,
      [w * (0.56 - 0.102 * i), h * 0.027, 0.036],
      [-w * (0.055 + 0.051 * i), h * (0.534 - i * 0.072), z + 0.036],
      ink,
    );
  for (let i = 0; i < 3; i++)
    box('GRIP_' + i, [w * 0.628, 0.021, 0.022], [0, top - 0.125 - i * 0.038, z], mix(c, ink, 0.51));
  box('SLOT', [w * 0.799, 0.135, d + 0.017], [0, 0.104, 0], black);
  for (let i = -4; i <= 4; i++)
    box('PIN_' + i, [w * 0.052, 0.104, 0.016], [i * w * 0.078, 0.095, z + 0.012], warm);
}

function consoleBody(id, k, c, p) {
  const { box, cut, drum } = k;
  const { width: w, height: h, depth: d } = p;
  const vertical = h > w;
  const cube = id === 'gamecube_console';
  const top = mix(c, white, 0.118),
    shadow = mix(c, ink, 0.626);
  const base = h * 0.17;
  cut('PLINTH', [w * 0.966, base, d * 0.973], [0, base / 2, 0], shadow);
  cut('BODY', [w, 0.843 * h, d], [0, h * 0.578, 0], c, {}, 0.15);
  if (vertical) {
    const xbox = id.startsWith('xbox'),
      wii = id.startsWith('wii');
    cut('STAND', [w + 0.299, 0.138, d + 0.214], [0, 0.072, 0], shadow);
    for (let i = 0; i < 7; i++)
      box('GRILLE_' + i, [0.035, 0.051, d * 0.638], [w / 2, h * 0.234 + i * 0.116, -0.036], ink);
    if (wii || xbox) {
      cut('DRIVE', [w * 0.299, h * 0.573, 0.08], [0.021, h * 0.629, d / 2], xbox ? '#a0a9ba' : '#4a7595');
      box('SLOT', [0.067, h * 0.506, 0.039], [0.021, h * 0.629, d / 2 + 0.046], wii ? '#48d7ff' : ink);
    } else {
      box('SLOT', [w * 0.736, 0.076, 0.067], [0, h * 0.729, d / 2], '#0d1120');
    }
    if (xbox) drum('POWER_HUB', 0.087, 0.088, 0.029, [w * 0.192, 0.754, d / 2 + 0.067], white, face);
    if (id === 'ps3_console') {
      cut('CHROME_EDGE', [w * 0.951, 0.157, d + 0.019], [0, h * 0.804, 0], '#9099ac');
      cut('FRONT_PANEL', [w * 0.739, 0.426, 0.088], [0.104, h * 0.47, d / 2], mix(black, '#77819a', 0.292));
    }
    box('GLOSS_STRIP', [w * 0.132, h * 0.72, 0.053], [-w * 0.343, h * 0.525, d / 2], shadow);
    drum(
      'POWER',
      xbox ? 0.132 : 0.072,
      xbox ? 0.132 : 0.072,
      0.051,
      [w * 0.192, 0.754, d / 2 + 0.033],
      xbox ? green : blue,
      face,
    );
    if (id === 'ps2_console')
      for (let j = 0; j < 7; j++)
        box('RIB_' + j, [w + 0.02, 0.05, d + 0.018], [0, 0.291 + j * 0.135, 0], shadow);
    return;
  }
  const many = cube || id.startsWith('n64') || id.startsWith('xbox') || id.startsWith('dreamcast');
  const slot = /^(nes|snes|atari|n64|sega_genesis)/.test(id);
  const xbox = id.startsWith('xbox');
  if (xbox)
    for (const s of pair)
      cut('RIDGE_' + s, [0.385, 0.121, 2.92], [0, h - 0.006, 0], shadow, { rotation: [0, s * 0.784, 0] });
  if (id === 'atari_2600_console') {
    box('WOOD_VENEER', [w * 0.954, h * 0.632, 0.04], [0, h * 0.53, d / 2 + 0.031], '#bb713f');
    for (let i = -5; i <= 5; i++)
      box('FIN_' + i, [w * 0.807, 0.063, 0.043], [0, h + 0.025, i * 0.124], mix(black, white, 0.13));
    cut('PANEL', [w * 0.682, 0.128, d * 0.333], [0, h + 0.048, -0.094], black);
    for (const s of pair)
      for (let i = 0; i < 2; i++)
        box(
          'TOGGLE_' + s + '_' + i,
          [0.055, 0.156, 0.096],
          [s * (1.021 + i * 0.134), h + 0.078, -0.358],
          white,
        );
  } else if (id === 'nes_console') {
    cut('COVER', [w * 0.626, 0.155, d * 0.66], [-w * 0.125, h + 0.029, 0.218], top);
    box('DOOR', [w * 0.623, 0.129, 0.024], [-w * 0.125, h * 0.864, d / 2], shadow);
    box('DARK_PANEL', [0.519, h * 0.859, d + 0.006], [w * 0.312, h * 0.581, 0], black);
    for (let i = 0; i < 7; i++)
      box('FIN_' + i, [0.461, 0.028, 0.042], [w * 0.312, h + 0.013, -0.766 + i * 0.1], '#677182');
  } else if (id === 'snes_console') {
    cut('DECK', [w * 0.766, 0.124, d * 0.687], [0, h + 0.036, -0.223], mix(c, ink, 0.246));
    for (const s of pair)
      cut('SLIDER_' + s, [0.371, 0.135, 0.484], [s * w * 0.298, h + 0.067, d * 0.299], '#8265bd');
    cut('EJECT', [0.621, 0.114, 0.35], [0, h + 0.042, d * 0.288], top);
  } else {
    const r = cube ? 0.744 : xbox ? 0.489 : w * 0.301;
    drum('LID', r * 0.928, r, 0.131, [0, h + 0.047, -0.075], cube ? black : xbox ? green : shadow, {}, 16);
    drum('DISC', r * 0.863, r * 0.863, 0.036, [0, h + 0.119, -0.075], xbox ? ink : top, {}, 16);
  }
  if (slot && id !== 'nes_console')
    cut('CARTRIDGE_SLOT', [w * 0.55, 0.079, 0.186], [0, h + 0.137, -0.127], '#111322');
  if (id === 'sega_genesis_console') cut('POWER_BAR', [0.67, 0.062, 0.132], [0, h + 0.041, 0.794], red);
  if (id === 'dreamcast_console')
    k.wheel('SWIRL', 0.231, 0.054, [0, h + 0.149, -0.075], '#f07739', { rotation: [Math.PI / 2, 0, 0] });
  const n = id === 'atari_2600_console' ? 0 : many ? 4 : 2;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w * (many ? 0.201 : 0.394),
      y = cube ? 0.49 : h * 0.463;
    if (many) {
      const r = cube ? 0.149 : h * 0.163;
      drum('PORT_' + i, r, r, 0.082, [x, y, d / 2], black, face);
      drum('CONTACT_' + i, r * 0.48, r * 0.48, 0.029, [x, y, d / 2 + 0.048], '#939aa9', face, 7);
    } else box('PORT_' + i, [w * 0.299, h * 0.267, 0.069], [x, y, d / 2], ink);
  }
  for (let j = 0; j < 7; j++)
    box('VENT_' + j, [0.043, h * 0.16, 0.056], [w / 2, h * 0.551, (j - 3) * d * 0.068], shadow);
  for (const s of pair)
    drum(
      'BUTTON_' + s,
      0.101,
      0.117,
      0.077,
      [w * 0.36 * s, h + 0.022, d * 0.312],
      s === 1 ? green : red,
      {},
      8,
    );
  if (cube) cut('HANDLE', [1.05, 0.153, 0.273], [0, h * 0.84, -d / 2 - 0.078], ink);
}

export function gaming(id, original) {
  const first = original.pieces[0];
  const c =
    Number.parseInt(first.color.slice(1, 3), 16) < 47 ? mix(first.color, '#657089', 0.42) : first.color;
  const p = first.geometry.params;
  // These unrigged still lifes have no motion tracks. Rebuild the shell and
  // controls in a single coordinate system, independent of the old offsets.
  original.pieces.length = 0;
  const k = kit(original.pieces);
  if (id.endsWith('_controller')) controller(id, k, c);
  else if (id.endsWith('_console')) consoleBody(id, k, c, p);
  else if (id.endsWith('_cartridge') || id.endsWith('_memory_card')) cartridge(id, k, c, p);
  else if (id.startsWith('nintendo_')) clamshell(k, c, id === 'nintendo_3ds');
  else if (id === 'wii_remote') {
    k.cut('BODY', [0.61, 2.37, 0.37], [0, 1.185, 0], white, {}, 0.28);
    dpad(k, 0, 1.93, 0.208, 0.386, true);
    for (const y of [0.394, 0.698, 1.44])
      k.drum('KEY_' + y, 0.11, 0.11, 0.074, [0, y, 0.19], y > 1 ? blue : ink, face);
    for (let i = -1; i <= 1; i++)
      k.box('SPEAKER_' + i, [0.241, 0.035, 0.038], [0, 1.04 + i * 0.089, 0.177], ink);
  } else if (id === 'gamecube_disc') {
    k.drum('DISC', 0.94, 0.94, 0.062, [0, 1, 0], '#8094c5', face, 24);
    k.wheel('BAND', 0.81, 0.046, [0, 1, 0.038], white, {}, 20);
    k.drum('LABEL', 0.637, 0.637, 0.031, [0, 1, 0.043], '#554996', face, 20);
    k.drum('HUB', 0.219, 0.219, 0.062, [0, 1, 0.061], black, face);
    k.box('STRIPE', [0.57, 0.097, 0.038], [0, 1.372, 0.062], ivory);
  } else handheld(id, k, c);
}

// Ordinary editable recipes. The model chooses parts and relationships.
// The builder owns local frames, clearances, motion targets and pivots.
import { COMPONENTS } from './object-components.js';
import { planPalette } from './design-plan.js';
import { validateMachine } from './mechanism-plan.js';
import { compileObject } from './object-design.js';
import { DEFAULT_STYLE_BUDGET } from '../viewport/style-budget.js';

const box = (name, size, at, color = 'body', extra) => ({ name, shape: 'box', size, at, color, ...extra });
const kit = (name, use, size, at, extra) => ({ name, use, ...(size && { size }), at, ...extra });
const disk = (name, d, h, at, color, shape = 'cylinder', rotation) => ({
  name,
  shape,
  size: [d, h, d],
  at,
  color,
  ...(rotation && { rotation }),
});
const row = (count, ...step) => ({ repeat: { count, step } });
const spin = (target, axis, amount = 360) => ({ target, kind: 'spin', axis, amount });
const sides = { front: 0, right: 90, back: 180, left: -90 };
const normal = (face, depth) => {
  const a = (sides[face] * Math.PI) / 180;
  return [depth * Math.sin(a), 0, depth * Math.cos(a)];
};
const shapeRotation = [90, 0, 0];

function windmill({ shaft, glazing, blades, cap }, palette) {
  const yaw = sides[shaft],
    count = Number(blades);
  const axis = ['right', 'left'].includes(shaft) ? 'x' : 'z';
  const parts = [
    { name: 'basamento', shape: 'cylinder', size: [3.16, 0.29, 3.16], at: [0, 0.145, 0], color: 'shadow' },
    {
      name: 'torre',
      shape: 'loft',
      size: [2.58, 3.85, 2.58],
      at: [0, -0.012, 0],
      color: 'body',
      sections: [
        [0, 1, 1],
        [1, 0.74, 0.74],
      ],
      attach: { to: 'basamento', face: 'top' },
    },
    {
      name: 'aleron',
      shape: 'cylinder',
      size: [2.44, 0.21, 2.44],
      at: [0, -0.025, 0],
      color: 'trim',
      attach: { to: 'torre', face: 'top' },
    },
    {
      name: 'tejado',
      shape: 'cone',
      size: [2.77, 1.16, 2.77],
      at: [0, -0.042, 0],
      color: 'accent',
      attach: { to: 'aleron', face: 'top' },
    },
    {
      name: 'aguja',
      shape: 'hex',
      size: [0.098, 0.35, 0.098],
      at: [0, -0.115, 0],
      color: 'shadow',
      attach: { to: 'tejado', face: 'top' },
    },
    {
      name: 'puerta',
      shape: 'extrude',
      size: [0.77, 1.21, 0.162],
      at: [0, 0.005, -0.08],
      color: 'trim',
      outline: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.27],
        [0.32, 0.43],
        [0, 0.5],
        [-0.32, 0.43],
        [-0.5, 0.27],
      ],
      attach: { to: 'torre', face: 'front', surface: true, align: [0, -1] },
    },
    {
      name: 'bisagras',
      shape: 'box',
      size: [0.62, 0.055, 0.042],
      at: [0, -0.32, -0.005],
      color: 'shadow',
      repeat: { count: 2, step: [0, 0.62, 0] },
      attach: { to: 'puerta', face: 'front' },
    },
    {
      name: 'pomo',
      shape: 'box',
      size: [0.1, 0.1, 0.1],
      at: [0.235, -0.052, -0.015],
      color: 'light',
      attach: { to: 'puerta', face: 'front' },
    },
    { name: 'escalon', shape: 'box', size: [1.13, 0.18, 0.5], at: [0, 0.091, 1.57], color: 'trim' },
  ];
  parts[3].shape = cap;
  if (glazing !== 'none')
    parts.push(
      kit('ventana', 'window', [0.56, 0.71, 0.19], normal(glazing, -0.062), {
        rotation: [0, sides[glazing], 0],
        palette: { body: 'trim', trim: 'shadow', shadow: 'light' },
        attach: { to: 'torre', face: glazing, surface: true, align: [0, 0.1] },
      }),
    );
  const modules = [];
  if (count > 4) {
    // Keep the spar, fabric and outer edge. Fewer ribs keep the entire
    // rotating assembly inside the 64-track animation limit.
    const silk = structuredClone(COMPONENTS.sail.parts);
    silk[3].repeat = { count: 2, step: [0, 1.62, 0] };
    if (count >= 6) silk.pop();
    if (count === 8) delete silk[3].repeat;
    modules.push({ name: 'vela', parts: silk });
  }
  const tilt = -31,
    a = (tilt * Math.PI) / 180;
  const x = 0.243 * Math.cos(a) - 1.31 * Math.sin(a),
    y = 0.243 * Math.sin(a) + 1.31 * Math.cos(a);
  const [dx, , dz] = normal(shaft, 1);
  parts.push(
    {
      ...disk(
        'eje',
        0.37,
        0.92,
        normal(shaft, -0.17),
        'shadow',
        'hex',
        axis === 'x' ? [0, 0, 90] : shapeRotation,
      ),
      attach: { to: 'torre', face: shaft, surface: true, align: [0, 0.685] },
    },
    kit('aspas', modules.length ? 'vela' : 'sail', null, [dz * x - dx * 0.155, y, -dx * x - dz * 0.155], {
      rotation: [0, yaw, tilt],
      attach: { to: 'eje', face: shaft },
      radial: { axis, count, pivot: 'eje' },
    }),
    kit('centro', 'bolt', [0.53, 0.53, 0.246], normal(shaft, -0.018), {
      rotation: [0, yaw, 0],
      palette: { trim: 'light' },
      attach: { to: 'eje', face: shaft },
    }),
  );
  return {
    name: 'Molino del Alba',
    palette: { ...palette, light: '#ffcb62', accent: '#b54431' },
    modules,
    parts,
    motion: { ...spin('aspas', axis, dx + dz > 0 ? -360 : 360), pivot: 'eje', seconds: 6 },
  };
}

function locomotive({ wheels, cargo }, palette) {
  const count = +wheels / 2,
    step = 2.72 / (count - 1);
  const parts = [
    box('bastidor', [4.52, 0.29, 1.39], [0, 1, 0], 'shadow'),
    box('banda', [4.6, 0.11, 1.43], [0, 1.17, 0], 'trim'),
    box('parachoques', [0.27, 0.42, 1.59], [2.18, 0.87, 0], 'accent'),
    box('tope', [0.18, 0.24, 0.23], [2.36, 0.88, 0.51], 'shadow', { mirror: 'z' }),
    box('cabina', [1.48, 1.07, 1.44], [-1.38, 1.73, 0]),
    box('pilares', [0.13, 1.01, 0.15], [-1.99, 2.64, 0.62], 'body', { mirror: 'z', ...row(2, 1.22, 0, 0) }),
    box('visera', [1.86, 0.19, 1.8], [-1.38, 3.13, 0], 'shadow'),
    box('techo', [1.65, 0.12, 1.57], [-1.38, 3.26, 0], 'body'),
    box('placas', [0.71, 0.36, 0.082], [-1.38, 1.81, 0.73], 'trim', { mirror: 'z' }),
    disk('caldera', 1.26, 2.56, [0.58, 1.84, 0], 'body', 'cylinder', [0, 0, 90]),
    { ...disk('aros', 1.302, 0.113, [0.16, 1.84, 0], 'trim', 'cylinder', [0, 0, 90]), ...row(2, 1.16, 0, 0) },
    disk('frente', 1.3, 0.27, [1.97, 1.84, 0], 'shadow', 'cylinder', [0, 0, 90]),
    disk('farol', 0.53, 0.19, [2.14, 1.84, 0], 'light', 'hex', [0, 0, 90]),
    disk('chimenea', 0.42, 0.83, [1.48, 2.72, 0], 'shadow', 'hex'),
    disk('corona', 0.61, 0.22, [1.48, 3.17, 0], 'trim', 'hex'),
    box('vapor', [0.42, 0.38, 0.42], [0.09, 2.57, 0], 'trim'),
    // A single through axle on each wheelset makes the left and right
    // wheels share a center. The connecting rods orbit without tilting.
    box('ejes', [0.21, 0.21, 1.69], [-1.36, 0.55, 0], 'shadow', row(count, step, 0, 0)),
    kit('ruedas', 'ruedaTren', null, [-1.36, 0.55, 0], row(count, step, 0, 0)),
    box('bielas', [2.91, 0.14, 0.09], [0, 0.77, 0.988], 'light', { mirror: 'z' }),
  ];
  if (cargo === 'freight')
    parts.push(
      box('carga', [1.12, 0.66, 1.13], [-1.38, 2.56, 0], 'trim'),
      box('cincha', [0.22, 0.67, 1.17], [-1.38, 2.56, 0], 'shadow'),
    );
  const wheel = [
    { ...disk('aro', 1.1, 0.24, [0, 0, 0.777], 'shadow', 'cylinder', shapeRotation), mirror: 'z' },
    box('llanta', [0.63, 0.63, 0.066], [0, 0, 0.908], 'accent', { mirror: 'z', rotation: [0, 0, 45] }),
    box('munon', [0.15, 0.15, 0.145], [0, 0.22, 0.957], 'trim', { mirror: 'z' }),
  ];
  // The asymmetric crank pin is inside the tyre silhouette.
  return {
    name: 'Expreso del Norte',
    palette: { ...palette, accent: '#cd4839' },
    parts,
    modules: [{ name: 'ruedaTren', parts: wheel }],
    motion: {
      ...spin('ruedas', 'z', -360),
      independent: true,
      seconds: 1.8,
      followers: [{ target: 'bielas', kind: 'orbit', axis: 'z', pivot: 'ejes', amount: -360 }],
    },
  };
}

function factory({ stacks, sign }, palette) {
  const parts = [
    box('base', [4.8, 0.28, 2.36], [0, 0.14, 0], 'shadow'),
    box('nave', [4.36, 2.39, 2], [0, 1.455, 0]),
    box('friso', [4.44, 0.18, 2.1], [0, 2.57, 0], 'trim'),
    box('tejados', [2.26, 0.71, 2.16], [-1.13, 3, 0], 'shadow', { shape: 'wedge', ...row(2, 2.26, 0, 0) }),
    box('cumbrera', [0.19, 0.115, 2.19], [-1.13, 3.35, 0], 'trim', row(2, 2.26, 0, 0)),
    kit(
      'chimeneas',
      'chimney',
      [0.59, 2.24, 0.59],
      [-1.86, 3.56, -0.43],
      +stacks === 2 ? row(2, 0.75, 0, 0) : {},
    ),
    box('porton', [1.05, 1.67, 0.15], [1.37, 1.11, 1.06], 'shadow'),
    box('tablas', [0.91, 0.14, 0.08], [1.37, 0.54, 1.153], 'trim', row(5, 0, 0.26, 0)),
    box('placa', [3.03, 1.82, 0.105], [-0.58, 1.4, 1.047], 'shadow'),
    {
      ...disk('ejes', 0.355, 0.41, [-1.29, 1.4, 1.206], 'trim', 'hex', shapeRotation),
      ...row(2, 1.42, 0, 0),
    },
    kit('motor', 'gear', null, [-1.29, 1.4, 1.233], { palette: { body: 'trim', trim: 'shadow' } }),
    kit('salida', 'gear', null, [0.13, 1.4, 1.233], { rotation: [0, 0, 22.5], palette: { body: 'accent' } }),
    box('cristales', [0.13, 0.9, 0.58], [2.173, 1.64, -0.42], 'light', {
      mirror: 'x',
      ...row(2, 0, 0, 0.84),
    }),
  ];
  if (sign === 'gauge') parts.push(kit('indicador', 'dialGauge', [0.56, 0.56, 0.19], [1.37, 2.18, 1.065]));
  else
    parts.push(
      disk('reloj', 0.48, 0.11, [1.37, 2.2, 1.034], 'light', 'cylinder', shapeRotation),
      box('hora', [0.15, 0.054, 0.05], [1.44, 2.2, 1.11], 'shadow'),
      box('minutos', [0.041, 0.17, 0.05], [1.37, 2.277, 1.11], 'shadow'),
    );
  return {
    name: 'La Fundición',
    palette: { ...palette, accent: '#4bafad' },
    parts,
    motion: { ...spin('motor', 'z'), seconds: 5, followers: [spin('salida', 'z', -360)] },
  };
}

function chest({ lid, clasp }, palette) {
  const arched = lid === 'arched';
  const cover = [
    box('tapa', [3.26, 0.24, 1.93], [0, 0, 0]),
    box('bandas', [0.22, 0.26, 1.955], [1.21, 0, 0], 'trim', { mirror: 'x' }),
    box(
      'cierre',
      [0.29, 0.52, 0.13],
      [clasp === 'one' ? 0 : 0.66, -0.18, 1.011],
      'trim',
      clasp === 'one' ? {} : { mirror: 'x' },
    ),
    box(
      'llave',
      [0.081, 0.17, 0.045],
      [clasp === 'one' ? 0 : 0.66, -0.275, 1.092],
      'shadow',
      clasp === 'one' ? {} : { mirror: 'x' },
    ),
  ];
  if (arched) {
    const outline = [
      [-1, 0],
      [1, 0],
      [0.92, 0.52],
      [0.61, 0.86],
      [0, 1],
      [-0.61, 0.86],
      [-0.92, 0.52],
    ];
    cover.push(
      box('boveda', [1.86, 0.49, 3.15], [0, 0.35, 0], 'body', {
        shape: 'extrude',
        rotation: [0, 90, 0],
        outline,
      }),
      box('aros', [1.89, 0.51, 0.22], [1.21, 0.36, 0], 'trim', {
        shape: 'extrude',
        rotation: [0, 90, 0],
        outline,
        mirror: 'x',
      }),
    );
  } else cover.push(kit('asa', 'handle', [1.09, 0.27, 0.15], [0, 0.24, 0]));
  const parts = [
    box('caja', [3.2, 1.46, 1.85], [0, 0.83, 0], 'body', {
      shape: 'solid',
      ops: [{ op: 'cut', size: [2.84, 1.4, 1.49], at: [0, 0.19, 0] }],
    }),
    box('pie', [3.32, 0.22, 1.98], [0, 0.11, 0], 'shadow'),
    box('flejes', [0.21, 1.42, 1.89], [1.21, 0.85, 0], 'trim', { mirror: 'x' }),
    box('remaches', [0.12, 0.12, 0.07], [1.21, 0.42, 0.965], 'shadow', {
      mirror: 'xz',
      ...row(2, 0, 0.9, 0),
    }),
    kit('bisagra', 'hinge', [0.162, 3.11, 0.162], [0, 1.56, -0.932], { rotation: [0, 0, 90] }),
    box('forro', [2.82, 0.079, 1.47], [0, 0.358, 0], 'accent'),
    kit('cubierta', 'cubiertaCofre', null, [0, 1.68 + ((arched ? 0.615 : 0.375) - 0.44) / 2, 0.0695]),
  ];
  return {
    name: 'Cofre de viaje',
    palette: { ...palette, accent: '#733754' },
    parts,
    modules: [{ name: 'cubiertaCofre', parts: cover }],
    motion: { target: 'cubierta', kind: 'hinge', axis: 'x', pivot: 'bisagra', amount: -102, seconds: 4 },
  };
}

function walker({ visor, tool }, palette) {
  const parts = [
    box('torso', [1.62, 1.45, 1], [0, 2.28, 0], 'body', { shape: 'bevel' }),
    box('cinturon', [1.68, 0.21, 1.05], [0, 1.75, 0], 'shadow'),
    box('placa', [0.77, 0.57, 0.11], [0, 2.42, 0.523], 'trim'),
    box('ranuras', [0.54, 0.056, 0.066], [0, 2.31, 0.592], 'shadow', row(3, 0, 0.12, 0)),
    disk('cuello', 0.49, 0.29, [0, 3.12, 0], 'shadow', 'hex'),
    box('cabeza', [1.69, 0.98, 1.09], [0, 3.71, 0], 'trim', { shape: 'bevel' }),
    box('visor', [1.36, 0.56, 0.115], [0, 3.72, 0.575], 'shadow'),
    box(
      'ojos',
      visor === 'eyes' ? [0.18, 0.31, 0.055] : [1.01, 0.076, 0.055],
      [visor === 'eyes' ? 0.36 : 0, 3.72, 0.644],
      'light',
      visor === 'eyes' ? { mirror: 'x' } : {},
    ),
    box('antena', [0.064, 0.44, 0.064], [0.54, 4.38, 0], 'shadow'),
    disk('baliza', 0.19, 0.18, [0.54, 4.63, 0], 'accent', 'hex'),
  ];
  const drives = [];
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'I' : 'D',
      x = 0.461 * s;
    parts.push(
      box('cadera' + side, [0.46, 0.35, 0.48], [x, 1.51, 0], 'shadow'),
      kit('pierna' + side, 'pierna', null, [x, 0.76, 0.109]),
      box('hombro' + side, [0.46, 0.55, 0.61], [s * 0.954, 2.696, 0], 'shadow'),
      kit('brazo' + side, 'brazo', null, [s * 1.151, 2.21, 0]),
    );
    drives.push(
      { target: 'pierna' + side, kind: 'swing', pivot: 'cadera' + side, axis: 'x', amount: 23 * s },
      { target: 'brazo' + side, kind: 'swing', pivot: 'hombro' + side, axis: 'x', amount: -29 * s },
    );
  }
  const modules = [
    {
      name: 'pierna',
      parts: [
        box('muslo', [0.43, 0.85, 0.46], [0, 1.08, 0], 'trim'),
        box('espinilla', [0.62, 0.61, 0.66], [0, 0.56, 0]),
        box('bota', [0.72, 0.295, 0.99], [0, 0.1475, 0.11], 'shadow'),
        box('punta', [0.66, 0.147, 0.31], [0, 0.304, 0.424], 'accent'),
      ],
    },
    {
      name: 'brazo',
      parts: [
        box('antebrazo', [0.48, 0.93, 0.59], [0, 0.31, 0]),
        box('manga', [0.52, 0.164, 0.61], [0, -0.122, 0], 'trim'),
        ...(tool === 'claw'
          ? [box('pinza', [0.146, 0.34, 0.4], [0.139, -0.352, 0], 'shadow', { mirror: 'x' })]
          : [kit('luz', 'lamp', [0.46, 0.46, 0.54], [0, -0.39, 0])]),
      ],
    },
  ];
  return {
    name: 'Bruno',
    palette: { ...palette, light: '#81f4ec' },
    parts,
    modules,
    motion: { ...drives.shift(), followers: drives, seconds: 1.5 },
  };
}

function invention(plan, palette) {
  const { core, proportions, face, flanks, crown, tip, support } = plan;
  const [w, h, d] = { compact: [2, 1.8, 1.8], wide: [3.26, 1.54, 1.68], tall: [1.88, 3.22, 1.81] }[
    proportions
  ];
  const body = box('core', [w, h, d], [0, 0, 0], 'body', { shape: core });
  if (core === 'loft')
    body.sections = [
      [0, 0.66, 0.66],
      [0.2, 1, 1],
      [0.74, 1, 0.97],
      [1, 0.69, 0.69],
    ];
  const parts = [body],
    drives = [];
  const modules = [];
  const rotor = () => {
    if (!modules.length)
      modules.push({
        name: 'rotor4',
        parts: [
          box('blade', [0.25, 0.98, 0.09], [0, 0.56, 0], 'shadow', {
            shape: 'taper',
            rotation: [0, 0, 180],
            radial: { axis: 'z', count: 4 },
          }),
          disk('hub', 0.39, 0.22, [0, 0, 0], 'trim', 'hex', shapeRotation),
        ],
      });
    return 'rotor4';
  };
  const rounded = ['sphere', 'taper', 'loft', 'hex', 'cylinder'].includes(core);
  if (support === 'wheels') {
    parts.push(
      box('chassis', [w * 0.87, 0.25, d * 0.81], [0, -h / 2 - 0.03, 0], 'shadow'),
      kit('wheels', 'wheel', [0.79, 0.79, 0.31], [w * 0.423, -h / 2 - 0.27, d * 0.29], {
        rotation: [0, 90, 0],
        mirror: 'xz',
      }),
    );
    drives.push({ ...spin('wheels', 'x'), independent: true });
  }
  if (support === 'feet')
    parts.push(
      box('feet', [0.32, 0.54, 0.36], [w * 0.26, -h / 2 - 0.09, d * 0.22], 'shadow', { mirror: 'xz' }),
    );
  if (support === 'plinth' || support === 'column')
    parts.push(
      support === 'column'
        ? kit('stand', 'column', [w * 0.58, 1.63, d * 0.6], [0, -h / 2 - 0.76, 0])
        : box('stand', [w * 1.08, 0.23, d * 1.08], [0, -h / 2 - 0.1, 0], 'shadow'),
    );
  for (const [name, use, width, height, side] of [
    ['face', face, w, h, 'front'],
    ['sides', flanks, d, h, 'right'],
  ]) {
    if (use === 'none') continue;
    const round = ['propeller', 'gear', 'eye', 'dialGauge', 'lamp'].includes(use);
    const length = Math.min(width, height) * 0.63;
    const depth = ['balcony', 'propeller', 'drawer'].includes(use) ? 0.43 : 0.22;
    const offset = (rounded ? -0.072 : -0.02) + (use === 'gear' ? 0.052 : 0);
    parts.push(
      kit(
        name,
        use === 'propeller' ? rotor() : use,
        [round ? length : width * 0.67, round ? length : height * 0.49, depth],
        normal(side, offset),
        {
          attach: { to: 'core', face: side, surface: true },
          ...(name === 'sides' ? { mirror: 'x', rotation: [0, 90, 0] } : {}),
          palette: { body: 'accent' },
        },
      ),
    );
    if (['gear', 'propeller'].includes(use)) {
      parts.push(
        disk(
          name + 'Axle',
          length * 0.224,
          depth + 0.21,
          normal(side, (side === 'right' ? w : d) / 2 + 0.04),
          'trim',
          'hex',
          side === 'right' ? [0, 0, 90] : shapeRotation,
        ),
      );
      if (name === 'sides') parts.at(-1).mirror = 'x';
      drives.push({ ...spin(name, name === 'sides' ? 'x' : 'z'), independent: true });
    }
  }
  let parent = 'core';
  for (const [name, use] of [
    ['crown', crown],
    ['tip', tip],
  ]) {
    if (use === 'none') continue;
    const attach = { to: parent, face: 'top' };
    const at = [0, -0.04, 0];
    if (use === 'rotor') {
      parts.push(
        disk(name + 'Post', 0.19, 0.55, at, 'shadow', 'hex'),
        kit(name, rotor(), [w * 1.21, w * 1.21, 0.23], at, {
          attach: { to: name + 'Post', face: 'top' },
          rotation: shapeRotation,
        }),
      );
      parts.at(-2).attach = attach;
      drives.push(spin(name, 'y'));
    } else if (use === 'beacon') parts.push({ ...disk(name, 0.45, 0.41, at, 'accent'), attach });
    else
      parts.push(
        kit(name, use === 'plant' ? 'sprig' : use, use === 'roof' ? [w * 1.12, 0.71, d * 1.16] : null, at, {
          attach,
        }),
      );
    parent = name;
  }
  const recipe = { name: 'Invento', palette, parts, modules };
  if (drives.length)
    recipe.motion = { ...drives.shift(), seconds: 3, ...(drives.length ? { followers: drives } : {}) };
  return fitInvention(recipe);
}

// The wheels and repeated façade parts are the largest variable costs.
// Keep attachment bounds and drive names stable while simplifying internals.
function fitInvention(recipe) {
  const { motion, ...geometry } = recipe;
  const { layout } = compileObject(geometry);
  const targets = new Set(motion ? [motion, ...(motion.followers || [])].map((d) => d.target) : []);
  const moving = layout.filter((p) => targets.has(p.name)).reduce((sum, p) => sum + p.pieces, 0);
  if (moving > 32) {
    // Two crossed bars keep all four tips, but need only two pairs of
    // position/rotation tracks when several rotors share a single clip.
    const rotor = recipe.modules.find((m) => m.name === 'rotor4');
    rotor.parts = [
      box('horizontal', [2.1, 0.22, 0.08], [0, 0, 0.035], 'shadow'),
      box('vertical', [0.22, 2.1, 0.08], [0, 0, -0.035], 'shadow'),
      rotor.parts[1],
    ];
  }
  let excess = layout.reduce((sum, p) => sum + p.triangles, 0) - DEFAULT_STYLE_BUDGET.maxTriangles;
  const budgets = {
    wheel: 36,
    gear: 72,
    balcony: 72,
    dialGauge: 60,
    window: 60,
  };
  for (const [use, cost] of Object.entries(budgets)) {
    if (excess <= 0) break;
    const instances = recipe.parts.filter((p) => p.use === use);
    if (!instances.length) continue;
    let parts = structuredClone(COMPONENTS[use].parts);
    if (use === 'wheel') {
      parts.splice(1, 1);
      parts[0].shape = 'hex';
      parts[1].at[2] = 0.158;
      parts[1].color = 'trim';
    } else if (use === 'gear') {
      const outline = Array.from({ length: 16 }, (_, i) => {
        const a = (i * Math.PI) / 8,
          r = i % 2 ? 0.69 : 1;
        return [r * Math.cos(a), r * Math.sin(a)];
      });
      parts = [{ ...parts[0], outline }, parts[1]];
      delete parts[0].holes;
    } else if (use === 'balcony') {
      parts[2].repeat = { count: 2, step: [1.5, 0, 0] };
    } else if (use === 'window') parts = parts.slice(0, 4);
    else if (use === 'dialGauge') {
      parts.pop();
      parts[0].shape = 'hex';
      parts[1].shape = 'hex';
    }
    const name = use + 'Lite';
    recipe.modules.push({ name, parts });
    for (const instance of instances) {
      instance.use = name;
      const copies = instance.mirror === 'xz' ? 4 : instance.mirror ? 2 : 1;
      excess -= layout.find((p) => p.name === instance.name).triangles - cost * copies;
    }
  }
  return recipe;
}
const builders = { windmill, locomotive, factory, chest, walker, invention };
const finishes = {
  classic: {},
  marine: { accent: '#2287bd', shadow: '#142945', light: '#ccfbff' },
  sunset: { accent: '#d95640', shadow: '#3c2437', light: '#ffdb74' },
  forest: { accent: '#259070', shadow: '#1e3332', light: '#ffecaf' },
};
export function buildMachine(plan) {
  validateMachine(plan);
  const recipe = builders[plan.base](plan, planPalette(plan));
  Object.assign(recipe.palette, finishes[plan.finish]);
  return recipe;
}

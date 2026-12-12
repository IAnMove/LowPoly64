import { invalid } from './object-assembly.js';
import { compileObject, reviseObject } from './object-design.js';
import { COMPONENTS } from './object-components.js';
import { machinePlan, machines } from './mechanism-plan.js';
import { buildMachine } from './mechanisms.js';
import { FACES, SHAPES } from './object-schema.js';

export const workshopSamples = {
  mill: ['build(windmill,shaft=right,glazing=front,blades=6)', 'tejado | paint(#ae3b29)'],
  rotor: [
    'foot = bevel(2,.3,1.3) | paint(shadow)',
    'tower = taper(.8,2.5,.7) | on(foot)',
    'axle = axle() | front(tower,0,.7)',
    'wing = blade(.45,1.6,.1) | mount(axle) | radial(5,z,axle)',
    'hub = bolt() | front(axle)',
    'wing | spin(4s,z,axle)',
  ],
  case: [
    'case = box(3,1.6,2) | shell(top,.16) | cut(box(.6,.45,1),0,.7,1)',
    'band = box(3.2,.2,2.2) | bevel(vertical,.18) | under(case) | paint(trim)',
    'pin = hinge(.16,3,.16) | rotate(0,0,90) | back(case,0,1)',
    'lid = box(3.1,.15,2.1) | bevel(vertical,.2) | on(case) | paint(accent)',
    'lid | hinge(4s,x,pin,-100)',
  ],
  plate: [
    'plate = box(3,2,.4) | bevel(top,.25) | drill(front,.8,-.75,0) | drill(front,.8,.75,0)',
    'stand = bevel(3.6,.3,1.2) | under(plate) | paint(shadow)',
    'knob = dial() | front(plate) | spin(3s,z)',
  ],
  bridge: [
    'module pier',
    'foot = bevel(.9,.25,1) | paint(shadow)',
    'post = column() | on(foot)',
    'end',
    'piers = pier() | at(2,0,0) | mirror(x)',
    'deck = box(5.3,.22,1.3) | on(piers) | paint(trim)',
    'rail = truss(2.6,.6,.12) | on(deck,-1,1) | repeat(2,2.6,0,0) | mirror(z)',
  ],
};
export const workshopGuide = [
  'Optional first line build(windmill,shaft=right,glazing=front,blades=6) or build(locomotive), build(factory), build(walker), build(chest), build(invention).',
  'One statement per line. name = shape(width,height,depth) or name = component() then optional | commands. Y up, +Z front. No JavaScript.',
  'on(parent) under(parent) front(parent,u,v) back(parent) left(parent) right(parent) attach(parent,face,u,v) mount(axle). Optional u,v -1..1. Earlier parents only.',
  'paint(slotOrHex) at(x,y,z) rotate(x,y,z) mirror(x|z|xz) repeat(n,x,y,z) radial(n,axis,pivot). Group reusable parts between module name and end.',
  'Connect earlier parts with bar = beam(a,top,b,bottom,.1) or rod(a,right,b,left,.1).',
  'Box only: cut(box(w,h,d),x,y,z) add(box(w,h,d),x,y,z) intersect(box(w,h,d),x,y,z) shell(face,wall). Or bevel(top|bottom|vertical,r) drill(front|top|right,diameter,u,v).',
  'name | spin(4s,z,pivot) or hinge(4s,x,pin,-90), swing, lift, orbit. Use self or each instead of pivot. All drives share a period or divide it by 2..6.',
].join('\n');

const number = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
const ident = /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/;
const axes = { top: [1, 1], bottom: [1, -1], front: [2, 1], back: [2, -1], right: [0, 1], left: [0, -1] };
const facing = { front: [0, 0, 0], back: [0, 180, 0], right: [0, 90, 0], left: [0, -90, 0] };
const fail = (message) => {
  throw new Error(message);
};
function readCall(input) {
  // Only the single nested box operand is supported. No expressions,
  // dynamic property access, recursive evaluation or arbitrary calls.
  const match = /^([a-zA-Z][\w-]*)\((.*)\)$/.exec(input.trim());
  if (!match) fail('Expected command(arguments) — ' + input.slice(0, 64));
  const [, op, raw] = match;
  const text = ['cut', 'add', 'intersect'].includes(op) ? raw.replace(/^box\(([^()]*)\)(?=,|$)/, '$1') : raw;
  const args = text.trim() ? text.split(',').map((a) => a.trim()) : [];
  if (
    args.some(
      (a) => !ident.test(a) && !number.test(a) && !/^#[0-9a-f]{3,6}$/i.test(a) && !/^\d+(\.\d+)?s$/.test(a),
    )
  )
    fail('Invalid argument in ' + op);
  return { op, args };
}
function arity(op, args, ...counts) {
  if (!counts.includes(args.length)) fail(op + ' expects ' + counts.join(' or ') + ' arguments.');
}
function values(args) {
  if (!args.every((a) => number.test(a) && Number.isFinite(+a))) fail('Expected numeric dimensions.');
  return args.map(Number);
}

function booleanOp(part, op, args) {
  if (!['box', 'solid'].includes(part.shape)) fail('Start from a box for ' + op + '.');
  part.shape = 'solid';
  const ops = (part.ops ||= []);
  if (op === 'shell') {
    arity(op, args, 2);
    const [face, t] = args;
    if (!FACES.includes(face)) fail('Unknown face ' + face);
    const [axis, sign] = axes[face],
      [wall] = values([t]);
    const at = [0, 0, 0],
      size = part.size.map((n, i) => (i === axis ? n : n - 2 * wall));
    if (wall <= 0 || part.size[axis] <= wall || size.some((n) => n < 0.01)) fail('Reduce wall thickness.');
    at[axis] = sign * wall;
    ops.push({ op: 'cut', size, at });
  } else {
    arity(op, args, 3, 6);
    const coords = values(args);
    ops.push({ op, size: coords.slice(0, 3), at: coords.length === 6 ? coords.slice(3) : [0, 0, 0] });
  }
}

function profile(part, op, args, profiles) {
  const bevel = op === 'bevel';
  arity(op, args, ...(bevel ? [2] : [2, 4]));
  const [face, ...rest] = args,
    [length, u = 0, v = 0] = values(rest);
  if (bevel ? !['top', 'bottom', 'vertical'].includes(face) : !FACES.includes(face))
    fail('Unknown selector ' + face);
  const plane = bevel ? (face === 'vertical' ? 1 : 2) : axes[face][0];
  if (!profiles.has(part)) {
    if (part.shape !== 'box' || part.rotation) fail('Start from an unrotated box for ' + op + '.');
    const [w, h, d] = part.size;
    if (plane === 1) {
      part.size = [w, d, h];
      part.rotation = [-90, 0, 0];
    }
    if (plane === 0) {
      part.size = [d, h, w];
      part.rotation = [0, -90, 0];
    }
    part.shape = 'extrude';
    const a = part.size[0] / 2,
      b = part.size[1] / 2;
    part.outline = [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ];
    profiles.set(part, plane);
  }
  if (profiles.get(part) !== plane) fail('Use one drill axis per profile.');
  if (length <= 0) fail('Use a positive diameter or bevel.');
  if (!bevel) {
    (part.holes ||= []).push(
      Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return [u + (length / 2) * Math.cos(a), (plane === 1 ? -v : v) + (length / 2) * Math.sin(a)];
      }),
    );
    return;
  }
  if (length >= Math.min(...part.size.slice(0, 2)) / 2 || part.outline.length !== 4)
    fail('Use one smaller bevel.');
  part.outline = part.outline.flatMap(([x, y], i, points) => {
    if ((face === 'top' && y < 0) || (face === 'bottom' && y > 0)) return [[x, y]];
    return [points[(i + 3) % 4], points[(i + 1) % 4]].map(([a, b]) => [
      x + Math.sign(a - x) * length,
      y + Math.sign(b - y) * length,
    ]);
  });
}

function animate(recipe, target, kind, args) {
  arity(kind, args, 1, 2, 3, 4);
  const [time, axis = 'y', pivot = 'self', amount] = args;
  const [seconds] = values([time.replace(/s$/, '')]);
  const drive = { target, kind, axis };
  if (pivot === 'each') drive.independent = true;
  else if (pivot !== 'self') drive.pivot = pivot;
  if (amount !== undefined) drive.amount = values([amount])[0];
  if (!recipe.motion) recipe.motion = { ...drive, seconds };
  else {
    const cycles = (recipe.motion.seconds ?? 2) / seconds;
    if (!Number.isInteger(cycles) || cycles < 1 || cycles > 6)
      fail('Use the first period divided by 1 to 6.');
    (recipe.motion.followers ||= []).push({ ...drive, cycles });
  }
}

function modify(part, { op, args }, context) {
  const [a, b, c] = args;
  if (['cut', 'intersect', 'add', 'shell'].includes(op)) return booleanOp(part, op, args);
  if (['drill', 'bevel'].includes(op)) return profile(part, op, args, context.profiles);
  if (['spin', 'swing', 'hinge', 'lift', 'orbit'].includes(op)) {
    if (context.module) fail('Animate the whole module at the root.');
    return animate(context.recipe, part.name, op, args);
  }
  if (['at', 'rotate', 'size'].includes(op)) {
    arity(op, args, 3);
    if (context.profiles.has(part) && op === 'rotate') fail('Rotate a module containing this profile.');
    part[op === 'rotate' ? 'rotation' : op] = values(args);
  } else if (op === 'paint') {
    arity(op, args, 1, 2);
    if (part.use) part.palette = { ...part.palette, [b || 'body']: a };
    else {
      arity(op, args, 1);
      part.color = a;
    }
  } else if (op === 'mirror') {
    arity(op, args, 1);
    part.mirror = a;
  } else if (op === 'repeat') {
    arity(op, args, 4);
    const [count, ...step] = values(args);
    part.repeat = { count, step };
  } else if (op === 'radial') {
    arity(op, args, 1, 2, 3);
    part.radial = { count: values([a])[0], axis: b || 'z', ...(c ? { pivot: c } : {}) };
  } else if (op === 'mount') {
    arity(op, args, 1);
    const span = part.size?.[1] ?? (part.use === 'blade' ? 1.16 : part.use === 'sail' ? 2.62 : 0);
    if (!span) fail('Give the mounted part a size.');
    part.attach = { to: a, face: 'front' };
    part.at = [part.use === 'sail' ? 0.243 : 0, span / 2, -0.075];
  } else if (op === 'attach' || op === 'on' || op === 'under' || FACES.includes(op)) {
    const face = op === 'attach' ? b : op === 'on' ? 'top' : op === 'under' ? 'bottom' : op;
    const start = op === 'attach' ? 2 : 1;
    arity(op, args, start, start + 2);
    if (!FACES.includes(face)) fail('Unknown face ' + face);
    part.attach = { to: a, face, ...(args.length > start ? { align: values(args.slice(start)) } : {}) };
    if (part.use && !part.rotation && facing[face]) part.rotation = [...facing[face]];
  } else if (op === 'surface' && part.attach) {
    arity(op, args, 0);
    part.attach.surface = true;
  } else fail('Unknown operation ' + op);
}

function startMachine(text) {
  const [base, ...pairs] = text
    .slice(6, -1)
    .split(',')
    .map((s) => s.trim());
  if (!Object.hasOwn(machines, base)) fail('Unknown base ' + base);
  const plan = machinePlan(base);
  for (const pair of pairs) {
    const [key, value, ...rest] = pair.split('=').map((s) => s.trim());
    if (rest.length || !Object.hasOwn(machines[base], key) || !machines[base][key].includes(value))
      fail('Unsupported option ' + pair + ' for ' + base);
    plan[key] = value;
  }
  return buildMachine(plan);
}

export function compileWorkshop(source, base, remove = []) {
  if (typeof source !== 'string' || source.length > 16000) invalid('/program', 'Maximum 16000 characters.');
  const lines = source
    .trim()
    .replace(/^```(?:retrovisor|text)?\s*/i, '')
    .replace(/```$/, '')
    .split(/\r?\n/);
  if (lines.length > 192) invalid('/program', 'Maximum 192 lines.');
  const recipe = base ? structuredClone(reviseObject(base, {}, remove)) : { name: 'Taller', parts: [] };
  if (!base && remove.length) invalid('/remove', 'Requires a base preview.');
  const context = { recipe, profiles: new Map() };
  const paths = new Map();
  let line = 0;
  try {
    for (const raw of lines) {
      line++;
      const text = raw.split('//')[0].trim();
      if (!text) continue;
      if (text.length > 512) fail('Maximum 512 characters per line.');
      if (text.startsWith('build(') && text.endsWith(')')) {
        if (base || recipe.parts.length || recipe.modules)
          fail('Use build only at the start of a new program.');
        Object.assign(recipe, startMachine(text));
        continue;
      }
      if (text.startsWith('module ')) {
        const name = text.slice(7).trim();
        if (!ident.test(name) || context.module) fail('Expected module name outside a module.');
        context.module = { name, parts: [] };
        (recipe.modules ||= []).push(context.module);
        continue;
      }
      if (text === 'end') {
        if (!context.module) fail('Unexpected end.');
        context.module = null;
        continue;
      }
      const [head, ...ops] = text.split('|').map((x) => x.trim());
      const [name, call, ...overflow] = head.split('=').map((x) => x.trim());
      if (!ident.test(name) || overflow.length) fail('Use a short ASCII name.');
      const parts = (context.module || recipe).parts;
      let part = parts.find((p) => p.name === name);
      if (call !== undefined) {
        if (part) fail('Duplicate part ' + name + '. Use ' + name + ' | command(...) to edit.');
        const { op, args } = readCall(call);
        if (op === 'beam' || op === 'rod') {
          arity(op, args, 5);
          part = {
            name,
            shape: op,
            from: { to: args[0], face: args[1] },
            to: { to: args[2], face: args[3] },
            width: values([args[4]])[0],
          };
        } else {
          const shape = SHAPES.includes(op) && op !== 'lathe';
          if (!shape && !Object.hasOwn(COMPONENTS, op) && !recipe.modules?.some((m) => m.name === op))
            fail('Unknown component ' + op);
          if (shape) arity(op, args, 3);
          else arity(op, args, 0, 3);
          part = {
            name,
            ...(shape ? { shape: op } : { use: op }),
            ...(args.length ? { size: values(args) } : {}),
          };
        }
        parts.push(part);
      } else if (!part || !ops.length) fail('Expected an assignment or an edit to an earlier part.');
      const prefix = context.module ? '/modules/' + recipe.modules.indexOf(context.module) : '';
      paths.set(prefix + '/parts/' + parts.indexOf(part), line);
      for (const statement of ops) modify(part, readCall(statement), context);
    }
    if (context.module) fail('Missing end.');
    compileObject(recipe);
    return recipe;
  } catch (error) {
    const path = error.details?.[0]?.path?.match(/^((?:\/modules\/\d+)?\/parts\/\d+)/)?.[1];
    invalid('/program/' + (paths.get(path) || line), error.message);
  }
}

export function workshopPrompt(brief) {
  return [
    workshopGuide,
    'Shapes ' + SHAPES.filter((s) => s !== 'lathe').join(' '),
    'Components ' + Object.keys(COMPONENTS).join(' '),
    'Colors body trim shadow light accent or hex.',
    'Example',
    ...workshopSamples.rotor,
    'Return only the program for this request',
    brief,
  ].join('\n');
}

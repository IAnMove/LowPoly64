import { DETAILS } from './surface-detail.js';
import { movableBranches } from './object-branches.js';
import { swapPart } from './object-swap.js';
import { scalePart } from './object-scale.js';
import { STYLES, styleIDs, swatch } from './object-styles.js';
import { invalid } from './object-assembly.js';
import { MARKS } from './front-art.js';
import { formStatement, faceShape } from './workshop-forms.js';
import { compileObject, reviseObject } from './object-design.js';
import { COMPONENTS } from './object-components.js';
import { machinePlan, machines } from './mechanism-plan.js';
import { buildMachine } from './mechanisms.js';
import { DEFAULT_PALETTE, FACES, SHAPES, MAX_CYCLES, MAX_FOLLOWERS, FINISHES, SURFACES } from './object-schema.js';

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
  'shoe(w,h,d[,rise,ankle]) builds a sole, toe and cuff in one loft. The toe points along +Z. Rise 0..1, ankle depth .2..1.',
  'portrait(w,h,d[,jaw,cheek,boxiness]) sculpts a face as an eight-section loft with each trait in 0..1. Add eyes, mouth or ink on that line and use drape for hair.',
  'taper(w,h,d,top) scales a rectangular upper face from .01 to 1. Omit top for the classic taper.',
  'form(w,h,d,base,top[,bend,boxiness]) builds an editable loft. End widths 0..2 relative to the waist, bend -1..1 moves the base forward. Boxiness 0..1 goes from round to squared. Try form(1,1.3,.65,.6,.87,.15).',
  'paintMode(palette) uses material hints and geometry only, independent of names. finish(psx|n64|dreamcast|ps2|ps2plus|ps3|story|worn|plain) bakes textures. psx = crisp dither, ps2 = painted detail, ps2plus = fine curves and painted highlights, ps3 = smooth curves and PBR with normal and roughness maps. Choose descriptive names or use | material(' + SURFACES.join('|') + '). Existing prints stay intact.',
  'Add | detail(' + DETAILS.join('|') + '[,count][,#hex]) for local trim. E.g. detail(inlay,6,#d69b33), detail(vents). 1..24 repeats. Marks and printed boxes take priority.',
  'style(' + styleIDs.join('|') + ') on its own line sets the palette. Or part | style(id) on a component. move(dx,dy,dz) adds an offset. scale(k) or scale(x,y,z) multiplies the local size.',
  'Copy an earlier part with twin=part | at(x,y,z). Use part | swap(component) or swap(component,w,h,d) to replace its geometry. Shortcuts: box(s), bevel(s), sphere(d), cylinder(d,h) or ring(d,depth).',
  'paint(slotOrHex) at(x,y,z) rotate(x,y,z) mirror(x|z|xz) repeat(n,x,y,z) around(parent,n,axis) at the rim or radial(n,axis,pivot) from the current center. Group reusable parts between module name and end.',
  'Join parts using rod(a,b,width), rod(a,b,startWidth,endWidth) for a rounded taper, or beam(a,center,b,base,.1). center, base and tip use the nearest copy or specify a@2. Also rod(x,y,z,x,y,z,width) and sweep(x,y,z,diameter,...). A face of a named end adjusts its connector. For a rounded stroke use brush(x,y,z,diameter,...) or ribbon(x,y,z,width,depth,...), ribbonxz and ribbonyz. A mounted curve is placed by its bounds.',
  'After width,height,depth use lathe with radius,height pairs, loft with y,width,depth triples, loft5 adds dx,dz. Add | boxiness(0..1) for a squarer profile. Use extrude with XY pairs and optional | hole(x,y,...). Use inflate with the same arguments for domed surfaces.',
  'profile(w,h,d,.5,1,.65) closes both ends of a lathe with evenly spaced radii (3..12). Use open(top) for a vessel, or cap(top|bottom|both) on a plain lathe. curve(diameter,x,y,z,x,y,z,...) bends a constant-width rod. tip(parent) mounts the center at the local top end, even after rotation. tip(parent,bottom) uses the base.',
  'disc(parent,face,u,v,diameter,depth) points out of the selected face. tile(parent,face,u,v,width,height[,depth]) is a thin mounted plaque. Metres, not fractions. Add pair() to mirror.',
  'drape(parent,drop,sweep[,volume,lean]) fits a crown over an upright shape. Long back, short front. Drop .5..2 relative to height, volume 0..1. Sweep and lean -1..1 shift the crown.',
  'Draw on real front surfaces. spot(parent,u,v,w,h[,d]) is an inset oval. stroke(parent,width,u,v,u,v,...) follows 2..12 XY points. Use stud(parent,u,v,w,h,d) or trace(parent,width,u,v,u,v,...) on the first copy to hug its nearest visible edge if the projection misses. Use -1..1, [0,0] center. Use mark(parent,u,v) for a proportional accent, or as a modifier to embed a custom shape. pair() mirrors across the parent X center. On an unaligned front, back, top or bottom mount the pair centers on the two halves when it fits.',
  'band(body,.3,.5) wraps a stripe around the Y profile. After on/left/etc, use self(face), pin(child), copy(number), gap(clearance), surface() or inset() to place the center on the surface.',
  'Box only: cut(box(w,h,d),x,y,z) add(box(w,h,d),x,y,z) intersect(box(w,h,d),x,y,z) shell(face,wall). Or bevel(top|bottom|vertical,r) drill(front|top|right,diameter,u,v).',
  'row(6,x,.4) or grid(6,3,xy,.34,.45) centers an array. colors(#ad3049,#2786af,trim) alternates primitive paint.',
  'Paint +Z in local XY [-1,1] with | oval(#hex,x,y,w,h), ink(#hex,width,x,y,x,y,...), eyes(#iris,spread,y,w,h[,tilt]) and mouth(#hex,y,width,bend[,opening]). Dimensions are full, positive and at most 2. fill(#hex,x,y,x,y,x,y,...) floods a polygon of 3-12 corners. border(#hex,width,inset) traces the actual outline and any holes. Use fractions of the shorter side for border, width + inset <=0.5. Up to 12 marks and 6 colors per surface, separate from print.',
  'Print on a box with print(sign,HELLO), print(cover,TITLE), print(pane), panel, boards, tile, brick, vent, stripe or mosaic(0110,1001,0110). Default front, optional face and #ink.',
  'arm | fold(3s,z,pin,-30) turns the whole free branch of a rod or beam about a fixed end center pin. Use on a still design with named ends. Excludes loops and the lowest support. One fold, up to 8 moving roots.',
  'arm | hinge(3s,z,pin,-30) | carry(lid,bulb) rotates all three about fixed pin. Add carry immediately after spin, swing or hinge with a named stationary pivot. Up to 8 moving roots total.',
  'name | spin(4s,z,pivot) or hinge(4s,x,edge_back,-90), swing, lift, orbit. Pivot can be a root, self, each or edge_FACE. Periods must fit one shared loop up to 60s and 8 cycles per part.',
].join('\n');

const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const ident = /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/;
const axes = { top: [1, 1], bottom: [1, -1], front: [2, 1], back: [2, -1], right: [0, 1], left: [0, -1] };
const facing = { front: [0, 0, 0], back: [0, 180, 0], right: [0, 90, 0], left: [0, -90, 0] };
class WorkshopSyntaxError extends Error {}
const fail = (message) => {
  throw new WorkshopSyntaxError(message);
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
      (a) => !(op==='print' && /^[a-zA-Z0-9À-ÿА-Яа-яЁё .:+!?&_-]{1,20}$/.test(a)) &&
        !(['rod','beam'].includes(op) && /^[a-zA-Z][\w-]{0,47}@[1-9]\d{0,2}$/.test(a)) &&
        !(op==='mosaic' && /^[0-9a-fA-F]{2,32}$/.test(a)) &&
        !ident.test(a) && !number.test(a) && !/^#[0-9a-f]{3,6}$/i.test(a) && !/^\d+(\.\d+)?s$/.test(a),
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
  if (seconds<.25 || seconds>60) fail('Use a period of 0.25..60 seconds.');
  const drive = { target, kind, axis };
  if (pivot === 'each') drive.independent = true;
  else if (pivot.startsWith('edge_') && FACES.includes(pivot.slice(5))) drive.pivotFace = pivot.slice(5);
  else if (pivot !== 'self') drive.pivot = pivot;
  else if (args.length<3 && kind==='spin') {
    // An odd number of spokes has a bounding center off the real axle.
    const part=recipe.parts.find(p=>p.name===target);
    if (part?.attach?.surface && part.radial?.axis===axis && part.radial.pivot===part.attach.to)
      drive.pivot=part.radial.pivot;
  }
  if (amount !== undefined) drive.amount = values([amount])[0];
  if (!recipe.motion) recipe.motion = { ...drive, seconds };
  else {
    // A clip has one time base. Find the shortest common loop without
    // changing any speed. Bound both the duration and work per drive.
    const motion=recipe.motion;
    const drives=[motion,...(motion.followers ?? [])];
    if (drives.some(d=>d.target===target)) fail('Each moving part needs a unique target and one period.');
    const period=motion.seconds ?? 2;
    for (let factor=1;factor<=MAX_CYCLES;factor++) {
      const duration=period*factor;
      if (duration>60 || !drives.every(d=>(d.cycles ?? 1)*factor<=MAX_CYCLES)) break;
      const cycles=Math.round(duration/seconds);
      if (cycles<1 || cycles>MAX_CYCLES || !Number.isFinite(cycles) || Math.abs(cycles*seconds-duration)>1e-8) continue;
      if (factor>1) {
        motion.seconds=duration;
        for (const d of drives) d.cycles=(d.cycles ?? 1)*factor;
      }
      (motion.followers ||= []).push({ ...drive, cycles });
      return;
    }
    fail('Use periods with a common loop up to 60s and '+MAX_CYCLES+' cycles per part.');
  }
}

// A shared rotation is compiled as ordinary drives. The saved design, GLB
// and editor use exactly the same axes and cycles as a hand-written group.
function carry(recipe, leader, previous, targets, paths, line) {
  const pivot=previous?.args[2];
  if (!['spin','hinge','swing'].includes(previous?.op) || !pivot || !ident.test(pivot) ||
      pivot===leader || pivot==='self' || pivot==='each' ||
      (pivot.startsWith('edge_') && FACES.includes(pivot.slice(5))))
    fail('Use carry directly after a rotation about a named stationary pivot.');
  const used=recipe.motion.followers?.length ?? 0;
  if (!targets.length || used+targets.length>MAX_FOLLOWERS ||
      targets.some(id=>!ident.test(id) || id===pivot))
    fail('Use carry with named moving parts excluding the pivot, up to 8 moving parts in total.');
  for (const id of targets) {
    animate(recipe,id,previous.op,previous.args);
    paths.set('/motion/followers/'+(recipe.motion.followers.length-1)+'/target',line);
  }
}

function chooseStyle(target,args) {
  arity('style',args,1);
  if (!styleIDs.includes(args[0])) fail('Choose style ' + styleIDs.join(', '));
  target.style = args[0];
  delete target.palette;
}

function modify(part, { op, args }, context) {
  const [a, b, c] = args;
  if (['cut', 'intersect', 'add', 'shell'].includes(op)) return booleanOp(part, op, args);
  if (['drill', 'bevel'].includes(op)) return profile(part, op, args, context.profiles);
  if (['spin', 'swing', 'hinge', 'lift', 'orbit'].includes(op)) {
    if (context.module) fail('Animate the whole module at the root.');
    return animate(context.recipe, part.name, op, args);
  }
  if (op === 'rotate' && args.length === 2) {
    // A degree value and one axis are unambiguous in either order.
    const [axis,angle] = number.test(a) ? [b,a] : [a,b];
    if (!['x','y','z'].includes(axis)) fail('Rotate by degrees about x, y or z.');
    return modify(part,{op,args:['x','y','z'].map(k=>k===axis ? angle : '0')},context);
  }
  if (['at', 'rotate', 'size'].includes(op)) {
    arity(op, args, 3);
    if (context.profiles.has(part) && op === 'rotate') fail('Rotate a module containing this profile.');
    part[op === 'rotate' ? 'rotation' : op] = values(args);
  } else if (op === 'swap') {
    arity(op,args,1,4);
    swapPart(context.recipe,part,a,fail);
    if (args.length===4) part.size=values(args.slice(1));
    context.profiles.delete(part);
  } else if (op === 'scale') {
    arity(op, args, 1, 3);
    const factors = values(args);
    scalePart(context.recipe, part, factors.length === 1 ? factors[0] : factors, fail);
  } else if (op === 'move') {
    arity(op, args, 3);
    const delta=values(args);
    const shift=point=>point.map((v,i)=>i<3?v+delta[i]:v);
    if (part.from) {
      if (!Array.isArray(part.from) || !Array.isArray(part.to))
        fail('Move the named endpoints of this connector instead.');
      part.from=shift(part.from);
      part.to=shift(part.to);
    } else if (part.path && !part.attach) part.path=part.path.map(shift);
    else if (part.on) fail('Move the support of a band or stroke instead.');
    else part.at=shift(part.at ?? [0,0,0]);
  } else if (op === 'style') {
    if (!part.use) fail('Apply style to a component, or paint a single shape.');
    chooseStyle(part,args);
  } else if (op === 'detail') {
    arity(op,args,1,2,3);
    if (!DETAILS.includes(a)) fail('Choose detail ' + DETAILS.join(', '));
    const ink=b?.startsWith('#') ? b : c;
    const count=b && !b.startsWith('#') ? Number(b) : undefined;
    if ((c && count===undefined) || (ink && !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(ink)))
      fail('Use detail(pattern[,count][,#hex]).');
    if (count!==undefined && (!Number.isInteger(count) || count<1 || count>24))
      fail('Use a detail count from 1 to 24.');
    part.detail={pattern:a,...(count?{count}:{}),...(ink?{ink}:{})};
  } else if (op === 'material') {
    arity(op,args,1);
    if (!SURFACES.includes(a)) fail('Choose material ' + SURFACES.join(', '));
    part.material=a;
  } else if (op === 'paint') {
    arity(op, args, 1, 2);
    const color = b && Object.hasOwn(STYLES,a) && Object.hasOwn(STYLES[a].palette,b)
      ? STYLES[a].palette[b] : swatch(a);
    if (!Object.hasOwn(DEFAULT_PALETTE,color) && !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color))
      fail('Unknown paint '+a+'. Use a palette slot, swatch or #RRGGBB.');
    if (part.use) {
      // Some components only use trim, accent or shadow. A one-argument
      // paint should still be visible on a single-color part such as a petal.
      const source = context.recipe.modules?.find((m) => m.name === part.use) ??
        (Object.hasOwn(COMPONENTS, part.use) && COMPONENTS[part.use]);
      const slots = new Set((source?.parts ?? []).map((p) => p.color ?? 'body'));
      const slot = slots.size === 1 ? [...slots][0] : 'body';
      part.palette = { ...part.palette, [b || (slot.startsWith('#') ? 'body' : slot)]: color };
    } else {
      // A primitive has a single paint surface. Accept an explicit slot
      // from the component syntax but keep the requested color on this part.
      if (b && !Object.hasOwn(DEFAULT_PALETTE,b)) fail('Unknown paint slot '+b+'.');
      part.color = color;
    }
  } else if (MARKS.includes(op)) {
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(a)) fail('Use a hex color for '+op+'.');
    const marks=part.marks??[];
    const rest=['eyes','mouth'].includes(op) ? marks.filter(m=>m.op!==op) : marks;
    part.marks=[...rest,{op,color:a,points:values(args.slice(1))}];
  } else if (op === 'print') {
    arity(op,args,1,2,3,4,5);
    // Common labels from text models carry the same arguments as a sign.
    const short = args.length===1 && /^[A-ZÀ-ÞА-ЯЁ0-9][A-ZÀ-ÞА-ЯЁ0-9 .&!?_+-]{0,19}$/.test(a);
    const print=short ? {pattern:'sign',text:a.replaceAll('_',' ')}
      : {pattern:['label','plaque'].includes(a)?'sign':a};
    for (const arg of args.slice(1)) {
      if (arg.startsWith('#')) print.ink=arg;
      else if (FACES.includes(arg) || arg==='all' || arg==='sides') print.face=arg;
      else if (print.pattern==='cover' && print.face && number.test(arg)) print.seed=Number(arg);
      else if ((print.pattern==='sign' || print.pattern==='cover') && print.text===undefined) print.text=arg.replaceAll('_',' ');
      else if (number.test(arg)) print.seed=Number(arg);
      else fail('Use print(pattern,text,face,ink,seed). Text is for sign or cover.');
    }
    part.print=print;
  } else if (op === 'mosaic') {
    part.print={pattern:'pixels',rows:args};
  } else if ((op==='cap' || op==='open') && part.shape==='lathe') {
    arity(op,args,1);
    if (!['top','bottom','both'].includes(a)) fail('Choose top, bottom or both for a lathe.');
    if (op==='open' && ((a!=='top' && !part.profile[0][0]) || (a!=='bottom' && !part.profile.at(-1)[0])))
      fail('Use a positive radius to open this end.');
    if (a!=='bottom') part.capTop=op==='cap';
    if (a!=='top') part.capBottom=op==='cap';
  } else if (op === 'boxiness' && part.shape === 'loft') {
    arity(op,args,1);
    part.boxiness=values(args)[0];
  } else if (op === 'hole' && part.shape === 'extrude') {
    if (args.length < 6 || args.length > 96 || args.length % 2) fail('Use 3..48 XY pairs for a hole.');
    const xy = values(args);
    (part.holes ??= []).push(Array.from({ length: xy.length/2 }, (_,i) => xy.slice(i*2,i*2+2)));
  } else if (op === 'tip') {
    arity(op,args,1,2);
    if (b && !['top','bottom'].includes(b)) fail('Use tip(parent,top) or tip(parent,bottom).');
    part.attach={to:a,face:b || 'top',tip:true};
  } else if (op === 'mark') {
    arity(op,args,3);
    part.attach={to:a,face:'front',align:values(args.slice(1)),surface:true,center:true};
  } else if (op === 'pair') {
    arity(op,args,0,1);
    part.mirror='x';
    const parent=part.attach?.to;
    const about=a ?? parent ?? part.on;
    if (about) part.mirrorAbout=about;
  } else if (op === 'mirror') {
    arity(op, args, 1, 2);
    part.mirror = a;
    if (b) part.mirrorAbout = b;
  } else if (op === 'colors') {
    part.colors=args.map(swatch);
  } else if (op === 'grid') {
    arity(op,args,5);
    const [count,rows,dx,dy]=values([a,b,args[3],args[4]]);
    if (!/^(xy|xz|yx|yz|zx|zy)$/.test(c)) fail('Use grid(columns,rows,xy,step,spacing) with two different axes.');
    const step=[0,0,0], rowStep=[0,0,0];
    step['xyz'.indexOf(c[0])]=dx;
    rowStep['xyz'.indexOf(c[1])]=dy;
    part.repeat={count,rows,step,rowStep,centered:true};
  } else if (op === 'row') {
    arity(op, args, 3);
    const [count, spacing] = values([a,c]);
    if (!['x','y','z'].includes(b)) fail('Use row(count,axis,spacing).');
    const step = [0,0,0];
    step['xyz'.indexOf(b)] = spacing;
    part.repeat = { count, step, centered:true };
  } else if (op === 'repeat') {
    arity(op, args, 4, 8);
    const [count, x, y, z, rows, ...rowStep] = values(args), step = [x, y, z];
    // With a second count and step, columns and rows are centred on the part.
    part.repeat = rows > 1 ? { count, rows, step, rowStep, centered:true } : rows ? { count, step, centered:true } : { count, step };
  } else if (op === 'radial') {
    arity(op, args, 1, 2, 3);
    part.radial = { count: values([a])[0], axis: b || 'z', ...(c ? { pivot: c } : {}) };
  } else if (op === 'around') {
    arity(op,args,2,3);
    const axis = c || 'z';
    if (!ident.test(a) || !['x','y','z'].includes(axis)) fail('Use around(parent,count,axis).');
    // Start at the parent's rim, then rotate copies around its own center.
    // Replacing an old placement removes stale world coordinates. A move
    // or gap after around is a deliberate offset from that new mount.
    const gap = part.attach?.to === a ? part.attach.gap : undefined;
    part.attach = { to:a,face:axis==='y'?'front':'top',surface:true,...(gap!==undefined?{gap}:{}) };
    part.radial = { count:values([b])[0],axis,pivot:a };
    delete part.at;
  } else if (op === 'mount') {
    arity(op, args, 1);
    const span = part.size?.[1] ?? (part.use === 'blade' ? 1.16 : part.use === 'sail' ? 2.62 : 0);
    if (!span) fail('Give the mounted part a size.');
    part.attach = { to: a, face: 'front' };
    part.at = [part.use === 'sail' ? 0.243 : 0, span / 2, -0.075];
  } else if (op === 'attach' || op === 'on' || op === 'under' || FACES.includes(op)) {
    const face = op === 'attach' ? b : op === 'on' ? 'top' : op === 'under' ? 'bottom' : op;
    const start = op === 'attach' ? 2 : 1;
    if (![start,start+2].includes(args.length) ||
        (number.test(a) && !(context.module || context.recipe).parts.some(p => p.name === a))) {
      const first = op === 'attach' ? 'parent,face' : 'parent';
      fail('Use '+op+'('+first+',u,v) with a named parent and u,v in -1..1. For XYZ offsets add move(x,y,z).');
    }
    if (!FACES.includes(face)) fail('Unknown face ' + face);
    const ref={to:a,face,...(args.length>start?{align:values(args.slice(start))}:{})};
    // An explicit face of a named connector end refines that endpoint.
    // Requiring one exact match keeps a third support or a conflict invalid.
    if(part.from) {
      const keys=['from','to'].filter(key=>part[key].to===a && part[key].face==='center');
      if(keys.length!==1) fail('Mount a connector on one of its named centers or change its two endpoints.');
      part[keys[0]]={...part[keys[0]],...ref};
      return;
    }
    part.attach=ref;
    if (part.use && !part.rotation && facing[face]) part.rotation = [...facing[face]];
  } else if (['self','copy','pin','gap'].includes(op) && part.attach) {
    arity(op, args, 1);
    part.attach[op] = op === 'copy' || op === 'gap' ? values(args)[0] : a;
  } else if (op === 'inset' && part.attach) {
    arity(op,args,0);
    if(part.attach.gap!==undefined || part.attach.tip) fail('Inset needs a face without a gap or tip.');
    part.attach.center=true;
    part.attach.surface=true;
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

function declaration(name, call, parts, context) {
  const { recipe, profiles } = context;
  if (ident.test(call)) {
    const source = parts.find(p=>p.name===call);
    if (!source) fail('Unknown earlier part '+call+'. For shapes and components use parentheses.');
    const copy = { ...structuredClone(source), name };
    if (profiles.has(source)) profiles.set(copy,profiles.get(source));
    return copy;
  }
  const { op, args } = readCall(call);
  if (args.length===1 && ['sphere','box','bevel'].includes(op)) args.push(args[0],args[0]);
  else if (args.length===2 && ['cylinder','cone','hex'].includes(op)) args.push(args[0]);
  else if (args.length===2 && ['ring','hoop'].includes(op)) args.splice(1,0,args[0]);
  if (['row','grid','repeat','radial','around'].includes(op) && !recipe.modules?.some(m=>m.name===op))
    fail(op+' repeats a shape. Start with '+name+'=box(.1,.3,.1) | '+op+'('+args.join(',')+').');
  if (['disc','tile','drape'].includes(op) && !recipe.modules?.some(m=>m.name===op))
    return faceShape(name,op,args,parts,values,fail);
  if (op==='mark' && !recipe.modules?.some(m=>m.name===op)) {
    arity(op,args,3);
    const support=parts.find(p=>p.name===args[0]);
    if (!support?.size) fail('Use mark on an earlier part with a size, or use spot(parent,u,v,w,h).');
    const [w,h,d]=support.size;
    const pointed=['pyramid','cone'].includes(support.shape) && !support.rotation;
    // A small decal follows the slope of a pointed support. Resolve it
    // to ordinary primitives so it stays editable in the JSON workshop.
    const size=[w*(pointed ? .45 : .48),h*(pointed ? .57 : .46),d*.16].map(n=>Math.max(.01,+n.toFixed(5)));
    return {name,shape:pointed?'pyramid':'sphere',size,
      ...(pointed?{rotation:[+(-Math.atan2(.45*d,h)*180/Math.PI).toFixed(4),0,0]}:{}),
      attach:{to:args[0],face:'front',align:values(args.slice(1)),surface:true,center:true}};
  }
  let part = formStatement(name, op, args, values, fail);
  if (!part) {
    const shape = SHAPES.includes(op);
    if (!shape && !Object.hasOwn(COMPONENTS, op) && !recipe.modules?.some((m) => m.name === op))
      fail('Unknown component ' + op);
    if (op==='bevel') arity(op,args,3,4);
    else if (shape) arity(op, args, 3);
    else arity(op, args, 0, 3);
    part = {
      name,
      ...(shape ? { shape: op } : { use: op }),
      ...(args.length ? { size: values(args.slice(0,3)) } : {}),
      ...(args.length===4 ? {chamfer:values([args[3]])[0]} : {}),
    };
  }
  return part;
}

// Resolve the default spacing once all modifiers have been read. In
// particular, an explicit move or placement after pair() has priority.
function spacePair(part,parts) {
  const parent=part.attach?.to;
  if (!parent || part.mirror!=='x') return;
  const about=part.mirrorAbout;
  const support=parts.find(p=>p.name===parent);
  // A pupil paired on two eyes should use the first eye, then reflect
  // across the pair. Do not raycast into the empty gap between them.
  if (support?.mirror==='x' && part.attach.copy===undefined) part.attach.copy=1;
  // A bare pair on a single centered mount would produce two coincident
  // copies. Default to the centers of the left and right halves only
  // when both fit. An explicit offset or alignment always wins.
  else if (support?.size && part.size && !support.mirror && !support.repeat && !support.radial &&
      about===parent && !part.attach.align && !part.attach.tip && !part.at &&
      ['top','bottom','front','back'].includes(part.attach.face)) {
    const width=support.size[0], free=width-part.size[0];
    if (free>=width/2) part.attach.align=[-width/(2*free),0];
  }
}

function partStatement(text, context, paths, line) {
  const { recipe } = context;
  let [head, ...ops] = text.split('|').map((x) => x.trim());
  // A standalone print(part,TEXT) is the same operation as part | print(TEXT).
  if (head.startsWith('print(')) {
    const { args } = readCall(head);
    head = args.shift() ?? '';
    ops.unshift('print(' + args.join(',') + ')');
  }
  const [name, call, ...overflow] = head.split('=').map((x) => x.trim());
  if (!ident.test(name) || overflow.length) fail('Use a short ASCII name.');
  const parts = (context.module || recipe).parts;
  let part = parts.find((p) => p.name === name);
  if (call !== undefined) {
    if (part) fail('Duplicate part ' + name + '. Use ' + name + ' | command(...) to edit.');
    part = declaration(name,call,parts,context);
    parts.push(part);
  } else if (!part || !ops.length) fail('Expected an assignment or an edit to an earlier part.');
  const prefix = context.module ? '/modules/' + recipe.modules.indexOf(context.module) : '';
  const path = prefix + '/parts/' + parts.indexOf(part);
  // A later inscription or paint edit must not move an earlier mounting
  // error to the wrong line. Track fields changed by each edit separately.
  if (!paths.has(path)) paths.set(path, line);
  const previous = call === undefined ? { ...part } : null;
  let pair=false, prior;
  for (const statement of ops) {
    const command = readCall(statement);
    if (command.op==='pair') pair=true;
    if (command.op==='fold') {
      if (context.module || context.fold) fail('Use a single fold on a root bar.');
      arity('fold',command.args,4);
      context.fold={name,args:command.args,line};
    } else if (command.op==='carry') carry(recipe,name,prior,command.args,paths,line);
    else modify(part,command,context);
    prior=command;
    if (previous && ['pin','gap','self','copy','surface'].includes(command.op))
      paths.set(path + '/attach/' + command.op, line);
  }
  if (pair) spacePair(part,parts);
  if(call?.startsWith('tile(') && part.attach && part.print && !part.print.face)
    part.print.face=part.attach.face;
  if (previous) for (const key of Object.keys(part))
    if (part[key] !== previous[key]) paths.set(path + '/' + key, line);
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
  // Collect a bounded set of independent statement failures. A partially
  // parsed recipe is never compiled, returned or committed to a session.
  const faults = [];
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
      if (text==='paintMode(palette)') {
        if (context.module) fail('Set the paint mode at the root.');
        recipe.paintMode='palette';
        continue;
      }
      if (text.startsWith('origin(') && text.endsWith(')')) {
        const {args}=readCall(text);
        if (context.module || args.length!==3) fail('Use origin(x,y,z) on the root.');
        recipe.origin=values(args);
        continue;
      }
      if (text.startsWith('finish(') && text.endsWith(')')) {
        const {args}=readCall(text.replace(/^finish\(\s*ps2\+\s*\)$/i,'finish(ps2plus)'));
        if (context.module || args.length!==1 || !FINISHES.includes(args[0]))
          fail('Use one root finish from ' + FINISHES.join(', '));
        recipe.finish=args[0];
        continue;
      }
      if (text.startsWith('style(') && text.endsWith(')')) {
        if (context.module) fail('Choose a palette on the root or a component instance.');
        chooseStyle(recipe,readCall(text).args);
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
      try {
        partStatement(text, context, paths, line);
      } catch (error) {
        if (!(error instanceof WorkshopSyntaxError)) throw error;
        const part = text.match(/^([a-zA-Z][\w-]{0,47})\s*[=|]/)?.[1];
        faults.push({ path:'/program/'+line, message:error.message, ...(part ? {part} : {}) });
        if (faults.length >= 16) break;
      }
    }
    if (!faults.length) {
      if (context.module) fail('Missing end.');
      if (context.fold) {
        const {args,name}=context.fold;
        line=context.fold.line;
        const [,axis,pivot,angle]=args;
        const [degrees]=values([angle]);
        if (!['x','y','z'].includes(axis) || !degrees || Math.abs(degrees)>120)
          fail('Use fold with axis x, y or z and a nonzero angle within ±120 degrees.');
        const group=movableBranches(recipe,compileObject(recipe).layout)
          .find(g=>g.arm===name && g.pivot===pivot);
        if (!group) fail('Use fold on a free rod or beam with a fixed center, no loop and no prior motion.');
        for (const id of group.moving) animate(recipe,id,'hinge',args);
      }
      compileObject(recipe);
      return recipe;
    }
  } catch (error) {
    if (faults.length) invalid(faults[0].path, faults[0].message, faults);
    // Keep distinct faulty lines together. A controller can correct all
    // invalid offsets in one turn, while old consumers still read details[0].
    const details=new Map();
    for (const item of error.details ?? []) {
      const match=item.path?.match(/^((?:\/modules\/\d+)?\/parts\/(\d+))(.*)$/);
      const key=match?.[1]+(match?.[3]?.match(/^\/[^/]+/)?.[0] ?? '');
      const n=paths.get(item.path) ?? paths.get(key) ?? paths.get(match?.[1]) ?? line;
      if (details.has(n)) continue;
      const root=match?.[1].startsWith('/parts/') ? recipe.parts[+match[2]] : null;
      const detail={path:'/program/'+n,message:item.path+' '+item.message,...(root?{part:root.name}:{})};
      // Report a possible spacing for an otherwise valid centered pair.
      // Keep compilation strict. Only direct AI may retry after this error.
      if (root?.mirror==='x' && root.attach && root.mirrorAbout===root.attach.to &&
          item.message.startsWith('Copies coincide') && !root.attach.align?.[0] &&
          !root.at && (!root.rotation || root.attach.pad==='disc') && !root.attach.center && !root.attach.tip &&
          !root.attach.copy && !root.attach.pin && root.attach.gap===undefined &&
          ['top','bottom','front','back'].includes(root.attach.face)) {
        const {to,face,align}=root.attach;
        const support=recipe.parts.find(p=>p.name===to);
        if (support?.size && root.size && !support.mirror && !support.rotation &&
            !support.repeat && !support.radial && root.size[0]<support.size[0]/2) {
          const u=-support.size[0]/(2*(support.size[0]-root.size[0]));
          detail.pairFit={to,face,align:[+u.toFixed(5),align?.[1] ?? 0]};
        }
      }
      if (root && item.snap) {
        const index=match[3].match(/^\/points\/(\d+)\/surface$/);
        detail.snap={...item.snap,...(index?{point:+index[1]}:{})};
      }
      if (match?.[3].startsWith('/attach/align/') && root?.attach?.align?.length===2 &&
          Object.keys(root.attach).every(k=>['to','face','align'].includes(k))) {
        const {to,face,align}=root.attach;
        const edge=align.map(v=>Math.max(-1,Math.min(1,v)));
        detail.adjust=root.name+' | '+face+'('+to+','+edge.join(',')+')';
      }
      details.set(n,detail);
      if (details.size>=8) break;
    }
    const issues=[...details.values()];
    invalid(issues[0]?.path ?? '/program/'+line, error.message, issues.length ? issues : undefined);
  }
  invalid(faults[0].path, faults[0].message, faults);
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

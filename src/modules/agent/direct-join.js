import { availableFolds, checkFoldReply } from './direct-motion.js';
import { radialOptions, reanchorSeries } from './direct-hubs.js';
import { copyCount, LINK_POINTS } from '../objects/object-schema.js';
import { editable, revisedInput } from './direct-review.js';
import { prepareDirect } from './deepseek-plan.js';
import { regression } from './direct-fit.js';
import { contactOptions, seated } from './direct-contacts.js';
import { workshopProgram, workshopVector } from './direct-appearance.js';

// The picker and the workshop use the same one-based copy numbers.
// A local connection is a normal, editable statement in the program.
export function joinable(base) {
  const {plan,source}=base ?? {};
  return Boolean(plan?.design?.parts?.length && editable(source?.program) &&
    plan.design.parts.reduce((n,p)=>n+copyCount(p),0)>=2);
}

export function linkTargets(base) {
  if (!joinable(base)) return;
  const lines=base.source.program.split('\n');
  const targets=new Map(), links=new Map();
  for (const part of base.plan.design.parts) {
    const {name,shape}=part, count=copyCount(part);
    for (let i=1;i<=count;i++) {
      const id=count===1?name:name+'@'+i;
      targets.set(id,{part,label:count===1?name:name+' · '+i});
    }
    // Re-anchoring supersedes translations of absolute endpoints. Keep
    // the existing shape, paint and diameter. Never discard animation,
    // a repeat, or modifiers the panel cannot reproduce.
    if (count!==1 || !['rod','beam'].includes(shape)) continue;
    const line=lines.find(s=>s.split('=')[0].trim()===name);
    if (!line) continue;
    const [head,...ops]=line.split('|').map(s=>s.trim());
    if (!/=\s*(?:rod|beam)\([^()]+\)$/.test(head) ||
        !ops.every(op=>/^(?:paint|move|material)\([^()]+\)$/.test(op))) continue;
    links.set(name,{part,paint:ops.filter(op=>!op.startsWith('move(')).join(' | ')});
  }
  return {targets,links,contacts:contactOptions(base.plan,lines),
    folds:availableFolds(base.plan),...radialOptions(base.plan,base.source)};
}

const fail=message=>{throw Error(message);};
export function linkStatement(options,{a,b,from='center',to='center',reuse,shape='rod',width,color,axis,angle,seconds}) {
  const {targets,links}=options;
  if (!targets.has(a) || !targets.has(b)) fail('Elige las dos piezas.');
  if (a===b) fail('Elige dos piezas distintas.');
  if (![from,to].every(face=>LINK_POINTS.includes(face))) fail('Elige el centro o un extremo.');
  if ((from!=='center' && targets.get(a).part.use) || (to!=='center' && targets.get(b).part.use))
    fail('Para un componente con varias piezas utiliza el centro.');
  if (shape==='contact') {
    const pair=options.contacts.get(targets.get(a).part.name);
    if(!pair || reuse || from!=='center' || to!=='center' || pair.b!==b)
      fail('Elige una pieza con hueco en A y su soporte original en B.');
    return {name:pair.name,line:pair.line,contact:pair};
  }
  if (shape==='fold') {
    if (reuse || from!=='center' || to!=='center' || !['x','y','z'].includes(axis) ||
        !Number.isFinite(angle) || !Number.isFinite(seconds)) fail('Indica el eje, el ángulo y la duración del giro.');
    const line=a+' | fold('+Number(seconds.toFixed(3))+'s,'+axis+','+b+','+Number(angle.toFixed(3))+')';
    checkFoldReply({edits:[line]},options.folds);
    return {name:a,line};
  }
  if (shape==='around') {
    const name=targets.get(a).part.name;
    const line=options.groups.get(name);
    if (!line || reuse || from!=='center' || to!=='center')
      fail('Elige una pieza de una serie en A y su nuevo centro en B.');
    if (copyCount(targets.get(b).part)!==1) fail('El centro B debe ser una pieza única.');
    if (targets.get(a).part.radial.pivot===b) fail('La serie ya gira sobre esa pieza.');
    return {name,line:reanchorSeries(line,'| around('+b+')')};
  }
  let name, paint, endWidth;
  if (reuse) {
    const link=links.get(reuse);
    if (!link || [a,b].includes(reuse)) fail('Elige una unión distinta de sus dos apoyos.');
    ({name,shape,width,endWidth}=link.part);
    paint=link.paint;
  } else {
    if (!['rod','beam'].includes(shape) || !Number.isFinite(width) || width<.01 || width>100)
      fail('El grosor debe estar entre 0,01 y 100 m.');
    if (typeof color!=='string' || !/^#[a-fA-F0-9]{6}$/.test(color)) fail('Elige un color válido.');
    const names=new Set([...targets.values()].map(({part})=>part.name));
    let index=1;
    while (names.has('union'+index)) index++;
    name='union'+index;
    paint='paint('+color.toUpperCase()+')';
    width=+width.toFixed(5);
  }
  const args=from==='center' && to==='center' ? [a,b,width] : [a,from,b,to,width];
  if (endWidth!==undefined) args.push(endWidth);
  return {name,line:name+'='+shape+'('+args.join(',')+')'+(paint?' | '+paint:'')};
}

export function prepareJoin(base,spec) {
  if (!joinable(base)) fail('Vuelve a abrir un montaje por piezas.');
  const {name,line,contact}=linkStatement(linkTargets(base),spec);
  const input=revisedInput(base.source,{edits:[line]});
  if(contact) {
    // Game finishes change the mesh tessellation. Rebuild with the same
    // surface that supplied the contact distance, even for an unstyled reply.
    input.program=workshopProgram(input.program,base.plan.design.finish);
    if(!/^origin\(/m.test(input.program))input.program+='\norigin('+workshopVector(contact.origin)+')';
  }
  const edits=[contact ? 'Contacto local · '+name+' sobre '+contact.b :
    spec.shape==='fold' ? 'Articulación local · '+name+' sobre '+spec.b+' · '+spec.angle+'°' :
    spec.shape==='around' ? 'Centro de la serie · '+name+' → '+spec.b :
    'Unión local · '+name+' · '+spec.a+' ↔ '+spec.b];
  let plan;
  try {
    plan=prepareDirect(base.profile,input,edits);
  } catch (error) {
    if (/Circular attachment/.test(error.message)) fail('Una de las piezas ya depende de esta unión. Elige otra pieza o una varilla nueva.');
    if (/Use endpoints/.test(error.message)) fail('Estos extremos están demasiado cerca o fuera del límite. Elige otros puntos.');
    throw error;
  }
  if (JSON.stringify(plan.design)===JSON.stringify(base.plan.design)) fail('Esa unión ya está colocada así.');
  if (spec.shape==='fold' && (!plan.design.motion ||
      JSON.stringify(plan.design.parts)!==JSON.stringify(base.plan.design.parts)))
    fail('El movimiento alteraba las piezas originales.');
  if(contact && !seated(base.plan.design,plan.design,contact))
    fail('Ese apoyo desplazaría otras piezas. El montaje original sigue intacto.');
  const risk=regression(base.plan,plan);
  if (risk || plan.warnings.some(w=>w.part===name))
    fail('Esta unión deja piezas sin apoyo o introduce un problema de montaje. Prueba otro extremo.');
  return {plan,edits};
}

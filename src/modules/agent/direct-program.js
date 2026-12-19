import { compileWorkshop } from '../objects/workshop.js';
import { resolveDrawing } from '../objects/object-drawing.js';
import { repair } from '../objects/object-fix.js';
import { serializedTransform } from '../objects/object-review.js';
import { fitDirect, geometryNotes, separateCopies, seatDetails } from './direct-fit.js';
import { revealFace } from './direct-gaze.js';
import { exposeDetails } from './direct-visibility.js';
import { contourDetails } from './direct-trim.js';
import { fitPortrait } from './direct-portrait.js';
import { clearWindows } from './direct-windows.js';
import { expandLinks } from './direct-links.js';
import { supportRefs } from './direct-support.js';
import { PAINTS } from '../objects/object-styles.js';
import { DEFAULT_PALETTE, FACES, LINK_POINTS } from '../objects/object-schema.js';

// Translation is limited to complete, known calls. No string evaluation,
// missing parts, inferred dimensions or fallback models. The workshop's
// grammar, reference checks and geometry limits are authoritative.
const forms = { bend:'sweep', cube:'box', cuboid:'box', ball:'sphere', ellipsoid:'sphere', cyl:'cylinder' };
const modifiers = { colour:'paint', color:'paint', rot:'rotate', position:'at', offset:'move' };
const number = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
const name = /^[a-zA-Z][\w-]{0,47}$/;
const mount = new Set(['front','back','right','left','top','bottom','under','on']);
const forbidden = /(?:^|\n|\x60{3}(?:retrovisor|text)?)\s*build\s*\(/i;

function normalizeCall(call, isForm, modules, part, parent, horizontal, socket) {
  if (!isForm && (Object.hasOwn(PAINTS,call.trim()) || Object.hasOwn(DEFAULT_PALETTE,call.trim())))
    return 'paint('+call.trim()+')';
  const match=/^([A-Za-z][\w-]*)\s*\(([^()]*)\)$/.exec(call.trim());
  if (!match) return call;
  const [,raw,body]=match;
  const args=body.trim()?body.split(',').map(v=>v.trim()):[];
  const aliases = isForm ? forms : modifiers;
  if (isForm && modules.has(raw)) return call;
  const op = Object.hasOwn(aliases,raw) ? aliases[raw] : raw;
  let changed = op!==raw || !call.trim().startsWith(raw+'(');
  let extra='';
  // A single named end leaves the other at the default center. Never
  // guess if both tokens could denote a part named "base" or "tip".
  if (isForm && (op==='rod' || op==='beam') && args.length===4 && number.test(args[3])) {
    const [a,b,c,width]=args;
    const endpoint=/^[a-zA-Z][\w-]{0,47}(?:@[1-9]\d{0,2})?$/;
    if ([a,b,c].every(s=>endpoint.test(s)) && LINK_POINTS.includes(b)!==LINK_POINTS.includes(c))
      return op+'('+(LINK_POINTS.includes(b)?[a,b,c,'center',width]:[a,'center',b,c,width]).join(',')+')';
  }
  if (isForm && (op==='rod' || op==='beam') && args.length===5 && socket && number.test(args[4])) {
    const first=socket(args,0), last=socket(args,2);
    changed ||= first || last;
  }
  // A rounded edge cannot cross half of the shortest side. Only
  // recover very small overflows, and record the changed dimension.
  if (isForm && op==='bevel' && args.length===4 && args.every(v=>number.test(v) && +v>0) &&
      +args[3]>.49 && +args[3]<=.6 && (+args[3]-.49)*Math.min(...args.slice(0,3))<=.005) {
    args[3]='.49';
    changed=true;
  }
  // Zero-width ink is a hairline. Resolve to a visible front-space
  // stroke, roughly one pixel in a typical face chart.
  if (!isForm && op==='ink' && args.length>=6 && args.length%2===0 && number.test(args[1]) && +args[1]===0) {
    args[1]='.032';
    changed=true;
  }
  if (isForm && op==='band' && (args.length===3 || args.length===4)) {
    if (args.slice(1,3).every(v=>/^\d+(?:\.\d+)?%$/.test(v))) {
      for (const i of [1,2]) args[i]=String(Number(args[i].slice(0,-1))/100);
      changed=true;
    }
    const [low,high]=args.slice(1,3);
    if (number.test(low) && number.test(high) && +low>+high && +low<=1 && +high>=0) {
      [args[1],args[2]]=[high,low];
      changed=true;
    }
  }
  if (!isForm && Object.hasOwn(DEFAULT_PALETTE,op) && args.length===1 && /^#[a-f0-9]{6}$/i.test(args[0]))
    return 'paint('+args[0]+','+op+')';
  if (!isForm && op==='paint' && args.length===1) {
    const color=/^(["']?)(?:#|0x)?([a-f0-9]{6})\1$/i.exec(args[0]);
    if (color && args[0]!=='#'+color[2]) {
      args[0]='#'+color[2];
      changed=true;
    }
  }
  // Some replies include a neutral trailing argument instead of an
  // axis. The two-argument form has a documented default (front, Z).
  if (!isForm && op==='around' && args.length===3 && args[2]==='0' && name.test(args[0]) &&
      /^\d+$/.test(args[1]) && +args[1]>=2 && +args[1]<=32)
    return 'around('+args[0]+','+args[1]+',z)';
  if (!isForm && op==='print' && ['badge','caption','text','plate','label','tag'].includes(args[0]) && args.length===2)
    return 'print(sign,'+args[1]+')';
  // Some models echo the signed horizontal coordinate as the mirror
  // axis. It is safe to infer X only on an explicit XY/XZ parent plane
  // and when that exact coordinate (or its reflection) was repeated.
  if (!isForm && op==='mirror' && args.length===2 && parent===args[1] && number.test(args[0]) &&
      Math.abs(+args[0])===Math.abs(horizontal) && Math.abs(horizontal)<=1)
    return 'mirror(x,'+parent+')';
  if (!isForm && op==='mirror' && args.length===2 && args[1]===part && parent && parent!==part)
    return 'mirror('+args[0]+','+parent+')';
  if (!isForm && /^mirror[XYZ]$/i.test(op) && !args.length && !/y$/i.test(op))
    return 'mirror('+op.slice(-1).toLowerCase()+')';
  if (!isForm && mount.has(op) && name.test(args[0]) && args.length===2 &&
      args[1]===({on:'top',under:'bottom'}[op] ?? op))
    return op+'('+args[0]+')';
  if (!isForm && mount.has(op) && name.test(args[0]) && [3,4].includes(args.length) &&
      args.slice(1).every(v=>number.test(v))) {
    for (const i of [1,2]) {
      const value=Number(args[i]);
      if (Math.abs(value)>1 && Math.abs(value)<=1.02) {
        args[i]=String(Math.sign(value));
        changed=true;
      }
    }
    if (args.length===4 && +args[3]>=0) {
      const gap=args.pop();
      if (+gap) extra=' | gap('+gap+')';
      changed=true;
    }
  }
  return changed ? op+'('+args.join(',')+')'+extra : call;
}

// A named child can be used as a connector socket only if it really is
// mounted on that parent. A face always keeps its ordinary meaning.
function sockets(lines) {
  const parentOf=new Map();
  for (const raw of lines) {
    const line=raw.split('//')[0];
    const id=line.match(/^\s*([a-zA-Z][\w-]{0,47})\s*=/)?.[1];
    if (!id || /\|\s*(?:pair|mirror|repeat|row|grid|around|radial|gap|move|at)\s*\(/.test(line)) continue;
    const refs=[...line.matchAll(/\|\s*(?:front|back|left|right|top|bottom|on|under|mark|tip)\s*\(\s*([a-zA-Z][\w-]{0,47})\s*[,)]/g)];
    if (refs.length===1) parentOf.set(id,refs[0][1]);
  }
  return (args,index)=>{
    const face=args[index+1];
    if (FACES.includes(face) || LINK_POINTS.includes(face) || parentOf.get(face)!==args[index]) return false;
    args.splice(index,2,face,'center');
    return true;
  };
}

// Some models break the sequence of paint modifiers following a
// head into separate named lines. Rejoin only an unreferenced set
// containing both eyes and mouth, immediately after a single head.
function faceLines(lines,changes) {
  const match=/^\s*(head|cabeza)\s*=\s*(?:sphere|form|profile|loft|bevel|box)\(/i;
  const index=lines.findIndex(line=>match.test(line));
  if (index<0 || lines.filter(line=>match.test(line)).length!==1 ||
      /\b(?:pair|mirror|repeat|print|mosaic)\(/.test(lines[index])) return;
  const marks=[];
  for(let i=index+1;i<lines.length;i++) {
    const m=/^\s*([a-zA-Z][\w-]{0,47})\s*=\s*((eyes|mouth|ink|oval)\(#[a-fA-F0-9]{3,6},[0-9.,+\s-]+\))\s*$/.exec(lines[i]);
    if(!m) break;
    marks.push({id:m[1],op:m[3],text:m[2]});
  }
  const inline=lines[index].split('//',1)[0].split('|').slice(1).map(s=>s.trim().split('(')[0]);
  const all=inline.concat(marks.map(m=>m.op));
  if(!marks.length || marks.length>12 || new Set(marks.map(m=>m.id)).size!==marks.length ||
      ['eyes','mouth'].some(op=>all.filter(o=>o===op).length!==1)) return;
  const outside=lines.slice(0,index+1).concat(lines.slice(index+1+marks.length)).join('\n');
  const ids=new Set(outside.match(/[\w-]+/g));
  if(marks.some(({id})=>ids.has(id))) return;
  const [code,...comments]=lines[index].split('//');
  const joined=[code.trimEnd(),...marks.map(m=>m.text)].join(' | ');
  if(joined.length>512) return;
  lines.splice(index,1+marks.length,joined+(comments.length?' //'+comments.join('//'):''));
  changes.push('Línea '+(index+1)+' · pintura de la cara · '+marks.map(m=>m.id).join(', '));
}

// A further disc on the same axis sometimes loses the decimal in
// its alignment. Do not divide arbitrary out-of-range values. Require
// the opposite position, same dimensions and an exact valid sibling.
function cohereDiscs(lines,changes) {
  const discs=[];
  for(const [i,line] of lines.entries()) {
    const m=/^\s*([a-zA-Z][\w-]*)\s*=\s*(disc\(([^()]*)\))\s*(?:\||$)/.exec(line);
    if(!m) continue;
    const [parent,face,...p]=m[3].split(',').map(s=>s.trim());
    if(p.length!==4 || !p.every(n=>number.test(n)) || !FACES.includes(face)) continue;
    const [u,v,w,h]=p.map(Number);
    discs.push({i,id:m[1],call:m[2],p,parent,face,u,v,w,h});
  }
  for(const {i,id,call,p,parent,face,u,v,w,h} of discs) {
    if(!u || Math.abs(u)>1 || !/^[+-]?\d{2}$/.test(p[1]) || Math.abs(v)<10) continue;
    if(discs.filter(d=>d.parent===parent && d.face===face && d.u===-u &&
        d.v===v/100 && d.w===w && d.h===h).length!==1) continue;
    lines[i]=lines[i].replace(call,'disc('+[parent,face,u,v/100,w,h].join(',')+')');
    changes.push('Línea '+(i+1)+' · '+id+' · alineación como el disco opuesto ('+v+' → '+v/100+')');
  }
}

// An explicit "<part>Ink" or "<part>Oval" immediately below its
// namesake is a decal, not a second solid. Never fold a referenced ID.
function namedMarks(lines,changes) {
  const tokens=lines.join('\n').match(/[\w-]+/g)??[];
  for(let i=lines.length-1;i>0;i--) {
    const m=/^\s*([a-zA-Z][\w-]{0,47})\s*=\s*((ink|oval)\((#[a-fA-F0-9]{6}),[\d.,+\s-]+\))(?:\s*\|\s*paint\((#[a-fA-F0-9]{6})\))?\s*$/.exec(lines[i]);
    if(!m || m[5] && m[4].toLowerCase()!==m[5].toLowerCase()) continue;
    const before=lines[i-1].trimEnd(),target=/^\s*([a-zA-Z][\w-]*)\s*=\s*(?:tile|box|bevel|form|profile|sphere|extrude|loft)\(/.exec(before)?.[1];
    if(!target || ![target+m[3],target+'_'+m[3]].some(id=>id.toLowerCase()===m[1].toLowerCase()) ||
       tokens.filter(id=>id===m[1]).length!==1 || before.includes('//') || /\b(?:print|mosaic)\(/.test(before)) continue;
    const joined=before+' | '+m[2];
    if(joined.length>512) continue;
    lines.splice(i-1,2,joined);
    changes.push('Línea '+(i+1)+' · '+m[1]+' · pintura sobre '+target);
  }
}

function normalize(program, changes, figure) {
  if (program.includes('\\n')) {
    program=program.replace(/\\(?:r\\)?n/g,'\n');
    changes.push('Saltos de línea del programa');
  }
  let lines=program.split(/\r?\n/);
  if (lines.length>192 || lines.some(s=>s.trim().split('//')[0].length>512)) return program;
  const modules=new Set(lines.map(s=>s.trim().match(/^module\s+([\w-]+)$/)?.[1]).filter(Boolean));
  if (!modules.size) {
    lines=lines.map((raw,i)=>{
      const [code,...comment]=raw.split('//');
      const [first,...ops]=code.split('|');
      if(!/^\s*[a-zA-Z][\w-]{0,47}\s*=/.test(first))return raw;
      let changed=false;
      const fixed=ops.filter((op,k)=>{
        if(op.trim() || k===ops.length-1 || (k>0 && !ops[k-1].trim()) || !ops[k+1].trim())return true;
        changes.push('Línea '+(i+1)+' · separador vacío');
        changed=true;
        return false;
      });
      const open=fixed.findIndex(op=>/^open(?:\(\s*\))?$/.test(op.trim()));
      if(open>=0 && /=\s*(?:profile|lathe)\([^()]+\)\s*$/.test(first) &&
          fixed.filter(op=>/^(?:cap|open)\b/.test(op.trim())).length===1) {
        fixed[open]=' open(top) ';
        changes.push('Línea '+(i+1)+' · open → open(top)');
        changed=true;
      }
      return changed ? [first,...fixed].join('|')+(comment.length?'//'+comment.join('//'):'') : raw;
    });
    lines=expandLinks(lines,changes);
    namedMarks(lines,changes);
  }
  if (!modules.size && figure) faceLines(lines,changes);
  if (!modules.size) cohereDiscs(lines,changes);
  const references=new Map();
  for(const key of program.match(/[\w-]+/g)??[]) references.set(key,(references.get(key)??0)+1);
  const pairs=new Set(), socket=!modules.size && sockets(lines);
  return lines.map((line,i)=>{
    const at=line.indexOf('//');
    const text=at<0?line:line.slice(0,at);
    const parts=text.split('|');
    const first=/^\s*([a-zA-Z][\w-]{0,47})\s*=(.*)$/.exec(parts[0]);
    if (!modules.size && first) {
      // A copied syntax example may introduce a second assignment.
      // Keep the author's ID only when the inner alias is unused.
      const nested=/^\s*([a-zA-Z][\w-]{0,47})\s*=\s*(band\([^()]*\))\s*$/.exec(first[2]);
      if (nested && nested[1]!==first[1] &&
          references.get(nested[1])===1) {
        changes.push('Línea '+(i+1)+' · '+first[1]+' · nombre duplicado sin referencias ('+nested[1]+')');
        first[2]=nested[2];
        parts[0]=first[1]+'='+nested[2]+' ';
      }
      // A face feature is already attached at (u,v). A redundant
      // center mount on the same parent erases that point and collapses
      // its mirrored pair. Keep the more specific, authored placement.
      const face=/^\s*(?:disc|tile)\(\s*([a-zA-Z][\w-]*)\s*,\s*(front|back|top|bottom)\s*,\s*([^,]+),/.exec(first[2]);
      if(face && number.test(face[3].trim()) && +face[3]!==0 && parts.some(p=>p.trim()==='pair()') &&
          parts.filter(p=>/^\s*mount\(/.test(p)).length===1) {
        const index=parts.findIndex(p=>p.trim()==='mount('+face[1]+')');
        if(index>0) {
          changes.push('Línea '+(i+1)+' · '+first[1]+' · conservar el montaje en '+face[2]+' de '+face[1]);
          parts.splice(index,1);
        }
      }
      // Three numeric dimensions plus a mount describe a primitive.
      // A genuine connector requires two named ends or six coordinates.
      const span=/^\s*(beam|rod)\(([^()]*)\)\s*$/.exec(first[2]);
      const dims=span?.[2].split(',').map(s=>s.trim());
      if (dims?.length===3 && dims.every(v=>number.test(v) && +v>=.01 && +v<=100) &&
          parts.slice(1).some(op=>/^\s*(?:at|top|bottom|front|back|left|right|mark|on|under)\(/.test(op))) {
        const to=(span[1]==='beam'?'box':'cylinder')+'('+dims.join(',')+')';
        changes.push('Línea '+(i+1)+' · '+first[2].trim()+' → '+to);
        first[2]=to;
        parts[0]=first[1]+'='+to+' ';
      }
    }
    const mounts=[first?.[2] ?? '',...parts.slice(1)].map(call=>call.trim().match(
      /^(on|under|left|right|front|back|top|bottom|mark|attach|spot|tip)\s*\(\s*([a-zA-Z][\w-]*)\s*(?:,\s*([^,)]+)|\))/,
    )).filter(Boolean);
    const [,op,parent,u]=mounts.length===1 ? mounts[0] : [];
    const horizontal=['on','under','front','back','top','bottom','mark','spot','tip'].includes(op) ? Number(u ?? 0) : NaN;
    const fixed=parts.map((part,index)=>{
      if (!index && !first) return part;
      const call=index?part:first[2];
      // A primitive can have only one paint. Never erase its first
      // material just to accept an ambiguous second color or trim.
      if (index && parts.length>2 && /^(?:body|trim|accent|light|shadow)\s*\(/.test(call.trim()) &&
        parts.some(other=>/^\s*(?:paint|colou?r)\s*\(/.test(other))) return part;
      const next=normalizeCall(call,!index,modules,first?.[1],parent,horizontal,socket);
      if (next===call) return part;
      changes.push('Línea '+(i+1)+' · '+call.trim()+' → '+next);
      return index?' '+next+' ':first[1]+'='+next+' ';
    });
    if (!modules.size && first) {
      // A tip on an explicitly paired parent has no single local Y
      // end. Match both copies unless a particular copy was specified.
      const ops=fixed.slice(1).map(s=>s.trim());
      // A connector's named ends already fix both its angle and length.
      // Resolve a single small contradictory tilt in favour of contact.
      const fixedLink=/=\s*rod\(\s*[a-zA-Z][\w-]*\s*,\s*[a-zA-Z][\w-]*\s*,\s*[\d.]+(?:\s*,\s*[\d.]+)?\s*\)\s*$/.test(fixed[0]);
      const rot=ops.filter(s=>s.startsWith('rotate('));
      if (fixedLink && rot.length===1 && /^rotate\([^()]*\)$/.test(rot[0])) {
        const xyz=rot[0].slice(7,-1).split(',').map(s=>s.trim());
        if (xyz.length===3 && xyz.every(v=>number.test(v)) && Math.hypot(...xyz)<=5) {
          fixed.splice(1+ops.indexOf(rot[0]),1);
          changes.push('Línea '+(i+1)+' · '+first[1]+' · los extremos fijan la inclinación en lugar de '+rot[0]);
        }
      }
      const band=fixed[0].match(/=\s*band\(\s*([a-zA-Z][\w-]{0,47})\s*,/);
      if (band && pairs.has(band[1]) && ops.filter(s=>s==='pair()').length===1 &&
          ops.every(s=>/^(?:pair|paint|material)\(/.test(s))) {
        fixed.splice(1+ops.indexOf('pair()'),1);
        changes.push('Línea '+(i+1)+' · '+first[1]+' · la banda ya sigue ambas copias de '+band[1]);
      }
      const multi=ops.some(s=>/^(?:around|radial|row|repeat|grid)\(/.test(s));
      if (op==='tip' && pairs.has(parent) && !multi && !ops.some(s=>/^(?:copy|mirror|pair|pin|self|gap|move|at)\(/.test(s))) {
        fixed.push(' pair() ');
        changes.push('Línea '+(i+1)+' · '+first[1]+' · un extremo por cada copia de '+parent);
      }
      if (!multi && fixed.slice(1).some(s=>s.trim()==='pair()')) pairs.add(first[1]);
    }
    return fixed.join('|')+(at<0?'':line.slice(at));
  }).join('\n');
}

// A model may name a support before spelling out its shape. Reorder only
// simple, unique assignments after the compiler has rejected the original.
// Leave modules, edits, missing names and cycles for the normal diagnostic.
function orderSupports(program, changes) {
  const lines=program.split(/\r?\n/);
  if (lines.length>192 || lines.some(s=>s.length>512)) return program;
  const parts=new Map(), slots=[];
  for (const [i,line] of lines.entries()) {
    const code=line.split('//')[0].trim();
    if (!code || (!parts.size && /^(?:style|finish)\([a-zA-Z0-9_-]+\)$/.test(code))) continue;
    const match=/^([a-zA-Z][\w-]{0,47})\s*=\s*(.+)$/.exec(code);
    if (!match || parts.has(match[1])) return program;
    const refs=supportRefs(match[2]);
    if (!refs) return program;
    const deps=refs.map(ref=>ref.name);
    parts.set(match[1],{i,deps});
    slots.push(i);
  }
  const done=new Set(), visiting=new Set(), ordered=[];
  function append(id) {
    if (done.has(id)) return true;
    if (!parts.has(id) || visiting.has(id)) return false;
    visiting.add(id);
    const {i,deps}=parts.get(id);
    if (!deps.every(append)) return false;
    visiting.delete(id);
    done.add(id);
    ordered.push(i);
    return true;
  }
  for (const id of parts.keys()) if (!append(id)) return program;
  const next=lines.slice();
  slots.forEach((i,j)=>{ next[i]=lines[ordered[j]]; });
  const shifted=[...parts.keys()].filter((id,i)=>parts.get(id).i!==ordered[i]);
  if (!shifted.length) return program;
  changes.push('Soportes antes de sus piezas · '+shifted.slice(0,5).join(', ')+(shifted.length>5?'…':''));
  return next.join('\n');
}

function compile(program) {
  if (forbidden.test(program)) throw Error('Usa piezas individuales en lugar de build().');
  return compileWorkshop(program);
}

// Apply only the two literal coordinates identified and ray-tested by
// the compiler. A failed subdivision sample, an ambiguous line, a hole
// or a larger miss stays an error. Re-run the entire recipe afterwards.
function snapDetail(program,issue,fixes) {
  const {part,snap,path}=issue?.details?.[0] ?? {};
  const index=path?.match(/^\/program\/(\d+)$/)?.[1];
  if (!part || !snap || !index) return;
  const lines=program.split(/\r?\n/), line=lines[index-1];
  if (line?.match(/^\s*([a-zA-Z][\w-]{0,47})\s*=/)?.[1]!==part) return;
  const match=line.match(/(?:=\s*(stroke|spot|mark)|\|\s*(mark))\(([^()]*)\)/);
  if (!match || (match[1]==='stroke')!==Number.isInteger(snap.point)) return;
  const args=match[3].split(',');
  const i=match[1]==='stroke'?2+snap.point*2:1;
  if (!snap.from.every((v,k)=>number.test(args[i+k]?.trim()) && +args[i+k]===v)) return;
  args.splice(i,2,...snap.to);
  lines[index-1]=line.replace(match[0],()=>match[0].replace(match[3],()=>args.join(',')));
  fixes.push('Línea '+index+' · '+part+' · punto en el contorno ('+snap.from.join(', ')+') → ('+snap.to.join(', ')+')');
  return lines.join('\n');
}

// Narrow repairs for an explicitly attached label or two identical copies.
// Never change an absolute placement, a missing size, or an intentional gap.
function fitSmallFeature(program,issue,fixes) {
  const {part,path,message,pairFit}=issue?.details?.[0] ?? {};
  const index=path?.match(/^\/program\/(\d+)$/)?.[1];
  if (!part || !index) return;
  const lines=program.split(/\r?\n/), line=lines[index-1], code=line?.split('//')[0];
  if (!code || code.length>512 || code.match(/^\s*([a-zA-Z][\w-]{0,47})\s*=/)?.[1]!==part) return;
  const [form,...ops]=code.split('|').map(s=>s.trim());
  if (pairFit && ops.includes('pair()') && ops.every(s=>/^(?:top|bottom|front|back|on|under|pair|paint|material|surface|print|detail)\(/.test(s))) {
    const mounts=ops.filter(s=>/^(?:top|bottom|front|back|on|under)\(/.test(s));
    const {face,to,align}=pairFit;
    if(!mounts.length) {
      // Disc and tile already encode their own mount. Only move a
      // coincident pair with an explicit zero horizontal coordinate.
      const pad=form.match(/=\s*(disc|tile)\(([^()]*)\)$/);
      if(!pad) return;
      const args=pad[2].split(',').map(s=>s.trim());
      if(args[0]!==to || args[1]!==face || !number.test(args[2]) || +args[2]!==0) return;
      args[2]=align[0];
      lines[index-1]=line.replace(pad[0],'='+pad[1]+'('+args.join(',')+')');
    } else {
      if(mounts.length!==1) return;
      const contact=face+'('+[to,...align].join(',')+')'+(ops.includes('surface()')?'':' | surface()');
      lines[index-1]=line.replace(mounts[0],contact);
    }
    fixes.push('Línea '+index+' · '+part+' · pareja separada sobre '+to);
  } else {
    const sizeIndex=message?.match(/^\/parts\/\d+\/size\/([012]) must be >= 0\.01$/)?.[1];
    const box=form.match(/=\s*box\(([^()]*)\)$/);
    if (!box || sizeIndex===undefined) return;
    const dims=box[1].split(',').map(s=>s.trim());
    if (dims.length!==3 || !dims.every((s,i)=>number.test(s) && (i===+sizeIndex ?
      +s>=.005 && +s<.01 : +s>=.04))) return;
    const faces=[['left','right'],['top','bottom','on','under'],['front','back']][sizeIndex];
    const positions=ops.filter(s=>!/^(?:paint|material|print|surface|mosaic)\(/.test(s));
    if (positions.length!==1 || !faces.includes(positions[0].split('(')[0])) return;
    const old=dims[sizeIndex];
    dims[sizeIndex]='.01';
    lines[index-1]=line.replace(box[0],'=box('+dims.join(',')+')');
    fixes.push('Línea '+index+' · '+part+' · grosor de la lámina '+old+' → 0.01');
  }
  return lines.join('\n');
}

function explain(error) {
  const issue=error.details?.[0];
  if (!issue) return error;
  const location=issue.path?.match(/^\/program\/(\d+)$/)?.[1];
  const prefix=location?'Línea '+location+(issue.part?' · '+issue.part:'')+' · ':'';
  const hints=[
    [/Band needs/, 'La banda necesita un cuerpo compatible de una malla por copia, como box, bevel, sphere o lathe.'],
    [/Invalid argument in (?:rod|beam)|Use rod\(a,/, 'La unión necesita dos piezas. Coloca los extremos por separado y usa rod(base,pomo,.06) o beam(base,pomo,.06) con sus nombres.'],
    [/Expected numeric dimensions/, 'Faltan medidas numéricas. Sustituye las letras por números o usa los anclajes de dos piezas.'],
    [/Unknown operation trim/, 'Una forma admite un color. Para añadir un borde crea otra pieza con band o ring.'],
    [/Unknown component/, 'Forma desconocida. Prueba box, bevel, sphere, loft, lathe o sweep con sus medidas.'],
    [/No surface here/, 'El punto cae fuera de la superficie. Acércalo al centro o indica una copia.'],
    [/Copies coincide/, 'Las copias se solapan. Desplaza la pieza antes de reflejarla o separa las repeticiones.'],
    [/Use fold on a free|Use a single fold/, 'Elige una varilla o viga con un extremo fijo y otro libre en un montaje sin animaciones.'],
    [/Use fold with axis/, 'Elige un eje X, Y o Z y un giro de hasta 120 grados.'],
    [/Use carry directly/, 'Coloca carry justo después de hinge, swing o spin con una pieza fija como pivote.'],
    [/Use carry with named/, 'Indica qué piezas se mueven juntas, sin incluir el pivote fijo. Admite hasta 8 piezas móviles en total.'],
    [/Each moving part needs/, 'Cada pieza solo puede tener un movimiento. Comprueba los nombres de carry.'],
    [/Cannot attach to/, 'Usa el nombre de una pieza declarada antes.'],
    [/Duplicate part/, 'El nombre está repetido. Renombra la segunda pieza y sus referencias.'],
  ];
  const hint=hints.find(([re])=>re.test(issue.message))?.[1];
  return Error(prefix+(hint || issue.message)+(issue.adjust?' Prueba '+issue.adjust+'.':''),{cause:error});
}

const repairLabels = {
  MOUNT_GAP:'Ajuste del anclaje', MESH_GAP:'Contacto entre piezas', BAND_EMBEDDED:'Banda adaptada al contorno',
  COPLANAR_SKIN:'Separación de superficies superpuestas', ROW_OUTSIDE:'Ajuste de la fila',
};

// Coordinates are taken from the compiler, in program space (before the
// editor grounds and centers the group). Include only nearby references
// for issues and tilted mounts, never all meshes of a scene or rig.
function reviewCenters(layout, warnings) {
  if (!warnings.length) return;
  const names=new Set(warnings.flatMap(w=>[w.part,w.near]));
  const parents=new Set(layout.filter(r=>names.has(r.name)).map(r=>r.attach?.to));
  const points=layout.filter(r=>r.pieces===1 && (parents.has(r.name) || r.attach?.tip || names.has(r.name)))
    .slice(0,14).map(r=>[r.name,r.center.map(n=>+n.toFixed(3))]);
  return points.length ? Object.fromEntries(points) : undefined;
}

// A drawing has a closed numeric grammar. Avoid the semantic adjustments
// and the component vocabulary of the ordinary workshop.
export function assembleDrawing({name,program,free},profile,edits,finish) {
  let result;
  try { result=resolveDrawing({name,program,free},profile,finish); }
  catch(issue) { throw explain(issue); }
  const {design,original,fit,light,depths=[],check}=result;
  if(!check?.ok)throw Error(check?.issues?.[0]?.suggestion??'Revisa el tamaño del dibujo.');
  const warnings=geometryNotes(check.issues);
  const centersXYZ=reviewCenters(check.layout,warnings);
  const beforeFit=edits.length;
  edits.push(...depths.map(c=>'Grosor parecido a la coordenada Y · '+c.piece+' · '+c.fromCm+' → '+c.toCm+' cm'));
  const contacts=fit?.changes??[];
  edits.push(...contacts.map(c=>'Contacto · '+c.piece+' → '+c.related+' · '+c.centimeters+' cm'));
  const reveals=light?.changes??[];
  edits.push(...reveals.map(c=>'Relieve · '+c.piece+' sobre '+c.related+' · '+c.centimeters+' cm'+
    (c.carry?.length?' · con '+c.carry.join(', '):'')));
  const changes=[...new Set([...depths,...contacts,...reveals].map(c=>c.piece))];
  const visibility=light?.report;
  // Numeric layout is already measured by the compiler in the drawing's
  // coordinate frame. It includes all copies of a row and any fitted shifts.
  const extents=check.layout.map(({name,center,size})=>({name,center,size}));
  return {design,program,free:{...free,beforeFit,depths,contacts,reveals,visibility,priorVisibility:light?.prior,profile,extents},changes,
    warnings,bounds:check.bounds,...(centersXYZ?{centersXYZ}:{}),...(check.unattached?{unattached:check.unattached}:{}),
    ...(changes.length?{original,appliedOnInsert:true}:{}),...(profile==='actor'?{figure:true}:{})};
}

export function assembleDirect(input, figure, edits) {
  let program=input.program;
  const fixes=[];
  if (Array.isArray(program) && program.length && program.every(line=>typeof line==='string')) {
    program=program.join('\n');
  }
  if (Object.keys(input).some(k=>!['name','program'].includes(k)) || typeof program!=='string' || program.length>16000)
    throw Error('Usa un nombre y un programa de piezas de hasta 16.000 caracteres.');
  let recipe;
  // Bound compilation work even if many details miss the surface. No
  // partial program can leave this loop or replace the current scene.
  let normalized=false, snaps=0;
  while (!recipe) {
    try { recipe=compile(program); }
    catch (issue) {
      if (!normalized) {
        normalized=true;
        const next=orderSupports(normalize(program,fixes,figure),fixes);
        if (next!==program) { program=next; continue; }
      }
      const next=snaps<3 && (snapDetail(program,issue,fixes) || fitSmallFeature(program,issue,fixes));
      if (!next || next===program) throw explain(issue);
      program=next;
      snaps++;
    }
  }
  const design={...recipe,name:input.name ?? (figure?'Personaje':'Objeto'),format:'retrovisor-object',version:1};
  let result=repair(design);
  if (!result.ok) throw Error('Revisa las medidas y nombres del montaje.');
  let current=program;
  const adjusted=[];
  const steps=[separateCopies,contourDetails,fitDirect,seatDetails,exposeDetails];
  if(figure)steps.unshift(revealFace);
  steps.push(figure?fitPortrait:clearWindows);
  for(const improve of steps) {
    const source=current===program ? design : {...design,parts:compileWorkshop(current).parts};
    const step=improve===exposeDetails ? improve(current,source,result,figure) : improve(current,source,result);
    if(!step) continue;
    current=step.program;
    result=step.result;
    adjusted.push(...step.names);
    fixes.push(...step.fixes);
  }
  const changes=[...new Set([...adjusted,...result.changes.map(c=>c.piece)])];
  edits.push(...fixes,...result.changes.map(c=>(repairLabels[c.code] || c.code)+' · '+c.piece));
  const warnings=geometryNotes(result.pending);
  const centersXYZ=reviewCenters(result.layout,warnings);
  // Only contact repair adds an origin to the new editable JSON.
  // Never round an explicit origin from the author's program.
  const fitted=!design.origin && result.design.origin ?
    {...result.design,origin:result.design.origin.map(serializedTransform)} : result.design;
  return {design:fitted,program:current,changes,warnings,bounds:result.bounds,
    ...(centersXYZ?{centersXYZ}:{}),...(result.unattached?{unattached:result.unattached}:{}),
    ...(figure?{figure:true}:{}),...(current!==program?{originalProgram:program}:{}),
    ...(changes.length?{original:design,appliedOnInsert:true}:{})};
}

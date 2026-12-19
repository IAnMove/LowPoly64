import { prepareDirect } from './deepseek-plan.js';
import { programSource, mergeEdits } from './benchmark-patch.js';
import { resemblesSecret } from './direct-target.js';

// Report structural problems in every line so the model need not spend
// multiple turns discovering the next invalid statement.
export function faults(lines) {
  const hints=[];
  for(const [index,line] of lines.entries()) {
    const msg=text=>hints.push([index+1,text]);
    if(/=\s*(ink|oval|eyes|mouth|print|detail|material)\s*\(/.test(line))
      msg('Paint modifier used as a shape. Append it to the target line with | and remove this invalid line.');
    if(/\|\s*band\s*\(/.test(line))
      msg('band(parent,min,max) IS a shape. Use name=band(...) | paint(...). No ring before it.');
    if(/=\s*(rod|beam)\([^|]*\(/.test(line.split('|')[0]))
      msg('Nested calls are invalid. Connect named parts with rod(first,tip,last,base,width) or rod(first,last,width).');
    if(/=\s*(?:rod|beam)\(\s*([\w-]+)\s*,\s*\1\s*,/.test(line))
      msg('Coincident endpoints. Connect two different real parts or use a sized cylinder.');
    if(/\bpair\(\)/.test(line) && /\b(?:front|back|bottom|top)\(\s*[\w-]+\s*,\s*0(?:\.0*)?\s*,/.test(line))
      msg('On a single parent, mirrored pairs need nonzero X for separation. Leave a pair on a paired parent intact.');
  }
  return hints.slice(0,14);
}

// An optional follow-up for a failed remote workshop program. Send only
// the faulty statements, names of available supports and one diagnostic.
// Pasted JSON, unrelated geometry, titles, user prompts and images stay local.
const head=/^\s*([a-zA-Z][\w-]{0,47})\s*=\s*([a-zA-Z][\w-]*)\s*\(/;
const instructions=[
  'Fix this 3D assembly. Return only JSON {"edits":[[number,"id=shape(...) | modifier(...)"]]}.',
  'Replace only the numbered broken lines. Same number and part ID. No deletions, additions, prose or nested calls. Keep colors and animation. Use only declared IDs.',
  'Valid solids: box, bevel, wedge, sphere, cylinder, cone, hex, ring with full sizes w,h,d >=.01. Use | front(parent,u,v), left, right, back, top or bottom with u,v in -1..1. On a curved parent add | surface(). Use | paint(#RRGGBB).',
  'For a line on a face use id=stroke(parent,.04,x,y,x,y) | paint(#RRGGBB). For a stripe use id=band(parent,.35,.45). For a rod use id=rod(startID,endID,.05) between distinct existing parts. No position or rotation on rods. Paired IDs have copies id@1 and id@2 in rod().',
  'Keep left/right links separate. Never invent anchors. If a link is impossible, use a small mounted cylinder instead. Choose nonzero horizontal alignment for a pair on a single parent.',
].join('\n');

// A syntax error can mask a later geometry fault. Check the independent
// statements in isolation, removing the full dependency closure for this
// diagnostic pass only. A preview is always built from the full program.
function collectFaults(error,ids,lines) {
  const reported=new Map(),skip=new Set();
  const tokens=new Map([...ids].map(([id,i])=>[id,new Set(lines[i-1].split('=')[1].match(/[\w-]+/g)??[])]));
  for(let pass=0;pass<4;pass++) {
    const before=reported.size;
    for(const detail of error?.cause?.details??[]) {
      const n=ids.get(detail.part);
      if(!n || skip.has(detail.part) || !/^\/program\/\d+$/.test(detail.path))continue;
      reported.set(n,String(detail.message).slice(0,160));
      skip.add(detail.part);
    }
    if(reported.size===before || reported.size>=8 || pass===3)break;
    for(const removed of skip)for(const [id,refs] of tokens)if(refs.has(removed))skip.add(id);
    if(skip.size>=ids.size)break;
    const subset=lines.map(line=>skip.has(head.exec(line)?.[1])?'':line);
    try { prepareDirect('object',{program:subset});break; }
    catch(next) {error=next;}
  }
  return reported;
}

export function repairPacket(value,error) {
  const issue=error?.cause?.details?.[0];
  if(error?.cause?.code!=='INVALID_OBJECT_RECIPE' || !issue?.part || !/^\/program\/\d+$/.test(issue.path) ||
     !value || typeof value!=='object' || Object.keys(value).some(k=>!['name','program'].includes(k)))return;
  const first={content:JSON.stringify(value)};
  let lines;
  try { ({lines}=programSource(first)); } catch {return;}
  const ids=new Map();
  for(const [index,line] of lines.entries()) {
    if(!line.trim() || /^\s*(style|finish)\([\w-]+\)\s*$/.test(line))continue;
    const match=head.exec(line);
    if(!match || ids.has(match[1]) || line.length>512 ||
       /[<>$\x00-\x1f]|[/\\]{2}|https?:|=\s*build\s*\(/i.test(line))return;
    ids.set(match[1],index+1);
  }
  // Sorting dependencies and expanding a shorthand can shift the line
  // numbers reported by the compiler. Match unique IDs in the RAW answer.
  const row=ids.get(issue.part);
  if(!row)return;
  const checks=new Map(faults(lines));
  const reported=collectFaults(error,ids,lines);
  if(reported.size>8)return;
  const indices=[...reported.keys()];
  const names=[...ids.keys()].join(' ');
  const broken=[];
  const paired=[...ids].filter(([,n])=>/\|\s*pair\(\s*\)/.test(lines[n-1])).map(([k])=>k);
  const packet={names,...(paired.length?{paired}:{}),broken};
  for(const i of indices) {
    const line=lines[i-1];
    if(!head.test(line))continue;
    const hint=checks.get(i);
    broken.push([i,line,hint && !hint.includes('remove')?hint:reported.get(i)]);
    if(JSON.stringify(packet).length>3800)return;
  }
  const text=JSON.stringify(packet);
  if(!broken.length || resemblesSecret(text))return;
  const numbers=new Set(broken.map(r=>r[0]));
  const parts=broken.map(r=>head.exec(r[1])[1]);
  return {text,instructions,parts,apply(answer,edits) {
    const combined=mergeEdits(first,{content:JSON.stringify(answer)});
    const changes=[];
    for(const [n,line] of answer.edits) {
      const match=head.exec(line);
      if(!numbers.has(n) || !match || ids.get(match[1])!==n || line.length>512 || /=.*=/.test(line) ||
         /[/\\]{2}|https?:|=\s*build\s*\(/i.test(line))
        throw Error('La corrección cambia otra pieza o su nombre. Se conserva el programa original.');
      changes.push('Línea '+n+' · '+match[1]+' · corrección del modelo');
    }
    edits.push(...changes);
    return combined;
  }};
}

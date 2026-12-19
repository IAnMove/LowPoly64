// Make a local, opt-in proposal for a valid *subset* of a reply.
// Never infer missing positions or retarget references. Preserve the raw
// response for editing. No model calls, code, programs or assets here.
import { drawingProgram } from '../objects/free-drawing.js';
import { checkData } from '../objects/template-source.js';
import { resemblesSecret } from './direct-target.js';

const label=line=>line.trim().match(/^([a-zA-Z][\w-]{0,47})\*?\s/)?.[1];

// A repeated reversal of the two arguments is a frequent alternative
// notation. Require unambiguous counterexamples and a confirming joint,
// and leave the decision to the user even when all tests agree.
function reversedSizes(rows){
  const landmarks=new Set();
  const solids=new Map();
  let bad=0;
  for(const [i,row] of rows.entries()){
    const [main]=row.split('|');
    const words=main.trim().split(/\s+/);
    const [id,pigment,op,position,size]=words;
    if(['path','ribbon','Y','Z','B'].includes(op)){
      for(const knot of words.slice(3))landmarks.add(knot.split(',').slice(0,3).join(','));
    }
    if(!['ball','box','cyl','cone','ring'].includes(op))continue;
    if(words.length!==5||![position,size].every(p=>/^[+\d,.-]+$/.test(p)&&p.split(',').length===3))return;
    if(position.split(',').some(s=>!(Number(s)>=1)))return;
    if(size.split(',').some(s=>Number(s)<0))bad++;
    solids.set(i,{id,pigment,op,position,size,tail:row.slice(main.trimEnd().length)});
  }
  if(bad<2||![...solids.values()].some(p=>landmarks.has(p.size)))return;
  return rows.map((row,i)=>{
    const part=solids.get(i);
    if(!part)return row;
    const {id,pigment,op,position,size,tail}=part;
    return [id,pigment,op,size,position].join(' ')+tail;
  });
}

function problemRow(error){
  if(error?.code!=='INVALID_DRAWING')return;
  const index=error.path?.match(/^\/draw\/(\d+)$/)?.[1];
  if(index!==undefined)return Number(index);
}

function propose(input,error,source){
  if(problemRow(error)===undefined)return;
  checkData(input);
  const rows=input.draw;
  if(!Array.isArray(rows)||!rows.length||rows.length>96||resemblesSecret(JSON.stringify(input))||
     rows.some(line=>typeof line!=='string'||line.length>512||!label(line)||!/^[\w#*:,|@.+ \t-]+$/.test(line)))return;
  const protectedRows=new Map((source?.draw??[]).map(line=>[label(line),line]));
  const names=new Set(rows.map(label));
  if(names.size!==rows.length||[...protectedRows.keys()].some(id=>!names.has(id)))return;
  let draw=rows.slice();
  const notes=[],absent=[];
  // Only for a fresh drawing. Reversing an edited subset could damage
  // correct dimensions in the already accepted base.
  const reverse=source?undefined:reversedSizes(draw);
  if(reverse){
    try{
      drawingProgram({...input,draw:reverse});
      const ids=rows.filter((row,i)=>row!==reverse[i]).map(label);
      return {input:{...input,draw:reverse},notes:['Intercambiar centro y tamaño en '+ids.join(', ')],absent};
    }catch{ /* Try isolating the invalid rows without reinterpreting numbers. */ }
  }
  for(let step=0;step<6;step++){
    const i=problemRow(error);
    if(i===undefined||!draw[i])return;
    const id=label(draw[i]),base=protectedRows.get(id);
    const fields=draw[i].split('|');
    const k=error.paintIndex;
    const mark=Number.isInteger(k)?fields[k+1]?.trim().match(/^(ink|oval|border|fill)\s+(?:#[a-fA-F0-9]{6}|[\w-]+)(?:\s+[-+\d,.\s]+)?$/):null;
    if(mark){
      notes.push('Quitar '+mark[1]+' '+(k+1)+' de '+id);
      fields.splice(k+1,1);
      draw[i]=fields.join('|').trimEnd();
    }else if(base){
      if(base===draw[i])return;
      notes.push('Conservar '+id+' del boceto');
      draw[i]=base;
    }else{
      if(draw.length<=3||absent.length+1>rows.length/4)return;
      absent.push(id);
      draw.splice(i,1);
    }
    try{
      const partial={...input,draw};
      drawingProgram(partial);
      if(source&&draw.length===source.draw.length&&draw.every(line=>protectedRows.get(label(line))===line))return;
      if(absent.length)notes.push('Omitir '+absent.join(', '));
      return {input:partial,notes,absent};
    }catch(next){error=next;}
  }
}

// The complete proposal has to go through the ordinary compiler and
// protection checks on acceptance. Failure never replaces a good scene.
export function recoverDrawing(input,error,source){
  try{return propose(input,error,source);}catch{return;}
}

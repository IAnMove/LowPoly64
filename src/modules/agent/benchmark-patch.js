// Replay the same bounded line replacements in the editor and the Node benchmark.
import { readDirectJSON } from './direct-json.js';
import { resemblesSecret } from './direct-target.js';

export function programSource(result) {
  if(result.error || !result.content)throw Error('El primer intento no contiene un programa.');
  const {value}=readDirectJSON(result.content);
  const lines=Array.isArray(value.program)?value.program:typeof value.program==='string'?value.program.split(/\r?\n/):[];
  if(!lines.length || lines.length>100 || !lines.every(line=>typeof line==='string' && !/[\n\r]/.test(line)) ||
     lines.join('\n').length>16000 || resemblesSecret(JSON.stringify(value)))
    throw Error('Se necesita un programa de taller completo.');
  return {value,lines};
}

export function mergeEdits(first,reply) {
  const {lines,value}=programSource(first);
  if(reply.error||!reply.content)throw Error('No llegó una corrección completa.');
  const patch=readDirectJSON(reply.content).value;
  if(!patch || Array.isArray(patch) || Object.keys(patch).length!==1 || !Array.isArray(patch.edits) ||
     !patch.edits.length || patch.edits.length>8)throw Error('La corrección no contiene de uno a ocho cambios.');
  const next=lines.slice(),seen=new Set();
  for(const pair of patch.edits) {
    if(!Array.isArray(pair)||pair.length!==2)throw Error('Cambio de línea incompleto.');
    const [i,text]=pair;
    if(!Number.isInteger(i)||i<1||i>lines.length||seen.has(i)||typeof text!=='string'||
       text.length>768||/[\x00-\x1f<>]/.test(text)||resemblesSecret(text))
      throw Error('Cambio fuera de límites o duplicado.');
    seen.add(i);
    next[i-1]=text;
  }
  if(next.every((s,i)=>s===lines[i]))throw Error('No ha cambiado el programa.');
  return {...value,program:next};
}

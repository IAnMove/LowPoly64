import { readDirectJSON } from '../../src/modules/agent/direct-json.js';
import { prepareDirect } from '../../src/modules/agent/deepseek-plan.js';
import { initialFinish, withShot } from '../../src/modules/agent/direct-appearance.js';
import { requestedShot } from '../../src/modules/agent/art-direction.js';
import { resemblesSecret } from '../../src/modules/agent/direct-target.js';
import { buildObjectGLB } from '../../src/modules/objects/object-glb.js';
import { compileWorkshop } from '../../src/modules/objects/workshop.js';

export function evaluate(item, result) {
  const edits=[];
  if (result.error || !result.content) return {ok:false, edits, problem:result.error||'EMPTY'};
  let step='JSON', rawJSON=false, rawProgram=null;
  try {
    try { JSON.parse(result.content); rawJSON=true; } catch { /* measure format before local fixes */ }
    const {value,adjusted}=readDirectJSON(result.content,{describe:true});
    if(resemblesSecret(JSON.stringify(value))) return {ok:false,edits,problem:'PRIVATE_OUTPUT'};
    for(const id of adjusted??[]) edits.push('JSON · '+id);
    step='PLAN';
    if(value?.program) {
      try {
        compileWorkshop(Array.isArray(value.program)?value.program.join('\n'):value.program);
        rawProgram=true;
      } catch {rawProgram=false;}
    }
    const plan=prepareDirect(item.profile,value,edits,{free:item.free===true,art:item.art,technique:item.technique});
    if((item.profile==='object'||item.body==='parts'||item.free===true) !== Boolean(plan.design)) throw Error('El formato no corresponde a este reto.');
    const styled=initialFinish(plan,{brief:item.brief,override:item.art});
    const rendered=item.body==='portrait'?withShot(styled,requestedShot(item.brief)):styled;
    const record={ok:true,rawJSON,rawProgram,edits,plan:rendered};
    if(rendered.design){
      step='GLB';
      const out=buildObjectGLB(rendered.design,{game:['ps2plus','ps3'].includes(item.art)});
      if(!out.ok) throw Error(out.issues[0]?.suggestion??'No se pudo exportar');
      record.stats=out.stats;
      record.warnings=[...new Set(out.issues.filter(row=>row.severity==='warning').map(row=>row.code))];
      record.glb=out.glb;
    }
    return record;
  }catch(error) {
    return {ok:false,rawJSON,rawProgram,edits,problem:step==='JSON'?'JSON':step+' · '+String(error.message).slice(0,280)};
  }
}

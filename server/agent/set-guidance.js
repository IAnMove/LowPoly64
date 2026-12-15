import { itemConflicts, retroSchemas } from '../../src/modules/retro/contract.js';
import { heroRow } from '../../src/modules/retro/hero.js';
import { watchTarget } from '../../src/modules/retro/watch-targets.js';
import { swingPivots } from '../../src/modules/retro/assembly.js';

const fields=retroSchemas.compose_set.properties.items.items.properties;
const materials=new Set(fields.material.enum);
const patterns=new Set(fields.finish.properties.pattern.enum);
const kinds=new Set(fields.kind.enum);
const outfits=retroSchemas.compose_set.properties.actors.items.properties.outfit.enum;

// A finish name may actually belong to the material field. Suggest the
// exact edit but keep the author's original choice until a second call.
function printIssue(row,i){
  const value=row.finish?.pattern;
  if(typeof value!=='string'||value.length>40||patterns.has(value))return;
  const path='/items/'+i+'/finish/pattern';
  const base=value.toLowerCase();
  const match=[base,base.replace(/s$/,'')].find(k=>patterns.has(k));
  if(match)return {path,keyword:'enum',message:'Use the exact pattern name.',changes:{[path]:match}};
  if(materials.has(base)&&(!row.material||row.material===base))
    return {path,keyword:'enum',message:'This is a material. Keep the other finish fields.',
      changes:{[path]:null,['/items/'+i+'/material']:base}};
}

function watchIssues(plan,rows){
  if(!Array.isArray(plan.watch)||plan.watch.length>3)return [];
  const invalid=[];
  for(const [index,ref] of plan.watch.entries()){
    if(typeof ref!=='string'||ref.length>245||watchTarget(plan,ref))continue;
    invalid.push(index);
  }
  if(!invalid.length)return [];
  const actors=Array.isArray(plan.actors)?plan.actors.slice(0,16).map((_,i)=>'@'+i):[];
  const possible=[
    ...rows.filter(r=>!r.def&&r.kind==='copy').map(r=>r.label||r.of),
    ...actors,...swingPivots(rows,true),
  ];
  const allowed=[...new Set(possible)].filter(ref=>typeof ref==='string'&&ref.length<=72&&
    !/[<>\x00-\x1f]/.test(ref)&&watchTarget(plan,ref)).slice(0,12);
  return [{keyword:'watch',path:'/watch',indices:invalid,allowed,
    message:'Unknown watch references. Keep the requested subject. Append missing parts and their placement with /items/- or label an existing item. For a typo use an existing name from allowed.'}];
}

// Called on a rejected draft. It may still have syntax errors. Only read
// bounded, well-formed rows and don't synthesize any geometry or labels.
export function draftFieldIssues(plan,rows){
  const targets={items:rows,actors:Array.isArray(plan.actors)?plan.actors:[],watch:plan.watch};
  const issues=watchIssues(targets,rows);
  if((typeof plan.hero==='string'||Number.isInteger(plan.hero))&&!heroRow(rows,plan.hero)){
    issues.push({keyword:'hero',path:'/hero',
      message:'The hero does not identify a placed item. If missing, include its geometry using /items/- before committing. A hero is an item label or its row index, never an actor or a def.'});
  }
  for(const [index,person] of targets.actors.slice(0,16).entries()){
    const pick=person?.outfit;
    if(typeof pick!=='string'||pick.length>40||outfits.includes(pick))continue;
    const name=outfits.find(n=>n.toLowerCase().replace(/s$/,'')===pick.toLowerCase().replace(/s$/,''));
    if(!name)continue;
    const path='/actors/'+index+'/outfit';
    issues.push({path,keyword:'enum',message:'Use the exact outfit name.',changes:{[path]:name}});
  }
  for(const [index,row] of rows.entries()){
    if(!kinds.has(row.kind))continue;
    const hint=printIssue(row,index);
    if(hint)issues.push(hint);
    issues.push(...itemConflicts(row,index));
    if(issues.length>=16)return issues.slice(0,16);
  }
  return issues;
}

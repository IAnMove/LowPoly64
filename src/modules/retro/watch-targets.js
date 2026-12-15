import { targetPath } from './assembly.js';
import { heroRow } from './hero.js';

// A focus always names one placement. Definitions may be used many times,
// so "boat/lantern" means the lantern on this boat only.
export function watchTarget(plan,ref){
  if(typeof ref==='string'&&/^@(0|[1-9]\d?)$/.test(ref)){
    const index=Number(ref.slice(1)),actor=plan.actors?.[index];
    if(actor&&(actor.repeat??1)===1)return {ref,actor,path:'/actors/'+index,rows:[actor]};
    return;
  }
  let rows=typeof ref==='string'?targetPath(plan.items,ref):null;
  if(!rows){
    const row=heroRow(plan.items,ref);
    if(!row||(row.repeat??1)!==1)return;
    rows=[row];
  }
  return {ref,rows,path:'/items/'+plan.items.indexOf(rows[0]),detail:rows.length>1};
}

export function checkWatch(plan) {
  const claimed=new Set();
  for(const [i,ref] of (plan.watch??[]).entries()){
    const target=watchTarget(plan,ref);
    if(!target)return '/watch/'+i+' must identify one placed label, a path like label/detail, or @0 for the first actor. Do not select repeats.';
    const key=target.actor?target.path:target.rows.map(row=>plan.items.indexOf(row)).join('/');
    if(claimed.has(key))return 'Watch distinct subjects only.';
    claimed.add(key);
  }
}

// For manual inspection of an older plan, only suggest named assemblies
// and principal actors. The user can pick any individual object instead.
export function defaultWatch(plan){
  if(plan.watch?.length)return [...plan.watch];
  const refs=[];
  if(plan.hero!=null&&watchTarget(plan,plan.hero))refs.push(plan.hero);
  else{
    const placed=row=>row?.kind==='copy'&&!row.def&&!(row.repeat>1);
    const labelled=plan.items?.findIndex(row=>placed(row)&&row.label);
    const index=labelled>=0?labelled:plan.items?.findIndex(placed);
    if(index>=0)refs.push(index);
  }
  if(watchTarget(plan,'@0'))refs.push('@0');
  if(!refs.length){
    const index=plan.items?.findIndex(row=>!row.def&&!(row.repeat>1)&&row.kind!=='room');
    if(index>=0)refs.push(index);
  }
  return refs;
}

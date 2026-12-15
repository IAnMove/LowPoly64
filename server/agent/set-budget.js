import { assemblyCost, assemblyLimit } from '../../src/modules/retro/assembly.js';

const count=(n,max)=>n==null||Number.isInteger(n)&&n>=1&&n<=max;
const safeName=n=>n==null||typeof n==='string'&&n.length<=40;

// Shape validation and the expansion budget can fail at once. Count on
// a small projection of the untrusted input. Never clone or expand meshes,
// change the draft, trim a named assembly or drop a person to make it fit.
function projection(input){
  const {items,actors=[]}=input;
  if(!Array.isArray(items)||items.length>80||!Array.isArray(actors)||actors.length>16)return;
  const plan={items:[],actors:[]};
  for(const row of items){
    if(!row||typeof row.kind!=='string'||!safeName(row.def)||!safeName(row.of)||
       !count(row.repeat,24)||!count(row.spokes,24))return;
    const {def,of,kind,repeat,spokes,standoff,fill}=row;
    const piece={def,of,kind,repeat,spokes,material:row.material==='glass'?'glass':undefined,standoff:!!standoff,trim:!!row.trim,
      panel:!!row.panel,handle:row.handle?.side==='both'?{side:'both'}:!!row.handle};
    if(fill!=null){
      if(!['box','counter','table'].includes(kind)||typeof fill.of!=='string'||!safeName(fill.of)||
        !count(fill.cols,12)||!count(fill.rows,12)||!count(fill.layers,6))return;
      piece.fill={of:fill.of,cols:fill.cols,rows:fill.rows,layers:fill.layers};
    }
    plan.items.push(piece);
  }
  for(const actor of actors){
    if(!actor||!count(actor.repeat,12))return;
    const list=actor.attach??[];
    if(!Array.isArray(list)||list.length>4||list.some(a=>!a||!safeName(a.of)))return;
    plan.actors.push({repeat:actor.repeat,attach:list.map(a=>({of:a.of}))});
  }
  return plan;
}

function reductions(plan){
  const options=[];
  for(const [i,row] of plan.items.entries()){
    if(!row.fill)continue;
    for(const key of ['layers','rows','cols']){
      if(row.fill[key]>1)options.push({target:row.fill,key,path:'/items/'+i+'/fill/'+key});
    }
  }
  for(const [i,row] of plan.items.entries()){
    if(row.repeat>1)options.push({target:row,key:'repeat',path:'/items/'+i+'/repeat'});
  }
  return options;
}

export function expansionHint(input){
  const plan=projection(input);
  if(!plan)return;
  let n;
  try{n=assemblyCost(plan);}catch{return;} // missing, recursive or individually oversized part
  if(n<=assemblyLimit)return;
  const total=n,changes={},options=reductions(plan);
  // A validated dependency graph is acyclic. Changing a single control
  // is linear in its multiplicity, even when many copies reuse the part.
  for(let step=0;step<4&&n>assemblyLimit;step++){
    let best;
    for(const o of options){
      const value=o.target[o.key];
      if(value<=1)continue;
      o.target[o.key]=value-1;
      const unit=n-assemblyCost(plan);
      o.target[o.key]=value;
      if(unit<=0)continue;
      const reduction=Math.min(value-1,Math.ceil((n-assemblyLimit)/unit));
      const after=n-reduction*unit;
      const score=after>assemblyLimit?after:assemblyLimit-after;
      if(!best||score<best.score)best={...o,value:value-reduction,score};
    }
    if(!best)break;
    best.target[best.key]=best.value;
    changes[best.path]=best.value;
    n=assemblyCost(plan);
  }
  const message='Expanded pieces: '+total+'/'+assemblyLimit+' ('+(total-assemblyLimit)+' over). '+
    (n<=assemblyLimit?'Optional reduction to '+n+' with changes='+JSON.stringify(changes)+'.':'Reduce multiplicities or simplify repeated parts.');
  return {path:'/items',keyword:'expansion',total,limit:assemblyLimit,message,
    ...(n<=assemblyLimit?{changes,after:n}:{})};
}

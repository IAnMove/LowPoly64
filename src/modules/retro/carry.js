// What stands on a table follows the table. The relation is read from the
// plan itself, so it also works on saved projects, and the plan keeps plain
// coordinates that every other tool already understands.
import { bottom, sizeOf, supports } from '../agent/scene-rows.js';

const rad=Math.PI/180,round=v=>Math.round(v*1e4)/1e4;
const near=.03;
const local=(p,o)=>{const c=Math.cos((o.yaw??0)*rad),s=Math.sin((o.yaw??0)*rad),x=p.x-o.x,z=p.z-o.z;return [c*x-s*z,s*x+c*z];};
const world=([x,z],o)=>{const c=Math.cos((o.yaw??0)*rad),s=Math.sin((o.yaw??0)*rad);return [o.x+c*x+s*z,o.z-s*x+c*z];};
const placed=o=>o&&typeof o==='object'&&!o.def&&!(o.repeat>1)&&!o.scatter&&!o.around&&Number.isFinite(o.x)&&Number.isFinite(o.z);
// A pair of candles is a child too. A ring or a scattered crop is not.
const single=o=>placed(o)||placed(o&&{...o,repeat:1});
const dims=(o,rim)=>{try{return sizeOf(o,rim);}catch{return undefined;}};

// The boxes of a reusable assembly, in its own frame.
function pieces(plan,name){
  return plan.items.flatMap(o=>{
    if(o?.def!==name||!['box','cylinder','table','counter','slab','shelf'].includes(o.kind)||o.around||o.scatter||o.pitch||o.roll||Math.abs((o.yaw??0)%180)>1)return [];
    const size=dims(o),step=o.step??[0,0,0];
    if(!size||![o.x,o.z].every(Number.isFinite))return [];
    return Array.from({length:o.repeat??1},(_,k)=>({x:o.x+step[0]*k,z:o.z+step[2]*k,top:bottom(o)+step[1]*k+size[1],size}));
  });
}
// The surfaces on which another row can rest: one for a plain support, and
// one per board for a table or a bookcase that the model assembled itself.
function boards(plan,o){
  if(!placed(o)||o.pitch||o.roll||o.mirror)return [];
  if(o.kind==='copy'){
    const s=o.scale??1;
    return pieces(plan,o.of).map(p=>({x:p.x*s,z:p.z*s,top:(o.y??0)+p.top*s,w:p.size[0]*s,d:p.size[2]*s}));
  }
  const size=supports.has(o.kind)&&dims(o,true);
  return size?[{x:0,z:0,top:bottom(o)+size[1],w:size[0],d:size[2]}]:[];
}
// Copies keep their measures, so only their place and scale can change.
const extent=(o,rim)=>o.kind==='copy'?[1,1,1].map(v=>v*(o.scale??1)):dims(o,rim);

// Returns [child key, child row, support row, how] for a plain JSON plan.
export function relations(plan){
  const items=Array.isArray(plan.items)?plan.items:[],links=[];
  const carriers=items.map((o,i)=>({o,i,boards:boards(plan,o)})).filter(c=>c.boards.length);
  items.forEach((o,i)=>{
    if(!single(o)||o.y==null)return;
    // The origin of a copy is its base.
    const base=o.kind==='copy'?o.y:dims(o)&&bottom(o);
    if(!Number.isFinite(base))return;
    let best;
    for(const c of carriers){
      if(c.i===i||o.kind==='copy'&&c.o.kind==='copy'&&c.o.of===o.of)continue;
      const [x,z]=local(o,c.o);
      for(const b of c.boards)if(Math.abs(x-b.x)<=b.w/2+near&&Math.abs(z-b.z)<=b.d/2+near&&Math.abs(base-b.top)<=near&&(!best||b.top>best.top))best={top:b.top,c};
    }
    if(best)links.push(['items',i,best.c.i,'top']);
  });
  // Chairs and diners belong to the nearest table within reach.
  const tables=carriers.filter(c=>c.o.kind==='table');
  const seats=[...items.map((o,i)=>['items',i,o]).filter(([,,o])=>o?.kind==='chair'),
    ...(plan.actors??[]).map((o,i)=>['actors',i,o]).filter(([,,o])=>['sit','eat'].includes(o?.pose))];
  for(const [list,i,o] of seats){
    if(!placed(o))continue;
    const found=tables.map(c=>({c,d:Math.hypot(o.x-c.o.x,o.z-c.o.z)})).sort((a,b)=>a.d-b.d)[0];
    if(found&&found.d<1.9)links.push([list,i,found.c.i,'seat']);
  }
  return links;
}

const fields=['x','y','z','yaw'];
const same=(a,b,keys)=>keys.every(k=>JSON.stringify(a?.[k])===JSON.stringify(b?.[k]));

// before and after are two versions of one plan. Only rows that the person
// did not touch are carried, and only when their support really changed.
export function carryDependents(before,after){
  const moved=[];
  if(!before?.items||!after?.items||before.items.length!==after.items.length||
     before.items.some((o,i)=>o?.kind!==after.items[i]?.kind||o?.def!==after.items[i]?.def)||
     (before.actors??[]).length!==(after.actors??[]).length)return {plan:after,moved};
  const plan=structuredClone(after),links=relations(before),done=new Set();
  const follow=index=>{
    for(const [list,i,support,how] of links)if(support===index&&!done.has(list+i)){
      done.add(list+i);
      const old=before[list][i],row=plan[list][i],from=before.items[index],to=plan.items[index];
      if(!same(old,after[list][i],fields))continue;
      const a=extent(from,true),b=extent(to,true);
      if(!b||!placed(to))continue;
      const p=local(old,from),whole=from.kind==='copy',own=how==='top'&&dims(old)||[0,0,0];
      // Keep the relative place on a worktop that became wider or narrower.
      const q=p.map((v,k)=>{
        const s=k*2;
        if(how==='seat')return v+Math.sign(v)*(Math.abs(v)>a[s]/2?(b[s]-a[s])/2:0);
        if(whole)return v*b[0]/a[0];
        const free=n=>Math.max(1e-6,(n-own[s])/2);
        return Math.abs(v)<1e-6?0:v*Math.min(free(b[s])/free(a[s]),1e3);
      });
      [row.x,row.z]=world(q,to).map(round);
      const turn=(to.yaw??0)-(from.yaw??0);
      if(turn)row.yaw=round((((old.yaw??0)+turn+540)%360+360)%360-180);
      if(how==='top')row.y=round(whole?(to.y??0)+(old.y-(from.y??0))*b[1]/a[1]:old.y+bottom(to)+b[1]-bottom(from)-a[1]);
      moved.push({list,index:i,support:index});
      if(list==='items')follow(i);
    }
  };
  before.items.forEach((o,i)=>{if(!done.has('items'+i)&&!same(o,after.items[i],[...fields,'size','scale','radius','height','profile']))follow(i);});
  return {plan:moved.length?plan:after,moved};
}

// Moves one row of the plan in the horizontal plane, or turns it.
export function shiftRow(plan,id,{x=0,z=0,yaw=0}){
  const [list,index]=id.split('-'),next=structuredClone(plan),row=next[list]?.[index];
  if(!placed(row)||list==='paths')throw Error('Esta pieza no tiene una posición propia que mover.');
  const target=row.group?next.items.filter(o=>o.group===row.group&&placed(o)):[row];
  const centre={x:row.x,z:row.z,yaw:0};
  for(const o of target){
    const p=local(o,centre);[o.x,o.z]=world(p,{x:centre.x+x,z:centre.z+z,yaw}).map(round);
    if(yaw)o.yaw=round((((o.yaw??0)+yaw+540)%360+360)%360-180);
  }
  return next;
}

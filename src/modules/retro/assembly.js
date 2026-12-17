import { realmCost } from './realm-fields.js';
// Named rows are part definitions in local coordinates. Only the small
// instance list is sent over MCP; expansion happens in the editor.
export function partsByName(rows=[]){
  const defs=new Map();
  for(const row of rows){
    if(!row.def)continue;
    if(!defs.has(row.def))defs.set(row.def,[]);
    defs.get(row.def).push(row);
  }
  return defs;
}

// Match an existing top-level label verbatim first (old plans can contain
// '/'). Otherwise each segment names one child in one placed assembly.
// The lookup only compares strings; it never dereferences object keys.
export function targetPath(items=[],label){
  const exact=items.filter(row=>!row.def&&row.label===label);
  const unique=rows=>rows.length===1&&(rows[0].repeat??1)===1;
  if(exact.length)return unique(exact)?exact:undefined;
  const keys=label.split('/');
  if(keys.length<2||keys.length>6||keys.some(key=>!key))return;
  const path=[];
  let def;
  for(const key of keys){
    if(path.length&&path.at(-1).kind!=='copy')return;
    const match=items.filter(row=>row.def===def&&row.label===key);
    if(!unique(match))return;
    path.push(match[0]);
    def=match[0].of;
  }
  return path;
}

// A named solid can rotate about its own local origin. Beams are authored
// by two separate world points. Place one in a copy to define its pivot.
const rotorKinds=new Set(['copy','sweep','coil','loft','oak','patch','rock','cloth','crag','shard','column','box','cylinder','cone','sphere','ring','lathe','pipe','extrude']);

// The UI also reads incomplete JSON. Bound the traversal before validation
// and offer only unambiguous addresses that select exactly this instance.
export function swingPivots(items,slide=false){
  if(!Array.isArray(items)||items.length>80||items.some(r=>!r||typeof r!=='object'))return [];
  const paths=[];
  let budget=320;
  function collect(def,chain){
    if(chain.length>=6)return;
    for(const row of items){
      if(!(slide?row.kind:rotorKinds.has(row.kind))||row.def!==def||(row.kind==='copy'&&!row.of)||!row.label||typeof row.label!=='string')continue;
      if(--budget<0)return;
      const next=[...chain,row],label=next.map(r=>r.label).join('/');
      const actual=targetPath(items,label);
      if(actual?.length!==next.length||!next.every((r,i)=>actual[i]===r))continue;
      paths.push(label);
      if(row.kind==='copy')collect(row.of,next);
    }
  }
  collect(undefined,[]);
  return paths;
}

// A fixed branch stays in the original coordinate frame of this instance.
// Another placement of the definition, or a more deeply selected pivot,
// must not accidentally inherit this instance's motion.
export function followsPivot(path,link){
  return path.every((row,i)=>row===link[i])&&!link[path.length]?.fixed;
}

export function checkTargets(plan){
  if(plan.slide&&plan.swing)return 'Use either slide or swing in one clip.';
  if(plan.slide&&Math.hypot(...plan.slide.by)<.001)return 'slide.by needs a displacement of at least .001 m.';
  if(plan.swing||plan.slide){
    const chain=targetPath(plan.items,plan.slide?.part??plan.swing?.pivot);
    if(plan.slide?!chain:!rotorKinds.has(chain?.at(-1)?.kind))
      return plan.slide?'slide.part needs the unique label or path of one placed item.':
        'swing.pivot needs the unique label or path of a placed copy or solid.';
    const pivot=chain.at(-1);
    if(pivot.kind==='copy'&&!plan.items.some(row=>row.def===pivot.of&&!row.fixed))
      return 'The pivot needs a moving member. Remove fixed from at least one child.';
  }
  for(const a of plan.actors??[]){
    for(const [limb,goal] of Object.entries(a.targets??{})){
      if(typeof goal==='string' && !targetPath(plan.items,goal))
        return limb+' needs a unique placed label or copy/child path: '+goal;
    }
  }
}

// For carried assemblies with an explicit handle, the palm and the small
// loop must touch. Leave decoration, wheels and off-axis rings alone.
export function gripPoint(rows){
  const loops=rows.filter(o=>o.kind==='ring' && (o.repeat??1)===1 &&
    (o.radius??.5)<=.14 && Math.hypot(o.x,o.z,o.y??0)<.24);
  if(loops.length!==1)return;
  const loop=loops[0];
  if(!rows.some(o=>o!==loop && (o.y??0)<(loop.y??0)-.12))return;
  return [loop.x,loop.y??0,loop.z];
}

export const assemblyLimit=320;

export function assemblyCost(plan) {
  const defs=partsByName(plan.items);
  const stack=new Set(),memo=new Map();
  const primitiveCost=row=>{
    const modules=realmCost(row);
    if(modules)return modules;
    if(row.kind==='room'&&row.material==='glass')return 12;
    if(row.kind==='palm')return 5;
    if(row.spokes)return 2+row.spokes;
    if(row.kind==='roof'||row.kind==='crag'||row.kind==='tree'||row.kind==='patch'&&row.trim)return 2;
    if(row.standoff||row.kind==='column'&&row.trim)return 3;
    return 1+(row.handle?.side==='both'?2:row.handle?1:0)+(row.panel?1:0);
  };
  function sizeOfRow(row){
    if(row.kind==='copy')return size(row.of);
    if(!row.fill)return {cost:primitiveCost(row),depth:0};
    const {of,cols=1,rows=1,layers=1}=row.fill;
    const contents=size(of);
    return {cost:primitiveCost(row)+cols*rows*layers*contents.cost,depth:contents.depth};
  }
  function size(name) {
    if(memo.has(name))return memo.get(name);
    if(!defs.has(name))throw Error('Missing part definition: '+name);
    if(stack.has(name))throw Error('Circular part reference: '+name);
    if(stack.size>=5)throw Error('Use at most five levels of parts.');
    stack.add(name);
    let cost=1,depth=1;
    for(const row of defs.get(name)){
      const part=sizeOfRow(row);
      cost+=(row.repeat??1)*part.cost;
      depth=Math.max(depth,part.depth+1);
    }
    stack.delete(name);
    if(depth>5)throw Error('Use at most five levels of parts.');
    if(cost>assemblyLimit)throw Error('Part too complex: '+name);
    const value={cost,depth};
    memo.set(name,value);
    return value;
  }
  for(const name of defs.keys())size(name);
  let count=0;
  for(const row of plan.items??[]){
    if(row.def)continue;
    count+=(row.repeat??1)*sizeOfRow(row).cost;
  }
  for(const row of plan.actors??[]){
    let cost=1;
    for(const pin of row.attach??[])cost+=size(pin.of).cost;
    count+=(row.repeat??1)*cost;
  }
  return count;
}

export function checkAssembly(plan) {
  try{
    const count=assemblyCost(plan);
    if(count>assemblyLimit)return 'Use at most '+assemblyLimit+' pieces after expanding copies. Current count: '+count+'.';
  }catch(error){return error.message;}
}

// A repeat can follow a vector, encircle a point with rotating local axes,
// or scatter reproducibly. Beam endpoints transform with their origin.
export function instance(row,i,rng){
  const spec={...row},count=row.repeat??1;
  let c=1,s=0;
  if(row.step){
    spec.x+=i*row.step[0];
    spec.z+=i*row.step.at(-1);
    if(row.step.length===3)spec.y=(row.y??0)+i*row.step[1];
  }
  if(row.around){
    const [x,z]=row.around,angle=i*2*Math.PI/count;
    c=Math.cos(angle);s=Math.sin(angle);
    spec.x=x+(row.x-x)*c+(row.z-z)*s;
    spec.z=z+(row.z-z)*c-(row.x-x)*s;
    spec.yaw=(row.yaw??0)+360*i/count;
  }
  if(row.scatter&&count>1){
    const angle=i*2.39996+rng()*.51, radius=Math.sqrt((i+.35)/count)*row.scatter;
    spec.x+=Math.cos(angle)*radius;spec.z+=Math.sin(angle)*radius;
    spec.yaw??=rng()*360-180;
    spec.scale=(row.scale??1)*(.87+rng()*.23);
  }
  if(row.standoff&&row.around){
    const [x,y,z]=row.standoff;
    spec.standoff=[c*x+s*z,y,c*z-s*x];
  }
  if(row.end){
    const dx=row.end[0]-row.x,dz=row.end[2]-row.z;
    spec.end=[spec.x+c*dx+s*dz,row.end[1]+(spec.y??0)-(row.y??0),spec.z+c*dz-s*dx];
  }
  return spec;
}

// Keep nested dependencies when isolating a single instance or actor.
export function dependencies(rows,roots){
  const defs=partsByName(rows),needed=new Set();
  function add(name){
    if(!name||needed.has(name))return;
    needed.add(name);
    for(const part of defs.get(name)??[]){add(part.of);add(part.fill?.of);}
  }
  for(const row of roots){
    add(row.of);
    add(row.fill?.of);
    for(const pin of row.attach??[])add(pin.of);
  }
  return rows.filter(o=>needed.has(o.def));
}

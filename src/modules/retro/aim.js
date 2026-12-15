// Three values specify an eye without an aim. Prefer the people acting
// on a prop to background extras. Otherwise use the visible placements.
// This is computed from a plan, so validation, framing and orbit previews
// can agree before a renderer has been created.
export function completeCamera(plan){
  const eye=plan.camera;
  if(eye?.length!==3)return eye;
  const actors=plan.actors??[];
  const working=actors.filter(a=>Object.keys(a.targets??{}).length);
  let points=(working.length?working:actors).map(a=>[
    a.x,(a.y??0)+(a.scale??1)*(['sit','eat'].includes(a.pose) ? .76 : .96),a.z,
  ]);
  // A three-number eye can otherwise frame a single bystander and crop
  // the moving subject. Leave explicit six-coordinate shots unchanged.
  if(plan.world&&points.length&&!working.length){
    const label=plan.slide?.part??plan.swing?.pivot;
    const subjects=label&&plan.items?.filter(r=>r.label===label&&!r.def&&!(r.repeat>1));
    if(subjects?.length===1){
      const o=subjects[0];
      const by=plan.slide?.by??[0,0,0];
      const y=o.y??(['box','cylinder','sphere'].includes(o.kind)?(o.size?.[1]??1)*(o.scale??1)/2:0);
      points.push([o.x+by[0]*.5,y+by[1]*.5,o.z+by[2]*.5]);
    }
  }
  if(!points.length){
    const items=(plan.items??[]).filter(o=>!o.def);
    const subject=items.filter(o=>o.kind!=='room');
    points=(subject.length?subject:items).map(o=>[o.x,o.y??(o.size?.[1]??1)*(o.scale??1)/2,o.z]);
  }
  if(!points.length)points=(plan.paths??[]).flatMap(p=>p.points.map(([x,z])=>[x,0,z]));
  if(!points.length)points=[[0,0,0]];
  return [...eye,...[0,1,2].map(i=>{
    const values=points.map(p=>p[i]);
    return (Math.min(...values)+Math.max(...values))/2;
  })];
}

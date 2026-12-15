import { validateToolArguments } from '../agent/tool-validation.js';
import { lighting, setCamera } from './build.js';
import { heroRow } from './hero.js';
import { resolveSet } from './layout.js';
import { createSet } from './set.js';
import { defaultWatch, watchTarget } from './watch-targets.js';
import { watchGeometry } from './watch-meter.js';
import { searchView } from './watch-search.js';

function outdoor(plan){
  return !!plan.world?.horizon&&plan.world.horizon!=='none'&&plan.ground!=='none'&&
    !plan.items?.some(row=>!row.def&&row.kind==='room')&&
    !(['tile','wood'].includes(plan.ground)&&plan.paths?.filter(p=>p.kind==='wall').length>=2);
}

function discard(groups){
  for(const g of groups)g.traverse(mesh=>{
    if(!mesh.isMesh)return;
    mesh.geometry.dispose();
    for(const material of [mesh.material].flat())material?.dispose();
  });
}

// This uses the same resolved rows, mesh builders and pivots as the editor.
// No texture, renderer, scene session or provider is needed for silhouettes.
export function prepareView(input,{aspect=1,refs}={}){
  const args=validateToolArguments('compose_set',input);
  const {plan,adjustments}=resolveSet(args);
  const selected=refs??defaultWatch(args);
  if(!Array.isArray(selected)||!selected.length||selected.length>3)return {status:'no-subject'};
  const subjects=selected.map(ref=>watchTarget(plan,ref));
  if(subjects.some(t=>!t))return {status:'no-subject'};
  const ratio=Number.isFinite(aspect)?Math.min(2.4,Math.max(.45,aspect)):1;
  const cast={row:heroRow(plan.items,plan.hero),rows:new Map()};
  const palette=Object.assign(()=>null,{era:plan.era,world:plan.world,geometryOnly:true});
  const groups=createSet(palette,plan,lighting(plan.light??(plan.ground==='snow'?'snow':'day')),[],adjustments,cast);
  try{
    const camera=setCamera(plan,groups,cast,ratio);
    const model=watchGeometry(groups,cast.rows,plan,subjects);
    return model?{model,camera,ratio,refs:selected,outdoors:outdoor(plan)}:{status:'unmeasured'};
  }finally{discard(groups);}
}

function sameArray(a,b){
  if(a===b)return true;
  if(!a||!b||a.length!==b.length)return false;
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
  return true;
}

function sameGeometry(before,after){
  return before.length===after.length&&before.every((a,i)=>{
    const b=after[i];
    return a.mask===b.mask&&a.path===b.path&&a.root===b.root&&
      a.meshes.length===b.meshes.length&&a.meshes.every((mesh,j)=>{
        const other=b.meshes[j];
        return sameArray(mesh.positions,other.positions)&&sameArray(mesh.indices,other.indices);
      });
  });
}

// Several existing builders use the camera to place details. A lamp can
// move to expose a sign, for example. Reject a proposal if replay would
// change any of the measured triangles or override the explicit camera.
export function finishView(args,result,scene){
  if(!result)return {status:'unmeasured'};
  if(result.proposal){
    const {position,target,fov}=result.proposal.camera;
    const raw=[...position,...target];
    const next={...args,camera:raw,fov};
    delete next.hero;
    const check=prepareView(next,{refs:scene.refs,aspect:scene.ratio});
    if(check.status||check.camera.fov!==fov||!sameArray(check.camera.position,position)||
      !sameArray(check.camera.target,target)||!sameGeometry(scene.model.geometry,check.model.geometry)){
      delete result.proposal;
      result.locked='layout';
    }else result.changes={'/camera':raw,'/fov':fov,...(args.hero!=null?{'/hero':null}:{})};
  }
  return {status:'measured',...result};
}

export function reviewSetView(input,{aspect=1,refs,search=true,budget}={}){
  const scene=prepareView(input,{refs,aspect});
  if(scene.status)return scene;
  const {model,camera,ratio,outdoors}=scene;
  return finishView(input,searchView(model,camera,ratio,outdoors,{budget,search}),scene);
}

import { buildSkinGLB } from './object-skin.js';
import { figure } from './figure-plan.js';
import { buildRetroMesh } from './retro-mesh.js';
import { texelReader } from './texel-reader.js';

// The same three jobs run in a worker or, when a host refuses workers, here.
export function skinTask({kind,input,options}){
  if(kind==='mesh'){
    const {tris,texels,name}=input;
    const {glb,stats}=buildRetroMesh({tris,name,color:texelReader(texels)},options);
    return {ok:true,bytes:glb,stats};
  }
  const {joints:known,...look}=options;let design=input,joints=known,repairs;
  if(kind==='figure'){
    const built=figure(input,{repair:true});
    if(!built.ok)return {ok:false,issues:built.issues};
    ({design,joints,repairs}=built);
  }
  const built=buildSkinGLB(design,{...look,...(joints?{joints}:{})});
  if(!built.ok)return {ok:false,issues:built.issues};
  return {ok:true,bytes:built.glb,stats:built.stats,skin:built.skin,sheet:built.sheet(512),design,joints,...(repairs?.length?{repairs}:{})};
}
export { texelReader };

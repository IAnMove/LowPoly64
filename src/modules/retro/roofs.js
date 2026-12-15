import { sections } from './landforms.js';
import { primitiveSize } from './solid-fields.js';

// A roof is a closed volume, built at the base edge. The long edge of
// the seam is duplicated for the map. All variants keep the full height.
const profiles={
  spire:[[0,.96],[.033,1],[.073,1],[.091,.926],[.13,.91],
    [.22,.74],[.51,.44],[.87,.085],[.89,.086],[.92,.068],[1,.009]],
  dome:[[0,.94],[.037,1],[.078,1],[.099,.94],[.2,.96],[.36,.911],
    [.54,.76],[.712,.51],[.83,.24],[.943,.088],[1,.018]],
  hip:[[0,.97],[.053,1],[.089,1],[.115,.924],[.96,.118],[1,.097]],
};

export function roofMesh(kind,[w,h,d],low,edge=false){
  const profile=profiles[kind],hip=kind==='hip';
  const levels=edge?[[.031,1.008],[.079,1.008]]:profile;
  const n=hip?4:low?12:20;
  const mesh=sections(n,levels.length,(j,i,x,z)=>{
    const [y,r]=levels[j];
    if(hip){
      // A hip roof retains a short ridge along its longest dimension.
      const ridge=(d-w)/(Math.max(w,d))*(1-r);
      return [(x+z)*(r+Math.max(0,-ridge))*w*.5,y*h,(z-x)*(r+Math.max(0,ridge))*d*.5];
    }
    const rib=!(i%2)||edge||j<3?1:.945;
    return [x*r*w*.5*rib,y*h,z*r*d*.5*rib];
  });
  // Surface UV height follows the profile rather than its sample count.
  for(let j=0;j<levels.length;j++)for(let i=0;i<=n;i++)mesh.uvs[j*(n+1)+i][1]=levels[j][0];
  return mesh;
}
export function makeRoof(k,spec){
  const {color='#b23028',material,trim,roofShape:kind}=spec;
  const [w,h,d]=primitiveSize(spec);
  if(!kind||kind==='gable'){
    for(const s of [-1,1])k.box('Tejado',[s*w/4,h/2,0],[Math.hypot(w/2,h),.133,d],color,material??'stone',[0,0,-s*Math.atan2(h,w/2)]);
    return;
  }
  const low=k.map.era==='ps1';
  const mesh=edge=>roofMesh(kind,[w,h,d],low,edge);
  const title=kind==='hip'?'Faldones':kind==='dome'?'Cúpula':'Aguja';
  k.custom(title,[0,0,0],mesh(false),color,material??'shingles');
  if(trim)k.custom('Cornisa',[0,0,0],mesh(true),trim,'metal');
}

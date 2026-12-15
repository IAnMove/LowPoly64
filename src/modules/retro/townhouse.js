import { roofMesh } from './roofs.js';

// A footprint includes the cornice and the top of the roof. Window spacing
// follows the actual metres supplied by the caller, even on a narrow street.
function gable(w,h,d){
  return {
    vertices:[[-w/2,0,d/2],[w/2,0,d/2],[0,h,d/2],[-w/2,0,-d/2],[w/2,0,-d/2],[0,h,-d/2]],
    faces:[[0,1,2],[5,4,3],[2,5,3],[2,3,0],[1,4,5],[1,5,2],[3,4,1],[3,1,0]],
    uvs:[[0,0],[1,0],[.5,.5],[0,1],[1,1],[.5,1]],
  };
}

export function townhouse(k,spec,winter){
  const {color='#e5c4a0',trim='#97513c',roofShape:kind}=spec;
  const [w,h,d]=spec.size??[14,24,9];
  const crown=kind?Math.min(h*(kind==='spire'?.44:.25),Math.min(w,d)*(kind==='spire'?.94:.42)):0;
  const wall=h-crown;
  const columns=Math.max(1,Math.min(10,Math.round(w/1.82)));
  const floors=Math.max(1,Math.min(12,Math.round(wall/2.95)));
  const unit=wall/floors,belt=Math.min(.23,unit*.053);
  const surface=['facade',Math.ceil(columns/3),Math.ceil(floors/3),{facade:{floors,columns,trim}}];
  k.box('Fachada',[0,wall/2,0],[w*.958,wall,d*.936],color,surface);
  k.box('Zócalo',[0,belt,0],[w*.98,belt*2,d*.974],trim,'stone');
  k.box('Cornisa',[0,wall-belt/2,0],[w,belt,d],winter?'#edeaf4':trim,'stone');
  const door=Math.min(w*.38,unit*.45,1.6);
  const height=Math.min(2.36,unit*.76);
  const x=columns%2?0:-w/(2*columns);
  k.box('Portal',[x,height/2,d*.48],[door,height,d*.036],'#463037','timber');
  k.box('Dintel',[x,height,d*.473],[door*1.14,belt,d*.054],trim,'stone');
  if(crown){
    const geometry=kind==='gable'?gable(w,crown,d):roofMesh(kind,[w,crown,d],k.map.era==='ps1');
    k.custom('Cubierta',[0,wall,0],geometry,winter?'#f5f4fb':trim,winter?'snow':'shingles');
  }
}

// Use an explicit height to create a single stem with a lamp head. The
// previous twin-arm fixture is retained for unmodified, unsized lamps.
export function lantern(k,spec){
  const h=spec.size?.[1]??spec.height??3.2;
  const w=spec.size?.[0]??Math.min(1.2,h*.2);
  const d=spec.size?.[2]??w;
  const pole=spec.radius??Math.min(.075,Math.min(w,d)*.13);
  const cap=Math.min(h*.28,w*.94);
  const body=h-cap,ink=spec.trim??'#35404b';
  k.cylinder('Mástil',[0,body*.5,0],pole*.8,pole,body,ink,spec.material??'metal',null,8);
  k.cylinder('Pie',[0,body*.064,0],pole*1.38,pole*1.94,body*.128,ink,'metal',null,8);
  const band=(name,y,top,bottom,height,color,lit=false)=>{
    const part=k.cylinder(name,[0,body+y*cap,0],w*top,w*bottom,height*cap,color,null,null,8);
    part.scale=[1,1,d/w];
    if(lit)part.materialType='Basic';
  };
  band('Apoyo',.08,.38,.16,.16,ink);
  band('Luz',.46,.44,.33,.6,spec.color??'#ffe898',true);
  band('Sombrerete',.88,.085,.5,.24,ink);
}

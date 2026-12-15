import { Vector3 } from 'three';

// Batch the mullions and ribs as two editable meshes. The panes remain
// separate so their transparency survives both a scene save and GLB export.
const batch=()=>({vertices:[],faces:[],uvs:[]});
function pane(mesh,a,b,c,d){
  const n=mesh.vertices.length;
  mesh.vertices.push(a,b,c,d);
  mesh.uvs.push([0,0],[1,0],[1,1],[0,1]);
  mesh.faces.push([n,n+1,n+2],[n,n+2,n+3]);
}
function bar(mesh,a,b,r){
  const n=mesh.vertices.length;
  const dir=new Vector3(...b).sub(new Vector3(...a)).normalize();
  const axis=Math.abs(dir.y)>.99?new Vector3(1,0,0):new Vector3(0,1,0);
  const u=new Vector3().crossVectors(dir,axis).setLength(r);
  const v=new Vector3().crossVectors(dir,u);
  for(const [j,point] of [a,b].entries())for(const [i,[s,t]] of [[-1,-1],[1,-1],[1,1],[-1,1]].entries()){
    const q=new Vector3(...point).addScaledVector(u,s).addScaledVector(v,t);
    mesh.vertices.push(q.toArray());mesh.uvs.push([i%2,j]);
  }
  for(let i=0;i<4;i++){
    const p=n+i,q=n+(i+1)%4;
    mesh.faces.push([p,q,q+4],[p,q+4,p+4]);
  }
  mesh.faces.push([n,n+2,n+1],[n,n+3,n+2],[n+4,n+5,n+6],[n+4,n+6,n+7]);
}

export function glazedRoom(k,spec){
  const [width,height,depth]=spec.size??[8,3.2,7];
  const r=Math.min(.085,Math.min(width,height,depth)*.012);
  const w=width/2-r,d=depth/2-r,h=height-r;
  const rise=Math.min(h*.29,w*.57),wall=h-rise,base=Math.min(.64,wall*.128);
  const color=spec.color??'#b4e3e1',iron=spec.trim??spec.finish?.ink??'#37585e';
  const panes=batch(),ribs=batch(),grid=batch(),plinth=batch();
  const span=Math.min(12,Math.max(4,Math.round(width/3.5)*2));
  const bays=Math.min(10,Math.max(2,Math.round(depth/2.95)));
  const tiers=Math.min(6,Math.max(2,Math.round(wall/1.76)));
  const arch=Array.from({length:span+1},(_,i)=>{
    const x=2*i/span-1;
    return [w*x,wall+rise*Math.sqrt(1-x*x)];
  });
  const point=(i,z)=>[...arch[i],z];
  for(let j=0;j<=bays;j++){
    const z=d*(j*2/bays-1);
    for(let i=0;i<span;i++)bar(ribs,point(i,z),point(i+1,z),r);
    for(const s of [-1,1]){
      bar(ribs,[s*w,0,z],[s*w,wall,z],r);
      bar(grid,[s*w,wall*.79,z],[s*w*.76,wall,z],r*.57);
    }
    if(j%2===0||j===bays){
      bar(grid,[-w,wall,z],[w,wall,z],r*.58);
      bar(grid,[0,wall,z],[0,h,z],r*.45);
      for(const s of [-1,1])bar(grid,[s*w*.52,wall,z],[0,h,z],r*.41);
    }
  }
  for(let i=0;i<span;i++){
    pane(panes,point(i,-d),point(i,d),point(i+1,d),point(i+1,-d));
    if(i>0)bar(grid,point(i,-d),point(i,d),r*.48);
  }
  for(const s of [-1,1]){
    const z=s*d,x=s*w;
    pane(panes,[x,base,-d],[x,base,d],[x,wall,d],[x,wall,-d]);
    for(let i=0;i<span;i++){
      const left=[arch[i][0],base,z],right=[arch[i+1][0],base,z];
      pane(panes,left,right,point(i+1,z),point(i,z));
      if(i>0)bar(grid,left,point(i,z),r*.69);
    }
    // Both sides of the low solid wall are visible from outside.
    for(const ends of [[[-w,z],[w,z]],[[x,-d],[x,d]]]){
      const [[a,b],[c,e]]=ends;
      const at=(u,v,y)=>[u,y,v];
      for(const [u,v,p,q] of [[a,b,c,e],[c,e,a,b]])
        pane(plinth,at(u,v,0),at(p,q,0),at(p,q,base),at(u,v,base));
      for(let j=0;j<=tiers;j++){
        const y=base+(wall-base)*j/tiers;
        bar(grid,at(a,b,y),at(c,e,y),!j||j===tiers?r*.89:r*.45);
      }
    }
  }
  const add=(name,mesh,tint,material)=>k.custom(name,[0,0,0],mesh,tint,material);
  const glass=add('Vidrieras',panes,color,'rainGlass');
  glass.opacity=spec.opacity??.185;
  glass.materialType='Basic';
  add('Nervios',ribs,iron,'metal');
  add('Travesaños',grid,iron,'metal');
  add('Zócalo',plinth,spec.trim??'#736859','stone');
}

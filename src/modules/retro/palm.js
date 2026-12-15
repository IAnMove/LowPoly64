import { sections } from './landforms.js';
import { hex, mix, rgb } from './world-colors.js';

// The curved stem and both leaf layers fit a box in metres. Across a
// scatter, each crown has its own phase and branch lengths. No billboards.
export function palm(k,spec,rng){
  const [w,h,d]=spec.size??[3.8,5.6,3.8],low=k.map.era==='ps1';
  const bark=spec.trim??'#805537',color=spec.color??'#438455';
  const trunk=Math.min(w,d,h)*.039,hub=h*.765;
  const lean=(rng()-.5)*w*.36;
  const levels=low?10:17;
  const stem=sections(low?7:9,levels*2+1,(j,i,x,z)=>{
    const t=j/(levels*2),r=trunk*(.8+.28*(1-t)+.3*Math.pow(t,8))*(j%2?.82:1);
    return [x*r+lean*(1-t*t),hub*t,z*r];
  });
  k.custom('Estípite',[0,0,0],stem,bark,['timber',1,3]);
  const crown=[0,1].map(()=>({vertices:[],faces:[],uvs:[]}));
  const phase=rng()*Math.PI*2;
  for(let tier=0;tier<2;tier++){
    const leaves=tier?6:9;
    const {vertices,faces,uvs}=crown[tier];
    for(let i=0;i<leaves;i++){
      const a=phase+(i+tier*.34)*2*Math.PI/leaves;
      const x=Math.cos(a),z=Math.sin(a);
      const length=(tier?.78:1)*(.84+.16*rng());
      const drop=(tier?.14:.27)+.14*rng();
      const bend=tier?.49:.256;
      const n=low?14:20;
      const start=vertices.length;
      for(let j=0;j<=n;j++){
        const t=j/n,r=length*t;
        const y=hub+h*t*(bend-drop*t-bend*t*.45);
        const width=(.014+.22*Math.sin(Math.PI*t)**.7)*(j%2?.35:1)*(tier?.77:1);
        for(const side of [-1,0,1]){
          const u=side*width;
          vertices.push([x*r-z*u,y-Math.abs(u)*h*.19,z*r+x*u]);uvs.push([(side+1)*.5,t]);
        }
        if(!j)continue;
        for(const p of [start+3*(j-1),start+3*(j-1)+1])
          faces.push([p,p+1,p+4],[p,p+4,p+3]);
      }
    }
  }
  const all=crown.flatMap(o=>o.vertices);
  const extent=i=>Math.max(...all.map(v=>Math.abs(v[i])));
  const x=w/(2*extent(0)),z=d/(2*extent(2)),y=(h-hub)/(extent(1)-hub);
  for(const [i,mesh] of crown.entries()){
    for(const p of mesh.vertices){
      p[0]*=x;p[2]*=z;
      if(p[1]>hub)p[1]=hub+(p[1]-hub)*y;
    }
    // A separate underside avoids canceling the normals at shared vertices.
    const n=mesh.vertices.length;
    mesh.vertices.push(...mesh.vertices);mesh.uvs.push(...mesh.uvs);
    mesh.faces.push(...mesh.faces.map(([a,b,c])=>[a+n,c+n,b+n]));
    const shade=i?hex(mix(rgb(color),[210,226,122],.26)):color;
    k.custom(i?'Corona':'Palmas',[0,0,0],mesh,shade,'foliage');
  }
}

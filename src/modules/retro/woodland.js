import { Kit, random } from './kit.js';

// Continue large scattered woodland patches at the outer edge of the shot.
// Pack distant low-detail foliage into editable meshes, without allocating a
// separate material, draw call and scene-list entry for every branch.
export function distantTrees(plan,map) {
  const trees=plan.items?.filter(o=>!o.def && o.kind==='pine' && o.scatter)??[];
  if (trees.reduce((n,t)=>n+(t.repeat??1),0)<12 || !(plan.camera?.[1]>8)) return;
  const rng=random((plan.seed??0)+371);
  const x=plan.camera[3],z=plan.camera[5];
  const radius=Math.max(36,...trees.map(o=>Math.hypot(o.x-x,o.z-z)+o.scatter*.42));
  const b=new Kit('Linde del bosque',map);
  const colors=['#304943','#425956','#4e6864','#364747','#445551','#5e7274'];
  for(const color of colors){
    const vertices=[],faces=[],uvs=[];
    function tier(cx,y,cz,r,h) {
      const first=vertices.length;
      for(let j=0;j<7;j++){
        const a=j*Math.PI*2/7;
        vertices.push([cx+r*Math.sin(a),y+.32*rng(),cz+r*Math.cos(a)]);
        uvs.push([j/7,0]);
        faces.push([first+j,first+(j+1)%7,first+7]);
      }
      vertices.push([cx,y+h,cz]);
      uvs.push([.5,1]);
    }
    for(let i=0;i<64;i++){
      const a=i*.09817477+rng()*.16;
      const d=radius*(1.12+.114*Math.cos(5*a)+.37*rng());
      const px=x+d*Math.sin(a),pz=z+d*Math.cos(a);
      const h=6.2+rng()*8.5;
      for(let j=0;j<3;j++)tier(px,j*h*.241,pz,h*(.212-j*.046),h*.51);
    }
    b.custom('Arboleda',[0,0,0],{vertices,faces,uvs},color,'wool');
  }
  const group=b.build();
  group.userData.backdrop=true;
  return group;
}

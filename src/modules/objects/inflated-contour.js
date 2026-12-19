// Inflate a validated planar polygon into a double-sided cushion. The
// height field vanishes toward every edge, including the edges of holes.
// Refinement only splits existing triangles. No inset can cross itself
// at a tight turn and no new edge can span a concavity or fill a hole.
export function inflatedContour(outline,cap,loops,depth,tier){
  const points=outline.map(p=>[p.x,p.y]);
  const borders=[];
  let start=0;
  for(const loop of loops){
    for(let i=0;i<loop.length;i++)borders.push([start+i,start+(i+1)%loop.length]);
    start+=loop.length;
  }
  let faces=cap,edges=borders;
  const levels=points.length<=10?(tier?3:2):points.length<=24?2:1;
  for(let pass=0;pass<levels;pass++){
    const ids=new Map();
    function mid(a,b){
      const key=Math.min(a,b)*8192+Math.max(a,b);
      if(!ids.has(key)){
        ids.set(key,points.length);
        points.push([(points[a][0]+points[b][0])*.5,(points[a][1]+points[b][1])*.5]);
      }
      return ids.get(key);
    }
    faces=faces.flatMap(([a,b,c])=>{
      const i=mid(a,b),j=mid(b,c),k=mid(c,a);
      return [[a,i,k],[i,b,j],[k,j,c],[i,j,k]];
    });
    edges=edges.flatMap(([a,b])=>[[a,mid(a,b)],[mid(a,b),b]]);
  }

  // On a very acute tip all three vertices may sit on the boundary.
  // Place the centre in the same triangle to retain a domed tip.
  const border=new Set(edges.map(([i])=>i));
  faces=faces.flatMap(([a,b,c])=>{
    if(!border.has(a)||!border.has(b)||!border.has(c))return [[a,b,c]];
    const i=points.length;
    points.push([0,1].map(k=>(points[a][k]+points[b][k]+points[c][k])/3));
    return [[a,b,i],[b,c,i],[c,a,i]];
  });
  const distances=points.map(([x,y],i)=>{
    if(border.has(i))return 0;
    let d=Infinity;
    for(const [a,b] of borders){
      const [x0,y0]=points[a],u=points[b][0]-x0,v=points[b][1]-y0;
      const t=Math.max(0,Math.min(1,((x-x0)*u+(y-y0)*v)/(u*u+v*v)));
      const dx=x-x0-t*u,dy=y-y0-t*v;
      d=Math.min(d,dx*dx+dy*dy);
    }
    return Math.sqrt(d);
  });
  const extent=Math.max(...distances);
  const neighbors=points.map(()=>new Set());
  for(const [a,b,c] of faces){
    neighbors[a].add(b).add(c);neighbors[b].add(c).add(a);neighbors[c].add(a).add(b);
  }
  // Soften the medial-axis crease without moving any silhouette vertices.
  let height=distances.map(r=>{
    const f=r/extent;
    return f*(2-f);
  });
  for(let pass=0;pass<3;pass++)height=height.map((value,i)=>{
    if(!value)return 0;
    let total=0;
    for(const j of neighbors[i])total+=height[j];
    return .57*value+.43*total/neighbors[i].size;
  });
  const peak=Math.max(...height),n=points.length;
  const vertices=[1,-1].flatMap(sign=>points.map(([x,y],i)=>
    [x,y,sign*depth*.5*(.035+.965*Math.sqrt(height[i]/peak))]));
  const triangles=faces.flatMap(([a,b,c])=>[[a,b,c],[a+n,c+n,b+n]]);
  for(const [a,b] of edges)triangles.push([a,a+n,b],[b,a+n,b+n]);
  return {type:'custom',vertices,faces:triangles};
}

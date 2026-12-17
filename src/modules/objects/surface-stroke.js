// Author strokes in the visible XY plane of an earlier part. Project their
// centers onto real triangles and refine only where a chord would disappear
// inside a curved silhouette. No pictures, fonts or external assets.
export function strokePath(part, path, project, invalid) {
  const diameter=part.width;
  const out=[];
  const point=(uv,i)=>project({to:part.on,face:'front',align:uv,surface:true},path+'/points/'+i);
  const append=p=>out.push([...p.toArray(),diameter]);
  function follow(start,a,end,b,i,depth) {
    // Limit both work per segment and generated geometry. Leave at least
    // the sweep's minimum distance of .01 between successive centers.
    if (depth<3 && Math.hypot(a.x-b.x,a.y-b.y)>.0201) {
      const uv=start.map((n,j)=>(n+end[j])*.5);
      const mid=point(uv,i);
      if (Math.abs(mid.z-(a.z+b.z)*.5)>diameter*.15) {
        follow(start,a,uv,mid,i,depth+1);
        follow(uv,mid,end,b,i,depth+1);
        return;
      }
    }
    append(b);
  }
  let previous;
  for (const [i,uv] of part.points.entries()) {
    const current=point(uv,i);
    if (!i) append(current);
    else {
      if (current.distanceTo(previous)<.01)
        invalid(path+'/points/'+i,'Keep consecutive surface points at least 0.01 apart.');
      follow(part.points[i-1],previous,uv,current,i,0);
    }
    previous=current;
  }
  return out;
}

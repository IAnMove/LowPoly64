// Both the schema checker and the mesh builder work in the unscaled local
// coordinates of the part. Contact heights are fractions of its full height.
export function handleLayout(row,size){
  const {kind,profile}=row;
  const h=row.handle===true?{}:row.handle;
  const invalid=message=>({error:'Handle: '+message});
  if(!['lathe','box','cylinder'].includes(kind))return invalid('use a lathe, cylinder or box.');
  if(!h||typeof h!=='object'||Array.isArray(h))return invalid('use true or an object.');
  const {side='right',from=.22,to=.78}=h;
  const sides=side==='both'?['right','left']:[side];
  if(sides.some(s=>!['right','left','front','back'].includes(s)))return invalid('unknown side.');
  if(row.opening&&sides.includes(row.opening.side??'front'))return invalid('choose a face without an opening.');
  const turned=kind==='lathe',box=kind==='box';
  const [w,height,d]=size;
  if(turned&&profile.some((p,i)=>i&&p[1]<profile[i-1][1]))
    return invalid('provide an ascending outer profile. Use wall for the inside.');
  const bottom=turned?profile[0][1]:-height/2;
  const top=turned?profile.at(-1)[1]:height/2;
  const low=bottom+from*(top-bottom),high=bottom+to*(top-bottom);
  const span=high-low;
  if(![from,to,span].every(Number.isFinite)||from<.01||to>.99||span<.006)
    return invalid('use 0 < from < to < 1 and at least 6 mm between ends.');
  const lateral=side!=='back'&&side!=='front';
  const depth=(lateral?w:d)/2;
  const width=(lateral?d:w)/2;
  const curve=box?(row.bevel??(row.material==='leather'&&height<=Math.min(w,d)*.58?height*.38:0)):0;
  function outer(y){
    if(!turned)return depth;
    for(let i=1;i<profile.length;i++){
      const [r0,y0]=profile[i-1],[r,y1]=profile[i];
      if(y0<=y&&y<=y1&&y1>y0)return r0+(r-r0)*(y-y0)/(y1-y0);
    }
  }
  const horizontal=turned?Math.min(outer(low),outer(high)):width-curve;
  const reach=h.reach??Math.min(span*.81,Math.max(span*.36,horizontal*.8));
  const radius=h.radius??Math.min(span*.14,horizontal*.2,reach*.21,(low-bottom-curve)*.85,(top-high-curve)*.85);
  if(!Number.isFinite(reach)||!Number.isFinite(radius)||reach>55||radius>3||
      radius<.001||radius*2.7>Math.min(span,reach)||radius>horizontal*.67||
      Math.min(low-bottom,top-high)<radius+curve)
    return invalid('reduce radius, increase reach, or move from and to away from the edges.');
  const between=turned?profile.filter(([,y])=>y>=low-radius&&y<=high+radius):[];
  if(turned&&[low,high].some(y=>{
    const band=[outer(y-radius),outer(y+radius),...between.filter(p=>Math.abs(p[1]-y)<=radius).map(p=>p[0])];
    return Math.min(...band)<radius*1.6||Math.max(...band)-Math.min(...band)>radius*1.8;
  }))return invalid('choose attachment heights on a wider, less sloped section.');
  const far=reach+Math.max(outer(low-radius),outer(high+radius),...between.map(p=>p[0]));
  const inset=Math.min((row.wall??depth)*.24,radius*.25,depth*.14);
  return {sides,low,high,span,far,bend:Math.min(span*.41,reach*.55),radius,inset,outer,width};
}

// Intersect the actual exported polygon in a horizontal section. In
// particular, the nine-sided lathe is not symmetric across both axes.
export function contactDepth(row,layout,side,y,tangent,sides){
  const {outer,inset,width}=layout;
  if(row.kind==='box')return outer(y)-inset;
  const lateral=side==='right'||side==='left';
  const depth=outer(y),across=row.kind==='lathe'?depth:width;
  const sign=side==='left'||side==='back'?-1:1;
  let hit=Infinity;
  for(let i=0;i<sides;i++){
    const a=2*Math.PI*(i+.5)/sides+(row.kind==='lathe'?Math.PI:0);
    const x=Math.sin(a),z=Math.cos(a);
    const along=sign*(lateral?x:z);
    if(along<1e-8)continue;
    const cross=sign*(lateral?z:-x);
    hit=Math.min(hit,depth*(Math.cos(Math.PI/sides)-tangent*cross/across)/along);
  }
  return hit-inset;
}

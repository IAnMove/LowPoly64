import { copyCount, FACES, MAX_FOLLOWERS } from './object-schema.js';

// Only use authored relationships. Proximity alone never makes a neighboring
// object part of a moving assembly. The layout is the compiler's rest pose.
export function movableBranches(design,layout) {
  if (design.motion) return [];
  const parts=new Map(design.parts.map(p=>[p.name,p]));
  const rows=new Map(layout.map(r=>[r.name,r]));
  const graph=new Map(design.parts.map(p=>[p.name,new Set()]));
  for (const p of parts.values()) {
    for (const id of [p.attach?.to,p.from?.to,p.to?.to,p.on,p.radial?.pivot,p.mirrorAbout]) {
      if (!id) continue;
      graph.get(p.name).add(id);
      graph.get(id).add(p.name);
    }
  }
  // Removing just the proposed hinge edge must disconnect the assembly.
  // Keep the side standing on its lowest surface stationary.
  function side(id,other) {
    const found=new Set([id]);
    for (const next of found) for (const v of graph.get(next)) {
      if (next!==id || v!==other) found.add(v);
    }
    return found;
  }
  function bottom(group) {
    let y=Infinity;
    for (const id of group) {
      const row=rows.get(id);
      y=Math.min(y,row.center[1]-row.size[1]/2);
    }
    return y;
  }
  const choices=[];
  for (const link of parts.values()) {
    if (!['rod','beam'].includes(link.shape) || copyCount(link)!==1 ||
        !link.from?.to || !link.to?.to || link.from.to===link.to.to) continue;
    if ([link.from,link.to].some(ref=>copyCount(parts.get(ref.to))!==1)) continue;
    for (const ref of [link.from,link.to]) {
      const arm=link.name,pivot=ref.to;
      if (ref.face!=='center' || ref.pin || pivot==='self' || pivot==='each' ||
          (pivot.startsWith('edge_') && FACES.includes(pivot.slice(5)))) continue;
      const group=side(arm,pivot);
      if (group.has(pivot) || group.size>MAX_FOLLOWERS+1 || bottom(group)<=bottom(side(pivot,arm))+.0001) continue;
      const moving=[...group];
      if (moving.reduce((sum,id)=>sum+rows.get(id).pieces,0)>32) continue;
      // A raw XYZ endpoint or a repeated joint would imply extra constraints.
      if (moving.some(id=>{
        const p=parts.get(id);
        return (p.from || p.to) && (!p.from?.to || !p.to?.to ||
          [p.from,p.to].some(end=>copyCount(parts.get(end.to))!==1));
      })) continue;
      const origin=rows.get(pivot).center;
      const delta=rows.get(arm).center.map((n,i)=>+(2*(n-origin[i])).toFixed(5));
      const [x,y,z]=delta.map(Math.abs);
      const axis=z<=Math.min(x,y)?'z':x<=y?'x':'y';
      choices.push({arm,pivot,moving,axis,delta});
    }
  }
  return choices;
}

// Signed displacement of the outer end of the bar in world metres. Let a
// reviewer reason about "down" without deriving a rotation convention.
export function arcDelta({delta:[x,y,z]},axis,degrees) {
  const rad=degrees*Math.PI/180;
  const s=Math.sin(rad),c=Math.cos(rad)-1;
  return (axis==='z' ? [x*c-y*s,y*c+x*s,0] :
    axis==='x' ? [0,y*c-z*s,z*c+y*s] : [x*c+z*s,0,z*c-x*s]).map(v=>+v.toFixed(5));
}

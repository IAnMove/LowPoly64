import { drawingProjector, locateProjection } from '../objects/drawing-preview.js';

// Compare the actual projected triangles rather than IDs, title, pigments
// or stroke order. A match is a cue to the artist, never a quality score.
export const views=['angle','front','side','top'];
export function sketchImages(design){
  const images={},project=drawingProjector(design);
  for(const view of views){
    const preview=project(view);
    if(!preview)continue;
    const pixels=new Uint8ClampedArray(preview.side**2*4);
    preview.paint(pixels);
    images[view]={pixels,side:preview.side,coverage:preview.coverage(),owners:preview.owners(),footprints:preview.footprints()};
  }
  return images;
}

export function sameOutline(first,other){
  for(const v of views){
    const a=first[v]?.pixels, b=other[v]?.pixels;
    if(!a||!b||a.length!==b.length)return false;
    let total=0,changed=0;
    for(let i=3;i<a.length;i+=4){
      if(a[i]||b[i])total++;
      if(a[i]!==b[i])changed++;
    }
    if(!total||changed>total*.025)return false;
  }
  return true;
}

// Keep the focus declared by the artist. Use the actual size of each
// projected mark as well as its visible fraction: a sliver on edge must
// not win just because none of its few pixels happen to be occluded.
function fractions(cover,id){
  const {area=0,visible=0}=cover[id]??{};
  return {visible,pct:area?Math.round(100*visible/area):0};
}
export function sketchFeatures(sketch){
  const {priority,plan,features}=sketch;
  if(priority&&plan.design.parts.some(p=>p.name===priority))return [priority];
  return features;
}

export function sketchBounds(sketch,ids){
  const cm=v=>v.map(n=>Math.round(n*1000)/10);
  return (sketch.plan.free.extents??[]).filter(p=>ids.includes(p.name))
    .map(p=>[p.name,cm(p.center),cm(p.size)]);
}

export function previewFocus(image,row){
  const {pixels,owners,coverage,footprints}=image;
  if(row<0||!coverage[row])return {pixels};
  const copy=pixels.slice(), {pct}=fractions(coverage,row);
  const {area,blocker}=locateProjection(copy,row,owners,footprints[row]);
  return {pixels:copy,pct,area,blocker};
}

export function sketchFocus(sketch){
  const {plan,images}=sketch, features=sketchFeatures(sketch);
  if(!features?.length||!images?.angle||!images.front)return;
  return features.map(name=>{
    const i=plan.design.parts.findIndex(p=>p.name===name);
    return [name,...['front','angle'].map(k=>fractions(images[k].coverage,i).pct)];
  });
}
export function focalCamera(plan,features,sketch){
  if(!features?.length)return;
  const ids=features.map(id=>plan.design.parts.findIndex(p=>p.name===id)).filter(i=>i>=0);
  if(!ids.length)return;
  const candidates=[],project=drawingProjector(plan.design);
  for(const view of ['studio','angle','left','high','highLeft']){
    const preview=project(view);
    if(!preview)continue;
    preview.paint();
    const stats=preview.coverage();
    const measures=ids.map(i=>fractions(stats,i));
    candidates.push({view,measures});
  }
  if(!candidates.length)return;
  const peak=ids.map((_,k)=>Math.max(1,...candidates.map(c=>c.measures[k].visible)));
  const score=c=>c.measures.reduce((sum,m,k)=>sum+Math.sqrt(m.visible/peak[k])*(.45+.55*m.pct/100),0)/ids.length;
  const first=candidates[0],best=candidates.reduce((a,b)=>score(b)>score(a)?b:a);
  const chosen=score(best)>score(first)+.08?best:first;
  const shot={view:chosen.view,focus:ids.map((i,k)=>[plan.design.parts[i].name,chosen.measures[k].pct])};
  if(sketch?.images?.front){
    const front=project('front');
    if(front){
      front.paint();
      const after=front.coverage();
      const before=sketch.images.front.coverage;
      const comparison=[];
      for(const i of ids){
        const name=plan.design.parts[i].name;
        const old=sketch.plan.design.parts.findIndex(p=>p.name===name);
        if(before[old]?.area&&after[i].area)
          comparison.push([name,fractions(before,old).pct,fractions(after,i).pct]);
      }
      if(comparison.length)shot.front=comparison;
    }
  }
  return shot;
}

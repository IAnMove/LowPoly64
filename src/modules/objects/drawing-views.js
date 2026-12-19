import { Box3, Vector3 } from 'three';
import { paintDepth, worldMesh } from './mesh-depth.js';

// Estimate actual visibility per mesh. Occlusion is a hint, never a build
// error. Thin edge-on and subpixel features should not count as buried.
const side=192, area=side*side;
const axes=[[0,0,1],[0,0,-1],[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[1,.55,1],[-1,.55,1]];

function readView(items,frame,budget,fit) {
  const wantLayers=frame.front;
  const nearest=new Float32Array(area).fill(-Infinity);
  const owners=new Int16Array(area).fill(-1);
  const depth=new Float32Array(area);
  const sizes=new Uint32Array(items.length),visible=new Uint32Array(items.length);
  const layers=[];
  for(const [id,item] of items.entries()){
    if(!paintDepth(item.mesh,frame,depth.fill(-Infinity),budget))return;
    const pixels=[],z=[];
    for(let i=0;i<area;i++){
      const d=depth[i];
      if(d===-Infinity)continue;
      sizes[id]++;
      if(wantLayers){pixels.push(i);z.push(d);}
      if(nearest[i]<d){
        owners[i]=id;
        nearest[i]=d;
      }
    }
    if(wantLayers)layers.push({pixels:Uint16Array.from(pixels),z:Float32Array.from(z)});
  }
  for(const id of owners)if(id>=0)visible[id]++;
  for(const [id,item] of items.entries()){
    item.area=Math.max(item.area,sizes[id]);
    item.visible=Math.max(item.visible,visible[id]);
    if(frame.front){
      item.front=visible[id]/(sizes[id]||1);
      item.frontArea=sizes[id];
    }
    if(wantLayers && (fit || (item.frontArea>=18 && item.front<.08))){
      const cover=new Map();
      const {pixels,z}=layers[id];
      for(const [k,i] of pixels.entries()){
        const other=owners[i];
        if(other===id)continue;
        if(!cover.has(other))cover.set(other,[]);
        cover.get(other).push((nearest[i]-z[k])/frame.scale);
      }
      const main=[...cover].sort((a,b)=>b[1].length-a[1].length)[0];
      if(main){
        const [other,depths]=main;
        depths.sort((a,b)=>a-b);
        item.cover={other,ratio:depths.length/sizes[id],depth:depths[Math.floor(depths.length*.5)]};
      }
    }
  }
  return true;
}

export function drawingViews({group,rows},layers=false) {
  const bounds=new Box3().setFromObject(group,true);
  const center=bounds.getCenter(new Vector3());
  const scale=(side-4)/bounds.getSize(new Vector3()).length();
  if(!Number.isFinite(scale))return;
  const items=rows.flatMap(row=>row.children.map((node,i)=>({
    mesh:worldMesh(node.children[0]),row,box:row.boxes[i],area:0,visible:0,
  })));
  const budget={pixels:12000000};
  for(const [i,axis] of axes.entries()){
    const w=new Vector3(...axis).normalize();
    const up=new Vector3(0,Math.abs(w.y)===1?0:1,Math.abs(w.y)===1?1:0);
    const u=new Vector3().crossVectors(up,w).normalize().multiplyScalar(scale);
    const v=new Vector3().crossVectors(w,u);
    if(!readView(items,{u,v,w,center,scale,side,front:i===0},budget,layers&&i===0))return;
  }
  const scores=items.map(({area,visible})=>area<8?undefined:visible/area);
  const hidden=new Set(),partial=new Set();
  for(const [i,{row}] of items.entries()){
    if(scores[i]===0)hidden.add(row.part.name);
    else if(scores[i]<.15)partial.add(row.part.name);
  }
  const report={views:axes.length,hidden:[...hidden],partial:[...partial].filter(id=>!hidden.has(id))};
  // A decorative oval can be technically visible yet larger than the
  // surface it is meant to decorate. Report real world spans. Keep the
  // drawing intact: extending beyond the support may be intentional.
  const oversize=new Map(),front=new Set(),covers=new Map();
  const byName=new Map(rows.map(row=>[row.part.name,row]));
  const span=box=>[box.max.x-box.min.x,box.max.y-box.min.y];
  const cm=n=>Math.round(n*1000)/10;
  for(const item of items){
    const {name,attach,shape}=item.row.part;
    if(item.frontArea>=18&&item.front<.08){
      if(!hidden.has(name))front.add(name);
      const cover=item.cover, other=cover&&items[cover.other].row.part;
      // Record a measured difference in depth, never an instruction to
      // pull a deliberately internal detail out of its supporting volume.
      if(cover?.ratio>=.5 && name!==other.name && !['glass','light'].includes(other.material)){
        const percent=Math.round(cover.ratio*100);
        if(percent>(covers.get(name)?.percent??0))
          covers.set(name,{piece:name,by:other.name,percent,behindCm:cm(cover.depth)});
      }
    }
    if(shape!=='sphere'||!attach?.surface||oversize.has(name))continue;
    const base=byName.get(attach.to)?.boxes[(attach.copy??1)-1];
    if(!base)continue;
    const size=span(item.box),support=span(base);
    if(size.some((n,k)=>n>support[k]*1.05))
      oversize.set(name,{piece:name,spanCm:size.map(cm),on:attach.to,supportCm:support.map(cm)});
  }
  if(oversize.size)report.oversize=[...oversize.values()];
  if(front.size)report.obscuredFromFront=[...front];
  if(covers.size)report.frontCover=[...covers.values()];
  return {items,scores,report};
}

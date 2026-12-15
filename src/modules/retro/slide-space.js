import { Box3, Matrix3, Vector3 } from 'three';
import { followsPivot, targetPath } from './assembly.js';
import { boxCells } from './box-shell.js';
import { cylinderSides } from './solid-mesh.js';
import { primitiveSize } from './solid-fields.js';
import { solidPlacements } from './targets.js';

// Test rectangular panels translating in their own plane against aligned
// solids. Bevels use just their inscribed central slab, so a rounded corner
// outside the slab may go unreported. Never treat a hollow shell as solid.
const axes=['x','y','z'];
// Ignore numerical noise at shared faces. A millimetre of overlap is
// already enough to hide thin trim and must not validate an offset.
const contactTolerance=.00001;
function aligned(basis){
  const c=new Vector3();
  return axes.every((_,i)=>{
    c.setFromMatrixColumn(basis,i).normalize();
    return Math.max(Math.abs(c.x),Math.abs(c.y),Math.abs(c.z))>1-1e-12;
  });
}
function core(row){
  const half=primitiveSize(row).map(n=>n/2);
  const normal=half.indexOf(Math.min(...half));
  const pad=row.material==='leather'&&half[1]<=Math.min(half[0],half[2])*.58;
  const radius=row.bevel??(pad&&!row.opening&&!row.wall?half[1]*.76:0);
  if(radius)for(let k=0;k<3;k++)if(k!==normal)half[k]-=radius;
  return {half,normal};
}
function sweep(leaf,by){
  if(leaf.row.kind!=='box'||leaf.row.wall||leaf.row.opening)return;
  const {half,normal}=core(leaf.row);
  if(axes.some((_,k)=>k!==normal&&half[k]<4*half[normal]))return;
  const inverse=leaf.matrix.clone().invert();
  const travel=new Vector3(...by).transformDirection(inverse).multiplyScalar(Math.hypot(...by)/leaf.scale).toArray();
  // Include diagonal travel (e.g. moving away from a wall while sliding).
  // Pure motion along the normal is a separate lifting/platform operation.
  if(axes.every((_,i)=>i===normal||Math.abs(travel[i])<1e-7))return;
  return {inverse,half,travel,normal};
}
function intersect(solid,half,travel,epsilon,planes=[]){
  let enter=0,exit=1;
  for(let k=0;k<3;k++){
    const lo=solid.min[axes[k]]-half[k]+epsilon,hi=solid.max[axes[k]]+half[k]-epsilon;
    if(lo>=hi)return;
    const d=travel[k];
    if(Math.abs(d)<1e-8){
      if(lo>=0||hi<=0)return;
    }else{
      enter=Math.max(enter,(d>0?lo:hi)/d);
      exit=Math.min(exit,(d>0?hi:lo)/d);
      if(enter>=exit)return;
    }
  }
  for(const [normal,limit] of planes){
    const support=axes.reduce((s,k,i)=>s+Math.abs(normal[k])*half[i],0);
    const d=axes.reduce((s,k,i)=>s+normal[k]*travel[i],0);
    const boundary=limit+support-epsilon;
    if(Math.abs(d)<1e-8){
      if(boundary<=0)return;
    }else if(d>0)exit=Math.min(exit,boundary/d);
    else enter=Math.max(enter,boundary/d);
    if(enter>=exit)return;
  }
  return enter;
}

// For aligned cylinders and panels the separating axes are the three
// panel axes plus the polygon edge normals. Clip the entire interval
// against the same facets as the renderer, including non-circular rims.
function cylinderHit(row,basis,half,travel,epsilon){
  const n=cylinderSides(row),[w,h,d]=primitiveSize(row);
  const transform=new Matrix3().getNormalMatrix(basis);
  const bounds=new Box3(),planes=[];
  for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,b=a+Math.PI/n;
    const p=new Vector3(w*.5*Math.sin(a),-h/2,d*.5*Math.cos(a));
    bounds.expandByPoint(p.clone().applyMatrix4(basis));
    p.setY(h/2).applyMatrix4(basis);
    bounds.expandByPoint(p);
    const normal=new Vector3(Math.sin(b)/w,0,Math.cos(b)/d).applyMatrix3(transform).normalize();
    planes.push([normal,normal.dot(p)]);
  }
  return intersect(bounds,half,travel,epsilon,planes);
}

// Only report the earliest collision for each pair of placed parts.
// Continuous interval intersection catches a thin stop between two frames.
export function slideObstructions(plan,{reportLiteral=false,offsets}={}){
  if(!plan.slide||plan.snap===false&&!reportLiteral)return [];
  const path=targetPath(plan.items,plan.slide.part);
  if(!path)return [];
  const all=solidPlacements(plan.items,['box','cylinder']);
  const moving=all.filter(p=>followsPivot(path,p.chain));
  const fixed=all.filter(p=>!followsPivot(path,p.chain));
  const hits=[];
  for(const leaf of moving){
    const sweepBox=sweep(leaf,plan.slide.by);
    if(!sweepBox)continue;
    const {inverse,half,travel}=sweepBox;
    for(const part of fixed){
      const basis=inverse.clone().multiply(part.matrix);
      if(!aligned(basis))continue;
      const {row}=part;
      const dim=primitiveSize(row);
      const test=(lo,hi)=>{
        const solid=new Box3(new Vector3(...lo),new Vector3(...hi)).applyMatrix4(basis);
        return intersect(solid,half,travel,contactTolerance/leaf.scale);
      };
      const cylinder=row.kind==='cylinder';
      const inner=cylinder?null:core(row).half;
      let first=cylinder?cylinderHit(row,basis,half,travel,contactTolerance/leaf.scale):test(inner.map(v=>-v),inner);
      if(first==null)continue;
      if(row.wall||row.opening){
        first=Infinity;
        for(const [lo,hi] of boxCells(dim,row.wall,row.opening)){
          first=Math.min(first,test(lo,hi)??Infinity);
          if(!first)break;
        }
        if(!Number.isFinite(first))continue;
      }
      if(offsets&&path.length===1){
        const {normal}=sweepBox;
        const world=new Vector3().setFromMatrixColumn(leaf.matrix,normal).normalize();
        const key=axes.find(k=>Math.abs(world[k])>1-1e-12);
        if(key){
          const extent=new Vector3(...dim).multiplyScalar(.5);
          const bounds=new Box3(extent.clone().negate(),extent).applyMatrix4(basis);
          const lo=bounds.min[axes[normal]]-half[normal]-Math.max(0,travel[normal]);
          const hi=bounds.max[axes[normal]]+half[normal]-Math.min(0,travel[normal]);
          for(const d of [lo,hi]){
            const change=(d*leaf.scale+Math.sign(d)*.002)*world[key];
            if(Math.abs(change)<=.25)offsets.push({key,change});
          }
        }
      }
      const index=plan.items.indexOf(leaf.row),stop=plan.items.indexOf(row);
      const at=+(first*100).toFixed(1);
      const message='Sliding panel /items/'+index+' intersects /items/'+stop+' at '+at+
        '% of its travel. Leave space along the entire path. '+(cylinder?
        'Check the cylinder axle: default Y, pitch 90 for Z, roll 90 for X.':
        'For a working opening, cut the shell with box.wall and box.opening, remove solid backing and slide outside the surface.');
      hits.push({path:'/items/'+index,obstacle:'/items/'+stop,keyword:'slideOverlap',travel:+first.toFixed(7),message});
      if(hits.length===4)return hits;
    }
  }
  return hits;
}

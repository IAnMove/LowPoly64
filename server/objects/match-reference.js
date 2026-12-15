// A controller can measure rough, labelled rectangles in one or more
// orthographic references. No image, filename or external URL enters here.
import { Matrix4 } from 'three';
import { invalid, placementRotation } from '../../src/modules/objects/object-assembly.js';
import { checkData } from '../../src/modules/objects/template-source.js';
import { unchangedOutside } from '../../src/modules/objects/object-fix.js';
import { resultHeader, summary, withObject } from '../../src/modules/objects/object-report.js';

const axes = {front:[[0,1],[1,-1]],profile:[[2,-1],[1,-1]],back:[[0,-1],[1,-1]]};
const planes = {left:[2,1],right:[2,1],top:[0,2],bottom:[0,2],front:[0,1],back:[0,1]};
const record = (v)=>v && typeof v==='object' && !Array.isArray(v);
const round = (n)=>+n.toFixed(7) || 0;
// Do not leak Float32 vertex noise into the model's editable dimensions.
const coordinate = (n)=>+n.toFixed(6) || 0;
const mean = (a)=>a.reduce((s,n)=>s+n,0)/a.length;
const rect = (r)=>Array.isArray(r) && r.length===4 &&
  r.every((v)=>Number.isFinite(v) && v>=0 && v<=1e6) && r[2]-r[0]>=1e-5 && r[3]-r[1]>=1e-5;
const bounds = (row,axis)=>[row.bounds.min.getComponent(axis),row.bounds.max.getComponent(axis)];
const size = (pair)=>pair[1]-pair[0];

function readReference(rows,options) {
  checkData(options);
  const fail=(path,message,code='INVALID_REFERENCE')=>invalid('/options'+path,message,undefined,code);
  if (!record(options) || Object.keys(options).some((k)=>!['anchor','views','tolerance'].includes(k)))
    fail('','Provide anchor, views and an optional tolerance.');
  const {anchor,views,tolerance=0.02}=options;
  const byName=new Map(rows.map((row)=>[row.part.name,row]));
  if (!byName.has(anchor)) fail('/anchor','Choose a fixed root part as the scale reference.','UNKNOWN_PART');
  if (!Number.isFinite(tolerance) || tolerance<0 || tolerance>0.5)
    fail('/tolerance','Use a fraction from 0 to 0.5.','INVALID_OPTION');
  if (!record(views) || !Object.keys(views).length) fail('/views','Provide front, profile or back boxes.');
  const targets = new Map();
  for (const [view,boxes] of Object.entries(views)) {
    const path='/views/'+view;
    if (!Object.hasOwn(axes,view) || !record(boxes)) fail(path,'Use front, profile or back with named rectangles.');
    if (!Object.hasOwn(boxes,anchor) || Object.keys(boxes).length<2)
      fail(path,'Include the anchor and at least one other part in each view.');
    for (const [name,box] of Object.entries(boxes)) {
      if (!byName.has(name)) fail(path+'/'+name,'Choose an existing root part.','UNKNOWN_PART');
      if (!rect(box)) fail(path+'/'+name,'Use [left,top,right,bottom] with positive width and height.');
      if (name===anchor) continue;
      if (!targets.has(name)) targets.set(name,[]);
      targets.get(name).push({view,box,base:boxes[anchor]});
    }
  }
  if (targets.size>16) fail('/views','Compare at most 16 parts per request.','INPUT_LIMIT');
  return {anchor,targets,tolerance};
}

function iou(a,b) {
  const overlap=(j)=>Math.max(0,Math.min(a[j+2],b[j+2])-Math.max(a[j],b[j]));
  const area=(box)=>(box[2]-box[0])*(box[3]-box[1]);
  const both=overlap(0)*overlap(1);
  return both/(area(a)+area(b)-both);
}

// Normalize each view against a known fixed part. Measurements use the full
// projected extent, not the visible portion left after occlusion by neighbors.
function measure(row,fixed,views,tolerance) {
  const samples=[[],[],[]], scores=[];
  let error=0, conflict=false;
  for (const {view,box,base} of views) {
    const predicted=[0,0,0,0];
    for (const [j,[axis,sign]] of axes[view].entries()) {
      const ref=bounds(fixed,axis), part=bounds(row,axis);
      const pixels=base[j+2]-base[j];
      for (const k of [0,1]) {
        const projected=(part[k]-ref[0])/size(ref);
        predicted[j+(sign>0 ? k : 1-k)*2]=base[j]+pixels*(sign>0 ? projected : 1-projected);
      }
      const target=[(box[j]-base[j])/pixels,(box[j+2]-base[j])/pixels];
      const normalized=sign>0 ? target : [1-target[1],1-target[0]];
      samples[axis].push(normalized);
      for (const k of [j,j+2]) error=Math.max(error,Math.abs(predicted[k]-box[k])/pixels);
    }
    scores.push({view,iou:round(iou(predicted,box)),predicted:predicted.map(round),expected:box});
  }
  const spans=samples.map((pairs,axis)=>{
    if (!pairs.length) return null;
    const ref=bounds(fixed,axis);
    return [0,1].map((k)=>{
      const edges=pairs.map((pair)=>pair[k]);
      if (Math.max(...edges)-Math.min(...edges)>2*tolerance+1e-6) conflict=true;
      return ref[0]+mean(edges)*size(ref);
    });
  });
  return {error,conflict,scores,spans,score:mean(scores.map((s)=>s.iou))};
}

function axesOf(part) {
  const basis = new Matrix4().makeRotationFromQuaternion(placementRotation(part)).elements;
  return [0,1,2].map((axis)=>[0,1,2].find((k)=>Math.abs(basis[4*k+axis])>1-1e-10));
}

function fit(row,spans) {
  const {part,path}=row;
  if (part.repeat || part.radial || part.mirror || (!part.size && !part.use)) return;
  const local=axesOf(part);
  if (local.includes(undefined)) return;
  const nextSize=part.size?.slice() ?? [];
  const at=part.at?.slice() ?? [0,0,0];
  const plane=part.attach && planes[part.attach.face];
  let resized=false, translated=false;
  for (const [axis,k] of local.entries()) {
    const current=bounds(row,axis), wanted=spans[axis];
    nextSize[k] ??= coordinate(size(current));
    if (!wanted) continue;
    if (Math.abs(size(wanted)-size(current))>1e-6) {
      nextSize[k]=coordinate(nextSize[k]*size(wanted)/size(current));
      resized=true;
    }
    // A frontal reference cannot decide depth. In a second view, the normal
    // of an attachment is still constrained by its support and declared gap.
    if (plane && !plane.includes(axis)) continue;
    const align=plane ? (part.attach.align?.[plane.indexOf(axis)] ?? 0) : 0;
    const delta=mean(wanted)-mean(current)+align*(size(wanted)-size(current))/2;
    if (Math.abs(delta)>1e-6) {
      at[axis]=coordinate(at[axis]+delta);
      translated=true;
    }
  }
  if (nextSize.some((n)=>n<0.01 || n>100) || at.some((n)=>Math.abs(n)>500)) return;
  const patch=[];
  const set=(key,value)=>patch.push({op:part[key] ? 'replace':'add',path:path+'/'+key,value});
  if (resized) set('size',nextSize);
  if (translated) set('at',at);
  return patch;
}

function evaluate(rows,spec) {
  const byName=new Map(rows.map((row)=>[row.part.name,row]));
  const result=[];
  for (const [name,views] of spec.targets) {
    const row=byName.get(name);
    result.push({row,...measure(row,byName.get(spec.anchor),views,spec.tolerance)});
  }
  return result;
}
const score=(rows)=>round(mean(rows.map((row)=>row.score)));
const signature=(item)=>[item.code,item.piece,item.mesh,item.related].join('|');

function preview(ctx,spec,matches) {
  const design=structuredClone(ctx.design), patch=[], changed=new Set();
  for (const {row,conflict,error,spans} of matches) {
    if (conflict || error<=spec.tolerance+1e-6) continue;
    const updates=fit(row,spans);
    if (!updates?.length) continue;
    for (const update of updates) design.parts[row.i][update.path.split('/').at(-1)]=update.value;
    changed.add(row.part.name);
    patch.push(...updates);
  }
  if (!patch.length) return;
  if (!design.origin) {
    design.origin=ctx.baseCenter;
    patch.unshift({op:'add',path:'/origin',value:design.origin});
  }
  // Never apply edits implicitly. Recompile the proposed set atomically and
  // withhold it if a bystander moves, a new problem appears or a match worsens.
  const prior=new Set(summary(ctx,'matchReference').issues.map(signature));
  const result=withObject(design,'matchReference',(next)=>{
    if (!unchangedOutside(ctx,next,changed) ||
        summary(next,'matchReference').issues.some((i)=>!prior.has(signature(i)))) return;
    const after=evaluate(next.rows,spec);
    if (score(after)<=score(matches) || after.some((m,i)=>m.score+1e-6<matches[i].score)) return;
    return {patch,score:score(after)};
  });
  if (result?.patch) return result;
}

export function matchReference(input,options) {
  return withObject(input,'matchReference',(ctx)=>{
    const spec=readReference(ctx.rows,options);
    const matches=evaluate(ctx.rows,spec);
    const proposal=preview(ctx,spec,matches);
    const issues=[], measurements=[];
    for (const {row,conflict,error,scores} of matches) {
      const piece=row.part.name, path=row.path;
      measurements.push({piece,path,views:scores});
      if (!conflict && error<=spec.tolerance+1e-6) continue;
      const proposed=proposal?.patch.some((edit)=>edit.path.startsWith(path+'/'));
      issues.push({
        code:conflict ? 'REFERENCE_CONFLICT':'REFERENCE_MISMATCH',severity:'warning',piece,path,
        measure:{value:round(error),unit:'fraction of anchor extent',limit:spec.tolerance},
        suggestion:conflict ? 'The views disagree. Check the anchor and part rectangles.'
          : proposed ? 'Review proposal.patch, apply with revise, then measure again.'
            : 'Review the full part outline, support constraints and alignment in this view.',
      });
    }
    return {...resultHeader,ok:true,operation:'matchReference',anchor:spec.anchor,
      score:score(matches),measurements,issues,...(proposal ? {proposal} : {})};
  });
}

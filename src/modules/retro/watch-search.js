import { Vector3 } from 'three';
import { readFrame } from './watch-meter.js';

const rad=Math.PI/180;
const up=new Vector3(0,1,0);
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
const round=v=>Math.round(1000*v)/1000;

// Sample the actual skin of the subjects, not the corners of a box around a
// rotated prop. The depth test below still uses every triangle.
function sampleSkin(model){
  const vertices=[];
  const selected=model.geometry.filter(g=>g.mask&7);
  const count=selected.reduce((sum,g)=>sum+g.meshes.reduce((s,m)=>s+m.positions.length/3,0),0);
  const step=Math.max(1,Math.floor(count/1300));
  let seen=0;
  for(const g of selected){
    const first=vertices.length;
    for(const mesh of g.meshes){
      for(let j=0;j<mesh.positions.length;j+=3)
        if((seen++%step)===0||vertices.length===first)vertices.push(new Vector3().fromArray(mesh.positions,j));
    }
  }
  return vertices;
}

function compose(eye,centers,skin,ratio,lens){
  const axis=new Vector3(),v=new Vector3();
  let focus=0;
  for(const center of centers){
    v.copy(center).sub(eye);
    focus+=v.length();
    axis.add(v.normalize());
  }
  if(axis.length()<.05)return;
  axis.normalize();
  const right=new Vector3(),vertical=new Vector3();
  let half;
  for(let pass=0;pass<3;pass++){
    right.crossVectors(axis,up);
    if(right.length()<.001)return;
    right.normalize();
    vertical.crossVectors(right,axis);
    let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity;
    for(const point of skin){
      v.copy(point).sub(eye);
      const depth=v.dot(axis);
      if(depth<.12)return;
      const x=v.dot(right)/depth,y=v.dot(vertical)/depth;
      l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);t=Math.max(t,y);
    }
    half=Math.max((t-b)/2,(r-l)/(2*ratio));
    if(pass<2)axis.addScaledVector(right,(l+r)/2).addScaledVector(vertical,(b+t)/2+.035*half).normalize();
  }
  const fitted=2*Math.atan(half/.82)/rad;
  if(fitted>Math.max(92,lens*1.24))return;
  const fov=clamp(Math.round(Math.max(fitted,lens*.68)),18,Math.max(72,lens));
  const position=eye.toArray().map(round);
  const target=eye.clone().addScaledVector(axis,focus/centers.length).toArray().map(round);
  if([...position,...target].some(v=>!Number.isFinite(v)||Math.abs(v)>180))return;
  if(Math.hypot(...position.map((x,i)=>x-target[i]))<.1)return;
  return {position,target,fov};
}

function* candidates(model,original,ratio){
  const eye=new Vector3(...original.position);
  const centers=model.tracks.map(t=>new Vector3().fromArray(t.center));
  const mean=centers.reduce((m,p)=>m.add(p),new Vector3()).divideScalar(centers.length);
  const nearest=centers.reduce((a,b)=>a.distanceTo(eye)<b.distanceTo(eye)?a:b);
  const skin=sampleSkin(model);
  const poses=new Set();
  for(const [angle,lift,factor] of [
    [0,0,1],[0,-9,1],[0,9,1],[0,0,.76],[0,0,1.3],
    ...[14,29,48,70].flatMap(a=>[-1,1].flatMap(sign=>[
      [sign*a,0,1],[sign*a,9,.88],[sign*a,-8,1.1],[sign*a,0,.7],
    ])),
  ])for(const pivot of [mean,nearest]){
    const delta=eye.clone().sub(pivot);
    const radius=delta.length()*factor;
    if(radius<.15)continue;
    const elevation=clamp(Math.atan2(delta.y,Math.hypot(delta.x,delta.z))+lift*rad,-1.47,1.47);
    delta.y=0;
    if(delta.length()<.001)delta.set(0,0,1);
    const point=delta.normalize().applyAxisAngle(up,angle*rad)
      .multiplyScalar(Math.cos(elevation)*radius).addScaledVector(up,Math.sin(elevation)*radius).add(pivot);
    if(point.y<Math.min(.25,eye.y)-.002)continue;
    const shot=compose(point,centers,skin,ratio,original.fov);
    if(!shot)continue;
    const key=shot.position.join(',');
    if(poses.has(key))continue;
    poses.add(key);
    const loss=Math.abs(angle)*.008+Math.abs(lift)*.013+Math.abs(Math.log(factor))*.35+
      Math.abs(original.fov-shot.fov)*.01;
    yield {shot,loss};
  }
}

function merit(measure,track){
  if(!measure.frame)return -6;
  const {visible,cut,headVisible,span,frame}=measure;
  const ideal=track.actor?.33:track.detail?.095:.5;
  const scalePenalty=track.detail?Math.max(0,Math.log(ideal/span)):Math.abs(Math.log(ideal/span));
  const border=Math.min(frame[0],frame[1],1-frame[2],1-frame[3]);
  return 4.1*visible-7*cut-1.6*Math.min(2,scalePenalty)-1.4*clamp((.88-visible)/.33,0,1)+
    2.8*(headVisible??1)-4.5*measure.headCut-8*clamp(.055-border,0,.08)-(measure.severity?2:0);
}

// Limit wins that come from losing the rest of the story. We measure the
// visibility of other props too, with little weight for the floor or walls.
function context(model,original){
  const keep=[];
  const blockers=new Set(original.subjects.map(s=>s.report.blockedBy).filter(Boolean));
  let total=0;
  for(const [i,p] of original.marks.entries()){
    if(blockers.has(model.geometry[i].path)||model.masks[i]||!model.geometry[i].path||p.behind||!p.bounds||p.coverage<.001||p.coverage>.35||p.fraction<.2)continue;
    const w=clamp(Math.sqrt(p.coverage)*6,.14,1);
    total+=w;keep.push({i,w,visible:p.visible});
  }
  return frame=>{
    let preserved=0;
    for(const {i,w,visible} of keep)preserved+=w*Math.min(1,frame.marks[i].visible/visible);
    return total?preserved/total:1;
  };
}

function compare(model,start,outdoors){
  const retain=context(model,start);
  return frame=>{
    let sum=0,worst=Infinity;
    for(const [i,subject] of frame.subjects.entries()){
      const score=merit(subject,model.tracks[i]);
      sum+=score;worst=Math.min(worst,score);
    }
    const loss=1-retain(frame);
    return .69*sum+.31*worst-2.6*loss-4*loss**2+(outdoors?1.12*clamp(frame.backdrop/.16,0,1):0);
  };
}

// Improving a secondary subject must not make an invisible protagonist
// look like a successful shot. Filter before ranking as well as at the
// higher resolution so a valid runner-up can still be considered.
function usable(view,start){
  return view.subjects.every((s,i)=>{
    const original=start.subjects[i];
    return s.visible>=Math.max(.58,Math.min(.82,original.visible)-.06)&&
      s.cut<=Math.min(.23,Math.max(.09,original.cut))&&
      s.headCut<=Math.min(.15,Math.max(.08,original.headCut))&&
      (s.headVisible==null||s.headVisible>=Math.max(.45,Math.min(.72,original.headVisible??0)-.1))&&
      (!s.severity||original.severity);
  });
}

export function searchView(model,camera,ratio,outdoors,{budget=26000000,search=true,onProgress}={}){
  const exact=readFrame(model,camera,ratio,152,budget);
  if(!exact)return;
  const result={camera,current:exact.report,tried:1,
    urgent:exact.subjects.some(s=>s.severity)};
  if(!search||search==='risks'&&!exact.subjects.some(s=>s.report.issues.length))return result;
  onProgress?.({current:result.current,tried:1});
  let left=budget-exact.work;
  const start=left>0&&readFrame(model,camera,ratio,84,left);
  if(!start)return result;
  left-=start.work;
  const score=compare(model,start,outdoors);
  let best=score(start)+.18,choice;
  for(const {shot,loss} of candidates(model,camera,ratio)){
    if(left<model.cost)break;
    const frame=readFrame(model,shot,ratio,84,left);
    if(!frame)break;
    left-=frame.work;
    result.tried++;
    if(result.tried%6===0)onProgress?.({tried:result.tried});
    if(!usable(frame,start))continue;
    const value=score(frame)-loss;
    if(value>best){best=value;choice={shot,loss};}
  }
  if(choice){
    const frame=readFrame(model,choice.shot,ratio,152,budget);
    const rank=compare(model,exact,outdoors);
    if(frame&&usable(frame,exact)&&rank(frame)-choice.loss>rank(exact)+.15){
      result.proposal={camera:choice.shot,after:frame.report,clear:frame.subjects.every(s=>!s.report.issues.length)};
    }
  }
  return result;
}

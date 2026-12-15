import { Box3, Vector3 } from 'three';
import { collectSurfaces, shotMeter } from './shot-meter.js';

const rad=Math.PI/180;
const sizeOf=([l,t,r,b])=>[r-l,b-t];
const center=([l,t,r,b])=>[(r+l)/2,(b+t)/2];
const clamp=(x,low,high)=>Math.max(low,Math.min(x,high));
function merit(m,person){
  if(!m.screen||m.behind||!m.visible)return -10;
  const [l,t,r,b]=m.screen,[w,h]=sizeOf(m.screen);
  const clipped=Math.max(0,.044-l,.044-t,r-.956,b-.951);
  const aim=person?h:Math.max(w,h);
  const ideal=person?.37:.56;
  const contrast=Math.min(1,m.coverage/(person?.013:.04));
  return 3*m.fraction-2.8*Math.min(2,Math.abs(Math.log(aim/ideal)))+
    .77*contrast-25*clipped;
}

export function shotScore(primary,person){
  let score=merit(primary,false);
  if(!primary.screen||!primary.visible)return -100;
  const [x,y]=center(primary.screen);
  if(!person)return score-4*Math.hypot(x-.5,y-.472);
  if(!person.screen||!person.visible)return -100;
  const [ax,ay]=center(person.screen);
  score+=merit(person,true);
  // A low foreground figure and elevated landmark can also be separated
  // vertically. Do not prescribe which side of the shot they occupy.
  const space=Math.hypot(ax-x,(ay-y)*.57);
  score-=Math.max(0,.292-space)*10+Math.abs(.435-space)*2.14;
  score-=3.7*Math.abs(x+ax-1)+2.6*Math.abs(y+ay-1);
  return score;
}

// Preserve the visual context that the user or model already included.
// A panorama, wall or floor cannot outweigh a cluster of small landmarks.
function landmarks(marks,a,b){
  const keep=[];
  let weight=0;
  for(const [i,p] of marks.entries()){
    if(i===a||i===b||!p.bounds||p.behind||p.coverage<.0011||p.fraction<.23)continue;
    const [x,y]=center(p.screen);
    if(x<-.05||x>1.05||y<-.05||y>1.05||Math.max(...sizeOf(p.screen))>1.06)continue;
    const w=clamp(Math.sqrt(p.coverage)*7,.17,1);
    weight+=w;
    keep.push({i,w,visible:p.visible});
  }
  return probes=>{
    let total=0;
    for(const {i,w,visible} of keep){
      const p=probes[i];
      if(!p.bounds)continue;
      const [x,y]=center(p.screen);
      const border=Math.min(x,y,1-x,1-y);
      total+=w*Math.min(1,p.visible/visible)*clamp(1.05+border*3,.25,1);
    }
    return weight?1-total/weight:0;
  };
}

function envelope(geometry){
  const bounds=new Box3(),v=new Vector3();
  for(const {positions} of geometry.meshes){
    for(let i=0;i<positions.length;i+=3)bounds.expandByPoint(v.fromArray(positions,i));
  }
  if(bounds.isEmpty())return;
  return {at:bounds.getCenter(new Vector3()),span:bounds.getSize(new Vector3())};
}

// The explicit hero opts into reframing. Compare nearby lenses with a depth
// buffer under a fixed work budget. Never move or rescale a piece, change a
// clip or overwrite the requested eye. The original shot wins any near tie.
export function directShot(groups,hero,actor,original,aspect=1){
  const a=groups.indexOf(hero),b=groups.indexOf(actor);
  if(a<0)return;
  const geometry=collectSurfaces(groups,140000);
  if(!geometry)return;
  const subject=envelope(geometry[a]),figure=b>=0?envelope(geometry[b]):null;
  if(!subject)return;
  const anchor=figure??subject;
  const pivot=anchor.at;
  const focal=original.fov;
  const eye=new Vector3(...original.position);
  const initial=eye.clone().sub(pivot);
  const distance=initial.length();
  const far=new Vector3(...original.target);
  if(distance<.08||eye.distanceTo(far)<.02)return;
  const ratio=clamp(Number.isFinite(aspect)?aspect:1,.45,2.4);
  let champion,baseScore,baseMeasure,lost,work=22500000,tried=0;
  function check(shot,penalty=0){
    if(work<=0)return;
    const pass=shotMeter(geometry,shot,ratio,82,work);
    if(!pass){work=0;return;}
    tried++;
    work-=pass.work;
    const first=pass.marks[a],second=b>=0?pass.marks[b]:null;
    lost??=landmarks(pass.marks,a,b);
    const cost=lost(pass.marks);
    const score=shotScore(first,second)-penalty-3.1*cost-6*cost**2;
    const report=row=>({visible:+row.fraction.toFixed(3),
      height:row.screen?+sizeOf(row.screen)[1].toFixed(3):0});
    const measure={context:+(1-cost).toFixed(3),hero:report(first),...(second?{actor:report(second)}:{})};
    if(!champion){baseScore=score;baseMeasure=measure;}
    if(!champion||score>champion.score)champion={shot,score,measure};
  }
  check(original);
  if(!champion)return;
  const h=figure?anchor.span.y:Math.max(anchor.span.y,anchor.span.x/ratio);
  const fitted=h/(2*Math.tan(focal*rad*.5)*(figure?.375:.58));
  const baseline=clamp(fitted,distance*.37,distance*1.6);
  const ranges=[baseline,distance,baseline*1.26,baseline*.78];
  const up=new Vector3(0,1,0);
  const flat=initial.clone().setY(0);
  const defaultEye=Math.atan2(initial.y,flat.length());
  if(flat.length()<.001)flat.set(0,0,1);
  flat.normalize();
  for(const angle of [0,-15,15,-32,32]){
    for(const d of ranges){
      for(const lift of [0,10,-8]){
        if(work<=0)break;
        const tilt=clamp(defaultEye+lift*rad,-1.43,1.43);
        const dir=flat.clone().applyAxisAngle(up,angle*rad);
        const camera=dir.multiplyScalar(Math.cos(tilt)*d).addScaledVector(up,d*Math.sin(tilt)).add(pivot);
        if(camera.y<Math.min(.36,eye.y)-.01)continue;
        const from=camera.distanceTo(pivot),to=camera.distanceTo(subject.at);
        if(Math.min(from,to)<.08)continue;
        const toSubject=subject.at.clone().sub(camera).normalize();
        const toAnchor=pivot.clone().sub(camera).normalize();
        if(toSubject.dot(toAnchor)<.25)continue;
        const center=toSubject.clone().multiplyScalar(figure?.54:.5).addScaledVector(toAnchor,figure?.46:.5).normalize();
        const aim=camera.clone().addScaledVector(center,(from+to)/2);
        // Never clip the top of a tall foreground silhouette merely to
        // center the distant object. Leave a small amount of headroom.
        aim.y+=h*.031;
        const minFov=toSubject.angleTo(toAnchor)/rad;
        const fov=clamp(Math.max(focal,minFov*1.43),18,Math.max(focal,62));
        const shot={position:camera.toArray(),target:aim.toArray(),fov};
        if([...shot.position,...shot.target].some(n=>Math.abs(n)>180))continue;
        const penalty=.25*Math.abs(Math.log(d/distance))+.012*Math.abs(angle)+.016*Math.abs(lift)+.02*Math.abs(fov-focal);
        check(shot,penalty);
        if(figure&&work>0){
          // A wider lens can recover scenery on the side opposite the hero.
          const second=aim.clone().lerp(far,.42);
          if(camera.distanceTo(second)>.1)
            check({...shot,target:second.toArray(),fov:Math.max(focal,Math.min(69,fov*1.12))},penalty+.08);
        }
      }
    }
  }
  const changed=champion.score>baseScore+.23&&champion.score>-5;
  return {camera:changed?champion.shot:original,report:{changed,tried,
    initial:baseMeasure,final:changed?champion.measure:baseMeasure}};
}

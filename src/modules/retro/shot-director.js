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

// A single visible silhouette can hide its whole supporting cast. Use the
// *projected* rectangles as well as visible pixels: signage seen edge-on
// or a second actor cut at the shoulders should not count as a clear view.
function sceneCues(groups,rows,geometry,a,b,initial,eye,ratio) {
  if(!rows) return;
  const cues=[];
  let weight=0;
  for(const [i,g] of groups.entries()){
    if(i===a || i===b || !geometry[i].meshes.length) continue;
    const row=rows.get(g);
    if(!row || row.repeat>1 || row.def || row.opacity<.25) continue;
    const actor=g.userData.retroActorRow!=null;
    const sign=row.kind==='sign' && (row.label || row.finish?.text);
    const building=['cabin','apartment','kiosk'].includes(row.kind) && row.label;
    if(!actor && !sign && !building) continue;
    const m=initial[i];
    if(!m.screen || m.behind) continue;
    const [x,y]=center(m.screen);
    // On a portrait screen the centre of a nearby companion can be
    // outside the lens even while her silhouette cuts across the edge.
    const [l,t,r,bottom]=m.screen;
    const side=clamp(.65*(1/ratio-1),0,.46);
    const crossing=actor && r>-side && l<1+side && bottom>0 && t<1;
    if(!crossing && (x<-.14 || x>1.14 || y<-.14 || y>1.14)) continue;
    const near=Math.max(...sizeOf(m.screen));
    if(near>1.25 || near<.023) continue;
    const w=actor?1.22:sign?.89:1.75;
    const at=(sign||actor) && envelope(geometry[i])?.at;
    const yaw=(row.yaw??0)*rad;
    cues.push({i,actor,at,yaw,w});
    weight+=w;
    if(cues.length===8)break;
  }
  if(!cues.length)return;
  // Sparse samples are only used to propose a camera. The complete meshes
  // are always depth-tested before selecting it. Exclude side-facing signs
  // far behind the subject from the wider composition.
  const frontal=({actor,at,yaw})=>{
    if(actor||!at)return true;
    const dx=eye.x-at.x,dz=eye.z-at.z;
    return dx*Math.sin(yaw)+dz*Math.cos(yaw)>.74*Math.hypot(dx,dz);
  };
  const key=[a,b,...cues.filter(frontal).map(c=>c.i)];
  const points=[];
  for(const i of key) {
    if(i<0)continue;
    const verts=geometry[i].meshes, count=verts.reduce((n,m)=>n+m.positions.length,0);
    const stride=3*Math.max(1,Math.floor(count/(3*95)));
    let j=0;
    for(const {positions:p} of verts) {
      for(;j<p.length;j+=stride)points.push(new Vector3().fromArray(p,j));
      j-=p.length;
    }
  }
  function clarityOf(marks,shot){
    let clarity=0;
    for(const {i,actor,at,yaw,w} of cues) {
      const m=marks[i];
      if(!m?.visible || !m.screen || m.behind) continue;
      const [l,t,r,bottom]=m.screen;
      const margin=Math.min(l,t,1-r,1-bottom);
      const edge=actor?clamp(.83+margin*14,0,1):clamp(1.05+margin*7,0,1);
      const span=actor?bottom-t:Math.max(r-l,bottom-t);
      const readable=clamp(span/(actor?.275:at?.18:.22),0,1);
      let facing=1;
      if(at) {
        const [x,y,z]=shot.position, dx=x-at.x,dz=z-at.z;
        const normal=(dx*Math.sin(yaw)+dz*Math.cos(yaw))/Math.max(.0001,Math.hypot(dx,y-at.y,dz));
        // Body yaw is a weaker cue than the front normal of a text panel.
        facing=actor?.7+.3*clamp(normal*1.07,0,1):clamp(normal*1.18,0,1);
      }
      clarity+=w*edge*readable*facing*Math.min(1,m.fraction*(actor?1.16:1.04));
    }
    return clarity*6.2/Math.max(1.25,weight);
  }
  return {points,clarityOf};
}

// Recenter a lens on the projected group instead of averaging world
// coordinates. This accounts for a large person close to the camera and
// a distant supporting building having very different apparent sizes.
function frameCompany(points,eye,dir,ratio,focus,fov) {
  const aim=dir.clone(),up=new Vector3(0,1,0),tmp=new Vector3();
  if(Math.abs(aim.y)>.97)return;
  let tangent;
  for(let n=0;n<3;n++) {
    const right=new Vector3().crossVectors(aim,up).normalize();
    const vertical=new Vector3().crossVectors(right,aim);
    let l=Infinity,r=-Infinity,t=-Infinity,b=Infinity;
    for(const p of points){
      tmp.copy(p).sub(eye);
      const z=tmp.dot(aim);
      if(z<.12)return;
      const x=tmp.dot(right)/z,y=tmp.dot(vertical)/z;
      l=Math.min(l,x);r=Math.max(r,x);t=Math.max(t,y);b=Math.min(b,y);
    }
    tangent=Math.max((r-l)/ratio,t-b)/1.77;
    if(n===2)break;
    aim.addScaledVector(right,(l+r)*.5).addScaledVector(vertical,(b+t)*.5).normalize();
  }
  if(aim.dot(dir)<.91 || tangent>1)return;
  const target=eye.clone().addScaledVector(aim,focus).toArray();
  if(target.some(v=>Math.abs(v)>180||!Number.isFinite(v)))return;
  return {position:eye.toArray(),target,fov:clamp(2*Math.atan(tangent)/rad,Math.max(20,fov*.77),Math.max(64,fov))};
}

function envelope(geometry){
  const bounds=new Box3(),v=new Vector3();
  for(const {positions} of geometry.meshes){
    for(let i=0;i<positions.length;i+=3)bounds.expandByPoint(v.fromArray(positions,i));
  }
  if(bounds.isEmpty())return;
  return {bounds,at:bounds.getCenter(new Vector3()),span:bounds.getSize(new Vector3())};
}

// A model may name just the chassis or hull of a hand-built subject.
// For framing only, include contacting solids (wing, mast, canopy ...).
// Never grow across scenery, crowds, repeated rows or declared assemblies.
// A pre-grouped object or a copy already has an exact silhouette.
const solids=new Set(['loft','extrude','lathe','sweep','cylinder','cone','box','sphere','ring','pipe','coil']);
const fittings=new Set([...solids,'beam','pole','window','cloth','sign','awning','roof']);
function composite(geometry,groups,rows,a) {
  const root=rows?.get(groups[a]);
  if(!root || !solids.has(root.kind) || root.group || root.repeat || root.def) return 1;
  const seed=envelope(geometry[a]);
  if(!seed) return 1;
  const span=Math.max(...seed.span.toArray());
  if(span<.06 || span>18) return 1;
  const pad=clamp(span*.047,.012,.17);
  const stack=[seed.bounds.clone().expandByScalar(pad)],nearby=[];
  for(const [i,g] of groups.entries()) {
    const row=rows.get(g);
    if(i===a || !row || !fittings.has(row.kind) || row.repeat || row.group || row.def ||
       row.kind==='pole' && !row.height && !row.size || row.opacity<.2) continue;
    const candidate=envelope(geometry[i]);
    if(!candidate) continue;
    const {at,span:s,bounds}=candidate;
    if(Math.max(s.x,s.z)>1.5*span || s.y>1.8*span ||
       Math.hypot(at.x-seed.at.x,at.z-seed.at.z)>1.18*span ||
       bounds.min.y<seed.bounds.min.y-.53*span || bounds.max.y>seed.bounds.max.y+1.93*span ||
       // A broad flat support beneath a subject is part of the set.
       s.y<span*.18 && s.x*s.z>seed.span.x*seed.span.z*.78 &&
       at.y<seed.bounds.min.y+pad) continue;
    nearby.push({i,bounds});
  }
  for(const b of stack) {
    for(let n=nearby.length-1;n>=0;n--) {
      const {i,bounds}=nearby[n];
      if(!b.intersectsBox(bounds)) continue;
      stack.push(bounds.clone().expandByScalar(pad));
      nearby.splice(n,1);
      // These are temporary world-space buffers for the depth meter.
      // Keep marks indexed exactly as before without mutating any root.
      geometry[a].meshes.push(...geometry[i].meshes);
      geometry[i].meshes=[];
    }
  }
  return stack.length;
}

// The explicit hero opts into reframing. Compare nearby lenses with a depth
// buffer under a fixed work budget. Never move or rescale a piece, change a
// clip or overwrite the requested eye. The original shot wins any near tie.
export function directShot(groups,hero,actor,original,aspect=1,rows){
  const a=groups.indexOf(hero),b=groups.indexOf(actor);
  if(a<0)return;
  const geometry=collectSurfaces(groups,140000);
  if(!geometry)return;
  const count=composite(geometry,groups,rows,a);
  const subject=envelope(geometry[a]),figure=b>=0?envelope(geometry[b]):null;
  if(!subject)return;
  // A foreground character against a separate, elevated silhouette needs
  // a narrow strip of sky between them. Keep riders and attached actors
  // together, even if they project over many parts of their vehicle.
  const elevated=figure && count>1 && !subject.bounds.intersectsBox(figure.bounds) &&
    subject.at.y-figure.at.y>figure.span.y*.5;
  const anchor=figure??subject;
  const pivot=anchor.at;
  const focal=original.fov;
  const eye=new Vector3(...original.position);
  const initial=eye.clone().sub(pivot);
  const distance=initial.length();
  const far=new Vector3(...original.target);
  if(distance<.08||eye.distanceTo(far)<.02)return;
  const ratio=clamp(Number.isFinite(aspect)?aspect:1,.45,2.4);
  let champion,baseScore,baseMeasure,lost,cues,work=22500000,tried=0;
  function check(shot,penalty=0){
    if(work<=0)return;
    const pass=shotMeter(geometry,shot,ratio,82,work);
    if(!pass){work=0;return;}
    tried++;
    work-=pass.work;
    const first=pass.marks[a],second=b>=0?pass.marks[b]:null;
    lost??=landmarks(pass.marks,a,b);
    const cost=lost(pass.marks);
    if(!champion)cues=sceneCues(groups,rows,geometry,a,b,pass.marks,eye,ratio);
    let score=shotScore(first,second)-penalty-3.1*cost-6*cost**2;
    if(cues){
      score+=cues.clarityOf(pass.marks,shot);
      const root=rows.get(groups[a]);
      if(root?.kind==='kiosk') {
        const yaw=(root.yaw??0)*rad,dx=shot.position[0]-subject.at.x,dz=shot.position[2]-subject.at.z;
        score+=1.55*(Math.sin(yaw)*dx+Math.cos(yaw)*dz)/Math.max(.05,Math.hypot(dx,dz));
      }
    }
    if(count>1 && second?.screen && first.screen) {
      const [l,t,r,bottom]=first.screen,[x,y,right,feet]=second.screen;
      // Preserve air between a foreground figure and an elevated object.
      const overlap=Math.min(bottom,feet)-Math.max(t,y);
      const width=Math.min(r,right)-Math.max(l,x);
      const contact=elevated?Math.min(overlap+(feet-y)*.22,width+(right-x)*.16):Math.min(overlap,width)+.016;
      score-=clamp(contact,0,.14)*(elevated?29:10);
    }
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
  const angles=elevated?[0,-36,36,-72,72,-54,54]:
    cues?[0,-32,32,-53,53,-15,15]:[0,-15,15,-32,32];
  for(const angle of angles){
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
        if(cues && work>0) {
          const wide=frameCompany(cues.points,camera,center,ratio,(from+to)/2,focal);
          if(wide)check(wide,penalty+.04+.016*Math.abs(wide.fov-focal));
        }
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
  return {camera:changed?champion.shot:original,report:{changed,tried,...(count>1?{subjectParts:count}:{}),
    initial:baseMeasure,final:changed?champion.measure:baseMeasure}};
}

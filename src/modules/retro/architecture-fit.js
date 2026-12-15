import { primitiveSize } from './solid-fields.js';
import { instance } from './assembly.js';

const plain=o=>!o.def&&!o.label&&!o.group&&o.fit!==false&&!o.opening&&!o.wall&&
  !o.handle&&!o.panel&&!o.fill&&!o.pitch&&!o.roll&&!o.fixed&&!o.scatter;
const size=o=>primitiveSize(o).map(v=>v*(o.scale??1));
const unique=o=>!(o.repeat>1);
const epsilon=1e-5;
const round=n=>+n.toFixed(7);

function covers(deck,p,inset){
  const [w,,d]=size(deck);
  const x=p.x-deck.x,z=p.z-deck.z,turn=-(deck.yaw??0)*Math.PI/180;
  const c=Math.cos(turn),s=Math.sin(turn);
  return Math.abs(x*c+z*s)+inset<=w/2&&Math.abs(z*c-x*s)+inset<=d/2;
}

// On an open stage there is no implicit floor. Accept a slab whose lower
// face has been used as its origin only with two independent witnesses:
// planted feet AND a static support on the same datum inside its footprint.
function alignDeck(plan,items,changes){
  if(plan.ground!=='none'||!plan.actors?.length)return;
  const decks=[];
  for(const row of items){
    if(row.kind!=='box'||!plain(row)||!unique(row)||row.y==null)continue;
    const [w,h,d]=size(row),edge=Math.min(w,d);
    if(edge<2||h>.4||h<.018||h*6>edge)continue;
    const datum=row.y+h;
    const grounded=p=>!p.def&&!p.scatter&&!p.attach?.length&&unique(p)&&!p.targets?.leftFoot&&
       !p.targets?.rightFoot&&!['sit','eat'].includes(p.pose)&&Math.abs((p.y??0)-datum)<epsilon&&covers(row,p,.21);
    if(!plan.actors.some(grounded))continue;
    const support=items.find(p=>{
      if(p===row||!plain(p)||!['column','lamp','table','box','cylinder'].includes(p.kind)||!covers(row,p,.04))return false;
      const center=p.kind==='box'||p.kind==='cylinder';
      const bottom=center&&p.y!=null?p.y-size(p)[1]/2:p.y??0;
      return Math.abs(bottom-datum)<epsilon;
    });
    if(!support)continue;
    // Do not move a buried tier to the surface of an existing landing.
    if(items.some(p=>p!==row&&p.kind==='box'&&!p.def&&p.y!=null&&unique(p)&&
       Math.abs(p.y+size(p)[1]/2-datum)<epsilon&&covers(p,row,.26)))continue;
    decks.push({row,datum,support,h});
  }
  if(decks.length!==1)return;
  const {row,datum,support,h}=decks[0];
  if(Math.abs(datum-h/2)>180)return;
  row.y=round(datum-h/2);
  changes.push({kind:'deck',item:items.indexOf(row),support:items.indexOf(support),gap:round(h/2)});
}

function overBeam(o,beam){
  const [tx,,tz]=beam.end,dx=tx-beam.x,dz=tz-beam.z;
  const l2=dx*dx+dz*dz;
  if(l2<.01)return false;
  const t=((o.x-beam.x)*dx+(o.z-beam.z)*dz)/l2;
  const dist=Math.hypot(beam.x+t*dx-o.x,beam.z+t*dz-o.z);
  return t>=0&&t<=1&&dist<.25*(beam.radius??.04)*(beam.scale??1);
}

// Repeated vertical supports have the same head height. Only stretch
// when every member fits under one straight rail. Never change its axis.
function meetRails(items,changes){
  const beams=items.filter(o=>o.kind==='beam'&&plain(o)&&unique(o)&&!o.standoff&&!o.mirror&&
    o.end&&Math.abs(o.end[1]-(o.y??0))<epsilon);
  if(!beams.length)return;
  for(const [item,row] of items.entries()){
    if(!plain(row)||row.kind!=='column'||!(row.repeat>1)||row.step?.length===3&&row.step[1])continue;
    const [w,h,d]=size(row),base=row.y??0;
    if(h<1.6*Math.max(w,d))continue;
    const candidates=[];
    for(const beam of beams){
      const radius=(beam.radius??.04)*(beam.scale??1);
      const gap=(beam.y??0)-radius-base-h;
      if(gap<.001||gap>Math.min(.08,.091*h)||!overBeam(row,beam))continue;
      if(!Array.from({length:row.repeat},(_,j)=>instance(row,j)).every(o=>overBeam(o,beam)))continue;
      candidates.push({gap,beam,radius});
    }
    if(candidates.length!==1)continue;
    const {gap,beam,radius}=candidates[0];
    const height=round((h+gap+Math.min(.006,radius*.14))/(row.scale??1));
    if(height>110)continue;
    if(row.size)row.size[1]=height;else row.height=height;
    changes.push({kind:'rail',item,support:items.indexOf(beam),count:row.repeat,gap:round(gap)});
  }
}

// Match only a single centered cap and shaft. An explicit shape, or
// opting out on either part, preserves an intentionally different roof.
function roofFootprints(items,changes){
  for(const [item,roof] of items.entries()){
    if(roof.kind!=='roof'||!plain(roof)||!unique(roof)||roof.roofShape||!roof.size)continue;
    const [w,,d]=size(roof);
    if(Math.min(w,d)<Math.max(w,d)*.94)continue;
    const shafts=items.filter(o=>{
      if(o.kind!=='cylinder'||!plain(o)||!unique(o)||o.y==null||
        Math.hypot(o.x-roof.x,o.z-roof.z)>.002)return false;
      const [x,h,z]=size(o);
      return h>=1.65*x&&Math.abs(x-z)<.002&&w>=x&&d>=z&&w<1.7*x&&d<1.7*z&&
        Math.abs(o.y+h/2-(roof.y??0))<.003;
    });
    if(shafts.length!==1)continue;
    roof.roofShape='spire';
    changes.push({kind:'roof',item,support:items.indexOf(shafts[0])});
  }
}

export function fitArchitecture(plan){
  const changes=[];
  if(!plan.world||plan.snap===false||plan.slide||plan.swing||!plan.items?.length)return changes;
  alignDeck(plan,plan.items,changes);
  meetRails(plan.items,changes);
  roofFootprints(plan.items,changes);
  return changes;
}

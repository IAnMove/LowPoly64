// Writes the clips of the block rigs with the same motion that the fused
// characters use (src/modules/objects/skin-motion.js), so every character of
// the app plants its feet, winds up before a blow and leans into a run.
//
//   node scripts/forge-standard-clips.mjs          write the JSON files
//   node scripts/check-standard-clips.mjs          check them
//
// A rig is read from its skeleton. Its joints become a skeleton of the motion
// engine, which looks towards +Z. The rigs look towards -Z, so positions and
// turns go through half a turn around Y on the way in and on the way out.
import { readFileSync, writeFileSync } from 'node:fs';
import { Euler, Quaternion, Vector3 } from 'three';
import { clips, keyed, times } from '../src/modules/objects/skin-motion.js';
import { skeleton } from '../src/modules/objects/skin-rig.js';

const read=path=>JSON.parse(readFileSync(path,'utf8'));
const flip=v=>[-v[0],v[1],-v[2]],unflip=q=>[-q[0],q[1],-q[2],q[3]],back=q=>[-q[0],-q[1],-q[2],q[3]];
const mix=(a,b,k)=>new Quaternion(...a).slerp(new Quaternion(...b),k).toArray();
const onto=(a,b)=>new Quaternion().setFromUnitVectors(new Vector3(...a).normalize(),new Vector3(...b).normalize()).toArray();
const wave=(u,k=1,shift=0)=>Math.sin(2*Math.PI*(k*u-shift)),clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));

// ── Moves that only the block rigs have ───────────────────────────
// Same units as the engine: leg lengths and degrees.
const jobs=({arms})=>{
  const right=arms.find(l=>l.side>0),stand=()=>({at:[0,0,0]});
  // Feet apart, the left one in front, to swing a tool.
  const brace=(u,a=.08,b=.92)=>l=>{
    const k=keyed(u,[[0,0],[a,1],[b,1],[1,0]]),lift=.1*(Math.sin(Math.PI*clamp(u/a))+Math.sin(Math.PI*clamp((u-b)/(1-b))));
    return {at:[l.side*.06*k,(l.side<0?1:.4)*lift*(u<a||u>b?1:0),(l.side<0?.24:-.22)*k],pitch:l.side>0?12*k:0};
  };
  return [
    {name:'pickaxe',seconds:1.7,loop:true,pose:u=>{
      const up=keyed(u,[[0,0],[.12,.15],[.36,1],[.44,1.05],[.54,0],[1,0]]),hit=keyed(u,[[0,0],[.44,0],[.54,1],[.58,.93],[.63,1],[.76,.75],[.94,0],[1,0]]);
      return {move:[0,-.04+.03*up-.2*hit,-.1*up+.12*hit],turn:[-3*up+10*hit,6*up-5*hit,0],chest:[-15*up+30*hit,10*up-8*hit,0],look:[-12*up+14*hit,0,0],foot:brace(u),
        arm:l=>({up:[-20,0,0],to:[[[-l.side*.12,.85,-.45],clamp(up)],[[-l.side*.28,-.62,.75],clamp(hit)]],low:[-22*(1-clamp(up+hit))],flex:[74*up+8*hit,clamp(up+hit)],hand:[-24*up+18*hit]})};
    }},
    {name:'shovel',seconds:2.4,loop:true,pose:u=>{
      const dig=keyed(u,[[0,0],[.12,.5],[.22,.7],[.28,1.06],[.36,1],[.5,.3],[.62,0],[1,0]]),haul=keyed(u,[[0,0],[.36,0],[.52,.75],[.6,1.05],[.7,1],[.88,0],[1,0]]);
      return {move:[.08*haul,-.05-.24*dig,.06*dig],turn:[8*dig,-20*haul+6*dig,0],chest:[30*dig+4*haul,-30*haul+8*dig,-5*haul],look:[12*dig,-14*haul,0],foot:brace(u),
        arm:l=>({up:[-30,0,0],to:[[l.side>0?[-.1,-.9,.45]:[.3,-.72,.7],clamp(dig)],[l.side>0?[.1,-.62,.66]:[.55,-.25,.8],clamp(haul)]],low:[-34*(1-clamp(dig+haul))],flex:[(l.side>0?46:18)*dig+(l.side>0?66:26)*haul,clamp(dig+haul)],hand:[-12*haul]})};
    }},
    {name:'smoke',seconds:4.2,loop:true,pose:u=>{
      const lift=keyed(u,[[0,0],[.06,0],[.2,1],[.4,1],[.52,.18],[.86,.12],[1,0]]),puff=keyed(u,[[0,0],[.4,0],[.52,1],[.66,.7],[.8,0],[1,0]]),breath=keyed(u,[[0,0],[.2,0],[.38,1],[.6,-.6],[.8,0],[1,0]]),tap=keyed(u,[[0,0],[.72,0],[.75,1],[.78,0],[.81,1],[.85,0],[1,0]]);
      return {move:[-.06,-.035,0],turn:[0,3,2.4],chest:[-3*breath,-4*lift,-3],look:[-9*puff+3*lift,14*puff,3*puff],foot:l=>l.side<0?{at:[-.05,0,.12]}:stand(),
        arm:l=>l===right?{up:[-14*(1-lift),0,4],to:[[[.1,-.72,.62],lift]],low:[-30*(1-lift),0,-34*lift],flex:[128,lift],hand:[-18*lift+16*tap]}:{up:[14,0,-13],low:[-74,0,34],hand:[-10]}};
    }},
    {name:'sit',seconds:3.2,loop:false,pose:u=>{
      // It reaches back for the seat, lands, settles and looks around.
      const down=keyed(u,[[0,0],[.05,.02],[.25,1],[.29,.985],[.34,1],[1,1]]),lean=keyed(u,[[0,0],[.13,1],[.25,.4],[.34,0],[1,0]]),air=wave(u,3)*clamp((u-.4)*4);
      return {move:[0,-.625*down,-.12*down],turn:[16*lean-3*down,0,0],chest:[20*lean+4*down+1.2*air,0,0],look:[4*lean-air,keyed(u,[[0,0],[.42,0],[.52,18],[.66,15],[.78,-13],[.92,-10],[1,0]]),0],
        foot:l=>({at:[l.side*.05*down,0,.34*down+.02*lean]}),arm:l=>({up:[34*lean*(1-down)-36*down,0,l.side*(6*lean+3*down)],low:[-16*lean-34*down],hand:[8*down]})};
    }},
    {name:'sleep',seconds:4,loop:false,pose:u=>{
      // Down on one hand, then onto the back, and it breathes.
      const down=keyed(u,[[0,0],[.12,.42],[.2,.62],[.34,1],[1,1]]),flat=keyed(u,[[0,0],[.12,.06],[.2,.3],[.36,1],[1,1]]),air=wave(u,2,.2)*clamp((u-.45)*4);
      return {move:[0,-.965*down,-.18*flat],turn:[-86*flat,0,0],chest:[18*(down-flat)+4*flat-2.4*air,0,0],head:[22*(down-flat)+9*flat,8*flat,7*flat],slack:keyed(u,[[0,0],[.18,0],[.38,1],[1,1]]),
        leg:l=>({up:[l.side>0?-16:3,0,l.side*5],low:[l.side>0?30:6],foot:[16]}),foot:l=>({at:[l.side*.05*down,0,.3*down]}),
        arm:l=>({up:[26*(down-flat)-(l.side>0?18:4)*flat-3*air,0,l.side*(18*(down-flat)+(l.side>0?-4:24)*flat)],low:[-14*(1-flat)-(l.side>0?86:16)*flat,0,l.side>0?-46*flat:0]})};
    }},
  ];
};

// ── A rig as a skeleton of the engine ─────────────────────────────
function joints({bones}){
  const at=new Map(),by=new Map(bones.map(b=>[b.name,b]));
  const place=b=>{if(!at.has(b.name)){const p=b.parent?place(by.get(b.parent)):[0,0,0];at.set(b.name,p.map((v,a)=>v+(b.position?.[a]??0)));}return at.get(b.name);};
  bones.forEach(place);return at;
}
function engine(rig,{hips,chest,head,arms=[],legs,tail,wings=[]},options){
  const at=joints(rig),p=name=>flip(at.get(name)),parts=[],side=v=>v[0]>0?1:-1;
  const [h,c]=[p(hips),p(chest)],top=Math.max(...arms.map(([a])=>p(a)[1]),c[1]+.4*(p(head)[1]-c[1])),wide=Math.max(...[...arms,...legs].map(([a])=>Math.abs(p(a)[0])));
  const four=legs.length>2,root={lo:[-wide,four?h[1]-.5:h[1],four?-1:-.3],hi:[wide,four?h[1]+.6:Math.max(top,h[1]+.6),four?1:.3]};
  parts.push({kind:'head',side:0,from:p(head),to:[p(head)[0],p(head)[1]+.9,p(head)[2]]});
  const reach=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
  for(const [up,low,hand] of arms){const from=p(up);parts.push({kind:'arm',side:side(from),from,mid:p(low),to:p(hand),rest:0,load:0});}
  for(const [up,low] of legs){
    const from=p(up),front=!four||up.startsWith('ARM'),foot=[from[0],0,from[2]],ankle=[from[0],.1*from[1],from[2]];
    parts.push({kind:'leg',side:side(from),front,from,to:foot,ankle,mid:low?p(low):add(reach(from,ankle,.5),[0,0,front?.02:-.02]),toe:.14*from[1]});
  }
  if(tail){const from=p(tail[0]),next=p(tail[1]??tail[0]);parts.push({kind:'tail',side:0,from,to:tail[1]?add(next,next.map((v,i)=>v-from[i])):add(from,[0,.1,-.6])});}
  for(const w of wings){const from=p(w);parts.push({kind:'wing',side:side(from),from,to:add(from,[side(from),0,-.1])});}
  const bones=skeleton(root,parts,0),height=root.hi[1]+1.2;
  bones[0].at=h;bones[bones.chest].at=c;
  for(const l of parts)if(l.kind==='arm'){l.ankle=l.to;bones[l.end3].at=l.to;}
  return {bones,parts,at,list:clips(bones,height,{lead:1,raw:true,...options})};
}
const add=(a,b)=>a.map((v,i)=>v+b[i]);

// ── From the engine to the tracks of a rig ─────────────────────────
// "source" gives the turn of each rig bone in the world of the engine.
function tracks(rig,made,move,source,moved,limit=.026){
  const by=new Map(rig.bones.map(b=>[b.name,b])),order=rig.bones.filter(b=>source[b.name]),rows=new Map(order.map(b=>[b.name,[]])),slides=new Map(moved.map(([n])=>[n,[]]));
  for(const f of move.frames){
    const world=new Map(),of=b=>{
      if(!b)return [0,0,0,1];
      if(!world.has(b.name))world.set(b.name,source[b.name]?source[b.name](f,made):of(by.get(b.parent)));
      return world.get(b.name);
    };
    for(const b of order)rows.get(b.name).push(unflip(times(back(of(by.get(b.parent))),of(b))));
    for(const [n,bone] of moved)slides.get(n).push(flip(f.spot[bone(made)].map((v,a)=>v-made.bones[bone(made)].at[a])));
  }
  const out=[],when=move.when;
  for(const [target,list] of slides){
    if(!list.some(v=>v.some(c=>Math.abs(c)>.004)))continue;
    const keys=thin(when,list,.012),first=keys[0][1];
    // Position keys are measured from the first one, which is the rest pose.
    if(first.some(c=>Math.abs(c)>.001))keys.splice(0,1,[0,[0,0,0]],[.001,first]);else keys[0][1]=[0,0,0];
    out.push(track(target,'position',keys));
  }
  for(const [target,list] of rows){
    const turns=euler(list);
    if(turns.some(v=>v.some(c=>Math.abs(c)>.008)))out.push(track(target,'rotation',thin(when,turns,limit)));
  }
  return out;
}
const round=v=>+v.toFixed(3)+0;
const track=(target,property,keys)=>({target,property,interpolation:'linear',keyframes:keys.map(([time,value])=>({time:round(time),value:value.map(round)}))});
// Angles without jumps: of the two triples that give a turn, the closer one.
function euler(list){
  let last=[0,0,0];const near=(v,p)=>v+2*Math.PI*Math.round((p-v)/(2*Math.PI));
  return list.map(q=>{
    const e=new Euler().setFromQuaternion(new Quaternion(...q).normalize(),'XYZ'),a=[e.x,e.y,e.z],b=[e.x+Math.PI,Math.PI-e.y,e.z+Math.PI];
    const [m,n]=[a,b].map(t=>t.map((v,i)=>near(v,last[i]))),far=t=>t.reduce((s,v,i)=>s+Math.abs(v-last[i]),0);
    return last=far(m)<=far(n)+1e-6?m:n;
  });
}
function thin(when,list,limit){
  const keep=[0],split=(a,b)=>{
    let worst=limit,at=0;
    for(let i=a+1;i<b;i++){const t=(when[i]-when[a])/(when[b]-when[a]),e=Math.max(...list[i].map((v,k)=>Math.abs(list[a][k]+(list[b][k]-list[a][k])*t-v)));if(e>worst){worst=e;at=i;}}
    if(at){split(a,at);split(at,b);}else keep.push(b);
  };
  split(0,list.length-1);
  return keep.map(i=>[when[i],[...list[i]]]);
}

// ── The rigs ───────────────────────────────────────────────────────
const limbOf=(made,kind,side,front)=>made.parts.find(l=>l.kind===kind&&(!side||l.side===side)&&(front===undefined||l.front===front));
const bone=pick=>(f,made)=>f.world[pick(made)],chestOf=m=>m.bones.chest,headOf=m=>limbOf(m,'head').bone;
const chain=(names,kind,side)=>Object.fromEntries([[names[0],'bone'],[names[1],'lower'],[names[2],'end3']].filter(([n])=>n).map(([n,key])=>[n,bone(m=>limbOf(m,kind,side)[key])]));
// A limb of one piece points where the ankle of the engine goes.
const pole=(kind,side,front)=>(f,made)=>{const l=limbOf(made,kind,side,front),d=f.spot[l.end3].map((v,a)=>v-f.spot[l.bone][a]);return onto(l.ankle.map((v,a)=>v-l.from[a]),d);};
const body=(hips,chest,head,neck)=>({[hips]:bone(()=>0),[chest]:bone(chestOf),...(neck?{[neck]:(f,m)=>mix(f.world[m.bones.chest],f.world[headOf(m)],.45)}:{}),[head]:bone(headOf)});
const wings={WING_L:bone(m=>limbOf(m,'wing',1).bone),WING_R:bone(m=>limbOf(m,'wing',-1).bone)};
const four=()=>({
  shape:{hips:'BODY_REAR',chest:'BODY_FRONT',head:'HEAD',legs:[['ARM_L'],['ARM_R'],['LEG_L'],['LEG_R']],tail:['TAIL_BASE','TAIL_TIP'],wings:['WING_L','WING_R']},
  source:{...body('BODY_REAR','BODY_FRONT','HEAD','NECK'),ARM_L:pole('leg',1,true),ARM_R:pole('leg',-1,true),LEG_L:pole('leg',1,false),LEG_R:pole('leg',-1,false),
    TAIL_BASE:bone(m=>limbOf(m,'tail').chain[0]),TAIL_TIP:bone(m=>limbOf(m,'tail').chain[2]),...wings},
  moved:[['BODY_FRONT',chestOf]],options:{leap:.7,stiff:.4},
});
const people=(l,r,names)=>({shape:{hips:names.hips,chest:names.chest,head:names.head,arms:[l.arm,r.arm],legs:[l.leg,r.leg]},moved:[[names.hips,()=>0]],
  source:{...body(names.hips,names.chest,names.head),...chain(l.arm,'arm',l.side),...chain(r.arm,'arm',r.side),...chain(l.leg,'leg',l.side),...chain(r.leg,'leg',r.side)}});
const standard=s=>({arm:[s+'_Upper_Arm',s+'_Lower_Arm',s+'_Hand'],leg:[s+'_Upper_Leg',s+'_Lower_Leg',s+'_Foot'],side:s==='Left'?-1:1});
const plain=s=>({arm:['ARM_'+s+'_UPPER','ARM_'+s+'_LOWER','HAND_'+s],leg:['LEG_'+s+'_UPPER','LEG_'+s+'_LOWER','FOOT_'+s],side:s==='L'?1:-1});
const same=list=>list.map(name=>[name,name]);
const rigs={
  humanoid_standard:{...people(standard('Left'),standard('Right'),{hips:'Hips',chest:'Spine',head:'Head'}),
    // The apex is .85 units. The consoles add their own flight between .2 and .8 s.
    options:{leap:.3375,extra:jobs},names:[...same(['idle','walk','run']),['hurt','hit'],['die','fall'],...same(['wave','jump','smoke','pickaxe','shovel','sit','sleep','cheer','attack','talk','dance'])]},
  humanoid_default:{...people(plain('L'),plain('R'),{hips:'PELVIS',chest:'SPINE',head:'HEAD'}),options:{leap:.4,extra:jobs,lead:-1},names:[...same(['idle','walk','run','attack']),['hurt','hit'],['die','fall'],...same(['jump','wave','talk','cheer','dance'])],keep:['bow_draw','bow_shoot']},
  quadruped_mascot:{...four(),names:same(['idle','walk','run','jump','cheer'])},
  quadruped_monster:{...four(),names:[...same(['idle','walk','run']),['hurt','hit'],['die','fall'],...same(['attack','jump'])]},
  bird_simple:{shape:{hips:'BODY',chest:'BODY',head:'HEAD',legs:[['LEG_L'],['LEG_R']],tail:['TAIL'],wings:['WING_L','WING_R']},
    source:{BODY:(f,m)=>mix(f.world[0],f.world[m.bones.chest],.5),HEAD:bone(headOf),LEG_L:pole('leg',1),LEG_R:pole('leg',-1),TAIL:bone(m=>limbOf(m,'tail').chain[1]),...wings},
    moved:[['BODY',()=>0],...[1,-1].map(s=>['LEG_'+(s>0?'L':'R'),m=>limbOf(m,'leg',s).bone])],options:{leap:.8},names:same(['idle','walk','run','jump','cheer'])},
};
const write=(path,data)=>writeFileSync(path,JSON.stringify(data,null,2).replace(/\{\s+"time": ([-\d.]+),\s+"value": \[\s+([-\d.]+),\s+([-\d.]+),\s+([-\d.]+)\s+\]\s+\}/g,'{ "time": $1, "value": [$2, $3, $4] }')+'\n');

export function forge(id){
  const path='src/data/skeletons/'+id+'.json',rig=read(path),{shape,source,moved,options,names,keep=[]}=rigs[id];
  const made=engine(rig,shape,options),moves=new Map(made.list.map(m=>[m.name,m]));
  const list=names.map(([name,from])=>{const m=moves.get(from);return {name,duration:round(m.seconds),loop:m.loop,tracks:tracks(rig,made,m,source,moved)};});
  return {path,rig,list:[...list,...rig.animations.filter(a=>keep.includes(a.name))]};
}
if(process.argv[1].endsWith('forge-standard-clips.mjs'))for(const id of Object.keys(rigs)){
  const {path,rig,list}=forge(id);
  // One jump is one jump. The game that plays it decides when to repeat it.
  for(const clip of list)if(clip.name==='jump'||clip.name==='attack')clip.loop=false;
  rig.animations=list;write(path,rig);
  if(id==='humanoid_standard'){const library='src/data/animations/humanoid_standard.json';write(library,{...read(library),clips:list});}
  console.log(id,list.map(c=>c.name+' '+c.tracks.reduce((s,t)=>s+t.keyframes.length,0)).join(', '));
}

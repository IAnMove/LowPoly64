import test from 'node:test';
import assert from 'node:assert/strict';
import { figure } from '../object-api.js';
import { buildSkinGLB } from '../src/modules/objects/object-skin.js';
import { keyed, times, turn } from '../src/modules/objects/skin-motion.js';

const guard=['trunk #8FA3B8:metal 40x34x26','head #E9B98F:skin 28x25x25','legs #3B4458 34x11 foot #59636F','arms #8FA3B8 36x8 down hand #7A5230','armR carry','eyes #FFF8E9 6 pupil #3E7FA8','hair #B5452C 34 long','cape #A8323A 66x46',
  '+ palo #7A5230:wood path @handR+0-20+0,4 @handR+0+44+0,4','+ maza #59636F:metal box @handR+0+48+0 20,12,12'];
const beast=['stance four','trunk #6B7F4A 26x22x54','neck #6B7F4A 24x11','head #7E9156 17x15x22 snout 12x9 #C9B98A','legs #4F5D3A 34x7','tail #C9B98A 30x7 up'];
const jelly=['stance float','trunk #7B5CC2 26x40x40','eyes #F7F1FF 9 pupil #22143A','head #A07BE0 30x54x54','+ t1* #A07BE0 path @hip+8+6+0,6 @hip+12-12+2,5 @hip+9-32-3,1'];

const open=lines=>{
  const plan=figure({figure:lines});assert.equal(plan.ok,true,JSON.stringify(plan.issues));
  const built=buildSkinGLB(plan.design,{joints:plan.joints,look:'psx'}),{glb}=built,b=Buffer.from(glb.buffer,glb.byteOffset,glb.byteLength),size=b.readUInt32LE(12),doc=JSON.parse(b.subarray(20,20+size));
  const data=id=>{const a=doc.accessors[id],v=doc.bufferViews[a.bufferView],n={SCALAR:1,VEC3:3,VEC4:4}[a.type],byte=a.componentType===5121;
    return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,k)=>{const at=28+size+v.byteOffset+(a.byteOffset??0)+(i*n+k)*(byte?1:4);return byte?b.readUInt8(at):b.readFloatLE(at);}));};
  const up=new Map();doc.nodes.forEach((n,i)=>n.children?.forEach(c=>up.set(c,i)));
  const id=name=>{const i=doc.nodes.findIndex(n=>n.name===name);assert.ok(i>=0,name+' in '+built.skin.bones);return i;};
  // Where a bone is at one moment of a clip.
  const place=(clip,name,time)=>{
    const a=doc.animations.find(x=>x.name===clip),at=(node,path,rest)=>{
      const c=a.channels.find(x=>x.target.node===node&&x.target.path===path);if(!c)return rest;
      const t=data(a.samplers[c.sampler].input).flat(),v=data(a.samplers[c.sampler].output);let i=0;while(i<t.length-2&&t[i+1]<time)i++;
      const k=Math.max(0,Math.min(1,(time-t[i])/(t[i+1]-t[i]))),s=path==='rotation'&&v[i].reduce((n,x,j)=>n+x*v[i+1][j],0)<0?-1:1,out=v[i].map((x,j)=>x*(1-k)+s*v[i+1][j]*k),l=path==='rotation'?Math.hypot(...out):1;
      return out.map(x=>x/l);
    };
    const world=node=>{const n=doc.nodes[node],move=at(node,'translation',n.translation),q=at(node,'rotation',[0,0,0,1]);if(!up.has(node))return {p:move,q};const w=world(up.get(node));return {p:turn(w.q,move).map((v,k)=>v+w.p[k]),q:times(w.q,q)};};
    return world(id(name));
  };
  const clip=name=>{const a=doc.animations.find(x=>x.name===name);return {...a.extras,seconds:Math.max(...a.samplers.map(s=>data(s.input).at(-1)[0]))};};
  return {doc,data,place,clip,id,built};
};
const made=new Map(),get=(key,lines)=>{if(!made.has(key))made.set(key,open(lines));return made.get(key);};

test('a planted foot moves back exactly as fast as the clip says it walks',()=>{
  for(const [key,lines,feet] of [['guard',guard,['leg_left_foot','leg_right_foot']],['beast',beast,['foreleg_left_foot','hindleg_right_foot']]]){
    const m=get(key,lines),{speed,seconds}=m.clip('walk');
    assert.ok(speed>0);
    for(const foot of feet){
      const track=Array.from({length:61},(_,i)=>m.place('walk',foot,i/60*seconds).p),low=Math.min(...track.map(p=>p[1])),height=.02;
      let planted=0;
      for(let i=1;i<track.length;i++)if(track[i][1]<low+.004&&track[i-1][1]<low+.004){
        planted++;assert.ok(Math.abs((track[i-1][2]-track[i][2])/(seconds/60)-speed)<speed*.35,foot+' '+i);
      }
      assert.ok(planted>12,foot+' '+planted+' '+height);
    }
  }
});

test('knees bend forward and never past straight',()=>{
  const m=get('guard',guard),{seconds}=m.clip('run');
  for(let i=0;i<30;i++){
    const t=i/30*seconds,[hip,knee,foot]=['leg_left','leg_left_low','leg_left_foot'].map(n=>m.place('run',n,t).p),line=foot.map((v,k)=>v-hip[k]),k=((knee[1]-hip[1])*line[1]+(knee[2]-hip[2])*line[2])/(line[1]**2+line[2]**2);
    assert.ok(knee[2]-hip[2]-k*line[2]>-.01,'frame '+i);
  }
});

test('capes and long hair trail behind a runner and hang when at rest',()=>{
  const m=get('guard',guard),back=(clip,t)=>{const a=m.place(clip,'cape',t).p,b=m.place(clip,'cape_3',t).p;return Math.atan2(a[2]-b[2],a[1]-b[1])*180/Math.PI;};
  assert.ok(back('run',.3)>back('idle',1)+25,back('run',.3)+' '+back('idle',1));
  assert.ok(m.built.skin.bones.includes('hair_2'));
});

test('everything a hand holds hangs from that hand',()=>{
  const m=get('guard',guard),{attributes}=m.doc.meshes[0].primitives[0],p=m.data(attributes.POSITION),j=m.data(attributes.JOINTS_0),w=m.data(attributes.WEIGHTS_0),hand=m.doc.skins[0].joints.indexOf(m.id('arm_right_hand'));
  const x=Math.min(...p.map(v=>v[0])),high=p.map((v,i)=>i).filter(i=>p[i][0]<x+.2&&p[i][1]>Math.max(...p.map(v=>v[1]))*.86);
  const mace=high.filter(i=>j[i][0]===hand&&w[i][0]>.99);
  assert.ok(mace.length>=8,String(mace.length));
});

test('a creature without legs floats and its tentacles bend on their own',()=>{
  const m=get('jelly',jelly);
  assert.ok(['strand_left','strand_left_3','strand_right'].every(n=>m.built.skin.bones.includes(n)),String(m.built.skin.bones));
  const y=Array.from({length:24},(_,i)=>m.place('idle','root',i/24*4.8).p[1]),rest=m.doc.nodes[m.id('root')].translation[1];
  assert.ok(Math.min(...y)>rest&&Math.max(...y)-Math.min(...y)>.02);
});

test('keys settle at each pose and never overshoot',()=>{
  const rows=[[0,0],[.3,1],[.6,1],[1,-2]];
  for(let i=0;i<=100;i++){const v=keyed(i/100,rows);assert.ok(v<=1+1e-9&&v>=-2-1e-9);}
  assert.equal(keyed(.45,rows),1);
  assert.deepEqual(keyed(1,[[0,[0,1]],[1,[2,3]]]),[2,3]);
});

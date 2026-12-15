import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { slideObstructions } from '../src/modules/retro/slide-space.js';
import { callSet } from '../server/agent/set-drafts.js';
import { blockMesh } from '../src/modules/retro/block-mesh.js';
import { instance } from '../src/modules/retro/assembly.js';
import { beam, actorTargets } from '../src/modules/retro/targets.js';
import { resolveSet } from '../src/modules/retro/layout.js';

const validate=args=>validateToolArguments('compose_set',args);
const near=(a,b)=>assert.ok(new Vector3(...a).distanceTo(new Vector3(...b))<1e-6);
const block={kind:'box',x:0,z:0,size:[4,3,2]};
const opening={width:.94,height:1.9,sill:.2,offset:.34};

test('a real cut goes through a flat panel or one face of a hollow volume in every direction',()=>{
  for(const [side,x,z] of [['front',0,1],['back',0,-1],['left',-1,0],['right',1,0]]){
    const outside=new Vector3(x,0,z);
    for(const wall of [.08,undefined]){
      const spec=validate({items:[{...block,wall,opening:{...opening,side}}]}).items[0];
      const {faces,vertices}=blockMesh(spec);
      const points=vertices.map(p=>new Vector3(...p));
      const hit=(offset,h)=>{
        const start=outside.clone().multiplyScalar(5);
        start[x?'z':'x']=offset;
        start.y=h;
        const ray=new Ray(start,outside.clone().negate());
        return Math.min(...faces.map(f=>{
          const p=ray.intersectTriangle(...f.map(i=>points[i]),false,new Vector3());
          return p?start.distanceTo(p):Infinity;
        }));
      };
      assert.equal(hit(.37,0)<5,false);
      assert.equal(hit(-.42,.09)<5,true);
      assert.equal(hit(.37,.91)<5,true);
      assert.equal(hit(.37,-1.45)<5,true);
      if(wall)assert.ok(Math.abs(hit(.37,.09)-(5+(x?2:1)-wall))<1e-6);
      else assert.equal(hit(.37,.09),Infinity);
    }
  }
  for(const cut of [{...opening,width:5},{...opening,side:'top'},{...opening,offset:.4,extra:1}]){
    assert.throws(()=>validate({items:[{...block,opening:cut}]}));
  }
});

test('a raised beam keeps its mounts in place and the palm tracks its actual bar, even when mirrored or repeated',()=>{
  const bar={kind:'beam',x:.4,y:1.21,z:-.22,end:[.4,1.21,.22],radius:.022,standoff:[.09,0,0],label:'rail'};
  const actor={x:.94,z:0,yaw:-90,targets:{rightHand:'rail',leftHand:'rail'}};
  const args=validate({items:[bar],actors:[actor]});
  const solved=resolveSet(args).plan;
  assert.deepEqual(solved.items,args.items);
  const {goals}=actorTargets(solved.items,actor);
  near(goals.leftHand,[.158,1.21,.45]);
  near(goals.rightHand,[-.158,1.21,.45]);
  near(beam({...bar,mirror:true}).start.toArray(),[.31,1.21,-.22]);
  const around=instance({...bar,repeat:4,around:[0,0]},1);
  near(around.standoff,[0,0,-.09]);
  near(beam(around).start.toArray(),[-.22,1.21,-.49]);
  assert.deepEqual(bar.standoff,[.09,0,0]);
  for(const invalid of [{...block,standoff:[.1,0,0]},{...bar,standoff:[0,0,.24]},
    {...bar,standoff:[.08,0]},{...bar,standoff:[0,.009,0]}]){
    assert.throws(()=>validate({items:[invalid]}));
  }
  const rack={...bar,repeat:24,step:[1,0]};
  assert.throws(()=>validate({items:Array.from({length:5},()=>rack)}),/320/);
});

test('sliding panel preflight finds a thin obstruction between frames and allows a full cut',async()=>{
  const moving={kind:'box',label:'panel',x:0,y:1,z:0,size:[.016,.26,.003]};
  const stop={kind:'box',x:1.415,y:1,z:0,size:[.002,.16,.12]};
  const args=validate({items:[moving,stop],slide:{part:'panel',by:[23,0,0]}});
  const [hit]=slideObstructions(args);
  assert.equal(hit.path,'/items/0');
  assert.equal(hit.obstacle,'/items/1');
  assert.ok(hit.travel>.06&&hit.travel<.062);
  const calls=[];
  const route=async(name,args)=>{calls.push(args);return {ok:true};};
  const err=await callSet(route,args);
  assert.equal(err.error.details[0].keyword,'slideOverlap');
  assert.equal(calls.length,0);
  const fixed=await callSet(route,{fix:{draft:err.error.draft,changes:{'/items/0/z':.071}}});
  assert.equal(fixed.ok,true);
  assert.equal(calls.length,1);
  assert.deepEqual(slideObstructions({...args,snap:false}),[]);
  assert.deepEqual(slideObstructions({...args,items:[moving,{...stop,fit:false}]}),[]);
  assert.deepEqual(slideObstructions({...args,items:[moving,{...stop,z:.0615}]}),[]);
  const cut={...stop,size:[.02,.7,.5],opening:{side:'right',width:.41,height:.53,sill:.07}};
  assert.deepEqual(slideObstructions(validate({...args,items:[moving,cut]})),[]);
  assert.equal(slideObstructions(validate({...args,items:[moving,{...cut,y:1.19}]})).length,1);
});

test('clearances use the same coordinates as nested, turned and mirrored assemblies and exclude carried siblings',()=>{
  const leaf={kind:'box',def:'piece',size:[.5,.72,.05],x:-.64,y:1,z:.02,label:'panel'};
  const handle={kind:'box',def:'piece',x:-.61,y:1,z:.04,size:[.08,.12,.08]};
  const stop={kind:'box',def:'piece',x:.36,y:1,z:0,size:[.05,1,.12],fixed:true};
  const pose={kind:'copy',x:4,z:1,of:'piece',yaw:90,scale:1.2,mirror:true,label:'placed'};
  const plan=validate({items:[leaf,handle,stop,pose],slide:{part:'placed',by:[0,0,1.3]}});
  const overlaps=slideObstructions(plan);
  assert.equal(overlaps.length,1);
  assert.equal(overlaps[0].obstacle,'/items/2');
  assert.ok(overlaps[0].travel>.65&&overlaps[0].travel<.69);
  assert.deepEqual(slideObstructions({...plan,slide:{...plan.slide,by:[0,0,-1.3]}}),[]);
  assert.deepEqual(slideObstructions({...plan,items:[leaf,handle,{...stop,fixed:false},pose]}),[]);
  assert.deepEqual(slideObstructions({...plan,items:[leaf,handle,{...stop,z:.17},pose]}),[]);
});

test('sliding bevels hit sideways cylinders, with diagnostics only for literal plans',async()=>{
  const shell={kind:'box',x:0,y:1,z:0,size:[4,2,2],wall:.12,opening:{width:1,height:1.75}};
  const panel={kind:'box',def:'unit',x:0,y:.875,z:0,size:[1,1.75,.08],bevel:.025};
  const copy={kind:'copy',of:'unit',x:0,y:.12,z:1.1,label:'move'};
  const cylinder={kind:'cylinder',x:1.2,y:.08,z:.89,size:[.8,.14,.8],roll:90};
  const plan=validate({items:[shell,panel,copy,cylinder],slide:{part:'move',by:[1.05,0,0]}});
  const [hit]=slideObstructions(plan);
  assert.equal(hit.obstacle,'/items/3');
  assert.match(hit.message,/cylinder axle/);
  const route=async(name,args)=>({ok:true,args});
  const bad=await callSet(route,plan);
  assert.equal(bad.error.details[0].keyword,'slideOverlap');
  const fixed=await callSet(route,{fix:{draft:bad.error.draft,changes:{'/items/3/roll':null,'/items/3/pitch':90}}});
  assert.equal(fixed.ok,true);
  const literal={...plan,snap:false};
  assert.deepEqual(slideObstructions(literal),[]);
  assert.deepEqual(slideObstructions(literal,{reportLiteral:true}),[hit]);
  assert.deepEqual((await callSet(route,literal)).args,literal);
  assert.deepEqual(slideObstructions({...plan,items:[shell,panel,copy,{...cylinder,fit:false}]}),[]);
});

test('a panel may cross an empty corner of the cylinder bounds without touching a facet',()=>{
  const panel={kind:'box',x:0,y:.41,z:0,size:[.07,.04,.006],label:'panel'};
  const stop={kind:'cylinder',x:1.26,y:0,z:0,size:[1,.2,1],pitch:90};
  const hits=x=>slideObstructions(validate({items:[panel,stop],slide:{part:'panel',by:[x,0,0]}}));
  assert.equal(hits(.82).length,0);
  assert.equal(hits(.99).length,1);
});

test('a diagonal sliding panel can move away from a wall without bypassing the sweep check',()=>{
  const leaf={kind:'box',x:0,y:.5,z:0,label:'p',size:[1,1,.04]};
  const wall={kind:'box',x:.9,y:.5,z:0,size:[.25,1,.12]};
  const check=dz=>slideObstructions(validate({items:[leaf,wall],slide:{part:'p',by:[1,0,dz]}}));
  assert.equal(check(.025).length,1);
  assert.equal(check(.5).length,0);
});

test('a panel collision can suggest one opt-in change to the placed copy, never its template',async()=>{
  const moving={kind:'box',def:'unit',x:0,y:.5,z:0,size:[1,1,.05]};
  const copy={kind:'copy',of:'unit',x:0,y:0,z:.019,label:'unit1'};
  const obstacles=[{kind:'box',x:.9,y:.5,z:0,size:[.45,.8,.07]},
    {kind:'box',x:1.55,y:.5,z:0,size:[.18,.87,.10]}];
  const args={items:[moving,copy,...obstacles],slide:{part:'unit1',by:[1.23,0,0]}};
  const source=structuredClone(args),calls=[];
  const route=async(name,value)=>{calls.push(value);return {ok:true}};
  const rejected=await callSet(route,args);
  const changes=rejected.error.details[0].changes;
  assert.deepEqual(Object.keys(changes),['/items/1/z']);
  assert.ok(changes['/items/1/z']>.075&&changes['/items/1/z']<.08);
  assert.deepEqual(args,source);
  assert.equal(calls.length,0);
  assert.equal((await callSet(route,{fix:{draft:rejected.error.draft,changes}})).ok,true);
  assert.deepEqual(calls[0].items[0],source.items[0]);
  assert.deepEqual(calls[0].slide,args.slide);
  assert.deepEqual(slideObstructions(calls[0]),[]);
  const fixture={...moving,x:4,fixed:true};
  const next=await callSet(route,{...args,items:[...args.items,fixture]});
  assert.equal(next.error.details[0].changes,undefined);
  const deep={...obstacles[1],size:[.6,.6,1.3]};
  const blocked=await callSet(route,{...args,items:[...args.items,deep]});
  assert.equal(blocked.error.details[0].changes,undefined);
});

test('a suggested standoff must clear every ledge, including a 1 mm residual overlap',async()=>{
  const moving={kind:'box',label:'panel',x:0,y:0,z:.06,size:[1,1,.06],bevel:.025};
  const ledges=[
    {kind:'box',x:1,y:0,z:.04,size:[.2,.25,.04]},
    {kind:'box',x:1,y:.3,z:.037,size:[.2,.16,.04]},
  ];
  const slide={part:'panel',by:[1.5,0,0]};
  const plan={items:[moving,...ledges],slide};
  const result=await callSet(async()=>{throw Error('must not mount')},plan);
  const z=result.error.details[0].changes['/items/0/z'];
  assert.ok(z>=.0919);
  const check=value=>slideObstructions({...plan,items:[{...moving,z:value},...ledges]});
  assert.equal(check(.089).length,1);
  assert.equal(check(.09).length,0);
  assert.equal(check(z).length,0);
});

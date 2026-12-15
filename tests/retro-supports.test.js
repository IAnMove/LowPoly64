import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { actorTargets } from '../src/modules/retro/targets.js';
import { blendFace } from '../src/modules/retro/face-map.js';
import { stripGeometry, fitRails, singleRail } from '../src/modules/retro/path-strip.js';
import { resolveSet } from '../src/modules/retro/layout.js';
import { targetPath } from '../src/modules/retro/assembly.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

const driver=JSON.parse(readFileSync(new URL('../src/data/psx/retro-plans.json',import.meta.url)))['flash-maquinista'].plan.args;
const verify=args=>validateToolArguments('compose_set',args);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' != '+y);

test('a smiling mouth preserves the moustache, beard and cheeks of the chosen identity',()=>{
  const size=128;
  const cells=new Map([0,1,3].map(id=>[id,new Uint8ClampedArray(size*size*4).fill(id===1?238:35)]));
  for(const id of [0,3]){
    const pixels=blendFace(cells,id,size,undefined,{mouth:'smile'},'grin');
    const light=(x,y)=>pixels[4*(y*size+x)];
    assert.equal(light(64,79),35);
    assert.equal(light(64,95),238);
    assert.equal(light(26,94),35);
    assert.equal(light(64,116),35);
  }
});

test('named spherical grips carry a local surface normal and track the support through a full turn',()=>{
  const {items,actors:[a]}=verify(driver);
  const path=targetPath(items,'lever');
  for(let n=0;n<=128;n++){
    const roll=20*Math.sin(n*Math.PI/64),angle=roll*Math.PI/180;
    const turn={path,pose:{...path.at(-1),roll}};
    const {goals,grips}=actorTargets(items,a,1,turn);
    const {normal,radius}=grips.rightHand;
    near(radius,.0775);
    near(Math.hypot(...normal),1);
    const center=[-.4-Math.sin(angle)*.55,1.23-a.y+Math.cos(angle)*.55,.5];
    center.forEach((v,i)=>near(goals.rightHand[i]-v,normal[i]*radius));
    assert.equal(grips.leftHand,undefined);
  }
});

test('grasp scales with the hand and ignores ellipsoids and oversized or tiny knobs',()=>{
  const target={label:'knob',kind:'sphere',x:-.13,y:.56,z:.2};
  const get=size=>actorTargets([{...target,size}],{x:0,z:0,scale:.5,targets:{rightHand:'knob'}}).grips.rightHand;
  near(get([.08,.08,.08]).radius,.08);
  for(const size of [.047,.115]){
    for(let i=0;i<36;i++){
      const row={...target,size:[size,size,size],roll:i*10};
      const grasp=actorTargets([row],{x:0,z:0,scale:.5,targets:{rightHand:'knob'}}).grips.rightHand;
      near(grasp.radius,size);
    }
  }
  for(const size of [[.25,.25,.25],[.1,.12,.1],[.02,.02,.02]])assert.equal(get(size),undefined);
});

test('the first driver draft now validates and assisted rails meet both wheels without moving the chassis',()=>{
  const literal=verify(driver),first=structuredClone(literal);
  first.paths.forEach(p=>{p.height=.1;});
  assert.deepEqual(verify(first),first);
  assert.deepEqual(resolveSet(literal).plan,literal);
  const {plan,adjustments}=resolveSet({...literal,snap:true});
  assert.deepEqual(plan,{...first,snap:true});
  assert.deepEqual(adjustments.rails,[{index:0,from:.2,to:.1,wheels:2},{index:1,from:.2,to:.1,wheels:2}]);
  assert.equal(resolveSet(plan).adjustments.rails,undefined);
  assert.deepEqual(literal.paths.map(p=>p.height),[.2,.2]);
});

test('only independent straight metal rails with consistent wheel supports move',()=>{
  const base={kind:'rail',points:[[-2,0],[3,0]],width:.15,height:.2};
  const wheel={kind:'cylinder',x:0,y:.6,z:0,size:[1,.11,1],roll:-90,yaw:90};
  assert.ok(singleRail(base));
  for(const row of [{cars:1},{width:3.2},{kind:'metro'},{kind:'strip'}])assert.ok(!singleRail({...base,...row}));
  const moved=(edit={},path={})=>fitRails([{...base,...path}],[wheel,{...wheel,x:1,...edit}]).length;
  assert.equal(moved(),1);
  for(const change of [{x:4},{y:.76},{x:0},{z:.3},{yaw:0},{roll:0},{repeat:2},{size:[1,.2,.3]}])assert.equal(moved(change),0);
  for(const path of [{height:1.6},{kind:'wall'},{cars:1},{points:[[-2,0],[0,2],[3,0]]}])assert.equal(moved({},path),0);
});

test('a strip has a closed, consistently wound section and sensible validation limits',()=>{
  const straight=(t,x=0,y=0)=>[x,y,4*t];
  const {vertices,faces,uvs}=stripGeometry(straight,1,4,.2,.1);
  assert.equal(faces.length,12);
  assert.equal(uvs.length,vertices.length);
  const center=new Vector3(0,.05,2);
  for(const face of faces){
    const [a,b,c]=face.map(i=>new Vector3(...vertices[i]));
    const normal=b.sub(a).cross(c.sub(a)).normalize();
    assert.ok(normal.dot(a.sub(center))>0);
  }
  const path={kind:'strip',points:[[0,0],[1,1],[2,0]],width:.02,height:.01};
  assert.deepEqual(verify({paths:[path]}).paths,[path]);
  for(const invalid of [{height:0},{width:0},{cars:2},{kind:'wall'},{kind:'rail',cars:1}]){
    assert.throws(()=>verify({paths:[{...path,...invalid}]}),{code:'VALIDATION_ERROR'});
  }
});

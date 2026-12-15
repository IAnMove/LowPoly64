import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {validateToolArguments} from '../src/modules/agent/tool-validation.js';
import {solidMesh} from '../src/modules/retro/solid-mesh.js';
import {applySetChanges} from '../server/agent/set-drafts.js';
import {shotMeter,collectSurfaces} from '../src/modules/retro/shot-meter.js';
import {directShot} from '../src/modules/retro/shot-director.js';
import {heroRow} from '../src/modules/retro/hero.js';
import {paintSky} from '../src/modules/retro/sky-paint.js';
import {directWorld} from '../src/modules/retro/world-colors.js';
import {inspectFrame} from '../scripts/inspect-flash-frame.mjs';

const validate=args=>validateToolArguments('compose_set',args);
const pose={position:[0,0,6],target:[0,0,0],fov:48};
const box=(x,y,z,w=1,h=1,d=1)=>{
  const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial());
  m.position.set(x,y,z);
  return m;
};

test('a loft has ordered sections, a bend and closed ends in native coordinates',()=>{
  const profile=[[-1,.1,.1,.2],[0,.8,.42,0],[.8,.73,.6,.1],[1,.1,.1,1]];
  const o={kind:'loft',profile,material:'metal',trim:'#f9a',x:0,z:0};
  const input={items:[o]},original=structuredClone(o);
  assert.deepEqual(validate(input),input);
  const a=solidMesh(o,'ps1'),b=solidMesh(o,'ps2');
  assert.ok(a.faces.length<b.faces.length);
  for(const geometry of [a,b]){
    const {faces,vertices,uvs}=geometry;
    assert.equal(vertices.length,uvs.length);
    assert.ok(uvs.flat().every(n=>n>=0&&n<=1));
    let volume=0;
    for(const f of faces){
      const [x,y,z]=f.map(n=>new T.Vector3(...vertices[n]));
      volume+=x.dot(y.clone().cross(z));
      assert.ok(y.sub(x).cross(z.sub(x)).lengthSq()>.00000001);
    }
    assert.ok(volume>0);
    const ys=vertices.filter(v=>v[2]===1).map(v=>v[1]);
    assert.ok(Math.abs(Math.max(...ys)-1.1)<.00001);
    assert.ok(Math.abs(Math.min(...ys)-.9)<.00001);
  }
  for(const p of [profile.slice().reverse(),[profile[0],profile[0]],[[1,1,1],[2,1,1]],
    [[0,-1,1,1],[1,1,1,1]],[[0,0,1,1],[1,1,1,1]]]){
    assert.throws(()=>validate({items:[{...o,profile:p}]}));
    assert.throws(()=>solidMesh({...o,profile:p},'ps1'));
  }
  const changed=applySetChanges(input,{'/items/0/profile':profile.slice(0,3)});
  assert.equal(validate(changed).items[0].profile.length,3);
  assert.deepEqual(o,original);
});

test('framing only addresses a placed group and honors unique labels and row zero',()=>{
  const o={kind:'box',x:0,z:1,def:'logo'};
  const a={kind:'copy',of:'logo',label:'frente',x:0,z:0};
  const b={kind:'copy',of:'logo',x:0,z:-2};
  const list=[a,b,o];
  assert.equal(heroRow(list,0),a);
  assert.equal(heroRow(list,1),b);
  assert.equal(heroRow(list,2),undefined);
  assert.equal(heroRow(list,'frente'),a);
  assert.equal(heroRow(list,'logo'),undefined);
  assert.equal(heroRow([b,o],'logo'),b);
  assert.doesNotThrow(()=>validate({items:list,hero:'frente'}));
  for(const hero of ['?',2,3,-1,false,'logo']){
    assert.throws(()=>validate({items:list,hero}));
  }
});

test('depth meter separates in-frame coverage from occlusion and respects parent transforms',()=>{
  const near=box(0,0,2),far=box(0,0,-2);
  const behind=box(0,0,10),empty=new T.Group();
  const objects=[near,far,behind,empty];
  const m=shotMeter(collectSurfaces(objects),pose,1,96);
  const [a,b,c,d]=m.marks;
  assert.equal(a.visible,a.outline);
  assert.equal(a.fraction,1);
  assert.ok(a.coverage>0&&a.coverage<.2);
  assert.ok(b.outline>0&&b.visible===0);
  assert.ok(c.behind>0&&c.screen==null&&c.visible===0);
  assert.equal(d.bounds,null);
  const root=new T.Group();
  root.position.set(1.65,0,0);root.add(near);
  const next=shotMeter(collectSurfaces([root,far]),pose);
  assert.equal(next.marks[1].fraction,1);
  assert.deepEqual(next,shotMeter(collectSurfaces([root,far]),pose));
  assert.equal(collectSurfaces(objects,1),undefined);
  assert.equal(shotMeter(collectSurfaces(objects),pose,1,96,1),undefined);
  assert.throws(()=>shotMeter([],pose,0,3));
  assert.throws(()=>shotMeter([{meshes:[{positions:[1,2,3],indices:[0,8,2]}]}],pose));
});

test('a wall crossing the camera plane is clipped, never dropped or reflected into the image',()=>{
  const p={positions:[-12,-12,0, 12,-12,0, 0,12,7]};
  const visible=shotMeter([{meshes:[p]}],pose,1,32);
  assert.equal(visible.marks[0].behind,1);
  assert.ok(visible.marks[0].coverage>.98);
  assert.throws(()=>inspectFrame(Buffer.alloc(6),pose,0));
  assert.throws(()=>inspectFrame(Buffer.alloc(32),pose));
});

test('the director can reveal a hidden object without changing the model or original camera',()=>{
  const wall=box(0,0,1,.95,1.3,.33),star=box(0,0,-2,.8,1,.65);
  const saved=structuredClone(pose);
  const original=star.position.clone();
  const res=directShot([wall,star],star,null,pose,1);
  assert.ok(res.report.tried>1&&res.report.tried<=121);
  assert.ok(res.report.changed);
  assert.equal(res.report.initial.hero.visible,0);
  assert.ok(res.report.final.hero.visible>.8);
  assert.deepEqual(res,directShot([wall,star],star,null,pose,1));
  assert.deepEqual(saved,pose);
  assert.deepEqual(star.position,original);
  assert.equal(directShot([wall],star,null,pose),undefined);
});

test('a change in skyline and aurora changes actual pixels on the same sky and lighting',()=>{
  const world=directWorld({palette:'jade',horizon:'spires',weather:'stars'},43,'night',pose,{});
  const sky=options=>paintSky({...world,...options},256,128);
  assert.notDeepEqual(sky({}),sky({horizon:'foundry'}));
  assert.notDeepEqual(sky({}),sky({weather:'aurora'}));
  for(const name of ['spires','foundry']){
    const a=sky({horizon:name}),b=sky({horizon:name});
    assert.deepEqual(a,b);
    assert.ok(a.every((v,i)=>i%4!==3||v===255));
  }
});

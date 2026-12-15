import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Ray, Vector3 } from 'three';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { separatedContact } from '../src/modules/objects/object-clearance.js';
import { resolveSet } from '../src/modules/retro/layout.js';
import { panelCamera } from '../src/modules/retro/panel-fit.js';
import { itemBasis } from '../src/modules/retro/targets.js';
import { solidMesh } from '../src/modules/retro/solid-mesh.js';

const accept=plan=>validateToolArguments('compose_set',plan);
function assembly(){
  const profile=[[0,-.12],[1,-.28],[1.2,.09],[0,.12]];
  return accept({era:'ps1',world:{art:'ink'},items:[
    {kind:'loft',x:0,y:0,z:0,def:'shell',profile:[[-.75,.5,.5,0],[.75,.5,.5,0]]},
    {kind:'extrude',x:.58,y:0,z:.1,def:'shell',depth:.08,profile},
    {kind:'extrude',x:-.58,y:0,z:.1,def:'shell',depth:.08,profile,mirror:true},
    {kind:'copy',of:'shell',x:2,y:1,z:-2,scale:1.75,yaw:110,pitch:18,label:'engine'},
  ]});
}
function shape(row,era){
  const mesh=solidMesh(row,era);
  const m=itemBasis(row).setPosition(row.x,row.y??0,row.z);
  return {...mesh,vertices:mesh.vertices.map(p=>new Vector3(...p).multiplyScalar(row.scale??1).applyMatrix4(m))};
}
// An independent check that an edge of the translated panel pierces a
// triangle of the hull. A mere overlap of their bounding boxes is insufficient.
function crosses(panel,hull){
  const hit=new Vector3(),ray=new Ray();
  for(const triangle of panel.faces)for(let i=0;i<3;i++){
    const p=panel.vertices[triangle[i]],q=panel.vertices[triangle[(i+1)%3]];
    ray.origin.copy(p);ray.direction.subVectors(q,p).normalize();
    for(const [a,b,c] of hull.faces){
      if(ray.intersectTriangle(hull.vertices[a],hull.vertices[b],hull.vertices[c],false,hit)&&
        hit.distanceTo(p)>1e-6&&hit.distanceTo(p)<p.distanceTo(q)-1e-6)return true;
    }
  }
  return false;
}

test('two mirrored work surfaces meet the hull at every resolution without disturbing the placement',()=>{
  for(const era of ['ps1','ps2','n64']){
    const input={...assembly(),era};
    const original=structuredClone(input);
    const {plan,adjustments}=resolveSet(input);
    const [fit]=adjustments.fits;
    assert.equal(fit.kind,'panels');
    assert.deepEqual(input,original);
    assert.deepEqual(plan.items[0],input.items[0]);
    assert.deepEqual(plan.items[3],input.items[3]);
    const body=shape(plan.items[0],era);
    for(const i of [1,2]){
      const raw=shape(input.items[i],era),next=shape(plan.items[i],era);
      assert.equal(crosses(raw,body),false);
      assert.equal(crosses(next,body),true);
      assert.equal(separatedContact(raw,body,{pairs:1}),undefined);
      assert.equal(separatedContact(next,body),undefined);
      assert.deepEqual(input.items[i].profile,plan.items[i].profile);
      assert.ok(Math.abs(fit.gaps[i-1]-.14)<1e-6);
    }
    const shot=panelCamera(plan,fit);
    assert.ok(shot.camera.every(Number.isFinite));
    assert.deepEqual(resolveSet(accept(plan)).plan,plan);
  }
});

test('one touching part, a busy mount, an intentional gap, a second copy or a moving assembly prevents the fit',()=>{
  for(const change of [
    p=>p.snap=false,p=>p.items[3].fit=false,p=>p.items[1].fit=false,p=>p.items[2].fixed=true,
    p=>p.items[1].x=.49,p=>p.items[2].x=-1,p=>p.items[1].label='named',
    p=>p.items[2].mirror=false,p=>p.items[2].profile=[[0,0],[1,.1],[.2,.4]],
    p=>p.slide={part:'engine',by:[0,.1,0],seconds:3},
    p=>p.items.push({...p.items[3],x:4,label:'second'}),
    p=>p.items.push({def:'shell',kind:'box',x:.58,y:0,z:.1,size:[.2,.2,.2]}),
    p=>p.items.push({...p.items[0],x:7}),
    p=>p.items.push({def:'shell',kind:'ring',x:.75,y:0,z:.1,radius:.1}),
  ]){
    const sample=assembly();
    change(sample);
    const {plan,adjustments}=resolveSet(sample);
    assert.deepEqual(plan.items,sample.items);
    assert.ok(!adjustments.fits?.some(f=>f.kind==='panels'));
  }
});

test('the unmoved Atocha receipt exposes two true gaps, both repaired by local assembly',()=>{
  const data=JSON.parse(readFileSync(new URL('../src/data/psx/flash-views.json',import.meta.url)));
  const input=data['flash-atocha'].plan.args;
  const {plan,adjustments}=resolveSet(input);
  const [fit]=adjustments.fits;
  assert.equal(fit.kind,'panels');
  assert.ok(fit.gaps.every(g=>g>.1&&g<.12));
  assert.deepEqual(plan.actors,input.actors);
  assert.deepEqual(plan.camera,input.camera);
  const hull=shape(plan.items[fit.support],plan.era);
  for(const i of [fit.item,fit.other]){
    assert.equal(crosses(shape(input.items[i],plan.era),hull),false);
    assert.equal(crosses(shape(plan.items[i],plan.era),hull),true);
  }
  assert.equal(resolveSet(plan).adjustments.fits,undefined);
  assert.deepEqual(resolveSet({...input,snap:false}).plan.items,input.items);
});

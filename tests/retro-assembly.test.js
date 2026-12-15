import test from 'node:test';
import assert from 'node:assert/strict';
import { instance,partsByName,gripPoint } from '../src/modules/retro/assembly.js';
import { isolate,listParts } from '../src/modules/retro/isolate.js';
import { blendFace } from '../src/modules/retro/face-map.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

const validate=args=>validateToolArguments('compose_set',args);
const piece={def:'ring light',kind:'ring',x:0,z:0,radius:.4,thickness:.02};
const stud={def:'lit stand',kind:'beam',x:0,z:0,end:[0,1.3,0]};
const light={def:'lit stand',kind:'copy',of:piece.def,x:0,y:1.55,z:0};
const stage={kind:'copy',of:light.def,x:2,z:0,around:[0,0],repeat:8,mirror:true};
const crew={x:1,z:0,face:'young',outfit:'knit',attach:[{of:piece.def,slot:'hand',scale:.2}]};
const plan={items:[piece,stud,light,stage],actors:[crew]};
test('hanging accessories have one nearby loop, unrelated circles keep their offsets',()=>{
  const loop={kind:'ring',x:0,z:0,y:.055,radius:.055,thickness:.008};
  const body={kind:'cylinder',x:0,z:0,y:-.33,radius:.07,size:[.14,.42,.14]};
  assert.deepEqual(gripPoint([loop,body]),[0,.055,0]);
  assert.equal(gripPoint([loop,loop,body]),undefined);
  assert.equal(gripPoint([piece,body]),undefined);
  assert.equal(gripPoint([loop]),undefined);
  assert.deepEqual(validate({items:[body]}),{items:[body]});
});
test('definitions are scoped, nested, reusable and preserved by solo view',()=>{
  assert.deepEqual(validate(plan),plan);
  assert.equal(partsByName(plan.items).size,2);
  assert.equal(listParts(plan).length,4);
  for(const entry of listParts(plan)){
    const solo=isolate(plan,entry.id);
    assert.deepEqual(validateToolArguments(solo.command,solo.args),solo.args);
  }
  assert.equal(isolate(plan,'actors-0').args.items.length,1);
  assert.equal(isolate(plan,'items-3').args.items.length,4);
  assert.equal(isolate(plan,'items-3').args.items[3].repeat,undefined);
  assert.equal(stage.repeat,8);
});
test('copy bounds include cycles, multiplicative cost, actor attachments and hidden definitions',()=>{
  for(const args of [
    {items:[piece]}, {items:[{...piece,kind:'copy',of:piece.def},stage]},
    {items:[stage]}, {actors:[crew]}, {items:[{...stud,of:'unknown'}]},
    {items:[{...piece,repeat:24,step:[1,0]},stud,light,{...stage,repeat:20}]},
    {items:[{...piece,repeat:24,step:[1,0]}],actors:[{...crew,scatter:2,repeat:12,attach:[...crew.attach,...crew.attach]}]},
    {items:[{...piece,def:'a'},{...light,def:'b',of:'a'},{...light,def:'c',of:'b'},
      {...light,def:'d',of:'c'},{...light,def:'e',of:'d'},{...light,def:'f',of:'e'},{...stage,of:'f'}]},
  ])assert.throws(()=>validate(args),{code:'VALIDATION_ERROR'});
});
test('linear, vertical and radial arrays transform both origin and endpoint',()=>{
  const row={kind:'beam',x:2,z:0,y:3,end:[3,4,0],repeat:4};
  const shifted=instance({...row,step:[1,.5,2]},2);
  assert.deepEqual([shifted.x,shifted.y,shifted.z],[4,4,4]);
  assert.deepEqual(shifted.end,[5,5,4]);
  const rotated=instance({...row,around:[0,0]},1);
  assert.equal(rotated.yaw,90);
  assert.ok(Math.abs(rotated.x)<1e-8);
  assert.equal(rotated.z,-2);
  assert.equal(rotated.end[2],-3);
  assert.equal(rotated.end[1],4);
  assert.deepEqual(row.end,[3,4,0]);
});
test('new face samples the requested regions while preserving other pixels and inputs',()=>{
  const size=64;
  const cells=new Map([0,1,2,3].map(key=>[key,new Uint8ClampedArray(4*size*size).fill(60+key*24)]));
  const options={eyes:'smile',nose:'freckles',mouth:'beard'};
  const pixels=blendFace(cells,0,size,'#ffffff',options);
  const at=(x,y)=>pixels[4*(y*size+x)];
  assert.equal(at(16,16),84);
  assert.equal(at(32,29),108);
  assert.equal(at(32,47),132);
  assert.equal(at(0,0),60);
  assert.equal(pixels[3],255);
  assert.equal(cells.get(0)[0],60);
  assert.deepEqual(pixels,blendFace(cells,0,size,'#ffffff',options));
});
test('prints only allow bounded path geometry and local data on both tools',()=>{
  const face={face:'smile',outfit:'knit',features:{eyes:'gentle',mouth:'young',iris:'#82d'}};
  const ink={pattern:'plaid',ink:'#cc6',art:'M0 0L32 16L0 32Z'};
  const design=fabric=>validateToolArguments('design_actor',{...face,fabric});
  assert.deepEqual(design(ink).fabric,ink);
  for(const bad of [{art:'M1 1L3 4'}, {art:'<img onload=x>'},{art:'M0 0L-3 4L5 811Z'},{url:'http://localhost'},{tiles:200}]){
    assert.throws(()=>design(bad),{code:'VALIDATION_ERROR'});
    assert.throws(()=>validate({items:[{...piece,def:undefined,finish:bad}]}),{code:'VALIDATION_ERROR'});
    assert.throws(()=>validate({actors:[{x:0,z:0,...face,fabric:bad}]}),{code:'VALIDATION_ERROR'});
  }
});

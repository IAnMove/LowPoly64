import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startSetTrial, finishSetTrial } from '../scripts/flash-trial.mjs';
import { checkReceipt, evidence, glbMotion, glbTranslations, planSource, rotationSummary } from '../scripts/flash-evidence.mjs';

const quaternion=angle=>[0,Math.sin(angle/2),0,Math.cos(angle/2)];
const spin=Array.from({length:17},(_,i)=>quaternion(i*Math.PI/8));

// Small, embedded fixture with a non-zero base offset and interleaved times.
function makeGlb(edit=()=>{}){
  const payload=Buffer.alloc(4+24*spin.length);
  const scene={
    asset:{version:'2.0'},nodes:[{name:'pivot'}],buffers:[{byteLength:payload.length}],
    bufferViews:[{buffer:0,byteOffset:4,byteLength:payload.length-4,byteStride:24}],
    accessors:['SCALAR','VEC4'].map((type,i)=>({type,count:spin.length,bufferView:0,byteOffset:i*4,componentType:5126})),
    animations:[{samplers:[{input:0,output:1}],channels:[{sampler:0,target:{node:0,path:'rotation'}}]}],
  };
  spin.forEach((q,i)=>[i/8,...q].forEach((v,j)=>payload.writeFloatLE(v,4+24*i+4*j)));
  edit(scene,payload);
  const json=JSON.stringify(scene);
  const body=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4));
  const size=28+payload.length+body.length;
  const header=Buffer.alloc(20),binary=Buffer.alloc(8);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(size,8);
  header.writeUInt32LE(body.length,12);header.write('JSON',16);
  binary.writeUInt32LE(payload.length,0);binary.write('BIN',4);
  return Buffer.concat([header,body,binary,payload]);
}

test('the offline check verifies angles, loop and timing, not just the presence of animation',()=>{
  const [turn]=glbMotion(makeGlb());
  assert.equal(turn.name,'pivot');
  assert.equal(turn.seconds,2);
  assert.equal(turn.fullTurn,true);
  assert.equal(rotationSummary(spin.map((q,i)=>q.map(v=>i%2?-v:v))).fullTurn,true);
  const swing=rotationSummary([...spin,...spin.slice(0,-1).reverse()]);
  assert.equal(swing.fullTurn,false);
  assert.equal(swing.reverseDeg,360);
  assert.equal(swing.netDeg,0);
  assert.deepEqual(glbMotion(makeGlb(s=>delete s.animations)),[]);
  assert.throws(()=>glbMotion(makeGlb(s=>s.buffers[0].uri='file:///bad')),/embedded/);
  assert.throws(()=>glbMotion(makeGlb(s=>s.accessors[0].count++)),/Unsupported/);
  assert.throws(()=>glbMotion(makeGlb((s,b)=>b.writeFloatLE(0,4+24))),/times/);
  assert.throws(()=>glbMotion(makeGlb(s=>s.animations[0].samplers[0].interpolation='STEP')),/interpolation/);
  assert.throws(()=>glbMotion(makeGlb().subarray(0,101)),/Invalid/);
});

test('recorded inputs can be verified without starting a browser or printing a session',t=>{
  const dir=mkdtempSync(join(tmpdir(),'rv-receipt-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const args={items:[{kind:'sphere',x:0,z:0}]};
  const run={
    exit:0,initialObjects:0,profile:'set',connected:true,finished:'2026',stats:{meshes:1},
    calls:[{ok:true,name:'compose_set',args}],
    events:[{type:'step_finish',tokens:{total:42,input:20,reasoning:6,output:5,cache:{read:11}}},
      {type:'tool_use',tool:'retrovisor_compose_set',status:'completed',input:args}],
  };
  function record(){
    writeFileSync(join(dir,'run.json'),JSON.stringify(run));
    return evidence(dir);
  }
  assert.equal(record().status,'incomplete');
  writeFileSync(join(dir,'scene.glb'),makeGlb());
  writeFileSync(join(dir,'scene.json'),'[]');
  writeFileSync(join(dir,'viewport.png'),'fixture');
  const first=record();
  assert.equal(first.status,'recorded');
  assert.equal(first.direct,true);
  assert.equal(first.usage.total,42);
  assert.equal(first.usage.cacheRead,11);
  assert.equal(first.turns.length,1);
  assert.equal(first.hashes['scene.glb'].length,64);
  run.initialObjects=1;
  assert.equal(record().status,'incomplete');
});

test('a sparse correction must reconstruct the accepted input exactly',()=>{
  const plan={items:[{x:1,kind:'box',bevel:.3}]};
  const attempts=[
    {status:'error',input:plan},
    {status:'error',input:{fix:{changes:{'/items/0':null}}},error:'{"code":"INVALID_CORRECTION"}'},
    {status:'completed',input:{fix:{changes:{'/items/0/bevel':null,'/items/0/z':2}}}},
  ];
  assert.equal(planSource(attempts,{items:[{x:1,kind:'box',z:2}]}),'patched');
  assert.equal(planSource(attempts,{items:[{x:2,kind:'box',z:2}]}),'unverified');
  assert.equal(planSource(attempts,null),'none');
  assert.equal(plan.items[0].bevel,.3);
  assert.equal(planSource([attempts[0],{status:'completed',input:{
    fix:{changes:{'/__proto__/pollute':1}},
  }}],plan),'unverified');
  assert.equal({}.pollute,undefined);
});

test('the trial records the offered tool before a run and exports only a verified accepted plan',t=>{
  for(const kind of ['complete','limited','unmatched','altered']){
    const dir=mkdtempSync(join(tmpdir(),'rv-trial-'));
    t.after(()=>rmSync(dir,{recursive:true,force:true}));
    const run={profile:'set',prompt:'An original workshop',variant:'low',model:'test-model',
      started:'2026-01-02',events:[],calls:[],initialObjects:0,connected:true};
    const args={items:[{kind:'box',label:'wheel',x:0,z:0}],swing:{pivot:'wheel',degrees:360}};
    const file=name=>join(dir,name);
    startSetTrial(dir,run,5);
    assert.throws(()=>startSetTrial(dir,run,5),/EEXIST/);
    const trial=JSON.parse(readFileSync(file('trial.json')));
    assert.equal(trial.tool.name,'compose_set');
    assert.ok(trial.tool.inputSchema.properties.fix);
    assert.equal(trial.maxRejections,5);
    assert.equal(checkReceipt(dir),null);
    if(kind==='limited')run.limited=true;
    else{
      run.events.push({type:'tool_use',tool:'retrovisor_compose_set',status:'completed',
        input:kind==='unmatched'?{items:[]}:args});
      run.calls.push({name:'compose_set',args,ok:true});
      run.stats={meshes:1};
      run.exit=0;
      writeFileSync(file('scene.glb'),makeGlb());
      writeFileSync(file('scene.json'),'[]');
      writeFileSync(file('viewport.png'),'image');
    }
    run.finished='2026-01-03';
    if(kind==='altered')run.prompt='A changed request';
    writeFileSync(file('run.json'),JSON.stringify(run));
    const report=finishSetTrial(dir);
    assert.equal(report.trial.matches,kind!=='altered');
    assert.equal(checkReceipt(dir),true);
    assert.equal(existsSync(file('plano.json')),kind==='complete');
    if(kind==='complete'){
      assert.deepEqual(JSON.parse(readFileSync(file('plano.json'))),{command:'compose_set',args});
      writeFileSync(file('plano.json'),'{}');
    }else writeFileSync(file('run.json'),JSON.stringify({...run,initialObjects:1}));
    assert.equal(checkReceipt(dir),false);
  }
});

test('embedded translation audit measures world metres, closing error, lateral movement and nested mirrors',()=>{
  function slide(edit=()=>{}){
    return makeGlb((scene,data)=>{
      scene.accessors[1].type='VEC3';
      scene.nodes.push({name:'parent',scale:[-2,2,2],rotation:quaternion(Math.PI/2),children:[0]});
      scene.animations[0].channels[0].target.path='translation';
      spin.forEach((_,i)=>[1+Math.min(i,16-i)/32,3,7].forEach((v,j)=>data.writeFloatLE(v,8+24*i+4*j)));
      edit(scene,data);
    });
  }
  const bytes=slide();
  assert.deepEqual(glbMotion(bytes),[]);
  const [track]=glbTranslations(bytes);
  assert.deepEqual(track.by.map(Math.abs),[0,0,.5]);
  assert.equal(track.space,'world');
  assert.equal(track.closureM,0);
  assert.equal(track.travelM,1);
  assert.equal(track.lateralM,0);
  assert.equal(track.seconds,2);
  assert.equal(glbTranslations(slide((_,b)=>b.writeFloatLE(3.2,12+24*3)))[0].lateralM,.4);
  assert.throws(()=>glbTranslations(slide((_,b)=>b.writeFloatLE(NaN,8))),/Invalid translation/);
  assert.throws(()=>glbTranslations(slide(s=>s.nodes[0].children=[1])),/Cyclic/);
  assert.throws(()=>glbTranslations(slide(s=>s.images=[{uri:'file:///never'}])),/embedded/);
});

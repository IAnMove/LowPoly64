import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { compile, inspect, repair, revise } from '../object-api.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { wheelDesign } from './fixtures/object-bridge.js';

test('patch individual values, validate atomically, and refuse external references or unsafe paths', () => {
  const design = structuredClone(wheelDesign);
  const correction = inspect(design).issues.find((issue)=>issue.code==='MOUNT_GAP').patch;
  const result = revise(design,[correction,{op:'add',path:'/parts/0/color',value:'#8090d0'}]);
  assert.ok(result.ok);
  assert.deepEqual(result.issues,[]);
  assert.equal(result.design.parts[0].color,'#8090d0');
  assert.equal(result.design.parts[1].at[0],0);
  assert.deepEqual(design,wheelDesign);
  assert.equal(revise(design,[{op:'replace',path:'/parts/0/size/1',value:-1}]).ok,false);
  assert.ok(revise(design,[{op:'add',path:'/parts/-',value:{name:'extra',shape:'box',size:[1,1,1]}}]).ok);
  for (const path of ['/parts/0/__proto__/x','/constructor/prototype/corrupt','/parts/length','/parts/-1','/parts/0/texture']) {
    const bad=revise(design,[correction,{op:'add',path,value:'file:///example'}]);
    assert.equal(bad.ok,false,path);
  }
  assert.equal({}.corrupt,undefined);
  assert.deepEqual(design,wheelDesign);
});

test('JSON Lines keeps the last successful design, returns compact reports and recovers after invalid input', () => {
  const messages=[
    {op:'compile',design:wheelDesign,keep:true,compact:true},
    {op:'repair',keep:true,compact:true},
    {op:'revise',patch:[{op:'replace',path:'/parts/0/size/0',value:0}],keep:true},
    {op:'inspect'},
    {op:'renderViews',options:{views:['front'],width:88}},
  ];
  const input='!\n'+messages.map((m)=>JSON.stringify({version:1,...m})).join('\n');
  const buf=execFileSync(process.execPath,['scripts/object-bridge.mjs'],{input,encoding:'utf8'});
  const [invalid,first,fixed,bad,last,photo]=buf.trim().split('\n').map((line)=>JSON.parse(line));
  assert.equal(invalid.issues[0].code,'INVALID_JSON');
  assert.ok(first.ok && !first.pieces && !first.design);
  assert.equal(fixed.changes[0].piece,'tire');
  assert.equal(bad.ok,false);
  assert.deepEqual(last.issues,[]);
  assert.equal(photo.views[0].id,'front');
});

test('a repeating row is recentered without losing windows or changing the support, with independent tolerances', () => {
  const vehicle = compileWorkshop([
    'hull=box(2,2,8)',
    'trim=box(2.1,.5,8) | at(0,-.55,0) | paint(#285697)',
    'ports=box(.08,.6,.8) | at(1,.4,0) | paint(shadow) | repeat(5,0,0,1.3)',
  ].join('\n'));
  const check=inspect(vehicle);
  assert.deepEqual(check.issues.map((i)=>i.code),['COPLANAR_SKIN','ROW_OUTSIDE']);
  const row=check.issues[1];
  assert.equal(row.measure.axis,'z');
  assert.deepEqual(row.measure.copies,[5]);
  assert.equal(row.measure.delta,-2.6);
  assert.equal(repair(vehicle,{skinTolerance:0,rowTolerance:1}).changes.length,0);
  const fixed=repair(vehicle);
  assert.equal(fixed.changes.length,2);
  assert.deepEqual(fixed.pending,[]);
  assert.equal(fixed.pieceCount,7);
  const centered=compileWorkshop('hull=box(2,2,8)\nports=box(.08,.6,.8) | at(1,.4,0) | row(5,z,1.3)');
  assert.equal(inspect(centered).layout[1].center[2],0);
});

test('nearest triangle features provide a useful delta for a floating curved detail', () => {
  const model = {name:'signal',parts:[
    {name:'base',shape:'box',size:[2,1.5,2]},
    {name:'bulb',shape:'sphere',size:[1,1,1],at:[0,1.27,0]},
  ]};
  const hit=inspect(model).issues.find((i)=>i.code==='MESH_GAP');
  assert.deepEqual(hit.measure.delta,[0,-0.02,0]);
  assert.equal(repair(model,{meshTolerance:0.01}).changes.length,0);
  assert.deepEqual(repair(model).pending,[]);
  assert.equal(repair(model).design.parts[1].at[1],1.25);
});

test('open hollow sweep has watertight oriented walls and painted components honor their actual palette slot', () => {
  const shape = compileWorkshop('horn=tube(.05,0,0,0,.4,0,1,0,.8,.2,2,0,1.5)\nflower=petal() | paint(#dda833)');
  const result = compile(shape);
  assert.equal(result.pieces[1].color,'#dda833');
  const mesh = result.pieces[0].mesh;
  const edges = new Map();
  for (const tri of mesh.triangles) tri.forEach((v,i)=>{
    const w=tri[(i+1)%3];
    const key=[v,w].sort().join('/');
    const entry=edges.get(key)??{count:0,sum:0};
    entry.count++; entry.sum+=v<w ? 1 : -1;
    edges.set(key,entry);
  });
  assert.ok([...edges.values()].every((e)=>e.count===2 && e.sum===0));
  assert.throws(()=>compileWorkshop('horn=tube(.25,0,0,0,.4,0,1,0,.8)'));
});

test('a contact repair translates an entire curved assembly and honors part selection and limits', () => {
  const pole = compileWorkshop([
    'base=box(2,1,1)',
    'neck=sweep(0,.62,0,.18,0,1.1,0,.15,.4,1.3,0,.12) | paint(trim)',
    'bulb=sphere(.35,.38,.35) | at(.45,1.3,0) | paint(light)',
  ].join('\n'));
  const original = compile(pole);
  const hits = original.issues.filter((i)=>i.code==='MESH_GAP');
  assert.equal(hits.length,2);
  assert.deepEqual(hits[0].measure.together,['neck','bulb']);
  assert.ok(hits[0].measure.value > 0.1);
  assert.deepEqual(repair(pole).changes,[]);
  assert.deepEqual(repair(pole,{parts:['neck'],meshTolerance:0.2}).changes,[]);
  const fixed = repair(pole,{meshTolerance:0.2});
  assert.deepEqual(fixed.changes.map((c)=>c.piece),['neck','bulb']);
  assert.deepEqual(fixed.pending,[]);
  const after = compile(fixed.design);
  assert.deepEqual(after.pieces[0],original.pieces[0]);
  assert.deepEqual(fixed.design.parts[2].at,[.45,1.18,0]);
  assert.deepEqual(fixed.design.parts[1].path[2],[.4,1.18,0,.12]);
  assert.deepEqual(repair(fixed.design,{meshTolerance:0.2}).changes,[]);
});

test('one root correction carries nested mounts and bands exactly once and only with the full selection',()=>{
  const source=compileWorkshop([
    'base=box(2,1,1) | paint(#333355)',
    'shell=sphere(.6) | at(0,.82,0) | paint(#55DDDD)',
    'rim=band(shell,.3,.49) | paint(#CCAA00)',
    'lid=bevel(.19,.07,.17) | top(shell)',
    'tab=sphere(.13) | top(lid)'
  ].join('\n'));
  const original=structuredClone(source);
  const hits=inspect(source).issues.filter(i=>i.code==='MESH_GAP');
  assert.deepEqual(hits.map(i=>i.piece),['shell','rim','lid','tab']);
  assert.deepEqual(hits.filter(i=>i.patch).map(i=>i.piece),['shell']);
  assert.deepEqual(repair(source,{parts:['shell','rim','lid']}).changes,[]);
  assert.deepEqual(repair(source,{meshTolerance:.015}).changes,[]);
  const fixed=repair(source,{parts:['shell','rim','lid','tab']});
  assert.deepEqual(fixed.changes.map(c=>c.piece),['shell']);
  assert.deepEqual(fixed.changes[0].measure.together,['shell','rim','lid','tab']);
  assert.deepEqual(fixed.pending,[]);
  assert.deepEqual(source,original);
  assert.deepEqual(fixed.design.parts.slice(2),original.parts.slice(2));
  const before=compile(source).pieces,after=compile(fixed.design).pieces;
  assert.deepEqual(after[0],before[0]);
  for(let i=1;i<before.length;i++){
    const a=before[i].transform.matrix,b=after[i].transform.matrix;
    assert.ok(a.every((v,k)=>Math.abs(b[k]-v+(k===13?.02:0))<1e-6));
  }
  assert.deepEqual(repair(fixed.design).changes,[]);
  const moving=compileWorkshop('base=box(2,1,1)\nshell=sphere(.6) | at(0,.82,0)\nlid=bevel(.2) | top(shell) | spin(3s,y,self)');
  assert.deepEqual(repair(moving).changes,[]);
});

test('a hovering inlay and its loose support are solved together within both tolerances',()=>{
  const rig=compileWorkshop([
    'post=cylinder(.12,1,.12) | at(0,.5,0)',
    'shelf=box(1,.1,.56) | at(0,1.07,0)',
    'strip=box(.22,.024,.52) | at(.1,1.135,0) | paint(#F36D54)'
  ].join('\n'));
  for(const options of [{parts:['strip']},{parts:['shelf']},{gapTolerance:.002},
      {meshTolerance:.015},{gapTolerance:.01,meshTolerance:.021}])
    assert.deepEqual(repair(rig,options).changes,[]);
  const result=repair(rig);
  assert.deepEqual(result.changes.map(c=>c.piece),['shelf','strip']);
  assert.deepEqual(result.changes[1].measure.withSupport,[0,-.02,0]);
  assert.deepEqual(result.design.parts[2].at,[.1,1.112,0]);
  assert.deepEqual(result.pending,[]);
  assert.deepEqual(compile(rig).pieces[0],compile(result.design).pieces[0]);
  assert.deepEqual(repair(result.design).changes,[]);
});

test('one blocked mount does not prevent an independent correction elsewhere', () => {
  const design=compileWorkshop([
    'base=box(5,2,2)',
    'left=box(.2,.8,.8) | left(base) | at(-.03,0,0)',
    'peg=box(.2,.2,.2) | left(left) | paint(light)',
    'right=box(.2,.8,.8) | right(base) | at(.03,0,0) | paint(accent)',
  ].join('\n'));
  const result = repair(design);
  assert.deepEqual(result.changes.map((c)=>c.piece), ['right']);
  assert.ok(result.pending.some((i)=>i.code==='MOUNT_GAP' && i.piece==='left'));
  const before=compile(design), after=compile(result.design);
  assert.deepEqual(before.pieces.slice(0,3),after.pieces.slice(0,3));
});

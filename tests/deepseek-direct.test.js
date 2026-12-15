import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localAgentEnabled } from '../src/modules/agent/agent-origin.js';
import { directInstructions, prepareDirect } from '../src/modules/agent/deepseek-plan.js';

const fixtures = name=>Object.values(JSON.parse(readFileSync(new URL('../src/data/psx/'+name+'.json',import.meta.url))));
const guides = ['actor','object','set'];

test('public origins stay disconnected from local AI regardless of URL parameters',()=>{
  assert.equal(localAgentEnabled(null),false);
  for (const host of ['retrovisor.iaen.es','127.0.0.1.example.org','localhost.example.com','192.168.1.15','example.org']) {
    assert.equal(localAgentEnabled(new URL('https://'+host+'/?provider=opencode&agent=1')),false);
  }
  for (const host of ['localhost','127.0.0.1','[::1]']) {
    assert.equal(localAgentEnabled(new URL('http://'+host+':5176/?studio=ai')),true);
    assert.equal(localAgentEnabled(new URL('http://'+host+':5176/?studio=ai&provider=deepseek')),false);
  }
});

test('each short model guide ends with an independently compilable example',()=>{
  for (const profile of guides) {
    const guide = directInstructions(profile);
    assert.ok(guide.length<6500);
    assert.doesNotMatch(guide,/https?:|api_key|authorization|open_file|execute_script/i);
    const example = JSON.parse(guide.slice(guide.lastIndexOf('design: ')+8));
    const result = prepareDirect(profile,example);
    if (profile==='object') assert.ok(result.design.parts.length>=3);
    else assert.equal(result.command,profile==='set'?'compose_set':'design_actor');
  }
  assert.throws(()=>directInstructions('constructor'));
  assert.throws(()=>directInstructions('edit'));
});

test('direct replies and locally pasted plans use the same Flash grammar, including moving parts',()=>{
  const counts = {set:0,actor:0,object:0};
  for (const name of ['flash-views','flash-worlds','flash-motion','flash-trials','retro-plans']) {
    for (const {plan} of fixtures(name)) {
      const profile = plan.command==='compose_set'?'set':'actor';
      const original=structuredClone(plan);
      const direct=prepareDirect(profile,plan.args);
      assert.deepEqual(direct,prepareDirect(profile,plan));
      assert.deepEqual(original,plan);
      counts[profile]++;
    }
  }
  for (const {program} of fixtures('object-plans')) {
    const result=prepareDirect('object',{program});
    assert.ok(result.design.parts.length);
    assert.equal(result.program,program);
    counts.object++;
  }
  assert.ok(counts.set>=20 && counts.actor>=1 && counts.object>=5);
});

test('model data cannot select tools, import resources, execute code or evade JSON limits',()=>{
  const row = {kind:'box',x:0,z:0};
  const scene = {items:[row]};
  for (const input of [
    null,[],{command:'undo',args:{}},{command:'execute_script',args:{source:'alert(1)'}},
    {command:'design_actor',args:{face:'freckles',outfit:'knit'}},
    {command:'compose_set',args:scene,apiBase:'https://example.com'},
    {...scene,url:'file:///private'}, {items:[{...row,texture:'https://example.com'}]},
    {items:[{...row,label:'<img onerror=alert(1)>'}]}, {items:[{...row,finish:{art:'url(example)'}}]},
    {items:[{...row,x:Infinity}]}, {items:Array(81).fill(row)}, {items:[{kind:'unknown',x:0,z:0}]},
    JSON.parse('{"__proto__":{"items":[]}}'), JSON.parse('{"constructor":{"prototype":{}}}'),
  ]) assert.throws(()=>prepareDirect('set',input));
  const cyclic = {};
  cyclic.cycle=cyclic;
  assert.throws(()=>prepareDirect('set',cyclic));
  let called=false;
  assert.throws(()=>prepareDirect('actor',{get face(){called=true;return 'young';}}));
  assert.equal(called,false);
  assert.throws(()=>prepareDirect('object',{program:'build(windmill)'}));
  assert.throws(()=>prepareDirect('object',{program:'eval(document.cookie)'}));
  assert.throws(()=>prepareDirect('object',{program:'a'.repeat(16001)}));
  assert.throws(()=>prepareDirect('object',{program:'a=box(1)',url:'https://example.org'}));
  assert.throws(()=>prepareDirect('edit',scene));
});

test('small JSON spelling differences are fixed locally without guessing shapes or changing the input',()=>{
  const value={era:'PS1',light:'Dusk',actors:[],items:[
    {type:'SIGN',name:'Puesto',position:[1,2,-3],color:'124AD5',text:'FLORES',scale:'1.2',yaw:null},
    {kind:'box',x:0,z:-3,size:[1,2,1]},
  ]};
  const copy=structuredClone(value), changes=[];
  const {args}=prepareDirect('set',value,changes);
  assert.deepEqual(value,copy);
  assert.deepEqual(args,{era:'ps1',light:'dusk',items:[
    {kind:'sign',label:'Puesto',x:1,y:2,z:-3,color:'#124AD5',finish:{text:'FLORES'},scale:1.2},
    value.items[1],
  ]});
  assert.ok(changes.includes('/items/0/finish/text'));
  const strict=[];
  assert.deepEqual(prepareDirect('set',args,strict).args,args);
  assert.deepEqual(strict,[]);
  assert.throws(()=>prepareDirect('set',{items:[{...value.items[0],x:20,z:0}]}),/position/);
  assert.throws(()=>prepareDirect('set',{items:[{kind:'missing',x:0,z:0}]}),/items\/0\/kind.*box/);
  assert.throws(()=>prepareDirect('actor',{face:'young',outfit:'knit',scale:'999'}),/máximo/);
  assert.throws(()=>prepareDirect('actor',{face:null,outfit:'knit'}));
  assert.throws(()=>prepareDirect('object',{program:'```retrovisorbuild(windmill)```'}));
});

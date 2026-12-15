import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localAgentEnabled } from '../src/modules/agent/agent-origin.js';
import { directInstructions, prepareDirect } from '../src/modules/agent/deepseek-plan.js';

import { directTarget, DEEPSEEK_ENDPOINT, DEEPSEEK_MODEL, resemblesSecret } from '../src/modules/agent/direct-target.js';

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


const localPage = new URL('http://127.0.0.1:5194/es/?studio=ai&provider=deepseek');
const publicPage = new URL('https://editor.example.org/es/');

test('client settings resolve a base or full Chat Completions URL and preserve the exact model ID',()=>{
  const direct=directTarget(' https://api.deepseek.com/ ',DEEPSEEK_MODEL,publicPage);
  assert.equal(direct.endpoint,DEEPSEEK_ENDPOINT);
  assert.equal(direct.model,'deepseek-flash');
  assert.equal(direct.official,true);
  assert.ok(Object.isFrozen(direct));
  assert.equal(directTarget(DEEPSEEK_ENDPOINT,'deepseek-v4-pro',publicPage).label,'DeepSeek V4 Pro');
  for(const endpoint of ['https://provider.test/api/v1','https://PROVIDER.test/api/v1/','https://provider.test/api/v1/chat/completions/']) {
    const target=directTarget(endpoint,' team/Qwen-3.5:free ',publicPage);
    assert.equal(target.model,'team/Qwen-3.5:free');
    assert.equal(target.endpoint,'https://provider.test/api/v1/chat/completions');
    assert.equal(target.provider,'provider.test');
    assert.equal(target.official,false);
    assert.equal(target.local,false);
  }
  assert.equal(directTarget('https://api.openai.com','my_model',publicPage).endpoint,'https://api.openai.com/v1/chat/completions');
  assert.equal(directTarget('http://localhost:11434','qwen3:4b',localPage).endpoint,'http://localhost:11434/v1/chat/completions');
  assert.equal(directTarget('http://127.0.0.1:8080/v1','model-0',localPage).local,true);
  assert.equal(directTarget('https://api.deepseek.com.example.org',DEEPSEEK_MODEL,publicPage).official,false);
});

test('the client refuses ambiguous, insecure, secret-bearing or same-site destinations',()=>{
  for (const address of [
    '', 'ftp://example.com','/chat/completions','//example.org','javascript:alert(1)','data:text/html,test',
    'http://remote.test/v1','http://192.168.10.8:8080/v1','http://localhost:11434/v1','https://127.0.0.1:8443/v1',
    'https://editor.example.org/submit','https://editor.example.org:8443/v1','https://editor.example.org./v1',
    'https://provider.test/v1?key=x','https://provider.test/v1#token','https://user:test@provider.test/v1',
    'https://provider.test/a/../v1','https://provider.test/%2Ftest','https://provider.test/a b',
    'https://provider.test/"injection','https://provider.test/;','https://provider.test/<script>',
    'https://provider.test/v1/responses','https://provider.test/v1/messages','https://provider.test/api/chat',
    'https://provider.test/sk-unwantedsecret','https://provider.test/v1/models',
  ]) assert.throws(()=>directTarget(address,'test',publicPage), {field:'endpoint'});
  assert.throws(()=>directTarget(localPage.origin+'/v1','test',localPage),{field:'endpoint'});
  assert.throws(()=>directTarget('http://localhost:5194/v1','test',localPage),{field:'endpoint'});
  assert.throws(()=>directTarget('http://[::1]:11434/v1','test',localPage),/127\.0\.0\.1/);
  for (const model of [' ','bad model','\n\t','a'.repeat(201),'https://other.example','sk-test-key-not-a-model','<button>']) {
    assert.throws(()=>directTarget('https://other.test',model,publicPage),{field:'model'});
  }
  assert.ok(resemblesSecret('Bearer abcdefghijklmnop'));
});

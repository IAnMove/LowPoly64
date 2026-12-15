import test from 'node:test';
import assert from 'node:assert/strict';
import { callSet,withSetRetry,applySetChanges } from '../server/agent/set-drafts.js';
import { retroTools,toMcpTool } from '../src/modules/agent/tool-catalog.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { createRetrovisorMcpServer } from '../server/agent/mcp-server.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

const bad={items:[{kind:'box',x:0,z:0,size:[1,.00012,1]}],actors:[{x:1,z:0,ears:'bogus'}]};
const retry=(draft,changes)=>({fix:{draft,changes}});
const corrections={'/items/0/size/1':.002,'/actors/0/ears':'long'};

test('a set correction roundtrip uses the same MCP operation, never sends invalid data to the editor',async()=>{
  const calls=[];
  const server=createRetrovisorMcpServer(async(name,args)=>{
    calls.push({name,args});
    return {ok:true,command:name,data:{pieces:53}};
  },'set');
  const client=new Client({name:'test',version:'1'});
  const [a,b]=InMemoryTransport.createLinkedPair();
  try{
    await Promise.all([client.connect(a),server.connect(b)]);
    const {tools}=await client.listTools();
    assert.equal(tools.length,1);
    assert.ok(tools[0].inputSchema.properties.fix);
    const send=args=>client.callTool({name:'compose_set',arguments:args});
    const rejected=await send(bad);
    assert.equal(rejected.isError,true);
    const draft=rejected.structuredContent.error.draft;
    assert.ok(draft);
    assert.equal(calls.length,0);
    const result=await send(retry(draft,corrections));
    assert.equal(result.isError,false);
    assert.equal(calls.length,1);
    const [{name,args}]=calls;
    assert.equal(args.items[0].size[1],.002);
    assert.equal(args.actors[0].ears,'long');
    assert.equal(args.fix,undefined);
    assert.equal(bad.actors[0].ears,'bogus');
    assert.deepEqual(validateToolArguments(name,args),args);
    assert.ok((await send(retry(draft,corrections))).isError);
    assert.equal(calls.length,1);
  }finally{await client.close();await server.close();}
});

test('draft edits are scoped, bounded, safe to retry and revalidated, including deletions',async()=>{
  const route=async(name,args)=>args;
  const input=structuredClone(bad);
  input.items[0].extra=9;
  const first=(await callSet(route,input)).error.draft;
  const fix=changes=>callSet(route,retry(first,changes));
  await assert.rejects(callSet(async()=>{},retry(first,corrections)),{code:'INVALID_CORRECTION'});
  for(const changes of [{},{'/items/0/x':[]},{'/items/length':1},{'/__proto__/oops':'bad'},
    {'/actors/0/constructor/prototype/test':true},{'/items/42':null},{'/no/parent':1},{'/actors/01/x':6}])
    await assert.rejects(fix(changes),{code:'INVALID_CORRECTION'});
  assert.equal(Object.prototype.oops,undefined);
  const second=await fix(corrections);
  assert.equal(second.ok,false);
  assert.notEqual(second.error.draft,first);
  await assert.rejects(fix(corrections),{code:'INVALID_CORRECTION'});
  const accepted=await callSet(route,retry(second.error.draft,{'/items/0/extra':null}));
  assert.equal(accepted.items[0].extra,undefined);
  assert.equal(accepted.items[0].size[1],.002);
  assert.equal(accepted.actors[0].ears,'long');
  const actor=toMcpTool(retroTools.get('actor'));
  assert.equal(withSetRetry(actor),actor);
  assert.equal(retroTools.get('set').inputSchema.properties.fix,undefined);
  assert.throws(()=>validateToolArguments('compose_set',retry(first,corrections)),{code:'VALIDATION_ERROR'});
});

test('a rejected contour can be replaced as one numeric list and is still checked geometrically',async()=>{
  const seen=[];
  const route=async(name,args)=>{seen.push(args);return {ok:true}};
  const row={kind:'lathe',x:0,z:0,profile:[[.05,0],[.08,.12],[.08,.12]]};
  const input={items:[row]};
  const first=await callSet(route,input);
  const retryProfile=p=>retry(first.error.draft,{'/items/0/profile':p});
  const outer=[[.052,0],[.07,.004],[.086,.105],[.084,.112]];
  for(const malformed of [[],[outer[0]],Array(17).fill([0,0]),[outer[0],['0',1]],[[0,0,1],[1,1,1]],
    [[0,0],[null,1]],[[0,0],[Infinity,0]],[[.05,0],[1,56]],Array(2),[[0,1],Array(2)]]){
    assert.throws(()=>applySetChanges(input,{'/items/0/profile':malformed}),{code:'INVALID_CORRECTION'});
  }
  for(const path of ['/items/0/x','/items/00/profile','/items/0/profile/0','/items/5/profile','/actors/0/profile','/items/__proto__/profile'])
    await assert.rejects(callSet(route,retry(first.error.draft,{[path]:outer})),{code:'INVALID_CORRECTION'});
  const next=await callSet(route,retryProfile([[.1,.1],[.1,0]]));
  assert.equal(next.ok,false);
  assert.equal(next.error.code,'VALIDATION_ERROR');
  assert.equal(seen.length,0);
  assert.equal((await callSet(route,retry(next.error.draft,{'/items/0/profile':outer,'/items/0/wall':.01}))).ok,true);
  assert.deepEqual(seen,[{items:[{...row,wall:.01,profile:outer}]}]);
  outer[0][0]=42;
  assert.equal(seen[0].items[0].profile[0][0],.052);
  assert.equal(input.items[0].profile[0][0],.05);
});

test('only profiles accept lists and all fields in a correction use the final shape',()=>{
  const input={items:[{kind:'box',x:0,z:0}]};
  const points=[[0,0,0],[1,1,1]];
  const patch={'/items/0/profile':points,'/items/0/kind':'pipe'};
  assert.throws(()=>applySetChanges(input,{'/items/0/profile':points}),{code:'INVALID_CORRECTION'});
  assert.throws(()=>applySetChanges({items:{0:{kind:'pipe'}}},patch),{code:'INVALID_CORRECTION'});
  for(const fields of [patch,Object.fromEntries(Object.entries(patch).reverse())]){
    const plan=applySetChanges(input,fields);
    assert.deepEqual(validateToolArguments('compose_set',plan).items[0].profile,points);
  }
  const face=[[0,0],[1,0],[0,1]];
  const edited=applySetChanges(input,{'/items/0/profile':face,'/items/0/kind':'extrude'});
  assert.deepEqual(validateToolArguments('compose_set',edited).items[0].profile,face);
});

test('a complete correction vector has a bounded destination and is checked again by the compiler',async()=>{
  const send=async(name,args)=>({ok:true,args});
  const input={items:[{kind:'box',x:0,z:0,label:'panel',size:[1,1,.04]}],slide:{part:'panel',by:[0,0,0]}};
  const first=await callSet(send,input);
  const changes={'/slide/by':[1.42,0,.24],'/items/0/size':[1.4,1.2,.06],'/camera':[2,3,4,0,1,0]};
  for(const vector of [[1,2],[1,2,181],[.1,0,NaN],[0,[],1],[0,0,Infinity],[true,0,1],Array(3)])
    assert.throws(()=>applySetChanges(input,{'/slide/by':vector}),{code:'INVALID_CORRECTION'});
  for(const key of ['/items/0/scale','/items/0/camera','/items/00/size','/items/0/profile','/items','/slide/part'])
    assert.throws(()=>applySetChanges(input,{[key]:[1,2,3]}),{code:'INVALID_CORRECTION'});
  const invalid=await callSet(send,retry(first.error.draft,{...changes,'/items/0/size':[.5,-1,1]}));
  assert.equal(invalid.error.code,'VALIDATION_ERROR');
  const accepted=await callSet(send,retry(invalid.error.draft,changes));
  assert.deepEqual(accepted.args.slide.by,changes['/slide/by']);
  assert.deepEqual(accepted.args.items[0].size,[1.4,1.2,.06]);
  assert.deepEqual(input.slide.by,[0,0,0]);
  assert.notEqual(accepted.args.slide.by,changes['/slide/by']);
});

test('one rejected shell reports its incompatible bevel and its low sill in the same answer',async()=>{
  const result=await callSet(async()=>{throw Error('must not dispatch')},{items:[
    {kind:'box',x:0,z:0,wall:.1,size:[3,2,1],bevel:.01,opening:{width:1,height:1,sill:0}},
  ]});
  const details=result.error.details;
  assert.ok(details.some(e=>e.path==='/items/0/bevel'));
  assert.ok(details.some(e=>e.path==='/items/0/opening'&&e.message.includes('sill')));
});

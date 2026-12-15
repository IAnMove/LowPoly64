import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync, unlinkSync, rmdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createRetrovisorMcpServer } from '../server/agent/mcp-server.js';
import { callSet, applySetChanges } from '../server/agent/set-drafts.js';
import { reviewSetView } from '../src/modules/retro/watch-review.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

const blocked={
  snap:false,camera:[0,1.45,7,0,1.4,0],fov:48,watch:['orb','@0'],
  items:[
    {kind:'sphere',x:1,y:1.55,z:0,size:[1.24,1.24,1.24],label:'orb'},
    {kind:'box',x:.59,z:2.9,y:1.47,size:[1.25,2.7,.35]},
  ],
  actors:[{x:-1,z:.9}],
};

test('a Node preview identifies the actual blocker and a replayable camera without moving geometry',()=>{
  const plan=structuredClone(blocked);
  const a=reviewSetView(plan),b=reviewSetView(structuredClone(plan));
  assert.deepEqual(a,b);
  assert.deepEqual(plan,blocked);
  assert.equal(a.status,'measured');
  assert.equal(a.current.subjects[0].visible,0);
  assert.equal(a.current.subjects[0].blockedBy,'/items/1');
  assert.equal(a.current.subjects[0].inFrame,100);
  assert.ok(a.current.subjects[1].head>90);
  assert.ok(a.urgent);
  assert.ok(a.tried>1&&a.tried<=75);
  assert.deepEqual(Object.keys(a.changes),['/camera','/fov']);
  const next=applySetChanges(plan,a.changes);
  assert.deepEqual(next.items,plan.items);
  assert.deepEqual(next.actors,plan.actors);
  const result=reviewSetView(next,{search:false});
  assert.equal(result.tried,1);
  assert.deepEqual(result.current,a.proposal.after);
  assert.ok(result.current.subjects.every(s=>s.visible>=90));
  assert.deepEqual(reviewSetView(plan,{budget:1}),{status:'unmeasured'});
});

test('one detail can be hidden on one of two identical copies, independently of its carrier',()=>{
  const args={camera:[0,1,7,0,1,0],ground:'none',watch:['left','left/dot','right/dot'],
    items:[
      {kind:'box',def:'toy',x:0,z:0,y:0,size:[1,1,.4]},
      {kind:'sphere',def:'toy',x:0,z:.35,y:0,size:[.22,.22,.22],label:'dot'},
      {kind:'copy',of:'toy',x:-1,y:1,z:0,label:'left'},
      {kind:'copy',of:'toy',x:1,y:1,z:0,label:'right'},
      {kind:'box',x:-.7,y:1,z:2.1,size:[.21,.23,.1]},
    ]};
  const {current}=reviewSetView(args,{search:false});
  const [whole,a,b]=current.subjects;
  assert.ok(whole.visible>85);
  assert.equal(a.part,'/items/1');
  assert.equal(a.blockedBy,'/items/4');
  assert.equal(a.path,'/items/2');
  assert.ok(a.visible<10);
  assert.equal(b.path,'/items/3');
  assert.equal(b.visible,100);
  for(const watch of [['toy'],['@0'],['left','left'],['bad/path'],['left/dot/broken'],['left','right','left/dot','right/dot']])
    assert.throws(()=>validateToolArguments('compose_set',{...args,watch}),{code:'VALIDATION_ERROR'});
  const copy=structuredClone(args);copy.items[2].repeat=2;copy.items[2].step=[0,3];
  assert.throws(()=>reviewSetView(copy),{code:'VALIDATION_ERROR'});
  assert.deepEqual(reviewSetView({items:[{kind:'box',x:0,z:0,repeat:3,step:[1,0]}]}),{status:'no-subject'});
});

test('an object outside the shot is distinguished from a hidden one and a transparent pane',()=>{
  const row=blocked.items[0];
  const empty={camera:[0,1,7,0,1,0],watch:['orb']};
  const inspect=items=>reviewSetView({...empty,items},{search:false}).current.subjects[0];
  for(const q of [{...row,x:-20},{...row,z:12}]){
    const outside=inspect([q]);
    assert.deepEqual(outside.issues,['outside']);
    assert.equal(outside.inFrame,0);
    assert.equal(outside.blockedBy,undefined);
  }
  assert.equal(inspect([row,{...blocked.items[1],opacity:.15}]).visible,100);
  assert.equal(inspect([row]).visible,100);
});

test('a sparse second MCP call is checked and inserts exactly one selected design',async()=>{
  const calls=[];
  const server=createRetrovisorMcpServer(async(name,args)=>{
    calls.push({name,args});
    return {ok:true,command:name,data:{objects:3}};
  },'set');
  const client=new Client({name:'watch-test',version:'1'});
  const [a,b]=InMemoryTransport.createLinkedPair();
  try{
    await Promise.all([client.connect(a),server.connect(b)]);
    const {tools}=await client.listTools();
    assert.equal(tools.length,1);
    assert.ok(tools[0].inputSchema.properties.watch);
    const send=args=>client.callTool({name:'compose_set',arguments:args});
    const result=await send(blocked);
    const {code,details,draft,message}=result.structuredContent.error;
    assert.equal(code,'VIEW_CHECK');
    assert.equal(details[0].blockedBy,'/items/1');
    assert.equal(calls.length,0);
    const fix=JSON.parse(message.match(/fix=(\{.*?\}\})\./)[1]);
    assert.equal(fix.draft,draft);
    assert.equal((await send({fix})).isError,false);
    assert.equal(calls.length,1);
    assert.deepEqual(calls[0].args,applySetChanges(blocked,fix.changes));
    assert.ok((await send({fix})).isError);
    assert.equal(calls.length,1);
  }finally{await client.close();await server.close();}
});

test('reviews never require paying for the same shot twice or override the chosen lens',async()=>{
  const route=async(name,args)=>({ok:true,args});
  const {watch,...original}=blocked;
  assert.deepEqual((await callSet(route,original)).args,original);
  const first=await callSet(route,blocked);
  const draft=first.error.draft;
  await assert.rejects(callSet(async()=>{}, {fix:{draft,changes:{'/watch':null}}}),{code:'INVALID_CORRECTION'});
  const keep=await callSet(route,{fix:{draft,changes:{'/watch':null}}});
  assert.deepEqual(keep.args,original);
  const again=await callSet(route,blocked);
  const invalid=await callSet(route,{fix:{draft:again.error.draft,changes:{'/fov':1000}}});
  assert.equal(invalid.error.code,'VALIDATION_ERROR');
  const own=await callSet(route,{fix:{draft:invalid.error.draft,changes:{'/fov':52}}});
  assert.equal(own.ok,true);
  assert.deepEqual(own.args,{...blocked,fov:52});
  const clear=await callSet(route,{...blocked,items:blocked.items.slice(0,1)});
  assert.equal(clear.ok,true);
});

test('the offline command reviews a saved plan, writes only a new file and refuses to replace it',()=>{
  const script=fileURLToPath(new URL('../scripts/review-set.mjs',import.meta.url));
  const folder=mkdtempSync(join(tmpdir(),'retro-watch-'));
  const original=join(folder,'original.json'),alternative=join(folder,'new.json');
  const {watch,...args}=blocked;
  const source=JSON.stringify({command:'compose_set',args});
  const run=(...options)=>spawnSync(process.execPath,[script,original,'--watch',watch[0],'--watch',watch[1],...options],{
    cwd:folder,windowsHide:true,encoding:'utf8',timeout:120_000,
  });
  try{
    writeFileSync(original,source);
    const first=run('--out',alternative);
    assert.equal(first.status,0,first.stderr||first.error?.message);
    const report=JSON.parse(first.stdout);
    assert.equal(report.saved,true);
    const written=JSON.parse(readFileSync(alternative));
    assert.deepEqual(written,{command:'compose_set',args:applySetChanges(args,report.changes)});
    const denied=run('--out',original);
    assert.equal(denied.status,1);
    assert.equal(JSON.parse(denied.stderr).error.code,'EEXIST');
    assert.equal(readFileSync(original,'utf8'),source);
    const measure=run('--measure','--aspect','1.16');
    assert.equal(measure.status,0,measure.stderr||measure.error?.message);
    assert.equal(JSON.parse(measure.stdout).tried,1);
  }finally{
    for(const path of [original,alternative])if(existsSync(path))unlinkSync(path);
    rmdirSync(folder);
  }
});

test('a mostly cropped head is caught even when all remaining pixels are unobstructed',()=>{
  const plan={camera:[0,.78,3.4,0,.78,0],fov:28,snap:false,ground:'none',
    actors:[{x:0,z:0}],watch:['@0']};
  const result=reviewSetView(plan,{search:'risks'});
  const [actor]=result.current.subjects;
  assert.ok(actor.visible>95&&actor.inFrame>85);
  assert.ok(actor.head>85&&actor.headInFrame<55);
  assert.ok(actor.issues.includes('headCrop'));
  assert.ok(result.urgent);
  assert.equal(result.proposal.after.subjects[0].headInFrame,100);
});

test('the two Flash takes retain their exact recorded JSON and reveal different visibility problems',()=>{
  const examples=JSON.parse(readFileSync(new URL('../src/data/psx/flash-views.json',import.meta.url)));
  const base=examples['flash-lisboa-1'],second=examples['flash-lisboa'];
  assert.equal(base.session.request,second.session.request);
  assert.notDeepEqual(base.plan,second.plan);
  for(const entry of Object.values(examples)){
    const bytes=JSON.stringify(entry.plan,null,2)+'\n';
    assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.session.planSha256);
    assert.deepEqual(validateToolArguments(entry.plan.command,entry.plan.args),entry.plan.args);
    assert.ok(entry.usage.total>0);
  }
  const lens={aspect:896/773};
  const firstView=reviewSetView(base.plan.args,lens);
  const [whale,actor]=firstView.current.subjects;
  assert.equal(base.plan.args.items[whale.path.split('/').at(-1)].label,'ballena');
  assert.equal(base.plan.args.items[actor.blockedBy.split('/').at(-1)].kind,'bench');
  assert.ok(firstView.proposal.after.subjects[1].visible>=actor.visible+10);
  const replay=reviewSetView(applySetChanges(base.plan.args,firstView.changes),{...lens,search:false});
  assert.deepEqual(replay.current,firstView.proposal.after);
  const next=reviewSetView(second.plan.args,{...lens,search:'risks'});
  assert.equal(next.tried,1);
  assert.equal(next.proposal,undefined);
  assert.ok(next.current.subjects.every(row=>row.visible>=95&&row.inFrame>=98));
});

test('snow can be measured without baking a canvas texture or opening the editor',()=>{
  const plan={ground:'snow',camera:[0,14,16,0,1.7,-2],watch:['tree'],
    items:[{kind:'pine',label:'tree',x:0,z:-2},{kind:'pine',repeat:12,scatter:14,x:6,z:-24}]};
  const frame=reviewSetView(plan,{search:false});
  assert.equal(frame.status,'measured');
  assert.ok(frame.current.subjects[0].visible>90);
});

test('a camera that would reposition a street lamp is never reported as a camera-only fix',()=>{
  const worlds=JSON.parse(readFileSync(new URL('../src/data/psx/flash-worlds.json',import.meta.url)));
  const args=worlds['flash-bosque'].plan.args;
  const lens={aspect:9/16};
  const result=reviewSetView(args,lens);
  assert.equal(result.status,'measured');
  if(result.proposal){
    const checked=reviewSetView(applySetChanges(args,result.changes),{...lens,search:false});
    assert.deepEqual(checked.current,result.proposal.after);
  }else{
    assert.equal(result.locked,'layout');
    assert.equal(result.changes,undefined);
  }
});

test('the Atocha scene replays the accepted single request with a built subject and a flower stem grip',()=>{
  const examples=JSON.parse(readFileSync(new URL('../src/data/psx/flash-views.json',import.meta.url)));
  const {plan,session,usage}=examples['flash-atocha'];
  assert.equal(session.source,'direct');
  assert.equal(session.patches,0);
  assert.equal(usage.tools,1);
  assert.equal(usage.total,usage.input+usage.output+usage.cacheRead+usage.cacheWrite+usage.reasoning);
  const {items,actors}=plan.args;
  const subject=items.find(i=>i.kind==='copy'&&i.label==='colibri');
  assert.equal(items.filter(i=>i.def===subject.of).length,10);
  assert.equal(actors[0].targets.rightHand,'flor/tallo');
  const {current}=reviewSetView(plan.args,{aspect:896/773,search:false});
  assert.equal(current.subjects.length,3);
  assert.ok(current.subjects.every(o=>o.inFrame>95&&o.visible>=75));
});

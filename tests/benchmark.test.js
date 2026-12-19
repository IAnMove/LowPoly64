import test from 'node:test';
import assert from 'node:assert/strict';
import { directTarget, privateEndpoint, MUSE_MODEL } from '../src/modules/agent/direct-target.js';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { suite, challenges, benchmarkVersion } from '../src/modules/agent/benchmark.js';
import { prepareDirect, sceneChoices } from '../src/modules/agent/deepseek-plan.js';
import { readDirectJSON } from '../src/modules/agent/direct-json.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { recording } from '../src/modules/agent/benchmark-replay.js';
import { inspectResponse, checkComparison, checkReceipt, loadSeries, recordedInterruptions, summarize, runName } from '../scripts/benchmark/series.mjs';
import { correction, faults, mergeEdits } from '../scripts/benchmark/correct.mjs';
import { orderedScene } from '../scripts/benchmark/stable-glb.mjs';
import { glbWriter } from '../src/modules/objects/glb-writer.js';
import { assignment, destination, goURL, infer, receipt, digest } from '../scripts/benchmark/request.mjs';
import { evaluate } from '../scripts/benchmark/evaluate.mjs';

test('shared briefs have identical instructions, caps and hashes and different wildcard briefs',()=>{
  const a=suite('a'),b=suite('b');
  assert.equal(challenges.length,7);
  assert.equal(a.length,5);
  assert.equal(suite('b',true).at(-1).reserve,true);
  assert.throws(()=>suite('evil'));
  const jobs=a.map(t=>assignment(t));
  assert.deepEqual(jobs.slice(0,4),b.slice(0,4).map(t=>assignment(t)));
  assert.notEqual(jobs[4].hash,assignment(b[4]).hash);
  for(const [i,{payload,hash}] of jobs.entries()) {
    assert.equal(payload.messages.length,2);
    assert.deepEqual(payload.messages[1],{role:'user',content:a[i].brief});
    assert.equal(payload.reasoning_effort,'low');
    assert.equal(payload.max_tokens,8192);
    assert.match(hash,/^[0-9a-f]{64}$/);
    const alternate=assignment(a[i],'off');
    assert.deepEqual(alternate.payload.messages,payload.messages);
    assert.deepEqual(alternate.payload.thinking,{type:'disabled'});
    assert.equal(alternate.payload.reasoning_effort,undefined);
    assert.notEqual(alternate.hash,hash);
  }
  assert.throws(()=>assignment(a[0],'invalid'));
});

test('long reasoning budgets keep prompts identical, change receipts and cannot be scored against shorter runs',()=>{
  const item=suite('a')[0];
  const normal=assignment(item,'high');
  const longer=assignment(item,'high','current',16384);
  const control=assignment(item,'low','current',16384);
  const run=job=>({rows:[{item,job}]});
  assert.equal(longer.payload.max_tokens,16384);
  assert.deepEqual(normal.payload.messages,longer.payload.messages);
  assert.notEqual(longer.hash,normal.hash);
  assert.equal(assignment(item,'high','current',32768).payload.max_tokens,32768);
  for(const cap of [null,false,'16384',0,8193,32769,1e9])assert.throws(()=>assignment(item,'high','current',cap));
  const patch={...run({payload:{max_tokens:2048}}),correction:true};
  assert.doesNotThrow(()=>checkComparison([run(control),run(longer),patch]));
  assert.throws(()=>checkComparison([run(normal),run(longer)]),/max-output/);
  const changed=structuredClone(control);
  changed.payload.messages[0].content+='!';
  assert.throws(()=>checkComparison([run(changed),run(longer)]),/Guías distintas/);
});

test('benchmark explicitly opts into literal private endpoints, never arbitrary HTTP or redirects',async()=>{
  for(const ip of ['10.0.0.2','192.168.3.2','172.16.0.2','172.31.1.1']) {
    const target='http://'+ip+':8080/v1';
    assert.throws(()=>destination(target,'model'));
    assert.equal(destination(target,'model',true),target+'/chat/completions');
  }
  for(const host of ['172.15.0.2','172.32.0.2','192.168.000.3','192.168.0.8.public.test','192.168.0.9@public.test','169.254.169.254','198.51.100.1','0.0.0.0','192.168.0.6:8080/v1?to=','[::2]'])
    assert.throws(()=>destination('http://'+host+':8080/v1','test',true));
  assert.throws(()=>destination('https://models.example/v1','sk-'+'x'.repeat(16)));
  const job=assignment(challenges[1]);
  const key='test-credential-upto-fixture';
  let calls=0;
  const response=await infer({endpoint:goURL,model:'fake',key,payload:job.payload,send:async(url,params)=>{
    calls++;
    assert.equal(url,goURL);
    assert.equal(params.headers.authorization,'Bearer '+key);
    assert.equal(params.redirect,'error');
    assert.ok(params.headers['x-opencode-session']);
    assert.deepEqual(JSON.parse(params.body),{model:'fake',...job.payload});
    return Response.json({error:{message:key+' HTTP error'}},{status:429});
  }});
  assert.equal(calls,1);
  assert.equal(response.error,'HTTP_429');
  assert.ok(!JSON.stringify(response).includes(key));
});

test('HTTP on another machine requires loopback and consent for one canonical IP and port',()=>{
  const page=new URL('http://localhost:5194');
  const target='http://192.168.3.2:8080/v1';
  const approved=privateEndpoint(target,page);
  assert.equal(approved,target+'/chat/completions');
  for(const other of ['https://retrovisor.example','http://192.168.3.3:5194','http://localhost.example','https://localhost']) {
    assert.equal(privateEndpoint(target,new URL(other)),undefined);
    assert.throws(()=>directTarget(target,MUSE_MODEL,new URL(other),'low',approved));
  }
  assert.throws(()=>directTarget(target,MUSE_MODEL,page));
  for(const changed of ['http://192.168.3.3:8080/v1','http://192.168.3.2:8081/v1',target+'?key=x',target+'/chat/completions/path'])
    assert.throws(()=>directTarget(changed,MUSE_MODEL,page,'low',approved));
  const muse=directTarget(target,MUSE_MODEL,page,undefined,approved);
  assert.equal(muse.lan,true);
  assert.equal(muse.local,false);
  assert.equal(muse.reasoning,'low');
  assert.equal(directTarget(approved,MUSE_MODEL,page,'default',approved).reasoning,'default');
  assert.equal(directTarget(approved,'other-model',page,'low',approved).reasoning,null);
});

test('receipts exclude secrets, unbounded fields and model reasoning, and keep missing counts null',()=>{
  const key='test-private-credential';
  const reply=(content,finish_reason='stop')=>receipt({
    model:'my-model',headers:{a:key},choices:[{finish_reason,message:{content,reasoning_content:'never stored',other:key}}],
    usage:{prompt_tokens:110,completion_tokens:400,completion_tokens_details:{reasoning_tokens:300},extra:key},
  },key);
  const a=reply('{"name":"Sun"}');
  assert.deepEqual(a.tokens,{input:110,output:400,reasoning:300,cached:null});
  assert.doesNotMatch(JSON.stringify(a),/never stored|credential/);
  assert.equal(reply(null,'length').error,'LENGTH');
  for(const value of [key,'<think>private</think>{}','{"a":"test-priv\\u0061te-credential"}','sk-'+'1234567890123456']) {
    const blocked=reply(value);
    assert.equal(blocked.error,'PRIVATE_OUTPUT');
    assert.equal(blocked.content,undefined);
  }
  assert.equal(reply('x'.repeat(65537)).error,'TOO_LONG');
  assert.equal(evaluate(challenges[0],reply('{"program":"x=box(1,1,1)"}','length')).ok,false);
});

test('the isolated JSON reader only brings an unambiguous trailing rotation inside a complete typed row',()=>{
  const row='{"kind":"box","finish":{"text":"a }, \\"roll\\": 3"}}';
  const before='{"items":['+row+', "pitch":-8.5},'+row+', "roll":45}]}';
  const {value,adjusted}=readDirectJSON(before,{describe:true});
  assert.deepEqual(adjusted,['closing']);
  assert.equal(value.items.length,2);
  assert.equal(value.items[0].pitch,-8.5);
  assert.equal(value.items[0].finish.text,'a }, "roll": 3');
  assert.equal(value.items[1].roll,45);
  for(const bad of [
    before.replace('pitch','call'),before.replace('pitch','size'),before.replace('pitch','url'),
    before.replace('kind','name'),before.replace('finish','pitch'),before.replace('-8.5','"text"'),
    before+'{}','['+(row+',"pitch":0},').repeat(4)+'{}]',
  ]) assert.throws(()=>readDirectJSON(bad),SyntaxError);
});

test('portrait spelling repairs preserve custom colours, only flatten known tailoring and never rename cast members',()=>{
  const name='Inés Sol, Exploradora del otro lado de las montañas';
  const args={name,face:'custom',outfit:'tunic',coat:{hem:.7,flare:.35},hair:'hair',hairColor:'#F3C65A'};
  const edits=[];
  const portrait=prepareDirect('actor',args,edits);
  assert.equal(portrait.args.name,'Inés Sol');
  assert.equal(portrait.args.hem,.7);
  assert.equal(portrait.args.hair,undefined);
  assert.equal(portrait.args.hairColor,args.hairColor);
  assert.equal(edits.length,3);
  assert.equal(args.name,name);
  assert.ok(args.coat);
  for(const override of [{hairColor:undefined},{hair:'magenta'},{name:'I'.repeat(50)},{name:name+'<'},{hem:.5},{coat:{filter:'unused'}}])
    assert.throws(()=>prepareDirect('actor',{...args,...override}));
  assert.throws(()=>prepareDirect('set',{items:[{kind:'rock',x:0,z:0}],actors:[{...args,x:1,z:2}]}));
});

test('typed lists preserve references, and a missing hero still requires user confirmation',()=>{
  const row={kind:'box',label:'Cubo',x:0,z:0,y:.5,size:[1,1,1]};
  const pane={kind:'window',x:0,z:1,size:[1,1,.1]};
  const scene={world:{theme:'forest'},ground:'paving',camera:[0,1,5,0,1,0],items:[row],windows:[pane],hero:0};
  const result=prepareDirect('set',scene);
  assert.deepEqual(result.args.items,[row,pane]);
  assert.equal(result.args.world.horizon,'pines');
  assert.equal(result.args.hero,0);
  assert.equal(scene.items.length,1);
  assert.throws(()=>prepareDirect('set',{...scene,windows:[row]}));
  assert.throws(()=>prepareDirect('set',{...scene,world:{theme:'ocean',horizon:'city'}}));
  assert.throws(()=>prepareDirect('set',{...scene,windows:Array(80).fill(pane)}));
  const unknown={...scene,hero:'Elsewhere'};
  assert.throws(()=>prepareDirect('set',unknown));
  const choices=sceneChoices(unknown);
  assert.equal(choices.length,1);
  assert.deepEqual(prepareDirect('set',choices[0].input).args.camera,scene.camera);
});

test('the fourth taper dimension controls both top axes and classic tapers stay unchanged',()=>{
  const part=spec=>compileWorkshop('part='+spec).parts[0];
  assert.equal(part('taper(1,2,3)').shape,'taper');
  const p=part('taper(1,2,3,.4)');
  assert.deepEqual(p.size,[1,2,3]);
  assert.deepEqual(p.sections,[[0,1,1,0,0],[1,.4,.4,0,0]]);
  for(const invalid of ['0','-.1','1.1','bad'])assert.throws(()=>part('taper(1,2,3,'+invalid+')'));
});

test('coincident paired face pads keep their parent and height, and aligned mounts win over a redundant center mount',()=>{
  for(const [pad,ink] of [['disc(base,front,0,.2,.17,.1)',''],['tile(base,front,0,.2,.2,.15)',' | print(tag,GO)']]){
    const program='base=bevel(2,1,.6)\nmarkA='+pad+' | pair()'+ink;
    const edits=[];
    const plan=prepareDirect('object',{program},edits);
    const args=plan.design.parts[1].attach;
    assert.equal(args.to,'base');
    assert.equal(args.align[1],.2);
    assert.ok(Math.abs(args.align[0])>.1);
    assert.ok(edits.length);
    assert.doesNotThrow(()=>compileWorkshop(plan.program));
  }
  const program='base=box(2,1,.6)\nwheel=disc(base,bottom,.65,0,.21,.08) | mount(base) | pair()';
  const result=prepareDirect('object',{program});
  assert.equal(result.design.parts[1].attach.align[0],.65);
  assert.equal(result.design.parts[1].attach.face,'bottom');
});

test('provider and local receipts reject reflected secrets, tampered answers and incomplete finishes',async()=>{
  const text='{"program":"lamp=box(1,1,1)"}';
  const base={id:'sol',...assignment(challenges[0])};
  const r={...base,ms:32,stamp:'2026-12-19T10:00:00Z',returnedModel:'sample',finish:'stop',
    tokens:{input:123,output:54,cached:-1,reasoning:Infinity},content:text,contentHash:digest(text),reasoning_content:'discard me'};
  const checked=checkReceipt(r,base);
  assert.deepEqual(checked.tokens,{input:123,output:54,cached:null,reasoning:null});
  assert.equal(checked.content,text);
  assert.equal(checked.reasoning_content,undefined);
  assert.equal(checkReceipt({...r,finish:'length'},base).error,'LENGTH');
  for(const key of [{hash:'abc'},{stamp:[]},{error:['LENGTH']},{content:text+' '},{id:'mapa'},{ms:-1},{error:'PRIVATE_OUTPUT'}])
    assert.throws(()=>checkReceipt({...r,...key},base));
  for (const reason of ['tool_calls','content_filter','end_turn','other']) {
    assert.equal(receipt({choices:[{finish_reason:reason,message:{content:text}}]}).error,'UNSUPPORTED_FINISH');
    assert.throws(()=>checkReceipt({...r,finish:reason},base));
  }
  assert.equal(receipt({choices:[{message:{content:text}}]}).content,text);
  for(const t of ['\x60\x60\x60json\n{"key":"sk\\u002Dabcdefghij"}\n\x60\x60\x60',
      '{"broken":"\\u003cthink\\u003ehidden\\u003c/think\\u003e"','sk\\u002D1234567890']){
    const row={...r,content:t,contentHash:digest(t)};
    assert.throws(()=>checkReceipt(row,base));
  }
  const massive=await infer({endpoint:'https://example.test',model:'test',payload:base.payload,
    send:async()=>Response.json({more:'a'.repeat(262145),choices:[{message:{content:text}}]})});
  assert.equal(massive.error,'TRANSPORT_OR_JSON');
  assert.equal(massive.content,undefined);
});

test('one small repair only touches unique whole lines in a rejected program',()=>{
  const item=suite('a',true).at(-1);
  const input={name:'Still',program:['base=box(2,1,1)','hat=unknown(1,1,1)','x=box(.2,.2,.2) | top(base,0,0)']};
  const result={content:JSON.stringify(input)};
  const job=correction(item,result,'low');
  assert.equal(job.parent,digest(result.content));
  assert.equal(job.payload.max_tokens,2048);
  assert.match(job.payload.messages[1].content,/unknown/);
  const reply=edits=>({content:JSON.stringify({edits})});
  const valid=mergeEdits(result,reply([[2,'hat=box(.7,.5,.5) | top(base,.5,0)']]));
  assert.equal(valid.name,'Still');
  assert.equal(valid.program[2],input.program[2]);
  assert.equal(valid.program[0],input.program[0]);
  assert.equal(JSON.stringify(input),result.content);
  assert.throws(()=>correction(item,{content:JSON.stringify(valid)},'low'));
  const line='hat=sphere(.2,.3,.2)';
  for(const bad of [[],[[0,line]],[[4,line]],[['1',line]],[[1,4]],[[2,line],[2,'']],[[2,line+'\nx=box(1,1,1)']],
    [[2,input.program[1]]],[[2,'<script>']],[[2,'x'.repeat(769)]],Array(9).fill([2,''])])
    assert.throws(()=>mergeEdits(result,reply(bad)));
  assert.throws(()=>mergeEdits(result,{content:JSON.stringify({edits:[[1,line]],extra:true})}));
  const hints=faults(['head=sphere(1,1,1)','x=ink(#FFEEDD)','rim=ring(1,2,1) | band(head,.2,.8)','p=rod(head,head,.1)']);
  assert.deepEqual(hints.map(h=>h[0]),[2,3,4]);
});

test('series only replay matching instructions and the correction belongs to that exact original',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'rv-run-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const item=suite('a',true).at(-1);
  const first={id:item.id,...assignment(item,'low')};
  const original=JSON.stringify({program:'boxA=notarealpart(1,1,1)'});
  const make=async (name,job,content=original,effort='low',model='sample',maxTokens)=>{
    const f=join(dir,name,'a');
    await mkdir(f,{recursive:true});
    await writeFile(join(f,'requests.json'),JSON.stringify({version:benchmarkVersion,model,side:'a',effort,maxTokens,requests:[job]}));
    await writeFile(join(f,item.id+'.json'),JSON.stringify({id:item.id,hash:job.hash,stamp:'2026-12-19T10:00:00Z',
      ms:1,content,contentHash:digest(content),finish:'stop'}));
  };
  const high={id:item.id,...assignment(item,'high','current',16384)};
  await make('high',high,original,'high','sample',16384);
  await make('wrong',high,original,'high','sample',8192);
  assert.equal((await loadSeries('high','a',dir)).rows[0].job.payload.max_tokens,16384);
  await assert.rejects(loadSeries('wrong','a',dir));
  await make('one',first);
  await make('two',first);
  await make('other',first,original,'low','other');
  const g=await loadSeries('one','a',dir);
  assert.equal(g.rows[0].result.content,original);
  for (const bad of ['one,two','one,one','one,other','/abs','..','..\\path','one/../../two','https://invalid'])
    await assert.rejects(loadSeries(bad,'a',dir));
  for(const bad of ['a.b','', 'X','k'.repeat(49),'sk-'+'x'.repeat(12)])assert.throws(()=>runName(bad));
  await make('changed',{...first,payload:{...first.payload,max_tokens:99}});
  await assert.rejects(loadSeries('changed','a',dir));
  const next={id:item.id,...correction(item,g.rows[0].result,'low')};
  await make('fix',next,JSON.stringify({edits:[[1,'boxA=box(1,1,1)']]}));
  await assert.rejects(loadSeries('fix','a',dir));
  const second=await loadSeries('fix','a',dir,g);
  assert.equal(second.correction,true);
  assert.equal(second.rows[0].previous.content,original);
  const changed=structuredClone(g);
  changed.rows[0].result.content=JSON.stringify({program:'boxA=missing(1,2,3)'});
  await assert.rejects(loadSeries('fix','a',dir,changed));
});

test('assistance, interruptions, incomplete usage and bonus rounds never silently become wins',()=>{
  const scene={world:{theme:'forest'},ground:'paving',camera:[0,1,5,0,1,0],
    items:[{kind:'box',label:'Cubo',x:0,z:0,y:.5,size:[1,1,1]}],hero:'Missing'};
  const assisted=inspectResponse(challenges[2],{content:JSON.stringify(scene)});
  assert.equal(assisted.attempt.ok,false);
  assert.equal(assisted.preview.ok,true);
  const valid={ok:true,result:{content:'ok',ms:200,tokens:{input:10,output:200,reasoning:0}}};
  const rows=[
    {item:challenges[0],...valid,warnings:['MESH_GAP']},
    {item:challenges[1],ok:false,result:{ms:800,error:'LENGTH',tokens:{input:12,output:8192}}},
    {item:challenges[2],ok:false,suggestion:assisted.suggestion,result:{content:'assist',ms:60,tokens:{input:20,output:21}}},
    {item:challenges[3],ok:false,result:{error:'TRANSPORT_OR_JSON',ms:10000}},
    {item:challenges[4],...valid},{item:challenges[6],...valid},
  ];
  assert.deepEqual(summarize(rows),{count:4,replies:2,built:1,warnings:1,assisted:1,unavailable:1,completeUsage:3,
    median:130,input:42,output:8413,reasoning:0});
  assert.equal(summarize([]).median,null);
  assert.equal(summarize([]).output,null);
});

test('the offline benchmark normalizes async image order without changing vertex layout or bytes',()=>{
  function fake(backwards) {
    const w=glbWriter('test');
    w.block(Uint8Array.from([1,2,3,4]),34962);
    w.doc.bufferViews[0].byteStride=4;
    w.doc.accessors=[{bufferView:0}];
    const blocks=[Uint8Array.from([5,6,7,8]),Uint8Array.from([9,10,11,12,13,14,15,16])];
    if(backwards)blocks.reverse();
    const images=blocks.map(bytes=>({bufferView:w.block(bytes),mimeType:'image/png'}));
    w.doc.images=backwards?images.reverse():images;
    return Buffer.from(w.finish());
  }
  const a=fake(false),b=fake(true);
  assert.notDeepEqual(a,b);
  const cleaned=orderedScene(b);
  assert.deepEqual(cleaned,a);
  assert.deepEqual(orderedScene(cleaned),cleaned);
  assert.notDeepEqual(b,cleaned);
});

test('the offline edition replays the exact original jobs and both bounded repair replies',async()=>{
  for(const side of ['a','b']) {
    const base=await loadSeries(benchmarkVersion+':base',side);
    const control=await loadSeries(benchmarkVersion+':control',side);
    const fixed=await loadSeries(benchmarkVersion+':correction',side,undefined,base);
    assert.deepEqual(base.rows.map(r=>r.item.id),suite(side,true).map(item=>item.id));
    assert.deepEqual(control.rows.map(r=>r.item.id),suite(side).map(item=>item.id));
    assert.equal(base.model,control.model);
    assert.notEqual(base.effort,control.effort);
    for(const row of base.rows){
      const trial=recording(row.item,side);
      assert.equal(trial.raw,row.result.content);
      assert.equal(trial.outputTokens,row.result.tokens.output);
      assert.equal(trial.finish,row.item.art);
      assert.equal(trial.brief,row.item.brief);
      assert.equal(trial.shot,row.item.body==='portrait'?'portrait':undefined);
      if(!row.item.reserve){
        const reference=control.rows.find(r=>r.item.id===row.item.id);
        assert.deepEqual(row.job.payload.messages,reference.job.payload.messages);
        assert.throws(()=>recording(row.item,side,'correction'));
      }
      if(row.item.side)assert.throws(()=>recording(row.item,side==='a'?'b':'a'));
    }
    const patched=fixed.rows[0];
    const trial=recording(patched.item,side,'correction');
    assert.deepEqual(JSON.parse(trial.raw),mergeEdits(patched.previous,patched.result));
    assert.equal(trial.outputTokens,patched.previous.tokens.output+' + '+patched.result.tokens.output);
    if(side==='a')assert.equal(evaluate(patched.item,{content:trial.raw}).ok,true);
  }
  assert.throws(()=>recording(challenges[0],'__proto__'));
  assert.equal((await recordedInterruptions()).length,5);
});

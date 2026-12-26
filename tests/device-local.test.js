import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import { deviceConfig, devicePlugin, deviceService } from '../server/agent/device-local.js';

const key='development-dummy-token';
const endpoint='http://192.168.3.8:8080/v1';
const host='127.0.0.1:41782';
const base={URL:endpoint,MODEL:'muse-glimmer-1.5',TRUST_HTTP:'true',API_KEY:key,REASONING:'low',MAX_TOKENS:'16384'};
const brief={model:'muse-glimmer-1.5',brief:'Un quiosco',instructions:'Only JSON',reasoning:'high',maxTokens:16384};
function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'retrovisor-private-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,'.retrovisor'));
  const save=overrides=>writeFileSync(join(root,'.retrovisor','.env'),Object.entries({...base,...overrides})
    .map(([k,v])=>'RETROVISOR_LOCAL_'+k+'='+v).join('\n'));
  const calls=[];
  let bound={address:'127.0.0.1',port:41782};
  let respond=()=>Response.json({data:[{id:'muse-glimmer-1.5'}]});
  const service=deviceService({root,address:()=>bound,send:async(url,options)=>{
    calls.push({url,...options});
    return respond();
  }});
  async function ask(ticket,data,change={},headers={}) {
    const req=Object.assign(Readable.from([Buffer.from(JSON.stringify(data??{}))]),{
      method:'POST',url:'/__retrovisor_device/'+(data?'generate':'models'),socket:{remoteAddress:'127.0.0.1'},
      headers:{host,origin:'http://'+host,'sec-fetch-site':'same-origin','sec-fetch-dest':'empty',
        'content-type':'application/json','x-retrovisor-device':ticket,...headers},...change,
    });
    let status=200,body;
    const res=Object.assign(new EventEmitter(),{
      writeHead(code){status=code;return res;},setHeader(name,value){
        assert.ok(!/access-control-allow-origin/i.test(name));
        assert.ok(!String(value).includes(key));
      },end(value){body=value;}
    });
    await service.handle(req,res,()=>assert.fail('wrong route'));
    assert.equal(body?.includes(key)??false,false);
    return status===200?JSON.parse(body):status;
  }
  return {root,save,calls,ask,meta:service.metadata,bind:address=>bound={...bound,address},reply:fn=>respond=fn};
}

test('device configuration is optional, private, fixed to loopback development and independent of runtime environment variables',t=>{
  const f=fixture(t);
  const plugin=devicePlugin();
  assert.ok(!plugin.apply({},{mode:'development',command:'build'}));
  assert.ok(!plugin.apply({},{mode:'production',command:'serve'}));
  assert.ok(!plugin.apply({},{mode:'test',command:'serve'}));
  assert.equal(f.meta(),undefined);
  assert.equal(plugin.transformIndexHtml('',{path:'/index.html'}),undefined);
  f.save();
  const meta=f.meta();
  assert.equal(meta.endpoint,endpoint+'/chat/completions');
  assert.equal(meta.model,'muse-glimmer-1.5');
  assert.equal(meta.maxTokens,16384);
  assert.equal(meta.hasKey,true);
  assert.ok(!JSON.stringify(meta).includes(key));
  assert.equal(meta.ticket,f.meta().ticket);
  assert.notEqual(meta.ticket,deviceConfig(f.root,'another server',41782).profile.ticket);
  for(const ip of ['0.0.0.0','::','192.168.3.100']){f.bind(ip);assert.equal(f.meta(),undefined);}
  f.bind('::1');
  for(const fields of [{TRUST_HTTP:'false'},{MODEL:key},{API_KEY:''},{REASONING:'bogus'},{MAX_TOKENS:'65536'},
    ...['https://external.example/v1','http://169.254.169.254:80','http://127.0.0.1:41782/v1',
      'http://127.1:8080/v1','http://127.0.0.1:8080/test',endpoint+'?redirect=x',endpoint+'/../'].map(URL=>({URL}))]) {
    f.save(fields); assert.equal(f.meta(),undefined);
  }
  f.save({URL:'http://127.0.0.1:8000/v1',API_KEY:'',TRUST_HTTP:'false',MODEL:'mistral-5-nano',REASONING:'max'});
  assert.equal(f.meta().hasKey,false);
  assert.equal(f.meta().reasoning,'max');
  assert.equal(f.calls.length,0);
});

test('two HTTPS providers are accepted by their exact address and need a key',async t=>{
  const f=fixture(t), nan={URL:'https://api.nan.builders/v1',MODEL:'deepseek-v4-flash',TRUST_HTTP:'false',REASONING:'none',MAX_TOKENS:'8192'};
  f.save(nan);
  const meta=f.meta();
  assert.equal(meta.endpoint,'https://api.nan.builders/v1/chat/completions');
  assert.equal(meta.reasoning,'none');
  f.reply(()=>Response.json({choices:[{finish_reason:'stop',message:{content:'{"name":"Uno"}'}}]}));
  const {value}=await f.ask(meta.ticket,{...brief,model:meta.model,reasoning:meta.reasoning,maxTokens:meta.maxTokens});
  assert.deepEqual(value,{name:'Uno'});
  f.reply(()=>Response.json({data:[{id:'deepseek-v4-flash'}]}));
  assert.deepEqual(await f.ask(meta.ticket),{ids:['deepseek-v4-flash']});
  assert.deepEqual(f.calls.map(c=>[c.url,c.redirect]),[['https://api.nan.builders/v1/chat/completions','error'],['https://api.nan.builders/v1/models','error']]);
  assert.equal(f.calls[0].headers.Authorization,'Bearer '+key);
  const file=join(f.root,'.retrovisor','.env');
  writeFileSync(file,readFileSync(file,'utf8')+'\nNAN_API_KEY=dummy-for-nan');
  await f.ask(f.meta().ticket);
  assert.equal(f.calls[2].headers.Authorization,'Bearer dummy-for-nan');
  f.save({...nan,URL:'https://api.deepseek.com',REASONING:'',MAX_TOKENS:''});
  assert.equal(f.meta().endpoint,'https://api.deepseek.com/chat/completions');
  for(const change of [{API_KEY:''},...['http://api.nan.builders/v1','https://api.nan.builders.evil.example/v1','https://api.nan.builders:444/v1',
    'https://user@api.nan.builders/v1','https://api.nan.builders/v1?x=1','https://nan.builders/v1'].map(URL=>({URL}))]) {
    f.save({...nan,...change}); assert.equal(f.meta(),undefined);
  }
});

test('a model that thinks answers in pieces and its reasoning stays in the server',async t=>{
  const f=fixture(t);
  f.save({URL:'https://api.nan.builders/v1',MODEL:'deepseek-v4-flash',TRUST_HTTP:'false',REASONING:'none',MAX_TOKENS:'8192'});
  const {ticket,model}=f.meta(), question={instructions:'Test',brief:'Una moto',model,reasoning:'medium',maxTokens:65536,deep:true};
  const rows=[{choices:[{delta:{reasoning_content:'secreto'}}]},{choices:[{delta:{content:'{"name":"Mo'}}]},{choices:[{delta:{content:'tó"}'},finish_reason:'stop'}]},{choices:[],usage:{prompt_tokens:5,completion_tokens:90}}];
  const bytes=new TextEncoder().encode(rows.map(row=>'data: '+JSON.stringify(row)+'\n\n').join('')+'data: [DONE]\n\n');
  // Cut anywhere, even in the middle of a letter.
  const stream=list=>new Response(new ReadableStream({start(c){for(let i=0;i<list.length;i+=7)c.enqueue(list.slice(i,i+7));c.close();}}),{headers:{'Content-Type':'text/event-stream; charset=utf-8'}});
  f.reply(()=>stream(bytes));
  const result=await f.ask(ticket,question);
  assert.deepEqual(result.value,{name:'Motó'});
  assert.equal(result.usage.output,90);
  assert.ok(!JSON.stringify(result).includes('secreto'));
  const sent=JSON.parse(f.calls[0].body);
  assert.equal(sent.stream,true);
  assert.deepEqual(sent.thinking,{type:'enabled'});
  assert.equal(sent.max_tokens,65536);
  f.reply(()=>stream(bytes.slice(0,120)));
  assert.equal((await f.ask(ticket,question)).value,undefined);
  // The large limit is only for thinking.
  assert.equal((await f.ask(ticket,{...question,deep:undefined})).error,'input');
});

test('same-origin request, bound host and the current file are all required before contacting the configured model',async t=>{
  const f=fixture(t);
  f.save();
  const {ticket}=f.meta();
  for(const h of [{origin:'null'},{origin:'https://remote.example'},{host:'not-here.example'},
    {'sec-fetch-site':'same-site'},{'sec-fetch-dest':'document'},{authorization:'test'},
    {'x-forwarded-host':'remote.example'},{'content-type':'text/plain'}])
    assert.equal(await f.ask(ticket,brief,{},h),404);
  for(const change of [{method:'GET'},{method:'OPTIONS'},{socket:{remoteAddress:'192.168.3.1'}},
    {url:'/__retrovisor_device/generate?url=test'},{url:'/__retrovisor_device/redirect'}])
    assert.equal(await f.ask(ticket,brief,change),404);
  assert.equal(await f.ask('stale'),404);
  for(const invalid of [{endpoint},{apiKey:key},{model:'bad model'},{brief:key},{image:'https://example.test'},
    {textReview:'false'},{textReview:true,image:'data:image/jpeg;base64,/9j/AAAA'},
    {textReview:true,brief:'x'.repeat(49153)},{brief:'x'.repeat(4100)},{maxTokens:100000},{reasoning:'max'},{tools:[{}]}])
    assert.equal((await f.ask(ticket,{...brief,...invalid})).error,'input');
  f.save({MODEL:'mistral-5-nano'});
  assert.equal(await f.ask(ticket,brief),404);
  assert.equal(f.calls.length,0);
});

test('the development service only sends a server-side credential to the fixed destination and returns screened model data',async t=>{
  const f=fixture(t);
  f.save();
  const {ticket}=f.meta();
  f.reply(()=>Response.json({data:[{id:'muse-glimmer-1.5'},{id:key},{id:'invalid model'},{id:'muse-glimmer-1.5'}]}));
  assert.deepEqual(await f.ask(ticket),{ids:['muse-glimmer-1.5']});
  assert.equal(f.calls[0].method,'GET');
  assert.equal(f.calls[0].url,endpoint+'/models');
  const answer={name:'Nave',program:['shape=sphere(1)']};
  const completion=(text,finish_reason='stop')=>Response.json({model:key,private:key,usage:{prompt_tokens:40,completion_tokens:10,
    completion_tokens_details:{reasoning_tokens:10}},choices:[{finish_reason,message:{content:text,reasoning_content:key}}]});
  f.reply(()=>completion(JSON.stringify(answer)));
  const result=await f.ask(ticket,brief);
  assert.deepEqual(result.value,answer);
  assert.deepEqual(result.usage,{input:40,output:10,reasoning:10,cached:0,modelMismatch:true});
  assert.equal(f.calls.length,2);
  assert.equal(f.calls[1].method,'POST');
  assert.equal(f.calls[1].url,endpoint+'/chat/completions');
  assert.equal(f.calls[1].redirect,'error');
  assert.equal(f.calls[1].headers.Authorization,'Bearer '+key);
  assert.deepEqual(JSON.parse(f.calls[1].body),{model:brief.model,stream:false,max_tokens:16384,reasoning_effort:'high',
    messages:[{role:'system',content:brief.instructions},{role:'user',content:brief.brief}]});
  const image='data:image/jpeg;base64,/9j/AAAA';
  await f.ask(ticket,{...brief,image,reasoning:'default'});
  const visual=JSON.parse(f.calls[2].body);
  assert.equal(visual.reasoning_effort,undefined);
  assert.deepEqual(visual.messages[1].content[1].image_url,{url:image});
  const text='x'.repeat(4200);
  await f.ask(ticket,{...brief,textReview:true,brief:text});
  const revision=JSON.parse(f.calls[3].body);
  assert.equal(revision.messages[1].content,text);
  assert.equal(revision.textReview,undefined);
  assert.equal(revision.image,undefined);
  for(const name of [key,key.replace('d','\\u0064')]) {
    f.reply(()=>completion('{"name":"'+name+'"}'));
    assert.equal((await f.ask(ticket,brief)).error,'invalid');
  }
  f.reply(()=>completion('','length'));
  assert.equal((await f.ask(ticket,brief)).error,'reasoning_length');
  f.reply(()=>new Response(key,{status:401,headers:{'X-Debug':key}}));
  assert.deepEqual(await f.ask(ticket,brief),{error:'401'});
  f.reply(()=>{throw Error(key);});
  assert.deepEqual(await f.ask(ticket,brief),{error:'network'});
});

test('one in-flight local generation blocks a second request and is never retried',async t=>{
  const f=fixture(t);
  f.save();
  let resolve;
  const {ticket}=f.meta();
  f.reply(()=>new Promise(r=>resolve=r));
  const pending=f.ask(ticket,brief);
  assert.deepEqual(await f.ask(ticket),{error:'429'});
  while(!resolve)await new Promise(r=>setImmediate(r));
  resolve(new Response('redirect',{status:302,headers:{location:'https://remote.example/v1'}}));
  assert.deepEqual(await pending,{error:'302'});
  assert.equal(f.calls.length,1);
});

test('small local output budgets survive the private profile, sketch request and text-only finish',async t=>{
  const f=fixture(t);
  f.reply(()=>Response.json({choices:[{finish_reason:'stop',message:{content:'{"draw":[]}'}}]}));
  for (const maxTokens of [1024,2048,4096]){
    f.save({MAX_TOKENS:String(maxTokens)});
    const {ticket,maxTokens:configured}=f.meta();
    assert.equal(configured,maxTokens);
    for(const textReview of [false,true]){
      const res=await f.ask(ticket,{...brief,maxTokens,...(textReview?{textReview:true}:{})});
      assert.deepEqual(res.value,{draw:[]});
      assert.equal(JSON.parse(f.calls.at(-1).body).max_tokens,maxTokens);
    }
    assert.equal((await f.ask(ticket,{...brief,maxTokens:maxTokens+1})).error,'input');
  }
  assert.equal(f.calls.length,6);
});

test('a length stop returns only recoverable numeric drawing entries and filters private fields',async t=>{
  const f=fixture(t);
  f.save();
  const {ticket}=f.meta();
  let s;
  f.reply(()=>Response.json({usage:{completion_tokens:1024},choices:[{finish_reason:'length',
    message:{content:s,reasoning_content:'never expose chain'}}]}));
  const line='x #228822 box 0,10,0 20,20,20';
  s='{"name":"d","draw":["'+line+'","unused';
  const r=await f.ask(ticket,brief);
  assert.deepEqual(r.partial,{name:'d',draw:[line]});
  assert.equal(r.error,'length');
  assert.doesNotMatch(JSON.stringify(r),/unused|never expose/);
  for(const name of [key,'sk-fictitious-local-test-only','\\u0064evelopment-dummy-token']){
    s='{"name":"'+name+'","draw":["'+line+'","never expose';
    const blocked=await f.ask(ticket,brief);
    assert.equal(blocked.error,'length');
    assert.equal(blocked.partial,undefined);
    assert.ok(!JSON.stringify(blocked).includes(key));
  }
});

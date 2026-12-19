import test from 'node:test';
import assert from 'node:assert/strict';
import { directInstructions, prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { repairPacket } from '../src/modules/agent/direct-retry.js';
import { expandLinks } from '../src/modules/agent/direct-links.js';
import { directTarget, MISTRAL_MODEL, MUSE_MODEL, NAN_ENDPOINT, NAN_MODEL, DEEPSEEK_ENDPOINT, DEEPSEEK_MODEL, privateEndpoint } from '../src/modules/agent/direct-target.js';
import { localModelsURL, localConnectSources } from '../src/modules/agent/key-document.mjs';
import { assignment, digest } from '../scripts/benchmark/request.mjs';
import followUps from '../src/data/benchmark/rv-01-followups.json' with { type:'json' };
import { challenges, editorChallenges } from '../src/modules/agent/benchmark.js';
import { recording } from '../src/modules/agent/benchmark-replay.js';

test('named terminals, articulated chains, an open vessel and a spin survive one local pass and replay',()=>{
  const input={name:'Alquimia',program:[
    'base=bevel(1,.7,.9) | paint(#352B48)',
    'button=box(.12,.22,.11) | front(base)',
    'grip=rod(button,sphere(.1),.06) | | material(metal) | paint(#BAAD78)',
    'tag=tile(base,top,0,0,.4,.2) | print(sign,grip)',
    'dial=hex(.24,.07,.24) | top(base,.42,0) | | paint(#EEE777) | spin(6s,y)',
    'stem=beam(base,box(.13,.13,.13),.07) | left(base,.4,.12)',
    'fork=rod(stem,sphere(.13),.08,.04) | front(stem,0,-1)',
    'cup=profile(.4,.6,.4,.6,.9,1) | open | left(fork) | material(glass)',
  ]};
  const copy=structuredClone(input),edits=[];
  const result=prepareDirect('object',input,edits);
  assert.deepEqual(input,copy);
  const parts=new Map(result.design.parts.map(p=>[p.name,p]));
  assert.equal(parts.size,11);
  assert.equal(parts.get('gripEnd').attach.face,'front');
  assert.equal(parts.get('gripEnd').attach.gap,.12);
  assert.equal(parts.get('grip').from.to,'button');
  assert.equal(parts.get('grip').to.to,'gripEnd');
  assert.equal(parts.get('fork').from.to,'stemEnd');
  assert.equal(parts.get('fork').endWidth,.04);
  assert.equal(parts.get('cup').attach.to,'forkEnd');
  assert.equal(parts.get('cup').capTop,false);
  assert.ok(result.design.motion);
  assert.match(result.program,/print\(sign,grip\)/);
  assert.ok(edits.some(s=>s.includes('open(top)')));
  assert.ok(edits.some(s=>s.includes('separador')));
  const again=prepareDirect('object',{name:input.name,program:result.program});
  assert.deepEqual(again.design,result.design);
  assert.deepEqual(again.bounds,result.bounds);
  assert.deepEqual(compileWorkshop(result.program).motion,result.design.motion);
});

test('inline tips are general across all six faces, exact placement, colours and explicit lengths',()=>{
  for(const face of ['front','back','left','right','top','bottom']) {
    const raw=['hub=box(.4,.4,.4)','stem=rod(hub,ball(.19),.08) | '+face+'(hub) | gap(.36) | paint(#DA3442)'];
    const result=prepareDirect('actor',{program:raw});
    assert.equal(result.design.parts[1].attach.face,face);
    assert.equal(result.design.parts[1].attach.gap,.36);
    assert.equal(result.design.parts[1].color,result.design.parts[2].color);
    assert.match(result.program,/rod\(hub,stemEnd,.08\)/);
  }
  const lines=['base=box(1)','end=beam(base,cylinder(.1,.3,.1),.06) | at(-1,1,1)'];
  const plan=prepareDirect('object',{program:lines});
  assert.deepEqual(plan.design.parts[1].at,[-1,1,1]);
  assert.equal(plan.design.parts[1].attach,undefined);
});

test('inline tips and their accessories round-trip on both connector types, every solid and every mounting face',()=>{
  const forms=['box(.12)','bevel(.14,.16,.13)','cylinder(.13,.12,.13)','ball(.18)',
    'hex(.11,.12,.11)','sphere(.12,.13,.14)','cone(.11,.12,.11)'];
  let n=0;
  for(const face of ['front','back','left','right','bottom','top'])for(const solid of forms)for(const kind of ['rod','beam']) {
    const parent='foot'+n,shaft='ray'+n,tag='point'+n;
    const support=parent+'=box(1,.8,1) | paint(#F9E657)';
    const connection=shaft+'='+kind+'('+parent+','+solid+',.055'+(kind==='rod'&&n%4?',.042':'')+') | '+
      face+'('+parent+') | gap(.33) | | paint(#2DB362) | material(metal)';
    const marker=tag+'=sphere(.04) | '+face+'('+shaft+') | paint(#8633AF)';
    const rows=n%3===0?[connection,marker,support]:n%3===1?[marker,support,connection]:[support,connection,marker];
    const value={program:n%4===0?rows.join('\n'):rows};
    const plan=prepareDirect(n%2?'actor':'object',value);
    const parts=Object.fromEntries(plan.design.parts.map(p=>[p.name,p]));
    assert.equal(plan.design.parts.length,4);
    assert.equal(parts[shaft].from.to,parent);
    assert.equal(parts[shaft].to.to,shaft+'End');
    assert.equal(parts[shaft+'End'].attach.face,face);
    assert.equal(parts[shaft+'End'].attach.gap,.33);
    assert.equal(parts[tag].attach.to,shaft+'End');
    assert.deepEqual(plan.warnings,[]);
    assert.deepEqual(compileWorkshop(plan.program).parts,plan.design.parts);
    n++;
  }
});

test('the endpoint helper cannot capture names or evaluate expressions and keeps ambiguous input invalid',()=>{
  const lines=['a=box(1)','lineEnd=sphere(.12) | bottom(a)','line=rod(a,sphere(.12),.05) | top(a)'];
  const expanded=expandLinks(lines,[]);
  assert.match(expanded.at(-1),/rod\(a,lineEnd1,.05\)/);
  assert.deepEqual(expandLinks(expanded,[]),expanded);
  assert.throws(()=>compileWorkshop(lines.join('\n')));
  for(const invalid of [
    'x=rod(a,sphere(.1),.04)', 'x=rod(a,sphere(.1),.04) | left(missing)',
    'x=beam(a,box(.1),.04) | at(1,1,1) | right(a)', 'x=rod(a,sphere(.1),.04) | right(a) | pair()',
    'x=rod(missing,sphere(.1),.04) | left(missing)', 'x=rod(a,load(path),.04) | left(a)',
    'x=rod(a,sphere(1+2),.04) | front(a)', 'x=rod(a,sphere(.1),Infinity) | bottom(a)',
    'x=rod(a,sphere(.1),.04) | right(a) | gap(-1)', 'x=profile(.2,.3,.4,.6,1,0) | open',
    'x=box(.1) | open', 'x=profile(.2,.3,.4,.6,1,.6) | open | cap(bottom)',
  ])assert.throws(()=>prepareDirect('object',{program:['a=box(1)',invalid]}),undefined,invalid);
});

test('model guides separate machines from road vehicles and do not silently change the original benchmark',()=>{
  const task=challenges.find(c=>c.id==='sol');
  const current=assignment(task,'high');
  const frozen=assignment(task,'high','rv-01');
  assert.equal(current.payload.reasoning_effort,'high');
  assert.match(frozen.payload.messages[0].content,/Road vehicles/);
  assert.doesNotMatch(current.payload.messages[0].content,/Road vehicles/);
  assert.match(current.payload.messages[0].content,/never nest shapes/i);
  assert.notEqual(current.hash,frozen.hash);
  for(const brief of ['autómata musical','una puerta automática','una máquina con motor','una lámpara autónoma'])
    assert.doesNotMatch(directInstructions('object',false,brief),/Road vehicles/);
  for(const brief of ['coche de carreras','automóvil clásico','motocicleta de vapor','cargo bike','un auto'])
    assert.match(directInstructions('object',false,brief),/Road vehicles/);
});

test('effort and maximum output follow the exact provider, not an arbitrary catalogue response',()=>{
  const page=new URL('http://127.0.0.1:41782');
  const base='http://192.168.3.8:8080/v1';
  const address=privateEndpoint(base,page);
  const pick=(model,effort,budget)=>directTarget(base,model,page,effort,address,budget);
  assert.equal(pick(MUSE_MODEL,'medium').reasoning,'medium');
  assert.equal(pick(MUSE_MODEL,'xhigh').reasoning,'xhigh');
  assert.equal(pick(MUSE_MODEL,'max').reasoning,'low');
  assert.equal(pick(MISTRAL_MODEL,'high').maxTokens,8192);
  assert.equal(pick(MISTRAL_MODEL,'max',32768).reasoning,'max');
  assert.equal(pick(MISTRAL_MODEL,'max',32768).maxTokens,32768);
  assert.equal(pick(MISTRAL_MODEL,'medium',999999).reasoning,'low');
  assert.equal(pick(MISTRAL_MODEL,'high',999999).maxTokens,8192);
  assert.equal(pick('unknown','high').reasoning,null);
  assert.equal(directTarget('https://models.example/v1',MISTRAL_MODEL,page,'high').reasoning,null);
  assert.equal(directTarget(NAN_ENDPOINT,NAN_MODEL,page,'high',undefined,16384).maxTokens,16384);
  assert.equal(directTarget(NAN_ENDPOINT,NAN_MODEL,page,'high').reasoning,'high');
  assert.equal(directTarget(DEEPSEEK_ENDPOINT,DEEPSEEK_MODEL,page,'max').reasoning,'max');
  assert.equal(localConnectSources(pick(MUSE_MODEL)),address+' '+base+'/models');
  assert.equal(localModelsURL(directTarget('http://127.0.0.1:9001/v1','custom',page)),'http://127.0.0.1:9001/v1/models');
  for(const target of [
    {endpoint:address}, {endpoint:'https://remote.test/v1/chat/completions',lan:true},
    {endpoint:'http://localhost:9001/path/v1/chat/completions',local:true},
    {endpoint:'https://127.0.0.1.public.test/v1/chat/completions',local:true},
    directTarget(NAN_ENDPOINT,NAN_MODEL,page),
  ])assert.equal(localModelsURL(target),undefined);
});

test('small detached details follow a curved parent without erasing air gaps, moving other parts or changing motion',()=>{
  const shell='hull=form(1.8,.22,1.2,.85,.5,0) | paint(#F4AD44)';
  const probe='stud=sphere(.04) | front(hull,.65,0) | paint(#FD7856)';
  const motor='dial=cylinder(.32,.08,.32) | top(hull) | spin(4s,y)';
  const create=row=>prepareDirect('object',{program:[shell,motor,row]});
  const result=create(probe);
  assert.match(result.program,/stud=.*surface\(\)/);
  assert.deepEqual(result.warnings,[]);
  assert.deepEqual(result.design,create(probe+' | surface()').design);
  for(const suffix of [' | gap(.04)',' | move(.01,0,0)',' | pair()']){
    const other=create(probe+suffix);
    assert.doesNotMatch(other.program,/stud=.*surface\(\)/);
  }
  assert.doesNotMatch(create(probe.replace('sphere(.04)','sphere(.24)')).program,/stud=.*surface\(\)/);
});

test('a follow-up exposes only compiler-rejected IDs, then enforces the same line numbers and names',()=>{
  const input={name:'Invisible',program:['root=box(1,.5,1) | paint(#F6F4A4)','cap=moon(.2) | top(root)','knob=missing(.1) | front(root)']};
  let error;
  try { prepareDirect('object',input); } catch(e) { error=e; }
  const packet=repairPacket(input,error);
  assert.deepEqual(packet.parts,['cap','knob']);
  assert.doesNotMatch(packet.text,/Invisible|F6F4A4|root=box/);
  assert.ok(packet.text.length<500);
  assert.equal(prepareDirect('object',packet.apply({edits:[[2,'cap=sphere(.2) | top(root)'],[3,'knob=box(.1) | front(root)']]},[])).design.parts.length,3);
  assert.equal(input.program[1],'cap=moon(.2) | top(root)');
  for (const patch of [
    [[1,'root=sphere(.4)']], [[2,'new=sphere(.4)']], [[2,'']], [[2,'cap=build(body)']],
    [[2,'cap=box(.2)'],[2,'cap=sphere(.3)']], [[2,'cap=sphere(.2)\nother=box(1)']],
    [[2,'cap=sphere(.2) | other=box(1)']],
  ])assert.throws(()=>packet.apply({edits:patch},[]));
  assert.equal(repairPacket({...input,extra:'unrelated'},error),undefined);
  assert.equal(repairPacket({program:['root=sphere(.1)','cap=load(https://my-site)']},error),undefined);
  assert.equal(repairPacket(input,new Error('network')),undefined);
});

test('the repair brief includes independent faults hidden behind syntax errors and never truncates the needed work',()=>{
  const item=challenges.find(c=>c.id==='faro');
  const source=JSON.parse(recording(item,'b').raw);
  const diagnosis=input=>{
    try{prepareDirect('object',input);}catch(e){return repairPacket(input,e);}
  };
  const proposal=diagnosis(source);
  assert.deepEqual(proposal.parts.slice().sort(),['antennaL','antennaR','armL','armR','mullionB','smile']);
  const payload=JSON.parse(proposal.text);
  assert.ok(payload.paired.includes('eyeA'));
  assert.ok(proposal.text.length<JSON.stringify(source.program).length);
  assert.equal(payload.broken.some(row=>row[1].startsWith('shellBase=')),false);
  assert.equal(diagnosis({program:Array.from({length:9},(_,i)=>'id'+i+'=notShape(.1)')}),undefined);
});

test('extra trials reproduce the real packets and keep high effort and focused edits outside the fixed suite',()=>{
  const {mantarraya,faro}=followUps.samples;
  for(const sample of [mantarraya,faro]) {
    assert.equal(digest(JSON.stringify(sample.payload)),sample.hash);
    assert.equal(digest(sample.content),sample.contentHash);
  }
  assert.equal(challenges.some(item=>item.id==='mantarraya'),false);
  const compass=editorChallenges.find(item=>item.id==='mantarraya');
  const high=recording(compass,'a');
  assert.equal(high.raw,mantarraya.content);
  assert.equal(mantarraya.payload.reasoning_effort,'high');
  assert.equal(mantarraya.payload.max_tokens,16384);
  const plan=prepareDirect(high.profile,JSON.parse(high.raw));
  assert.equal(plan.design.parts.length,21);
  assert.deepEqual(plan.warnings,[]);
  assert.throws(()=>recording(compass,'b'));
  assert.throws(()=>recording(compass,'a','correction'));
  const guard=editorChallenges.find(item=>item.id==='faro');
  const first=recording(guard,'b');
  assert.equal(digest(first.raw),faro.parent);
  const value=JSON.parse(first.raw);
  let packet;
  try { prepareDirect(first.profile,value); } catch(error) { packet=repairPacket(value,error); }
  assert.equal(packet.instructions,faro.payload.messages[0].content);
  assert.equal(packet.text,faro.payload.messages[1].content);
  const edits=[];
  const repaired=packet.apply(JSON.parse(faro.content),edits);
  assert.equal(edits.length,6);
  assert.deepEqual(repaired,JSON.parse(recording(guard,'b','lines').raw));
  assert.equal(prepareDirect(first.profile,repaired).design.parts.length,29);
  assert.throws(()=>recording(guard,'a','lines'));
  assert.throws(()=>recording(challenges[0],'b','lines'));
});

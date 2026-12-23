import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationClip, Group, Mesh, VectorKeyframeTrack } from 'three';
import { prepareDirect, sceneChoices } from '../src/modules/agent/deepseek-plan.js';
import { stagePacket } from '../src/modules/agent/stage-retry.js';
import { absolutePrint } from '../src/modules/agent/fabric-path.js';
import { sceneLine } from '../src/modules/agent/scene-line.js';
import { voiceTake } from '../src/modules/retro/film-voice.js';
import { readPlan } from '../src/modules/retro/plan-file.js';
import { webmTrack } from '../src/modules/viewport/video-webm.js';
import { screenBuffer, readScreen } from '../src/modules/viewport/console-screen.js';

test('display settings work across aspect ratios and reject foreign modes',()=>{
  assert.equal(screenBuffer('native',16/9),null);
  for (const [mode,screen] of ['psx','n64','dreamcast'].entries()) {
    const short=mode===2?480:240;
    assert.deepEqual(screenBuffer(screen,4/3),{mode,width:short*4/3,height:short});
    assert.deepEqual(screenBuffer(screen,9/16),{mode,width:short,height:Math.round(short*16/9)});
    assert(screenBuffer(screen,Number.MAX_VALUE).width<=3840);
    assert.deepEqual(screenBuffer(screen,NaN),screenBuffer(screen,4/3));
  }
  assert.equal(readScreen(undefined),'native');
  for(const value of ['constructor','old',0,[],{}])assert.throws(()=>readScreen(value));
});

const sample=JSON.parse(readFileSync(new URL('../src/data/psx/flash-shots.json',import.meta.url)));
const original=key=>JSON.parse(sample[key].raw);
const pair=[{x:-1,z:0},{x:1,z:0}];
const build=['cylinder 0 0 0 .4 .8 .4 color=#9DB724','sphere 0 .8 0 .4 .2 .4 color=#5EA893'];

test('a follow-up invents named geometry only, deduplicates all uses and sends no scene, prompt, actor or dialogue',()=>{
  const input={actors:pair,dialogue:['La clave del almacén','Está dentro'],items:['box 3 2 0 1 .1 .1 label=secreto',
    'turbine 4 0 -7 .4 1 .4 color=#6F6D6C','turbine 6 0 -7 .4 1 .4 color=#6F6D6C']};
  const before=JSON.stringify(input);
  const packet=stagePacket('set',input);
  assert.deepEqual(JSON.parse(packet.text),{missing:[{id:'turbine',uses:['scenery'],size:[.4,1,.4],color:'#6F6D6C'}]});
  assert.doesNotMatch(packet.text+packet.instructions,/almacén|dentro|secreto|-7/);
  const merged=packet.apply({builds:{turbine:build}});
  const args=prepareDirect('set',merged).args;
  assert.equal(args.items.length,5);
  assert.equal(args.items[0].label,'secreto');
  assert.equal(args.items[2].x,6);
  assert.equal(args.items[1].of,'turbine');
  assert.deepEqual(args.dialogue.lines,input.dialogue);
  assert.equal(JSON.stringify(input),before);
  assert.equal(stagePacket('set',merged),undefined);
  assert.match(sceneChoices(input)[0].to,/provisionales/);
  for(const answer of [{builds:{turbine:build},actors:[]},{builds:{turbine:build,another:build}},
    {builds:{turbine:['copy 0 0 0 of=secreto',...build]}},{builds:{turbine:['box 0 0 0 .2 .2 .2 def=another',...build]}},
    {builds:{turbine:['box 0 0 0 1 1 1 url=http://localhost',...build]}},{builds:{turbine:Array(11).fill(build[0])}}])
    assert.throws(()=>packet.apply(answer));
  assert.equal(JSON.stringify(input),before);
});

test('authored names can place builds in strings, array rows and objects without shadowing built-ins',()=>{
  const input={builds:{spool_1:build},items:['spool_1 0 0 0 yaw=35',['spool_1',1,0,0],{kind:'spool_1',x:-1,z:0}]};
  const before=JSON.stringify(input),edits=[];
  const {args}=prepareDirect('set',input,edits);
  const copies=args.items.filter(it=>it.kind==='copy'&&it.of==='spool_1');
  assert.deepEqual(copies.map(it=>it.x),[0,1,-1]);
  assert.equal(copies[0].yaw,35);
  assert.equal(args.items.filter(it=>it.def==='spool_1').length,2);
  assert.equal(JSON.stringify(input),before);
  assert.equal(stagePacket('set',input),undefined);
  const named=prepareDirect('set',{builds:{box:build},items:['box 0 0 0 1 1 1','copy 2 0 2 of=box']});
  assert.equal(named.args.items[0].kind,'box');
  assert.equal(named.args.items[1].of,'box');
  assert.throws(()=>prepareDirect('set',{...input,items:['spool_1 0 0 0 .4 .8 .6']}));
});

test('missing equipment accepts mixed placement formats and keeps private labels and positions local',()=>{
  const input={items:[{kind:'copy',x:3,z:-2,of:'fan_1'},
    {kind:'fan_1',x:-1,z:.25,size:[.4,1,.4],material:'metal',label:'privado'},
    ['fan_1',2,0,-1,[.4,1,.4],{material:'metal'}]]};
  const packet=stagePacket('set',input);
  assert.deepEqual(JSON.parse(packet.text),{missing:[{id:'fan_1',uses:['scenery'],size:[.4,1,.4],material:'metal'}]});
  const result=prepareDirect('set',packet.apply({builds:{fan_1:build}}));
  assert.deepEqual(result.args.items.filter(it=>it.of==='fan_1').map(it=>[it.x,it.z]),[[3,-2],[-1,.25],[2,-1]]);
  assert.equal(result.args.items[1].label,'privado');
  for(const item of [{...input.items[1],size:[.3,.5,.5]},['fan_1',2,0,-1,[.4,1,.4],{material:'privado'}],
    {kind:'fan_1',x:0,z:0,url:'private'},['fan_1',2,0,-1,-2,1,1]]){
    assert.equal(stagePacket('set',{items:[...input.items,item]}),undefined);
  }
  const vol=sceneChoices({items:input.items.slice(1)})[0];
  const basic=prepareDirect('set',vol.input).args.items;
  assert.equal(basic[0].label,'privado');
  assert.equal(basic[1].kind,'cylinder');
  assert.deepEqual(basic[1].size,[.4,1,.4]);
});

test('free silhouettes keep their exact extrusion depth in a gesture, a set or a missing component',()=>{
  const shape='extrude 0 0 0 depth=.04 profile=-.2:0,.2:0,.1:.3,-.15:.25 color=#C0402A';
  const sweep='sweep 0 0 0 profile=0:0:0:.08,.1:.2:0:.05,.3:.3:0:0 color=#54BA88';
  const hull='loft 0 0 0 profile=-.1:.04:.06:.1,0:.11:.16:.1,.1:.08:.12:.12';
  const builds={fin:[shape,sweep,hull]};
  const e=[];
  const positional=sceneLine(shape.replace('depth=',''),0,e);
  assert.deepEqual(positional,sceneLine(shape,0));
  assert.equal(positional.at(-1).depth,.04);
  assert.equal(e.length,1);
  assert.throws(()=>sceneLine(shape+' width=1',0));
  assert.throws(()=>sceneLine(shape.replace('depth=', '.1 depth='),0));
  const packet=stagePacket('set',{items:['copy 0 0 0 of=fin']});
  assert.match(packet.instructions,/extrude/);
  const scene=prepareDirect('set',packet.apply({builds})).args;
  const person=prepareDirect('actor',{face:'custom',outfit:'work',wear:{hand:'fin'},builds}).args;
  for(const rows of [person.parts,scene.items.filter(p=>p.def)]){
    assert.deepEqual(rows.map(o=>o.kind),['extrude','sweep','loft']);
    assert.equal(rows[0].depth,.04);
    assert(!Object.hasOwn(rows[0],'size'));
    assert.equal(rows[0].profile.length,4);
  }
  assert.throws(()=>packet.apply({builds:{fin:[shape.replace('.04','-.1'),sweep]}}));
  assert.throws(()=>packet.apply({builds:{fin:[shape,'extrude 0 0 0 depth=.04 profile=0:0,1:1,1:0,0:1']}}));
});

test('missing wearable can be supplied for a single actor or shared across the cast',()=>{
  const a={face:'custom',outfit:'work',wear:{hand:'device'}};
  const b={face:'custom',outfit:'work',wear:{other:'device'}};
  const solo=stagePacket('actor',a);
  assert.deepEqual(JSON.parse(solo.text).missing,[{id:'device',uses:['hand']}]);
  const answer={builds:{device:build}};
  assert.equal(prepareDirect('actor',solo.apply(answer)).args.parts[0].def,'device');
  const ensemble={actors:[{...a,...pair[0]},{...b,...pair[1]}],items:['copy 3 0 0 of=device']};
  const packet=stagePacket('set',ensemble);
  assert.deepEqual(JSON.parse(packet.text).missing,[{id:'device',uses:['scenery','hand','other']}]);
  const repaired=prepareDirect('set',packet.apply(answer)).args;
  assert.equal(repaired.actors[1].attach[0].of,'device');
  assert.equal(repaired.items.length,3);
  assert(!stagePacket('set',{...ensemble,actors:[{...a,x:55555}]}));
  assert(!stagePacket('set',{items:['copy 0 0 0 of=sk-testABC123456']}));
  assert(!stagePacket('set',{items:['copy 0 0 0 of=M','box .2 .3 .4 url=file']}));
  assert(!stagePacket('set',{items:['fetch 0 0 0 1 1 1']}));
  for(const unknown of ['material=private','color=confidential','step=0,0,nonsense','yaw=99999']){
    assert(!stagePacket('set',{items:['generator 0 0 0 1 1 1 '+unknown]}),unknown);
  }
  assert(!stagePacket('actor',{wear:{meeting:'device'}}));
  assert(!stagePacket('set',{items:['copy 0 0 0 of=a','copy 0 0 0 of=b','copy 0 0 0 of=c','copy 0 0 0 of=d']}));
});

test('Flash lighthouse repair replay keeps both paid messages and exposes the local mount choice',()=>{
  const value=original('beacon'),extra=sample.beacon.extra;
  const packet=stagePacket('set',value);
  assert.match(packet.localChoice,/frontales/);
  assert.deepEqual(JSON.parse(packet.text),{missing:[{id:'tank',uses:['scenery'],size:[.55,1.1,.55],color:'#5E6C6E',material:'metal'}]});
  assert.equal(extra.inputTokens+extra.outputTokens,485);
  const merged=packet.apply(JSON.parse(extra.raw));
  assert.deepEqual(merged.dialogue,value.dialogue);
  const plan=prepareDirect('set',merged);
  assert.equal(plan.args.items.filter(o=>o.def==='tank').length,9);
  assert.equal(plan.args.items.filter(o=>o.of==='tank').length,2);
  assert.equal(plan.args.items.filter(o=>o.kind==='copy').length,5);
  assert(!value.builds.tank);
  const [local]=sceneChoices(value);
  assert.match(local.to,/volúmenes provisionales/);
  assert.equal(prepareDirect('set',local.input).args.items.filter(o=>o.def==='tank').length,0);
});

test('short relative garment paths become safe absolute marks; shifted lathe heights and sign spacing are preserved',()=>{
  assert.equal(absolutePrint('M7 5h18v4H7zM14 9h4v18h-4z'),'M7 5H25V9H7ZM14 9H18V27H14Z');
  assert.equal(absolutePrint('M16 4l10 8-4 5-6-5-6 5-4-5z'),'M16 4L26 12 22 17 16 12 10 17 6 12Z');
  assert.equal(absolutePrint('m2 2q2 0 8 9l2 2z'),'M2 2Q4 2 10 11L12 13Z');
  for(const path of ['m1 1l2','m0 0l100 60 120 1z','m1,,1h20v10z','M0 0l5 4 9 2z<script>','m1 2h3v7z url(https://a)'])
    assert.equal(absolutePrint(path),undefined);
  const row=sceneLine('lathe 0 2 0 profile=.12:.1,.11:.2,.08:.3',0);
  assert.equal(row[2],2.1);
  assert.equal(row.at(-1).profile[0][1],0);
  assert(Math.abs(row[2]+row.at(-1).profile[2][1]-2.3)<1e-8);
  assert.throws(()=>sceneLine('lathe 0 2 0 profile=.12:.1,.11:0,.08:.3',0));
  assert.equal(sceneLine('sign 0 2 0 text=PARQUE NORTE ink=#FFFFFF',0).at(-1).finish.text,'PARQUE NORTE');
  assert.throws(()=>sceneLine('sign 0 2 0 text=PARQUE https://x',0));
});

test('captioned dialogue is portable, bounded and has two speaker slots',async()=>{
  const source=original('watch'),plan=prepareDirect('set',source);
  assert.deepEqual(plan.args.dialogue.lines,source.dialogue.lines);
  const restored=await readPlan(new Blob([JSON.stringify(plan)]));
  assert.deepEqual(restored,plan);
  const input=dialogue=>({actors:pair,items:['box 0 0 -1'],dialogue});
  const short=prepareDirect('set',input({lines:['Primero','Segundo'],seconds:4.5}));
  assert.deepEqual(short.args.dialogue.actors,[0,1]);
  for(const bad of [{lines:['a']},{lines:['a','b','c']},{lines:['a','']},
     {lines:['a','<img>']},{lines:['a','a'.repeat(89)]},{actors:[0,1],seconds:19}])
    assert.throws(()=>prepareDirect('set',input(bad)));
});

test('a local take drives only its speaker’s mouth without changing the saved animation',()=>{
  const actor=new Group(),mouths=[new Mesh(),new Mesh()];
  const tracks=mouths.map((mouth,i)=>{
    const g=new Group();actor.add(g);g.add(mouth);mouth.name='Habla '+i;
    return new VectorKeyframeTrack(mouth.uuid+'.scale',[0,.5,2,2.5,4],Array(15).fill(.1));
  });
  const original=new AnimationClip('Conversation',4,tracks);
  actor.userData.animationClips=[original];
  assert.equal(voiceTake(actor,[]).clip,original);
  const voice={samples:new Float32Array(48000).fill(.23),track:{duration:1,frames:[{open:.76,time:0}]}};
  const {clip,samples}=voiceTake(actor,[undefined,voice]);
  assert.equal(samples[100],0);
  assert(Math.abs(samples[96040]-.23)<.001);
  assert.deepEqual(clip.tracks[0].values,tracks[0].values);
  assert(clip.tracks[1].values[10]>.74);
  assert(clip.tracks[1].values[4]<.05);
  assert(tracks[1].values[10]<.11);
  assert.throws(()=>voiceTake(actor,[{...voice,samples:new Float32Array(98000)}]));
});

test('Opus packets are interleaved by media time with a keyframe at each cluster',async()=>{
  const audio={header:Buffer.from('OpusHead'),sampleRate:48000,delay:6500000,
    packets:[0,20,40,60].map((time,i)=>({time,data:Buffer.from('sound'+i)}))};
  const mux=webmTrack({width:720,height:1280,frames:2,fps:24,audio});
  for(let i=0;i<2;i++)mux.add({type:'key',timestamp:i*41667,byteLength:6,
    copyTo:data=>data.set(Buffer.from('frame'+i))});
  const b=Buffer.from(await mux.finish().arrayBuffer());
  assert(b.includes('OpusHead')&&b.includes('A_OPUS'));
  const order=['frame0','sound0','sound1','sound2','frame1','sound3'].map(text=>b.indexOf(text));
  assert(order.every((x,i)=>x>=0&&(!i||x>order[i-1])));
});

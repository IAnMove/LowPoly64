import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareDirect, sceneChoices } from '../src/modules/agent/deepseek-plan.js';
import { stagePacket } from '../src/modules/agent/stage-retry.js';
import { readDirectJSON } from '../src/modules/agent/direct-json.js';
import { shotTrials, withFinish, withShot } from '../src/modules/agent/direct-appearance.js';
import { validatedPlan } from '../src/modules/retro/plan-file.js';
import { describePlan, planBreakdown } from '../src/modules/retro/plan-breakdown.js';
import { isolate } from '../src/modules/retro/isolate.js';
import { webmTrack } from '../src/modules/viewport/video-webm.js';
import { createSet,createPortrait } from '../src/modules/retro/set.js';
import { bakeDialogue,blockDialogue } from '../src/modules/retro/conversation.js';
import { Box3, Vector3 } from 'three';

const samples=JSON.parse(readFileSync(new URL('../src/data/psx/flash-shots.json',import.meta.url)));
function authored({profile,raw,extra}){
  const value=readDirectJSON(raw).value;
  return extra?stagePacket(profile,value).apply(readDirectJSON(extra.raw).value):value;
}
const recipe=sample=>prepareDirect(sample.profile,authored(sample),[],{brief:sample.brief});
const map=args=>Object.assign(()=>null,{geometryOnly:true,era:args.era,world:args.world});
const build=plan=>{
  const solo=plan.command==='design_actor';
  const p=plan.args.dialogue?blockDialogue(plan.args):plan.args;
  const groups=solo?[createPortrait(map(p),p)]:createSet(map(p),p,{points:[]});
  if(p.dialogue)bakeDialogue(groups,p.dialogue);
  return groups;
};
const dimensions=nodes=>nodes.map(node=>{
  const box=new Box3().setFromObject(node,true);
  return [node.name,...box.min.toArray(),...box.max.toArray()];
});

test('Flash takes are original JSON receipts, replay in each look, and keep the source unmodified',()=>{
  assert.deepEqual(Object.keys(samples).sort(),[...Object.keys(shotTrials.set),...Object.keys(shotTrials.actor)].sort());
  for(const [id,sample] of Object.entries(samples)){
    const before=JSON.stringify(sample);
    assert.deepEqual(Object.keys(sample).sort(),['brief',...(id==='beacon'?['extra']:[]),'inputTokens','model','outputTokens','profile','raw']);
    assert(sample.inputTokens>0&&sample.outputTokens>0);
    assert(Object.hasOwn(shotTrials[sample.profile],id));
    const plan=recipe(sample);
    const parsed=authored(sample);
    assert(!('template' in parsed));
    const solo=sample.profile==='actor';
    const stats=planBreakdown(plan.args,solo);
    assert.equal(stats.people,solo?1:2);
    assert.deepEqual([...stats.definitions.keys()],Object.keys(parsed.builds));
    assert(stats.forms>=4&&stats.gear>0);
    assert.match(describePlan(plan.args,solo),/conjunto/);
    const groups=build(plan);
    assert.deepEqual(dimensions(groups),dimensions(build(recipe(sample))));
    for(const style of ['psx','dreamcast','n64']){
      const altered=withFinish(plan,style);
      assert.deepEqual(validatedPlan(altered),altered);
      const alternate=build(altered);
      assert.equal(alternate.length,groups.length);
      assert.deepEqual(alternate.map(x=>x.name),groups.map(x=>x.name));
      assert.equal(alternate.some(g=>g.userData.retroDialogue),!!plan.args.dialogue);
    }
    if(!solo){
      const actor=isolate(plan.args,'actors-0');
      assert.equal(actor.command,'design_actor');
      assert.equal(actor.args.attach.length,plan.args.actors[0].attach.length);
      const supported=validatedPlan(JSON.parse(JSON.stringify(actor)));
      const single=build(supported)[0];
      for(const pin of actor.args.attach)assert(single.getObjectByName(pin.of));
    }
    assert.equal(JSON.stringify(sample),before);
  }
  assert.equal(recipe(samples.platform).args.framing,'cast');
  const pair=recipe(samples.brigade);
  const close=withShot(withFinish(pair,'dreamcast'),'second');
  assert.equal(close.args.framing,'second');
  assert.deepEqual(pair.args.actors,close.args.actors);
  assert.deepEqual(pair.args.items,close.args.items);
});

test('a worn enclosure surrounds the head, not the crown, and a flat carried case hangs under the grip',()=>{
  const [actor]=build(recipe(samples.diver));
  const skull=actor.getObjectByName('Cabeza');
  const shell=actor.getObjectByName('diving_helmet');
  const point=skull.localToWorld(new Vector3(0,.122,0));
  assert(new Box3().setFromObject(shell,true).containsPoint(point));
  const plan=recipe(samples.platform);
  const officer=build(plan).find(n=>n.userData.retroActorRow===1);
  const caseBounds=new Box3().setFromObject(officer.getObjectByName('valija_policia'),true);
  let nearest=Infinity;
  officer.traverse(n=>{
    if(n.name.startsWith('Palma_'))nearest=Math.min(nearest,Math.abs(n.getWorldPosition(new Vector3()).y-caseBounds.max.y));
  });
  assert(nearest<.04,'knuckles near handle');
});

test('only complete geometry strings may recover from dictionary delimiters',()=>{
  const malformed='{"builds":{"X":{"box 0 0 0 1 1 1","sphere 0 1 0 .1"}},"items":["copy 0 0 0 of=X"]}';
  const {value,adjusted}=readDirectJSON(malformed,{describe:true});
  assert.deepEqual(adjusted,['closing']);
  assert.equal(prepareDirect('set',value).args.items.length,3);
  assert.throws(()=>readDirectJSON(malformed.replace('builds','items')));
  assert.throws(()=>readDirectJSON(malformed.slice(0,-1)));
  assert.throws(()=>readDirectJSON(malformed+'{}'));
  const invalid=malformed.replace('sphere 0 1 0 .1','box 1 0 0 url=file');
  assert.throws(()=>prepareDirect('set',readDirectJSON(invalid).value));
});

test('ambiguous and unfinished assemblies require explicit, revalidated choices and retain their original',()=>{
  const turn={builds:{A:['lathe 0 0 0 profile=.12:0,.14:.3,.11:.2'],B:['box 0 0 0 ...']},
    items:['copy 0 0 0 of=A']};
  const source=JSON.stringify(turn);
  assert.throws(()=>prepareDirect('set',turn));
  const [option]=sceneChoices(turn);
  assert.match(option.to,/silueta/);
  assert.match(option.to,/omitir B/);
  assert(prepareDirect('set',option.input));
  assert.equal(JSON.stringify(turn),source);
  const used={...turn,items:[...turn.items,'copy 1 0 0 of=B']};
  assert.equal(sceneChoices(used),undefined);
  const wire={builds:{A:['tube 0 0 0 .04 .3 0 .01 0 profile=0:0:0,.2:0:0,.3:.1:0']},items:turn.items};
  assert.throws(()=>prepareDirect('set',wire));
  assert.equal(prepareDirect('set',sceneChoices(wire)[0].input).args.items[1].radius,.01);
  assert.equal(sceneChoices({...wire,items:['copy 0 0 0 of=missing']}),undefined);
});

test('the offline video writer requires complete ordered chunks and an initial key frame',async()=>{
  const make=()=>webmTrack({width:1280,height:720,frames:2,fps:24});
  const chunk=(type,timestamp)=>({type,timestamp,byteLength:170,copyTo:data=>data.fill(0x55)});
  const bad=make();
  assert.throws(()=>bad.add(chunk('delta',0)));
  const muxer=make();
  muxer.add(chunk('key',0));
  assert.throws(()=>muxer.add(chunk('delta',0)));
  assert.throws(()=>muxer.finish());
  muxer.add(chunk('delta',41667));
  const out=muxer.finish();
  assert.equal(out.type,'video/webm');
  const bytes=Buffer.from(await out.arrayBuffer());
  assert.equal(bytes.readUInt32BE(),0x1a45dfa3);
  assert(bytes.includes('V_VP8')&&bytes.includes('Retrovisor'));
});

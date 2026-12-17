import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { postProposal } from '../src/modules/agent/scene-footing.js';
import { prepareDirect, directInstructions, sceneChoices } from '../src/modules/agent/deepseek-plan.js';
import { stageTrials, sceneTrials, realmTrials, withShot } from '../src/modules/agent/direct-appearance.js';
import { readDirectJSON } from '../src/modules/agent/direct-json.js';

const stages=JSON.parse(readFileSync(new URL('../src/data/psx/flash-stages.json',import.meta.url)));
test('PS2 scenes are raw Flash designs and open locally without choosing a correction',()=>{
  assert.deepEqual(Object.keys(stages),Object.keys(stageTrials));
  assert.deepEqual(sceneTrials,{...realmTrials,...stageTrials});
  for(const [id,p] of Object.entries(stages)){
    assert.equal(p.profile,'set');
    assert.match(p.model,/deepseek-v4\.1-flash/);
    const raw=readDirectJSON(p.raw).value,before=structuredClone(raw);
    const edits=[],plan=prepareDirect('set',raw,edits);
    assert.deepEqual(raw,before);
    assert.equal(plan.command,'compose_set');
    assert.equal(plan.args.world.art,'ps2');
    assert.equal(plan.args.era,'ps2');
    assert.equal(plan.args.items.length,raw.items.length);
    assert.ok(plan.args.items.length>6);
    assert.ok(plan.args.actors.length>=1);
    const guide=directInstructions('set',false,p.brief);
    assert.ok(guide.length<3000);
    assert.ok(!guide.includes(p.raw));
    assert.match(guide,/repeat=3 step=4.7,0/);
    if(id==='market'){
      const {items,actors}=plan.args;
      assert.equal(actors.length,2);
      const top=items.find(r=>r.kind==='counter');
      const pots=items.filter(r=>r.kind==='bouquet');
      assert.equal(pots.length,3);
      assert.ok(pots.every(p=>Math.abs(p.y-top.y-top.size[1])<1e-6));
      assert.equal(actors[0].cut,'braid');
      assert.equal(actors[1].prop,'lantern');
    }
    const wide=withShot(plan,'wide'),cast=withShot(wide,'cast');
    assert.equal(cast.args.framing,'cast');
    assert.deepEqual(cast.args.items,plan.args.items);
    assert.deepEqual(cast.args.actors,plan.args.actors);
  }
});

test('accept one contiguous size after options and unambiguous misplaced headwear only',()=>{
  const edits=[];
  const raw={items:['arch 4.6 5 -5 crown=point infill=gate surround=ruin 2 2.2 3.6 label=Gate'],
    actors:[{x:0,z:0,cut:'hood',face:'custom'}]};
  const plan=prepareDirect('set',raw,edits);
  assert.deepEqual(plan.args.items[0].size,[2,2.2,3.6]);
  assert.equal(plan.args.actors[0].hat,'hood');
  assert.equal(plan.args.actors[0].cut,undefined);
  assert.equal(raw.actors[0].cut,'hood');
  assert.equal(edits.length,2);
  assert.throws(()=>prepareDirect('set',{...raw,actors:[{...raw.actors[0],hat:'scarf'}]}));
  for(const extra of ['width=2 2 2 3','yaw=3 2 2 .3 4','x=4 2 2 3','yaw=3 2 2 roll=10 1',
      'yaw=3 2 2 -1','height=2 2 1 4','label=A 2 2 3 label=B','url=https://invalid.example 2 2 3']){
    const bad={items:['arch 1 0 2 '+extra]};
    assert.throws(()=>prepareDirect('set',bad),extra);
    assert.deepEqual(sceneChoices(bad)??[],[],extra);
  }
});

test('give the person an explicit choice between conflicting total and per-tread dimensions',()=>{
  const input={items:['roof -3.4 5.6 -5 0 0 0 roofShape=spire material=shingles',
    'steps 0 0 -2.2 4.4 .4 1.4 6 0.16 0.34 label=Stairs']};
  const source=structuredClone(input);
  assert.throws(()=>prepareDirect('set',input));
  const options=sceneChoices(input);
  assert.equal(options.length,2);
  const plans=options.map(o=>prepareDirect('set',o.input));
  assert.deepEqual(plans.map(o=>o.args.items[1].size),[[4.4,.4,1.4],[4.4,.96,2.04]]);
  for(const q of plans){
    assert.equal(q.args.items[1].steps,6);
    assert.equal(q.args.items[1].label,'Stairs');
    assert.equal(q.args.items[0].roofShape,'spire');
  }
  assert.deepEqual(input,source);
  const bad={items:[input.items[0],input.items[1]+' height=0.25']};
  assert.deepEqual(sceneChoices(bad)??[],[]);
});

test('a sculpted face is independent of the order of the cast and the random seed',()=>{
  const actor={x:1,z:0,visage:{eyes:.94,age:.31,lips:1.04}};
  const base={items:['table 0 0 -2'],actors:[actor,{x:2,z:0,face:'gentle',visage:actor.visage}]};
  const edits=[];
  const one=prepareDirect('set',{...base,seed:123},edits).args;
  const two=prepareDirect('set',{...base,seed:89,actors:base.actors.toReversed()}).args;
  assert.equal(one.actors[0].face,'custom');
  assert.equal(one.actors[1].face,'gentle');
  assert.deepEqual(one.actors,two.actors.toReversed());
  assert.equal(actor.face,undefined);
  assert.ok(edits.some(s=>s.startsWith('/actors/0/face')));
});

test('optional posts reach the recorded sign and lantern without moving the cast or crossing the brazier',()=>{
  const plan=prepareDirect('set',readDirectJSON(stages.market.raw).value);
  const old=structuredClone(plan);
  const suggestion=postProposal(plan);
  assert.deepEqual(suggestion.ids,[7,15]);
  assert.deepEqual(plan,old);
  const {args}=suggestion.plan,rows=args.items,added=rows.slice(plan.args.items.length);
  assert.equal(added.length,2);
  assert.deepEqual(rows.slice(0,plan.args.items.length),plan.args.items);
  assert.deepEqual(args.actors,plan.args.actors);
  for(const [i,p] of added.entries()){
    const origin=rows[suggestion.ids[i]-1];
    assert.equal(p.kind,'lathe');
    assert.equal(p.profile[0][1],0);
    assert.equal(p.profile.at(-1)[1],origin.y);
    assert.ok(Math.abs(p.x-rows[7].x)>.45+p.profile[0][0]);
  }
  assert.equal(postProposal(suggestion.plan),undefined);
});

test('stay clear of mounted props, water, people, suspended interiors and locked coordinates',()=>{
  const lamp='lantern 0 1.4 0';
  const ask=(items,rest={})=>postProposal(prepareDirect('set',{items,...rest}));
  assert.equal(ask([lamp]).type,'posts');
  assert.equal(ask([lamp],{ground:'none'}),undefined);
  assert.equal(ask([lamp],{ground:'water'}),undefined);
  assert.equal(ask([lamp],{snap:false}),undefined);
  assert.equal(ask([lamp],{actors:[{x:0,z:0}]}),undefined);
  assert.equal(ask(['box 0 0 0 .4 .4 .4',lamp]),undefined);
  assert.equal(ask(['table 0 0 0 label=T','lantern top:T 0 0']),undefined);
  assert.equal(ask(['box 0 2.45 0 3 .3 3',lamp]),undefined);
  assert.equal(ask(['box -3 0 0 .3 1.5 .3 repeat=2 step=3,0',lamp]),undefined);
  assert.equal(ask(['lantern 0 .05 0']),undefined);
});

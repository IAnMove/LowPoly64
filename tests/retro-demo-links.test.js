import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {worldField} from '../src/modules/retro/world-spec.js';
import {readFileSync} from 'node:fs';
import {validateToolArguments} from '../src/modules/agent/tool-validation.js';
import {previewWorld} from '../src/modules/retro/world-demo.js';
import {worldMoods} from '../src/modules/retro/world-moods.js';

const all=JSON.parse(readFileSync(new URL('../src/data/psx/flash-worlds.json',import.meta.url)));
test('a bundled plan can be reopened in a local style while keeping its receipt and its geometry',()=>{
  const entry=all['flash-puerto'],before=structuredClone(entry);
  for(const key of Object.keys(worldMoods)){
    const plan=previewWorld(entry.plan,new URLSearchParams({mood:key,art:'wash',hero:'ballena'}));
    assert.deepEqual(plan.args.world,{...worldMoods[key].world,art:'wash'});
    assert.equal(plan.args.light,worldMoods[key].light);
    assert.equal(plan.args.hero,'ballena');
    for(const field of ['actors','items','camera','ground','seed'])assert.deepEqual(plan.args[field],before.plan.args[field]);
    validateToolArguments(plan.command,plan.args);
  }
  assert.deepEqual(entry,before);
});

test('unknown links cannot supply custom rows, URLs, lights, arbitrary JSON, or unused definitions',()=>{
  const plan=all['flash-mapa'].plan;
  for(const p of ['','mood=constructor','art=__proto__','hero=-1','hero=90','hero=http://example.org','palette=neon&items=[]','world=1']){
    assert.equal(previewWorld(plan,new URLSearchParams(p)),plan);
  }
  const other=all['flash-bosque'].plan;
  const p=previewWorld(other,new URLSearchParams('hero=7&art=ink'));
  assert.equal(p.args.hero,7);
  validateToolArguments(p.command,p.args);
  assert.equal(p.args.world.art,'ink');
  const def=other.args.items.findIndex(o=>o.def);
  assert.ok(def>=0);
  assert.equal(previewWorld(other,new URLSearchParams({hero:String(def)})),other);
});

// planHash from the original evidence.json of the eight selected sessions.
// These fingerprints detect later changes. They are not provider signatures.
// Local revisions belong in a transformation applied after loading the plan.
const accepted={
  'puerto-r5':'9a202c5a8c161589c5ad2c43089d73488bc75f4edfee5b184c7bb62f8ce2d1be',
  'mapa-r7':'7e025b0f46cd4bd4530b1baf9cc3f70c01d331c0b8fe41769ddb5e995556e94d',
  'azotea-r8':'053f8f94dacfe41d7d90eee6412b2b9e8df66c0524691d727ad0b824bda3c216',
  'cielo-r2':'cb5010de68b8076b23e7914bda249abbde403d8f425f575459b8d68a13d699c5',
  'lavanderia-r2':'1cc28ed702efddcea1161bb4fdcc84ac7e42e9dec97cfe62ab1e314f190cabc7',
  'plaza-r5':'a5929561de874d60de81455a7369ad19a688b392301d3612007da19d3d26f587',
  'bosque-r3':'f9e7dcbf3a98db6819e889b10257945586fbe125b2bd2cc4cfa4d3055900d51f',
  'desierto-r3':'afd19837e347aad400c2706390f1551131c8311cf0c341825e06ed55d85c81e1',
};
test('bundled world examples match the accepted Flash plans, including the unadjusted coordinates',()=>{
  const keys=Object.values(all).map(entry=>entry.session.id);
  assert.deepEqual(keys.sort(),Object.keys(accepted).sort());
  for(const {prompt,plan,session,usage} of Object.values(all)){
    const bytes=JSON.stringify(plan,null,2)+'\n';
    assert.equal(createHash('sha256').update(bytes).digest('hex'),accepted[session.id],session.id);
    assert.equal(plan.command,'compose_set');
    assert.equal(session.request,'Usa compose_set una vez y responde en una frase.\n'+prompt);
    assert.match(session.glbSha256,/^[a-f0-9]{64}$/);
    assert.equal(usage.total,usage.input+usage.output+usage.reasoning+usage.cacheRead+usage.cacheWrite);
    validateToolArguments(plan.command,plan.args);
  }
});

test('every lighting preset and art style works with the eight sets without changing placement',()=>{
  for(const [id,{plan}] of Object.entries(all)){
    const neutral=structuredClone(plan);
    delete neutral.args.world.art;
    const original=structuredClone(neutral);
    const scene=structuredClone(plan.args);
    delete scene.world;
    delete scene.light;
    for(const mood of Object.keys(worldMoods))for(const style of [null,...worldField.properties.art.enum]){
      const params=new URLSearchParams({mood});
      if(style)params.set('art',style);
      const variant=previewWorld(neutral,params);
      const {world,light,...geometry}=variant.args;
      const expected=worldMoods[mood];
      const label=[id,mood,style??'realism'].join(' ');
      assert.equal(light,expected.light,label);
      assert.deepEqual(world,{...expected.world,...(style?{art:style}:{})},label);
      assert.deepEqual(geometry,scene,label);
      assert.doesNotThrow(()=>validateToolArguments(variant.command,variant.args),label);
    }
    assert.deepEqual(neutral,original);
  }
});

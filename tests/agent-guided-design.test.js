import test from 'node:test';
import assert from 'node:assert/strict';
import { constrainPlan, planChoices, validatePlan } from '../src/modules/objects/design-plan.js';
import { assemblePlan } from '../src/modules/objects/plan-assembly.js';
import { compileObject } from '../src/modules/objects/object-design.js';
import { requestObjectPlan } from '../server/agent/provider-client.js';

const plan = { base: 'robot', paint: 'blue', trim: 'gold', front: 'auto', top: 'auto', sides: 'auto', stand: 'auto' };

test('guided workshop sends only missing choices to Ollama and validates the returned assembly',async t=>{
  const brief = 'Molino de cuatro aspas con eje frontal y ventana a la derecha';
  let answer = {cap:'cone',paint:'white',trim:'blue',finish:'classic'};
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const body=JSON.parse(options.body);
    assert.deepEqual(body.format.required,['cap','paint','trim','finish']);
    const content=JSON.stringify(answer);
    return Response.json({response:content,message:{content}});
  });
  for (const model of ['deepseek-r1:1.5b','qwen3:4b']) {
    const {plan,fixed}=await requestObjectPlan({model,brief});
    assert.deepEqual(plan,{...answer,base:'windmill',shaft:'front',glazing:'right',blades:'4'});
    assert.deepEqual(fixed,['base','shaft','glazing','blades']);
    assert.equal(assemblePlan(plan).motion.target,'aspas');
  }
  answer.cap='unknown';
  await assert.rejects(requestObjectPlan({model:'qwen3:4b',brief}),/incompleto/);
});

test('Spanish details constrain only specified slots without polluting later requests', () => {
  const { fixed, schema } = constrainPlan('Vehículo azul y dorado con dos faros, sin brazos y con hélice');
  assert.deepEqual(fixed, { base: 'rover', paint: 'blue', trim: 'gold', front: 'lights', sides: 'none', top: 'rotor' });
  assert.deepEqual(schema.properties.base.enum, ['rover']);
  assert.deepEqual(constrainPlan('a new robot').schema.properties.top.enum, planChoices.top);
  assert.equal(constrainPlan('Un tucán rojo').fixed.sides, 'auto');
  assert.throws(() => validatePlan({ ...plan, top: 'bad' }));
  assert.throws(() => validatePlan({ ...plan, extra: true }));
  assert.throws(() => validatePlan({ base: 'robot' }));
});

test('all guided bases and interchangeable parts compile into editable, supported geometry', () => {
  for (const base of planChoices.base) {
    assert.ok(compileObject(assemblePlan({ ...plan, base })).layout.length);
  }
  for (const base of ['robot', 'rover', 'game', 'tower', 'kiosk']) {
    for (const slot of ['front', 'top', 'sides', 'stand']) {
      for (const option of planChoices[slot]) {
        const recipe = assemblePlan({ ...plan, base, [slot]: option });
        const { layout } = compileObject(recipe);
        assert.ok(layout.length, base + ' ' + slot + ' ' + option);
        assert.equal(new Set(layout.map(row => row.name)).size, layout.length);
      }
    }
  }
});

test('Ollama guided design sends no scene, credentials or tools and rejects invalid output', async t => {
  const calls = [];
  let content = JSON.stringify(plan);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    return Response.json({ response: content, message: { content }, eval_count: 55 });
  });
  const input = { baseUrl: '192.168.1.31', brief: 'Robot naranja con hélice', model: 'deepseek-r1:1.5b',
    history: ['private conversation'], scene: 'secret recipe' };
  const result = await requestObjectPlan(input);
  assert.equal(result.plan.top, 'rotor');
  assert.equal(result.plan.paint, 'orange');
  assert.equal(result.outputTokens, 55);
  await requestObjectPlan({ ...input, model: 'qwen3:4b' });
  assert.equal(calls[0].url, 'http://192.168.1.31:11434/api/generate');
  assert.equal(calls[0].body.raw, true);
  assert.equal(calls[1].url, 'http://192.168.1.31:11434/api/chat');
  assert.equal(calls[1].body.messages.length, 2);
  for (const { body, options } of calls) {
    assert.equal(body.tools, undefined);
    assert.equal(options.redirect, 'error');
    assert.deepEqual(Object.keys(options.headers), ['content-type']);
    assert.doesNotMatch(options.body, /private conversation|secret recipe/);
    assert.deepEqual(body.format.properties.paint.enum, ['orange']);
  }
  await assert.rejects(requestObjectPlan({ ...input, baseUrl: 'https://example.org' }));
  await assert.rejects(requestObjectPlan({ ...input, brief: ' ' }));
  assert.equal(calls.length, 2);
  content = 'no JSON';
  await assert.rejects(requestObjectPlan(input), /JSON/);
  content = JSON.stringify({ ...plan, malicious: true });
  await assert.rejects(requestObjectPlan(input), /incompleto/);
});

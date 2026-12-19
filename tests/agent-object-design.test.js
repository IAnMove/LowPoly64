import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import Ajv from 'ajv';
import { compileObject, reviseObject } from '../src/modules/objects/object-design.js';
import { OBJECT_EXAMPLES, objectPrompt } from '../src/modules/objects/object-examples.js';
import { SHAPES } from '../src/modules/objects/object-schema.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { PROVIDER_TOOLS } from '../src/modules/agent/tool-catalog.js';
import { runAssistantTurn } from '../server/agent/assistant-runner.js';
import { createLatheGeometry } from '../src/modules/viewport/custom-geometries.js';

test('examples are valid, deterministic and compact in both languages', () => {
  for (const [id, design] of Object.entries(OBJECT_EXAMPLES)) {
    const snapshot = structuredClone(design);
    const result = compileObject(design);
    assert.deepEqual(design, snapshot);
    assert.deepEqual(compileObject(design), result);
    assert.equal(result.pieces.length, { radio: 34, lantern: 11, stool: 8, camper: 45, fan: 40, arcade: 66, bonsai: 25, toucan: 28, guitar: 34, seaplane: 25, camera: 27 }[id]);
    assert.equal(new Set(result.pieces.map(p => p.name)).size, result.pieces.length);
    assert.equal(validateToolArguments('preview_object', { recipe: design }).render, true);
  }
  for (const language of ['es', 'en']) {
    const prompt = objectPrompt('Telescope', language);
    assert.ok(prompt.includes('Telescope'));
    assert.ok(prompt.includes(JSON.stringify(OBJECT_EXAMPLES.stool)));
    assert.ok(prompt.length < 3000);
  }
});

test('mirrors reflect position and rotation, edits preserve the prior preview', () => {
  const prior = OBJECT_EXAMPLES.stool;
  const next = reviseObject(prior, { palette: { trim: '#abc' }, parts: [
    { ...prior.parts[0], size: [2, 0.26, 1.48] },
  ] }, ['footrest']);
  assert.equal(prior.parts.length, 4);
  assert.notEqual(prior.palette.trim, next.palette.trim);
  assert.equal(next.palette.body, prior.palette.body);
  const items = compileObject(next).pieces;
  assert.equal(items.length, 6);
  assert.equal(items[0].geometry.vertices[0][0], -1);
  const leg = items.find(p => p.name === 'leg_X');
  assert.deepEqual(leg.position, [-0.64, 0.63, 0.46]);
  assert.ok(Math.abs(leg.rotation[2] + Math.PI / 30) < 1e-8);
  assert.throws(() => reviseObject(prior, {}, ['unknown']), /Unknown part/);
});

test('bevel faces have positive area, outward normals and a closed manifold', () => {
  const { vertices, faces } = compileObject(OBJECT_EXAMPLES.radio).pieces[0].geometry;
  assert.equal(vertices.length, 24);
  assert.equal(faces.length, 44);
  const edges = new Map();
  for (const face of faces) {
    const [a, b, c] = face.map(i => new Vector3(...vertices[i]));
    assert.ok(b.sub(a).cross(c.sub(a)).dot(a) > 0);
    face.forEach((v, i) => {
      const key = [v, face[(i + 1) % 3]].sort().join(':');
      edges.set(key, (edges.get(key) || 0) + 1);
    });
  }
  assert.ok([...edges.values()].every(n => n === 2));
});

test('lathe poles produce no collapsed triangles and keep the original vertex layout', () => {
  const { geometry } = compileObject(OBJECT_EXAMPLES.lantern).pieces[0];
  const mesh = createLatheGeometry(geometry.params);
  const { points, segments } = geometry.params;
  assert.equal(mesh.attributes.position.count, segments * points.length);
  assert.equal(mesh.index.count / 3, 2 * segments * (points.length - 2));
  for (let i = 0; i < mesh.index.count; i += 3) {
    const [a, b, c] = [i, i + 1, i + 2].map(n => new Vector3().fromBufferAttribute(mesh.attributes.position, mesh.index.getX(n)));
    assert.ok(b.sub(a).cross(c.sub(a)).lengthSq() > 0);
  }
  mesh.dispose();
});

test('shape grammar rejects ambiguous input and bounds expanded work', () => {
  const part = { name: 'part', at: [1, 0, 1], size: [1, 1, 1], shape: 'box' };
  const make = (...parts) => compileObject({ name: 'test', parts });
  for (const shape of SHAPES.filter(shape => shape !== 'lathe')) {
    assert.ok(make({ ...part, shape }).pieces[0].geometry.type);
  }
  for (const bad of [
    { size: [0, 1, 1] }, { at: [0, NaN, 0] }, { shape: 'lathe' }, { shape: 'lathe', profile: [[0, 0], [1, 1], [1, 1]] },
    { color: 'sparkle' }, { mirror: 'x', at: [0, 0, 0] }, { repeat: { count: 2, step: [0, 0, 0] } }, { typo: true },
  ]) assert.throws(() => make({ ...part, ...bad }), error => error.code === 'INVALID_OBJECT_RECIPE' && error.details[0].path.startsWith('/parts/0'));
  assert.throws(() => make(part, part), /Duplicate/);
  const grid = { ...part, mirror: 'xz', repeat: { count: 32, step: [0, 0.5, 0] } };
  assert.throws(() => make(grid, { ...grid, name: 'other' }), /Maximum 240/);
});

test('Astra defaults to stateless Responses, replays encrypted items and handles strict nullable recipes', async t => {
  const original = { key: process.env.OPENAI_API_KEY, model: process.env.RETROVISOR_OPENAI_MODEL };
  t.after(() => {
    for (const [key, value] of [['OPENAI_API_KEY', original.key], ['RETROVISOR_OPENAI_MODEL', original.model]]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.OPENAI_API_KEY = 'mock-key';
  delete process.env.RETROVISOR_OPENAI_MODEL;
  const reasoning = { type: 'reasoning', id: 'rs_test', encrypted_content: 'opaque', summary: [] };
  const recipe = { format: null, version: null, origin: null, style: null, finish: null, name: 'Bell', palette: null, modules: null, motion: null, parts: [{
    name: 'rim', shape: 'ring', size: [2, 2, 0.2], at: [0, 1, 0],
    mirror: null, mirrorAbout: null, material: null, color: null, colors: null, print: null, marks: null, detail: null, chamfer: null,
    profile: null, capTop: null, capBottom: null, repeat: null, rotation: null, attach: null, radial: null,
  }] };
  const args = { recipe, base: null, remove: null, render: null };
  const schema = PROVIDER_TOOLS.find(tool => tool.name === 'preview_object').parameters;
  assert.equal(new Ajv().validate(schema, args), true);
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.ok(url.endsWith('/responses'));
    requests.push(JSON.parse(opts.body));
    const output = requests.length === 1
      ? [reasoning, { type: 'function_call', call_id: 'p', name: 'preview_object', arguments: JSON.stringify(args) }]
      : [{ type: 'message', content: [{ type: 'output_text', text: 'Vista lista.' }] }];
    return Response.json({ output });
  });
  const commands = [];
  const run = async model => {
    const events = runAssistantTurn({ provider: 'openai', model, messages: [{ role: 'user', content: 'Vista previa' }],
      callCommand: async (name, data) => {
        commands.push([name, data]);
        return { ok: true, command: name, data: { inScene: false } };
      },
    });
    for await (const event of events) if (event.type === 'tool_completed') assert.equal(event.ok, true);
  };
  await run();
  assert.equal(commands[0][0], 'preview_object');
  assert.equal(commands[0][1].render, true);
  for (const key of ['color','capTop','capBottom'])
    assert.equal(Object.hasOwn(commands[0][1].recipe.parts[0], key), false);
  assert.equal(requests[0].model, 'gpt-6.2-astra');
  assert.equal(requests[0].input[0].role, 'developer');
  assert.equal(requests[0].store, false);
  assert.equal(requests[0].reasoning.effort, 'medium');
  assert.deepEqual(requests[0].include, ['reasoning.encrypted_content']);
  assert.deepEqual(requests[1].input[2], reasoning);
  assert.equal(requests[1].input[4].type, 'function_call_output');
  await run('custom-model');
  assert.equal(requests[2].model, 'custom-model');
  assert.equal(requests[2].reasoning, undefined);
});

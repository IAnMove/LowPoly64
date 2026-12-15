import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bases,
  castExamples,
  castGuide,
  compactCast,
  fields,
  resolveCast,
  validateCast,
} from '../src/modules/character-studio/cast/catalog.js';
import { createCastDefinition } from '../src/modules/character-studio/cast/geometry.js';
import { readCastBrief, constrainCast, finishCastPlan } from '../src/modules/character-studio/cast/planner.js';

test('all cast starters and examples round trip through short recipes and the LLM guide', () => {
  const guide = castGuide();
  for (const base of bases) {
    const recipe = resolveCast({ base });
    assert.deepEqual(compactCast(recipe), { base });
    assert.deepEqual(resolveCast(compactCast(recipe)), recipe);
    assert.ok(guide.includes(base));
  }
  for (const { plan } of castExamples) {
    assert.ok(guide.includes(JSON.stringify(plan)));
    assert.deepEqual(resolveCast(compactCast(plan)), resolveCast(plan));
  }
  for (const value of [
    null,
    {},
    [],
    { eyes: 'nope' },
    { base: 'other' },
    { name: ' ' },
    { name: 42 },
    { name: 'X'.repeat(61) },
    { __proto__: null, constructor: 'a' },
    JSON.parse('{"__proto__":{}}'),
  ])
    assert.equal(validateCast(value).ok, false);
});

test('all body molds, accessories and detail levels yield finite indexed meshes on the standard skeleton', () => {
  function check(recipe) {
    const d = createCastDefinition(recipe);
    const names = new Set(d.pieces.map((p) => p.name));
    assert.equal(names.size, d.pieces.length);
    assert.equal(d.skeletonId, 'HUMANOID_STANDARD');
    assert.equal(Object.values(d.slotMap).flat().length, names.size);
    for (const joint of ['Hips', 'Head', 'HEAD', 'PELVIS', 'HAND_R', 'HAND_L', 'FOOT_R', 'FOOT_L'])
      assert.ok(names.has(joint), joint);
    let triangles = 0;
    for (const { name, parent, position, geometry } of d.pieces) {
      assert.ok(!parent || names.has(parent), name);
      assert.ok(position.every(Number.isFinite), name);
      if (geometry.type === 'label') continue;
      assert.ok(
        geometry.vertices.every((v) => v.length === 3 && v.every(Number.isFinite)),
        name,
      );
      assert.ok(
        geometry.faces.every(
          (face) =>
            face.length === 3 &&
            new Set(face).size === 3 &&
            face.every((i) => Number.isInteger(i) && i >= 0 && i < geometry.vertices.length),
        ),
        name,
      );
      triangles += geometry.faces.length;
    }
    return triangles;
  }
  for (const base of bases) {
    const full = check({ base }),
      lite = check({ base, detail: 'lite' });
    assert.ok(lite < full && full < 2500, base);
  }
  for (const [key, values] of Object.entries(fields))
    for (const value of values) check({ base: 'nima', [key]: value });
});
test('closed local plans respect concrete requests, including negative accessories, and expose independent choices', () => {
  const brief =
    'Iris, mecánica PS1 delgada, trenzas turquesa, chaqueta roja, sin gafas y sin mochila. Botas negras.';
  const request = constrainCast(brief);
  assert.deepEqual(request.fixed, {
    base: 'vera',
    name: 'Iris',
    body: 'psx_slim',
    hair: 'braids',
    hairColor: 'teal',
    outfit: 'jacket',
    jacket: 'red',
    glasses: 'none',
    pack: 'none',
    boots: 'black',
  });
  assert.equal(request.schema.properties.hair, undefined);
  const answer = Object.fromEntries(request.schema.required.map((k) => [k, 'auto']));
  answer.eyes = 'sleepy';
  assert.equal(resolveCast(finishCastPlan(answer, request)).eyes, 'sleepy');
  assert.throws(() => finishCastPlan({ ...answer, base: 'nima' }, request), { code: 'INVALID_CAST' });
  assert.throws(() => finishCastPlan({}, request), { code: 'INVALID_CAST' });
  assert.throws(() => finishCastPlan({ ...answer, eyes: 'arbitrary' }, request), { code: 'INVALID_CAST' });
  assert.equal(readCastBrief('blue coat and black hair').hairColor, 'black');
  assert.equal(readCastBrief('A PS1 mechanic with a green coat, no glasses and no backpack.').pack, 'none');
});

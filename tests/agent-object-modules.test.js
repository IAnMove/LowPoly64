import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Euler } from 'three';
import { compileObject, reviseObject } from '../src/modules/objects/object-design.js';
import { objectCapabilities, OBJECT_EXAMPLES, objectPrompt } from '../src/modules/objects/object-examples.js';
import { EXAMPLE_IDS } from '../src/modules/objects/object-schema.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

const box = (name, size = [1, 1, 1]) => ({ name, shape: 'box', size });
const build = (parts, modules = []) => compileObject({ name: 'assembly', parts, modules });
const instance = (use) => ({ name: 'unit', use });

test('agent receives only errors for the selected part variant', () => {
  const parts = [
    {
      name: 'hose',
      shape: 'sweep',
      path: [
        [1, 1, 1],
        [1, 1, 1, 0.2],
      ],
    },
  ];
  assert.throws(
    () => validateToolArguments('preview_object', { recipe: { modules: [{ name: 'wire', parts }] } }),
    (error) => error.details.length === 1 && error.details[0].path === '/recipe/modules/0/parts/0/path/0',
  );
});

test('each advertised component fits its published dimensions and is editable as source', () => {
  const { components } = objectCapabilities();
  assert.equal(components.length, 56);
  assert.equal(new Set(components.map((c)=>c.id)).size, 56);
  assert.deepEqual(EXAMPLE_IDS.slice().sort(), Object.keys(OBJECT_EXAMPLES).sort());
  for (const { id, size } of components) {
    const args = validateToolArguments('get_object_capabilities', { component: id });
    const { module } = objectCapabilities(args.example, args.component);
    const original = build([instance(id)]);
    assert.deepEqual(original.layout[0].size, size, id);
    assert.deepEqual(build([instance(module.name)], [module]).pieces, original.pieces, id);
    assert.deepEqual(build([{ ...instance(id), size: [3, 2, 1] }]).layout[0].size, [3, 2, 1], id);
  }
  for (const lang of ['en', 'es']) {
    const prompt = objectPrompt('travel', lang, OBJECT_EXAMPLES.camper);
    assert.ok(prompt.includes(JSON.stringify(OBJECT_EXAMPLES.camper)));
    assert.ok(prompt.includes('sweep'));
    assert.ok(!prompt.includes(JSON.stringify(OBJECT_EXAMPLES.stool)));
  }
});

test('nested assemblies fit tilted pieces exactly, propagate slot overrides and revise by name', () => {
  const modules = [
    { name: 'outer', parts: [{ ...instance('inner'), palette: { body: 'accent' } }] },
    { name: 'inner', parts: [{ ...box('beam', [3, 1, 1]), rotation: [0, 0, 45] }] },
  ];
  const base = {
    name: 'nested',
    modules,
    parts: [
      { ...instance('outer'), size: [4, 2, 1], at: [3, 0, 0], palette: { accent: 'trim' }, mirror: 'x' },
      { ...box('lid', [10, 1, 1]), attach: { to: 'unit', face: 'top' }, at: [0, 0, 0.2] },
    ],
  };
  const snapshot = structuredClone(base);
  const a = compileObject(base);
  assert.deepEqual(a.layout[0], {
    name: 'unit',
    use: 'outer',
    center: [0, 0, 0],
    pieces: 2,
    triangles: 24,
    size: [10, 2, 1],
  });
  assert.deepEqual(a.layout[1].center, [0, 1.5, 0.2]);
  assert.deepEqual(a.paletteSlots, ['trim', 'body']);
  assert.equal(a.pieces[0].geometry.type, 'custom');
  const replacement = { name: 'inner', parts: [{ ...box('bar'), color: '#012345' }] };
  const next = reviseObject(base, { modules: [replacement] });
  assert.equal(next.modules.length, 2);
  assert.equal(compileObject(next).pieces[1].color, '#012345');
  assert.deepEqual(base, snapshot);
  assert.throws(() => reviseObject(base, { modules: [replacement, replacement] }), /Conflicting/);
});

test('attach uses the rotated extents on each face and radial copies turn around the specified axis', () => {
  const root = { ...box('core', [2, 4, 6]), rotation: [0, 90, 0], at: [2, 4, 6] };
  const centers = {
    top: [2, 6.5, 6],
    bottom: [2, 1.5, 6],
    left: [-1.5, 4, 6],
    right: [5.5, 4, 6],
    front: [2, 4, 7.5],
    back: [2, 4, 4.5],
  };
  for (const [face, expected] of Object.entries(centers)) {
    assert.deepEqual(
      build([root, { ...box('plate'), attach: { to: 'core', face } }]).layout[1].center,
      expected,
      face,
    );
  }
  const copies = build([{ ...box('bar', [1, 2, 1]), at: [0, 2, 0], radial: { axis: 'z', count: 4 } }]);
  assert.deepEqual(
    copies.pieces.map((p) => p.position),
    [
      [0, 2, 0],
      [-2, 0, 0],
      [0, -2, 0],
      [2, 0, 0],
    ],
  );
  assert.deepEqual(copies.layout[0].size, [6, 6, 1]);
});

test('beam and rod axes meet both requested endpoints, even when pointing down', () => {
  for (const shape of ['rod', 'beam'])
    for (const to of [
      [2, -1, 1],
      [1, -1, 3],
    ]) {
      const from = [1, 2, 3];
      const [leaf] = build([{ name: 'link', shape, width: 0.2, from, to }]).pieces;
      const axis = new Vector3(0, leaf.geometry.params.height / 2, 0).applyEuler(new Euler(...leaf.rotation));
      const middle = new Vector3(...leaf.position);
      assert.ok(
        middle
          .clone()
          .sub(axis)
          .distanceTo(new Vector3(...from)) < 1e-8,
      );
      assert.ok(middle.add(axis).distanceTo(new Vector3(...to)) < 1e-8);
    }
});

test('curved sweeps and their reflections are closed with consistent winding and positive volume', () => {
  const path = [
    [1, 0, 0, 0.4],
    [1, 1, 0, 0.3],
    [1.3, 1.5, 0.2, 0.25],
    [2, 2, 0, 0.1],
  ];
  const { pieces } = build([{ name: 'stem', shape: 'sweep', path, mirror: 'x' }]);
  assert.equal(pieces.length, 2);
  for (const {
    geometry: { vertices, faces },
  } of pieces) {
    const edges = new Map();
    let volume = 0;
    for (const f of faces) {
      const [a, b, c] = f.map((n) => new Vector3(...vertices[n]));
      assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).lengthSq() > 1e-12);
      volume += a.dot(b.cross(c)) / 6;
      for (let i = 0; i < 3; i++) {
        const s = f[i],
          e = f[(i + 1) % 3];
        const key = [Math.min(s, e), Math.max(s, e)].join('/');
        edges.set(key, [...(edges.get(key) || []), Math.sign(s - e)]);
      }
    }
    assert.ok(volume > 0);
    for (const directions of edges.values()) assert.deepEqual(directions.sort(), [-1, 1]);
  }
});

test('assembly errors point to the offending part and bound expansion even with cached modules', () => {
  const ref = instance('mod');
  const bad = (parts, modules, pattern) => assert.throws(() => build(parts, modules), pattern);
  bad([ref], [], /Unknown module/);
  bad([instance('constructor')], [], /Unknown module/);
  bad(
    [ref],
    [
      { name: 'mod', parts: [instance('b')] },
      { name: 'b', parts: [ref] },
    ],
    /Circular/,
  );
  bad([ref], [{ name: 'wheel', parts: [box('a')] }], /reserved/);
  bad([{ ...ref, shape: 'box' }], [], /parts\/0\/shape/);
  bad([{ ...box('a'), attach: { to: 'b', face: 'right' } }, box('b')], [], /attach\/to/);
  bad([{ ...box('a'), at: [1, 0, 0], radial: { count: 2, axis: 'x' } }], [], /coincide/);
  bad(
    [{ ...box('a'), repeat: { count: 2, step: [1, 0, 0] }, radial: { count: 3, axis: 'z' } }],
    [],
    /Choose repeat/,
  );
  bad(
    [{ ...instance('wheel'), repeat: { count: 32, step: [0, 1, 0] }, mirror: 'xz', at: [1, 0, 1] }],
    [],
    /Maximum 240/,
  );
  bad([ref], [{ name: 'mod', parts: Array.from({ length: 96 }, (_, i) => box('p' + i)) }], /96 declared/);
  const modules = Array.from({ length: 7 }, (_, i) => ({
    name: 'level' + i,
    parts: [i ? instance('level' + (i - 1)) : box('base')],
  }));
  bad([instance('level0'), { name: 'deep', use: 'level6' }], modules, /depth/);
  for (const path of [
    [
      [0, 0, 0, 1],
      [0, 0, 0, 1],
    ],
    [
      [0, 0, 0, 1],
      [0, 1, 0, 0],
    ],
    [
      [0, 0, 0, 1],
      [1, 0, 0, 1],
      [0, 0, 0, 1],
    ],
    [
      [0, 0, 0],
      [1, 0, 0],
    ],
  ]) {
    bad([{ name: 'hose', shape: 'sweep', path }], [], /parts\/0\/path/);
  }
});

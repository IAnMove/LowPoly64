import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { compileObject } from '../src/modules/objects/object-design.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { OBJECT_EXAMPLES } from '../src/modules/objects/object-examples.js';
import { PROVIDER_TOOLS } from '../src/modules/agent/tool-catalog.js';
import Ajv from 'ajv';

test('example recipes survive the same JSON round trip as a clipboard edit', () => {
  for (const recipe of Object.values(OBJECT_EXAMPLES)) {
    assert.deepEqual(JSON.parse(JSON.stringify(recipe)), recipe);
  }
});

const build = (...parts) => compileObject({ name: 'test', parts });
const plate = {
  name: 'plate',
  shape: 'extrude',
  size: [4, 4, 0.5],
  outline: [
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ],
  holes: [
    [
      [1, 1],
      [1, 3],
      [3, 3],
      [3, 1],
    ],
  ],
};
const peg = { name: 'pin', shape: 'box', size: [0.2, 0.2, 0.3] };
const face = { to: 'plate', face: 'front', surface: true };

function checkMesh({ vertices, faces }) {
  let volume = 0;
  const edges = new Map();
  for (const f of faces) {
    const [a, b, c] = f.map((k) => new Vector3(...vertices[k]));
    assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).lengthSq() > 1e-14);
    volume += a.dot(b.cross(c)) / 6;
    for (let i = 0; i < 3; i++) {
      const a = f[i],
        b = f[(i + 1) % 3],
        key = Math.min(a, b) + '/' + Math.max(a, b);
      edges.set(key, [...(edges.get(key) ?? []), Math.sign(b - a)]);
    }
  }
  for (const d of edges.values()) assert.deepEqual(d.sort(), [-1, 1]);
  assert.ok(volume > 0);
  return volume;
}

test('extrusion normalizes winding, removes the hole and reflects closed meshes', () => {
  const { pieces } = build({
    ...plate,
    at: [3, 0, 0],
    mirror: 'x',
    outline: [...plate.outline, plate.outline[0]].reverse(),
    holes: [plate.holes[0].slice().reverse()],
  });
  for (const p of pieces) assert.ok(Math.abs(checkMesh(p.geometry) - 6) < 1e-7);
  for (const recipe of Object.values(OBJECT_EXAMPLES)) {
    for (const p of compileObject(recipe).pieces)
      if (p.geometry.type === 'custom' && p.geometry.vertices.length === p.geometry.faces.length / 2 + 2)
        checkMesh(p.geometry);
  }
  assert.throws(() => build(plate, { ...peg, attach: face }), /No surface/);
  const a = build(plate, { ...peg, attach: { ...face, align: [1, 0] } });
  assert.deepEqual(a.layout[1].center, [1.9, 0, 0.4]);
});

test('contours cannot cross themselves, touch the wall or overlap another hole', () => {
  for (const changes of [
    {
      outline: [
        [0, 0],
        [2, 2],
        [0, 2],
        [2, 0],
      ],
    },
    {
      outline: [
        [0, 0],
        [1, 0],
        [2, 0],
        [0, 1],
      ],
    },
    {
      holes: [
        [
          [0, 0],
          [1, 1],
          [1, 2],
        ],
      ],
    },
    {
      holes: [
        ...plate.holes,
        [
          [1.5, 1.5],
          [1.7, 2],
          [2, 1.7],
        ],
      ],
    },
    {
      holes: [
        ...plate.holes,
        [
          [1.8, 0.3],
          [3.6, 2],
          [2.5, 2.4],
        ],
      ],
    },
    {
      holes: [
        [
          [6, 6],
          [7, 7],
          [7, 6],
        ],
      ],
    },
  ])
    assert.throws(() => build({ ...plate, ...changes }), /outline|holes/);
});

test('loft fits offset rings and rejects ambiguous or decreasing sections', () => {
  const shape = {
    name: 'hull',
    shape: 'loft',
    size: [3, 4, 5],
    sections: [
      [0, 0.4, 0.5],
      [0.4, 1, 0.75, 0.22, -0.3],
      [1, 0.26, 0.4],
    ],
  };
  const m = build(shape);
  assert.deepEqual(m.layout[0].size, [3, 4, 5]);
  assert.deepEqual(m.layout[0].center, [0, 0, 0]);
  assert.equal(m.pieces[0].geometry.type, 'limbLoft');
  assert.equal(m.layout[0].triangles, 48);
  for (const sections of [
    [
      [0, 0.5, 1, 0.3],
      [1, 1, 1],
    ],
    [
      [0, 0, 1],
      [1, 1, 1],
    ],
    [
      [0, 1, 1],
      [0.5, 1, 1],
      [0.4, 1, 1],
      [1, 1, 1],
    ],
  ]) {
    assert.throws(() => build({ ...shape, sections }), /sections/);
  }
});

test('surface anchors follow a slope, choose individual instances and move struts after resizing', () => {
  const base = { name: 'base', shape: 'taper', size: [2, 2, 2], at: [2, 0, 0], mirror: 'x' };
  const a = build(base, { ...peg, attach: { to: 'base', face: 'front', copy: 2, surface: true } });
  assert.deepEqual(a.layout[1].center, [-2, 0, 1.01]);
  assert.throws(() => build(base, { ...peg, attach: { to: 'base', face: 'top', copy: 3 } }), /copy/);
  const link = {
    name: 'strut',
    shape: 'beam',
    width: 0.1,
    from: { to: 'base', copy: 2, face: 'right', surface: true },
    to: { to: 'base', copy: 1, face: 'left', surface: true },
  };
  assert.deepEqual(build(base, link).layout[1].size, [2.28, 0.1, 0.1]);
  assert.deepEqual(build({ ...base, at: [3, 0, 0] }, link).layout[1].size, [4.28, 0.1, 0.1]);
  assert.throws(() => build({ ...link, from: { to: 'later', face: 'right' } }), /earlier/);
  assert.throws(() => build(plate, { ...peg, attach: { ...face, align: [1.1, 0] } }), /align/);
});

test('strict provider schema accepts new variants, anchors and individual copies', () => {
  const schema = PROVIDER_TOOLS.find((t) => t.name === 'preview_object').parameters;
  const validate = new Ajv().compile(schema);
  const common = { mirror: null, mirrorAbout: null, repeat: null, radial: null, material: null, detail: null, color: null };
  const placement = { ...common, marks:null, at: null, rotation: null, attach: null };
  const parts = [
    { ...placement, ...plate },
    {
      ...placement,
      name: 'hat',
      shape: 'loft', boxiness:null, detail:{pattern:'wrap',count:3,ink:null},
      size: [1, 1, 1],
      sections: [
        [0, 1, 1],
        [1, 0.4, 0.5],
      ],
      attach: { ...face, pin: null, self: null, tip: null, center: null, pad:null, gap: null, copy: 1, align: [1, 0] },
    },
    {
      ...common,
      name: 'rail',
      shape: 'beam',
      width: 0.2, endWidth: null,
      from: { ...face, pin: null, gap: null, align: [1, 0], copy: null },
      to: [3, 1, 1],
    },
  ];
  const recipe = { name: 'n', format: null, version: null, origin: null, style: null, finish: null, palette: null, modules: null, motion: null, parts };
  assert.ok(validate({ recipe, base: null, remove: null, render: null }), JSON.stringify(validate.errors));
  recipe.motion = { target: 'hat', kind: 'spin', axis: 'y', seconds: 2, cycles: null, amount: null, pivot: null,
    pivotFace: null, independent: null, followers: null };
  recipe.parts.push({ ...placement, name:'rack', shape:'box', size:[.3,.5,.1], chamfer:null, profile:null, capTop:null, capBottom:null,
    colors:['trim','body'], print:{pattern:'cover',face:null,text:'RETRO',ink:null,accent:null,seed:null,rows:null,colors:null},
    repeat:{count:3,step:[.4,0,0],rows:2,rowStep:[0,.6,0],centered:true} });
  assert.ok(validate({ recipe, base: null, remove: null, render: null }), JSON.stringify(validate.errors));
  const args = validateToolArguments('preview_object', { recipe: OBJECT_EXAMPLES.seaplane });
  assert.equal(args.recipe.parts.find((p) => p.name === 'mount').from.copy, 1);
});

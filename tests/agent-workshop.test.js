import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, BoxGeometry, Mesh, Group } from 'three';
import Ajv from 'ajv';
import { compileWorkshop, workshopSamples } from '../src/modules/objects/workshop.js';
import { compileObject } from '../src/modules/objects/object-design.js';
import {
  constrainMachine,
  machinePlan,
  machines,
  validateMachine,
} from '../src/modules/objects/mechanism-plan.js';
import { assemblePlan } from '../src/modules/objects/plan-assembly.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { PROVIDER_TOOLS } from '../src/modules/agent/tool-catalog.js';
import { workshopDrawing } from '../src/modules/objects/workshop-drawing.js';

function volume(source) {
  const { vertices, faces } = compileObject(compileWorkshop('a=box(4,4,4) | ' + source)).pieces[0].geometry;
  const edges = new Set();
  let signed = 0;
  for (const face of faces) {
    const [a, b, c] = face.map((i) => new Vector3(...vertices[i]));
    signed += a.dot(b.cross(c)) / 6;
    for (let i = 0; i < 3; i++) {
      const u = face[i],
        v = face[(i + 1) % 3];
      assert.ok(!edges.has(u + '/' + v));
      if (!edges.delete(v + '/' + u)) edges.add(u + '/' + v);
    }
  }
  assert.equal(edges.size, 0);
  return +signed.toFixed(5);
}

test('exact box operations are ordered and produce closed outward meshes including hollow interiors', () => {
  assert.equal(volume('cut(box(2,2,8))'), 48);
  assert.equal(volume('shell(top,.5)'), 32.5);
  assert.equal(volume('cut(2,2,2)'), 56);
  assert.equal(volume('add(box(2,2,2),2,0,0)'), 68);
  assert.equal(volume('intersect(2,2,2)'), 8);
  assert.equal(volume('cut(2,2,2) | add(2,2,2)'), 64);
  assert.equal(volume('add(2,2,2,2,0,0) | intersect(2,2,2,2,0,0)'), 8);
  assert.equal(volume('drill(top,2)'), 52);
  assert.equal(volume('bevel(top,.5)'), 63);
  assert.equal(volume('bevel(vertical,.5)'), 62);
  assert.throws(() => volume('add(2,2,2,3,3,3)'), /touch/);
  assert.throws(() => volume('cut(5,5,5)'), /empty/);
  assert.throws(() => volume('shell(front,2.1)'), /wall/);
  assert.throws(() => volume('drill(front,5)'), /holes/i);
});

test('construction programs are bounded data, editable against a previous snapshot and understood by both tool schemas', () => {
  for (const lines of Object.values(workshopSamples)) {
    const recipe = lines.join('\n');
    const draft = compileWorkshop(recipe);
    assert.equal(validateToolArguments('preview_object', { recipe }).recipe, recipe);
    assert.ok(compileObject(draft).pieces.length > 2);
  }
  const schema = PROVIDER_TOOLS.find((t) => t.name === 'preview_object').parameters;
  assert.ok(new Ajv().validate(schema, { recipe: 'a=wheel()', base: null, remove: null, render: null }));
  const prior = compileWorkshop('foot=box(2,1,2)');
  const mill = compileWorkshop('build(windmill,shaft=right,glazing=front,blades=6)');
  assert.equal(mill.motion.axis, 'x');
  assert.equal(mill.parts.find((p) => p.name === 'aspas').radial.count, 6);
  assert.throws(() => compileWorkshop('build(factory,__proto__=x)'), /Unsupported option/);
  const link = compileWorkshop('a=box(1,1,1)\nb=box(1,1,1) | at(3,0,0)\nc=rod(a,right,b,left,.1)');
  assert.equal(compileObject(link).layout[2].size[0], 2);
  const next = compileWorkshop('foot | paint(trim)\nbar=column() | on(foot)', prior);
  assert.equal(next.parts[0].color, 'trim');
  assert.deepEqual(prior.parts, [{ name: 'foot', shape: 'box', size: [2, 1, 2] }]);
  for (const invalid of [
    'constructor()',
    'a=__proto__()',
    'a=box(1,1,Infinity)',
    'a=window() | run(alert())',
    'module a\nb=a()\nend\nc=a()',
    'a=box(1,1,1) | radial(3,y,missing)',
    'a=wheel() | at(1+1,2,3)',
  ]) {
    assert.throws(() => compileWorkshop(invalid), /program/);
  }
  assert.throws(() => compileWorkshop('a=wheel()\nb=foobar()'), /program\/2/);
  assert.throws(() => compileWorkshop('x'.repeat(16001)), /16000/);
});

test('named radial pivots work away from the origin, with synchronized drives and independent repeat limits', () => {
  const r = compileWorkshop(
    'pin=box(1,1,1) | at(5,2,1)\narm=box(.2,1,.2) | on(pin) | radial(4,z,pin) | spin(4s,z,pin)\nb=gear() | right(pin) | spin(2s,z,self,-360)',
  );
  assert.deepEqual(compileObject(r).layout[1].center, [5, 2, 1]);
  assert.deepEqual(r.motion.followers, [{ target: 'b', kind: 'spin', axis: 'z', amount: -360, cycles: 2 }]);
  assert.throws(() => compileWorkshop('pin | spin(2s,x)', r), /stationary/);
  assert.throws(() => compileWorkshop('arm | spin(2s,z)', r), /unique target/);
  assert.throws(() => compileWorkshop('b | spin(3s,z)', r), /period/);
  assert.throws(() => compileWorkshop('a=wheel() | repeat(11,2,0,0) | spin(1s,z,each)'), /64 tracks/);
  assert.throws(() => compileWorkshop('a=gear() | orbit(1s,z)'), /separate pivot/);
  assert.throws(() => compileWorkshop('a=gear()\nb=bolt() | front(a) | orbit(1s,z,a)'), /off the orbit/);
});

test('brief constraints are order-independent and omitted from the small model output contract', () => {
  const cases = [
    ['Molino de cuatro aspas. Eje frontal y ventana a la derecha.', 'front', 'right', '4'],
    [
      'La ventana va delante. Coloca el eje a la izquierda de la torre. Monta seis aspas en él.',
      'left',
      'front',
      '6',
    ],
    [
      'Tres aspas en torno al eje que sale de la derecha de la torre. Ventana en la parte trasera.',
      'right',
      'back',
      '3',
    ],
    ['Windmill with a rear window and a left axle, five blades.', 'left', 'back', '5'],
  ];
  for (const [text, shaft, glazing, blades] of cases) {
    const { schema, fixed } = constrainMachine(text);
    assert.deepEqual(fixed, { base: 'windmill', shaft, glazing, blades });
    assert.deepEqual(Object.keys(schema.properties), ['cap', 'paint', 'trim', 'finish']);
    assert.equal(schema.additionalProperties, false);
  }
  assert.equal(constrainMachine('Un ventilador de tres aspas'), null);
  assert.equal(constrainMachine('Fabrica un robot con alas'), null);
  assert.throws(() => validateMachine({ ...machinePlan('factory'), unknown: true }));
});

test('every shaft, window, cap and blade combination builds within budget with the correct stationary spindle', () => {
  for (const shaft of machines.windmill.shaft)
    for (const glazing of machines.windmill.glazing)
      for (const blades of machines.windmill.blades)
        for (const cap of machines.windmill.cap) {
          const plan = { ...machinePlan('windmill'), shaft, glazing, blades, cap };
          const recipe = assemblePlan(plan);
          const { layout } = compileObject(recipe);
          assert.ok(layout.reduce((s, r) => s + r.triangles, 0) <= 800);
          assert.equal(recipe.motion.pivot, 'eje');
          assert.equal(recipe.motion.axis, ['left', 'right'].includes(shaft) ? 'x' : 'z');
          assert.equal(recipe.parts.find((p) => p.name === 'aspas').radial.count, +blades);
          assert.equal(
            recipe.parts.find((p) => p.name === 'ventana')?.attach.face,
            glazing === 'none' ? undefined : glazing,
          );
        }
});

test('machine detail choices, including heavy free assemblies, stay editable within 800 triangles', () => {
  for (const base of Object.keys(machines).filter((b) => b !== 'windmill')) {
    const plan = machinePlan(base);
    for (const [field, options] of Object.entries(machines[base])) {
      if (['paint', 'trim', 'finish'].includes(field)) continue;
      for (const value of options) {
        const p = { ...plan, [field]: value };
        const { layout } = compileObject(assemblePlan(p));
        assert.ok(layout.reduce((s, r) => s + r.triangles, 0) <= 800, JSON.stringify(p));
      }
    }
  }
  for (const face of machines.invention.face)
    for (const flanks of machines.invention.flanks) {
      const plan = {
        ...machinePlan('invention'),
        face,
        flanks,
        support: 'wheels',
        core: 'sphere',
        crown: 'rotor',
        tip: 'rotor',
      };
      const { layout } = compileObject(assemblePlan(plan));
      assert.ok(layout.reduce((s, r) => s + r.triangles, 0) <= 800, JSON.stringify(plan));
    }
});

test('SVG drawing measures world coordinates, escapes names and hides triangulation diagonals', () => {
  const root = new Group();
  root.name = '<script>&"';
  const box = new Mesh(new BoxGeometry(2, 3, 4));
  box.scale.x = 2.5;
  root.add(box);
  const svg = workshopDrawing(root);
  assert.match(svg, /&lt;script&gt;&amp;/);
  assert.ok(!svg.includes('<script>'));
  for (const n of ['ALZADO', 'PLANTA', 'PERFIL DERECHO', '5', '3', '4'])
    assert.ok(svg.includes('>' + n + '<'));
  assert.equal([...svg.matchAll(/stroke="#173042"/g)].length, 3);
  assert.ok(!/NaN|Infinity/.test(svg));
});

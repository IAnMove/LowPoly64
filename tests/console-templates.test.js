import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consoleTemplates,
  consoleRecipe,
  consoleGuide,
  parseConsoleRecipe,
} from '../src/modules/consoles/templates.js';
import { islandDefinition } from '../src/modules/consoles/island.js';
import { stationDefinition } from '../src/modules/consoles/station.js';
import { prepareConsoleBrief } from '../src/modules/consoles/brief.js';
import { readCastBrief } from '../src/modules/character-studio/cast/planner.js';

test('console recipes pick their own protagonist, keep short overrides and reject unsupported fields', () => {
  assert.deepEqual(
    parseConsoleRecipe({ format: 'retrovisor-console', console: 'ps1', cast: { jacket: 'pink' } }).cast,
    { base: 'vega', jacket: 'pink' },
  );
  assert.deepEqual(parseConsoleRecipe({ format: 'retrovisor-console', console: 'n64' }).cast, { base: 'pipa' });
  for (const invalid of [
    { console: 'nes' },
    { console: ['n64'] },
    { variant: ['autumn'] },
    { console: 'constructor' },
    { cast: 'pipa' },
    { cast: { base: 'missing' } },
    { cast: { hat: 'headphones' } },
    { variant: 'rain' },
    { format: 'unknown' },
    { mesh: true },
  ]) {
    assert.throws(() => parseConsoleRecipe({ ...consoleRecipe('n64'), ...invalid }));
  }
  assert.equal(readCastBrief('Una guardiana del molino con gorro de bellota').base, 'pipa');
  assert.equal(readCastBrief('Una técnica de señales con auriculares en el andén 07').base, 'vega');
});

test('a free choice cannot overwrite explicit changes or switch the selected console', () => {
  const before = consoleRecipe('ps1', { base: 'vega', hat: 'beanie' }, 'rain');
  const prepared = prepareConsoleBrief(before, 'Andén con nieve, botas rojas y sin mochila');
  const generated = prepared.apply({ base: 'tilo', eyes: 'sleepy', boots: 'blue', pack: 'radio' });
  assert.equal(generated.console, 'ps1');
  assert.equal(generated.variant, 'snow');
  assert.deepEqual(generated.cast, { base: 'vega', hat: 'beanie', boots: 'red', pack: 'none', eyes: 'sleepy' });
  assert.equal(
    prepareConsoleBrief(before, 'Keep the rain. Use Vera with a pink jacket').apply().cast.base,
    'vera',
  );
  assert.equal(prepareConsoleBrief(before, 'xyz').matched, false);
});

for (const info of Object.values(consoleTemplates)) {
  test(info.label + ' guide uses only recipes supported by the editor', () => {
    const examples = consoleGuide(info.id)
      .split('\n')
      .filter((line) => line.startsWith('{'));
    assert.equal(examples.length, 4);
    for (const line of examples) assert.deepEqual(parseConsoleRecipe(JSON.parse(line)), JSON.parse(line));
    for (const variant of Object.keys(info.variants))
      for (const plan of info.examples) {
        const recipe = consoleRecipe(info.id, plan, variant);
        assert.deepEqual(parseConsoleRecipe(recipe), recipe);
        assert.ok(consoleGuide(info.id, plan, variant).includes(JSON.stringify(recipe)));
      }
  });
  for (const variant of Object.keys(info.variants)) {
    test(
      info.label + ' ' + variant + ' has editable meshes within the import limits and five reachable pickups',
      () => {
        const make = info.id === 'n64' ? islandDefinition : stationDefinition;
        const def = make(variant);
        assert.deepEqual(make(variant), def);
        const names = new Set(def.pieces.map((p) => p.name));
        assert.equal(names.size, def.pieces.length);
        assert.ok(names.size >= 35);
        if (info.id === 'n64') assert.ok(names.has('ASPAS'));
        if (variant === 'autumn') assert.ok(names.has('CALABAZAS'));
        if (variant === 'snow') assert.ok(names.has('NIEVE'));
        for (const piece of def.pieces) {
          const { vertices, faces } = piece.geometry;
          assert.ok(vertices.length > 0 && vertices.length <= 4096, piece.name);
          assert.ok(faces.length > 0 && faces.length <= 8192, piece.name);
          assert.equal(piece.faceColors.length, faces.length);
          assert.ok(vertices.every((v) => v.length === 3 && v.every(Number.isFinite)));
          assert.ok(
            faces.every((f) => f.length === 3 && new Set(f).size === 3 && f.every((idx) => vertices[idx])),
          );
          assert.ok(piece.faceColors.every((color) => /^#[a-f0-9]{6}$/i.test(color)));
        }
        const [left, right, back, front] = info.limits;
        assert.equal(info.spots.length, 5);
        for (const [i, [x, z]] of info.spots.entries()) {
          assert.ok(x >= left && x <= right && z >= back && z <= front);
          assert.ok(Math.abs(x) > 0.8, 'avoid hiding a pickup behind the starting character');
          const pickup = def.pieces.find((p) => p.name === 'FICHA_' + i);
          assert.equal(pickup.position[0], x);
          assert.equal(pickup.position[2], z);
        }
      },
    );
  }
}

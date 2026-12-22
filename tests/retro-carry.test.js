import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sceneRows } from '../src/modules/agent/scene-rows.js';
import { carryDependents, relations, shiftRow } from '../src/modules/retro/carry.js';

const near = (a, b, e = 2e-3) => assert.ok(Math.abs(a - b) < e, a + ' ≠ ' + b);
const scene = () => sceneRows({
  items: [
    ['table', 1, 0, 2, { label: 'mesa', yaw: 20 }],
    ['tome', 'top:mesa', -.5, 0, { label: 'libro' }],
    ['box', 'top:mesa', .6, .2, [.2, .3, .2], { label: 'caja' }],
    ['sphere', 'top:caja', 0, 0, [.1, .1, .1]],
    ['chair', 1.2, 0, 2.9], ['lamp', 5, 0, 5],
  ],
  actors: [{ pose: 'sit', x: 1, z: 1.2 }, { pose: 'stand', x: 4, z: 0 }],
});

test('a table takes along the stack on it, its chair and its diner, and nothing else', () => {
  const before = scene(), { plan, moved } = carryDependents(before, shiftRow(before, 'items-0', { x: 3, z: -1 }));
  assert.deepEqual(moved.map(m => m.list + m.index).sort(), ['actors0', 'items1', 'items2', 'items3', 'items4']);
  for (const i of [0, 1, 2, 3, 4]) { near(plan.items[i].x - before.items[i].x, 3); near(plan.items[i].z - before.items[i].z, -1); near(plan.items[i].y ?? 0, before.items[i].y ?? 0); }
  assert.deepEqual(plan.items[5], before.items[5]);
  assert.deepEqual(plan.actors[1], before.actors[1]);
});

test('turning the table turns what stands on it around its centre', () => {
  const before = scene(), { plan } = carryDependents(before, shiftRow(before, 'items-0', { yaw: 90 }));
  const d = (p, i) => Math.hypot(p.items[i].x - p.items[0].x, p.items[i].z - p.items[0].z);
  for (const i of [1, 2, 4]) near(d(plan, i), d(before, i));
  near((plan.items[1].yaw ?? 0) - (before.items[1].yaw ?? 0), 90);
});

test('a taller support lifts the stack and a wider one keeps the relative place', () => {
  const before = sceneRows({ items: [['counter', 0, 0, 0, [2, 1, .8], { label: 'barra' }], ['box', 'top:barra', .8, 0, [.2, .2, .2]]] });
  const after = structuredClone(before); after.items[0].size = [4, 1.3, .8];
  const { plan } = carryDependents(before, after);
  near(plan.items[1].y, 1.4); near(plan.items[1].x, .8 * 1.9);
});

test('a manual edit wins, and removed or reordered rows are never guessed', () => {
  const before = scene(), after = shiftRow(before, 'items-0', { x: 2 });
  after.items[2].x = 9;
  const { plan } = carryDependents(before, after);
  assert.equal(plan.items[2].x, 9);
  near(plan.items[1].x - before.items[1].x, 2);
  const fewer = shiftRow(before, 'items-0', { x: 2 }); fewer.items.pop();
  assert.deepEqual(carryDependents(before, fewer).moved, []);
  assert.throws(() => shiftRow(before, 'paths-0', { x: 1 }));
});

test('two pieces side by side or a piece hanging in the air have no relation', () => {
  const plan = { items: [{ kind: 'box', x: 0, y: .5, z: 0, size: [1, 1, 1] }, { kind: 'box', x: 1, y: .5, z: 0, size: [1, 1, 1] }, { kind: 'sphere', x: 0, y: 2, z: 0, size: [.2, .2, .2] }] };
  assert.deepEqual(relations(plan), []);
});

test('a table or bookcase that the model assembled carries what stands on each board', () => {
  const plan = JSON.parse(fs.readFileSync(new URL('../src/data/psx/flash-trials.json', import.meta.url)))['flash-alfarera'].plan.args;
  const at = label => plan.items.findIndex(o => o.label === label), id = 'items-' + at('mesa');
  const { plan: next, moved } = carryDependents(plan, shiftRow(plan, id, { x: .5, yaw: 90 }));
  assert.deepEqual(moved.map(m => plan.items[m.index].label).sort(), ['agua', 'costilla', 'esponja', 'palangana', 'pella']);
  for (const { index } of moved) {
    const d = p => Math.hypot(p.items[index].x - p.items[at('mesa')].x, p.items[index].z - p.items[at('mesa')].z);
    near(d(next), d(plan)); near(next.items[index].y, plan.items[index].y);
  }
  const shelves = at('estantes'), pots = carryDependents(plan, shiftRow(plan, 'items-' + shelves, { x: 1 })).moved;
  assert.ok(pots.length > 15, String(pots.length));
});

test('recorded scenes contain relations that can be carried', () => {
  const realms = JSON.parse(fs.readFileSync(new URL('../src/data/psx/flash-realms.json', import.meta.url)));
  let found = 0;
  for (const { raw } of Object.values(realms)) {
    try { found += relations(sceneRows(JSON.parse(raw))).length; } catch { /* Some replies need a choice first. */ }
  }
  assert.ok(found > 3, String(found));
});

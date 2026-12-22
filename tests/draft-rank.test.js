import test from 'node:test';
import assert from 'node:assert/strict';
import { compileSketches } from '../src/modules/agent/sketch-pass.js';
import { rankDrafts } from '../src/modules/agent/draft-rank.js';

const solid = ['base #27827A box 0,14,0 60,28,40', 'post #C96A32 path 0,26,0,14 6,50,4,10 0,70,10,4', 'arm* #C96A32 path 6,46,4,8 30,60,8,5 44,50,14,2'];
const compile = (...draws) => compileSketches('object', { sketches: draws.map((d, i) => ({ name: 'Idea ' + i, ...d })) }).valid;

test('a joined draft beats one with floating pieces', () => {
  const drafts = compile({ draw: solid }, { draw: [...solid.slice(0, 2), 'lost #FFBB33 ball 0,170,0 8,8,8', 'lost2 #FFBB33 ball 90,150,0 8,8,8'] });
  const { list, best } = rankDrafts(drafts);
  assert.equal(best?.letter, 'A');
  assert.match(list[1].reasons.join(), /suelta/);
});

test('a hidden key feature is reported by name', () => {
  const drafts = compile({ draw: solid, focus: ['post'] }, { draw: [...solid, 'gem #FF3344 ball 0,14,-22 8,8,8'], focus: ['gem'] });
  const { list, best } = rankDrafts(drafts);
  assert.equal(best?.letter, 'A');
  assert.match(list.at(-1).reasons.join(), /gem/);
});

test('equal drafts get no recommendation and nothing is removed', () => {
  const drafts = compile({ draw: solid }, { draw: solid.map(s => s.replace('#27827A', '#AA3355')) });
  const { list, best } = rankDrafts(drafts);
  assert.equal(best?.letter, undefined);
  assert.equal(list.length, 2);
});

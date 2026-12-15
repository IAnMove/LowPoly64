import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validatePlacement } from '../server/agent/scene-profile.js';
import { compileObject } from '../src/modules/objects/object-design.js';
import { makeStreetFront } from '../src/modules/objects/psx-fronts.js';

const lot = {
  side: -1, width: 8, depth: 9, height: 23, overhang: 4.5, seed: 351,
  style: 'arcade', sign: 'blade', lit: true, color: '#71608b', accent: '#ec277e',
  label: '星港', subtitle: 'STAR PORT',
};

test('street fronts compile into bounded, editable pieces on either side of the road', () => {
  for (const style of ['arcade', 'market', 'hotel', 'office', 'garage'])
  for (const sign of ['blade', 'vertical', 'none'])
  for (const side of [-1, 1])
  for (const dims of [
    {width:6, depth:6, height:12, overhang:2, seed:0},
    {width:14, depth:12, height:46, overhang:5, seed:0xffffffff},
  ]) {
    const parts = makeStreetFront({...lot, ...dims, side, sign, style});
    assert.ok(parts.length <= 25);
    assert.deepEqual(parts, JSON.parse(JSON.stringify(parts)));
    validatePlacement({name:style, parts});
    const model = compileObject({
      name: style, parts: parts.map(({shape, at, size, color, rotation}, i) =>
        ({name:'part_' + i, shape, at, size, color, ...(rotation && {rotation})})),
    });
    assert.equal(model.pieces.length, parts.length);
    for (const {center:[x,y,z], size:[w,h,d]} of model.layout) {
      // Check the editor's transformed geometry, including the angled awning and truss.
      assert.ok(Math.abs(z) + d/2 < dims.width/2);
      assert.ok(y - h/2 >= -.001 && y + h/2 <= dims.height + .001);
      assert.ok(side*x + w/2 <= dims.depth + .001);
      assert.ok(-side*x + w/2 <= dims.overhang + .001);
      if (-side*x + w/2 > 2.001) assert.ok(y - h/2 > 3.5);
    }
  }
});

test('only the storefront turns inward while the projecting title stays legible from +Z', () => {
  for (const side of [-1,1]) {
    const parts = makeStreetFront({...lot, side});
    const fascia = parts.find(p=>p.texture==='neon:STAR PORT' && p.rotation);
    assert.deepEqual(fascia.rotation, [0,-side*90,0]);
    const title = parts.find(p=>p.texture==='neon:星港');
    const caption = parts.find(p=>p.texture==='neon:STAR PORT' && !p.rotation);
    assert.ok(!title.rotation && title.at[2] > 0 && title.at[1] > caption.at[1]);
    assert.ok(title.at[0]*side < 0 && title.at[0] === caption.at[0]);
    assert.notEqual(title.color, caption.color);
  }
});

test('seeded details repeat exactly, labels stay bounded, and daylight removes halos', () => {
  assert.deepEqual(makeStreetFront(lot), makeStreetFront({...lot}));
  assert.notDeepEqual(makeStreetFront(lot), makeStreetFront({...lot, seed:lot.seed+1}));
  const night = makeStreetFront({...lot, sign:'vertical'});
  const tall = night.find(p=>p.texture==='neon:星港');
  assert.ok(tall.size[1] > tall.size[0]);
  assert.ok(night.some(p=>p.texture==='glow'));
  const plain = makeStreetFront({...lot, sign:'none', subtitle:undefined});
  assert.ok(plain.some(p=>p.texture==='neon:星港' && p.rotation));
  const day = makeStreetFront({...lot, lit:false, label:'星'.repeat(20), subtitle:'<>\n'});
  validatePlacement({name:'Day', parts:day});
  assert.ok(day.some(p=>p.texture==='neon:' + '星'.repeat(16)));
  assert.ok(day.every(p=>p.texture!=='glow' && p.material!=='Basic'));
});

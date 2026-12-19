import test from 'node:test';
import assert from 'node:assert/strict';
import { aiPreviewFrames } from '../src/modules/viewport/ai-preview-frames.js';

test('still AI previews reuse frames and wake on input, model changes and workspace changes', () => {
  const state = { userObjects:{children:[{}]}, transformControls:{} };
  const gate = aiPreviewFrames();
  const draw = (t,w='ai') => gate.needsDraw(t,w,state);
  assert.equal(draw(0), true);
  assert.equal(draw(17), false);
  gate.invalidate();
  assert.equal(draw(34), true);
  assert.equal(draw(51), false);
  state.userObjects.children[0] = {};
  assert.equal(draw(68), true);
  state.userObjects.children.push({});
  assert.equal(draw(85), true);
  assert.equal(draw(102), false);
  assert.equal(draw(1600), true);
  assert.equal(draw(1617,'scene'), true);
  assert.equal(draw(1634,'scene'), true);
  assert.equal(draw(1651), true);
  assert.equal(draw(1668), false);
});

test('motion, transforms, generation and jitter keep their last visible frame', () => {
  const state = {userObjects:{children:[]}, transformControls:{}};
  const { needsDraw } = aiPreviewFrames();
  let time = 0;
  const draw = () => needsDraw(time+=16,'ai',state);
  draw();
  for (const [obj, key] of [[state,'animationPlaying'],[state,'generationId'],
      [state.transformControls,'dragging'],[state,'vertexJitterEnabled']]) {
    obj[key] = true;
    assert.equal(draw(),true);
    assert.equal(draw(),true);
    obj[key] = false;
    assert.equal(draw(),true);
    assert.equal(draw(),false);
  }
});

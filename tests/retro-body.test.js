import assert from 'node:assert/strict';
import test from 'node:test';
import { armGesture, bodyFit, faceSkinColors, shapeJaw, skinColor } from '../src/modules/retro/body-fit.js';
import { bodyFields } from '../src/modules/retro/body-fields.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

test('one wardrobe works both on a solo actor and a member of the cast',()=>{
  const actor={face:'freckles',outfit:'knit',frame:'lanky',cut:'bun',skin:'olive',jaw:'round',
    sleeves:'rolled',bottom:'skirt',gear:['glasses','backpack'],gesture:'wave'};
  assert.deepEqual(validateToolArguments('design_actor',actor),actor);
  const scene={actors:[{...actor,x:1,z:0}]};
  assert.deepEqual(validateToolArguments('compose_set',scene),scene);
  for(const extra of [{cut:'x'},{frame:'x'},{gear:['glasses','glasses']},{gear:['hat']},
    {gear:bodyFields.gear.items.enum.slice(0,6)}]){
    assert.throws(()=>validateToolArguments('design_actor',{...actor,...extra}),{code:'VALIDATION_ERROR'});
  }
});

test('build changes volume, frame changes proportions, sitting preserves seat height',()=>{
  const ordinary=bodyFit({});
  assert.deepEqual([ordinary.hips,ordinary.waist,ordinary.shoulders,ordinary.length],[1,1,1,0]);
  const frames=bodyFields.frame.enum.map(frame=>bodyFit({frame}));
  assert.equal(new Set(frames.map(f=>f.shoulders/f.hips)).size,frames.length);
  for(const frame of bodyFields.frame.enum){
    const narrow=bodyFit({build:'slim',frame});
    const wide=bodyFit({build:'stocky',frame});
    for (const key of ['hips','waist','shoulders','depth'])assert.ok(wide[key]>narrow[key]);
    for (const pose of ['sit','eat']){
      const {low,length}=bodyFit({frame,pose});
      assert.deepEqual([low,length],[-.36,0]);
    }
  }
});

test('all jaw variants preserve eyes and crown, and skin palettes are independent of face',()=>{
  const shapes=new Set();
  for(const jaw of bodyFields.jaw.enum){
    const p=[.076,.043,.096];
    shapeJaw(p,jaw);
    shapes.add(p.join(','));
    for(const y of [.131,.244]){
      const landmark=[.06,y,.086];
      shapeJaw(landmark,jaw);
      assert.deepEqual(landmark,[.06,y,.086]);
    }
  }
  assert.equal(shapes.size,bodyFields.jaw.enum.length);
  faceSkinColors.forEach((value,i)=>assert.equal(skinColor(i),value));
  for(const tone of bodyFields.skin.enum){
    const colors=faceSkinColors.map((_,i)=>skinColor(i,tone));
    assert.equal(new Set(colors).size,1);
    assert.match(colors[0],/^#[\da-f]{6}$/i);
  }
});

test('gestures keep occupied arms and two-handed actions in their original pose',()=>{
  for(const gesture of bodyFields.gesture.enum){
    const joints=armGesture({gesture,pose:'walk'},1,false);
    assert.ok(joints.length===2 && joints.every(p=>p.length===3&&p.every(Number.isFinite)));
    assert.equal(armGesture({gesture},-1,true),undefined);
    for(const pose of ['sweep','skate'])assert.equal(armGesture({gesture,pose},1,false),undefined);
  }
});

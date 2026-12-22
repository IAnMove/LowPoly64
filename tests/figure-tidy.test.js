import test from 'node:test';
import assert from 'node:assert/strict';
import { figure } from '../object-api.js';
import { figureIds, catalogFigure } from '../src/data/figures/index.js';
import { tidyFigure } from '../src/modules/objects/figure-tidy.js';

const says=l=>l.startsWith('say ');

test('a correct plan passes through the reader untouched',()=>{
  for(const id of figureIds){
    const {figure:plan}=catalogFigure(id),{lines,notes}=tidyFigure({figure:plan});
    assert.deepEqual(lines,[...plan.filter(l=>!says(l)),...plan.filter(says)],id);assert.deepEqual(notes,[],id);
  }
});

test('lists, units, colour names and synonyms mean the same as the short notation',()=>{
  const wanted=['name Sir Toad','trunk #4C8A46 30x34x28 belly #EFE2C2','head #4C8A46 26x38x32','legs #4C8A46 16x9 foot #6B4630','arms #4C8A46 20x7 hips hand #ffcc33','eyes #F4F1EA 11 pupil #1C1A20 happy','+ crown #D9B24A ring @headTop+0+2+0 14,4,14','say Croac!'];
  const listed=tidyFigure('```\n- Name: Sir Toad\n- Body: green 30 x 34 x 28 cm, belly: cream\n- Head: green 26×38×32\n- Legs: green 16 x 9 cm feet brown\n- Arms: green length 20 thickness 7 on hips, hands #fc3\n- Eyes: white 11 pupils black happy\n+ crown gold ring @HeadTop + 0 + 2 + 0 14, 4, 14\n- say: "Croac!"\n```');
  assert.deepEqual(listed.lines,wanted);assert.deepEqual(listed.notes,[]);
  const fields=tidyFigure({figure:{name:'Sir Toad',body:'green 30x34x28 belly cream',head:{color:'green',size:'26x38x32'},legs:'green 16x9 boots brown',arms:'green 20x7 hips hands #ffcc33',eyes:'white 11 pupil black happy',strokes:['crown #D9B24A ring @headTop+0+2+0 14,4,14'],say:['Croac!']}});
  assert.deepEqual(fields.lines,wanted);
});

test('missing masses are completed and what is not understood is reported, never hidden',()=>{
  const {lines,notes}=tidyFigure({figure:['stance quadruped','trunk #6B4630','eyes white 12','saddle #9E2438','tail #26201C 40x8 flowing down','tail #26201C 10x8']});
  assert.deepEqual(lines,['stance four','trunk #6B4630 40x32x26','head #6B4630 30x32x30','eyes #F4F1EA 12','tail #26201C 40x8 down']);
  assert.equal(notes.length,6);assert.match(notes.join(' '),/saddle.*flowing.*Repite tail.*trunk.*head/s);
});

test('one bad free stroke does not lose the character, and strict callers still get the error',()=>{
  const plan={figure:['trunk #5B6B7A:metal 50x44x36','head #5B6B7A 28x32x30','+ gorro #FFFFFF:cloth cyl @headTop+0+8+0 26,18,26','+ pan #C79C6B pad @headTop','+ faro @luna 3,3,3','+ peto #F4F1EA box @chest+0-14+1 30,34,3']};
  assert.equal(figure(plan).ok,false);
  const mended=figure(plan,{repair:true});
  assert.equal(mended.ok,true,JSON.stringify(mended.issues));
  assert.equal(mended.repairs.length,2);assert.match(mended.repairs.join(' '),/pan.*faro|faro.*pan/s);
  assert.ok(mended.strokes.some(s=>s.startsWith('gorro '))&&mended.strokes.some(s=>s.startsWith('peto ')));
  // The mended plan is a correct one from then on.
  assert.equal(figure({figure:mended.figure}).ok,true);
  for(const empty of [{figure:[]},'Claro, aquí tienes tu personaje.'])assert.equal(figure(empty,{repair:true}).ok,false);
});

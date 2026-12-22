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
  assert.deepEqual(lines,['stance four','trunk #6B4630 40x32x64','head #6B4630 30x32x30','eyes #F4F1EA 12','tail #26201C 40x8 down']);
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

const body=['trunk #5B6B7A 42x34x28','legs #5B6B7A 30x12','arms #5B6B7A 34x9 down'],face='head #F2C9A0:skin 34x36x32';
const parsed=line=>{const [id,color,shape,...points]=line.split(' ');return {id,color,shape,points:points.map(p=>p.split(',').map(Number))};};
const drawn=(lines,options)=>{const result=figure({figure:lines},options);assert.equal(result.ok,true,JSON.stringify(result.issues));return result;};

test('a hat is one line, sits on the head and lifts what stands on it',()=>{
  const bare=drawn([...body,face,'+ gem #D9B24A ball @headTop+0+2+0 4,4,4']);
  for(const kind of ['cap','brim','cone','tall','crown','hood','helmet']){
    const worn=drawn([...body,face,'hat #1F5563 20x46 '+kind+' band #D9B24A','+ gem #D9B24A ball @headTop+0+2+0 4,4,4']);
    assert.ok(worn.strokes.length>bare.strokes.length,kind);
    const gem=r=>parsed(r.strokes.find(l=>l.startsWith('gem '))).points[0][1];
    assert.ok(gem(worn)>gem(bare),kind);
  }
  assert.match(tidyFigure({figure:[...body,face,'hat #1F5563 bowler']}).lines.join('|'),/hat #1F5563 (?:brim|tall|cap)/);
});

test('people have ears at the sides, animals on top, and a mane follows the neck of a horse',()=>{
  const ear=lines=>parsed(drawn(lines).strokes.find(l=>/^ear/.test(l))).points[0];
  const person=ear([...body,face,'hair #3A2412 20 short','ears #F2C9A0 14x8 point']),fox=ear([...body,'head #C8552C:fur 34x36x32 snout 12x14 #F4F0E4','ears #C8552C 14x8 point']);
  assert.ok(fox[1]>person[1]+6);
  const horse=['stance four','trunk #6B3F22 40x34x80','neck #6B3F22 30x18','head #7A4A28 26x22x28 snout 24x15 #3A2314','hair #2B1A10 mane'];
  const mane=drawn(horse).strokes.map(parsed).filter(s=>s.color.startsWith('#2B1A10')).flatMap(s=>s.points.map(p=>p[1]));
  assert.ok(Math.max(...mane)-Math.min(...mane)>24);
});

test('ornaments left in the air come to the body, held things to the hand, and good ones stay',()=>{
  const plan=[...body,face,'+ visor #20303A box @face+0+4+30 20,8,2','+ medal #D9B24A ball @chest+0+4+0 5,5,2','+ cup #FFFFFF box @handR+0+40+0 6,8,6'];
  const mended=drawn(plan,{repair:true}),notes=mended.repairs.join(' ');
  assert.match(notes,/visor/);assert.match(notes,/cup/);assert.doesNotMatch(notes,/medal/);
  const z=id=>parsed(mended.strokes.find(l=>l.startsWith(id+' '))).points[0][2];
  assert.ok(z('visor')<25);
  // Reading the mended plan again finds nothing else to do.
  assert.deepEqual(figure({figure:mended.figure},{repair:true}).repairs,[]);
  for(const id of figureIds)assert.deepEqual(figure({figure:catalogFigure(id).figure},{repair:true}).repairs,[],id);
});

test('a stray detail joins its limb, and a wide body on four legs grows long',()=>{
  const {lines}=tidyFigure({figure:['stance four','trunk #6B4630 40x40x30','cuff #D9B24A']});
  assert.equal(lines[1],'trunk #6B4630 40x40x64');
  assert.match(tidyFigure({figure:[...body,'cuff #D9B24A']}).lines.join('|'),/arms #5B6B7A 34x9 down cuff #D9B24A/);
});

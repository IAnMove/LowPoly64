import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { draw, drawingGuide } from '../object-api.js';
import { withObject } from '../src/modules/objects/object-report.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { buildObjectGLB } from '../src/modules/objects/object-glb.js';
import { drawingPreview } from '../src/modules/objects/drawing-preview.js';
import { drawingProgram } from '../src/modules/objects/free-drawing.js';
import { recoverDrawing } from '../src/modules/agent/drawing-rescue.js';
import { readDirectJSON } from '../src/modules/agent/direct-json.js';
import { prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { directTarget, NAN_ENDPOINT, NAN_MODEL, MUSE_MODEL } from '../src/modules/agent/direct-target.js';
import { sketchInstructions, finishInstructions, compileSketches, finishText, mergeFinish, checkFinish } from '../src/modules/agent/sketch-pass.js';
import { sameOutline, focalCamera, sketchFocus, previewFocus, sketchFeatures } from '../src/modules/agent/sketch-previews.js';

const ideas=[
  {name:'Orbe',draw:['base #BF6010 ball 0,10,0 30,20,20']},
  {name:'Umbral',size:[60,30,30],focus:['main','dot*','other'],draw:[
    'main #27827A box 0,15,0 60,30,30','dot* #FFBB33 ball 21,15,15 6,6,6']},
  {name:'Paleta distinta',draw:['x #5710B4 ball 0,10,0 30,20,20']},
];
const input=(...draw)=>({name:'Dibujo',draw});
const near=(a,b)=>a.every((n,i)=>Math.abs(n-b[i])<.00002);
test('simple mode reduces the live drawing count for a short budget and preserves the usual defaults',()=>{
  const home={protocol:'http:',hostname:'127.0.0.1',port:'4010'};
  const url='http://127.0.0.1:8080/v1';
  for(const n of [1024,2048,4096,8192]){
    for(const [address,id] of [[NAN_ENDPOINT,NAN_MODEL],[url,MUSE_MODEL],['https://example.org/v1','custom']]){
      const target=directTarget(address,id,home,undefined,undefined,n);
      assert.equal(target.maxTokens,n);
    }
  }
  for(const n of [0,2**30,-1,1025,undefined])assert.equal(directTarget(url,'other',home,undefined,undefined,n).maxTokens,8192);
  assert.equal(directTarget('https://example.org/v1','custom',home,undefined,undefined,32768).maxTokens,8192);
  for(const profile of ['set','actor','object']){
    for(const method of ['sections','curves','relief','contour','anchors','paint']){
      const simple=drawingGuide(profile,'ps2plus',method,1024);
      assert.match(simple,/\b8-12 (strings|parts|lines)/);
      assert.match(drawingGuide(profile,'psx',method,2048),/\b14-21 (strings|parts|lines)/);
      assert.equal(drawingGuide(profile,'ps2',method),drawingGuide(profile,'ps2',method,8192));
      assert.doesNotMatch(simple,/"sketches"/);
      assert.match(finishInstructions(profile,'psx',method),/"edits"/);
    }
    assert.match(sketchInstructions(profile,'ps3'),/three|exactly 3/);
  }
});
test('compare actual geometry over four angles and scope the second prompt to one selected drawing',()=>{
  const original=structuredClone(ideas);
  const {valid,rejected}=compileSketches('actor',{sketches:ideas});
  assert.deepEqual(rejected,[]);
  assert.deepEqual(valid.map(r=>r.letter),['A','B','C']);
  assert.ok(sameOutline(valid[0].images,valid[2].images));
  assert.ok(!sameOutline(valid[0].images,valid[1].images));
  assert.ok(valid[1].images.top.pixels.some(c=>c!==0));
  const selected=valid[1],payload=JSON.parse(finishText(selected,'Un mecanismo en el puerto'));
  assert.deepEqual(payload.plan.draw,ideas[1].draw);
  assert.deepEqual(payload.intendedXYZcm,[60,30,30]);
  assert.deepEqual(payload.sizeXYZcm,selected.size);
  assert.deepEqual(payload.keepVisible,['main','dot']);
  assert.deepEqual(payload.visiblePctIdFrontAngle,sketchFocus(selected));
  assert.ok(payload.visiblePctIdFrontAngle.every(([,x,y])=>x>=0&&x<=100&&y>=0&&y<=100));
  assert.doesNotMatch(JSON.stringify(payload),/BF6010|5710B4|pixels|Paleta|Orbe|sketches/);
  assert.throws(()=>finishText(selected,'sk-'+('F'.repeat(22))),/clave/);
  const value=mergeFinish(selected,{edits:['top #AB7422 box 0,30,0 28,7,18']},[]);
  const result=prepareDirect('actor',value,[],{free:true});
  checkFinish(selected,result);
  assert.deepEqual(value.draw.slice(0,2),ideas[1].draw);
  assert.throws(()=>mergeFinish(selected,{remove:['dot']},[]),/protegidos/);
  assert.throws(()=>checkFinish(selected,selected.plan),/mismo boceto/);
  assert.deepEqual(ideas,original);
});
test('manual priority highlights only the chosen projection and isolates notes between options',()=>{
  const {valid:[sketch]}=compileSketches('object',ideas[1]);
  const image=sketch.images.front, before=image.pixels.slice();
  const i=sketch.plan.design.parts.findIndex(p=>p.name==='dot');
  const {pixels,pct}=previewFocus(image,i);
  assert.notDeepEqual(pixels,before);
  assert.deepEqual(image.pixels,before);
  assert.ok(pct>0&&pct<=100);
  assert.deepEqual(previewFocus(image,-1),{pixels:before});
  const direct={...sketch,priority:'dot',direction:'  Conserva las gemas. '};
  const text=JSON.parse(finishText(direct,'Una caja'));
  assert.equal(text.focus,'Conserva las gemas.');
  assert.equal(text.priorityPart,'dot');
  assert.equal(text.focusCenterSizeXYZcm.length,1);
  const [[name,point,size]]=text.focusCenterSizeXYZcm;
  assert.equal(name,'dot');
  assert.deepEqual(point,[0,15,15]);
  assert.ok(size[0]>47&&size[0]<=48);
  assert.ok(size[1]>5&&size[1]<=6);
  assert.deepEqual(text.keepVisible,['dot']);
  assert.deepEqual(text.visiblePctIdFrontAngle,[['dot',pct,sketchFocus(direct)[0][2]]]);
  assert.deepEqual(sketchFeatures({...direct,priority:'missing'}),sketch.features);
  assert.equal(JSON.parse(finishText(sketch,'Una caja')).priorityPart,undefined);
  assert.throws(()=>finishText({...direct,direction:'x'.repeat(241)},'Una caja'),/240/);
  assert.throws(()=>finishText({...direct,direction:'sk-secret-imaginary-key'},'Una caja'),/clave/);
});
test('a hidden priority shows its occluder by depth and reports changes in the same frontal view',()=>{
  const base={name:'Luz',focus:['core'],draw:[
    'back #43334D box 0,25,0 30,30,10','core #DE725A ball 0,25,7 6,6,6',
    'cover #006688 box 0,25,11 26,26,3',
  ]};
  const {valid:[sketch]}=compileSketches('set',base);
  const image=sketch.images.front,owners=image.owners.slice();
  const pick=previewFocus(image,1);
  assert.equal(pick.blocker,2);
  assert.equal(pick.pct,0);
  assert.ok(pick.pixels.some((n,k)=>!(k%4)&&n===255&&pick.pixels[k+1]===200&&pick.pixels[k+2]===89));
  assert.deepEqual(image.owners,owners);
  const plan=prepareDirect('set',{...input(...base.draw.slice(0,2),base.draw[2]+' | hole 0,0 60,60')},[],{free:true});
  assert.deepEqual(focalCamera(plan,['core'],sketch).front,[['core',0,100]]);
  assert.equal(focalCamera(plan,['core']).front,undefined);
});
test('invalid proposals stay isolated and the board cannot silently accept an asset, URL, program or fourth draft',()=>{
  const bad={name:'Prefabricado',program:'a=box(1,1,1)'};
  const link={name:'Ref',draw:['img https://example.org/p.png box 0,0,0 1,1,1']};
  const {valid,rejected}=compileSketches('set',{sketches:[bad,ideas[0],link]});
  assert.deepEqual(valid.map(e=>e.letter),['B']);
  assert.deepEqual(rejected.map(e=>e.letter),['A','C']);
  assert.throws(()=>compileSketches('set',{sketches:[...ideas,ideas[0]]}));
  assert.throws(()=>compileSketches('set',{sketches:[link,bad]}));
  assert.throws(()=>compileSketches('actor',{sketches:[ideas[1]],program:'x'}));
  assert.throws(()=>compileSketches('object',{...ideas[0],draw:Array(25).fill('a #FF0000 box 0,0,0 1,1,1')}));
  assert.throws(()=>compileSketches('object',{sketches:[{...ideas[1],template:'house'}]}));
  assert.throws(()=>compileSketches('object',{...ideas[1],name:'sk-'+('X'.repeat(18))}));
  assert.equal(compileSketches('object',ideas[0]).valid.length,1);
});
test('focal frame is local, independent of names, and changes only for a clearer view',()=>{
  const figure=input('dot #F52233 ball 0,20,0 8,8,8','wall #A0B0BF box 10,20,24 38,50,5');
  const plan=prepareDirect('set',figure,[],{free:true});
  const previous=structuredClone(plan.design);
  const shot=focalCamera(plan,['dot']);
  assert.ok(['left','highLeft'].includes(shot.view));
  assert.ok(shot.focus[0][1]>70);
  assert.deepEqual(plan.design,previous);
  assert.equal(focalCamera(plan,['unrelated']),undefined);
  assert.equal(focalCamera(plan,[]),undefined);
});
test('XZ and YZ outlines preserve asymmetric positions and expose their ink to the matching view',()=>{
  for(const op of ['xy','pad','xz','padxz','yz','padyz']){
    const stroke='tile #34A2BC '+op+' 15,6 7,21 29,24 24,42 9,36';
    const result=draw(input(stroke+' | oval #FFA733 0,0 70,70'),{adjust:false});
    const bare=draw(input(stroke),{adjust:false});
    assert.ok(result.ok,JSON.stringify(result.issues));
    assert.deepEqual(result.bounds,bare.bounds);
    const n=withObject(result.design,'drawing',({group})=>new Vector3(0,0,1).transformDirection(group.children[0].children[0].matrixWorld).toArray());
    const axis=op.endsWith('xz')?[0,1,0]:op.endsWith('yz')?[1,0,0]:[0,0,1];
    assert.ok(near(n,axis),op+' '+n);
    const expected=op.endsWith('xz')?[.18,.15,.315]:op.endsWith('yz')?[.15,.18,.315]:[.18,.315,.15];
    assert.ok(near(result.design.parts[0].at,expected),op+' '+result.design.parts[0].at);
    assert.deepEqual(compileWorkshop(result.program).parts,result.design.parts);
  }
});
test('a tilted sheet compiles to an editable extrusion and preserves its extents and UV marks in a GLB round trip',()=>{
  const name='plank #AA7722 sheet 4 0,10,0 40,10,0 40,22,16 0,22,16 | border #FFE900 6';
  const result=draw(input(name),{adjust:false,finish:'plain'});
  assert.ok(result.ok,JSON.stringify(result.issues));
  assert.equal(result.design.parts[0].shape,'extrude');
  assert.ok(near(result.design.parts[0].at,[.2,.16,.08]));
  assert.ok(near(result.bounds.size,[.4,.152,.184]),JSON.stringify(result.bounds));
  const again={...compileWorkshop(result.program),name:result.design.name};
  assert.deepEqual(again.parts,result.design.parts);
  assert.deepEqual(buildObjectGLB(result.design).glb,buildObjectGLB(again).glb);
  for(const coords of ['2 0,0,0 10,0,0 10,5,0 0,5,2','2 0,0,0 1,1,1 2,2,2',
    '0 0,0,0 5,0,0 5,7,0','2 0,0,0 5,0,0 5,7','2 0,0,0 5,0,0 @bad']) {
    assert.equal(draw(input('x #000000 sheet '+coords)).ok,false);
  }
});
test('unambiguous model shorthand is normalized locally with notices without dropping any strokes',()=>{
  const lines=[
    'slope #223344 pad -12,72 -30 16,72 -30 22,68 -22 4,68 -22 -12,68 -22',
    'metal #CFEFDE:rough box 6,0,0 15,10,7 | ink #FFC432 -20,20 0,20 20,20',
  ];
  const result=draw(input(...lines),{adjust:false});
  assert.ok(result.ok,JSON.stringify(result.issues));
  assert.deepEqual(result.design.parts.map(p=>p.name),['slope','metal']);
  assert.equal(result.design.parts[0].inflate,true);
  assert.equal(result.design.parts[1].material,'paint');
  assert.equal(result.design.parts[1].marks[0].points[0],.06);
  assert.match(result.drawing.edits.join(' '),/3 %/);
  assert.match(result.drawing.edits.join(' '),/grosor estimado/);
  assert.match(result.drawing.edits.join(' '),/rough/);
  for(const bad of ['#FFFFFF:wood:glass','#FFFFFF:../url','#FFFFFF:paint()','https://example.net']){
    assert.equal(draw(input('s '+bad+' ball 0,0,0 9,9,9')).ok,false);
  }
});

test('redundant counts and explicit surface suffixes preserve the palettes and the exact strokes',()=>{
  const data=input('arc #272829 path 3 2,3,4,5 1,9,1,6 7,10,2,3:metal','dot #F0CC52 oval 5,6,7 6,4',
    'top #174B47 xy 4,0,1 9,0,1 5,4,0');
  const before=structuredClone(data);
  const a=draw(data,{adjust:false,finish:'plain'});
  const b=draw(input('arc #272829:metal path 2,3,4,5 1,9,1,6 7,10,2,3',
    'dot #F0CC52 ball 5,6,7 6,4,1','top #174B47 sheet 1 4,0,1 9,0,1 5,4,0'),{adjust:false,finish:'plain'});
  assert.ok(a.ok&&b.ok,JSON.stringify([a.issues,b.issues]));
  assert.deepEqual(a.design.parts,b.design.parts);
  assert.deepEqual(data,before);
  for(const bad of ['arc #272829 path 7 2,3,4,5 1,9,1,6','arc #272829:wood ball 1,2,3 4,5,6:metal',
    'arc #272829 ball 1,2,3 4,5,6:notdefined','arc #272829 ball 1,2,3 4,5,6:metal()'])
    assert.throws(()=>drawingProgram(input(bad)));
});
function rescue(data,base){
  let problem;
  try{drawingProgram(data);}catch(e){problem=e;}
  assert.ok(problem);
  return recoverDrawing(data,problem,base);
}
test('local recovery isolates one malformed mark, preserves all other markings and protects original IDs',()=>{
  const a='a #123456 box 1,2,3 25,26,27';
  const b='b #AB2200 ball 0,1,3 14,12,10';
  const c='c #CC0000 path 0,1,3,3 0,9,5,2';
  const original=input(a,b,c);
  const bad=input(a+' | border #112233 3,1 | ink #AA1100 4,3 | oval #123123 0,0 30,30',
    'b #12EE77 ball 23,34,1',c,'light #AB2200 ball 6,8,2 2,3,3');
  const copy=structuredClone(bad);
  const r=rescue(bad,original);
  assert.equal(r.notes.length,2);
  assert.deepEqual(r.absent,[]);
  assert.deepEqual(r.input.draw,[a+' | border #112233 3,1 | oval #123123 0,0 30,30',b,c,bad.draw[3]]);
  assert.ok(draw(r.input).ok);
  assert.deepEqual(bad,copy);
  const issue='q #AB2200 pad z,14 -5,4 1,1 -10,7';
  assert.deepEqual(rescue(input(a,b,c,issue)).absent,['q']);
  assert.equal(rescue(input(a,b,issue)),undefined);
  assert.equal(rescue(input(a,b,c,'q #AB2200 ball https://example.net')),undefined);
  assert.equal(rescue(input(a,b,c,issue,'r #00AA22 ball 1,1')),undefined);
  assert.equal(rescue(input(a,b,issue,'d #AB2200 ball 1,2,3 4,5,6'),original),undefined);
  assert.equal(rescue(input(a,b,c,issue),original),undefined);
});
test('reversed dimensions are offered explicitly only with repeated evidence and a matching landmark',()=>{
  const rows=['a #FFCC22 box 12,20,10 -11,10,4','b #FFCC44 ball 5,6,7 -5,13,22',
    'c #FFCC33 path -11,10,4,5 20,5,4,6','d #FFCC33 ball 4,3,5 20,5,4 | border #333333 2'];
  const r=rescue(input(...rows));
  assert.deepEqual(r.absent,[]);
  assert.match(r.notes[0],/Intercambiar/);
  assert.equal(r.input.draw[0],'a #FFCC22 box -11,10,4 12,20,10');
  assert.equal(r.input.draw[3],'d #FFCC33 ball 20,5,4 4,3,5 | border #333333 2');
  assert.equal(rescue(input(rows[0],rows[1],rows[3])),undefined);
  assert.equal(rescue(input(...rows.slice(0,3)),input(...rows.slice(1,3))),undefined);
});

test('repeated section labels can only join complete monotone knots on a common axis',()=>{
  const same=input('s #CCAB72 Y 0,4,0,20,20 0,8,2,30,30 0,21,0,15,12');
  const base=draw(same);
  for(const op of ['Y','B']){
    const series=draw(input(same.draw[0].replace(' 0,8', ' '+op+' 0,8')));
    assert.ok(series.ok,JSON.stringify(series.issues));
    assert.deepEqual(series.design.parts,base.design.parts);
    assert.ok(series.drawing.edits.some(t=>t.includes('agrupadas como Y')));
  }
  for(const bad of ['Z','B B','x','B 0,21,0,15,12','Y 0,3,0,8,8']){
    assert.equal(draw(input(same.draw[0].replace(' 0,8',' '+bad+' 0,8'))).ok,false);
  }
  assert.equal(draw(input(same.draw[0]+' B')).ok,false);
});

test('only an explicit length stop may recover completed JSON items from a drawing, sketches or edits',()=>{
  const read=s=>readDirectJSON(s,{truncated:true}).value;
  const row='a #235678 box 0,0,0 30,30,30';
  const base='{"name":"i","draw":["'+row+'"';
  const cut=base+', "b #112233 pad 0,';
  assert.throws(()=>readDirectJSON(cut));
  assert.deepEqual(read(cut),{name:'i',draw:[row]});
  assert.deepEqual(read(base+','),{name:'i',draw:[row]});
  assert.deepEqual(read('{"edits":["'+row+'","b #AC'),{edits:[row]});
  assert.deepEqual(read('{"sketches":['+base+']},{"name":"b","draw":["'+row+'"]'),
    {sketches:[{name:'i',draw:[row]}]});
  for(const s of ['{"program":["x=sphere(3)","q=', '{"name":"p","draw":["ab',
    '{"draw":["'+row+'","b',base+']}{"name":"x"',base+'], "program": ["foo',
    base+' garbage',base+',1',base+',"https://example.test/','{"name":"u","draw":["<think>","a',
    '{"name":"x","template":"z","draw":["'+row+'","u','{"edits":["a | call(1)","u',
    '{"sketches":[{"name":"p","program":["p=box(3)"]},{"name":',
    '{"edits":["'+row+'","'+'k'.repeat(65536)])assert.throws(()=>read(s));
});
test('a centered stroke and a new pair can coexist without guessing between conflicting edits',()=>{
  const selected=compileSketches('object',{sketches:[ideas[1]]}).valid[0];
  const plain='main #267870 box 0,15,0 60,30,30';
  const pair='main* #277070 box 10,17,0 15,28,30';
  for(const edits of [[pair,plain],[plain,pair]]){
    const changes=[];
    const next=mergeFinish(selected,{edits},changes);
    assert.equal(next.draw[0],plain);
    assert.equal(next.draw.at(-1),pair.replace('main*','main_pair*'));
    assert.match(changes.join(' '),/main_pair/);
    checkFinish(selected,prepareDirect('object',next,[],{free:true}));
  }
  assert.throws(()=>mergeFinish(selected,{edits:[plain,plain]}));
  assert.throws(()=>mergeFinish(selected,{edits:[plain,pair,'n #3388AA dot@main 0,0 2,2,1']}));
});
test('a zero-area retraced edge can be shortened without moving real corners',()=>{
  const result=draw(input('a #001141 pad 18,32 -48,8 -48,24 -38,30 -32,52 -42,58 -48,56'),{adjust:false,finish:'plain'});
  assert.ok(result.ok,JSON.stringify(result.issues));
  assert.match(result.drawing.edits.join(' '),/sin superficie/);
  const expected=draw(input('a #001141 pad 18,32 -48,24 -38,30 -32,52 -42,58 -48,56'),{adjust:false,finish:'plain'});
  assert.deepEqual(result.design.parts,expected.design.parts);
});

test('panels can declare a local origin and thickness while retaining all world positions, copies and marks',()=>{
  for(const [op,regular] of [['pad','20,4 -3,56 17,56 17,72 -3,72'],
    ['xz','56,4 -3,20 17,20 17,36 -3,36'], ['padyz','7,4 46,20 66,20 66,36 46,36']]){
    const prefix='f #003366 '+op+' ',end=' | border #FFE7AA 5';
    const a=draw(input(prefix+'7,56,20 4 -10,0 10,0 10,16 -10,16'+end));
    const b=draw(input(prefix+regular+end));
    assert.ok(a.ok&&b.ok);
    assert.deepEqual(a.design.parts,b.design.parts);
  }
});

test('interior knots without widths taper by distance, keeping every stated section exactly',()=>{
  const mixed=input('b #FFAA00 path 0,0,0,12 3,4,0 12,16,0,4 15,20,0 18,24,0,6',
    'c #FF7700 ribbon 0,0,0,12,8 3,4,0 12,16,0,4,4');
  const filled=input('b #FFAA00 path 0,0,0,12 3,4,0,10 12,16,0,4 15,20,0,5 18,24,0,6',
    'c #FF7700 ribbon 0,0,0,12,8 3,4,0,10,7 12,16,0,4,4');
  const changes=[];
  assert.equal(drawingProgram(mixed,changes).program,drawingProgram(filled).program);
  assert.match(changes.join(' '),/interpolado/);
  assert.throws(()=>drawingProgram(input('a #FFAA00 path 0,0,0 3,4,0,15 12,16,0,4')));
  assert.throws(()=>drawingProgram(input('a #FFAA00 path 0,0,0,3 3,4,0 12,16,0,4,5')));
});

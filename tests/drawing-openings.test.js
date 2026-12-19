import test from 'node:test';
import assert from 'node:assert/strict';
import { draw } from '../object-api.js';
import { extrude } from '../src/modules/objects/object-forms.js';
import { throughHoles } from '../src/modules/objects/drawing-holes.js';
import { drawingPreview } from '../src/modules/objects/drawing-preview.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { buildObjectGLB } from '../src/modules/objects/object-glb.js';

const input=(...draw)=>({name:'Prueba de calados',draw});
const near=(a,b)=>a.every((n,i)=>Math.abs(n-b[i])<.00002);

test('negative space goes through plates, domed surfaces and boxes from both sides, with inner walls in the GLB',()=>{
  for(const [shape,view,cut,count] of [
    ['box 30,30,22 50,40,8','front','0,0 40,60',4],
    ['xy 22,8 5,10 55,10 55,50 5,50','front','0,0 55',12],
    ['padxz 22,8 5,10 55,10 55,50 5,50','top','-45,-35 45,-35 0,55',3],
    ['yz 22,8 10,5 10,55 50,55 50,5','side','0,0 55',12],
    ['sheet 8 5,10,5 55,10,5 55,50,21 5,50,21','front','0,0 55,55',4],
  ]){
    const row='panel #116655 '+shape;
    const r=draw(input(row+' | hole '+cut+' | border #FFCC88 5,1'),{adjust:false,finish:'plain'});
    assert.ok(r.ok,shape+' '+JSON.stringify(r.issues));
    const [part]=r.design.parts;
    assert.equal(part.holes[0].length,count);
    assert.deepEqual(compileWorkshop(r.program).parts,r.design.parts);
    const solid=draw(input(row),{adjust:false,finish:'plain'});
    assert.ok(solid.ok);
    for(const [plan,expected] of [[r,-1],[solid,0]]){
      const p=drawingPreview(plan.design,view);
      p.paint(new Uint8ClampedArray(p.side**2*4));
      assert.equal(p.pick(p.side/2,p.side/2),expected,shape);
      assert.equal(p.pick(p.side*.86,p.side/2),0,shape);
    }
    const a=buildObjectGLB(r.design);
    assert.ok(a.glb.byteLength>150);
    assert.ok(near(r.bounds.size,solid.bounds.size),shape);
  }
  const multiple=draw(input('x #00DDCC box 0,0,0 80,40,6 | hole -50,0 24,60 | hole 50,0 45 | row 2,0,46,0'));
  assert.ok(multiple.ok,JSON.stringify(multiple.issues));
  assert.equal(multiple.design.parts[0].holes.length,2);
  for(const bad of ['0,0 0','0,0 100,10','0,0 -1','0,0 12,12,12','0,0 15 | hole 0,0 30',
    '0,0 45 | hole 13,12 21','1,5 55,6 -64,-66 55,-12','abc','@anchor 4','0,0 4 | hole 0,0 15 | hole 0,0 23 | hole 0,0 29 | hole 0,0 35']){
    assert.equal(draw(input('x #00DDCC box 0,0,0 60,60,8 | hole '+bad)).ok,false,bad);
  }
  assert.equal(draw(input('x #FFFFFF ball 0,0,0 60,60,8 | hole 0,0 40')).ok,false);
});

test('a single regular opening can clear a sloping edge without moving the panel, resizing the exterior or changing its center',()=>{
  const base='p #C39F41 pad 0,40,5 4 -5,0 5,0 5,14 0,18 -5,14';
  const original=input(base+' | hole 0,0 70,80');
  const before=structuredClone(original);
  const res=draw(original);
  assert.ok(res.ok,JSON.stringify(res.issues));
  assert.deepEqual(original,before);
  assert.deepEqual(res.design.parts[0].at,draw(input(base)).design.parts[0].at);
  const part=res.design.parts[0],h=part.holes[0];
  const span=i=>Math.max(...h.map(v=>v[i]))-Math.min(...h.map(v=>v[i]));
  assert.ok(near([span(0),span(1)],[.07*.88,.144*.88]));
  assert.ok(near([0,1].map(i=>h.reduce((sum,p)=>sum+p[i]/4,0)),[0,.49]));
  assert.ok(res.drawing.edits.some(note=>note.includes('88 %')));
  assert.deepEqual(compileWorkshop(res.program).parts,res.design.parts);
  assert.equal(draw(input(base+' | hole 0,0 99,99')).ok,false);
  assert.equal(draw(input(base+' | hole -70,-80 70,-80 70,80 -70,80')).ok,false);
  assert.equal(draw(input(base+' | hole 0,0 70,80 | hole -40,0 20')).ok,false);
  const clean=draw(input(base+' | hole 0,0 45'));
  assert.ok(clean.ok&&!clean.drawing.edits.some(s=>s.includes('Hueco reducido')));
});

test('overlapping cuts follow the exact stepped boundary and keep disconnected openings separate',()=>{
  const base='g #DB8721 box 0,10,0 100,100,4';
  const holes=['0,0 60,18','0,0 18,60','-76,76 10,10'];
  const build=list=>draw(input(base+' | hole '+list.join(' | hole ')),{adjust:false,finish:'plain'});
  const model=build(holes);
  assert.ok(model.ok,JSON.stringify(model.issues));
  const [cut]=model.design.parts;
  assert.equal(cut.holes.length,2);
  assert.deepEqual(cut.holes.map(h=>h.length).sort((a,b)=>a-b),[4,12]);
  const area=loop=>Math.abs(loop.reduce((s,[x,y],i)=>s+x*loop[(i+1)%loop.length][1]-y*loop[(i+1)%loop.length][0],0))/2;
  assert.ok(Math.abs(cut.holes.reduce((n,h)=>n+area(h),0)-(.6*.18*2-.18**2+.1**2))<1e-7);
  assert.deepEqual(build([...holes].reverse()).design.parts,model.design.parts);
  assert.deepEqual(compileWorkshop(model.program).parts,model.design.parts);
  assert.ok(model.drawing.edits.some(t=>t.includes('3 → 2')));
  const preview=drawingPreview(model.design,'front');
  preview.paint();
  for(const [x,y,label] of [[0,0,-1],[0,.2,-1],[.2,0,-1],[.18,.18,0],[-.38,-.38,-1]]){
    assert.equal(preview.pick(128+x*240,128+y*240),label);
  }
  assert.ok(buildObjectGLB(model.design).glb.byteLength>150);
  for(const invalid of [
    ['0,0 30,30','0,0 20,20'],
    ['-30,0 30,30','30,0 30,30'],
    ['0,0 50,16','0,0 16,50','0,0 16'],
    ['0,-44 60,16','0,44 60,16','-44,0 16,60','44,0 16,60'],
  ])assert.equal(build(invalid).ok,false);
});

test('aligned corners retain exact openings with a closed consistently wound extrusion',()=>{
  const patterns=[
    ['-17,-18 22,18','4,32 14,17','-40,42 10,27','33,-23 36,29'],
    ['-40,9 35,11','6,-6 36,41','-31,18 45,19'],
    ['4,16 10,16','36,-2 46,26','22,22 11,44'],
  ];
  for(const slots of patterns){
    const row='panel #6A93BD box 0,0,0 100,100,4 | hole '+slots.join(' | hole ');
    const result=draw(input(row),{adjust:false,finish:'plain'});
    assert.ok(result.ok,JSON.stringify(result.issues));
    const part=result.design.parts[0];
    const fail=(where,reason)=>assert.fail(where+' '+reason);
    const original=structuredClone(part);
    for(const tier of [0,2]){
      const mesh=extrude(part,'/part',fail,tier);
      const directed=new Set();
      for(const tri of mesh.faces)for(let k=0;k<3;k++){
        const key=tri[k]+','+tri[(k+1)%3];
        assert.ok(!directed.has(key));
        directed.add(key);
      }
      for(const key of directed)assert.ok(directed.has(key.split(',').reverse().join(',')));
      assert.deepEqual(extrude(part,'/part',fail,tier),mesh);
    }
    assert.deepEqual(part,original);
  }
});

// Independent inclusion-exclusion check. The implementation uses cells,
// so this detects changes to the area even if the output still triangulates.
function unionArea(rectangles){
  let total=0;
  for(let n=1;n<2**rectangles.length;n++){
    const group=rectangles.filter((_,k)=>n&(1<<k));
    const dims=[0,1].map(axis=>{
      const lo=Math.max(...group.map(r=>r[axis]-r[axis+2]));
      const hi=Math.min(...group.map(r=>r[axis]+r[axis+2]));
      return Math.max(0,hi-lo);
    });
    total+=(group.length%2?1:-1)*dims[0]*dims[1];
  }
  return total/40000;
}
test('seeded window layouts retain their exact union area on both plain and rounded panels',()=>{
  let state=171041,merged=0;
  const int=n=>{
    state=(1664525*state+1013904223)>>>0;
    return Math.floor(state*n/2**32);
  };
  const measure=loop=>Math.abs(loop.reduce((a,[x,y],i)=>{
    const [u,v]=loop[(i+1)%loop.length];
    return a+x*v-y*u;
  },0))/2;
  for(let n=0;n<1500;n++){
    const rects=Array.from({length:2+int(3)},()=>[int(85)-42,int(85)-42,int(37)+10,int(35)+10]);
    const args=rects.map(([x,y,a,b])=>[x+','+y,a+','+b]);
    const cuts=throughHoles(args,[100,100],assert.fail,undefined,()=>{});
    if(cuts.length===rects.length)continue;
    const loops=cuts.map(cmd=>{
      const numbers=cmd.slice(5,-1).split(',').map(Number);
      return numbers.flatMap((v,i)=>i%2?[]:[[v,numbers[i+1]]]);
    });
    const sum=loops.reduce((n,loop)=>n+measure(loop),0);
    assert.ok(Math.abs(sum-unionArea(rects))<1e-8,JSON.stringify(rects));
    const shape={size:[1,1,.04],outline:[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]],holes:loops};
    for(const tier of [0,2]){
      const mesh=extrude(shape,'/p',(_,s)=>assert.fail(s+' '+JSON.stringify(rects)),tier);
      assert.ok(mesh.faces.length>6);
      assert.ok(mesh.vertices.flat().every(Number.isFinite));
    }
    merged++;
  }
  assert.ok(merged>1000);
});

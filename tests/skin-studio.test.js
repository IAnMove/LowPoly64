import assert from 'node:assert/strict';
import test from 'node:test';
import { figure, figureGuide, retroMesh, skinGLB } from '../object-api.js';
import { figureProgram } from '../src/modules/objects/figure-plan.js';
import { buildSkinGLB } from '../src/modules/objects/object-skin.js';
import { skinTask, texelReader } from '../src/modules/objects/skin-task.js';
import { heroPlan } from '../src/modules/playable/hero.js';
import { floorGrid, walkable } from '../src/modules/playable/floor-grid.js';

const gltf=glb=>JSON.parse(Buffer.from(glb.buffer,glb.byteOffset+20,new DataView(glb.buffer,glb.byteOffset).getUint32(12,true)));
const quadruped={figure:['stance four','trunk #6B7F4A 26x22x54','neck #6B7F4A 24x11','head #7E9156 17x15x22 snout 12x9 #C9B98A','legs #4F5D3A 34x7','tail #C9B98A 14x7 up']};
const floating={figure:['stance none','trunk #7B5CC2 26x40x40','arms #7B5CC2 34x6 out']};

test('a skeleton declared in lines yields the joints that the skin uses',()=>{
  for(const [plan,want] of [[heroPlan,['leg_left','arm_right','head','tail']],[quadruped,['foreleg_left','hindleg_right','head','tail']],[floating,['arm_left','arm_right']]]){
    const built=figure(plan);
    assert.equal(built.ok,true,JSON.stringify(built.issues));
    const skin=skinGLB(built.design,{joints:built.joints});
    assert.equal(skin.ok,true,JSON.stringify(skin.issues));
    for(const bone of want)assert.ok(skin.skin.bones.includes(bone),bone+' in '+skin.skin.bones);
  }
});

test('names never decide the shape of a figure, and a missing trunk is explained',()=>{
  const a=figureProgram({figure:['name Dragon',...floating.figure]}),b=figureProgram({figure:['name Silla',...floating.figure]});
  assert.deepEqual(a.draw,b.draw);
  assert.equal(figure({figure:['head #ffffff 20x20x20']}).ok,false);
  const wrong=figure({figure:[...floating.figure,'+ orb #ffffff ball @handX 4,4,4']});
  assert.equal(wrong.ok,false);
  assert.match(JSON.stringify(wrong.issues),/@handX/);
  assert.match(figureGuide('a heron'),/Character: a heron$/);
});

test('every clip of a character is exported, and the ones that end say so',()=>{
  const {bytes}=skinTask({kind:'figure',input:heroPlan,options:{look:'psx'}}),{animations}=gltf(bytes);
  assert.deepEqual(animations.map(a=>a.name).sort(),['attack','cheer','dance','fall','hit','idle','jump','run','talk','walk','wave']);
  assert.equal(animations.find(a=>a.name==='fall').extras.loop,false);
  assert.notEqual(animations.find(a=>a.name==='run').extras?.loop,false);
});

test('paint lands on the side it was painted for and leaves the other side alone',()=>{
  const built=figure(floating),options={joints:built.joints,look:'psx'},before=buildSkinGLB(built.design,options).sheet(96);
  const size=96,data=new Uint8ClampedArray(size*size*4);
  for(let i=0;i<size*size;i++)data.set([20,240,40,255],i*4);
  const after=buildSkinGLB(built.design,{...options,paint:{front:{width:size,height:size,data}}}).sheet(96);
  const green=s=>{let n=0,all=0;for(let i=0;i<s.data.length;i+=4)if(s.data[i+3]){all++;if(s.data[i+1]>s.data[i]+60&&s.data[i+1]>s.data[i+2]+60)n++;}return n/all;};
  assert.equal(green(before.front),0);
  assert.ok(green(after.front)>.8,String(green(after.front)));
  assert.ok(green(after.back)<.15,String(green(after.back)));
});

test('a dense foreign mesh keeps its colours inside a console budget',()=>{
  const tris=[],N=60,M=40,p=(i,j)=>{const a=i/N*2*Math.PI,b=j/M*Math.PI;return [Math.sin(b)*Math.cos(a),Math.cos(b),Math.sin(b)*Math.sin(a)];};
  for(let i=0;i<N;i++)for(let j=0;j<M;j++)tris.push(...p(i,j),...p(i+1,j+1),...p(i,j+1),...p(i,j),...p(i+1,j),...p(i+1,j+1));
  const {glb,stats}=retroMesh({tris:Float64Array.from(tris),color:()=>[200,40,40]},{look:'psx'});
  assert.ok(stats.before>4000&&stats.triangles<=900);
  assert.equal(gltf(glb).meshes[0].primitives.length,1);
  assert.throws(()=>retroMesh({tris:new Float64Array(0),color:()=>[0,0,0]}),/triángulos/);
});

test('texels follow the picture, its orientation and the material tint',()=>{
  const image={width:1,height:2,data:Uint8ClampedArray.from([255,0,0,255,0,0,255,255])};
  const read=flipY=>texelReader({tint:[255,255,128],uv:[.5,.1,.5,.1,.5,.1],image:[0],images:[{...image,flipY}]})(0,.2,.2);
  assert.deepEqual(read(false).map(Math.round),[255,0,0]);
  assert.deepEqual(read(true).map(Math.round),[0,0,128]);
});

const quad=(a,b,c,d)=>[...a,...b,...c,...a,...c,...d];
const slab=(x0,z0,x1,z1,y)=>quad([x0,y,z0],[x0,y,z1],[x1,y,z1],[x1,y,z0]);
const wall=(x0,z0,x1,z1,h)=>quad([x0,0,z0],[x1,0,z1],[x1,h,z1],[x0,h,z0]);
const floorOf=(...parts)=>floorGrid(parts.map(([t,solid=true])=>({tris:Float64Array.from(t),solid})),{x:0,z:0,radius:5,cell:.25});
const at=(g,x,z)=>g.floor[Math.floor((z-g.z)/g.cell)*g.nx+Math.floor((x-g.x)/g.cell)];

test('a wall splits the floor, a doorway joins it and a lintel does not close it',()=>{
  const ground=[slab(-5,-5,5,5,0)];
  assert.equal(walkable(floorOf(ground)).cells.length,1600);
  const closed=walkable(floorOf(ground,[wall(0,-5,0,5,2.5)])).cells.length;
  assert.ok(closed<810,String(closed));
  const lintel=quad([0,2.1,-1],[0,2.1,1],[0,2.5,1],[0,2.5,-1]);
  const door=walkable(floorOf(ground,[wall(0,-5,0,-1,2.5)],[wall(0,1,0,5,2.5)],[lintel])).cells.length;
  assert.ok(door>1500,String(door));
});

test('a kerb can be climbed, a table cannot, and scenery never blocks',()=>{
  const grid=floorOf([slab(-5,-5,5,5,0)],[slab(-4,-4,-2,-2,.2)],[slab(1,1,3,3,.8)],[wall(-5,3.1,5,3.1,2),false]);
  assert.ok(Math.abs(at(grid,-3,-3)-.2)<1e-6);
  assert.ok(Number.isNaN(at(grid,2,2)));
  assert.equal(at(grid,0,3.1),0);
});

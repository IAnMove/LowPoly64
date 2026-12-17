import test from 'node:test';
import assert from 'node:assert/strict';
import { capabilities, compile, inspect, repair, exportGLB, renderViews } from '../object-api.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';

const sculpture=[
  'mask=sphere(2,2,2) | at(.67,.2,.11) | paint(#F4DEAA)',
  'eye=spot(mask,-.34,.08,.28,.4,.18) | pair() | paint(#20253F)',
  'glint=spot(eye,-.19,.25,.063,.071) | pair() | paint(#FFFFFF)',
  'smile=stroke(mask,.035,-.44,-.16,0,-.36,.5,-.18) | paint(#632E3F)',
  'brow=stroke(mask,.06,-.57,.42,-.39,.53,-.22,.44) | pair() | paint(#7D5126)',
  'nose=bevel(.14,.13,.18) | mark(mask,0,0) | paint(#CD7B3A)',
].join('\n');
const valid=r=>{ assert.ok(r.ok,JSON.stringify(r.issues)); return r; };
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-4,[x,y].join(' vs '));

test('surface details fit the same actual parent in the workshop, JSON, software views and GLB',()=>{
  const recipe=compileWorkshop(sculpture);
  const object=valid(compile(recipe));
  assert.equal(object.pieceCount,9);
  const get=id=>object.layout.find(row=>row.name===id);
  const [x,y,z]=get('mask').center;
  near(get('nose').center[0],x);
  near(get('nose').center[1],y);
  near(get('nose').center[2],z+1);
  assert.equal(get('smile').on,'mask');
  assert.equal(get('glint').attach.copy,1);
  assert.equal(get('eye').attach.center,true);
  for (const id of ['eye','glint','brow']) {
    assert.equal(get(id).pieces,2);
    near(get(id).center[0],x);
  }
  assert.ok(get('eye').center[2]<z+1 && get('eye').center[2]>z+.7);
  assert.ok(get('glint').center[2]>get('eye').center[2]);
  assert.ok(get('smile').size[2]>.05);
  assert.ok(get('smile').triangles>=32);
  const saved=JSON.parse(JSON.stringify(object.design));
  assert.deepEqual(valid(compile(saved)).pieces,object.pieces);
  assert.deepEqual(valid(inspect(saved)).bounds,object.bounds);
  assert.deepEqual(valid(repair(saved)).changes,[]);
  const glb=valid(exportGLB(saved));
  assert.equal(Buffer.from(glb.glb).toString('utf8',0,4),'glTF');
  const views=valid(renderViews(saved,{width:180,height:180,views:['front','three-quarter']}));
  assert.equal(views.views.length,2);
  assert.notEqual(views.views[0].data,views.views[1].data);
  const catalog=capabilities();
  assert.ok(catalog.shapes.includes('stroke'));
  assert.deepEqual(catalog.parameters.stroke.rows,[2,12]);
});

test('projected details move and resize with a parent and also work on non-character objects',()=>{
  const base=compileWorkshop([
    'hull=bevel(2,2,1) | rotate(0,20,0)',
    'line=stroke(hull,.025,-.67,0,.67,0)',
    'light=spot(hull,.38,-.3,.15,.15)',
  ].join('\n'));
  const r1=valid(compile(base));
  base.parts[0].at=[2,1,-1];
  base.parts[0].size[1]=3;
  const r2=valid(compile(base));
  for (const index of [1,2]) {
    const [x,y,z]=r1.layout[index].center;
    const [xx,yy,zz]=r2.layout[index].center;
    near(xx,x+2);
    near(yy,y+1+(index===2?-.15:0));
    near(zz,z-1);
  }
});

test('empty space, ambiguous copies, invalid strokes and unsafe numbers fail before insertion',()=>{
  for (const extra of [
    'line=stroke(mask,.02,0,0)', 'line=stroke(mask,.02,0,0,0,0)',
    'line=stroke(mask,.02,.99,.99,0,0)', 'dot=spot(mask,1.3,0,.2,.2)',
    'line=stroke(missing,.03,0,0,.2,.2)', 'line=stroke(line,.03,0,0,.2,.2)',
    'line=stroke(mask,.001,0,0,.2,.2)', 'line=stroke(mask,.05,0,0,.2,.2) | at(3,0,0)',
    'line=stroke(mask,.03,'+Array(13).fill('0,0').join(',')+')',
    'dot=spot(mask,0,0,.1,.1) | pair()',
  ]) assert.throws(()=>compileWorkshop('mask=sphere(1)\n'+extra),/program\/2/);
});

test('a long surface stroke is split across facets without adding samples to a flat face',()=>{
  const make=shape=>valid(compile(compileWorkshop('a='+shape+'(2,2,2)\nline=stroke(a,.03,-.7,0,.7,0)'))).layout[1];
  const curve=make('sphere'),flat=make('box');
  assert.ok(curve.triangles>flat.triangles);
  assert.ok(curve.size[2]>.25);
  assert.ok(flat.size[2]<.04);
});

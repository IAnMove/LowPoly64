import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { BoxGeometry, Group, Mesh, PerspectiveCamera } from 'three';
import { figure } from '../object-api.js';
import { catalogFigure, figureIds, hasFigure, isPerson } from '../src/data/figures/index.js';
import { findTemplateSpawnPosition } from '../src/modules/viewport/template-spawn.js';

test('every character of the Retro edition is a valid plan of a model of the catalogue, with its picture',()=>{
  // The workshop edition has one picture for each model of the catalogue.
  const picture=file=>existsSync(new URL('../public/template-thumbnails/'+file+'.webp',import.meta.url));
  assert.equal(figureIds.length,55);
  for(const id of figureIds){
    assert.ok(picture(id),id);assert.ok(picture('retro/'+id),id);
    const plan=figure(catalogFigure(id));
    assert.equal(plan.ok,true,id+' '+JSON.stringify(plan.issues));
  }
  assert.ok(!hasFigure('palm_tree'));
});

test('a figure is called by its name and speaks the language of the editor',()=>{
  const [es,en]=['es','en'].map(lang=>catalogFigure('hero',{name:'Ada',lang}).figure);
  assert.equal(es[0],'name Ada');
  const lines=plan=>plan.filter(l=>l.startsWith('say '));
  assert.ok(lines(es).length>0);assert.equal(lines(es).length,lines(en).length);
  assert.notDeepEqual(lines(es),lines(en));
  assert.deepEqual(es.filter(l=>!l.startsWith('say ')),en.filter(l=>!l.startsWith('say ')));
  assert.ok(!es.some(l=>/^(es|en) /.test(l)));
  assert.ok(isPerson('hero')&&!isPerson('dog'));
  assert.throws(()=>catalogFigure('nobody'),RangeError);
});

test('the next figure stands beside the first one, not behind it',()=>{
  const thing=()=>new Group().add(new Mesh(new BoxGeometry(1,2,1)));
  const camera=new PerspectiveCamera();camera.position.set(10,8,15);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const first=thing(),place=findTemplateSpawnPosition(thing(),[first],camera);
  const toCamera=(place.x*10+place.z*15)/Math.hypot(10,15);
  assert.ok(place.length()>2);
  assert.ok(Math.abs(toCamera)<place.length()*.5,place.toArray().join());
  // Without a camera the order of the grid stays as it was.
  assert.deepEqual(findTemplateSpawnPosition(thing(),[thing()]).toArray(),[-6,0,-6]);
});

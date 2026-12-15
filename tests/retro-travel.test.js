import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3} from 'three';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { dressForScene } from '../src/modules/retro/footwear.js';
import { makeActor, sampleBody } from '../src/modules/retro/actor.js';
import { remixActor } from '../src/modules/retro/wardrobe.js';

const palette=extra=>Object.assign(()=>null,extra);
const names=o=>o.children.map(p=>p.name);
const actor={face:'gentle',cut:'braid',hairColor:'#693787',features:{iris:'#1a333f'},
  outfit:'tunic',faceArt:'cel',gear:['cape','circlet','scarf','satchel'],shoes:'boots'};

test('a Node process without storage, CSS or an editor can assemble and sample the same dressed body',()=>{
  const world={palette:'gold',horizon:'clouds'};
  const a={...actor,era:'ps1',pose:'walk',world};
  const geometry=makeActor(palette(a),a);
  const sample=sampleBody(a);
  assert.deepEqual(names(geometry).slice(0,-1),sample.parts.map(p=>p.name));
  const skull=names(geometry.getObjectByName('Cabeza')).join(' ');
  assert.match(skull,/Gema_/);assert.match(skull,/Trenza_/);
  assert.match(names(geometry).join(' '),/Cartera_/);
  const b={...a,gear:['scarf'],cut:'swept',faceArt:'ink'};
  const traveler=makeActor(palette(b),b);
  assert.deepEqual(names(traveler).slice(0,-1),sampleBody(b).parts.map(p=>p.name));
  assert.match(names(traveler).join(' '),/Pañuelo al viento/);
  assert.match(names(traveler.getObjectByName('Cabeza')).join(' '),/Cresta_/);
});

test('street skating, hockey and explicit props are independent',()=>{
  const street={pose:'skate',outfit:'jacket',face:'young'};
  dressForScene(street,'paving');
  assert.equal(street.shoes,'rollers');
  assert.equal(street.prop,'none');
  const roller=names(makeActor(palette(),street));
  assert.equal(roller.filter(n=>n.startsWith('Rueda_')).length,8);
  assert.ok(!roller.some(n=>n.startsWith('Pala_')));
  const hockey={pose:'skate',outfit:'hockey',face:'smile'};
  dressForScene(hockey,'ice');
  assert.equal(hockey.shoes,'blades');
  assert.ok(names(makeActor(palette(),hockey)).some(n=>n.startsWith('Pala_')));
  const custom={pose:'skate',outfit:'tracksuit',prop:'bag',shoes:'boots'};
  const old=structuredClone(custom);
  dressForScene(custom,'snow');assert.deepEqual(custom,old);
});

test('all footwear preserves the sole baseline of an actor and of a pinned foot',()=>{
  for(const goals of [undefined,{leftFoot:[.18,.1,.04],rightFoot:[-.18,.1,.04]}]){
    const target=goals?.leftFoot[1]??.003;
    for(const shoes of ['shoes','rollers','blades','boots']){
      const a={face:'smile',outfit:'tracksuit',shoes,goals,stance:{width:.36}};
      const box=new Box3().setFromObject(makeActor(palette(),a),true);
      assert.ok(Math.abs(box.min.y-target)<.003,shoes+' '+box.min.y);
    }
  }
});

test('both tool schemas and the wardrobe accept the same original costume',()=>{
  const plan={items:[{kind:'box',x:0,z:0}],actors:[{...actor,x:1,z:0}]};
  assert.deepEqual(validateToolArguments('design_actor',actor),actor);
  assert.deepEqual(validateToolArguments('compose_set',plan),plan);
  const edited=remixActor(remixActor(plan,0,'hair','grey'),0,'faceArt','ink');
  assert.equal(edited.actors[0].hairColor,undefined);
  assert.equal(edited.actors[0].faceArt,'ink');
  assert.equal(plan.actors[0].faceArt,'cel');
  assert.equal(plan.actors[0].hairColor,actor.hairColor);
  for(const invalid of [{faceArt:'html'},{hairColor:'file.png'},{shoes:'none'}])
    assert.throws(()=>validateToolArguments('design_actor',{...actor,...invalid}));
});

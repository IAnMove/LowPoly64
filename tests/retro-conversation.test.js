import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Box3, Vector3 } from 'three';
import { prepareDirect, directInstructions } from '../src/modules/agent/deepseek-plan.js';
import { direction } from '../src/modules/agent/art-direction.js';
import { withFinish, withShot } from '../src/modules/agent/direct-appearance.js';
import { createSet, createPortrait } from '../src/modules/retro/set.js';
import { blockDialogue, conversationView, bakeDialogue } from '../src/modules/retro/conversation.js';
import { validatedPlan } from '../src/modules/retro/plan-file.js';
import { finishIndex } from '../src/modules/retro/shading.js';
import { plate } from '../src/modules/retro/illustration.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { compile, exportGLB } from '../object-api.js';

const props={
  visor:['cylinder 0 0 0 .28 .025 .26 color=#C0351F','sphere 0 .015 0 .23 .16 .23 color=#DD432C'],
  bell:['lathe 0 0 0 profile=.12:0,.08:.06,.03:.1 color=#BC9359',
    'pipe 0 .1 0 radius=.01 profile=0:0:0,0:.1:0,.04:.14:0 color=#563B38'],
};
const person={name:'Neri',face:'custom',outfit:'work',color:'#2353B8',
  bands:{width:.046,color:'#A0CB35',torso:[.64],legs:[.31],sleeves:[.44]},
  anatomy:{shoulders:1.04,thickness:1.04,waist:.9},wear:{head:'visor',other:'bell'}};
const stage={world:{art:'psx'},builds:props,actors:[
  {...person,x:-.8,z:.09},{...person,name:'Ira',x:.8,z:0,frame:'slim',scale:.91},
],items:['copy 2 0 -1 of=bell','box 0 0 -3 4 2 .12 color=#66BBBB'],dialogue:true};
const map=Object.assign(()=>null,{era:'ps1',world:stage.world,geometryOnly:true});
const worldPoint=o=>o.getWorldPosition(new Vector3());

test('compact drawings become portable definitions and movable pins without mutating the response',()=>{
  const text=JSON.stringify(stage);
  const plan=prepareDirect('set',stage);
  const {args}=plan;
  assert.equal(JSON.stringify(stage),text);
  assert(!args.builds);
  assert.equal(args.items.length,6);
  assert.equal(args.items[1].y,1);
  assert.deepEqual(args.dialogue,{actors:[0,1]});
  assert.equal(args.actors[0].attach[1].of,'bell');
  assert.equal(args.items[2].def,'visor');
  assert.equal(args.framing,'duo');
  assert.deepEqual(validatedPlan(JSON.parse(JSON.stringify(plan))),plan);
  const renamed=JSON.parse(text.replaceAll('bell','quartz').replaceAll('visor','vane'));
  const box=input=>createSet(map,blockDialogue(prepareDirect('set',input).args),{points:[]}).map(g=>new Box3().setFromObject(g,true));
  assert.deepEqual(box(stage),box(renamed));
});

test('both actors share the same loop, headwear and held props follow, and the set stays fixed',()=>{
  const plan=prepareDirect('set',stage),p=blockDialogue(plan.args);
  assert.equal(plan.args.actors[0].yaw,undefined);
  assert(p.actors[0].yaw>0&&p.actors[1].yaw<0);
  const groups=createSet(map,p,{points:[]});
  const scenery=groups[1],before=worldPoint(scenery);
  bakeDialogue(groups,p.dialogue);
  const group=groups.find(g=>g.userData.retroDialogue);
  assert.equal(group.children.length,2);
  const [a,b]=group.children;
  const hat=a.getObjectByName('visor'),bell=a.getObjectByName('bell');
  const head=a.getObjectByName('Cabeza');
  assert.equal(hat.parent,head);
  const local=hat.position.clone(),glove=worldPoint(bell),rest=head.quaternion.clone();
  const clip=group.userData.animationClips[0];
  const mouth=actor=>actor.getObjectByName('Cabeza').children.find(n=>n.name.startsWith('Habla'));
  for(const track of clip.tracks){
    assert(group.getObjectByProperty('uuid',track.name.split('.')[0]));
    assert(track.values.every(Number.isFinite));
    const n=track.getValueSize();
    assert.deepEqual(track.values.slice(0,n),track.values.slice(-n));
  }
  const mixer=new AnimationMixer(group);
  mixer.clipAction(clip).play();
  mixer.setTime(.78);
  assert(rest.angleTo(head.quaternion)>.01);
  assert(worldPoint(bell).distanceTo(glove)>.005);
  assert.deepEqual(hat.position,local);
  assert(mouth(a).scale.y>mouth(b).scale.y);
  mixer.setTime(3.78);
  assert(mouth(a).scale.y<mouth(b).scale.y);
  assert.deepEqual(worldPoint(scenery),before);
  mixer.stopAllAction();
  assert(worldPoint(bell).distanceTo(glove)<1e-6);
});

test('distinct reverse shots stay on the same side of the line and vertical layouts pull back',()=>{
  const plan=prepareDirect('set',stage),args=plan.args;
  const cam=(shot,ratio=1.6)=>conversationView(withShot(plan,shot).args,ratio);
  assert(cam('first').target[0]<0&&cam('second').target[0]>0);
  for(const id of ['first','second','duo'])assert(cam(id).position[2]>.5);
  assert(cam('duo',.57).position[2]>cam('duo').position[2]);
  assert.equal(args.framing,'duo');
  assert.throws(()=>validatedPlan({...plan,args:{...args,dialogue:{actors:[1,1]}}}));
  assert.throws(()=>prepareDirect('set',{...stage,actors:stage.actors.slice(0,1)}));
  assert.throws(()=>prepareDirect('set',{...stage,actors:[stage.actors[0],stage.actors[0]]}));
});

test('custom equipment works for a single free portrait too, with bounded definitions and paint',()=>{
  const input={...person,builds:props,fabric:{art:'M1 1L31 16L1 31Z',ink:'#FFFFFF'}};
  const plan=prepareDirect('actor',input);
  assert.equal(plan.command,'design_actor');
  const actor=createPortrait(map,plan.args);
  assert(actor.getObjectByName('bell'));
  assert(actor.getObjectByName('visor'));
  assert(actor.children.some(p=>p.name.startsWith('Cinta del torso')));
  for(const invalid of [{wear:{head:'missing'}},{fabric:{art:'https://invalid.invalid'}},{anatomy:{hips:-1}},
    {bands:{legs:[1.2]}},{builds:{visor:['copy 0 0 0 of=visor']}},{builds:{visor:['box 0 0 0 url=https://invalid.invalid']}}])
    assert.throws(()=>prepareDirect('actor',{...input,...invalid}));
  assert.throws(()=>prepareDirect('set',{...stage,builds:{visor:Array(79).fill('box 0 0 0')}}));
  assert.throws(()=>prepareDirect('set',{...stage,builds:{visor:['copy 0 0 0 of=bell'],bell:['copy 0 0 0 of=visor']}}));
  assert.throws(()=>prepareDirect('set',stage,[],{free:true}));
});

test('classic finishes apply to scenes, native figures, assemblies and free drawings',()=>{
  const looks=['psx','n64','dreamcast'],names=['PSX','Nintendo 64','Dreamcast'];
  const original=prepareDirect('set',stage);
  const figure=prepareDirect('actor',{...person,builds:props});
  const prop=compileWorkshop('husk=bevel(1,1,.6) | paint(#485BA6)');
  const palettes=[];
  for(const [i,art] of looks.entries()){
    const parsed=direction('set','Un lugar de '+names[i]);
    assert.equal(parsed.art,art);
    for(const plan of [original,figure]){
      const next=withFinish(plan,art);
      assert.equal(next.args.world.art,art);
      assert.equal(next.args.era,parsed.era);
      assert.deepEqual(validatedPlan(next),next);
      assert.deepEqual(next.args.items,plan.args.items);
      assert.deepEqual(next.args.actors,plan.args.actors);
      assert.equal(finishIndex(next.args),[7,1,9][i]);
    }
    const pixels=new Uint8ClampedArray([44,68,124,255,177,150,65,255]);
    plate(pixels,2,1,art);
    palettes.push(pixels.join());
    const plan=withFinish({design:prop},art);
    const model=compile(plan.design);
    assert(model.ok);
    assert.equal(model.design.finish,art);
    assert(exportGLB(plan.design).glb.length>300);
    const draw=directInstructions('set',false,names[i],undefined,{free:true});
    assert.match(draw,[/PS1/,/Nintendo 64/,/Dreamcast/][i]);
  }
  assert.equal(new Set(palettes).size,3);
});

test('classic portraits accept new roles while creature or explicit parts briefs keep their drawing tools',()=>{
  for(const role of ['Una farera PSX','Un relojero N64','Mecánica Dreamcast','Un acomodador de cine PS1']){
    assert.equal(direction('actor',role).human,true,role);
    assert.match(directInstructions('actor',false,role),/builds/);
    assert(!direction('actor',role,null,{body:'parts'}).human);
  }
  for(const role of ['Un hongo N64','Robot PSX','Mecha Dreamcast','Lobo N64','Un centauro PS1'])
    assert(!direction('actor',role).human,role);
});

test('ordinary scene requests never include the requested subjects as worked examples',()=>{
  const a=directInstructions('set',false,'Dos bomberos hablando en el parque de bomberos, PSX');
  const b=directInstructions('set',false,'Dos buzos hablando en un acuario, PSX');
  assert.equal(a,b);
  assert.match(a,/builds/);assert.match(a,/dialogue/);assert.match(a,/anatomy/);
  assert.doesNotMatch(a,/bombero|firefighter|helmet|kiosk|Quiosco/);
  const {dialogue,...input}=stage;
  assert(!prepareDirect('set',input).args.dialogue);
  for(const brief of ['Dos personas sin hablar','Dos personas sin diálogo','Dos pasajeros que no conversan','Two workers without any dialogue']){
    assert(!prepareDirect('set',input,[],{brief}).args.dialogue,brief);
    assert.doesNotMatch(directInstructions('set',false,brief),/Start JSON with "dialogue"/);
  }
  assert(prepareDirect('set',input,[],{brief:'Dos personas conversando'}).args.dialogue);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationClip, BoxGeometry, Group, Mesh, NumberKeyframeTrack, Object3D, Vector3, VectorKeyframeTrack } from 'three';
import { makeActor } from '../src/modules/retro/actor.js';
import { livingPeople } from '../src/modules/retro/living.js';
import { livingFigures } from '../src/modules/animation/living-figures.js';
import { strideSpeed } from '../src/modules/consoles/life.js';
import { aiPreviewFrames } from '../src/modules/viewport/ai-preview-frames.js';

const palette=extra=>Object.assign(()=>null,extra);
const state=root=>{const rows=[];root.traverse(n=>rows.push([...n.position.toArray(),...n.quaternion.toArray(),...n.scale.toArray()].map(v=>+v.toFixed(9))));return rows;};

test('the people of a scene breathe for one frame and leave their rest pose untouched',()=>{
  const options={era:'ps2',pose:'stand',outfit:'jacket'},actor=makeActor(palette(options),options),set=new Group().add(makeActor(palette(options),options));
  const crowd=livingPeople(),before=state(actor);
  crowd.watch([actor,set]);assert.equal(crowd.size,2);
  crowd.prepare();crowd.prepare();
  const poses=[0,1.7,4.1].map(time=>{crowd.pose(time);const now=state(actor);crowd.rest();assert.deepEqual(state(actor),before);return now;});
  assert.notDeepEqual(poses[0],before);assert.notDeepEqual(poses[1],poses[2]);
  // The one that is being edited stays still.
  crowd.pose(1.7,who=>who===actor);assert.deepEqual(state(actor),before);crowd.rest();
});

test('hands stay on what they hold while the body breathes',()=>{
  const goal=[.2,1.12,.42],options={era:'ps2',pose:'stand',outfit:'overalls',goals:{leftHand:goal,rightHand:[-.2,1.12,.42]},attach:[]};
  const actor=makeActor(palette(options),options),crowd=livingPeople();crowd.watch([actor]);crowd.prepare();
  const near=()=>Math.min(...actor.children.map(c=>c.position.distanceTo(new Vector3(...goal))));
  const rest=near();let chest=0;const spine=actor.children[0],home=spine.position.clone();
  for(let i=0;i<12;i++){
    crowd.pose(i*.6);assert.ok(Math.abs(near()-rest)<.012,near()+' '+rest);
    chest=Math.max(chest,...actor.children.map(c=>c.quaternion.angleTo(c.quaternion.clone().identity())),spine.position.distanceTo(home));crowd.rest();
  }
  assert.ok(chest>0);
});

test('a figure that left the player keeps its clip for the picture only',()=>{
  const scene=new Group(),root=new Group(),arm=new Object3D();arm.name='ARM';root.add(arm);scene.add(root);
  const clip=new AnimationClip('idle',2,[new NumberKeyframeTrack('ARM.rotation[x]',[0,1,2],[0,1,0]),new VectorKeyframeTrack('ARM.position',[0,2],[0,1,0,0,1,0])]);
  const clips=new Map([[root,clip]]),figures=livingFigures(clips);
  assert.equal(figures.active(scene),true);
  figures.pose(.8,scene);assert.equal(arm.position.y,1);assert.ok(arm.rotation.x>0);
  figures.rest();assert.equal(arm.position.y,0);assert.ok(Math.abs(arm.rotation.x)<1e-12);
  root.removeFromParent();assert.equal(figures.active(scene),false);
  figures.pose(.8,scene);assert.equal(arm.position.y,0);figures.rest();
});

test('the steps of a clip tell how fast its character moves, in proportion to its size',()=>{
  const actor=new Group(),box=new BoxGeometry(.2,1,.2);
  for(const side of ['L','R']){const leg=new Mesh(box,undefined);leg.name='LEG_'+side+'_LOW';leg.position.set(side==='L'?.2:-.2,.5,0);actor.add(leg);}
  // Each foot goes back 1.2 units on the floor in half of the clip and returns in the air.
  const step=(side,late)=>new VectorKeyframeTrack('LEG_'+side+'_LOW.position',late?[0,.25,.5,1]:[0,.5,.75,1],late?[-.2,.5,.6,-.2,.8,0,-.2,.5,-.6,-.2,.5,.6]:[.2,.5,-.6,.2,.5,.6,.2,.8,0,.2,.5,-.6]);
  const clip=new AnimationClip('walk',1,[step('L',false),step('R',true)]),before=state(actor),speed=strideSpeed(actor,clip);
  assert.ok(Math.abs(speed-2.4)<.05,String(speed));assert.deepEqual(state(actor),before);
  actor.scale.setScalar(.5);assert.ok(Math.abs(strideSpeed(actor,clip)-1.2)<.03);
  assert.equal(strideSpeed(new Group(),clip),0);
});

test('a slow computer draws the breathing people less often',()=>{
  const still={userObjects:{children:[{}]},transformControls:{dragging:false}};
  // A quick one comes back at the next frame of the screen.
  let frames=aiPreviewFrames();const ask=(time,alive=true)=>frames.needsDraw(time,'ai',still,alive);
  assert.equal(ask(0),true);frames.drawn(4);
  assert.equal(ask(16),false);assert.equal(ask(60),false);assert.equal(ask(90),true);
  // Drawing here was short, but the picture took a quarter of a second.
  frames=aiPreviewFrames();ask(0);frames.drawn(4);
  assert.equal(ask(267),false);assert.equal(ask(1400),false);assert.equal(ask(1500),true);
  frames=aiPreviewFrames();ask(0);frames.drawn(100);
  assert.equal(ask(110),false);assert.equal(ask(500),false);assert.equal(ask(610),true);
  frames.drawn(4);assert.equal(ask(626,false),false);assert.equal(ask(2000,false),false);assert.equal(ask(2110,false),true);
});

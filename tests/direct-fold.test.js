import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compile, edit, exportGLB, sampleMotion } from '../object-api.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { movableBranches, arcDelta } from '../src/modules/objects/object-branches.js';
import { prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { availableFolds, wantsMotion, checkFoldReply } from '../src/modules/agent/direct-motion.js';
import { reviewInstructions, reviewSource, reviewText, revisedInput } from '../src/modules/agent/direct-review.js';
import { prepareJoin, linkTargets } from '../src/modules/agent/direct-join.js';

const {lamp}=JSON.parse(readFileSync(new URL('../src/data/psx/flash-assemblies.json',import.meta.url)));
const fixture=program=>{
  const plan=prepareDirect('object',program?{program}:lamp.reply);
  return {plan,source:reviewSource(plan),brief:lamp.brief,profile:'object'};
};
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00015,a+' vs '+b);
const crane=[
  'foot=box(2,.2,2)',
  'axle=sphere(.18) | top(foot)',
  'tip=sphere(.2) | at(-.8,1.3,0)',
  'lever=beam(tip,axle,.07)',
  'hub=box(.2,.24,.1) | front(tip)',
  'stripe=band(hub,.6,.77)',
  'bolts=sphere(.04) | front(hub,-.6,0) | pair()',
];

test('a folded branch follows the actual graph on a reversed beam, including marks and mirrored children',()=>{
  const base=fixture(crane);
  const immutable=structuredClone(base);
  const options=linkTargets(base).folds;
  assert.equal(options.length,1);
  const [g]=options;
  assert.equal(g.arm,'lever');
  assert.equal(g.pivot,'axle');
  assert.equal(g.axis,'z');
  assert.deepEqual(g.moving,['lever','tip','hub','stripe','bolts']);
  assert.ok(arcDelta(g,'z',30)[1]<0);
  assert.ok(arcDelta(g,'z',-30)[1]>0);
  const spec={shape:'fold',a:g.arm,b:g.pivot,angle:35,axis:'z',seconds:2.5};
  const {plan}=prepareJoin(base,spec);
  assert.deepEqual(base,immutable);
  assert.deepEqual(plan.design.parts,base.plan.design.parts);
  assert.equal(plan.design.motion.seconds,2.5);
  assert.deepEqual(compile(plan.design).joints.map(j=>j.target),g.moving);
  assert.equal(exportGLB(plan.design).stats.joints,5);
  assert.equal(sampleMotion(plan.design,{times:[0]}).pieces.length,6);
  assert.deepEqual(availableFolds(plan),[]);
  assert.deepEqual(prepareDirect('object',reviewSource(plan)).design,plan.design);
  const edited=edit(base.source,'lever | fold(2.5s,z,axle,35)');
  assert.ok(edited.ok);
  assert.deepEqual(edited.design.motion,plan.design.motion);
  for(const bad of [{a:'hub'},{b:'tip'},{angle:0},{angle:120},{axis:'x,other'},{seconds:0},
    {seconds:NaN},{from:'tip'},{reuse:'lever'},{color:'red',axis:'a'}])
    assert.throws(()=>prepareJoin(base,{...spec,...bad}));
});

test('fold refuses ground supports, ambiguous connections, closed loops, duplicate drives, and over-budget branches',()=>{
  const rod=crane.slice(0,4);
  const choice=program=>{
    const d=compile({program:program.join('\n')});
    assert.ok(d.ok,JSON.stringify(d.issues));
    return movableBranches(d.design,d.layout);
  };
  assert.deepEqual(choice([...rod,'second=rod(axle,tip,.05)']),[]);
  assert.deepEqual(choice([...rod,'strap=rod(foot,tip,.03)']),[]);
  assert.deepEqual(choice([...rod,'support=box(.4,2.6,.4) | bottom(tip)']).filter(g=>g.pivot==='axle'),[]);
  assert.deepEqual(choice([...rod.slice(0,3),'bar=rod(tip,center,axle,tip,.07)']),[]);
  assert.deepEqual(choice([...rod.slice(0,2),'balls=sphere(.2) | at(.6,1,0) | pair()','bar=rod(balls@1,axle,.07)']),[]);
  assert.deepEqual(choice([...rod,'rail=rod(1,2,3,4,5,6,.1)']).map(g=>g.arm),['lever']);
  assert.deepEqual(choice([...rod,'unit=box(.08) | front(tip) | grid(6,6,xy,.01,.01)']),[]);
  assert.deepEqual(choice([...rod,...Array.from({length:7},(_,i)=>'bit'+i+'=box(.1) | front(tip)')]),[]);
  const valid='lever | fold(2.5s,z,axle,35)';
  for(const row of ['lever | fold(2s,z,tip,35)','lever | fold(2s,z,axle,0)','lever | fold(2s,z,axle,130)',
    'lever | fold(2s,z,missing,-35)','lever | fold(2s,zz,axle,35)','lever | fold(2s,z,axle)',
    'tip | fold(2s,z,axle,35)',valid+' | carry(tip)',valid+'\n'+valid,valid+'\nfoot | spin(2s,z)'])
    assert.throws(()=>compileWorkshop([...rod,row].join('\n')),row);
  assert.throws(()=>compileWorkshop([...rod,valid,'arm2=rod(axle,tip,.05)'].join('\n')));
});

test('recorded 21-token Flash revision chooses an elbow from the graph and keeps the lower arm fixed',()=>{
  const base=fixture();
  const options=availableFolds(base.plan);
  assert.deepEqual(options.map(g=>[g.arm,g.pivot]),[['arm2','joint2'],['neck','joint3']]);
  assert.ok(wantsMotion(lamp.review.focus));
  const q=reviewText(base,lamp.review.focus,{fromLeftPct:40,fromTopPct:55,part:'joint2'},options);
  const msg=JSON.parse(q);
  assert.equal(msg.point.part,'joint2');
  assert.equal(msg.plan,undefined);
  assert.ok(!q.includes('paint(') && !q.includes('fold('));
  assert.ok(msg.connections[0].minus30[1]<0 && msg.connections[0].plus30[1]>0);
  const guide=reviewInstructions('object',base.source,true,options);
  assert.ok(guide.length+q.length<1550);
  assert.ok(guide.includes('fold('));
  assert.ok(!guide.includes('joint2'));
  assert.ok(JSON.parse(reviewText(base,'Cambiar color')).plan.program.includes('paint('));
  const {reply}=lamp.review;
  checkFoldReply(reply,options);
  const result=prepareDirect('object',revisedInput(base.source,reply,[],true));
  assert.equal(result.warnings.length,0);
  assert.deepEqual(result.design.parts,base.plan.design.parts);
  const compiled=compile(result.design);
  assert.equal(compiled.pieceCount,15);
  assert.equal(compiled.triangles,856);
  assert.deepEqual(compiled.joints.map(j=>j.target),options[0].moving);
  const motion=sampleMotion(result.design,{times:[0,2,4]});
  assert.equal(motion.pieces.length,7);
  for(const name of ['base','arm1','joint2','tag','rim','knob','joint1','rod1'])
    assert.ok(!motion.pieces.includes(name));
  const position=(t,n)=>motion.frames[t].matrices[motion.pieces.indexOf(n)].slice(12,15);
  const shade=position(0,'shade');
  assert.ok(position(1,'shade')[1]<shade[1]-.2);
  for(const [i,y] of shade.entries())near(y,position(2,'shade')[i]);
  const [branch]=options;
  for(const [i,d] of arcDelta(branch,'z',-30).entries())
    near(d,position(1,'joint3')[i]-position(0,'joint3')[i]);
  const manual=prepareJoin(base,{shape:'fold',a:'arm2',b:'joint2',axis:'z',seconds:4,angle:-30});
  assert.deepEqual(exportGLB(manual.plan.design).glb,exportGLB(result.design).glb);
});

test('a motion-only request accepts one bounded fold and no geometry or other drive',()=>{
  const options=availableFolds(fixture().plan);
  const ok='arm2 | fold(4,z,joint2,-30)';
  for (const q of ['Anímala para que suba','Animate the joint','Dale movimiento al ala','Por favor, anima la caja'])
    assert.equal(wantsMotion(q),true);
  for (const q of ['Mueve el botón','Animal rojo','No la animes','Animated style',''])
    assert.equal(wantsMotion(q),false);
  for (const row of ['base | spin(5s,x)','arm2 | fold(3s,z,pin,36)','joint2 | fold(3s,z,arm2,36)',
    'arm2 | fold(20s,z,joint2,45)','arm2 | fold(2s,a,joint2,36)','arm2 | fold(2s,z,joint2,100)',
    ok+' | move(0,1,0)',ok+'\nbase | paint(red)',ok+' // ignored'])
    assert.throws(()=>checkFoldReply({edits:[row]},options));
  for (const bad of [null,{},{program:ok},{edits:[ok,ok]},{edits:[ok],remove:[]},{edits:['base | spin(5s,x)','joint2 | hinge(5s,x,pin,36)']}])
    assert.throws(()=>checkFoldReply(bad,options));
});

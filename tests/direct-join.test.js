import { gripSuggestion } from '../src/modules/agent/direct-grip.js';
import { createLatheGeometry } from '../src/modules/viewport/custom-geometries.js';
import { compileObject } from '../src/modules/objects/object-design.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparisonFrame } from '../src/modules/viewport/scene-review.js';
import { PerspectiveCamera,Vector3 } from 'three';
import { capabilities,compile,exportGLB,sampleMotion } from '../object-api.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { buildObject,disposeObject } from '../src/modules/objects/object-review.js';
import { prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { withFinish } from '../src/modules/agent/direct-appearance.js';
import { focusPicker } from '../src/modules/agent/direct-focus.js';
import { joinable,linkTargets,prepareJoin } from '../src/modules/agent/direct-join.js';
import { reviewSource,revisedInput,reviewText } from '../src/modules/agent/direct-review.js';
import { reconnectReview } from '../src/modules/agent/direct-remount.js';
import { supportChoices } from '../src/modules/agent/direct-support.js';

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-4,x+' vs '+y);
const root=['post=sphere(.25) | at(-1,0,0) | pair()','lamp=bevel(.38,.5,.3) | at(.8,2,0) | rotate(0,0,30)'];
const setup=(program,profile='object')=>{
  const plan=prepareDirect(profile,{name:'Stage',program});
  return {profile,plan,source:reviewSource(plan)};
};

test('short links use the closest copy or the specified one, with real local ends after rotation',()=>{
  const make=command=>setup(['bar='+command,...root]).plan;
  const nearest=make('rod(post,lamp,.04)');
  const result=compile(nearest.design);
  assert.ok(result.ok);
  assert.deepEqual(result.layout.find(p=>p.name==='bar').center,[.9,1,0]);
  assert.deepEqual(nearest.design.parts.at(-1).from,{to:'post',face:'center'});
  assert.deepEqual(capabilities().parameters.rod.face.slice(-3),['center','base','tip']);
  for (const [end,sign] of [['base',-1],['tip',1]]) {
    const plan=make('beam(post@1,center,lamp,'+end+',.07)');
    const r=compile(plan.design);
    assert.ok(r.ok);
    const [x,y,z]=r.layout.find(p=>p.name==='bar').center;
    near(2*x+1,.8-sign*.125);
    near(2*y,2+sign*Math.cos(Math.PI/6)*.25);
    near(z,0);
    assert.equal(r.design.parts.at(-1).from.copy,1);
    const reopened=JSON.parse(JSON.stringify(r.design));
    assert.deepEqual(compile(reopened).layout,r.layout);
    assert.ok(exportGLB(reopened).ok);
    reopened.parts.find(p=>p.name==='lamp').at[1]+=1;
    near(compile(reopened).layout.find(p=>p.name==='bar').center[1],y+.5);
  }
  assert.equal(compileWorkshop('a=bevel(.4)\nb=box(.2) | top(a)\nc=rod(a,top,b,top,.06)').parts[2].from.face,'top');
});

test('references stay narrow, cannot create a cycle and only correct the part name before a copy index',()=>{
  for (const bad of ['rod(post@0,lamp,.05)','rod(post@3,lamp,.05)','rod(post@x,lamp,.05)',
    'rod(post@1,loop,.01)','rod(post,unknown,.1)','rod(post,bad,lamp,center,.1)',
    'rod(post,post@1,0)','rod(post,post@3,.07)','rod(post,post@1,-1)','rod(0,0,0,1,2,3,post@1)',
    'sphere(.1) | tip(lamp@1)','sphere(.1) | attach(post,center)']) {
    assert.throws(()=>setup([...root,'loop='+bad]),bad);
  }
  const input={program:[...root,'bar=beam(pots@2,center,lamp,base,.04)']};
  let error;
  try { prepareDirect('object',input); } catch (issue) { error=issue; }
  const {choices}=supportChoices(input,error);
  assert.deepEqual(choices.map(c=>c.to),['post']);
  assert.ok(choices[0].input.program.endsWith('bar=beam(post@2,center,lamp,base,.04)'));
  assert.equal(prepareDirect('object',choices[0].input).design.parts.at(-1).from.copy,2);
  const design=structuredClone(setup([...root,'bar=rod(post,lamp,.02)']).plan.design);
  design.parts.at(-1).to.align=[.5,0];
  assert.equal(compile(design).ok,false);
});

test('a frozen local picker resolves each reflected copy and projects the same endpoints used by the compiler',()=>{
  const base=setup(root);
  const group=buildObject(base.plan.design);
  try {
    const camera=new PerspectiveCamera(38,1,.1,100);
    camera.position.set(0,1,7);
    camera.lookAt(0,1,0);
    camera.updateMatrixWorld(true);
    group.updateMatrixWorld(true);
    const pick=focusPicker(camera,group,true);
    const points=group.children.map(c=>{
      const v=c.getWorldPosition(new Vector3()).project(camera);
      return [(v.x+1)/2,(1-v.y)/2];
    });
    const wanted=['post@1','post@2','lamp'];
    assert.deepEqual(points.map(p=>pick(...p)),wanted);
    camera.position.x=9;
    camera.updateMatrixWorld(true);
    group.position.y=19;
    group.updateMatrixWorld(true);
    for(const [i,name] of wanted.entries()) {
      const [x,y]=pick.project(name);
      near(x,points[i][0]);
      near(y,points[i][1]);
    }
    const tip=pick.project('lamp','tip'), end=pick.project('lamp','base');
    assert.ok(tip[0]<end[0] && tip[1]<end[1]);
    assert.equal(pick.project('post@3'),undefined);
  } finally { disposeObject(group); }
});

test('local joins validate the entire result, honor copy choice and leave the original intact',()=>{
  const base=setup([...root,'union1=box(.12) | bottom(lamp)']);
  const original=structuredClone(base);
  const spec={a:'post@2',b:'lamp',width:.09,color:'#207fab'};
  assert.ok(joinable(base));
  assert.deepEqual([...linkTargets(base).targets.keys()],['post@1','post@2','lamp','union1']);
  const {plan,edits}=prepareJoin(base,spec);
  assert.match(plan.program,/union2=rod\(post@2,lamp,0.09\) \| paint\(#207FAB\)/);
  assert.ok(edits[0].includes('union2'));
  assert.deepEqual(prepareDirect('object',reviewSource(plan)).design,plan.design);
  assert.deepEqual(base,original);
  for (const invalid of [{width:Infinity},{width:0},{a:'post@3'},{from:'end'},{b:'post@2'},
    {shape:'other'},{reuse:'lamp'},{color:'#fff) | move(1,2,3)'}])
    assert.throws(()=>prepareJoin(base,{...spec,...invalid}));
  assert.equal(joinable(null),false);
  assert.equal(joinable({plan:base.plan,source:{program:'module A\nx=box(.1)\nend\nbody=A()'}}),false);
  assert.deepEqual(base,original);
});

test('a rod made from coordinates can be retargeted to a hand without losing a piece, paint or width',()=>{
  const {frog}=JSON.parse(readFileSync(new URL('../src/data/psx/flash-assemblies.json',import.meta.url)));
  const before=prepareDirect('actor',frog.reply);
  const reply=prepareDirect('actor',revisedInput(reviewSource(before),frog.review.reply,[],true));
  const plan=reconnectReview(before,reply);
  const base={profile:'actor',source:reviewSource(plan),plan};
  const fixed=prepareJoin(base,{a:'hand',b:'leaf',to:'base',reuse:'stalk'}).plan;
  const stalk=fixed.design.parts.find(p=>p.name==='stalk');
  assert.equal(stalk.from.to,'hand');
  assert.equal(stalk.to.to,'leaf');
  assert.equal(stalk.to.face,'base');
  assert.equal(stalk.color,'#4C7A28');
  assert.equal(stalk.width,.07);
  assert.equal(fixed.design.parts.length,base.plan.design.parts.length);
  assert.equal(fixed.unattached,undefined);
  assert.match(fixed.program,/stalk=rod\(hand,center,leaf,base,0.07\) \| paint\(#4C7A28\)\n/);
  assert.deepEqual(prepareDirect('actor',reviewSource(fixed)).design,fixed.design);
  assert.ok(exportGLB(fixed.design).ok);
  assert.equal(exportGLB(fixed.design).stats.pieces,exportGLB(base.plan.design).stats.pieces);
  assert.throws(()=>prepareJoin(base,{a:'stalk',b:'hand',reuse:'stalk'}));
  const linked=setup(['cap=box(.3)','shaft=rod(0,0,0,1,1,1,.05)','bulb=sphere(.2) | tip(shaft)']);
  assert.throws(()=>prepareJoin(linked,{a:'cap',b:'bulb',reuse:'shaft'}),/depende/);
});

test('only a measured near miss on a solid front is brought back to the surface',()=>{
  const lines=[
    'base=sphere(.5,.36,.56)',
    'line=stroke(base,.028,.3,-.02,.86,-.12,.95,-.2) | pair() | paint(#F1E3D2)',
  ];
  assert.throws(()=>compileWorkshop(lines.join('\n')),/No surface/);
  const edits=[];
  const p=prepareDirect('actor',{program:lines},edits);
  assert.equal(edits.length,1);
  assert.match(edits[0],/contorno/);
  assert.deepEqual(p.design.parts[1].points.slice(0,2),[[.3,-.02],[.86,-.12]]);
  assert.ok(p.design.parts[1].points[2][0]<.95);
  assert.deepEqual(prepareDirect('actor',reviewSource(p)).design,p.design);
  for (const bad of ['p=spot(base,.99,.99,.12,.12)','p=spot(base,1.08,.1,.2,.2)',
    'p=stroke(base,.028,.3,-.02,.86,-.12,.95,-.9)']) assert.throws(()=>setup([lines[0],bad]));
  assert.throws(()=>setup(['ring1=ring(1,1,.2)','dot=spot(ring1,0,0,.2,.2)']));
});

test('paired end caps work on paired parents and an explicit copy always wins',()=>{
  const body=['body=box(1)','arm=cylinder(.12,.6,.12) | at(-.5,0,0) | pair()'];
  const hand='hand=sphere(.2) | tip(arm,bottom)';
  const {plan}=setup([...body,hand,'dial=box(.1) | around(body,7,0)']);
  assert.equal(plan.design.parts[2].mirror,'x');
  assert.equal(plan.design.parts[2].attach.copy,1);
  assert.equal(plan.design.parts[3].radial.axis,'z');
  const chosen=setup([...body,hand+' | copy(2)']).plan.design.parts[2];
  assert.equal(chosen.mirror,undefined);
  assert.equal(chosen.attach.copy,2);
  assert.throws(()=>setup([...body,hand,'dial=box(.1) | around(body,7,2)']));
});

test('small symmetrical clearances can be closed at once without disturbing other parts or deliberate gaps',()=>{
  const base='housing=bevel(.74,.8,.58) | at(0,.1,0)';
  const make=x=>setup([base,'pod=cylinder(.15,.55,.15) | at('+x+',0,0) | pair()',
    'end=sphere(.18) | tip(pod,bottom) | pair()']);
  const p=make(-.46).plan;
  assert.ok(p.original);
  assert.equal(p.original.parts[1].at[0],-.46);
  assert.deepEqual(p.original.parts[0],p.design.parts[0]);
  assert.ok(p.design.parts[1].at[0]>-.46 && p.design.parts[1].at[0]>=-.446);
  assert.equal(p.warnings.length,0);
  assert.equal(p.unattached,undefined);
  assert.deepEqual(prepareDirect('object',reviewSource(p)).design,p.design);
  for (const x of [-.51,-.89]) assert.equal(make(x).plan.design.parts[1].at[0],x);
  const gap=setup([base,'pod=cylinder(.15,.55,.15) | right(housing) | gap(.02) | pair()']).plan;
  assert.equal(gap.design.parts[1].attach.gap,.02);
  assert.equal(gap.design.parts[1].at,undefined);
});

test('a series can revolve about a different hub through the same local or compact review action',()=>{
  const base=setup(['pole=cylinder(.12,1.8,.12) | rotate(0,0,20)',
    'wing=bevel(.14,.46,.12) | around(pole,6,z) | paint(#F8BC4B)',
    'cap=sphere(.28) | tip(pole,top)']);
  const {groups,tips}=linkTargets(base);
  assert.deepEqual([...groups.keys()],['wing']);
  assert.deepEqual(tips,[{name:'wing',center:'pole',target:'cap',end:'top',edit:'wing | around(cap)'}]);
  const {centerOptions:[option]}=JSON.parse(reviewText(base,''));
  assert.equal(option.edit,tips[0].edit);
  const local=prepareJoin(base,{shape:'around',a:'wing@3',b:'cap'});
  assert.match(local.plan.program,/around\(cap,6,z\) \| paint\(#F8BC4B\)/);
  assert.equal(local.plan.warnings.length,0);
  const patch=prepareDirect('object',revisedInput(base.source,{edits:[option.edit]}));
  assert.deepEqual(patch.design,local.plan.design);
  assert.deepEqual(prepareDirect('object',reviewSource(patch)).design,patch.design);
  assert.ok(exportGLB(patch.design).ok);
  assert.match(base.plan.program,/around\(pole,6,z\)/);
  for (const [a,b] of [['wing@1','pole'],['wing@1','wing@2'],['pole','cap']])
    assert.throws(()=>prepareJoin(base,{a,b,shape:'around'}));
  assert.throws(()=>revisedInput(base.source,{edits:['pole | around(cap)']}));
  const special=setup(['shaft=cylinder(.1,2,.1)','ring1=box(.2) | around(shaft,4,z) | gap(.03)']);
  assert.equal(linkTargets(special).groups.size,0);
  assert.equal(JSON.parse(reviewText(special,'')).centerOptions,undefined);
  assert.throws(()=>revisedInput(special.source,{edits:['ring1 | around(shaft)']}));
});

test('a single specified connector end leaves the other at center only when unambiguous',()=>{
  const base=['disk=sphere(.25)','pin=box(.2) | at(.8,2,0)'];
  for (const [command,canonical] of [['rod(disk,pin,base,.05)','rod(disk,center,pin,base,.05)'],
    ['beam(pin,tip,disk,.03)','beam(pin,tip,disk,center,.03)'],
    ['rod(pin,center,disk,.1)','rod(pin,center,disk,center,.1)']]) {
    const corrections=[];
    const plan=prepareDirect('actor',{program:[...base,'bridge='+command]},corrections);
    assert.ok(corrections.some(entry=>entry.includes(command+' → '+canonical)));
    assert.deepEqual(plan.design,prepareDirect('actor',{program:[...base,'bridge='+canonical]}).design);
  }
  for (const bad of ['rod(disk,tip,base,.05)','rod(disk,foo,pin,.04)','beam(disk,tip,missing,.05)'])
    assert.throws(()=>setup([...base,'tip=box(.1)','base=box(.1)','bridge='+bad]));
});

test('a visual revision of the recorded Flash assembly preserves the proposed pose after two tiny measured contacts',()=>{
  const {mouse}=JSON.parse(readFileSync(new URL('../src/data/psx/flash-assemblies.json',import.meta.url)));
  const base=prepareDirect(mouse.profile,mouse.reply);
  const source=reviewSource(base);
  assert.equal(base.warnings.length,0);
  assert.equal(linkTargets({profile:mouse.profile,plan:base,source}).tips[0].edit,mouse.review.reply.edits[3]);
  const input=revisedInput(source,mouse.review.reply,[],true), edits=[];
  const raw=prepareDirect(mouse.profile,input,edits);
  assert.deepEqual(raw.unattached,{meshes:15,groups:2});
  const result=reconnectReview(base,raw,edits);
  assert.equal(result.unattached,undefined);
  assert.equal(result.warnings.length,0);
  assert.ok(edits.some(s=>s.includes('ambas copias')));
  const find=(plan,id)=>plan.design.parts.find(p=>p.name===id);
  const before=find(raw,'hand').at, after=find(result,'hand').at;
  const distance=Math.hypot(...after.map((x,i)=>x-before[i]));
  assert.ok(distance>.002 && distance<.003);
  assert.equal(find(result,'petal').radial.pivot,'core');
  assert.equal(find(result,'grip').to.face,'base');
  assert.deepEqual(find(result,'stem'),find(raw,'stem'));
  assert.equal(result.design.parts.length,base.design.parts.length);
  const model=compile(result.design);
  assert.equal(model.pieceCount,43);
  assert.equal(model.triangles,2520);
  assert.ok(exportGLB(result.design).ok);
  assert.deepEqual(prepareDirect('actor',reviewSource(result)).design,result.design);
  assert.equal(find(base,'petal').radial.pivot,'stem');
  assert.equal(find(base,'hand').attach.to,'arm');
  const moved=prepareDirect('actor',{...input,program:input.program.replace('-.41,-.6,.2','-.41,-.6,.38')});
  assert.equal(reconnectReview(base,moved),moved);
  assert.equal(reconnectReview(raw,raw),raw);
});

test('common plaque alias is normalized only on simple text signs',()=>{
  const p=setup(['tag=box(.2,.1,.04) | print(plate,ABC)']);
  assert.deepEqual(p.plan.design.parts[0].print,{pattern:'sign',text:'ABC'});
  assert.throws(()=>setup(['tag=box(.2,.1,.04) | print(unknown,ABC)']));
});

test('a taller result and its original share the same new view while an intentional zoom stays put',()=>{
  const camera=new PerspectiveCamera(35,1.3,.02,4000);
  camera.position.set(1,1,6);
  camera.lookAt(0,1,0);
  camera.updateMatrixWorld(true);
  const view={position:camera.position.toArray(),target:[0,1,0],fov:35};
  const before=setup(['body=box(1,2,1)']).plan.bounds;
  const after=setup(['body=box(1,2,1)','mast=box(.2,2,.2) | top(body)']).plan.bounds;
  const clone=structuredClone(view);
  assert.equal(comparisonFrame(camera,view,before,before),undefined);
  assert.equal(comparisonFrame(camera,view,after,before),undefined);
  const {pose,shot}=comparisonFrame(camera,view,before,after);
  assert.deepEqual(view,clone);
  assert.deepEqual(camera.position.toArray(),view.position);
  assert.equal(pose.fov,view.fov);
  near(shot.getWorldDirection(new Vector3()).distanceTo(camera.getWorldDirection(new Vector3())),0);
  for (const {min,max} of [before,after]) for (const x of [min[0],max[0]])
    for (const y of [min[1],max[1]]) for (const z of [min[2],max[2]]) {
      const point=new Vector3(x,y,z).project(shot);
      assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y))<1);
    }
});

test('a connector socket must be a named direct mount, never a guess about an unrelated part or face',()=>{
  const ready=['base=bevel(.72,.19,.4)','screw=sphere(.13) | top(base,.8,0)','head=sphere(.2) | at(-1,1,0)'];
  const {plan}=setup(['wire=rod(base,screw,head,center,.04)',...ready]);
  assert.match(plan.program,/rod\(screw,center,head,center,.04\)/);
  assert.equal(plan.warnings.length,0);
  assert.throws(()=>setup([...ready,'wire=rod(head,screw,base,center,.04)']));
  assert.throws(()=>setup([...ready,'wire=rod(base,pin,head,center,.04)']));
  assert.throws(()=>setup([...ready,'knob=box(.08) | front(base) | pair()','wire=beam(base,knob,head,center,.04)']));
});

test('closed profiles seal the rims with outward planar triangles, preserving old lathe data and explicit openings',()=>{
  const base='foot=profile(1.45,.3,.85,.82,1,.75)';
  const open='foot=lathe(1.45,.3,.85,.82,0,1,.5,.75,1)';
  const recipe=compileWorkshop(base);
  const a=compile(recipe),b=compile(compileWorkshop(open));
  assert.equal(a.triangles,b.triangles+12);
  assert.deepEqual(a.bounds,b.bounds);
  assert.equal(compile(compileWorkshop(base+' | open(top)')).triangles,b.triangles+6);
  assert.equal(compile(compileWorkshop(base+' | open(both)')).triangles,b.triangles);
  assert.equal(compile(compileWorkshop(open+' | cap(both)')).triangles,a.triangles);
  assert.equal(compile(compileWorkshop('a=profile(1,1,1,0,1,0)')).triangles,16);
  assert.throws(()=>compileWorkshop('a=profile(1,1,1,0,1,0) | open(top)'));
  assert.throws(()=>compileWorkshop('a=box(1) | cap(top)'));
  assert.equal(compile({name:'No',parts:[{name:'a',shape:'box',size:[1,1,1],capTop:true}]}).ok,false);
  const model=compileObject(recipe);
  const geometry=createLatheGeometry(model.pieces[0].geometry.params);
  assert.equal(geometry.attributes.position.count,24);
  const edges=new Map(), caps=[0,0];
  for (let i=0;i<geometry.index.count;i+=3) {
    const idx=[0,1,2].map(j=>geometry.index.getX(i+j));
    const [a,b,c]=idx.map(n=>new Vector3().fromBufferAttribute(geometry.attributes.position,n));
    const normal=b.sub(a).cross(c.sub(a));
    assert.ok(normal.length()>1e-8);
    if (!normal.x && !normal.z) {
      assert.ok(normal.y*a.y>0);
      caps[+(normal.y>0)]++;
    }
    for (let j=0;j<3;j++) {
      const key=[idx[j],idx[(j+1)%3]].sort().join(':');
      edges.set(key,1+(edges.get(key)??0));
    }
  }
  assert.deepEqual(caps,[6,6]);
  assert.ok([...edges.values()].every(n=>n===2));
  geometry.dispose();
  assert.ok(exportGLB(JSON.parse(JSON.stringify(a.design))).ok);
  assert.equal(compile(a.design).triangles,a.triangles);
});

test('the articulated prop from Flash uses real pivots with named endpoints and a closed blue base',()=>{
  const {lamp}=JSON.parse(readFileSync(new URL('../src/data/psx/flash-assemblies.json',import.meta.url)));
  const edits=[],plan=prepareDirect('object',lamp.reply,edits);
  assert.equal(plan.warnings.length,0);
  assert.ok(edits.some(s=>s.includes('rod(knob,center,joint1,center,.09)')));
  const {pieces,triangles,layout}=compile(plan.design);
  assert.equal(pieces.length,15);
  assert.equal(triangles,856);
  assert.equal(plan.design.parts[0].capTop,true);
  const position=id=>layout.find(row=>row.name===id).center;
  for (const [rod,a,b] of [['arm1','joint1','joint2'],['arm2','joint2','joint3']])
    for (let i=0;i<3;i++) near(position(rod)[i],(position(a)[i]+position(b)[i])/2);
  assert.ok(exportGLB(plan.design).ok);
  assert.deepEqual(prepareDirect('object',reviewSource(plan)).design,plan.design);
});

test('a named group turns rigidly around a stationary joint in a local edit, Node and the exported GLB',()=>{
  const {lamp}=JSON.parse(readFileSync(new URL('../src/data/psx/flash-assemblies.json',import.meta.url)));
  const base=prepareDirect('object',lamp.reply);
  const patch={edits:['arm2 | hinge(3s,z,joint2,-40) | carry(joint3,neck,shade,trim,bulb,glow)']};
  const source=revisedInput(reviewSource(base),patch,[],true);
  const plan=prepareDirect('object',source);
  const {joints,layout,triangles}=compile(plan.design);
  assert.equal(base.design.motion,undefined);
  assert.equal(triangles,856);
  assert.equal(plan.warnings.length,0);
  assert.deepEqual(joints.map(d=>d.target),['arm2','joint3','neck','shade','trim','bulb','glow']);
  const elbow=layout.find(row=>row.name==='joint2').worldCenter;
  for (const drive of joints) {
    assert.equal(drive.axis,'z');
    assert.equal(drive.travel,-40);
    assert.equal(drive.seconds,3);
    drive.pivot.forEach((v,i)=>near(v,elbow[i]));
  }
  const times=Array.from({length:33},(_,i)=>3*i/32);
  const frames=sampleMotion(plan.design,{times});
  assert.equal(frames.pieces.length,7);
  const p=m=>new Vector3().fromArray(m,12);
  const rest=frames.frames[0].matrices.map(p);
  const pivot=new Vector3().fromArray(elbow);
  assert.deepEqual([...frames.pieces].sort(),joints.map(j=>j.target).sort());
  const z=new Vector3(0,0,1);
  for (const {matrices,time} of frames.frames) {
    const current=matrices.map(p);
    const angle=-40*Math.PI/180*(1-Math.cos(2*Math.PI*time/3))/2;
    for (const [i,v] of current.entries()) {
      const expected=rest[i].clone().sub(pivot).applyAxisAngle(z,angle).add(pivot);
      near(v.distanceTo(expected),0);
      near(v.distanceTo(pivot),rest[i].distanceTo(pivot));
      near(v.distanceTo(current[0]),rest[i].distanceTo(rest[0]));
    }
  }
  const shade=frames.pieces.indexOf('shade');
  assert.ok(p(frames.frames[16].matrices[shade]).distanceTo(rest[shade])>.55);
  const exported=exportGLB(source);
  assert.equal(exported.stats.animations,1);
  assert.equal(exported.stats.joints,7);
  assert.deepEqual(exported.glb,exportGLB(JSON.parse(JSON.stringify(plan.design))).glb);
});

test('carry enforces explicit, fixed pivots, unique targets, movement limits and a shared clock',()=>{
  const setup='pin=sphere(.2)\narm=box(.2,1,.2) | top(pin)\ntip=sphere(.23) | top(arm)\n';
  const base=setup+'handle=box(.2) | left(pin) | spin(2s,x)\n';
  const a=compileWorkshop(base+'arm | swing(3s,y,pin,18) | carry(tip)');
  const b=compileWorkshop(base+'arm | swing(3s,y,pin,18)\ntip | swing(3s,y,pin,18)');
  assert.deepEqual(a,b);
  assert.equal(a.motion.seconds,6);
  assert.deepEqual(a.motion.followers.map(d=>d.cycles),[2,2]);
  const turn='hinge(3s,z,pin,-40) | ';
  for(const bad of ['carry(tip)','hinge(3s,z) | carry(tip)','spin(4s,x,self) | carry(tip)',
    'spin(4s,z,each) | carry(tip)','hinge(3s,z,edge_left) | carry(tip)',
    'hinge(3s,z,arm) | carry(tip)','orbit(3s,y,pin) | carry(tip)','lift(3s,y) | carry(tip)',
    turn+'carry(arm)',turn+'carry(pin)',turn+'carry(tip,tip)',turn+'carry(bogus)',
    turn+'carry(tip,handle)',turn+'paint(#66dd44) | carry(tip)',turn+'carry()',turn+'carry(3)',
    turn+'carry(a,b,c,d,e,f,g,h)']) assert.throws(()=>compileWorkshop(base+'arm | '+bad),bad);
});

test('a grip is only suggested for one loose prop and a clear nearest hand, with no silent move',()=>{
  const {frog}=JSON.parse(readFileSync(new URL('../src/data/psx/flash-assemblies.json',import.meta.url)));
  const base=setup(frog.reply.program,'actor');
  const start=structuredClone(base);
  const offer=gripSuggestion(base,linkTargets(base));
  assert.deepEqual([offer.hand,offer.prop,offer.reuse,offer.to],['hand','leaf','stalk','base']);
  assert.deepEqual(base,start);
  const {plan}=prepareJoin(base,offer);
  assert.equal(plan.unattached,undefined);
  assert.equal(compile(plan.design).pieceCount,compile(base.plan.design).pieceCount);
  assert.deepEqual(plan.warnings,[]);
  for(const candidate of [setup(plan.program,'actor'),setup(base.plan.program,'object'),
    setup(base.plan.program.replaceAll('hand','joint'),'actor'),
    setup(base.plan.program.replace('handR=sphere(.19,.16,.17) | tip(armR)','handR=sphere(.19,.16,.17) | tip(arm)'),'actor')])
    assert.equal(gripSuggestion(candidate,linkTargets(candidate)),undefined);
});

test('a contact is an explicit reversible edit, with an independent measurement for each tilted mirror',()=>{
  const data=JSON.parse(readFileSync(new URL('../src/data/benchmark/rv-01-followups.json',import.meta.url),'utf8'));
  const original=JSON.parse(data.samples.mantarraya.content);
  const base=setup(original.program);
  const frozen=structuredClone(base);
  const {contacts}=linkTargets(base);
  const contact=contacts.get('fin');
  assert.equal(contact.declared,.03);
  assert.ok(contact.measured>.045 && contact.measured<.046);
  assert.equal(contact.shifts.length,2);
  assert.equal(contact.b,'body');
  assert.equal(contact.a,'fin@1');
  near(contact.shifts[0][0],-contact.shifts[1][0]);
  near(contact.shifts[0][1],contact.shifts[1][1]);
  const dropped=setup(base.source.program.replace(' | gap(.03)',''));
  assert.ok(dropped.plan.warnings.some(w=>w.part==='fin' && w.code==='DISCONNECTED'));
  const spec={a:'fin@2',b:'body',shape:'contact'};
  const {plan,edits}=prepareJoin(base,spec);
  assert.equal(plan.warnings.length,0);
  assert.match(edits[0],/Contacto local/);
  assert.match(plan.program,/fin=.*pair\(\) \| move\(/);
  assert.equal(plan.design.parts.find(p=>p.name==='hub').attach.gap,.03);
  assert.equal(plan.design.parts.find(p=>p.name==='fin').attach.gap,undefined);
  assert.deepEqual(plan.design.motion,base.plan.design.motion);
  const prior=compile(base.plan.design),now=compile(plan.design);
  assert.equal(now.pieceCount,prior.pieceCount);
  assert.deepEqual(now.origin,prior.origin);
  for(const [i,p] of now.layout.entries()) {
    if(p.name!=='fin')assert.deepEqual(p.worldCenter,prior.layout[i].worldCenter);
    else for(const [j,point] of p.centers.entries())
      near(Math.hypot(...point.map((v,k)=>v-prior.layout[i].centers[j][k])),contact.measured);
  }
  assert.ok(exportGLB(JSON.parse(JSON.stringify(plan.design))).ok);
  assert.deepEqual(prepareDirect('object',reviewSource(plan)).design,plan.design);
  const updated={profile:'object',plan,source:reviewSource(plan)};
  assert.deepEqual([...linkTargets(updated).contacts.keys()],['hub']);
  assert.throws(()=>prepareJoin(updated,spec));
  const next=prepareJoin(updated,{shape:'contact',a:'hub',b:'glassTop'}).plan;
  assert.equal(next.program.match(/origin\(/g)?.length,1);
  assert.deepEqual(next.design.parts.find(p=>p.name==='fin'),plan.design.parts.find(p=>p.name==='fin'));
  assert.ok(!next.program.includes('gap('));
  assert.deepEqual(base,frozen);
});

test('a contact measures and reapplies the displayed mesh when a console finish was chosen locally',()=>{
  const data=JSON.parse(readFileSync(new URL('../src/data/benchmark/rv-01-followups.json',import.meta.url),'utf8'));
  const original=JSON.parse(data.samples.mantarraya.content);
  const raw=setup(original.program);
  for(const [finish,expected] of [['psx',.0456567],['ps2plus',.0409374],['ps3',.0414638]]) {
    const base={...raw,plan:withFinish(raw.plan,finish)};
    assert.doesNotMatch(base.source.program,/finish\(/);
    const contact=linkTargets(base).contacts.get('fin');
    near(contact.measured,expected);
    const {plan}=prepareJoin(base,{shape:'contact',a:'fin@1',b:'body'});
    assert.equal(plan.design.finish,finish);
    assert.deepEqual(plan.warnings,[]);
    const prior=compile(base.plan.design),output=compile(plan.design);
    assert.equal(output.pieceCount,prior.pieceCount);
    for(const [i,p] of output.layout.entries()){
      if(p.name!=='fin')assert.deepEqual(p.centers,prior.layout[i].centers);
      else for(const [j,point] of p.centers.entries())
        near(Math.hypot(...point.map((v,k)=>v-prior.layout[i].centers[j][k])),expected);
    }
    assert.deepEqual(prepareDirect('object',reviewSource(plan)).design,plan.design);
  }
  assert.equal(raw.plan.design.finish,undefined);
});

test('user-selected contact honors every face, rejects unrelated supports and leaves the parent fixed',()=>{
  for(const face of ['front','back','left','right','bottom','top']) {
    const base=setup(['housing=box(1,.94,.76) | at(-1,1,.6)',
      'dial=box(.2,.2,.1) | '+face+'(housing) | gap(.03) | paint(#FDEF93)']);
    const spec={shape:'contact',a:'dial',b:'housing'};
    const current=linkTargets(base).contacts.get('dial');
    near(current.measured,.03);
    const {plan}=prepareJoin(base,spec);
    assert.equal(plan.design.parts[1].attach.face,face);
    assert.equal(plan.design.parts[1].attach.gap,undefined);
    assert.deepEqual(compile(plan.design).layout[0].worldCenter,compile(base.plan.design).layout[0].worldCenter);
    assert.deepEqual(prepareDirect('object',reviewSource(plan)).design,plan.design);
    assert.throws(()=>prepareJoin(base,{...spec,from:'tip'}));
  }
  const lines=['frame=box(1)','tag=box(.3) | top(frame) | gap(.015)'];
  const branch=setup([...lines,'screw=sphere(.12) | front(tag)']);
  assert.equal(linkTargets(branch).contacts.size,0);
  const moving=setup([lines[0],lines[1]+' | spin(4s,y)']);
  assert.equal(linkTargets(moving).contacts.size,0);
  const two=setup([...lines,'clip=sphere(.2) | front(frame)']);
  assert.throws(()=>prepareJoin(two,{shape:'contact',a:'tag',b:'clip'}));
  assert.equal(linkTargets(setup([lines[0],'pin=box(.1) | at(3,0,0)'])).contacts.size,0);
});

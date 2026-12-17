import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, MeshBasicMaterial, BoxGeometry, Box3, Vector3 } from 'three';
import { directShot } from '../src/modules/retro/shot-director.js';
import { collectSurfaces, shotMeter } from '../src/modules/retro/shot-meter.js';
import { readFileSync } from 'node:fs';
import { readDirectJSON } from '../src/modules/agent/direct-json.js';
import { heroRow } from '../src/modules/retro/hero.js';
import { createSet } from '../src/modules/retro/set.js';
import { makeProp } from '../src/modules/retro/props.js';
import { bankFor } from '../src/modules/retro/shore-fit.js';
import { resolveSet } from '../src/modules/retro/layout.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { sceneChoices, prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { initialFinish, withFinish } from '../src/modules/agent/direct-appearance.js';

test('a camera request for one hull keeps the attached mast and sail inside the frame',()=>{
  const rows=new Map(),groups=[];
  const block=(spec,x,y,z,w,h,d)=>{
    const mesh=new Mesh(new BoxGeometry(w,h,d),new MeshBasicMaterial());
    mesh.position.set(x,y,z);
    groups.push(mesh);
    rows.set(mesh,spec);
    return mesh;
  };
  const hull=block({kind:'loft'},0,1.3,0,2.4,.74,2.1);
  block({kind:'pole',height:3},0,3.12,0,.1,3,.1);
  block({kind:'cloth'},.4,3.71,.075,1.6,1.33,.12);
  block({kind:'box',repeat:3},1.6,3.46,.06,2,.19,.3);
  block({kind:'cabin'},-2.8,1.7,-1.8,4,3.3,4);
  block({kind:'box'},0,.874,0,3.28,.131,3.28);
  block({kind:'cone'},8,3,-4,1.5,2,2);
  const original={position:[2,2.3,4],target:[0,1.4,0],fov:43};
  const before=groups.map(m=>m.position.toArray());
  for(const ratio of [.72,1.38]) {
    const {report,camera}=directShot(groups,hull,null,original,ratio,rows);
    assert.equal(report.subjectParts,3);
    const picture=shotMeter(collectSurfaces(groups),camera,ratio);
    for(const {screen:[l,t,r,b],behind} of picture.marks.slice(0,3)) {
      assert.ok(l>=0 && r<=1 && t>=0 && b<=1 && !behind);
    }
    assert.deepEqual(groups.map(m=>m.position.toArray()),before);
  }
  rows.get(hull).group='whole';
  assert.equal(directShot(groups,hull,null,original,1,rows).report.subjectParts,undefined);
  for(const g of groups){g.geometry.dispose();g.material.dispose();}
});

test('exterior props honor their declared size before yaw and uniform scale',()=>{
  const map=Object.assign(()=>null,{era:'ps1',createMaterial:()=>new MeshBasicMaterial()});
  for(const kind of ['cabin','pine','birch','kiosk']) {
    const group=makeProp(map,{kind,x:2,y:3,z:-7,yaw:90,scale:.5,size:[2,4,3]},()=>.5,false);
    const bounds=new Box3().setFromObject(group,true);
    const size=bounds.getSize(new Vector3());
    assert.ok(size.distanceTo(new Vector3(1.5,2,1))<.00001);
    assert.ok(Math.abs(bounds.min.y-3)<.03);
    group.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
  }
});

const islet={kind:'crag',x:3,z:-4,y:.1,size:[4,2,4]};
const cabin={kind:'cabin',x:3,z:-4,y:2,size:[1.3,2,1.3]};
const island={ground:'water',world:{horizon:'peaks'},items:[islet,cabin]};
test('waterfront supports fit only in assisted mode with one unambiguous occupant',()=>{
  const check=input=>validateToolArguments('compose_set',input);
  const {plan,adjustments}=resolveSet(check(island));
  assert.equal(plan.items[0].y,cabin.y);
  assert.equal(adjustments.fits[0].kind,'shore');
  assert.equal(islet.y,.1);
  assert.deepEqual(resolveSet(check(plan)).plan,plan);
  for(const input of [{...island,snap:false},{...island,ground:'ice'},{...island,world:undefined},
      {...island,items:[{...islet,fit:false},cabin]}, {...island,items:[islet,{...cabin,group:'untouched'}]},
      {...island,items:[islet,cabin,{...cabin,x:2.4}]},{...island,items:[{...islet,pitch:8},cabin]},
      {...island,items:[islet,{...cabin,y:4}]},{...island,items:[islet,{...cabin,x:7}]}])
    assert.deepEqual(resolveSet(input).plan,input);
  const tree={kind:'pine',x:2.85,z:-4,y:1.55,size:[2,4,2]};
  const far={...tree,x:16};
  const p={...island,items:[{...islet,y:.6},tree,far]};
  assert.deepEqual(resolveSet(p).plan.items.map(r=>r.y),[.6,.6,1.55]);
  const dock={kind:'bridge',x:0,z:-2,y:.05,size:[2,.38,6]};
  const lamp={kind:'lamp',x:.82,z:-1,y:.81,radius:.1,height:2};
  const result=resolveSet({...island,items:[dock,lamp]});
  assert.ok(Math.abs(result.plan.items[1].y-(.05+.38*.227/1.14))<1e-6);
});

test('scene looks keep the original plan intact and remove an empty world on return to natural',()=>{
  for(const input of [island,{items:[cabin]}]) {
    const original=prepareDirect('set',input);
    const clean=structuredClone(original);
    for(const look of ['ink','cel','wash','noir']) {
      const shown=withFinish(original,look);
      assert.equal(shown.args.world.art,look);
      assert.equal(shown.args.items,original.args.items);
      assert.deepEqual(initialFinish(original,{base:shown}),shown);
      const revised=withFinish(original,'noir');
      assert.equal(initialFinish(revised,{base:shown}),revised);
      assert.deepEqual(prepareDirect('set',shown.args),shown);
      assert.deepEqual(withFinish(shown,'natural'),original);
    }
    assert.deepEqual(original,clean);
    assert.equal(withFinish(original,'not-a-look'),original);
  }
});

test('multiple proposed motions require an explicit choice and every option is locally validated',()=>{
  const items=[
    {kind:'box',label:'Hull',group:'gondola',x:0,z:0,size:[2,.9,1]},
    {kind:'ring',label:'Wheel',group:'gondola',x:1,y:1,z:0,radius:.3},
    {kind:'ring',label:'Dial',group:'gondola',x:2,y:1,z:0,radius:.25},
    {kind:'cone',x:10,y:2,z:-25,radius:5.25,height:3},
    {kind:'cabin',x:-8,z:-10,roofShape:'gable'},
  ];
  const swing=['Wheel','Dial'].map(pivot=>({pivot,axis:'y',degrees:360,seconds:6}));
  const source={items,swing,hero:'Góndola azul'};
  const before=structuredClone(source);
  assert.throws(()=>prepareDirect('set',source));
  const options=sceneChoices(source);
  assert.deepEqual(options.map(o=>o.to),['Wheel','Dial']);
  for(const o of options) {
    const {args}=prepareDirect('set',o.input);
    assert.equal(args.swing.pivot,o.to);
    assert.equal(args.swing.axis,'yaw');
    assert.equal(args.hero,0);
    assert.deepEqual(args.items[3].size,[10.5,3,10.5]);
    assert.ok(!('roofShape' in args.items[4]));
  }
  assert.equal(sceneChoices({...source,swing:[swing[0],{...swing[1],axis:'oops'}]}),undefined);
  assert.deepEqual(source,before);
});

test('sized awnings honor their full bounds and map the paintable canvas before the supports',()=>{
  const surfaces=[];
  const map=Object.assign(s=>{surfaces.push(s);return null;},{era:'ps1',world:{},createMaterial:()=>new MeshBasicMaterial()});
  for(const [w,h,d,y] of [[2.6,.25,.5,2.4],[2,2.8,1.53,0],[1,.68,.81,4]]){
    const group=makeProp(map,{kind:'awning',x:2,y,z:-7,yaw:90,scale:.5,size:[w,h,d]},()=>.5,false);
    assert.ok(group.children[0].name.startsWith('Lona'));
    const bounds=new Box3().setFromObject(group,true),size=bounds.getSize(new Vector3());
    assert.ok(size.distanceTo(new Vector3(d/2,h/2,w/2))<.001);
    assert.ok(Math.abs(bounds.min.y-y)<.001);
    group.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
  }
  assert.equal(surfaces[0],'canopy');
});

test('a centered high sign is lifted to a sloped awning and never shifts twice, across axes or in manual mode',()=>{
  const cover={kind:'awning',x:-2,z:5,y:2.4,yaw:90};
  const sign={kind:'sign',x:-2,z:5,y:2.63,yaw:90,label:'Dosa'};
  const world={palette:'gold'};
  const input={world,items:[cover,sign]};
  const {plan,adjustments}=resolveSet(input);
  assert.equal(adjustments.fits[0].kind,'canopy');
  assert.ok(plan.items[1].y>sign.y&&plan.items[1].y<cover.y+.49);
  assert.deepEqual(plan.items[0],cover);
  assert.deepEqual(resolveSet(plan).plan,plan);
  for(const args of [{...input,snap:false},{...input,items:[cover,{...sign,yaw:0}]},
    {...input,items:[cover,{...sign,y:1.75}]},{...input,items:[cover,{...sign,fit:false}]},
    {...input,items:[cover,{...cover,z:5.1},sign]}])assert.deepEqual(resolveSet(args).plan,args);
});

test('an intersecting house can be aligned to two independent facade features without moving its neighbors',()=>{
  const rows=[
    {kind:'cabin',x:-3,z:2,yaw:90},
    {kind:'kiosk',x:0,z:2},
    {kind:'window',x:-3,z:2,y:1.1,yaw:90},
    {kind:'awning',x:-2.95,z:2,y:2.5,yaw:90},
  ];
  const input={world:{weather:'rain'},items:rows};
  const {plan,adjustments}=resolveSet(input);
  assert.equal(adjustments.fits[0].kind,'front');
  assert.ok(Math.abs(plan.items[0].x+5.475)<.001);
  assert.deepEqual(plan.items.slice(1),rows.slice(1));
  assert.deepEqual(resolveSet(plan).plan,plan);
  for(const args of [{...input,snap:false},{...input,actors:[{x:-6,z:2}]},{...input,items:rows.slice(0,3)},
    {...input,items:rows.filter(o=>o.kind!=='kiosk')},{...input,items:[{...rows[0],size:[6,5,4]},...rows.slice(1)]}])
    assert.deepEqual(resolveSet(args).plan,args);
});

test('a detached tower cap and its ornament move together only when the footprint and axis match',()=>{
  const tower={kind:'cabin',x:.5,z:1,y:1,size:[1.6,3,1.6]},cap={kind:'roof',x:.5,z:1,y:4.55,size:[1.8,.65,1.8]};
  const light={kind:'cylinder',x:.5,z:1,y:5.21,height:.7,radius:.2};
  const input={world:{palette:'gold'},items:[tower,cap,light]};
  const {plan,adjustments}=resolveSet(input);
  assert.equal(adjustments.fits[0].kind,'cap');
  assert.equal(adjustments.fits[0].count,2);
  assert.ok(Math.abs(plan.items[1].y-4)<.001);
  assert.ok(Math.abs(plan.items[2].y-light.y+.55)<.001);
  assert.deepEqual(resolveSet(plan).plan,plan);
  for(const args of [{...input,items:[tower,{...cap,z:1.8},light]},{...input,items:[tower,cap,{...light,fit:false}]},
    {...input,items:[{...tower,group:'outside'},cap,light]},{...input,snap:false}])assert.deepEqual(resolveSet(args).plan,args);
});

test('a floor path requires two crossed worktops, a wide unwalled strip and a dry floor',()=>{
  const path={kind:'boards',points:[[-.5,0],[.5,2]],width:1.5};
  const input={world:{palette:'gold'},ground:'paving',items:[
    {kind:'counter',x:0,z:.24},{kind:'table',x:0,z:1.7}],
    paths:[path]};
  assert.equal(resolveSet(input).plan.paths[0].kind,'walk');
  for(const args of [{...input,items:input.items.slice(0,1)},{...input,ground:'ice'},
    {...input,paths:[{...path,height:.8}]},{...input,snap:false}])assert.deepEqual(resolveSet(args).plan,args);
});

test('an optional tree bank joins exactly one nearby shore and respects manual supports',()=>{
  const tree={kind:'pine',size:[2,4.2,2],x:5.72,y:.41,z:-4};
  const rock={...islet,color:'#525867'};
  const input={...island,items:[rock,tree]};
  const bank=bankFor(input,tree);
  assert.equal(bank.kind,'crag');
  assert.equal(bank.color,rock.color);
  assert.deepEqual(bank.size,[1.68,.41*1.72,1.52]);
  for(const manual of [{...input,snap:false},{...input,ground:'ice'},{...input,slide:{}},
    {...input,items:[rock,tree,{...rock,x:6.1}]},{...input,items:[{...rock,fixed:true},tree]},
    {...input,items:[rock,tree,{kind:'bridge',size:[2,.2,4],x:5.1,z:-4}]}])
    assert.equal(bankFor(manual,tree),undefined);
  for(const custom of [{x:3},{x:8},{fit:false},{group:'plant'},{y:2},{kind:'pole'}])
    assert.equal(bankFor(input,{...tree,...custom}),undefined);
});

test('a vendor and a customer turn toward each other only without authored poses or targets',()=>{
  const pair=[{pose:'offer',x:0,z:.6},{pose:'carry',x:1.6,z:1.8}];
  const shop={world:{palette:'gold'},ground:'paving',items:[{kind:'kiosk',x:0,z:0}],actors:pair};
  const {plan,adjustments}=resolveSet(validateToolArguments('compose_set',shop));
  assert.ok(adjustments.fits.some(p=>p.kind==='exchange'));
  assert.deepEqual(plan.actors.map(p=>p.yaw+p.twist+p.look),[53,-127]);
  assert.deepEqual(resolveSet(validateToolArguments('compose_set',plan)).plan,plan);
  assert.equal(pair[0].yaw,undefined);
  for(const choice of [{yaw:0},{look:0},{twist:-4},{gesture:'wave'},{pose:'sit'},
    {targets:{}},{repeat:2},{x:4},{y:1},{attach:[{kind:'box',size:[.2,.2,.2],anchor:'handR'}]}]){
    const args={...shop,actors:[pair[0],{...pair[1],...choice}]};
    assert.deepEqual(resolveSet(args).plan.actors,args.actors);
  }
  for(const args of [{...shop,snap:false},{...shop,items:[{kind:'kiosk',x:-5,z:0}]},
    {...shop,actors:[...pair,{x:2,z:5}]}])assert.deepEqual(resolveSet(args).plan.actors,args.actors);
});

test('portrait and landscape cameras retain the text and the second person at the edge',()=>{
  const rows=new Map(),groups=[];
  const block=(spec,x,y,z,w,h,d)=>{
    const mesh=new Mesh(new BoxGeometry(w,h,d),new MeshBasicMaterial());
    mesh.position.set(x,y,z);
    groups.push(mesh);
    rows.set(mesh,spec);
    if(!spec.kind)mesh.userData.retroActorRow=1;
    return mesh;
  };
  const shop=block({kind:'kiosk'},0,1.1,0,2.1,2.2,1.2);
  const vendor=block({pose:'offer'},-.53,.8,.93,.42,1.6,.33);
  block({pose:'carry'},1.47,.84,1.6,.42,1.68,.4);
  block({kind:'sign',label:'SOPA'},0,2.53,.125,1.75,.4,.16);
  const original={position:[1.55,1.49,4.8],target:[0,1.1,.5],fov:36};
  for(const ratio of [.56,.78,1.43]){
    const {report,camera}=directShot(groups,shop,vendor,original,ratio,rows);
    assert.ok(report.changed && report.tried<=253);
    const picture=shotMeter(collectSurfaces(groups),camera,ratio);
    for(const {screen:[l,t,r,b],behind,fraction} of picture.marks){
      assert.ok(l>=0 && r<=1 && t>=0 && b<=1 && !behind);
      assert.ok(fraction>.64);
    }
  }
  for(const g of groups){g.geometry.dispose();g.material.dispose();}
});

test('an elevated assembly and the character on the dock have independent silhouettes',()=>{
  const {harbor}=JSON.parse(readFileSync(new URL('../src/data/psx/flash-finishes.json',import.meta.url)));
  const input=prepareDirect('set',readDirectJSON(harbor.raw).value);
  const {plan,adjustments}=resolveSet(input.args);
  const palette=Object.assign(()=>null,{era:'ps1',world:plan.world,createMaterial:()=>new MeshBasicMaterial()});
  const cast={row:heroRow(plan.items,plan.hero),rows:new Map()};
  const groups=createSet(palette,plan,{points:[]},[],adjustments,cast);
  const {subject,actor,rows}=cast;
  const original={position:plan.camera.slice(0,3),target:plan.camera.slice(3),fov:plan.fov??48};
  const geometry=collectSurfaces(groups);
  const tower=groups.find(g=>rows.get(g)?.kind==='cabin');
  const sail=groups.find(g=>rows.get(g)?.kind==='cloth');
  for(const ratio of [.56,1.14]){
    const {report,camera}=directShot(groups,subject,actor,original,ratio,rows);
    assert.ok(report.subjectParts>=3);
    const marks=shotMeter(geometry,camera,ratio).marks;
    const mark=g=>marks[groups.indexOf(g)];
    const [l,t,r,b]=mark(actor).screen;
    for(const obj of [subject,sail]){
      const [x,y,right,base]=mark(obj).screen;
      assert.ok(x>=r || right<=l || base<=t || y>=b,'keep a gap around the foreground figure');
    }
    assert.ok(mark(actor).fraction>.8 && mark(tower).fraction>.55);
    assert.ok(l>=0 && t>=0 && r<=1 && b<=1);
  }
  for(const g of groups)g.traverse(n=>{if(n.isMesh){n.geometry.dispose();n.material.dispose();}});
});

test('a luminous post fits between two independent supports without moving its lamp',()=>{
  const base={kind:'pole',x:0,z:0,height:.62,radius:.1,repeat:3,step:[1,0]};
  const post={kind:'pole',x:1,z:0,radius:.065,height:1.6,glow:1};
  const light={kind:'box',size:[.23,.21,.23],x:1,z:0,y:2.43,glow:1.3};
  const source={ground:'paving',world:{weather:'rain'},items:[base,post,light]};
  const check=data=>validateToolArguments('compose_set',data);
  const {plan,adjustments}=resolveSet(check(source));
  const [foot,wire,bulb]=plan.items;
  assert.ok(adjustments.fits.some(p=>p.kind==='beacon'&&p.item===1));
  assert.deepEqual(foot,base);
  assert.deepEqual(bulb,light);
  assert.equal(wire.y,base.height);
  assert.ok(Math.abs(wire.y+wire.height-light.y+light.size[1]/2)<.00001);
  assert.deepEqual(resolveSet(check(plan)).plan,plan);
  assert.equal(post.y,undefined);
  for(const items of [[post,light],[base,post,light,{...light,y:2.28}],
    [base,post,{...light,x:1.3}],[base,post,{...light,y:4}],
    [base,{...post,y:0},light],[base,{...post,fit:false},light],
    [base,post,{...light,glow:0}],[base,{...post,group:'solo'},light]])
    assert.deepEqual(resolveSet({...source,items}).plan.items,items);
  assert.deepEqual(resolveSet({...source,snap:false}).plan.items,source.items);
});

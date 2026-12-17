import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fitRealm } from '../src/modules/retro/realm-fit.js';
import { fitLegs } from '../src/modules/retro/leg-fit.js';
import { footingProposal } from '../src/modules/agent/scene-footing.js';
import assert from 'node:assert/strict';
import { Box3, Vector3, Raycaster } from 'three';
import { readDirectJSON } from '../src/modules/agent/direct-json.js';
import { prepareDirect, directInstructions, sceneChoices } from '../src/modules/agent/deepseek-plan.js';
import { realmTrials, withHorizon, withRealm, withFinish } from '../src/modules/agent/direct-appearance.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { sceneRows } from '../src/modules/agent/scene-rows.js';
import { makeProp } from '../src/modules/retro/props.js';
import { makeActor, sampleBody } from '../src/modules/retro/actor.js';
import { realmKinds } from '../src/modules/retro/realm-fields.js';
import { realms, worldDefaults } from '../src/modules/retro/realms.js';
import { random, emissions } from '../src/modules/retro/kit.js';
import { primitiveSize } from '../src/modules/retro/solid-fields.js';
import { directWorld } from '../src/modules/retro/world-colors.js';
import { paintSky } from '../src/modules/retro/sky-paint.js';
import { plate } from '../src/modules/retro/illustration.js';
import { storeDetails } from '../src/modules/retro/store-fit.js';
import { installIllumination, shadeItem } from '../src/modules/retro/luminous.js';

const world={theme:'gothic',art:'psx'};
const camera={position:[1.6,1.8,6],target:[0,1.7,-1],fov:44};
const mock=(era='ps1',theme='gothic')=>Object.assign(()=>null,{era,world:{theme,art:'psx'}});
const make=spec=>makeProp(mock(),{x:0,z:0,...spec},random(713),false);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,`${x} ≠ ${y}`);

test('a cheap sketch and explicit JSON rows resolve to the same canonical editable assembly',()=>{
  const text={world,items:[
    'counter 2 .3 3 3 1 .8 yaw=90 label=Desk group=Bay',
    'candle top:Desk -1 1 .2 .3 .2 glow=1.5',
    'box front:Desk 0 .5 1 .2 .1 material=runes',
    'banner left:Desk 0 0 .5 1 .12 cut=triangle',
    'arch 0 0 -2 4 5 .8 surround=wall infill=shelves stock=vials',
    'sign front:Desk 0 0 1 .3 .08 text=La_Luna ink=#EABD54',
  ]};
  const copy=structuredClone(text);
  const a=prepareDirect('set',text);
  const [desk,candle,box,banner,arch,sign]=a.args.items;
  assert.equal(arch.stock,'vials');
  assert.equal(candle.group,desk.group);
  near(candle.x,2.3);near(candle.z,4.4);near(candle.y,1.3);
  near(box.x,2.45);near(box.y,1);near(box.z,3);
  near(banner.z,4.56);near(banner.y,.3);near(banner.yaw??0,0);
  assert.deepEqual(sign.finish,{text:'La Luna',ink:'#EABD54'});
  const data={world,items:[
    ['counter',2,.3,3,[3,1,.8],{yaw:90,label:'Desk',group:'Bay'}],
    ['candle','top:Desk',-1,1,[.2,.3,.2],{glow:1.5}],
    ['box','front:Desk',0,.5,[1,.2,.1],{material:'runes'}],
  ]};
  assert.deepEqual(prepareDirect('set',data).args.items,a.args.items.slice(0,3));
  assert.deepEqual(text,copy);
  assert.deepEqual(prepareDirect('set',JSON.parse(JSON.stringify(a))),a);
  assert.deepEqual(validateToolArguments(a.command,a.args),a.args);
});

test('rows reject paths, expressions, extra fields, duplicate options, invalid mounts and excessive expansion',()=>{
  for(const item of ['box 0 0 0 constructor=X','rock 1 0 0 url=https://site.test','sign 0 0 0 text=../a',
    'box 2*2 0 0','box 2 0 0 color=#121212 color=#232323','arch 0 0 0 surround=sky',
    'shelf 0 0 0 infill=wall','banner 0 0 0 stock=candles','vial top:X 2 0',
    'vial top:X 0 .2 0 .2 .2','arch 0 0 0 stock=books infill=gate',
    'box 0 0 0 2 3','box 0 0 0 '+'.'.repeat(391),'steps 0 0 0 steps=13',
    'sign 0 0 0 __proto__=x','vial top:NoSuchThing 0 0']){
    assert.throws(()=>prepareDirect('set',{items:['slab 0 0 0 label=X',item]}),undefined,item);
  }
  assert.throws(()=>prepareDirect('set',{items:Array(81).fill('box 0 0 0')}));
  assert.throws(()=>prepareDirect('set',{items:Array(4).fill('arch 0 0 0 stock=vials repeat=12 step=4,0')}));
  assert.throws(()=>prepareDirect('set',{items:['table 0 0 0 label=A pitch=20','vial top:A 0 0']}));
  assert.throws(()=>prepareDirect('set',{items:['table 0 0 0 label=A repeat=2 step=0,3','candle top:A 0 0']}));
  assert.throws(()=>prepareDirect('set',{items:['candle top:A 0 0','table 0 0 0 label=A']}));
  assert.equal(Object.prototype.x,undefined);
});

test('a unique unlabelled support can be inferred while ambiguous placements require a choice',()=>{
  const edits=[];
  const request={items:['table 0 0 0','tome top:Desk -.2 0']};
  const result=prepareDirect('set',request,edits);
  assert.equal(result.args.items[1].y,.76);
  assert.match(edits[0],/Desk/);
  const source={items:['arch 0 0 -2','arch 4 0 -2','shelf front:niche 0 0','banner front:niche 0 0']};
  assert.throws(()=>prepareDirect('set',source),/niche/);
  const choices=sceneChoices(source);
  assert.equal(choices.length,2);
  assert.deepEqual(choices.map(c=>prepareDirect('set',c.input).args.items[2].x),[4,0]);
  assert.equal(choices[0].input.items[3].x,4);
  assert.equal(source.items[2],'shelf front:niche 0 0');
  assert.equal(sceneChoices({...source,world:{theme:'file://secret'}}),undefined);
  const arr={items:[['counter',0,0,0],['vial','top:#1',0,.2]],camera:[0,1,6,0,1,0,45]};
  assert.equal(sceneRows(arr).fov,45);
  assert.throws(()=>prepareDirect('set',{...arr,fov:33}));
});

test('repairs one swapped pair of closers only, never executing generated text',()=>{
  const reversed='{"items":[["arch",0,0,-1,{"crown":"crown point"]}]}';
  const parsed=readDirectJSON(reversed);
  assert.equal(parsed.adjusted,true);
  const edits=[];
  assert.equal(prepareDirect('set',parsed.value,edits).args.items[0].crown,'point');
  assert.equal(edits.length,1);
  for(const v of ['{"items":[["box",0,0,0].slice(0,0)]}',reversed+'{}',
    '{"items":[["rock",0,0,0,{"label":"A"]},["rock",0,0,1,{"label":"B"]}]}'])
    assert.throws(()=>readDirectJSON(v));
});

test('no template is selected by a theme, explicit art and authored geometry survive all local looks',()=>{
  const plan=prepareDirect('set',{items:['box 0 0 0 2 3 .3 color=#123456'],ground:'grass',
    world:{horizon:'city',weather:'rain',art:'cel',reflect:false,sun:'right'}});
  const base=structuredClone(plan);
  let p=plan;
  const skies=new Set();
  for(const [theme,pigments] of Object.entries(realms)){
    p=withRealm(p,theme);
    assert.deepEqual(p.args.items,base.args.items);
    assert.equal(p.args.world.art,'cel');assert.equal(p.args.world.reflect,false);
    assert.equal(p.args.light,pigments.light);
    validateToolArguments(p.command,p.args);
    const opts={theme,art:'psx'};
    assert.equal(worldDefaults({...opts,weather:'snow'}).weather,'snow');
    assert.equal(worldDefaults(opts).orbit,pigments.orbit);
    const light={points:[]},w=directWorld(opts,558,pigments.light,camera,light,true);
    assert.equal(w.theme,theme);
    assert.deepEqual(validateToolArguments('set_lighting',light).world,w);
    const sky=paintSky(w,240,120);
    assert.deepEqual(sky,paintSky(structuredClone(w),240,120));
    skies.add(String(sky.slice(240*47*4,240*48*4)));
  }
  assert.equal(skies.size,4);
  assert.deepEqual(plan,base);
  assert.deepEqual(withRealm(p,'original',base.args),plan);
  const again=withRealm(withFinish(p,'psx'),'original',base.args);
  assert.deepEqual(again,withFinish(plan,'psx'));
  assert.equal(withRealm(plan,'constructor'),plan);
  const off=prepareDirect('set',{items:['vial 0 0 0']});
  assert.deepEqual(withRealm(withRealm(off,'wisp'),'original',off.args),off);
});

test('PSX uses stable five-bit pigments with the same threshold for all channels',()=>{
  const a=new Uint8ClampedArray(16*16*4);
  for(let i=0;i<256;i++)a.set([i,i,i,137],i*4);
  const b=a.slice();
  plate(a,16,16,'psx');plate(b,16,16,'psx');
  assert.deepEqual(a,b);
  const palette=new Set(Array.from({length:32},(_,i)=>Math.round(i*255/31)));
  for(let i=0;i<a.length;i+=4){
    assert.ok(palette.has(a[i]));assert.equal(a[i],a[i+1]);assert.equal(a[i],a[i+2]);assert.equal(a[i+3],137);
  }
});

test('each portable prop builds in both eras with finite vertices, UVs and sensible feet and scale',()=>{
  const models=[...realmKinds.map(kind=>({kind})),{kind:'shelf',stock:'candles'},{kind:'shelf',stock:'vials'},
    {kind:'banner',cut:'square'},{kind:'banner',cut:'triangle'},
    {kind:'sign',finish:{text:'ARC'}},{kind:'counter'},{kind:'window'}];
  for(const infill of ['open','bars','glass','wall','gate','shelves'])
    for(const crown of ['point','round','flat'])
      for(const surround of ['free','wall','ruin'])
        models.push({kind:'arch',infill,crown,surround});
  for(const era of ['ps1','ps2']){
    const map=mock(era);
    for(const spec of models){
      const size=primitiveSize(spec);
      const group=makeProp(map,{...spec,x:0,z:0},random(9),false);
      const box=new Box3().setFromObject(group,true),extent=box.getSize(new Vector3()).toArray();
      const desc=JSON.stringify(spec);
      near(box.min.y,0);
      assert.ok(extent.every((v,i)=>v>size[i]*.799&&v<size[i]*1.001),desc+' '+extent);
      group.traverse(mesh=>{
        if(!mesh.isMesh)return;
        const g=mesh.geometry;
        assert.ok(g.attributes.position.count>0);
        for(const name of ['position','normal','uv'])
          assert.ok(g.attributes[name]?.array.every(Number.isFinite),desc+' '+name);
      });
    }
  }
});

test('openings are not flat cutout images and remain open when wall or broken stonework is requested',()=>{
  const ray=new Raycaster(new Vector3(0,1.3,4),new Vector3(0,0,-1));
  for(const surround of ['wall','ruin','free']){
    const arch=make({kind:'arch',surround,size:[3,4,.65]});
    arch.updateMatrixWorld(true);
    assert.equal(ray.intersectObject(arch,true).length,0,surround);
    for(const infill of ['wall','glass','gate','shelves','bars']){
      const filled=make({kind:'arch',surround,size:[3,4,.65],infill});
      filled.updateMatrixWorld(true);
      assert.ok(ray.intersectObject(filled,true).length>0,infill+' '+surround);
    }
  }
});

test('local lamps follow transforms and the grip recipe stays in sync with a walking actor',()=>{
  const map=mock('ps1','wisp');
  for(const prop of ['lantern','vial','tome']){
    const a={era:'ps1',world:map.world,face:'gentle',outfit:'tunic',hat:'hood',pose:'walk',prop,gear:['belt','cape']};
    const g=makeActor(map,a),sample=sampleBody(a);
    assert.equal(g.children.length,sample.parts.length+1);
    assert.ok(g.children.at(-1).children.some(p=>p.name.startsWith('Capucha')));
    const lit=[];
    g.traverse(o=>{if(emissions.has(o))lit.push(o);});
    assert.equal(lit.length,prop==='tome'?0:1);
    if(prop==='lantern'){
      const light={points:[]};
      g.position.set(1,2,-3);
      installIllumination([g],light,map);
      assert.equal(light.points.length,1);
      const center=new Box3().setFromObject(lit[0],true).getCenter(new Vector3());
      assert.ok(center.distanceTo(new Vector3(...light.points[0].at))<1e-5);
    }
  }
  for(const kind of ['candle','lantern','vial','rosette','brazier']){
    const off=make({kind,glow:0}),light={points:[]};
    shadeItem(off,{kind,glow:0},map);
    installIllumination([off],light,map);
    assert.deepEqual(light.points,[]);
  }
});

test('an occupied counter opens a recess without moving the building, actors or merchandise',()=>{
  const house={kind:'apartment',x:0,z:0,size:[5.5,3.8,4],roofShape:'gable'};
  const counter={kind:'counter',x:0,z:1.55,size:[2.8,1,.65]};
  const plan={items:[house,counter],world,actors:[{x:0,z:.9}]};
  const action=input=>{
    const temp={...input.items[0]};
    storeDetails(input)(temp,input.items[0]);
    return temp;
  };
  const entry=action(plan);
  assert.ok(entry.bay);
  const a=make(entry);
  a.updateMatrixWorld(true);
  const ray=new Raycaster(new Vector3(0,1.37,3),new Vector3(0,0,-1));
  const nearest=ray.intersectObject(a,true)[0];
  assert.ok(nearest.point.z<.9);
  assert.equal(action({...plan,snap:false}).bay,undefined);
  assert.equal(action({...plan,actors:[]}).bay,undefined);
  assert.equal(action({...plan,world:{art:'psx'}}).bay,undefined);
  assert.equal(action({...plan,items:[house,{...counter,z:2.4}]}).bay,undefined);
  assert.equal(action({...plan,items:[house,{...counter,fit:false}]}).bay,undefined);
  assert.equal(house.bay,undefined);
  assert.deepEqual(plan.actors,[{x:0,z:.9}]);
});

test('only relevant briefs use the short grammar and the exact syntax example is executable',()=>{
  for(const brief of ['Una abadía gótica','A ruined castle','oscuro de PSX','Un bosque de fantasía oscura','Dark fantasy']){
    const instructions=directInstructions('set',false,brief);
    assert.match(instructions,/SHORT STRINGS/);
    assert.ok(instructions.length<3400);
    const plan=JSON.parse(instructions.slice(instructions.lastIndexOf('scene: ')+7));
    assert.equal(prepareDirect('set',plan).command,'compose_set');
  }
  assert.doesNotMatch(directInstructions('set',false,'Una plaza con rascacielos y un taxi.'),/SHORT STRINGS/);
  assert.match(directInstructions('set',false,'Una plaza con un taxi.','cinder'),/Required theme "cinder"/);
  assert.doesNotMatch(directInstructions('object',false,'Un farol gótico','gothic'),/SHORT STRINGS/);
});

test('five genuine Flash replies go through the public direct importer and survive editable JSON',()=>{
  const trials=JSON.parse(readFileSync(new URL('../src/data/psx/flash-realms.json',import.meta.url)));
  assert.deepEqual(Object.keys(trials),Object.keys(realmTrials));
  for(const trial of Object.values(trials)){
    const {value}=readDirectJSON(trial.raw);
    assert.equal(trial.profile,'set');
    assert.match(trial.model,/deepseek-v4\.1-flash/);
    assert.ok(trial.outputTokens>0&&trial.outputTokens<1600);
    const plan=prepareDirect('set',value);
    assert.equal(plan.args.items.length,value.items.length);
    assert.equal(plan.args.world.art,'psx');
    assert.ok(plan.args.items.length>=10&&plan.args.items.every(o=>o.kind));
    assert.deepEqual(prepareDirect('set',JSON.parse(JSON.stringify(plan))),plan);
    assert.deepEqual(plan.args.camera,value.camera);
  }
});

test('one click can change the horizon independently of a theme or appearance',()=>{
  const base=prepareDirect('set',{world,items:['arch 0 0 -2 6 4 1','lantern 1 0 0']});
  assert.equal(withHorizon(base,'__proto__'),base);
  const a=withHorizon(base,'vault');
  assert.equal(a.args.world.theme,'gothic');
  assert.deepEqual(a.args.items,base.args.items);
  const light={points:[]};
  const sky=directWorld(a.args.world,74,'night',camera,light,true);
  assert.equal(sky.sun,'hidden');
  assert.equal(sky.orbit,undefined);
  assert.equal(sky.sheltered,true);
  assert.equal(withRealm(a,'original',base.args).args.world.theme,'gothic');
  assert.deepEqual(withRealm(a,'original',base.args).args.world,base.args.world);
  const window=withHorizon(a,'citadel');
  assert.equal(worldDefaults(window.args.world).orbit,'blood');
  const sky2=directWorld(window.args.world,74,'night',camera,{},true);
  assert.notDeepEqual(paintSky(sky,80,40),paintSky(sky2,80,40));
  for(const horizon of ['citadel','vault','caldera','grove']){
    const sky=directWorld({theme:'wisp',horizon},321,'night',camera,{},true);
    const first=paintSky(sky,181,91);
    assert.deepEqual(paintSky(sky,181,91),first);
    assert.ok(new Set(first).size>46,horizon);
    assert.ok(first.every((v,i)=>i%4!==3||v===255));
  }
});

test('an optional floor proposal moves stacks together while keeping the original and intentional gaps',()=>{
  const plan=prepareDirect('set',{world,ground:'paving',items:[
    'table .12 -.78 -1 1.8 .78 .8 yaw=16 label=T',
    'slab top:T -.35 .3 .35 .02 .32 label=S',
    'vial top:S .5 -.2','candle top:T 0 0','arch 0 2.4 -4 4.2 4.8 .6',
    'shelf .75 1 -3.2 1.2 1.1 .3','candle 2 1 4','box -4 0 2 3 2 3 label=K','shelf top:K 0 0',
  ]});
  const old=structuredClone(plan),fix=footingProposal(plan);
  assert.deepEqual(fix.ids,[1,2,3,4,5,6]);
  assert.deepEqual(plan,old);
  assert.deepEqual(fix.plan.args.items.map(o=>o.y),[0,.78,.8,.78,0,0,1,1,2]);
  assert.equal(footingProposal(fix.plan),undefined);
  for(const ground of ['water','none'])assert.equal(footingProposal({...plan,args:{...plan.args,ground}}),undefined);
  assert.equal(footingProposal({...plan,args:{...plan.args,snap:false}}),undefined);
  const locked=prepareDirect('set',{world,items:['table 1 -.7 0 label=S','candle top:S 0 0 group=ritual']});
  assert.equal(footingProposal(locked),undefined);
});

test('a single inset rose is fitted to the right facade and a standing reader clears a bench',()=>{
  const args=prepareDirect('set',{world,items:['arch 0 0 0 4 4 1 yaw=90','rosette 0 3 0 1 1 .2 yaw=90',
    'bench 2 0 2 1 .45 .4'],actors:[{x:2,z:2,pose:'read'}]}).args;
  const before=structuredClone(args);
  assert.deepEqual(fitRealm(args).map(o=>o.kind),['glazing','clearSeat']);
  near(args.items[1].x,.6);near(args.items[1].z,0);near(args.actors[0].z,2.445);
  assert.deepEqual(fitRealm(args),[]);
  assert.deepEqual(fitRealm({...before,snap:false}),[]);
  const locked=structuredClone(before);
  locked.items[1].fit=false;
  locked.actors[0].targets={};
  assert.deepEqual(fitRealm(locked),[]);
  const extra=structuredClone(before);
  extra.items.push({...extra.items[0]});
  assert.equal(fitRealm(extra).some(o=>o.kind==='glazing'),false);
});

test('the open book uses both pages and authored feet stay on the slab through one fit',()=>{
  const init={era:'ps1',world,hat:'hood',face:'smile',outfit:'tunic',pose:'read'};
  const g=makeActor(mock(),init);
  assert.equal(g.children.length,sampleBody(init).parts.length+1);
  assert.equal(g.children.filter(o=>o.name.startsWith('Páginas')).length,2);
  assert.ok(g.children.some(o=>o.name.startsWith('Marcapáginas')));
  const plan=prepareDirect('set',{world,items:['slab 0 0 0 3 .18 2'],actors:[{pose:'read',x:0,z:0}]}).args;
  assert.equal(fitLegs(plan)[0].kind,'footing');
  for(const k of ['leftFoot','rightFoot'])near(plan.actors[0].targets[k][1],.1805);
  assert.deepEqual(fitLegs(plan),[]);
});

test('positional shorthand has one base convention and refuses contradictory dimensions',()=>{
  const {items}=sceneRows({items:['cloth 1 0 2 2 3 .1','box 2 1 0 width=3 depth=.5 height=4',
    'arch 0 0 0 width 3 height 4 depth .5','steps 3 0 3 steps=4 rise=.125 width=2']});
  near(items[0].y,1.5);near(items[1].y,3);near(items[2].y,0);near(items[3].size[1],.5);
  assert.deepEqual(items[1].size,items[2].size);
  for(const input of ['arch 0 0 0 width 2 width=3','rosette 1 2 3 width=1 radius=1','steps 0 0 0 2 1 1 height=1 width=1']){
    assert.throws(()=>sceneRows({items:[input]}));
  }
  const bad={world,items:['arch 0 0 0 trim=#6b5betc']};
  assert.throws(()=>prepareDirect('set',bad));
  const options=sceneChoices(bad);
  assert.match(options[0].to,/paleta/);
  assert.equal(prepareDirect('set',options[0].input).args.items[0].trim,undefined);
  assert.equal(bad.items[0],'arch 0 0 0 trim=#6b5betc');
});

test('short lathe rows become editable profiles and a mounted child stays on the narrow rim',()=>{
  const text='lathe 0 0 -2 profile=.5:0,.3:1,.45:1.2 label=P material=patina';
  const plan=prepareDirect('set',{world,items:[text,'candle top:P 1 .5','banner 2 0 -1 material=silk']});
  const [vessel,child,flag]=plan.args.items;
  assert.deepEqual(vessel.profile,[[.5,0],[.3,1],[.45,1.2]]);
  near(child.y,1.2);near(child.x,.385);
  assert.equal(flag.material,'damask');
  const g=make(vessel),box=new Box3().setFromObject(g,true);
  near(box.min.y,0);near(box.max.y,1.2);
  assert.deepEqual(prepareDirect('set',JSON.parse(JSON.stringify(plan))),plan);
  const cone=prepareDirect('set',{world,items:['cone 0 0 0 4 2 4 taper=.25 label=T','slab top:T 1 1 .4 .1 .4']});
  near(cone.args.items[1].y,2);near(cone.args.items[1].x,.3);
  for(const s of ['profile=1:0','profile=.4:-1,.3:2','profile=.4:0,.55:0','profile=2:0,-.2:1',
    'profile=0:0,1:.3,.8:.25,.3:.7','profile=.4:0,.6:2 width=1','profile=.4:0,fn():1','profile=1:0,https://example.org']){
    assert.throws(()=>prepareDirect('set',{world,items:['lathe 0 0 0 '+s]}));
  }
  assert.throws(()=>prepareDirect('set',{world,items:['lathe 1 0 0 profile=1:0,0:1 label=P','candle top:P 0 0']}));
  assert.throws(()=>prepareDirect('set',{world,items:[text,'candle front:P 0 0']}));
});

test('valid turned lips and inside returns still use the standard solid check',()=>{
  const text='lathe 0 0 0 profile=1:0,1:.6,.9:1,.6:1,.45:.2';
  const rim=prepareDirect('set',{world,items:[text]}).args.items[0];
  assert.deepEqual(rim.profile.at(-1),[.45,.2]);
  const edits=[];
  const point=prepareDirect('set',{world,items:['lathe 0 0 0 profile=.5:0,.3:2,0']},edits);
  assert.deepEqual(point.args.items[0].profile.at(-1),[0,2]);
  assert.match(edits[0],/cierre/);
  const piece='lathe 0 0 0 profile=1:0,1:.5,1.1:1,1.258:1.6,.951:.4 label=T';
  const crossing={world,items:[piece]};
  assert.throws(()=>prepareDirect('set',crossing));
  const options=sceneChoices(crossing);
  assert.ok(options?.length===1);
  assert.match(options[0].to,/mm el radio interior/);
  const repaired=prepareDirect('set',options[0].input).args.items[0];
  assert.deepEqual(repaired.profile.slice(0,-1),[[1,0],[1,.5],[1.1,1],[1.258,1.6]]);
  const moved=.951-repaired.profile.at(-1)[0];
  assert.ok(moved>0&&moved<=.02);
  assert.equal(crossing.items[0],piece);
  assert.equal(sceneChoices({world,items:[piece.replace('.951','1.75')]}),undefined);
});

test('over-specified mounts are a choice, not a silent change of coordinates',()=>{
  const rows=['table 1 0 1 2 .8 1 label=T',
    'candle 0 0 -1 .2 .34 .2 top:T -.5 .2 color=#f8eaea',
    'beam 0 0 -1 1 .3 .4 yaw=8'];
  const source={world,items:rows};
  assert.throws(()=>prepareDirect('set',source));
  const options=sceneChoices(source);
  assert.equal(options.length,2);
  assert.match(options[0].to,/XYZ/);
  const outputs=options.map(o=>prepareDirect('set',o.input).args.items);
  near(outputs[0][1].y,0);near(outputs[1][1].y,.8);
  assert.equal(outputs[0][2].kind,'box');
  assert.equal(outputs[0][2].material,'timber');
  assert.equal(outputs[1][1].color,'#f8eaea');
  assert.equal(source.items,rows);
  assert.equal(sceneChoices({world,items:[...rows,'vial 0 0 0 path=ignored.txt']}),undefined);
});

test('split options and redundant coordinates need an explicit choice and remain bounded',()=>{
  const input={world,items:['stone_block 0 0 -3 1 4 1 label=Base','material=ashlar',
    'roof top:Base 0 0 roofShape=spire width=1.5 height=1.8','shelf 0 0 0 shelf=candles',
    'candle 1 0 -2 -.4 width=.15 height=.25']};
  const source=structuredClone(input);
  assert.throws(()=>prepareDirect('set',input));
  const options=sceneChoices(input);
  assert.deepEqual(options.map(x=>prepareDirect('set',x.input).args.items.at(-1).z),[-2,-.4]);
  const {items}=prepareDirect('set',options[0].input).args;
  assert.equal(items[0].material,'ashlar');
  assert.equal(items[1].y,4);
  assert.deepEqual(items[1].size,[1.5,1.8,1.5]);
  assert.equal(items[2].stock,'candles');
  assert.deepEqual(input,source);
  assert.equal(sceneChoices({...input,hero:0}),undefined);
  assert.equal(sceneChoices({...input,items:[...input.items,'material=https://bad.example']}),undefined);
  assert.equal(sceneChoices({...input,items:[...input.items,'candle top:#1 0 0']}),undefined);
  assert.equal(sceneChoices({items:['box 0 0 0 label=A','label=B']}),undefined);
});

test('the short and canonical examples in the guide respond with the same two pieces',()=>{
  const doc=readFileSync(new URL('../docs/psx-realms.md',import.meta.url),'utf8');
  const plans=[...doc.matchAll(/\x60{3}json\n([\s\S]+?)\x60{3}/g)].map(([,s])=>prepareDirect('set',JSON.parse(s)));
  assert.equal(plans.length,2);
  assert.deepEqual(plans[0].args.items.slice(-2),plans[1].args.items);
});

test('a large profiled structure receives denser bounded masonry, small metal turns receive patina',()=>{
  const surfaces=[];
  const map=Object.assign((...o)=>{surfaces.push(o);return null;},{era:'ps1',world});
  const entries=[{material:'stone',profile:[[.8,0],[.6,3],[.85,3.2],[1,6]]},
    {material:'metal',profile:[[.2,0],[.18,.2],[.02,.35]]}];
  for(const entry of entries)makeProp(map,{...entry,x:0,z:0,kind:'lathe'},random(16),false);
  assert.equal(surfaces[0][0],'ashlar');
  assert.ok(surfaces[0][2]>1&&surfaces[0][2]<=5);
  assert.ok(surfaces[0][3]>1&&surfaces[0][3]<=4);
  assert.ok(surfaces[0][4].turn.rings.every(v=>v>0&&v<1));
  assert.equal(surfaces[1][0],'patina');
  assert.deepEqual(surfaces[1].slice(2,4),[1,1]);
});

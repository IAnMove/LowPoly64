import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Vector3 } from 'three';
import { compile, exportGLB, renderViews } from '../object-api.js';
import { direction, requestedShot } from '../src/modules/agent/art-direction.js';
import { initialFinish, withShot, withRealm, withFinish, portraitTrials } from '../src/modules/agent/direct-appearance.js';
import { directInstructions, prepareDirect, sceneChoices } from '../src/modules/agent/deepseek-plan.js';
import { readDirectJSON } from '../src/modules/agent/direct-json.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { makeActor, sampleBody } from '../src/modules/retro/actor.js';
import { portraitTraits } from '../src/modules/retro/portrait-shape.js';
import { lighting, portraitLights } from '../src/modules/retro/build.js';
import { directWorld } from '../src/modules/retro/world-colors.js';
import { effectiveLook } from '../src/modules/retro/realms.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { makeProp } from '../src/modules/retro/props.js';
import { random } from '../src/modules/retro/kit.js';
import { finishIndex, injectFinish } from '../src/modules/retro/shading.js';
import { plate } from '../src/modules/retro/illustration.js';
import { remixActor } from '../src/modules/retro/wardrobe.js';

const world={theme:'gothic',art:'ps2'};
const actor={face:'custom',era:'ps2',world,outfit:'tunic',cut:'swept',gear:['cape','circlet'],shot:'bust'};
const map=Object.assign(()=>null,{era:'ps2',world});
const ready=a=>prepareDirect('actor',a).args;
const trial=JSON.parse(readFileSync(new URL('../src/data/psx/flash-portraits.json',import.meta.url)));
const bytes=a=>Array.from(a);
const head=g=>g.children.at(-1).children[0].children[0];

test('the same brief directs a sculpted portrait, a free assembly or an environment',()=>{
  for(const name of ['personajes','una mensajera','un aventurero','una cartógrafa','una anciana','Un barquero','una aventurera humana','un elfo','un mercader','una bruja']){
    const s=direction('actor',name+' de PS2');
    assert.equal(s.human,true,name);
    assert.equal(s.art,'ps2');
    assert.equal(s.era,'ps2');
  }
  for(const name of ['una mascota de PS1','un dragón PS2','un hongo con guantes PSX','una humana robot de PS2']){
    assert.equal(direction('actor',name).human,false);
  }
  assert.equal(direction('actor','Una bruja de PSX',null,{body:'parts'}).human,false);
  assert.equal(direction('actor','Rita','cinder',{body:'portrait'}).theme,'cinder');
  assert.equal(direction('actor','robot de psx','wisp',{body:'portrait',art:'ps2'}).art,'ps2');
  assert.equal(direction('set','PlayStation 2').human,false);
  assert.equal(direction('set','PlayStation').art,'psx');
  assert.equal(direction('set','PS-X').era,'ps1');
  assert.equal(direction('object','Una florista de PlayStation 2','gothic').theme,undefined);
  assert.equal(direction('actor','Un viajero sin estilo').human,false);
  for(const [text,shot] of [['Busto','bust'],['Plano de cintura','bust'],['waist up','bust'],['cuerpo entero','full'],
    ['primer plano','portrait'],['retrato','portrait'],['sin retrato',undefined],['busto o retrato',undefined]]){
    assert.equal(requestedShot(text),shot);
  }
});

test('the direct AI guide is short, uses real fields and keeps style instructions out of unrelated briefs',()=>{
  const text=directInstructions('actor',false,'Una cartógrafa de cuerpo completo, estilo PS2','wisp');
  assert.ok(text.length<2900);
  assert.match(text,/Required shot:"full"/);
  assert.match(text,/face:"custom"/);
  assert.match(text,/visage/);
  assert.match(text,/gazeX gazeY/);
  assert.match(text,/world.theme to "wisp"/);
  assert.doesNotMatch(text,/face moustache|program:/);
  const scene=directInstructions('set',false,'Una abadía de PlayStation 2');
  assert.match(scene,/bouquet/);
  assert.match(scene,/"face":"custom"/);
  const sample=JSON.parse(scene.slice(scene.lastIndexOf('scene: ')+7));
  const result=prepareDirect('set',sample);
  assert.equal(result.args.world.art,'ps2');
  assert.equal(result.args.era,'ps2');
  assert.ok(scene.length<4000);
  assert.match(directInstructions('object',false,'Reloj de PS2'),/PS2 painted finish/);
  assert.doesNotMatch(directInstructions('object',false,'Reloj'),/PS2 painted finish/);
  const creature=directInstructions('actor',false,'Un dragón PS2');
  assert.doesNotMatch(creature,/Required face:"custom"/);
});

test('recorded model replies are imported through the same bounded JSON path as new portraits',()=>{
  assert.deepEqual(Object.keys(trial),Object.keys(portraitTrials));
  for(const [key,t] of Object.entries(trial)){
    assert.equal(t.profile,'actor');
    assert.match(t.model,/deepseek-v4\.1-flash/);
    const {value}=readDirectJSON(t.raw),raw=JSON.stringify(value),edits=[];
    const plan=prepareDirect('actor',value,edits);
    assert.equal(JSON.stringify(value),raw);
    assert.equal(plan.command,'design_actor');
    assert.equal(plan.args.face,value.face??'custom',key);
    assert.equal(plan.args.world.art,'ps2');
    assert.ok(Object.keys(plan.args.visage).length>=4,key);
    assert.deepEqual(prepareDirect('actor',JSON.parse(JSON.stringify(plan))),plan);
    assert.ok(t.outputTokens>0&&t.outputTokens<700);
    if(key==='ysolde')assert.ok(edits.some(s=>s.includes('aproximada')));
  }
});

test('only unambiguous fields can be lifted, explicit measurements and original data win',()=>{
  const input={...actor,face:{visage:{lids:1.04},features:{iris:'amber',eyes:'heavy lids',nose:'long',mouth:'media sonrisa'}}};
  const source=structuredClone(input),edits=[];
  const {args}=prepareDirect('actor',input,edits);
  assert.deepEqual(input,source);
  assert.equal(args.face,'custom');
  assert.equal(args.features.iris,'#c18834');
  assert.equal(args.visage.lids,1.04);
  assert.ok(args.visage.bridge>0&&args.visage.smirk>0);
  assert.ok(edits.some(e=>e.startsWith('/face')));
  assert.equal(ready({...actor,features:{eyes:'gentle'}}).features.eyes,'gentle');
  assert.equal(ready({...actor,world:{art:'PS3'}}).world.art,'ps3');
  const invalid=[
    {visage:{eyes:1.36}},{visage:{age:-.01}},{visage:{random:4}},
    {visage:{slant:1.01}},{visage:{lids:.51}},{visage:{arch:Infinity}},
    {features:{eyes:'no heavy lids'}},{features:{mouth:'small https://invalid.test'}},
    {features:{nose:'fetch(path)'}},{face:{cut:'bob'}},{face:{profile:{}}},
    {facialHair:'https://invalid.test'},{world:{art:'unknown'}},
  ];
  for(const item of invalid)assert.throws(()=>ready({...actor,...item}),JSON.stringify(item));
});

test('camera, hardware and theme are independent local edits without changing proportions',()=>{
  const plan=prepareDirect('actor',{...actor,visage:{age:.84,smirk:-.2}});
  const shot=withShot(plan,'portrait');
  assert.equal(shot.args.shot,'portrait');
  assert.equal(plan.args.shot,'bust');
  assert.equal(withShot(shot,'portrait'),shot);
  assert.equal(withShot(shot,'zoom'),shot);
  assert.equal(withShot({command:'compose_set',args:{}},'full').command,'compose_set');
  const one=withFinish(shot,'psx');
  assert.equal(one.args.era,'ps1');
  assert.equal(one.args.world.theme,'gothic');
  const fog=withRealm(one,'wisp');
  assert.equal(fog.args.world.theme,'wisp');
  assert.equal(fog.args.world.art,'psx');
  assert.equal(fog.args.shot,'portrait');
  assert.deepEqual(fog.args.visage,plan.args.visage);
  assert.equal(initialFinish(one,{override:'ps2'}).args.era,'ps2');
  assert.equal(withFinish(one,'ps2').args.world.art,'ps2');
  const sculpt=remixActor(plan.args,null,'visage-smirk',.77);
  assert.equal(sculpt.visage.smirk,.77);
  assert.equal(plan.args.visage.smirk,-.2);
  assert.deepEqual(remixActor(sculpt,null,'visage-smirk','').visage,{age:.84});
  const group={world,actors:[plan.args,plan.args]};
  const pair=remixActor(group,1,'visage-arch',-.31);
  assert.equal(pair.actors[0].visage.arch,undefined);
  assert.equal(pair.actors[1].visage.arch,-.31);
});

test('continuous facial controls deform indexed vertices without moving the base UV layout or skeleton',()=>{
  const v={...actor,visage:{bridge:-.9,cheeks:-1,spacing:1.06,lips:.82}};
  const w={...v,visage:{...v.visage,bridge:.9,cheeks:1}};
  const a=makeActor(map,v),b=makeActor(map,w),c=makeActor(map,v);
  const face=head(a),other=head(b),repeat=head(c);
  assert.equal(face.material.flatShading,false);
  assert.ok(face.geometry.getAttribute('position').count>470);
  assert.notDeepEqual(bytes(face.geometry.attributes.position.array),bytes(other.geometry.attributes.position.array));
  assert.deepEqual(bytes(face.geometry.attributes.position.array),bytes(repeat.geometry.attributes.position.array));
  assert.deepEqual(bytes(face.geometry.attributes.uv.array),bytes(other.geometry.attributes.uv.array));
  assert.deepEqual(sampleBody(v).anchors,sampleBody(w).anchors);
  const small=Object.assign(()=>null,{era:'ps1',world:{...world,art:'psx'}});
  const old=makeActor(small,{...v,era:'ps1',world:small.world});
  assert.equal(head(old).material.flatShading,true);
  assert.equal(portraitTraits({...actor,facialHair:'beard'}).beard,true);
  assert.equal(portraitTraits({...actor,facialHair:'clean'}).beard,false);
});

test('book, lamp, shoes and articulated fingers stay attached to the sampled actor in every pose',()=>{
  for(const outfit of ['tunic','overcoat']){
    for(const opts of [{pose:'read',prop:'tome',gesture:'reach'},{pose:'carry',prop:'lantern'},
      {pose:'offer',prop:'flower'},{pose:'stand',gesture:'wave'},{pose:'walk',gesture:'point'},{gesture:'hip'}]){
      const row={...actor,outfit,gear:['earrings','epaulets','cape'],...opts},g=makeActor(map,row),sample=sampleBody(row);
      assert.equal(g.children.length,sample.parts.length+1,JSON.stringify(opts));
      assert.equal(g.children.filter(o=>o.name.startsWith('Hombrera')).length,2);
      assert.equal(g.children.at(-1).children.filter(o=>o.name.startsWith('Lágrima')).length,2);
      assert.ok(g.children.filter(o=>o.name.startsWith('Dedo')).length>=7);
      if(opts.prop==='tome')assert.equal(g.children.filter(o=>o.name.startsWith('Páginas')).length,2);
      if(opts.prop==='flower')assert.ok(g.children.some(o=>o.name.startsWith('Pétalos')));
      const feet=g.children.filter(o=>o.name.startsWith('Suela'));
      assert.equal(feet.length,2);
      for(const foot of feet){
        assert.ok(foot.children[0].geometry.attributes.position.count>48);
        assert.ok(Math.abs(new Box3().setFromObject(foot,true).min.y)<.22);
      }
      g.traverse(o=>{
        if(!o.isMesh)return;
        for(const key of ['position','normal','uv'])
          assert.ok(o.geometry.getAttribute(key).array.every(Number.isFinite));
      });
    }
  }
});

test('small flowers can be combined with any kind of support without an environment template',()=>{
  const plan=prepareDirect('set',{era:'ps2',world,items:[
    'counter 0 0 0 2.4 1 .8 label=Desk','bouquet top:Desk -.68 .4 color=#AC4161',
    'flower top:Desk .55 .1 color=#4455CC','post top:Desk .9 -.9 .11 1 .11 material=timber',
  ]});
  const [counter,bouquet,flower,post]=plan.args.items;
  assert.equal(counter.label,'Desk');
  assert.equal(post.kind,'box');
  assert.equal(post.y,1.5);
  for(const item of [bouquet,flower]){
    assert.equal(item.y,1);
    const group=makeProp(map,item,random(521),false);
    assert.ok(group.children.length<10);
    const span=new Box3().setFromObject(group,true).getSize(new Vector3());
    assert.ok(span.y>.4&&span.x>.16&&span.z>.16);
  }
  assert.equal(flower.color,'#4455CC');
});

test('ambiguous mounts and duplicate cast notes are explicit, bounded, revalidated choices',()=>{
  const p={world,actors:[{x:1,z:2,face:'custom',outfit:'tunic'}],items:[
    'table 0 0 0 2 .81 1 label=Desk','bouquet top:Desk .45 .09 -.2 color=#AA6611',
    'existing vendor','lantern .1 0 .4 .24 .58 material=brass','steps 2 0 -3 2 .5 1.2 steps=5 rise=.1',
  ]};
  assert.throws(()=>prepareDirect('set',p));
  const options=sceneChoices(p);
  assert.equal(options.length,2);
  assert.equal(p.items.length,5);
  const a=prepareDirect('set',options[0].input),b=prepareDirect('set',options[1].input);
  assert.equal(a.args.items.length,4);
  assert.notEqual(a.args.items[1].z,b.args.items[1].z);
  assert.equal(a.args.items[1].y,.81);
  assert.deepEqual(a.args.actors,p.actors);
  assert.equal(a.args.items[2].material,'patina');
  assert.equal(a.args.items[3].size[1],.5);
  assert.ok(!sceneChoices({...p,actors:[]})?.length);
  assert.ok(!sceneChoices({...p,items:[...p.items,'existing object']})?.length);
  assert.ok(!sceneChoices({...p,items:[...p.items,'lantern top:#1 0 .1']})?.length);
  assert.ok(!sceneChoices({...p,items:[...p.items,'box 1 1 1 path=invalid']})?.length);
  assert.throws(()=>prepareDirect('set',{items:['steps 0 0 0 1 .51 1 steps=5 rise=.1']}));
});

test('PS2 and PSX use different deterministic pigments on the same editable topology and GLB sampler',()=>{
  const design=finish=>({...compileWorkshop([
    'finish('+finish+')','bag=bevel(.64,.5,.27) | material(leather) | paint(#894764)',
    'medal=box(.08,.08,.04) | front(bag,0,.2) | material(metal)',
  ].join('\n')),name:'Case'});
  const old=design('psx'),modern=design('ps2');
  const compiled=[compile(old),compile(modern)];
  const maps=compiled.map(c=>{
    assert.ok(c.ok);
    const id=c.pieces.find(o=>o.part==='bag').material;
    return c.materials.find(t=>t.id===id).texture;
  });
  assert.equal(maps[0].filter,'nearest');
  assert.equal(maps[1].filter,'linear');
  assert.notDeepEqual(maps[0].rows,maps[1].rows);
  assert.deepEqual(compiled[0].pieces.map(p=>p.transform),compiled[1].pieces.map(p=>p.transform));
  for(const [model,filter] of [[old,9728],[modern,9729]]){
    const pack=exportGLB(model);
    assert.equal(pack.ok,true);
    const b=Buffer.from(pack.glb);
    const desc=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
    assert.ok(desc.samplers.some(s=>s.magFilter===filter));
    assert.deepEqual(pack.glb,exportGLB(JSON.parse(JSON.stringify(model))).glb);
  }
  const opts={width:116,height:128,views:['front']};
  const views=renderViews(modern,opts).views;
  assert.equal(views[0].data,renderViews(modern,opts).views[0].data);
  assert.notEqual(views[0].data,renderViews(old,opts).views[0].data);
  assert.deepEqual(views[0].visibility,renderViews(old,opts).views[0].visibility);
});

test('console surface finishes are bounded, stable and respect transparent texels',()=>{
  const swatch=Uint8ClampedArray.from({length:384},(_,i)=>i%4===3?(i%3?255:0):i*193%256);
  const images=[];
  for(const [art,id] of [['psx',7],['ps2',8]]){
    const a=swatch.slice(),b=swatch.slice();
    plate(a,12,8,art);plate(b,12,8,art);
    assert.deepEqual(a,b);
    assert.notDeepEqual(a,swatch);
    for(let i=3;i<swatch.length;i+=4)assert.equal(a[i],swatch[i]);
    images.push(a);
    const code=finishIndex({world:{art}});
    assert.equal(code,id);
    const fragment={fragmentShader:'#include <opaque_fragment>',uniforms:{}};
    injectFinish(fragment,{value:code});
    assert.equal(fragment.uniforms.rvFinish.value,code);
    assert.match(fragment.fragmentShader,/rvFinish > 7.5/);
  }
  assert.notDeepEqual(images[0],images[1]);
  assert.equal(finishIndex({}),0);
});

test('unassigned actor traits require an explicit recipient, never replace hair or discard program text',()=>{
  const base={items:['counter 0 0 0'],hairColor:'#813422',cut:'braid',facialHair:'none',
    actors:[{x:1,z:0,faceCustom:'comerciante'},{x:-1,z:0,faceCustom:'comprador'}]};
  const choices=sceneChoices(base);
  assert.equal(choices.length,2);
  assert.equal(choices[0].input.actors[0].cut,'braid');
  assert.equal(choices[1].input.actors[0].cut,undefined);
  assert.equal(prepareDirect('set',choices[1].input).args.actors[1].facialHair,'clean');
  assert.throws(()=>prepareDirect('set',base));
  assert.equal(base.actors[0].faceCustom,'comerciante');
  const existing=structuredClone(base);
  existing.actors[0].cut='short';
  assert.equal(sceneChoices(existing).length,1);
  existing.actors[1].faceCustom='function()';
  assert.ok(!sceneChoices(existing)?.length);
});

test('theme settings written beside the world move into it only if unambiguous',()=>{
  const p={world,orbit:'blood',weather:'mist',items:['column 0 0 -3 0 2.5 .16','vial 1 0 0 label=V','bouquet top:V 0 .1']};
  const {args}=prepareDirect('set',p);
  assert.deepEqual(args.world,{...world,orbit:'blood',weather:'mist'});
  assert.deepEqual(args.items[0].size,[.16,2.5,.16]);
  assert.equal(args.items[2].y,.28);
  assert.throws(()=>prepareDirect('set',{...p,world:{...world,weather:'stars'}}));
  assert.throws(()=>prepareDirect('set',{...p,items:['column 0 0 -3 0 2.5 0']}));
  assert.throws(()=>prepareDirect('set',{...p,items:['vial 0 0 0 label=X','torch top:X 0 0']}));
});

test('flare and hem controls change a continuous pattern while keeping shoe and face positions',()=>{
  const row={...actor,outfit:'overcoat',collar:'stand'};
  const small=makeActor(map,{...row,hem:.15,flare:0});
  const tall=makeActor(map,{...row,hem:.94,flare:1});
  const dimensions=g=>new Box3().setFromObject(g.children.find(p=>p.name.startsWith('Faldón plisado')),true);
  const a=dimensions(small),b=dimensions(tall);
  assert.ok(b.min.y>.05&&b.min.y<a.min.y-.3);
  assert.ok(b.max.x>a.max.x+.05);
  assert.deepEqual(small.children.at(-1).position,tall.children.at(-1).position);
  assert.throws(()=>ready({...row,flare:1.04}));
  const seated=makeActor(map,{...row,pose:'sit',hem:.9,flare:.7});
  assert.ok(dimensions(seated).min.y>0);
});

test('an abbreviated look resolves to the same hardware and lighting in the plan and the viewport',()=>{
  const short={world:{theme:'gothic',art:'psx'}};
  assert.deepEqual(effectiveLook(short,false),{era:'ps1',light:'night'});
  assert.deepEqual(effectiveLook({...short,era:'n64',light:'day'},true),{era:'ps1',light:'day'});
  assert.deepEqual(effectiveLook({era:'ps1',world:{art:'ps2',theme:'cinder'}},true),{era:'ps2',light:'dusk'});
  assert.deepEqual(effectiveLook({era:'n64',ground:'snow'},false),{era:'n64',light:'snow'});
  assert.deepEqual(effectiveLook({},true),{era:'ps2',light:'studio'});
  assert.equal(short.era,undefined);
});

test('a saved portrait lighting rig validates at all scales with the editor project reader',()=>{
  const camera={position:[0,1.68,1.5],target:[0,1.2,0],fov:36};
  for(const theme of ['gothic','cinder','wisp','fable',null]){
    for(const scale of [.55,1,1.35]){
      const stage={art:'ps2',...(theme?{theme}:{})};
      const l=lighting('night');
      directWorld(stage,37,'night',camera,l,false);
      l.points=portraitLights(stage,scale,-.36);
      assert.equal(l.points.length,2);
      assert.equal(l.points.some(p=>'halo' in p),false);
      const saved=JSON.parse(JSON.stringify(l));
      assert.deepEqual(validateToolArguments('set_lighting',saved),saved);
    }
  }
});

test('a shared gaze is independent of head pose, iris tone and skin geometry',()=>{
  const front=ready({...actor,look:37,nod:-9,features:{iris:'#11aaff'}});
  let turned=remixActor(front,null,'visage-gazeX',-.7);
  turned=remixActor(turned,null,'visage-gazeY',.42);
  turned=ready(remixActor(turned,null,'visage-irisScale',1.22));
  assert.equal(turned.look,37);
  assert.equal(turned.nod,-9);
  assert.equal(turned.features.iris,'#11aaff');
  assert.equal(portraitTraits(front).gazeX,0);
  assert.equal(portraitTraits(front).irisScale,1);
  assert.deepEqual(turned.visage,{gazeX:-.7,gazeY:.42,irisScale:1.22});
  assert.equal(portraitTraits(turned).gazeY,.42);
  const a=head(makeActor(map,front)),b=head(makeActor(map,turned));
  assert.deepEqual(a.geometry.attributes.position.array,b.geometry.attributes.position.array);
  assert.deepEqual(a.geometry.attributes.uv.array,b.geometry.attributes.uv.array);
  assert.deepEqual(validateToolArguments('design_actor',turned),turned);
  for(const [key,value] of [['gazeX',-1.1],['gazeY',1.01],['irisScale',1.23],['irisScale',.69],['irisScale','2']]){
    assert.throws(()=>validateToolArguments('design_actor',{...turned,visage:{[key]:value}}));
  }
});

test('ear paint follows both sides of the sculpt through different shapes, with PS1 keeping flat insets',()=>{
  for(const ears of ['pointed','long','droop']){
    for(const era of ['ps1','ps2']){
      const styles=[];
      const world={theme:'gothic',art:era==='ps1'?'psx':'ps2'};
      const ink=Object.assign(style=>{styles.push(style);return null;},{era,world});
      const a=makeActor(ink,{...actor,era,world,ears});
      const earMeshes=[];
      a.traverse(o=>{if(o.isMesh&&/^(?:Oreja|Pliegue de oreja)_/.test(o.parent.name))earMeshes.push(o);});
      assert.equal(earMeshes.length,4);
      assert.equal(styles.filter(x=>x==='concha'||x==='pinna').length,era==='ps1'?0:4);
      if(era==='ps2')for(const ear of earMeshes){
        const uv=ear.geometry.attributes.uv;
        assert.ok(uv.count>60);
        assert.ok(uv.array.every(v=>v>0&&v<1));
      }
    }
  }
});

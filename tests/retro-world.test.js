import { treeMesh, patchMesh, rockMesh } from '../src/modules/retro/nature.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { directWorld } from '../src/modules/retro/world-colors.js';
import { worldField } from '../src/modules/retro/world-spec.js';
import { paintSky } from '../src/modules/retro/sky-paint.js';
import { cragMesh, shardMesh, columnMesh } from '../src/modules/retro/landforms.js';
import { resolveSet } from '../src/modules/retro/layout.js';
import { assemblyCost } from '../src/modules/retro/assembly.js';
import { hungCloth } from '../src/modules/retro/cloth.js';
import { makeLights } from '../src/modules/viewport/scene-lighting.js';
import { addWorldEffects } from '../src/modules/retro/world-effects.js';
import { noiseField,fractal } from '../src/modules/retro/world-noise.js';
import { applySetChanges } from '../server/agent/set-drafts.js';

const camera={position:[3,3,7],target:[0,1.7,-2],fov:48};
const {palette,horizon,weather}=worldField.properties;

test('a set can mix sky, time, cloth, translucent prints and emitters without a template',()=>{
  const plan={items:[{kind:'cloth',cut:'fork',x:.5,z:0,size:[2,3,.4],material:'canvas'},
    {kind:'lathe',x:0,z:0,material:'crystal',glow:1,opacity:.66,profile:[[.2,0],[.4,1],[0,2]]}],
    actors:[{x:2,z:0,outfit:'tunic',gear:['cape','scarf']}],
    ground:'sand',light:'night',world:{palette:'meadow',horizon:'city',weather:'rain'}};
  const command=args=>validateToolArguments('compose_set',args);
  assert.deepEqual(command(plan),plan);
  const updated=applySetChanges(plan,{'/world/horizon':'peaks','/items/1/glow':2});
  assert.equal(command(updated).world.horizon,'peaks');
  assert.equal(plan.items[1].glow,1);
  for(const world of [{},{palette:'custom'},{horizon:'file://secret'},{seed:1},{weather:'rain',url:'x'},
    {haze:1.2},{sun:'external'}])assert.throws(()=>command({...plan,world}),{code:'VALIDATION_ERROR'});
  for(const fields of [{glow:-.5},{glow:4},{opacity:0},{opacity:1.1},{cut:'square',kind:'box'},{cut:'zip'}])
    assert.throws(()=>command({...plan,items:[{...plan.items[0],...fields}]}),{code:'VALIDATION_ERROR'});
});

test('each horizon has a distinct reproducible panorama, unaffected by previous builds',()=>{
  const choices=new Set(),seed=728;
  const light={points:[]};
  for(const [i,name] of horizon.enum.entries()){
    const options={horizon:name,palette:palette.enum[i%palette.enum.length],weather:weather.enum[i%weather.enum.length]};
    const world=directWorld(options,seed,'dusk',camera,light);
    assert.deepEqual(validateToolArguments('set_lighting',light).world,world);
    const pixels=paintSky(world,256,128);
    assert.equal(pixels.length,256*128*4);
    for(let n=3;n<pixels.length;n+=4)assert.equal(pixels[n],255);
    assert.deepEqual(pixels,paintSky(JSON.parse(JSON.stringify(world)),256,128));
    choices.add(String(pixels.slice(256*63*4,256*65*4)));
  }
  assert.equal(choices.size,horizon.enum.length);
  const noise=noiseField(seed);
  assert.ok(Math.abs(fractal(noise,-.2,1.2,21)-fractal(noise,20.8,1.2,21))<1e-8);
  const world=directWorld({palette:'moon',horizon:'clouds',weather:'stars'},seed,'night',camera,light);
  const a=paintSky(world,128,64);
  assert.notDeepEqual(a,paintSky({...world,seed:seed+1},128,64));
  assert.deepEqual(a,paintSky(world,128,64));
});

test('projection, distance and stored sky metadata remain finite at either camera pole',()=>{
  for(const position of [[0,100,0],[0,-100,0],[180,.1,-180]])for(const haze of [0,.5,1]){
    const lighting={points:[]};
    const world=directWorld({haze},1,'warm',{position,target:[0,0,0],fov:88},lighting);
    assert.ok(world.span>0&&Number.isFinite(world.bearing)&&Number.isFinite(world.elevation));
    assert.deepEqual(validateToolArguments('set_lighting',lighting),lighting);
    assert.equal(!!lighting.fog,haze!==0);
  }
});

test('cloth panels have closed nondegenerate surfaces and finite UVs in both eras',()=>{
  for(const low of [true,false])for(const cut of ['square','triangle','fork']){
    const {vertices,faces,uvs}=hungCloth([2,4,.34],cut,low);
    assert.equal(vertices.length,uvs.length);
    assert.ok(uvs.flat().every(v=>v>=0&&v<=1));
    const edges=new Map();
    for(const f of faces){
      const [a,b,c]=f.map(n=>new T.Vector3(...vertices[n]));
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-14);
      for(let i=0;i<3;i++){
        const a=f[i],b=f[(i+1)%3];
        const hash=Math.min(a,b)+'/'+Math.max(a,b);
        const [count,orientation]=edges.get(hash)??[0,0];
        edges.set(hash,[count+1,orientation+Math.sign(b-a)]);
      }
    }
    for(const pair of edges.values())assert.deepEqual(pair,[2,0]);
  }
});

test('removing a world restores mesh flags and renderer settings, even with bright halos',()=>{
  const lighting={points:[{at:[3,1,1],intensity:12,range:4,halo:1.2,color:'#66eeff'}]};
  directWorld({weather:'fireflies'},37,'night',camera,lighting);
  validateToolArguments('set_lighting',lighting);
  const stage=makeLights(lighting);
  const objects=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial());
  const floor=mesh.clone();floor.userData.isTerrain=true;
  const flags={enabled:false,type:T.BasicShadowMap},renderer={shadowMap:{...flags}};
  objects.add(mesh,floor);
  const remove=addWorldEffects(stage,lighting,renderer,objects);
  assert.equal(mesh.castShadow,true);assert.equal(mesh.receiveShadow,true);
  assert.equal(floor.castShadow,false);assert.equal(floor.receiveShadow,true);
  assert.equal(renderer.shadowMap.enabled,true);
  assert.ok(stage.getObjectByName('Resplandor'));assert.ok(stage.getObjectByName('Aire'));
  assert.ok(!makeLights(lighting,true).getObjectByName('Aire'));
  remove();
  assert.equal(stage.getObjectByName('Resplandor'),undefined);
  assert.equal(mesh.castShadow,false);assert.equal(floor.receiveShadow,false);
  assert.deepEqual(renderer.shadowMap,flags);
  lighting.world.sheltered=true;lighting.world.weather='rain';
  const restore=addWorldEffects(stage,lighting,renderer,objects);
  assert.equal(stage.getObjectByName('Aire'),undefined);
  restore();
  assert.deepEqual(renderer.shadowMap,flags);
  mesh.geometry.dispose();mesh.material.dispose();
});

test('caps and bases remain level and the rock shell follows the seed',()=>{
  const size=[3,6,2],height=6;
  for(const low of [false,true]){
    const shape=cragMesh(size,372,low);
    assert.deepEqual(cragMesh(size,372,low),shape);
    assert.notDeepEqual(cragMesh(size,98,low),shape);
    function vertical(mesh){
      const ys=mesh.vertices.map(p=>p[1]);
      return [Math.min(...ys),Math.max(...ys)];
    }
    assert.equal(vertical(shape.stone)[0],-height);
    assert.equal(vertical(shape.cap)[1],0);
    assert.equal(vertical(shape.stone)[1],vertical(shape.cap)[0]);
    for(const mesh of [shardMesh(size,low?6:9),columnMesh(size,low)]){
      assert.deepEqual(vertical(mesh),[0,height]);
      assert.ok(mesh.vertices.flat().every(Number.isFinite));
    }
  }
});

test('ornament and accent costs are included in copy expansion before building meshes',()=>{
  const plan={items:[{kind:'crag',x:0,z:0,def:'set'},
    {kind:'column',trim:'#fea',x:0,z:0,def:'set'},
    {kind:'box',panel:'grid',x:0,z:0,def:'set'},
    {kind:'copy',of:'set',x:0,z:0,repeat:12,step:[4,0]}]};
  assert.equal(assemblyCost(plan),(1+2+3+2)*12);
  assert.deepEqual(validateToolArguments('compose_set',plan),plan);
  for(const row of [{kind:'box',wall:.1},{kind:'column'},{kind:'box',opening:{width:.4,height:.3}}]){
    assert.throws(()=>validateToolArguments('compose_set',{items:[{x:0,z:0,panel:'port',...row}]}),/panel/);
  }
});

test('a standing traveler can be lifted out of a wide deck without moving an explicit camera or anchored actor',()=>{
  const deck={kind:'box',x:0,y:.5,z:0,size:[1.2,1,6],yaw:-20};
  const actor={x:0,y:0,z:0,yaw:171};
  const input={world:{palette:'gold'},camera:[0,3.8,5,0,1.9,-8],actors:[actor],items:[deck]};
  const {plan,adjustments}=resolveSet(input);
  assert.deepEqual(plan.camera,input.camera);
  assert.equal(adjustments.fits[0].kind,'footing');
  assert.equal(adjustments.fits[0].lift,true);
  assert.ok(Math.abs(plan.actors[0].y-.9975)<1e-4);
  assert.equal(actor.y,0);
  assert.equal(resolveSet(plan).plan.actors[0].y,plan.actors[0].y);
  for(const extra of [{snap:false},{world:undefined},{items:[{...deck,fit:false}]},
    {items:[{...deck,wall:.04}]},{items:[{...deck,size:[1,1,1]}]},
    {actors:[{...actor,targets:{leftHand:[0,1,.4]}}]}]){
    assert.equal(resolveSet({...input,...extra}).plan.actors[0].y,0);
  }
});

test('a three-coordinate eye frames the moving subject and the cast together, even across a floor',()=>{
  const plan={camera:[0,2,7],world:{palette:'coast',weather:'rain'},
    items:[{kind:'room',x:0,z:0,size:[12,3,7]},
      {kind:'window',x:-5.94,y:1,z:0,size:[.1,1.5,2]},
      {kind:'sphere',label:'L',x:-2,y:1.04,z:0}],
    actors:[{x:2,z:2}],slide:{part:'L',by:[0,.8,-1]}};
  const aligned=resolveSet(plan).plan;
  assert.deepEqual(aligned.camera,[0,2,7,0,1.2,.75]);
  assert.deepEqual(aligned.items[1].size,[2,1.5,.1]);
  assert.equal(aligned.items[1].yaw,90);
  assert.equal(plan.camera.length,3);
  assert.deepEqual(plan.items[1].size,[.1,1.5,2]);
});

test('cartridge art supports a canopy, wildflowers, rounded stones and flowing surfaces alongside old holiday trees',()=>{
  const plan={era:'n64',light:'day',world:{palette:'meadow',weather:'petals'},items:[
    {kind:'tree',x:-3,z:0},{kind:'oak',x:3,z:-2,color:'#fdacba',trim:'#984'},
    {kind:'rock',x:3,z:1},{kind:'patch',trim:'#ffc',x:1,z:0,repeat:3,step:[1,0]},
    {kind:'cloth',x:0,z:-5,material:'flow'}]};
  assert.doesNotThrow(()=>validateToolArguments('compose_set',plan));
  assert.equal(assemblyCost(plan),11);
  assert.throws(()=>validateToolArguments('compose_set',{...plan,era:'handheld'}));
  for(const low of [true,false]){
    const make=seed=>[...treeMesh([4,5,4],seed,low),rockMesh([3,5,2],seed,low),...patchMesh([2,1,1],seed,true)];
    const first=make(8);
    assert.deepEqual(make(8),first);
    for(const [i,{vertices,faces,uvs}] of first.entries()){
      assert.notDeepEqual(vertices,make(10)[i].vertices);
      assert.equal(vertices.length,uvs.length);
      assert.ok(vertices.flat().every(Number.isFinite));
      assert.ok(uvs.flat().every(n=>n>=0&&n<=1));
      let volume=0;
      for(const face of faces){
        const [a,b,c]=face.map(n=>new T.Vector3(...vertices[n]));
        volume+=a.dot(b.clone().cross(c));
        assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-18);
      }
      assert.ok(volume>0,'outward winding');
    }
  }
});

test('two feet find the bridge deck and safe rock summit but never the outer lip or rails',()=>{
  const landing=(o,x=0)=>resolveSet({items:[o],actors:[{x,z:0}],world:{palette:'meadow'}}).plan.actors[0];
  const bridge={kind:'bridge',x:0,z:0,size:[2,2.28,7.33]};
  const top={kind:'crag',x:0,y:.6,z:0,size:[5,6,5]};
  assert.equal(landing(bridge).targets.rightFoot[1],.4545);
  assert.equal(landing(top).targets.leftFoot[1],.6005);
  assert.equal(landing(bridge,.93).targets,undefined);
  assert.equal(landing(top,1.79).targets,undefined);
  assert.equal(landing({...bridge,fit:false}).targets,undefined);
});

test('reflected lights follow the camera only on a visible horizontal floor and are released with their rig',()=>{
  const l={points:[{at:[3,2,1],color:'#aff',intensity:16,range:5,halo:1.5}]};
  const world=directWorld({palette:'neon',weather:'rain'},44,'night',camera,l,true);
  world.sheen=.7;
  assert.doesNotThrow(()=>validateToolArguments('set_lighting',l));
  const rig=makeLights(l),objects=new T.Group();
  const floor=new T.Mesh(new T.PlaneGeometry(10,10),new T.MeshBasicMaterial());
  floor.userData.isTerrain=true;
  objects.add(floor);
  const cleanup=addWorldEffects(rig,l,null,objects);
  const mark=rig.getObjectByName('Reflejo');
  const eye=new T.PerspectiveCamera();
  eye.position.set(1,2,7);
  const update=()=>mark.onBeforeRender(null,null,eye);
  update();
  assert.equal(mark.position.x,2);
  assert.equal(mark.position.z,4);
  eye.position.set(0,4,0);
  update();
  assert.equal(mark.position.x,2);
  assert.ok(mark.material.opacity>0);
  floor.visible=false;
  update();
  assert.equal(mark.material.opacity,0);
  floor.visible=true;
  floor.rotation.z=.3;floor.updateMatrixWorld();
  update();
  assert.equal(mark.material.opacity,0);
  objects.remove(floor);
  update();
  assert.equal(mark.material.opacity,0);
  cleanup();
  assert.equal(rig.getObjectByName('Reflejo'),undefined);
});

test('the rain layer uses seeded, fading strokes of bounded length and never enters export',()=>{
  const sample=seed=>{
    const settings={points:[]};
    directWorld({weather:'rain'},seed,'night',camera,settings,true);
    const stage=makeLights(settings);
    const remove=addWorldEffects(stage,settings,null,new T.Group());
    const air=stage.getObjectByName('Aire');
    assert.ok(air?.isLineSegments);
    const {position,color}=air.geometry.attributes;
    assert.equal(position.count%2,0);
    assert.ok(position.count>0 && position.count<=4096);
    assert.equal(color.count,position.count);
    assert.equal(color.itemSize,4);
    for(let i=0;i<position.count;i+=2){
      const a=new T.Vector3().fromBufferAttribute(position,i);
      const b=new T.Vector3().fromBufferAttribute(position,i+1);
      assert.ok(a.y<b.y && a.distanceTo(b)<.5);
      assert.ok(color.getW(i)>color.getW(i+1));
    }
    const strokes=position.array.slice();
    assert.equal(makeLights(settings,true).getObjectByName('Aire'),undefined);
    let disposed=0;
    for(const obj of [air.geometry,air.material])obj.addEventListener('dispose',()=>disposed++);
    remove();
    assert.equal(disposed,2);
    assert.equal(stage.getObjectByName('Aire'),undefined);
    return strokes;
  };
  assert.deepEqual(sample(121),sample(121));
  assert.notDeepEqual(sample(22),sample(121));
});

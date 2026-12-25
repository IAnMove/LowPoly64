import {test, expect} from '@playwright/test';
import {limitSoftwareRendering} from './helpers/scene-rendering.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

test('scenery, an actor and an optional hero survive editing, save, reopen and export',async({page})=>{
  test.setTimeout(280000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',m=>{if(/Light direction may be lost|Shader Error/.test(m.text()))errors.push(m.text());});
  await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__,null,{timeout:160000});
  const result=await page.evaluate(async()=>{
    const {replay}=await import('/src/modules/retro/plan-panel.js');
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const {glbArtifact}=await import('/src/modules/agent/glb-artifact.js');
    const {editLighting,sceneSettings}=await import('/src/modules/viewport/scene-settings.js');
    const {state:s}=await import('/src/modules/shared/state.js');
    const {undo,redo}=await import('/src/modules/shared/undo.js');
    const args={world:{art:'cel',palette:'jade',horizon:'spires',weather:'aurora'},light:'night',seed:2847,
      era:'n64',camera:[1,2.4,8,0,1.8,-1],ground:'water',
      actors:[{x:-1,z:1,gear:['cape','circlet'],cut:'braid',shoes:'boots',outfit:'tunic'}],items:[
        {kind:'loft',def:'shell',profile:[[-1,.1,.1,0],[0,.8,.67,.2],[1,.13,.06,0]],
          x:0,y:0,z:0,finish:{pattern:'brocade'},color:'#56ad7f',trim:'#f9a'},
        {kind:'shard',x:0,y:.54,z:0,def:'shell',glow:1.55,opacity:.71},
        {kind:'copy',of:'shell',label:'orb',x:1,y:2.2,z:-1,yaw:45},
        {kind:'coil',x:-4,z:-7,y:-1,size:[2,4,2],turns:3,trim:'#fab',radius:.23,taper:.04,finish:{pattern:'scale'}},
        {kind:'sweep',x:-2,z:-6,profile:[[0,0,0,0],[1,2,.3,.2],[1,2.4,1,.13]],finish:{pattern:'seal'}},
        {kind:'roof',x:-4,y:3,z:-7,color:'#568',trim:'#f9a',size:[2,2,2],roofShape:'dome'},
        {kind:'sign',x:3,z:-2,finish:{text:'TALLER',pattern:'grid'},color:'#a35'},
      ]};
    function reflection(){
      const surface=s.stage.rig?.getObjectByName('Reflejo del entorno');
      if(!surface)return {pixels:0};
      const t=surface.getRenderTarget();
      const p=new Uint8Array(t.width*t.height*4);
      s.renderer.readRenderTargetPixels(t,0,0,t.width,t.height,p);
      return {pixels:new Set(new Uint32Array(p.buffer)).size,opacity:surface.material.uniforms.opacity.value,
        picked:!!s.userObjects.getObjectByName(surface.name),size:[t.width,t.height]};
    }
    function inspect(){
      const sky=s.scene.background.image;
      const names=[],colors=[],soft=[],loft=[],glow=[];
      let triangles=0,meshes=0;
      s.userObjects.traverse(mesh=>{
        if(!mesh.isMesh)return;
        meshes++;
        triangles+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3;
        const t=mesh.material.map;
        if(t?.userData.retroFilter==='soft')soft.push([t.minFilter,t.magFilter,t.image.width,t.image.height]);
        if(mesh.material.isMeshBasicMaterial)glow.push(mesh.material.opacity);
        if(mesh.geometry.attributes.color)colors.push(mesh.geometry.attributes.color.count);
        if(mesh.name.includes('Secciones')||mesh.parent.name.includes('Secciones'))loft.push(mesh.geometry.attributes.position.count);
        names.push(mesh.name);
      });
      return {world:s.stage.lighting.world,settings:sceneSettings(),sky:[sky.width,sky.height],names,colors,soft,loft,glow,
        triangles,meshes,helpers:s.stage.rig?.getObjectByName('Retrovisor_Atmosphere')?.children.length??0,shadows:s.renderer.shadowMap.enabled};
    }
    const original=JSON.stringify(args);
    const info=await replay({command:'compose_set',args});
    const before=inspect();
    const signature=()=>{
      const values=[];
      s.userObjects.traverse(mesh=>{
        const img=mesh.material?.map?.image;
        if(!img?.width)return;
        const c=document.createElement('canvas');
        // At full size: browsers may shrink a canvas and a loaded image differently.
        c.width=img.width;c.height=img.height;
        const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
        values.push(Array.from(ctx.getImageData(0,0,c.width,c.height).data).reduce((a,b)=>(Math.imul(a,31)+b)>>>0,1));
      });
      return values;
    };
    s.renderer.render(s.scene,s.camera);
    const colors=signature(),mirror=reflection();
    const saved=JSON.parse(JSON.stringify(serializeScene()));
    editLighting({reset:true});
    const plain=!s.stage.lighting&&!s.stage.rig;
    undo();
    const restored=inspect().world;
    redo();
    const reset=!s.stage.rig;
    await deserializeScene(saved);
    const after=inspect();
    s.renderer.render(s.scene,s.camera);
    const painted=signature(),reloaded=reflection();
    const group=s.userObjects.clone();
    const {attachSceneSettings}=await import('/src/modules/viewport/scene-settings.js');
    attachSceneSettings(group);
    const file=await glbArtifact(group,'scene');
    const buffer=Uint8Array.from(atob(file.data),b=>b.charCodeAt(0));
    const length=new DataView(buffer.buffer).getUint32(12,true);
    const gltf=JSON.parse(new TextDecoder().decode(buffer.slice(20,20+length)));
    const framed=await replay({command:'compose_set',args:{...args,hero:'orb'}});
    return {mirror,reloaded,plain,colors,painted,restored,reset,before,after,info:info.pieces,framing:framed.framing,
      sameInput:JSON.stringify(args)===original,meshes:gltf.nodes.filter(n=>n.mesh!=null).length,
      cameras:gltf.cameras.length,lights:gltf.extensions?.KHR_lights_punctual?.lights?.length??0,
      external:gltf.images.filter(img=>img.uri!=null).length,weather:gltf.nodes.some(n=>n.name==='Retrovisor_Atmosphere')};
  });
  const {before,after}=result;
  expect(result.plain&&result.reset&&result.sameInput).toBe(true);
  expect(result.restored).toEqual(before.world);
  expect(before.sky).toEqual([2048,1024]);
  expect(before.meshes).toBe(result.info);
  for(const stats of [result.mirror,result.reloaded]){
    expect(stats.size).toEqual([384,320]);
    expect(stats.picked).toBe(false);
    expect(stats.pixels).toBeGreaterThan(100);
    expect(stats.opacity).toBeGreaterThan(.5);
  }
  expect(result.colors.length).toBeGreaterThan(5);
  expect(result.painted).toEqual(result.colors);
  expect(before.world.art).toBe('cel');
  expect(before.world.horizon).toBe('spires');
  expect(before.world.weather).toBe('aurora');
  expect(before.helpers).toBeGreaterThan(1);
  expect(before.shadows).toBe(true);
  expect(before.soft.length).toBeGreaterThan(4);
  expect(before.loft.length).toBeGreaterThan(0);
  expect(before.glow).toContain(.71);
  expect(after.world).toEqual(before.world);
  expect(after.soft).toEqual(before.soft);
  expect(after.glow).toEqual(before.glow);
  expect(after.colors).toEqual(before.colors);
  expect(after.meshes).toBe(before.meshes);
  expect(after.triangles).toBe(before.triangles);
  expect(after.helpers).toEqual(before.helpers);
  expect(result.framing.tried).toBeGreaterThan(2);
  expect(result.cameras).toBe(1);
  expect(result.lights).toBeGreaterThan(1);
  expect(result.external).toBe(0);
  expect(result.weather).toBe(false);
  expect(result.meshes).toBe(before.meshes);
  expect(errors).toEqual([]);
});

test('sized facades, fronds, lamps and transparent halls retain their geometry and materials on export',async({page})=>{
  test.setTimeout(290000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__,null,{timeout:145000});
  const result=await page.evaluate(async()=>{
    const {replay}=await import('/src/modules/retro/plan-panel.js');
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const {glbArtifact}=await import('/src/modules/agent/glb-artifact.js');
    const {state:s}=await import('/src/modules/shared/state.js');
    const args={world:{art:'ink',palette:'gold',horizon:'terraces'},ground:'none',light:'dusk',era:'ps1',seed:82,
      camera:[1,1.8,5.9,0,1.6,0],items:[
        {kind:'apartment',x:2,z:-12,size:[5.5,8,4],roofShape:'gable',trim:'#924',color:'#fac'},
        {kind:'room',x:0,z:0,size:[14,8,14],material:'glass',trim:'#356'},
        {kind:'palm',x:-3,z:0,size:[3,4,3],trim:'#753',color:'#462'},
        {kind:'lamp',x:3,z:-1,height:2.4,radius:.05,color:'#fd9'},
        {kind:'cone',x:1,y:.3,z:.5,height:.6,radius:.3,taper:.43,material:'metal'},
        {kind:'pole',x:0,z:0,height:2.1,radius:.09,color:'#345'},
      ]};
    const info=await replay({command:'compose_set',args});
    function read(){
      const details=[];
      s.userObjects.updateMatrixWorld(true);
      s.userObjects.traverse(o=>{
        if(!o.isMesh)return;
        const g=o.geometry;
        g.computeBoundingBox();
        const b=g.boundingBox.clone().applyMatrix4(o.matrixWorld);
        const box=[...b.min.toArray(),...b.max.toArray()].map(n=>+n.toFixed(5));
        details.push([box,!!o.material.map,Number(o.material.opacity.toFixed(3)),o.material.transparent]);
      });
      return details;
    }
    const before=read();
    await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
    const after=read();
    const file=await glbArtifact(s.userObjects.clone(),'scene');
    const buffer=Uint8Array.from(atob(file.data),b=>b.charCodeAt(0));
    const length=new DataView(buffer.buffer).getUint32(12,true);
    const gltf=JSON.parse(new TextDecoder().decode(buffer.slice(20,20+length)));
    return {before,after,pieces:info.pieces,meshes:gltf.nodes.filter(n=>n.mesh!=null).length,
      glass:gltf.materials.some(m=>m.alphaMode==='BLEND'&&m.pbrMetallicRoughness.baseColorFactor?.[3]<.38),
      external:gltf.images.filter(img=>img.uri!=null).length};
  });
  expect(result.before).toHaveLength(result.pieces);
  expect(result.before.filter(row=>row[1]).length).toBeGreaterThan(10);
  expect(result.before.filter(row=>row[2]<1&&row[3])).toHaveLength(1);
  expect(result.after).toEqual(result.before);
  expect(result.meshes).toBe(result.pieces);
  expect(result.glass).toBe(true);
  expect(result.external).toBe(0);
  expect(errors).toEqual([]);
});

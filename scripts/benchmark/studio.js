// The report rebuilds a staged plan with Retrovisor's actual camera, sky
// and lights. Props are viewed in the shared game asset studio.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStage } from '../game-demo/stage.js';
import { buildRetro } from '../../src/modules/retro/build.js';
import { applySky, makeLights } from '../../src/modules/viewport/scene-lighting.js';

export function pose(item) {
  return item.body==='parts'?[.245,.12]:[.46,.24];
}

export async function buildSet(plan) {
  // Everything in this call is validated, local JSON. There is no request
  // for a model, texture URL or project file when opening the viewer.
  const {groups,view}=await buildRetro(plan.command,structuredClone(plan.args),1);
  const scene=new T.Scene(),group=new T.Group();
  group.name=plan.args.name || 'Retrovisor';
  group.add(...groups);
  const camera=new T.PerspectiveCamera(view.camera.fov,1,.005,600);
  camera.position.fromArray(view.camera.position);
  camera.lookAt(...view.camera.target);
  applySky(scene,view.lighting);
  scene.add(group,makeLights(view.lighting));
  return {scene,group,camera,view};
}

export function inspectStage(prop,stage) {
  let studio,renderer,orbit,active,token=0;
  let playing=true;
  const draw=()=>{
    if(!active)return;
    const w=stage.clientWidth;
    if(!w)return;
    if(stage.width!==Math.round(w*renderer.getPixelRatio())) renderer.setSize(w,w,false);
    renderer.render(active.scene,active.camera);
  };
  new ResizeObserver(draw).observe(stage);
  function close() {
    token++;
    studio?.play(false);
    orbit?.dispose();
    if(active) {
      const maps=new Set();
      active.scene.traverse(obj=>{
        obj.geometry?.dispose();
        for(const m of [obj.material].flat()) if(m) {
          for(const map of Object.values(m))if(map?.isTexture)maps.add(map);
          m.dispose();
        }
      });
      for(const map of maps)map.dispose();
      active.scene.background?.dispose?.();
      active=null;
      renderer.renderLists.dispose();
    }
  }
  return {
    close,
    reset() { if(active)orbit.reset();else studio?.view(); },
    view(angles) { if(!active)studio?.view(angles); },
    play(value) { playing=value; if(!active)studio?.play(value); },
    async show(model) {
      close();
      const session=token;
      prop.hidden=Boolean(model.set);
      stage.hidden=!prop.hidden;
      if(!model.set) {
        studio??=createStage(prop);
        await studio.show(model,['game']);
        if(session!==token)return;
        studio.reset();
        studio.play(playing);
        return;
      }
      renderer??=new T.WebGLRenderer({canvas:stage,antialias:true,preserveDrawingBuffer:true});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,2));
      const next=await buildSet(model.set);
      if(session!==token)return;
      active=next;
      orbit=new OrbitControls(active.camera,stage);
      orbit.target.fromArray(active.view.camera.target);
      orbit.rotateSpeed=.55;
      orbit.minDistance=.12;
      orbit.maxDistance=160;
      orbit.update();
      orbit.saveState();
      orbit.addEventListener('change',draw);
      draw();
    },
  };
}

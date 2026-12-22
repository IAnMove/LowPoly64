// Two models under one camera: the editable pieces and the fused result.
import { AnimationMixer, Box3, LoopOnce, LoopRepeat, MathUtils, PerspectiveCamera, PMREMGenerator, Vector3 } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createPreviewRenderer, previewScene } from './object-preview.js';
import { disposeObject } from './object-review.js';

export function skinView(canvas){
  const renderer=createPreviewRenderer(canvas),camera=new PerspectiveCamera(30,1,.05,200),controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const slots=[undefined,undefined];let room,mixer,action,last=0,running=true,framed=false;
  const draw=()=>{
    const {clientWidth:w,clientHeight:h}=canvas;
    if(!w||!h)return;
    const ratio=renderer.getPixelRatio();
    if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))renderer.setSize(w,h,false);
    const half=Math.floor(w/2);camera.aspect=half/h;camera.updateProjectionMatrix();
    renderer.setScissorTest(true);
    slots.forEach((slot,i)=>{
      renderer.setViewport(i*half,0,half,h);renderer.setScissor(i*half,0,half,h);
      if(slot)renderer.render(slot.scene,camera);else{renderer.setClearColor(0x141820);renderer.clear();}
    });
  };
  const frame=t=>{
    if(!running)return;
    mixer?.update(Math.min(.05,(t-last)/1000));last=t;controls.update();draw();requestAnimationFrame(frame);
  };
  const clear=i=>{if(slots[i]){slots[i].scene.remove(slots[i].group);disposeObject(slots[i].group);slots[i]=undefined;}};
  requestAnimationFrame(frame);
  return {
    show(i,group,clips){
      clear(i);
      if(!group)return;
      const scene=previewScene(group);slots[i]={group,scene};
      // Metal only shows what it reflects, so those maps need a room around.
      let maps=false;group.traverse(o=>{if(o.material?.normalMap)maps=true;});
      if(maps){
        room??=new PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;
        scene.environment=room;scene.environmentIntensity=.55;scene.traverse(o=>{if(o.isHemisphereLight)o.intensity*=.55;});
      }
      if(i===1){mixer=new AnimationMixer(group);action=undefined;slots[1].clips=clips??[];}
      if(framed&&i===1)return;
      const box=new Box3().setFromObject(group,true),size=box.getSize(new Vector3()),centre=box.getCenter(new Vector3());
      const span=Math.max(size.y,Math.hypot(size.x,size.z))*.62;
      controls.target.copy(centre);camera.position.copy(centre).add(new Vector3(.5,.22,1).setLength(span/Math.sin(MathUtils.degToRad(15))));
      controls.minDistance=span;controls.maxDistance=span*12;framed=true;
    },
    reframe(){framed=false;},
    play(name){
      const clip=slots[1]?.clips.find(c=>c.name===name);
      if(!clip){mixer?.stopAllAction();action=undefined;return;}
      const next=mixer.clipAction(clip),once=clip.userData?.loop===false;
      next.reset().setLoop(once?LoopOnce:LoopRepeat,once?1:Infinity);next.clampWhenFinished=once;
      if(action&&action!==next)next.crossFadeFrom(action,.18,false);
      next.play();action=next;
    },
    dispose(){running=false;controls.dispose();clear(0);clear(1);room?.dispose();renderer.dispose();renderer.forceContextLoss();},
  };
}

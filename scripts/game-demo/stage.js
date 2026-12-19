import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { studioReflection } from '../../src/modules/shared/game-material.js';

const loader = new GLTFLoader();

export function binary(base64) {
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i=0; i<raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function light(scene,x,y,z,color,intensity) {
  const sun = new T.DirectionalLight(color,intensity);
  sun.position.set(x,y,z);
  scene.add(sun);
  return sun;
}

function release(take) {
  take.mixer?.stopAllAction();
  const materials = new Set(), textures = new Set();
  take.scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    materials.add(mesh.material);
  });
  for (const material of materials) {
    for (const item of Object.values(material)) if (item?.isTexture) textures.add(item);
    material.dispose();
  }
  for (const item of textures) {
    item.dispose();
    item.image?.close?.();
  }
  take.key.shadow.dispose();
}

async function load(model,look) {
  const gltf = await loader.parseAsync(binary(model.looks[look].glb).buffer,'');
  const root = gltf.scene;
  const scene = new T.Scene();
  scene.environment = studioReflection();
  scene.environmentIntensity = .58;
  const box = new T.Box3().setFromObject(root,true);
  const center = box.getCenter(new T.Vector3());
  const radius = box.getSize(new T.Vector3()).length() / 2;
  const group = new T.Group();
  group.position.copy(center).multiplyScalar(-1/radius);
  group.scale.setScalar(1/radius);
  group.add(root);
  scene.add(group);
  root.traverse(m => {
    if (m.isMesh) m.castShadow = m.receiveShadow = true;
  });
  const hemi = new T.HemisphereLight(0xfffaff,0xd3c5c7,1.43);
  scene.add(hemi);
  const key = light(scene,-4,7,5,0xffedda,2.38);
  light(scene,5,3,-4,0xa7d7ff,2.12);
  light(scene,3,2,4,0xc3e6ff,.55);
  key.castShadow = true;
  const shadow = key.shadow;
  Object.assign(shadow.camera,{left:-1.25,right:1.25,top:1.25,bottom:-1.25,near:.01,far:20});
  shadow.camera.updateProjectionMatrix();
  shadow.mapSize.set(1280,1280);
  shadow.bias = -.0002;
  shadow.normalBias = .002;
  shadow.radius = 3;
  const floor = new T.Mesh(new T.PlaneGeometry(10,10),new T.ShadowMaterial({opacity:.27}));
  floor.rotation.x = -Math.PI/2;
  floor.position.y = (box.min.y-center.y)/radius-.0005;
  floor.receiveShadow = true;
  scene.add(floor);
  const mixer = gltf.animations.length ? new T.AnimationMixer(root) : null;
  if (mixer) mixer.clipAction(gltf.animations[0]).play();
  group.updateMatrixWorld(true);
  return {scene, root, group, key, hemi, floor, mixer};
}

// Measure the projected silhouette in the rest pose. The same framing is
// used for both sides, independent of which side is currently visible.
function fit(take,[yaw,tilt]) {
  const camera = new T.OrthographicCamera(-1,1,1,-1,.01,20);
  camera.position.set(Math.sin(yaw),tilt,Math.cos(yaw)).normalize().multiplyScalar(5);
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  const bounds = new T.Box3(), v = new T.Vector3();
  take.group.traverse(m => {
    if (!m.isMesh) return;
    const pos = m.geometry.getAttribute('position');
    const matrix = new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,m.matrixWorld);
    for(let i=0;i<pos.count;i++) bounds.expandByPoint(v.fromBufferAttribute(pos,i).applyMatrix4(matrix));
  });
  const target = bounds.getCenter(v);
  target.z = -5;
  target.applyMatrix4(camera.matrixWorld);
  return {target, direction:camera.position, size:bounds.getSize(new T.Vector3())};
}

export function createStage(canvas) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setClearColor(0,0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const camera = new T.OrthographicCamera(-1,1,1,-1,.01,20);
  const orbit = new OrbitControls(camera,canvas);
  orbit.enablePan = false;
  orbit.minZoom = .5;
  orbit.maxZoom = 5;
  orbit.rotateSpeed = .59;
  orbit.zoomSpeed = .91;
  const wireframe = new T.MeshBasicMaterial({wireframe:true,color:0x9fe5f7});
  let w=1, h=1, elapsed=0, generation=0, current, frame, rows=[];
  let split=.5, lit=false, wire=false, playing=true;
  let dirty = true;
  orbit.addEventListener('change', () => { dirty=true; });

  function resize() {
    w=canvas.clientWidth;
    h=canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,2));
    renderer.setSize(w,h,false);
    if (!frame) return;
    const pad = w > 720 ? .80 : .90;
    const scale = Math.min(w*pad/frame.size.x,h*.90/frame.size.y);
    camera.top = h/(2*scale);
    camera.bottom = -camera.top;
    camera.right = w/(2*scale);
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    dirty=true;
  }
  new ResizeObserver(resize).observe(canvas);
  function reset() {
    if (!frame) return;
    orbit.target.copy(frame.target);
    camera.position.copy(frame.direction).add(frame.target);
    camera.zoom = 1;
    orbit.update();
    resize();
  }
  function appearance() {
    for (const {key,hemi,scene,floor} of rows) {
      key.position.set(lit?5:-4,lit?2.3:7,5);
      key.color.set(lit?0xbdd5ff:0xffedda);
      key.intensity = lit?3.2:2.38;
      hemi.intensity = lit?.56:1.43;
      scene.environmentRotation.y = lit?1.48:0;
      scene.environmentIntensity = lit?.38:.58;
      scene.overrideMaterial = wire ? wireframe : null;
      floor.visible = !wire;
      key.castShadow = !wire;
    }
    dirty=true;
  }
  function draw() {
    if (!rows.length || !w || !h) return;
    const divider = Math.round(split*w);
    renderer.setScissorTest(rows.length > 1);
    for (const [i,row] of rows.entries()) {
      if (rows.length > 1) renderer.setScissor(i ? divider : 0,0,i ? w-divider : divider,h);
      row.mixer?.setTime(elapsed);
      row.floor.visible = !wire && camera.position.y >= row.floor.position.y;
      renderer.render(row.scene,camera);
    }
    renderer.setScissorTest(false);
    dirty=false;
  }
  let prior=0;
  renderer.setAnimationLoop(time => {
    const delta = Math.min((time-prior)/1000,.1);
    prior = time;
    if (document.hidden) return;
    if (playing && rows.some(r => r.mixer)) {
      elapsed+=delta;
      dirty=true;
    }
    if (dirty) draw();
  });
  return {
    reset,
    view(angles) {
      if (!current || !rows.length) return;
      frame=fit(rows[0],angles??current.view);
      reset();
      draw();
    },
    play(value) { playing=value; },
    light(value) { lit=value; appearance(); },
    wire(value) { wire=value; appearance(); },
    divide(value) { split=value; dirty=true; },
    async show(model,looks) {
      const job = ++generation;
      const next = [];
      try {
        for (const look of looks) {
          next.push(await load(model,look));
          if (job !== generation) {
            next.forEach(release);
            return false;
          }
        }
      } catch (error) {
        next.forEach(release);
        if (job !== generation) return false;
        throw error;
      }
      rows.forEach(release);
      rows = next;
      if (current !== model) {
        current=model;
        elapsed=0;
        frame=fit(rows[0],model.view);
        reset();
      }
      appearance();
      draw();
      return true;
    },
  };
}

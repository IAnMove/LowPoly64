// Pictures of the Retro characters, 144x112, taken from the real GLB files.
//
//   node scripts/build-figure-thumbnails.mjs            every character
//   node scripts/build-figure-thumbnails.mjs hero mage  only these
//   node scripts/build-figure-thumbnails.mjs --glb DIR  keep or reuse the GLB files in DIR
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { figure, skinGLB } from '../object-api.js';
import { catalogFigure, figureIds } from '../src/data/figures/index.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'public/template-thumbnails/retro');
const args=process.argv.slice(2),at=args.indexOf('--glb'),keep=at>=0?path.resolve(args.splice(at,2)[1]):undefined;
const ids=args.length?args:figureIds,unknown=ids.filter(id=>!figureIds.includes(id));
if(unknown.length){console.error('Unknown: '+unknown.join(', '));process.exit(2);}

function model(id){
  const ready=keep&&path.join(keep,id+'.glb');
  if(ready&&fs.existsSync(ready))return fs.readFileSync(ready);
  const drawn=figure(catalogFigure(id)),built=drawn.ok?skinGLB(drawn.design,{look:'ps2',joints:drawn.joints}):drawn;
  if(!built.ok)throw Error(id+': '+built.issues[0]?.suggestion);
  if(ready){fs.mkdirSync(keep,{recursive:true});fs.writeFileSync(ready,built.glb);}
  return Buffer.from(built.glb);
}
const page=`<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js"}}</script><script type="module">
import * as T from 'three';import {GLTFLoader} from '/three/examples/jsm/loaders/GLTFLoader.js';
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(576,448);r.outputColorSpace=T.SRGBColorSpace;
const small=document.createElement('canvas');small.width=144;small.height=112;const c=small.getContext('2d');c.imageSmoothingQuality='high';
window.shot=async url=>{
  const {scene:m,animations}=await new GLTFLoader().loadAsync(url),s=new T.Scene();s.background=new T.Color('#182231');s.add(m);
  s.add(new T.HemisphereLight('#e4ecff','#8a7766',2.1));const key=new T.DirectionalLight('#fff3dc',2.5);key.position.set(2,5,6);s.add(key);
  const rim=new T.DirectionalLight('#8fb4ff',1.6);rim.position.set(-4,3,-5);s.add(rim);
  const idle=animations.find(a=>a.name==='idle'),mix=new T.AnimationMixer(m);mix.clipAction(idle).play();mix.setTime(.4);m.updateMatrixWorld(true);
  const cam=new T.PerspectiveCamera(24,144/112,.01,99);cam.position.set(2.6,1.1,6);
  const box=new T.Box3().setFromObject(m,true),mid=box.getCenter(new T.Vector3());cam.position.normalize().multiplyScalar(box.getSize(new T.Vector3()).length()*2.6).add(mid);cam.lookAt(mid);cam.updateMatrixWorld();
  // Fit the silhouette as it is seen, with its pose.
  const lo=[9,9],hi=[-9,-9],v=new T.Vector3();
  m.traverse(o=>{if(!o.isMesh)return;const n=o.geometry.attributes.position.count;for(let i=0;i<n;i++){o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld).project(cam);[v.x,v.y].forEach((q,a)=>{lo[a]=Math.min(lo[a],q);hi[a]=Math.max(hi[a],q);});}});
  const zoom=1.84/Math.max(hi[0]-lo[0],hi[1]-lo[1]);cam.zoom=zoom;cam.updateProjectionMatrix();
  cam.projectionMatrix.premultiply(new T.Matrix4().makeTranslation(-(lo[0]+hi[0])/2*zoom,-(lo[1]+hi[1])/2*zoom,0));cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  r.render(s,cam);c.drawImage(r.domElement,0,0,144,112);return small.toDataURL('image/webp',.86);
};window.ready=1;</script>`;
// Only what the page needs, by its exact name.
const three=path.join(root,'node_modules/three'),library=new Map(['build','examples/jsm/loaders','examples/jsm/utils'].flatMap(dir=>
  fs.readdirSync(path.join(three,dir)).filter(name=>name.endsWith('.js')).map(name=>['/three/'+dir+'/'+name,path.join(three,dir,name)])));
const server=http.createServer((q,s)=>{
  const url=q.url.split('?')[0],id=ids.find(name=>url==='/glb/'+name),file=library.get(url);
  try{
    if(url==='/'){s.setHeader('content-type','text/html');s.end(page);}
    else if(id)s.end(model(id));
    else if(file){s.setHeader('content-type','text/javascript');s.end(fs.readFileSync(file));}
    else{s.statusCode=404;s.end();}
  }catch(error){console.error(error);s.statusCode=500;s.end();}
});
await new Promise(ready=>{server.listen(0,'127.0.0.1',ready);});
const browser=await chromium.launch({...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{}),args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const tab=await browser.newPage();await tab.goto('http://127.0.0.1:'+server.address().port+'/');await tab.waitForFunction('window.ready');
  fs.mkdirSync(out,{recursive:true});
  for(const id of ids){
    const picture=await tab.evaluate(url=>window.shot(url),'/glb/'+id);
    fs.writeFileSync(path.join(out,id+'.webp'),Buffer.from(picture.split(',')[1],'base64'));console.log(id);
  }
}finally{await browser.close();server.close();}

// Used only to build a report inside an offline headless browser.
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { prepareObjectForGlbExport } from '../../src/modules/viewport/export.js';
import { createStage } from '../game-demo/stage.js';
import { buildSet, pose } from './studio.js';

const size=960;
function square() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  canvas.style.width=canvas.style.height=size+'px';
  document.body.append(canvas);
  return canvas;
}

async function encode(buffer) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.addEventListener('error',reject);
    reader.addEventListener('load',()=>resolve(reader.result.split(',')[1]));
    reader.readAsDataURL(new Blob([buffer]));
  });
}

window.retrovisorBake=async({item,plan,glb})=>{
  const canvas=square();
  let view;
  if(plan) {
    const {scene,group,camera,view:framing}=await buildSet(plan);
    view=framing.camera;
    const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(size,size,false);
    renderer.render(scene,camera);
    const {object,clips}=prepareObjectForGlbExport(group);
    const bytes=await new GLTFExporter().parseAsync(object,{binary:true,animations:clips});
    glb=await encode(bytes);
  } else {
    const studio=createStage(canvas);
    studio.play(false);
    await studio.show({view:pose(item),looks:{game:{glb}}},['game']);
  }
  const poster=square(),ctx=poster.getContext('2d');
  const gradient=ctx.createRadialGradient(size*.48,size*.46,0,size*.48,size*.5,size*.72);
  gradient.addColorStop(0,'#46586a');
  gradient.addColorStop(.63,'#2b3a4b');
  gradient.addColorStop(1,'#17202e');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,size,size);
  ctx.drawImage(canvas,0,0,size,size);
  // Detect empty WebGL captures instead of treating a valid JSON parse as a render.
  const pixels=ctx.getImageData(0,0,size,size).data;
  let changes=0;
  for(let i=4;i<pixels.length;i+=64) {
    if(Math.abs(pixels[i]-pixels[i-4])+Math.abs(pixels[i+1]-pixels[i-3])+Math.abs(pixels[i+2]-pixels[i-2])>18)changes++;
  }
  if(changes<40)throw Error('Captura sin detalle');
  return {glb:plan?glb:undefined, view, poster:poster.toDataURL('image/jpeg',.946)};
};

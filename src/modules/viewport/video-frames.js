import { SRGBColorSpace, WebGLRenderTarget } from 'three';
import { state } from '../shared/state.js';
import { renderViewport } from './viewport-shot.js';
import { encodeVideo } from './video-webm.js';

// Read a clean 3D frame. No editor UI, microphone, system capture or network.
// Both the preview and the encoder see the same postprocessing and Y axis.
export function filmTarget(width,height){
  const {renderer}=state;
  const target=new WebGLRenderTarget(width,height,{colorSpace:SRGBColorSpace,samples:2});
  const stride=width*4;
  const pixels=new Uint8Array(stride*height);
  const row=new Uint8Array(stride);
  return {
    read(camera,screen){
      const previous=renderer.getRenderTarget();
      try{
        renderer.setRenderTarget(target);
        renderViewport(camera,true,screen);
      }finally{renderer.setRenderTarget(previous);}
      renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
      for(let a=0,b=pixels.byteLength-stride;a<b;a+=stride,b-=stride){
        row.set(pixels.subarray(a,a+stride));
        pixels.copyWithin(a,b,b+stride);
        pixels.set(row,b);
      }
      return pixels;
    },
    dispose:()=>target.dispose(),
  };
}

export async function filmFrames(options,view,{screen,subtitles,signal,progress}){
  const {width,height}=options;
  if(state.renderingVideo)throw Error('Video job already active.');
  const target=filmTarget(width,height);
  state.renderingVideo=true;
  try{
    return await encodeVideo(options,(t,timing)=>{
      const pixels=target.read(view(t),screen);
      subtitles?.(pixels,t);
      return new VideoFrame(pixels,{format:'RGBA',codedWidth:width,codedHeight:height,...timing});
    },progress,signal);
  }finally{state.renderingVideo=false;target.dispose();}
}

export function downloadVideo(blob,name){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=name+(blob.type.startsWith('video/mp4')?'.mp4':'.webm');
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

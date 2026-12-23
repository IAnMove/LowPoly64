import { AnimationMixer } from 'three';
import { state } from '../shared/state.js';
import { subtitleLayer } from './film-subtitles.js';
import { encodeVoice } from '../viewport/video-audio.js';
import { filmFrames } from '../viewport/video-frames.js';
import { filmOptions } from '../viewport/camera-path.js';
import { conversationView } from './conversation.js';
import { resolveSet } from './layout.js';

export { filmOptions };

// The edit follows the two halves of the baked performance. Each close-up
// stays on the same side of the line, so the actors maintain screen direction.
export function filmCut(t,establish=false){
  if(establish&&t<.145)return 'establish';
  if(establish&&t<.28)return 'duo';
  if(t<.18||t>=.855)return 'duo';
  return t<.5?'first':'second';
}

function filmCamera(args,aspect,edit,groups){
  const base=state.camera.clone();
  const camera=base.clone();
  camera.aspect=aspect;
  const plan=resolveSet(args).plan;
  const paired=['duo','first','second'].includes(args.framing);
  const views=Object.fromEntries(['duo','first','second','establish'].map(framing=>
    [framing,conversationView({...plan,framing},aspect,groups)]));
  return t=>{
    const cut=edit&&edit!=='single'?filmCut(t,edit==='place'):paired&&aspect<base.aspect?args.framing:undefined;
    if(cut){
      const {position,target,fov}=views[cut];
      camera.position.fromArray(position);
      camera.lookAt(...target);
      camera.fov=fov;
    }else if(aspect<base.aspect){
      // A user-framed cast shot should retain its horizontal field of view.
      const distance=base.position.distanceTo(state.orbitControls.target);
      camera.position.copy(base.position).translateZ(distance*(base.aspect/aspect-1));
    }
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    return camera;
  };
}

// A fixed-size render target keeps the output independent of the side panel,
// CSS pixels and window size. The editor camera and playback clock are never
// used as a timeline. Restore the renderer before yielding on every frame.
export async function renderFilm({actor,args,edit,format,progress,signal,clip,samples,lines}){
  const screen=state.stage?.consoleScreen;
  clip??=actor.userData.animationClips[0];
  const options=filmOptions(format,clip.duration);
  options.audio=await encodeVoice(samples,signal);
  signal.throwIfAborted();
  const subtitles=subtitleLayer(options,lines);
  const {width,height}=options;
  const view=filmCamera(args,width/height,edit,actor.children);
  const mixer=new AnimationMixer(actor);
  mixer.clipAction(clip).play();
  try{
    return await filmFrames(options,t=>{
      if(!state.userObjects.children.includes(actor))throw Error('La escena ha cambiado.');
      mixer.setTime(t*clip.duration);
      return view(t);
    },{screen,subtitles,signal,progress});
  }finally{
    mixer.stopAllAction();
    mixer.uncacheRoot(actor);
  }
}

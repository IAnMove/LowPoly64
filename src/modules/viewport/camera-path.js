import { Spherical, Vector3 } from 'three';

export const filmFormats={landscape:[1280,720],portrait:[720,1280],classic:[960,720]};
export function filmOptions(format,seconds){
  const [width,height]=Object.hasOwn(filmFormats,format)?filmFormats[format]:filmFormats.landscape;
  const fps=24;
  return {width,height,fps,frames:Math.round(seconds*fps)};
}

// Store just the optical parameters, never a camera with potential child nodes.
// A mark is local to this scene. The viewport and OrbitControls are left alone.
export function cameraMark(camera,target){
  return {eye:camera.position.toArray(),aim:target.toArray(),fov:camera.fov};
}

function fromMark(mark){
  const aim=new Vector3().fromArray(mark.aim);
  const arm=new Vector3().fromArray(mark.eye).sub(aim);
  if(![...arm,...aim,mark.fov].every(Number.isFinite)||arm.length()<1e-5||!(mark.fov>0&&mark.fov<180))
    throw Error('Invalid camera mark');
  return {aim,arm:new Spherical().setFromVector3(arm),fov:mark.fov};
}

// Sample by normalized media time. When the start and end are on opposite
// sides of a subject, never interpolate through it. Take the short arc,
// including across the -pi/pi seam, and interpolate the two look-at points.
export function cameraPath(base,target,aspect,motion,start){
  const camera=base.clone(false),current=cameraMark(base,target);
  const a=fromMark(motion==='marks'?start:current),b=fromMark(current);
  const radius=b.arm.radius;
  const loop=motion==='orbit';
  if(motion==='push')b.arm.radius=radius*.8;
  const delta=b.arm.theta-a.arm.theta;
  const sweep=loop?2*Math.PI:motion==='arc'?Math.PI/8:Math.atan2(Math.sin(delta),Math.cos(delta));
  const arm=new Spherical(),aim=new Vector3();
  camera.aspect=aspect;
  return t=>{
    const f=loop?t:t*t*(3-2*t);
    aim.lerpVectors(a.aim,b.aim,f);
    arm.set(a.arm.radius+(b.arm.radius-a.arm.radius)*f,
      a.arm.phi+(b.arm.phi-a.arm.phi)*f,a.arm.theta+sweep*f);
    camera.position.setFromSpherical(arm).add(aim);
    camera.lookAt(aim);
    camera.fov=a.fov+(b.fov-a.fov)*f;
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    return camera;
  };
}

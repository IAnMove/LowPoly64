import * as THREE from 'three';
import { studioBackdrop } from './studio-background.js';
import { skyCanvas } from '../retro/sky-paint.js';

export const defaultLighting = Object.freeze({
  sky: '#7fa7cd', horizon: '#d9e7ed', ambient: '#ffffff', ambient_intensity: 0.85,
  sun: '#ffefda', sun_intensity: 1.8, sun_position: [15,25,10], points: [], fog: false, guides: false,
});

// Keep authored point lights, fog distances and guides when changing the time of day.
export const lightingLooks = {
  day: {
    sky: '#478be2', horizon: '#fff2cd', ambient: '#ddeaff', ambient_intensity: 1.15,
    sun: '#fff0c1', sun_intensity: 2.45, sun_position: [15, 25, 12], bounce: 0.72,
    finish: 'cartridge', contact: 0.6,
  },
  dusk: {
    sky: '#433a92', horizon: '#ffac6e', ambient: '#bdc4ff', ambient_intensity: 1.18,
    sun: '#ffae6a', sun_intensity: 2.85, sun_position: [-20, 12, 8], bounce: 0.95,
    finish: 'cartridge', contact: 0.7,
  },
  night: {
    sky: '#111336', horizon: '#6358ab', ambient: '#93a5ff', ambient_intensity: 1.12,
    sun: '#a5dcff', sun_intensity: 1.95, sun_position: [-14, 18, -12], bounce: 0.68,
    finish: 'arcade', contact: 0.8,
  },
};

// A vertical screen-space ramp fills the entire background at every orbit angle.
export function makeSky({ sky, horizon, world, studio }) {
  if(world){
    const map=new THREE.CanvasTexture(skyCanvas(world));
    map.mapping=THREE.EquirectangularReflectionMapping;
    map.colorSpace=THREE.SRGBColorSpace;
    map.magFilter=map.minFilter=THREE.LinearFilter;
    map.generateMipmaps=false;
    return map;
  }
  if (studio) {
    const data=studioBackdrop(256,256,sky,horizon,true);
    const map=new THREE.DataTexture(new Uint8Array(data.buffer),256,256);
    map.colorSpace=THREE.SRGBColorSpace;
    map.magFilter=map.minFilter=THREE.LinearFilter;
    map.needsUpdate=true;
    return map;
  }
  const data = new Uint8Array(256 * 4);
  const a = new THREE.Color(horizon), b = new THREE.Color(sky);
  for (let i = 0; i < 256; i++) {
    const c = a.clone().lerp(b, THREE.MathUtils.smoothstep(i / 255, 0.28, 1)).convertLinearToSRGB();
    data.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255], i * 4);
  }
  const map = new THREE.DataTexture(data, 1, 256);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function makeLights(settings, exportOnly = false) {
  const lights = new THREE.Group();
  lights.name = 'Retrovisor_Lights';
  if (!exportOnly) lights.add(new THREE.AmbientLight(settings.ambient, settings.ambient_intensity));
  if (!exportOnly && settings.bounce > 0) {
    const fill = new THREE.HemisphereLight('#e0ecff', '#b48f91', settings.bounce);
    fill.name = 'Sky bounce';
    lights.add(fill);
  }
  if (!exportOnly && settings.studio && settings.bounce>0) {
    const rim=new THREE.DirectionalLight('#cbdffd',settings.bounce*1.35);
    rim.name='Studio rim';
    rim.position.set(4,3,-5);
    lights.add(rim);
  }
  if (settings.sun_intensity > 0) {
    const sun = new THREE.DirectionalLight(settings.sun, settings.sun_intensity);
    sun.name = 'Sun';
    sun.position.fromArray(settings.sun_position);
    sun.lookAt(0,0,0);
    // GLTFExporter expects the target to be a child along the local -Z axis.
    sun.target.position.set(0,0,-1);
    sun.add(sun.target);
    lights.add(sun);
  }
  settings.points.forEach(({ at, color, intensity, range }, i) => {
    const light = new THREE.PointLight(color, intensity, range, 2);
    light.position.fromArray(at);
    light.name = 'Point_' + (i + 1);
    lights.add(light);
  });
  return lights;
}

export function applySky(scene, settings) {
  scene.background = makeSky(settings);
  scene.fog = settings.fog ? new THREE.Fog(settings.horizon, ...settings.fog) : null;
}

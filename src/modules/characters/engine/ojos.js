// Ojos de cristal: iris con fibras, pupila de varias formas, venas, brillo de córnea y dos párpados de piel que se cierran.
import * as THREE from 'three';
import { cambia } from './tela.js';
import { numCol } from './formas.js';
const PUPILA = { redonda: 0, rendija: 1, barra: 2, cruz: 3, nada: 4 };
let bola;
export function globo({ r, iris = 0xc98a1e, iris2 = 0x2a1206, blanco = 0xcfc3a8, pupila = 'redonda', tam = .4, abarca = .8, brillo = 0, venas = .5 }) {
  bola ||= (() => { const g = new THREE.SphereGeometry(1, 48, 36); g.rotateX(Math.PI / 2); return g; })();
  const u = { uI: { value: new THREE.Color(numCol(iris)) }, uJ: { value: new THREE.Color(numCol(iris2)) }, uB: { value: new THREE.Color(numCol(blanco)) }, uP: { value: new THREE.Vector4(PUPILA[pupila] ?? 0, tam, abarca, brillo) }, uV: { value: venas } };
  const m = new THREE.MeshPhysicalMaterial({ roughness: .3, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.5 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = cambia(cambia(s.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vO,vK;'), '#include <begin_vertex>', 'vO=normal; vec3 transformed=position*(1.+.07*smoothstep(.72,1.,normal.z)); vK=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-position;');
    s.fragmentShader = cambia(cambia(s.fragmentShader, '#include <common>', `#include <common>
      varying vec3 vO,vK; uniform vec3 uI,uJ,uB; uniform vec4 uP; uniform float uV; float az(float n){return fract(sin(n*91.7)*4375.5);} float nu(float x){float i=floor(x);return mix(az(i),az(i+1.),smoothstep(0.,1.,fract(x)));}`),
    '#include <color_fragment>', `vec3 o=normalize(vO),k=normalize(vK); o=normalize(o-vec3(k.xy,0.)*.16*smoothstep(.5,1.,o.z)); float a=acos(clamp(o.z,-1.,1.))/uP.z, an=atan(o.y,o.x); vec2 q=o.xy/sin(uP.z)*1.;
      float fi=nu(an*14.+40.)*.55+nu(an*37.+90.)*.45, r=length(q);
      vec3 ir=mix(uI*1.5,uI*.55,smoothstep(.35,.95,r)); ir=mix(ir,uJ,.65*fi*smoothstep(.15,.7,r)); ir*=.55+.75*smoothstep(.7,-.6,q.y); ir=mix(ir,uJ*.25,smoothstep(.78,1.,a));
      float t=uP.y,p; if(uP.x<.5) p=r-t; else if(uP.x<1.5) p=length(vec2(q.x*4.2,q.y*1.05))-t*1.7; else if(uP.x<2.5) p=max(abs(q.y)-t*.42*(1.-.35*q.x*q.x),abs(q.x)-t*1.75); else if(uP.x<3.5) p=min(length(vec2(q.x*4.,q.y))-t*1.7,length(vec2(q.x,q.y*4.))-t*1.7); else p=1.;
      float pu=1.-smoothstep(-.03,.05,p); ir=mix(ir,vec3(.004),pu);
      float ve=pow(1.-abs(nu(an*9.+3.*nu(a*7.))*2.-1.),9.)*uV*smoothstep(1.,2.2,a); vec3 bl=mix(uB,vec3(.42,.05,.03),ve*.8+uV*.3*smoothstep(1.3,2.4,a));
      float li=smoothstep(.96,1.06,a); diffuseColor.rgb=mix(ir,bl,li); vec3 luz=uI*uP.w*(1.-li)*(1.-pu)*(1.3-.6*r);`);
    s.fragmentShader = cambia(s.fragmentShader, '#include <emissivemap_fragment>', 'totalEmissiveRadiance+=luz;'); };
  m.customProgramCacheKey = () => 'ojo'; const o = new THREE.Mesh(bola, m); o.scale.setScalar(r); o.castShadow = o.receiveShadow = true; return o;
}
// Halo de luz: una mota que siempre mira a la cámara.
let tx;
export function halo(c, s, f = 1) {
  if (!tx) { const n = 64, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const x = (i % n + .5) / n * 2 - 1, y = ((i / n | 0) + .5) / n * 2 - 1, r = Math.min(1, Math.hypot(x, y)), v = ((1 - r) ** 2.6) * 255; d.set([v, v, v, 255], i * 4); } tx = new THREE.DataTexture(d, n, n); tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true; }
  const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: new THREE.Color(numCol(c)).multiplyScalar(f), blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); o.scale.setScalar(s); return o;
}
export function llama(alto = .3) {
  const g = new THREE.PlaneGeometry(1, 1.3); g.translate(0, .5, 0); const u = { uT: { value: 0 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 v; uniform float uT; void main(){ v=uv; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); float s=length(modelMatrix[1].xyz); c.xy+=(position.xy+vec2(sin(uT*7.+modelMatrix[3].x*9.)*.09*position.y*position.y,0.))*s*vec2(.55,1.); c.z+=.03; gl_Position=projectionMatrix*c; }',
    fragmentShader: 'varying vec2 v; void main(){ float y=v.y*1.15,x=(v.x-.5)*2.; float w=.62*sqrt(max(0.,y-.05))*pow(max(0.,1.-y),.7)*1.9; float d=smoothstep(w,w*.25,abs(x)); vec3 c=mix(vec3(1.,.42,.08),vec3(1.,.86,.5),smoothstep(.1,.9,d)); c=mix(vec3(.15,.25,.9),c,smoothstep(.05,.24,y)); d*=smoothstep(.05,.09,y)*step(y,1.); gl_FragColor=vec4(c*d*1.6,1.); }' });
  const o = new THREE.Mesh(g, m); o.scale.setScalar(alto); o.userData.t = u.uT; return o;
}

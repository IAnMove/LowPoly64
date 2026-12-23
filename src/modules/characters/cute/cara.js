// Caras: ojos grandes con destellos, ojos bordados y boquitas de hilo que se abren.
import * as THREE from 'three';
import { cambia, lana } from '../engine/tela.js';
import { numCol } from './formas.js';
const V = (...a) => new THREE.Vector3(...a), DEST = { redondo: 0, estrella: 1, corazon: 2 }, PUP = { redonda: 0, estrella: 1, corazon: 2, nada: 3, rendija: 4 };
export const FIG2 = `
  float fEst(vec2 p,float r){ const vec2 a=vec2(.809,-.588),b=vec2(-.809,-.588); p.x=abs(p.x); p-=2.*max(dot(a,p),0.)*a; p-=2.*max(dot(b,p),0.)*b; p.x=abs(p.x); p.y-=r; vec2 ba=.5*vec2(-b.y,b.x)-vec2(0.,1.); float h=clamp(dot(p,ba)/dot(ba,ba),0.,r); return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y); }
  float fCor(vec2 p,float r){ p/=r*1.7; p.y+=.55; p.x=abs(p.x); float d; if(p.y+p.x>1.) d=length(p-vec2(.25,.75))-.3536; else { vec2 q=p-vec2(0.,1.); float m=.5*max(p.x+p.y,0.); vec2 w=p-m; d=sqrt(min(dot(q,q),dot(w,w)))*sign(p.x-p.y); } return d*r*1.7; }
  float fFig(vec2 p,float r,float t){ return t<.5?length(p)-r:t<1.5?fEst(p,r*1.25):fCor(p,r*1.1); }`;
let bola;
/* iris color de abajo, iris2 color de arriba; abarca cuánto ocupa el iris (1.6 = ojo entero oscuro). */
export function ojo({ r, iris = 0x7a4a3a, iris2 = 0x1c0f14, blanco = 0xffffff, pupila = 'redonda', tam = .45, abarca = 2.3, destello = 'redondo', brillo = 0 }) {
  bola ||= new THREE.SphereGeometry(1, 48, 36); const mira = new THREE.Vector2();
  const u = { uI: { value: new THREE.Color(numCol(iris)) }, uJ: { value: new THREE.Color(numCol(iris2)) }, uB: { value: new THREE.Color(numCol(blanco)) }, uP: { value: new THREE.Vector4(PUP[pupila] ?? 0, tam, abarca, brillo) }, uM: { value: mira }, uD: { value: DEST[destello] ?? 0 } };
  const m = new THREE.MeshPhysicalMaterial({ roughness: .18, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: .9 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = cambia(cambia(s.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vO;'), '#include <begin_vertex>', 'vO=normal; vec3 transformed=position;');
    s.fragmentShader = cambia(cambia(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vO; uniform vec3 uI,uJ,uB; uniform vec4 uP; uniform vec2 uM; uniform float uD;' + FIG2),
      '#include <color_fragment>', `vec3 o=normalize(vO); vec2 w=o.xy/max(.25,.5+.5*o.z), q=w-uM; float R=uP.z*.62, r=length(q)/R; if(o.z<0.) r=9.; vec2 k=q/R;
      vec3 ir=mix(uJ,uI,smoothstep(.45,-.75,k.y)); ir+=uI*.55*smoothstep(.55,.0,length((k-vec2(0.,-.55))*vec2(.85,1.5))); ir=mix(ir,uJ*.55,smoothstep(.8,1.,r));
      float pu=uP.x<2.5?1.-smoothstep(-.03,.03,fFig(k-vec2(0.,.04),uP.y,uP.x)):uP.x>3.5?1.-smoothstep(-.03,.03,length(k*vec2(3.2,1.))-uP.y*1.5):0.; ir=mix(ir,uJ*.16,pu*.92);
      vec3 co=mix(ir,uB*mix(.82,1.,smoothstep(.9,.1,w.y)),smoothstep(.98,1.03,r));
      float a=1.-smoothstep(-.015,.015,fFig(w-uM*.55-vec2(-.24,.3),.215,uD)), b=1.-smoothstep(-.015,.015,length((w-uM*.55-vec2(.27,-.2))*vec2(1.,1.1))-.1), c=1.-smoothstep(-.012,.012,length(w-uM*.55-vec2(.06,.47))-.05); float de=max(a,max(b*.92,c*.85)); co=mix(co,vec3(1.),de); vec3 em=vec3(.62)*de+uI*uP.w*(1.-smoothstep(.95,1.02,r)); diffuseColor.rgb=co;`);
    s.fragmentShader = cambia(s.fragmentShader, '#include <emissivemap_fragment>', 'totalEmissiveRadiance+=em;'); };
  m.customProgramCacheKey = () => 'ojo'; const o = new THREE.Mesh(bola, m); o.scale.setScalar(r); o.castShadow = true; o.userData.mira = mira; return o;
}
// Hilo bordado que sigue unos puntos.
export function hilo(listas, color, r = .012) { return lana(listas.map(P => new THREE.CatmullRomCurve3(P.map(p => V(...p)))), numCol(color), r, .34 / r); }
/* Ojos bordados, en el plano del ojo: feliz ^, dormido u, equis x, raya -. */
export function bordado(tipo, r, color, grueso) {
  const arco = s => [Array.from({ length: 11 }, (_, i) => { const a = (i / 10 - .5) * 2.5; return [Math.sin(a) * r, s * (Math.cos(a) - .55) * r, Math.cos(a) * r * .12]; })], T = { feliz: () => arco(1), dormido: () => [...arco(-1), ...[-1, 0, 1].map(k => [[k * r * .72, -r * (.42 - .22 * Math.abs(k)), r * .1], [k * r * 1.02, -r * (.76 - .24 * Math.abs(k)), r * .13]])], equis: () => [[[-r * .7, r * .7, 0], [0, 0, r * .12], [r * .7, -r * .7, 0]], [[r * .7, r * .7, 0], [0, 0, r * .16], [-r * .7, -r * .7, 0]]], raya: () => [[[-r, 0, 0], [0, 0, r * .1], [r, 0, 0]]] };
  return hilo((T[tipo] || T.feliz)(), color ?? 0x3a2030, grueso ?? r * .13);
}
/* Boquita: un parche pegado a la cara. Cerrada es un hilo; al abrirse enseña un hueco con lengua. */
const FORMA = { sonrisa: 0, gato: 1, o: 2, triste: 3, recta: 4 };
export function boquita(q, rayo, u) {
  const w = q.ancho ?? .13, h = q.alto ?? w * 1.05, Y = q.y ?? .3, X = q.x ?? 0, nx = 44, ny = 36, pos = [], uv = [], ix = [], A = w * 1.45, B1 = w * .95, B0 = -h * 1.35;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = X + (i / nx * 2 - 1) * A, v = B0 + (B1 - B0) * j / ny, p = rayo([x, Y + v, 2.6], [0, 0, -1]); pos.push(x, Y + v, p ? p.z : NaN); uv.push(x - X, v); }
  let zm = 0; for (let k = 2; k < pos.length; k += 3) if (pos[k] === pos[k]) zm = Math.max(zm, pos[k]); for (let k = 2; k < pos.length; k += 3) if (!(pos[k] === pos[k])) pos[k] = zm - .4;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); { const P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) + N.getX(i) * .011, P.getY(i) + N.getY(i) * .011, P.getZ(i) + N.getZ(i) * .011); }
  const un = { ...u, uW: { value: new THREE.Vector4(w, h, q.curva ?? .35, FORMA[q.forma] ?? 0) }, uAb: { value: 0 }, uHi: { value: new THREE.Color(numCol(q.color ?? 0x4a2430)) }, uLe: { value: new THREE.Color(numCol(q.lengua ?? 0xff7f96)) }, uIn: { value: new THREE.Color(numCol(q.dentro ?? 0x5e1a30)) }, uTd: { value: new THREE.Vector2(q.dientes ?? 0, q.grueso ?? .0105) } };
  const m = new THREE.MeshStandardMaterial({ roughness: .75, envMapIntensity: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, un);
    s.fragmentShader = cambia(cambia(cambia(s.fragmentShader, '#include <common>', `#include <common>
      uniform vec4 uW; uniform float uAb; uniform vec3 uHi,uLe,uIn; uniform vec2 uTd;
      float tramo(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/max(dot(d,d),1e-8),0.,1.)); }
      float labio(float x){ if(uW.w>3.5) return 0.; if(uW.w>2.5) return -uW.z*x*x*uW.x; if(uW.w>1.5) return uW.x*.1*x*x; if(uW.w>.5) return -uW.x*.42*sin(3.1416*min(1.,abs(x)*1.02))+uW.z*x*x*uW.x*.35; return (1.25*x*x-.42)*uW.z*(1.-.5*min(1.,uAb))*uW.x; }
      float abajo(float x){ float c=sqrt(max(0.,1.-x*x)); return labio(x)-uAb*uW.y*1.15*(uW.w>.5&&uW.w<1.5?smoothstep(.75,0.,abs(x))+.0:pow(c,.85)); }`),
    '#include <color_fragment>', `vec2 p=vUv; float an=uW.x*(uW.w>1.5&&uW.w<2.5?.62:1.)*mix(1.,.92,uAb), x=p.x/an, X1=clamp(x,-1.,1.), e=.03; float gu=uTd.y, u0=labio(X1), l0=abajo(X1);
      float du=9.,dl=9.; { vec2 a=vec2(-an,labio(-1.)),b=vec2(-an,abajo(-1.)); for(int i=1;i<=18;i++){ float k=-cos(3.14159*float(i)/18.); vec2 c=vec2(k*an,labio(k)),d=vec2(k*an,abajo(k)); du=min(du,tramo(p,a,c)); dl=min(dl,tramo(p,b,d)); a=c; b=d; } }
      float ln=min(du,dl); if(uW.w>.5&&uW.w<1.5) ln=min(ln,length(vec2(p.x,max(0.,max(p.y-uW.x*.42,-p.y)))));
      bool den=abs(x)<1.&&p.y<u0&&p.y>l0; float hi=1.-smoothstep(gu*.85,gu*1.05,ln); if(!den&&hi<.5) discard; vec3 co; float ht=0.;
      if(hi>=.5){ ht=sqrt(max(0.,1.-ln*ln/(gu*gu))); co=uHi*(.65+.6*ht)*(.86+.2*sin((p.x+p.y*.6)*700.)); }
      else { vec2 v2=p-vec2(0.,l0*0.); float pr=(u0-p.y)/max(uW.y*uAb,.001); co=uIn*mix(.45,1.15,clamp(pr,0.,1.)); float lf=abajo(0.); vec2 t=(p-vec2(0.,lf+uW.y*.1*uAb))/vec2(uW.x*.6,uW.y*(.2+.38*uAb)); float d=length(t); float le=1.-smoothstep(.94,1.,d); co=mix(co,uLe*(.72+.4*smoothstep(1.,.0,d))*(1.-.22*smoothstep(.09,.0,abs(p.x)/uW.x)),le); 
        if(uTd.x>.5){ float n=uTd.x,W=uW.x*.23,L=uW.y*.24*min(1.,uAb*3.); float xx=n>1.5?abs(p.x)-W*.52:p.x; vec2 b=vec2(abs(xx)-W*.46,-(p.y-u0)-L); float t2=max(b.x,b.y+smoothstep(W*.2,W*.5,abs(xx))*L*.25); co=mix(co,vec3(1.,.98,.93),1.-smoothstep(-.002,.002,t2)); }
        co*=mix(.55,1.,smoothstep(0.,uW.y*.22,u0-p.y)); }
      diffuseColor.rgb=co;`), '#include <normal_fragment_maps>', `if(hi>=.5){ vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition); vec2 dh=vec2(dFdx(ht),dFdy(ht))*gu; vec3 r1=cross(b,normal),r2=cross(normal,a); float d=dot(a,r1); normal=normalize(abs(d)*normal-sign(d)*(dh.x*r1+dh.y*r2)); }`); };
  m.customProgramCacheKey = () => 'boquita'; const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.userData.abre = un.uAb; return o;
}
export function halo(c, s, f = 1) {
  const n = 64, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const x = (i % n + .5) / n * 2 - 1, y = ((i / n | 0) + .5) / n * 2 - 1, v = ((1 - Math.min(1, Math.hypot(x, y))) ** 2.6) * 255; d.set([v, v, v, 255], i * 4); } const tx = new THREE.DataTexture(d, n, n); tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true;
  const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: new THREE.Color(numCol(c)).multiplyScalar(f), blending: THREE.AdditiveBlending, depthWrite: false })); o.scale.setScalar(s); return o;
}

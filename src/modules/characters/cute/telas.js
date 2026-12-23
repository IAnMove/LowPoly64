// Telas: un solo sombreado que, según unos pesos por vértice, es punto de lana, fieltro, felpa, algodón, gomita, azúcar o cerámica.
import * as THREE from 'three';
import { DEFORMA, TONO, cambia, sombra, INVISIBLE, texturaFibra, pelaje } from '../engine/tela.js';
import { dado } from '../engine/malla.js';

/* pel pelusa, pun punto de lana, tel algodón tejido, azu grano de azúcar, rug rugosidad, met metal, san luz que atraviesa, lac laca.
   nap altura de felpa, hebra pelo suelto { largo, ancho, por (hebras por unidad de área), ... }. */
export const TELAS = {
  punto: { pel: .5, pun: 1, tel: 0, azu: 0, rug: .95, met: 0, san: .25, lac: 0, talla: .072, color: 0xf2b5c4, hebra: { largo: .024, ancho: .0021, por: 2600, peina: [0, 0, 0], alza: .8, rizo: 4, raiz: .95 } },
  fieltro: { pel: 1, pun: 0, tel: 0, azu: 0, rug: 1, met: 0, san: .2, lac: 0, color: 0xf6d6a8, hebra: { largo: .017, ancho: .002, por: 2400, peina: [0, 0, 0], alza: .7, rizo: 4, raiz: .95 } },
  peluche: { pel: .5, pun: 0, tel: 0, azu: 0, rug: .9, met: 0, san: .3, lac: 0, nap: 1, color: 0xffe3c9 },
  mohair: { pel: 1, pun: 0, tel: 0, azu: 0, rug: 1, met: 0, san: .3, lac: 0, nap: .7, color: 0xffffff, hebra: { largo: .13, ancho: .0055, por: 5200, peina: [0, -.35, .1], alza: .9, rizo: 2.2, raiz: .62 } },
  pluma: { pel: 1, pun: 0, tel: 0, azu: 0, rug: 1, met: 0, san: .2, lac: 0, color: 0xc9d8f0, hebra: { tipo: 1, largo: .115, ancho: .062, por: 1050, peina: [0, -.95, 0], alza: .2, rizo: .1, raiz: .55 } },
  terciopelo: { pel: .25, pun: 0, tel: 0, azu: 0, rug: .75, met: 0, san: .15, lac: 0, color: 0xb98ad0 },
  algodon: { pel: .15, pun: 0, tel: 1, azu: 0, rug: .9, met: 0, san: .2, lac: 0, color: 0xfff2dc },
  gomita: { pel: 0, pun: 0, tel: 0, azu: 0, rug: .22, met: 0, san: 1, lac: .9, color: 0xff8fa8 },
  azucar: { pel: 0, pun: 0, tel: 0, azu: 1, rug: .5, met: 0, san: .6, lac: 0, color: 0xffc3d8 },
  galleta: { pel: 0, pun: 0, tel: 0, azu: .5, rug: .9, met: 0, san: .2, lac: 0, color: 0xd9a05c },
  glaseado: { pel: 0, pun: 0, tel: 0, azu: 0, rug: .28, met: 0, san: .5, lac: .7, color: 0xffa8c4 },
  ceramica: { pel: 0, pun: 0, tel: 0, azu: 0, rug: .35, met: 0, san: .3, lac: 1, color: 0xfdf6ec },
  metal: { pel: 0, pun: 0, tel: 0, azu: 0, rug: .3, met: .9, san: 0, lac: .4, color: 0xe8b84a },
};
let ruido;
function texturaRuido() { // R nubes, G hebras enredadas, B grano, A nubes finas
  if (ruido) return ruido; const n = 72, az = dado(11), red = [6, 12, 24, 36].map(k => ({ k, v: new Float32Array(k ** 3).map(az) })), s = t => t * t * (3 - 2 * t), d = new Uint8Array(n ** 3 * 4);
  const val = ({ k, v }, x, y, z) => { x = (x % 1 + 1) % 1 * k; y = (y % 1 + 1) % 1 * k; z = (z % 1 + 1) % 1 * k; const i = x | 0, j = y | 0, l = z | 0, a = s(x - i), b = s(y - j), e = s(z - l), g = (p, r, t) => v[(i + p) % k + k * ((j + r) % k + k * ((l + t) % k))], m = (p, r, t) => p + (r - p) * t; return m(m(m(g(0, 0, 0), g(1, 0, 0), a), m(g(0, 1, 0), g(1, 1, 0), a), b), m(m(g(0, 0, 1), g(1, 0, 1), a), m(g(0, 1, 1), g(1, 1, 1), a), b), e); };
  for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) { const X = x / n, Y = y / n, Z = z / n, a = val(red[0], X, Y, Z), b = val(red[1], X, Y, Z), c = val(red[2], X, Y, Z), w = X + a * .12, r1 = 1 - Math.abs(val(red[1], w, Y, Z + b * .05) * 2 - 1), r2 = 1 - Math.abs(val(red[2], w, Y + a * .1, Z) * 2 - 1);
    d[o] = (a * .65 + b * .35) * 255; d[o + 1] = (r1 ** 4 * .45 + r2 ** 4 * .55) * 255; d[o + 2] = az() * 255; d[o + 3] = (b * .5 + c * .5) * 255; }
  ruido = new THREE.Data3DTexture(d, n, n, n); ruido.wrapS = ruido.wrapT = ruido.wrapR = THREE.RepeatWrapping; ruido.minFilter = THREE.LinearMipmapLinearFilter; ruido.magFilter = THREE.LinearFilter; ruido.generateMipmaps = true; ruido.unpackAlignment = 1; ruido.needsUpdate = true; return ruido;
}
const PUNTO = `
  // Punto de lana contado por vueltas: cada vuelta tiene un número entero de puntos, como en un amigurumi.
  vec4 malla(vec3 l, vec3 rh){ float R=rh.x,H=rh.y,w=rh.z,h=w*.82,ro=length(l.xz),ay=abs(l.y),s,r2; if(ay<=H){ s=ay; r2=R; } else { float f=atan(ay-H,ro); s=H+f*R; r2=R*cos(f); }
    s*=sign(l.y); float fila=floor(s/h+.5), sc=fila*h, rc=abs(sc)<=H?R:R*cos(min(1.5708,(abs(sc)-H)/R)), n=max(5.,floor(6.2832*rc/w+.5)), a=atan(l.x,l.z)/6.2832*n+fila*.5; return vec4(fract(a)-.5,s/h-fila,floor(a),fila); }
  float puntada(vec2 q,out float hilo){ float s=q.x<0.?-1.:1.; vec2 c=vec2(abs(q.x)-(.235+.17*q.y),q.y); float an=.36*.95; float c1=cos(an),s1=sin(an); vec2 e=vec2(c.x*c1-c.y*s1*.25,c.y); float k=1.-(e.x*e.x)/(.215*.215)-pow(abs(e.y)/.66,3.); hilo=sin((e.y*2.6+e.x*3.2)*6.2832*1.0); return sqrt(max(0.,k)); }`;

export function tejer(m, u, defs = {}, { dentro = 0x8c2f45, infla } = {}) {
  const g = new THREE.BufferGeometry(), a = (n, d, t) => g.setAttribute(n, new THREE.BufferAttribute(d, t));
  a('position', m.pos, 3); a('normal', m.nor, 3); a('aCol', m.col, 3); a('aDen', m.den, 1); a('aM1', m.m1, 4); a('aM2', m.m2, 4); a('aEx', m.ex, 2); a('aLoc', m.loc, 3); a('aRh', m.rh, 3); a('aNap', m.nap, 1); g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  const v = { ...u, uRui: { value: texturaRuido() }, uDentro: { value: new THREE.Color(dentro) }, uInfla: infla?.u || { value: 0 }, uBulto: { value: new THREE.Vector4(...(infla?.p || [0, 0, 0]), infla?.r || .3) } };
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: 1 }); mat.defines = { ...mat.defines, ...defs };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, v);
    s.vertexShader = cambia(cambia(cambia(s.vertexShader, '#include <common>', '#include <common>\n' + DEFORMA + `attribute vec3 aCol,aLoc,aRh; attribute vec2 aEx; attribute float aDen; attribute vec4 aM1,aM2; uniform vec4 uBulto; uniform float uInfla;
      varying vec3 vCol,vR,vLoc; flat varying vec3 vRh; varying vec2 vEx; varying float vDen; varying vec4 vM1,vM2;`),
    '#include <beginnormal_vertex>', `vec3 P=position,objectNormal=normal; vR=position; vCol=aCol; vEx=aEx; vDen=aDen; vM1=aM1; vM2=aM2; vLoc=aLoc; vRh=aRh;
      { vec3 q=position-uBulto.xyz; P+=normal*uInfla*exp(-dot(q,q)/(uBulto.w*uBulto.w)); } deforma(P,objectNormal);`), '#include <begin_vertex>', 'vec3 transformed=P;');
    let f = s.fragmentShader; const c = (x, y) => { f = cambia(f, x, y); };
    c('#include <common>', '#include <common>\n' + TONO + PUNTO + `uniform mediump sampler3D uRui; uniform vec3 uDentro; varying vec3 vCol,vR,vLoc; flat varying vec3 vRh; varying vec2 vEx; varying float vDen; varying vec4 vM1,vM2;
      vec3 relieve(vec3 N,vec3 px,vec3 py,vec2 dh){ vec3 a=cross(py,N),b=cross(N,px); float d=dot(px,a); return normalize(abs(d)*N-sign(d)*(dh.x*a+dh.y*b)); }`);
    c('#include <color_fragment>', `float den=smoothstep(.006,.016,vDen); vec3 co=tono(vCol); float alt=0.,ao=mix(.42,1.,vEx.x),pix=length(fwidth(vR));
      vec4 n0=texture(uRui,vR*.7+.13), n1=texture(uRui,vR*2.6), n2=texture(uRui,vR*7.+.4); co*=.93+.14*n0.r;
      float pel=vM1.x*(1.-vM1.y*.6); co*=1.+pel*((n1.g-.3)*.16+(n2.g-.3)*.22); alt+=pel*(n1.g*.004+n2.g*.0035)*smoothstep(.02,.004,pix);
      if(vM1.y>.02){ vec4 q=malla(vLoc,vRh); float hilo,h=puntada(q.xy,hilo),fi=smoothstep(.03,.009,pix); float az=fract(sin(dot(q.zw,vec2(12.98,78.2)))*43758.5); alt+=vM1.y*(h*.021+h*hilo*.0016*fi); co*=mix(1.,mix(.42,1.1,smoothstep(0.,.75,h))*(.95+.1*az)*(1.+.09*hilo*h*fi),vM1.y); }
      if(vM1.z>.02){ float e=230.; vec2 w=vec2(atan(vLoc.x,vLoc.z)*vRh.x,vLoc.y)*e; float fi=smoothstep(.012,.004,pix),t=sin(w.x)*sin(w.y); alt+=vM1.z*fi*t*.0009; co*=1.+vM1.z*fi*.1*t; }
      float gr=0.; if(vM1.w>.02){ gr=texture(uRui,vR*2.1).b; float g2=texture(uRui,vR*1.1+.3).b; alt+=vM1.w*(gr*.006+g2*.008)*smoothstep(.02,.004,pix); co*=1.+vM1.w*.22*(gr-.5); }
      co*=mix(vec3(1.),vec3(.86,.72,.74)+.28*vEx.x,1.-vEx.x); co=mix(co,uDentro*(.7+.5*n1.a)*(1.-.75*smoothstep(.03,.4,vDen)),den); diffuseColor.rgb=co;`);
    c('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(vM2.x,.6,den),.08,1.);'); c('#include <metalnessmap_fragment>', 'float metalnessFactor=vM2.y*(1.-den);');
    c('#include <normal_fragment_begin>', `float faceDirection=1.; vec3 normal=normalize(vNormal), nonPerturbedNormal=normal; { vec2 dh=vec2(dFdx(alt),dFdy(alt))*(1.-den); dh=clamp(dh,-pix*1.6,pix*1.6); normal=relieve(normal,dFdx(-vViewPosition),dFdy(-vViewPosition),dh); }`);
    c('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=vM2.w*(1.-den);');
    c('#include <emissivemap_fragment>', `totalEmissiveRadiance+=co*vEx.y*1.6; { float g=smoothstep(.9,1.,vM2.z)*(1.-den); float fr=pow(1.-saturate(dot(nonPerturbedNormal,normalize(vViewPosition))),1.6); totalEmissiveRadiance+=g*(co*co*.34+co*fr*.5); } if(vM1.w>.8){ float ch=texture(uRui,vR*4.3).b; vec3 V=normalize(vViewPosition); totalEmissiveRadiance+=vec3(1.)*smoothstep(.93,1.,ch)*(.3+.9*fract(ch*77.+dot(V,normal)*6.))*smoothstep(.012,.004,pix); }`);
    c('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao*ao; reflectedLight.directDiffuse*=mix(.6,1.,ao);
      #if NUM_DIR_LIGHTS>0
      { vec3 V=normalize(vViewPosition),S=vec3(0.); for(int i=0;i<NUM_DIR_LIGHTS;i++){ vec3 L=directionalLights[i].direction; float d=dot(nonPerturbedNormal,L); S+=directionalLights[i].color*(max(0.,(d+.5)/1.5)-max(0.,d)+.6*pow(saturate(dot(V,-normalize(L+nonPerturbedNormal*.35))),3.)); } reflectedLight.directDiffuse+=S*vM2.z*(1.-den)*(co*.85+co*co*.4)*.24*ao; }
      #endif`);
    c('#include <opaque_fragment>', `{ float bo=pow(1.-saturate(dot(nonPerturbedNormal,normalize(vViewPosition))),2.6); outgoingLight+=co*bo*(vM1.x*.55+vM1.z*.15)*ao*(1.-den); }\n#include <opaque_fragment>`);
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'tejer' + JSON.stringify(defs);
  const o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.receiveShadow = true; o.userData.u = v; const q = new THREE.Mesh(g, INVISIBLE); q.castShadow = true; q.frustumCulled = false; q.customDepthMaterial = sombra(u, defs); o.add(q);
  if (m.nap.some(n => n > .05)) o.add(felpa(g, v, defs));
  for (const [t, w] of m.hebras) { const h = t.hebra, A = area(m, w), n = Math.round(Math.min(h.por * (t.densidad ?? 1) * A * (.07 / (t.largo ?? .07)) ** .3, 16000)); if (n < 20) continue; const { por, ...r } = h; const p = pelaje({ ...m, pelo: w }, u, defs, { ...r, largo: t.largo ?? h.largo, ...(t.rizo !== undefined && { rizo: t.rizo }), ...(t.peina && { peina: t.peina }), cuantos: n, puntas: num(t.puntas ?? 0xffffff), mezcla: t.puntas !== undefined ? .7 : .2 }); p.userData.u.uHalo.value = .5; o.add(p); }
  return o;
}
const num = c => typeof c === 'string' ? parseInt(c.replace('#', ''), 16) || 0 : c;
function area(m, w) { let A = 0; const p = m.pos; for (let t = 0; t < m.idx.length; t += 3) { const a = m.idx[t] * 3, b = m.idx[t + 1] * 3, c = m.idx[t + 2] * 3; if (w[a / 3] < .05 || m.den[a / 3] > .012) continue; const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], u = p[c] - p[a], v = p[c + 1] - p[a + 1], q = p[c + 2] - p[a + 2]; A += Math.hypot(y * q - z * v, z * u - x * q, x * v - y * u) / 2; } return A; }

// Felpa: la misma malla en capas cada vez más altas; cada capa solo dibuja las fibras que llegan.
function felpa(g0, u, defs, { nap = .042, capas = 13 } = {}) {
  const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'aCol', 'aDen', 'aEx', 'aNap']) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index); g.instanceCount = capas;
  const v = { ...u, uFib: { value: texturaFibra() }, uCapas: { value: capas }, uNap: { value: nap } }, m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .9 }); m.defines = { ...m.defines, ...defs };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, v);
    s.vertexShader = cambia(cambia(cambia(s.vertexShader, '#include <common>', '#include <common>\n' + DEFORMA + 'attribute vec3 aCol; attribute vec2 aEx; attribute float aDen,aNap; uniform vec4 uBulto; uniform float uInfla,uNap,uCapas,uLargoPelo; uniform vec3 uViento; varying vec3 vCol,vR; varying float vCapa,vNap,vAo;'),
      '#include <beginnormal_vertex>', `vec3 P=position,objectNormal=normal; float ca=float(gl_InstanceID+1)/uCapas; vR=position; vCol=aCol; vCapa=ca; vNap=aNap*(1.-smoothstep(0.,.012,aDen)); vAo=aEx.x; { vec3 q=position-uBulto.xyz; P+=normal*uInfla*exp(-dot(q,q)/(uBulto.w*uBulto.w)); } deforma(P,objectNormal); P+=objectNormal*uNap*ca*vNap*uLargoPelo; P+=(uViento*.25+vec3(0.,-.3,0.))*uNap*ca*ca*vNap;`), '#include <begin_vertex>', 'vec3 transformed=P;');
    s.fragmentShader = cambia(cambia(cambia(cambia(s.fragmentShader, '#include <common>', '#include <common>\n' + TONO + 'uniform mediump sampler3D uFib; varying vec3 vCol,vR; varying float vCapa,vNap,vAo;'), '#include <color_fragment>', `if(vNap<.04) discard; vec2 fb=texture(uFib,vR*4.6).rg; float gr=texture(uFib,vR*.55+.31).r, mech=texture(uFib,vR*1.3+.7).r; if(fb.r*(.7+.6*mech)<vCapa*.95) discard; vec3 co=tono(vCol)*(.55+.55*vCapa+.1*gr)*(.94+.1*fb.g)*mix(.7,1.,vAo); diffuseColor.rgb=co;`),
      '#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'), '#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.2)*.75*vAo;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'felpa' + JSON.stringify(defs); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.userData.detalle = k => { v.uCapas.value = g.instanceCount = Math.max(5, Math.round(capas * k)); }; return o;
}

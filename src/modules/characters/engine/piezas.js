// Piezas que se cosen a cualquier parte del cuerpo: cuernos, abanicos (alas, orejas, golas, laminillas), jirones, púas, cristales, llamas...
import * as THREE from 'three';
import { dado } from './malla.js';
import { fundir, vestir, numCol } from './formas.js';
import { piel } from './piel.js';
import { cambia, pelaje } from './tela.js';
import { halo, llama } from './ojos.js';
const V = (...a) => new THREE.Vector3(...a), Y = V(0, 1, 0);

/* Tubo afilado que sigue una curva: cuernos, antenas, raíces, dedos, goterones. */
export function tubo(pts, radio, { lados = 14, anillas = 0, hondo = .12, aplasta = 1 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts), n = Math.max(10, Math.round(c.getLength() / .022)), F = c.computeFrenetFrames(n), pos = [], ix = [], T = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPointAt(t); let r = radio(t); if (anillas) r *= 1 - hondo * Math.abs(Math.sin(t * anillas * Math.PI)) ** .6 * (1 - t * .5);
    for (let j = 0; j < lados; j++) { const a = j / lados * 6.2832; T.copy; const q = p.clone().addScaledVector(F.normals[i], Math.cos(a) * r).addScaledVector(F.binormals[i], Math.sin(a) * r * aplasta); pos.push(q.x, q.y, q.z); T.push(t); if (i < n) { const b = i * lados, k = (j + 1) % lados; ix.push(b + j, b + k, b + j + lados, b + k, b + k + lados, b + j + lados); } } }
  for (const [i, s] of [[0, -1], [n, 1]]) { const p = c.getPointAt(i / n), k = pos.length / 3, tg = c.getTangentAt(i / n).multiplyScalar(s * radio(i / n) * .7); pos.push(p.x + tg.x, p.y + tg.y, p.z + tg.z); T.push(i / n); for (let j = 0; j < lados; j++) { const a = i * lados + j, b = i * lados + (j + 1) % lados; s > 0 ? ix.push(a, b, k) : ix.push(b, a, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ix); g.computeVertexNormals(); g.userData.t = T; return g;
}
export function junta(L) {
  const p = [], n = [], ix = [], t = []; for (const g of L) { const b = p.length / 3; for (const v of g.attributes.position.array) p.push(v); for (const v of g.attributes.normal.array) n.push(v); for (const v of g.index.array) ix.push(v + b); if (g.userData.t) for (const v of g.userData.t) t.push(v); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setIndex(ix); g.userData.t = t; return g;
}
const claro = g => i => [.55 + .75 * (g.userData.t[i] ?? .5), (g.userData.t[i] ?? 0) * .5];

/* dir hacia dónde nace; hacia a dónde se tuerce; curva cuánto; ramas cuántas puntas le salen. */
export function cuerno(q, dir, mat, comun, az) {
  const { largo = .5, r = .07, curva = 1, ramas = 0, anillas = 0, punta = .12, riza = 0, aplasta = 1 } = q, hacia = V(...(q.hacia || [0, 1, 0])), G = [];
  if (q._l < 0) hacia.x *= -1;
  const crece = (p, d, L, R, n, nivel) => { const P = [p.clone()]; d = d.clone().normalize(); const h = hacia.clone().normalize(), N = 9; for (let i = 0; i < N; i++) { d.lerp(h, curva * .16).normalize(); if (riza) d.applyAxisAngle(V(1, 0, 0), riza * .35 * (i / N)); if (nivel || ramas) d.add(V(az() - .5, az() - .5, az() - .5).multiplyScalar(.22)).normalize(); p = p.clone().addScaledVector(d, L / N); P.push(p);
      if (n && nivel < 2 && i > 0 && i % Math.max(2, Math.round(N / (n + 1))) === 0) { const lado = V(((i >> 1) % 2 ? 1 : -1) * (.6 + az() * .5), .1 + az() * .4, .5 * az()).cross(d).cross(d).negate().normalize(); crece(p, d.clone().multiplyScalar(.5).add(lado), L * (.4 + .25 * az()) * (1 - i / N * .5), R * (1 - i / N * .6) * .85, nivel ? 0 : 1, nivel + 1); } }
    G.push(tubo(P, t => R * (1 - (1 - punta) * t ** .9), { anillas: nivel ? 0 : anillas, lados: nivel ? 9 : 14, aplasta })); };
  crece(V(0, -.02, 0).addScaledVector(dir, -r * .7), dir, largo, r, ramas, 0);
  const g = junta(G); return piel(vestir(g, mat, claro(g)), comun, {}, { humedo: q.humedo || 0 });
}

/* Abanico: membrana con varillas. Según la abertura es ala, oreja, aleta, gola o laminillas de seta. */
export function abanico(q, comun, az) {
  const { largo = .6, dentro = 0, abre = [-1, 1], varillas = 7, festón = .22, roto = .3, copa = .15, color = 0x6a5140, dos = 0x1d1210, patron = '', ondas = 0, alarga = 1, brillo = 0, luz = 0xffc070 } = q;
  const nu = varillas * 8, nv = 14, p = [], uv = [], ix = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, a = abre[0] + (abre[1] - abre[0]) * u, k = u * varillas, e = Math.abs(Math.sin(k * Math.PI)); const cerrado = Math.abs(abre[1] - abre[0]) > 6;
    const R = dentro + (largo - dentro) * v * (1 - festón * e * v) * (cerrado ? 1 : .55 + .45 * Math.sin(Math.PI * (.12 + .8 * u) ** alarga));
    p.push(Math.sin(a) * R, Math.cos(a) * R, copa * v * v * largo + (ondas ? Math.sin(k * Math.PI * 2) * ondas * v * largo : -e * .05 * v * largo)); uv.push(u, v);
    if (i < nu && j < nv) { const b = i * (nv + 1) + j; ix.push(b, b + nv + 1, b + 1, b + 1, b + nv + 1, b + nv + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .75, side: THREE.DoubleSide, envMapIntensity: .6 }); m.defines = { ...m.defines, USE_UV: '' };
  const u = { uA: { value: new THREE.Color(numCol(color)) }, uD: { value: new THREE.Color(numCol(dos)) }, uZ: { value: new THREE.Vector4(varillas, roto, patron === 'ojo' ? 1 : patron === 'rayas' ? 2 : 0, az() * 50) }, uOjo: { value: new THREE.Vector2(Math.sin(abre[0] + (abre[1] - abre[0]) * .4), Math.cos(abre[0] + (abre[1] - abre[0]) * .4)).multiplyScalar(largo * .5) }, uTono: comun.uTono, uLz: { value: new THREE.Color(numCol(luz)).multiplyScalar(brillo) } };
  const F = `varying vec2 vUv2,vPo; uniform vec2 uOjo; uniform vec3 uA,uD,uLz; uniform vec4 uZ; float az2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+uZ.w)*43758.5);} float nb(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(az2(i),az2(i+vec2(1.,0.)),f.x),mix(az2(i+vec2(0.,1.)),az2(i+1.),f.x),f.y);} uniform float uTono;
    bool roto(vec2 w){ float k=w.x*uZ.x, n=nb(vec2(k*3.,w.y*6.))*.6+nb(vec2(k*9.,w.y*17.))*.4, en=abs(fract(k+.5)-.5)*2.; return n<uZ.y*(.25+.75*smoothstep(.3,1.,w.y))*smoothstep(.0,.35,en)*.85 || w.y>1.-uZ.y*.35*nb(vec2(k*7.,3.)); }`;
  const corta = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vUv2,vPo;').replace('#include <begin_vertex>', 'vUv2=uv; vPo=position.xy; vec3 transformed=position;').replace('void main() {', 'void main() {'); };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); corta(s); s.fragmentShader = cambia(cambia(cambia(s.fragmentShader, '#include <common>', '#include <common>\n' + F), '#include <color_fragment>', `vec2 w=vUv2; if(roto(w)) discard; float k=w.x*uZ.x, va=abs(fract(k+.5)-.5)*2., n=nb(vec2(k*1.7,w.y*5.))*.6+nb(vec2(k*5.,w.y*13.))*.4, ve=pow(1.-abs(nb(vec2(k*2.+w.y*2.,w.y*4.))*2.-1.),10.);
      vec3 co=mix(uA,uD,smoothstep(.2,1.,w.y)*.55+.3*n); co=mix(co,uD*.6,.4*ve); co=mix(co,uD*.35,1.-smoothstep(.03,.13,va)); co*=.72+.5*nb(vec2(k*26.,w.y*60.));
      if(uZ.z>.5&&uZ.z<1.5){ vec2 q=(vPo-uOjo)/length(uOjo)*2.3; float r=length(q)*(1.+.15*n); co=mix(co,uD*.15,smoothstep(.52,.47,r)); co=mix(co,vec3(.75,.5,.2),smoothstep(.42,.38,r)); co=mix(co,vec3(.01),smoothstep(.3,.26,r)); co=mix(co,vec3(.8,.75,.6),smoothstep(.09,.05,length(q-vec2(-.08,.09)))); }
      if(uZ.z>1.5) co=mix(co,uD*.4,smoothstep(-.2,.3,sin(w.y*26.+n*4.))); diffuseColor.rgb=co;`),
    '#include <opaque_fragment>', `outgoingLight+=uLz*(.3+co)*(1.-w.y*.5);
      #if NUM_DIR_LIGHTS>0
      { vec3 V=normalize(vViewPosition); for(int i=0;i<NUM_DIR_LIGHTS;i++){ vec3 L=directionalLights[i].direction; outgoingLight+=directionalLights[i].color*co*vec3(1.1,.8,.6)*.16*max(0.,-dot(normal,L)*sign(dot(normal,V))); } }
      #endif
      #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'abanico';
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = true; return o;
}

/* Jirones: tiras de tela deshilachada que siguen el cuerpo desde un punto hasta otro y ondean. T = lista de { a, m, b, w, c }. */
export function jirones(T, comun, { ondea = 1, roto = .35, ribete, trama = 0 } = {}) {
  const S = 12, W = 4, p = [], ix = []; for (let i = 0; i <= S; i++) for (let j = 0; j <= W; j++) { p.push(j / W - .5, i / S, 0); if (i < S && j < W) { const b = i * (W + 1) + j; ix.push(b, b + W + 1, b + 1, b + 1, b + W + 1, b + W + 2); } }
  const g = new THREE.InstancedBufferGeometry(), n = T.length, at = (k, d, f) => { const a = new Float32Array(n * d); T.forEach((t, i) => a.set(f(t, i), i * d)); g.setAttribute(k, new THREE.InstancedBufferAttribute(a, d)); };
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  at('iA', 3, t => t.a.toArray()); at('iB', 3, t => t.b.toArray()); at('iM', 3, t => t.m.toArray()); at('iC', 3, t => new THREE.Color(numCol(t.c)).toArray()); at('iR', 4, (t, i) => [t.w, (i * .618) % 1, (i * .381 + .2) % 1, t.l ?? 1]); g.instanceCount = n;
  const u = { ...comun, uOn: { value: ondea }, uRo: { value: roto }, uRi: { value: new THREE.Color(numCol(ribete ?? 0)) }, uTr: { value: new THREE.Vector2(ribete === undefined ? 0 : 1, trama) } }, m = new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide, envMapIntensity: .5 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = cambia(cambia(cambia(s.vertexShader, '#include <common>', '#include <common>\nattribute vec3 iA,iB,iM,iC; attribute vec4 iR; uniform vec3 uViento; uniform float uOn,uReloj; varying vec3 vC; varying vec4 vT;'),
      '#include <beginnormal_vertex>', `float t=position.y,x=position.x,q=1.-t; vec3 P=q*q*iA+2.*q*t*iM+t*t*iB, T=normalize(2.*q*(iM-iA)+2.*t*(iB-iM)); vec3 fu=normalize(vec3(iA.x+iB.x,.0,iA.z+iB.z)+vec3(0.,0.,1e-3)), S=normalize(cross(fu,T)), N=cross(T,S);
        float fa=6.283*iR.y, on=sin(t*5.+fa+uReloj*(1.1+iR.z))*.5+sin(t*9.+fa*3.)*.5, pl=sin(x*9.+fa+t*2.)*.09*iR.x*(.4+t); 
        P+=S*x*iR.x*(1.+.25*sin(t*4.+fa))+N*(pl+on*.045*uOn*t+(.25-x*x)*iR.x*.35)+uViento*t*t*.35*uOn+S*on*.03*uOn*t;
        vec3 objectNormal=normalize(N+S*(x*1.1-cos(x*9.+fa+t*2.)*.75*(.4+t))-T*cos(t*5.+fa+uReloj)*.12*uOn); vC=iC; vT=vec4(x,t,iR.y,iR.x);`), '#include <begin_vertex>', 'vec3 transformed=P;');
    s.fragmentShader = cambia(cambia(s.fragmentShader, '#include <common>', `#include <common>\nvarying vec3 vC; varying vec4 vT; uniform float uRo; uniform vec3 uRi; uniform vec2 uTr; float a3(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n3(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(a3(i),a3(i+vec2(1.,0.)),f.x),mix(a3(i+vec2(0.,1.)),a3(i+1.),f.x),f.y);}
      uniform float uTono; vec3 tn(vec3 c){ vec3 k=vec3(.57735); float a=cos(uTono),b=sin(uTono); return max(vec3(0.),c*a+cross(k,c)*b+k*dot(k,c)*(1.-a)); }`), '#include <color_fragment>', `vec2 w=vec2(vT.x*vT.w*70.,vT.y*46.)+vT.z*90.; float h=n3(vec2(w.x*2.2,vT.z*30.)), g2=n3(w*.35), fino=1.-smoothstep(.4,1.6,fwidth(w.y)*3.);
      if(vT.y>1.-uRo*(.15+.85*h*g2*1.6)||abs(vT.x)>.5-.16*uRo*n3(vec2(vT.y*22.,vT.z*9.))||n3(w*.22+7.)<uRo*.42*vT.y) discard;
      float tr=sin(w.x*4.)*sin(w.y*4.); vec3 co=tn(vC)*(.45+.75*g2)*(1.+.07*tr*fino)*mix(1.,.55,smoothstep(.5,1.,vT.y)*g2); if(uTr.x>.5){ float bx=(.5-abs(vT.x))*vT.w, d=smoothstep(.006,.0,abs(bx-.022)-.007)+smoothstep(.004,0.,abs(bx-.04)-.002); vec2 m=vec2(vT.x*vT.w,vT.y*.75); vec2 z=abs(fract(m*vec2(9.,9.))-.5); d+=uTr.y*(smoothstep(.05,0.,abs(z.x+z.y-.36)-.03)+smoothstep(.05,0.,length(z)-.08)); d=min(d,1.)*smoothstep(.25,.5,g2+.1); co=mix(co,uRi*(.5+.7*g2),d); }
      co*=mix(.4,1.,smoothstep(0.,.25,vT.y)); diffuseColor.rgb=co;`); };
  m.customProgramCacheKey = () => 'jirones'; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; return o;
}

/* Púas, cristales, setas, llamas, faroles: objetos sueltos con el eje +Y hacia fuera. */
export const SUELTAS = {
  pua: (q, mat, comun, az) => cuerno({ largo: .2, r: .04, curva: .3, ...q }, V(0, 1, 0), mat, comun, az),
  cristal: (q, mat, comun, az) => { const G = new THREE.Group(), c = new THREE.Color(numCol(q.color ?? 0x58c0b0)), M = new THREE.MeshPhysicalMaterial({ color: c, roughness: .08, metalness: 0, clearcoat: 1, flatShading: true, emissive: c, emissiveIntensity: q.brillo ?? .35, envMapIntensity: 2 });
    for (let i = 0; i < (q.n ?? 5); i++) { const L = (q.largo ?? .35) * (i ? .35 + .5 * az() : 1), R = L * (.13 + .06 * az()), g = new THREE.CylinderGeometry(R * .85, R, L * .72, 6), g2 = new THREE.ConeGeometry(R * .85, L * .28, 6), a = new THREE.Mesh(g, M), b = new THREE.Mesh(g2, M), H = new THREE.Group(); a.position.y = L * .3; b.position.y = L * .8; a.castShadow = b.castShadow = true; H.add(a, b); H.rotation.set(i ? (az() - .5) * 1.5 : 0, az() * 6, i ? (az() - .5) * 1.5 : 0); G.add(H); } return G; },
  seta: (q, mat, comun, az) => { const s = q.r ?? .1; return piel(fundir([{ t: 'hueso', a: [0, -.05 * s, 0], b: [.15 * s, 1.1 * s, 0], r: [.28 * s, .2 * s], mat: 'pie' }, { t: 'bola', p: [.16 * s, 1.15 * s, 0], r: [s, .72 * s, s], mat: 'sombrero', k: .02 }, { t: 'bola', p: [.16 * s, .72 * s, 0], r: [.95 * s, .4 * s, .95 * s], hueco: true, k: .02 }], { sombrero: mat, pie: { ...mat, col: () => [.42, .34, .25] } }, { celda: s / 8 }), comun, {}, { humedo: .3 }); },
  llama: q => { const G = new THREE.Group(), f = llama(q.alto ?? .3), h = halo(q.color ?? 0xff9a40, (q.alto ?? .3) * 5, .28); h.position.y = (q.alto ?? .3) * .4; G.add(f, h); G.userData = { llama: f, luz: { c: q.color ?? 0xff8a38, f: q.fuerza ?? 2.4, y: (q.alto ?? .3) * .5 } }; return G; },
  farol: q => { const G = new THREE.Group(), r = q.r ?? .07, c = new THREE.Color(numCol(q.color ?? 0x7ff0d8)), b = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: q.brillo ?? 1.6, roughness: .1, clearcoat: 1 })); G.add(b, halo(q.color ?? 0x7ff0d8, r * 9, .45)); G.userData.luz = { c: q.color ?? 0x7ff0d8, f: q.fuerza ?? 1.8, y: 0 }; return G; },
};
export function cadena(P, r, mat, comun) {
  const c = new THREE.CatmullRomCurve3(P), n = Math.round(c.getLength() / (r * 2.1)), g = new THREE.TorusGeometry(r, r * .3, 7, 14), M = new THREE.MeshStandardMaterial({ color: new THREE.Color(...mat.col(0, 0, 0)), metalness: .9, roughness: .42 }), I = new THREE.InstancedMesh(g, M, n + 1), o = new THREE.Object3D();
  for (let i = 0; i <= n; i++) { const t = i / n; o.position.copy(c.getPointAt(t)); o.up.set(0, 0, 1); o.lookAt(o.position.clone().add(c.getTangentAt(t))); o.rotateY(Math.PI / 2); o.rotateX(i % 2 ? 1.2 : -.4); o.scale.set(1.25, 1, 1); o.updateMatrix(); I.setMatrixAt(i, o.matrix); } I.castShadow = I.receiveShadow = true; I.frustumCulled = false; return I;
}

/* Capa: paño que nace en los hombros y cae por detrás. q.borde = puntos del cuello, de un hombro al otro por la espalda. */
export function capa(q, mat, comun) {
  const B = q.borde.map(p => V(...p)), nu = 64, nv = 18, c = new THREE.CatmullRomCurve3(B), p = [], ix = [], uv = [], L = q.largo, C = V(...(q.eje || [0, 0, 0]));
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, a = c.getPointAt(u), o = a.clone().sub(C).setY(0).normalize(), pl = Math.sin(u * Math.PI * 13) * .055 * (.25 + v), w = a.addScaledVector(o, (q.vuelo ?? .35) * v * L * (.45 + .55 * v) + .03 + pl);
    w.y = Math.max(w.y - v * L, .03 + .02 * Math.sin(u * 40)); p.push(w.x, w.y, w.z); uv.push(u, v); if (i < nu && j < nv) { const b = i * (nv + 1) + j; ix.push(b, b + nv + 1, b + 1, b + 1, b + nv + 1, b + nv + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...mat.col(0, 0, 0)), roughness: .95, side: THREE.DoubleSide, envMapIntensity: .5 }), u = { uViento: comun.uViento, uReloj: comun.uReloj }; m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = cambia(cambia(s.vertexShader, '#include <common>', '#include <common>\nuniform vec3 uViento; uniform float uReloj;'), '#include <begin_vertex>', 'vec3 transformed=position+uViento*uv.y*uv.y*.8; transformed+=normal*sin(uv.x*9.+uv.y*5.-uReloj*2.2)*.03*uv.y;');
    s.fragmentShader = cambia(s.fragmentShader, '#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=(gl_FrontFacing?1.:.55)*mix(.75,1.05,vUv.y);'); };
  m.customProgramCacheKey = () => 'capa'; const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o;
}

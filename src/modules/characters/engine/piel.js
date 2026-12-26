// Materia: un solo sombreado que, según unos pesos por vértice, es piel, escama, hueso, cera, corteza, tela o metal.
// Como los pesos van en la malla, dos materias se funden donde se juntan dos piezas.
import * as THREE from 'three';
import { DEFORMA, TONO, cambia, sombra, INVISIBLE } from './tela.js';
import { dado } from './malla.js';

// Ruido 3D que se repite: R poros (celdas), G nubes, B arrugas, A grietas entre celdas.
let ruido;
export function texturaRuido() {
  if (ruido) return ruido;
  const n = 80, q = 16, az = dado(11), c = new Float32Array(q ** 3 * 3).map(az), H = THREE.DataUtils.toHalfFloat, d = new Uint16Array(n ** 3 * 4), w = v => (v + q) % q;
  const red = [5, 10, 20, 40].map(k => ({ k, v: new Float32Array(k ** 3).map(az) })), s = t => t * t * (3 - 2 * t);
  const val = ({ k, v }, x, y, z) => { x = (x % 1 + 1) % 1 * k; y = (y % 1 + 1) % 1 * k; z = (z % 1 + 1) % 1 * k; const i = x | 0, j = y | 0, l = z | 0, a = s(x - i), b = s(y - j), e = s(z - l), g = (p, r, t) => v[(i + p) % k + k * ((j + r) % k + k * ((l + t) % k))], m = (p, r, t) => p + (r - p) * t;
    return m(m(m(g(0, 0, 0), g(1, 0, 0), a), m(g(0, 1, 0), g(1, 1, 0), a), b), m(m(g(0, 0, 1), g(1, 0, 1), a), m(g(0, 1, 1), g(1, 1, 1), a), b), e); };
  for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) {
    const X = x / n, Y = y / n, Z = z / n, u = X * q, v = Y * q, t = Z * q, i = u | 0, j = v | 0, k = t | 0; let f1 = 9, f2 = 9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) { const r = (w(i + a) + q * (w(j + b) + q * w(k + e))) * 3, D = (i + a + c[r] - u) ** 2 + (j + b + c[r + 1] - v) ** 2 + (k + e + c[r + 2] - t) ** 2; if (D < f1) { f2 = f1; f1 = D; } else if (D < f2) f2 = D; }
    f1 = Math.sqrt(f1); f2 = Math.sqrt(f2); const n1 = val(red[0], X, Y, Z), n2 = val(red[1], X, Y, Z), n3 = val(red[2], X, Y, Z), n4 = val(red[3], X, Y, Z);
    const wx = X + n1 * .16, wy = Y + n2 * .1, arr = Math.abs(val(red[1], wx, wy, Z) * 2 - 1), ar2 = Math.abs(val(red[2], wx, wy, Z + n1 * .1) * 2 - 1);
    d[o] = H(Math.min(1, f1)); d[o + 1] = H(n1 * .5 + n2 * .28 + n3 * .14 + n4 * .08); d[o + 2] = H(Math.min(1, arr * 1.5) * .62 + Math.min(1, ar2 * 1.6) * .38); d[o + 3] = H(Math.min(1, (f2 - f1) * 2.2));
  }
  ruido = new THREE.Data3DTexture(d, n, n, n); ruido.format = THREE.RGBAFormat; ruido.type = THREE.HalfFloatType; ruido.wrapS = ruido.wrapT = ruido.wrapR = THREE.RepeatWrapping;
  ruido.minFilter = ruido.magFilter = THREE.LinearFilter; ruido.unpackAlignment = 1; ruido.needsUpdate = true; return ruido;
}

/* Tipos de materia. arr arrugas, por poros, gri grietas, esc escamas, tej tejido, rug rugosidad, met metal, san luz que atraviesa. */
export const MATERIAS = {
  piel: { arr: .8, por: .5, gri: 0, esc: 0, tej: 0, rug: .55, met: 0, san: .55, color: 0xa58a72 },
  humeda: { arr: .5, por: .35, gri: 0, esc: 0, tej: 0, rug: .2, met: 0, san: .6, color: 0x4b6a5c },
  escama: { arr: .25, por: 0, gri: 0, esc: 1, tej: 0, rug: .34, met: .1, san: .25, color: 0x3d5a4a },
  hueso: { arr: .15, por: .3, gri: .55, esc: 0, tej: 0, rug: .6, met: 0, san: .3, color: 0xcdbb95 },
  cera: { arr: .12, por: .08, gri: 0, esc: 0, tej: 0, rug: .32, met: 0, san: 1, color: 0xe2cfa4 },
  corteza: { arr: 1.3, por: .3, gri: .8, esc: 0, tej: 0, rug: .9, met: 0, san: .08, color: 0x4d3b2b },
  hongo: { arr: .3, por: .7, gri: .12, esc: 0, tej: 0, rug: .5, met: 0, san: .75, color: 0xb59a7a },
  quitina: { arr: .12, por: .25, gri: 0, esc: .25, tej: 0, rug: .22, met: .3, san: .1, color: 0x2a2130 },
  piedra: { arr: .3, por: .5, gri: .9, esc: 0, tej: 0, rug: .9, met: 0, san: 0, color: 0x6b6a68 },
  cuero: { arr: .55, por: .6, gri: .15, esc: 0, tej: 0, rug: .5, met: 0, san: .05, color: 0x3a261b },
  tela: { arr: .12, por: 0, gri: 0, esc: 0, tej: 1, rug: .92, met: 0, san: .1, color: 0x3a2430 },
  metal: { arr: .1, por: .35, gri: .1, esc: 0, tej: 0, rug: .38, met: .95, san: 0, color: 0x9a7436 },
};

export function piel(m, u, defs = {}, { humedo = 0, fino = 0, dibujo = 0, hilo, grano = 1, sangre = 0x8a2a18, dentro = 0x3d0a10, foco, brocado = 0, infla } = {}) {
  const g = new THREE.BufferGeometry(), a = (n, d, t) => g.setAttribute(n, new THREE.BufferAttribute(d, t));
  a('position', m.pos, 3); a('normal', m.nor, 3); a('aCol', m.col, 3); a('aDen', m.den, 1); a('aM1', m.m1, 4); a('aM2', m.m2, 4); a('aEx', m.ex, 3); g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  const v = { ...u, uRui: { value: texturaRuido() }, uGr: { value: grano }, uSangre: { value: new THREE.Color(sangre) }, uDentro: { value: new THREE.Color(dentro) }, uHum: { value: humedo }, uBro: { value: brocado }, uFino: { value: fino }, uDib: { value: dibujo }, uHilo: { value: hilo === undefined ? new THREE.Vector4(.62, .42, .16, .6) : new THREE.Vector4(...new THREE.Color(hilo).toArray(), .9) },
    uFoco: { value: new THREE.Vector4(...(foco?.p || [0, 0, 0]), foco?.r || .001) }, uFocoC: { value: new THREE.Color(foco?.c || 0).multiplyScalar(foco?.f || 0) }, uInfla: infla?.u || { value: 0 }, uBulto: { value: new THREE.Vector4(...(infla?.p || [0, 0, 0]), infla?.r || .3) } };
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 1, metalness: 1, clearcoat: humedo * .6, clearcoatRoughness: .3, envMapIntensity: .8 }); mat.defines = { ...mat.defines, ...defs };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, v);
    s.vertexShader = cambia(cambia(cambia(s.vertexShader, '#include <common>', '#include <common>\n' + DEFORMA + `attribute vec3 aCol,aEx;
      #ifdef VETA
      attribute vec3 aVeta; varying vec3 vVeta;
      #endif
      attribute float aDen; attribute vec4 aM1,aM2; uniform vec4 uBulto; uniform float uInfla;
      varying vec3 vCol,vR,vEx; varying float vDen; varying vec4 vM1,vM2; varying mat3 vB;`),
    '#include <beginnormal_vertex>', `vec3 P=position,objectNormal=normal; vR=position;
      #ifdef VETA
      vVeta=aVeta;
      #endif
      vCol=aCol; vEx=aEx; vDen=aDen; vM1=aM1; vM2=aM2;
      { vec3 q=position-uBulto.xyz; P+=normal*uInfla*exp(-dot(q,q)/(uBulto.w*uBulto.w)); }
      vec3 Q=P,ex=vec3(1.,0.,0.),ey=vec3(0.,1.,0.),ez=vec3(0.,0.,1.); deforma(Q,ex); Q=P; deforma(Q,ey); Q=P; deforma(Q,ez); vB=mat3(normalMatrix*ex,normalMatrix*ey,normalMatrix*ez); deforma(P,objectNormal);`),
    '#include <begin_vertex>', 'vec3 transformed=P;');
    let f = s.fragmentShader; const c = (x, y) => { f = cambia(f, x, y); };
    c('#include <common>', '#include <common>\n' + TONO + `uniform mediump sampler3D uRui; uniform float uGr,uHum,uBro,uFino,uDib; uniform vec4 uHilo; uniform vec3 uSangre,uDentro,uFocoC; uniform vec4 uFoco;
      varying vec3 vCol,vR,vEx; varying float vDen; varying vec4 vM1,vM2; varying mat3 vB;
      #ifdef VETA
      // La madera: fibras a lo largo de la pieza y, si es ancha (veta de más de 1), tablas.
      varying vec3 vVeta;
      vec2 veta(vec3 p,vec3 n){ float f=length(vVeta); if(f<.01) return vec2(0.); vec3 d=vVeta/f, w=normalize(cross(d,n)+1e-5); float tabla=0., junta=0.;
        if(f>1.01){ float s=dot(p,w)/.15; tabla=floor(s); junta=1.-smoothstep(.0,.07,.5-abs(fract(s)-.5)); p+=d*tabla*1.7; }
        vec3 q=p-d*dot(p,d)*.94; float a=texture(uRui,q*2.2).b, b=texture(uRui,q*5.5+.3).g, c=texture(uRui,q*.7+.1).g; float an=.5+.5*sin((c*9.+a*1.2)*6.28);
        return vec2(min(1.,f)*(.42*an+.38*a+.2*b-.5)+(f>1.01?(fract(sin(tabla*12.98)*43758.5)-.5)*.35:0.), junta); }
      #endif
      float finura(vec3 p){ vec4 a=texture(uRui,p*vec3(4.2,7.5,4.2)); return (.0052*a.b-.0026*(1.-a.r))*(1.-vM2.x); }
      float relieve(vec3 p){ vec4 a=texture(uRui,p*vec3(.75,1.5,.75)*uGr),b=texture(uRui,p*2.6*uGr+.37),e=texture(uRui,p*.85*uGr+.6);
        return vM1.x*(.026*a.b+.007*b.b)-vM1.y*.006*(1.-b.r)-vM1.z*.018*(1.-smoothstep(0.,.16,e.a))+vM1.w*.02*smoothstep(0.,.55,a.a); }`);
    c('#include <color_fragment>', `vec3 rp=vR; float den=smoothstep(.012,.022,vDen), lejos=clamp(length(fwidth(vR))*60.,0.,1.);
      vec4 n0=texture(uRui,rp*.5+.13), n1=texture(uRui,rp*1.7*uGr); float h0=relieve(rp); const float E=.011;
      vec3 gr=vec3(relieve(rp+vec3(E,0.,0.)),relieve(rp+vec3(0.,E,0.)),relieve(rp+vec3(0.,0.,E)))-h0; gr/=E;
      if(uFino>0.){ const float F=.0035; float f0=finura(rp); gr+=uFino*(vec3(finura(rp+vec3(F,0.,0.)),finura(rp+vec3(0.,F,0.)),finura(rp+vec3(0.,0.,F)))-f0)/F; }
      float tj=vM2.x; vec2 hi=vec2(atan(rp.x,rp.z)*80.,rp.y*210.); float fv=1.-smoothstep(.35,1.3,max(fwidth(rp.y)*210.,length(fwidth(rp.xz))*210.));
      float tr=sin(hi.x)*sin(hi.y); gr+=tj*fv*.16*vec3(cos(rp.x*210.),cos(hi.y),0.)*.6;
      vec3 co=tono(vCol); float nub=n0.g*.6+n1.g*.4;
      co*=mix(1.,.42+1.12*nub,.8)*(1.+.12*tj*fv*tr); co=mix(co,co*vec3(1.1,.93,.88),(1.-tj)*smoothstep(.5,.62,n0.g)*.5*vM2.w);
      float hueco=vM1.x*(1.-smoothstep(.12,.55,texture(uRui,rp*vec3(.75,1.5,.75)*uGr).b))*.55+vM1.z*(1.-smoothstep(0.,.14,texture(uRui,rp*.85*uGr+.6).a))*.8+vM1.w*(1.-smoothstep(0.,.35,texture(uRui,rp*vec3(.75,1.5,.75)*uGr).a))*.55;
      if(uFino>0.){ float pe=texture(uRui,rp*2.3+.7).g, li=texture(uRui,rp*vec3(4.2,7.5,4.2)).b; co*=1.-uFino*(1.-tj)*(.38*smoothstep(.56,.64,pe)+.3*(1.-smoothstep(.1,.5,li))); co=mix(co,vec3(dot(co,vec3(.33))),.12*uFino); }
      float ao=mix(.28,1.,vEx.x); co*=(1.-clamp(hueco,0.,.85))*mix(.45,1.,vEx.x); co*=1.+.55*vEx.y*(1.-tj*.5);
      #ifdef VETA
      if(length(vVeta)>.01){ vec3 nv=normalize(cross(dFdx(rp),dFdy(rp))); vec2 v0=veta(rp,nv); const float V=.006; co*=(1.+.75*v0.x)*(1.-.6*v0.y);
        gr+=.012*(vec3(veta(rp+vec3(V,0.,0.),nv).x,veta(rp+vec3(0.,V,0.),nv).x,veta(rp+vec3(0.,0.,V),nv).x)-v0.x)/V; }
      #endif
      float metal=vM2.z, rugo=vM2.y+.25*(n1.g-.5)+hueco*.2;
      if(uBro>0.){ vec2 b=vec2(atan(rp.x,rp.z)*5.,rp.y*8.); b.x+=step(.5,fract(b.y*.5))*.5; vec2 k=fract(vec2(b.x,b.y))-.5; float r=length(k*vec2(1.,.8)),an=atan(k.x,k.y); float dib=smoothstep(.03,.0,abs(r-.3-.07*cos(an*4.))-.025)+smoothstep(.03,0.,r-.1-.04*cos(an*6.)); if(uDib>.5){ float A=atan(rp.x,rp.z); if(uDib<1.5){ float x=fract(A*3.2+.5)-.5, on=sin(rp.y*15.)*.17; dib=smoothstep(.022,.0,abs(x-on)-.018); vec2 h=vec2(x-on*.2-.24*sign(sin(rp.y*15.)),fract(rp.y*15./6.2832*2.)-.5); dib+=smoothstep(.05,.0,length(h*vec2(1.5,.9))-.16); dib+=smoothstep(.02,0.,abs(abs(x)-.47)-.012); } else { vec2 q=vec2(A*4.5,rp.y*6.5); q=vec2(q.x+q.y,q.x-q.y); vec2 z=abs(fract(q)-.5); float m=max(z.x,z.y); dib=smoothstep(.03,0.,abs(m-.46)-.02)+smoothstep(.03,0.,length(z)-.07)+smoothstep(.025,0.,abs(length(z)-.2)-.012); } dib=min(dib,1.); }
        dib*=smoothstep(.36,.5,n1.g+.05)*tj*uBro; co=mix(co,uHilo.rgb*(.6+uHilo.a*nub),dib); metal=mix(metal,.75,dib); rugo=mix(rugo,.42,dib); }
      co=mix(co,uDentro*(.35+.9*n1.g)*(1.-.8*smoothstep(.08,.5,vDen)),den); metal*=1.-den; rugo=mix(rugo,.24,den); gr*=1.-.6*den; diffuseColor.rgb=co;`);
    c('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rugo,.08,1.);'); c('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;');
    c('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal), nonPerturbedNormal=normal; vec3 gv=vB*gr; normal=normalize(normal-(gv-dot(gv,normal)*normal)*1.15);');
    c('#include <emissivemap_fragment>', '{ vec3 q=rp-uFoco.xyz; totalEmissiveRadiance+=uFocoC*(.25+co*1.6)*exp(-dot(q,q)/(uFoco.w*uFoco.w)); } totalEmissiveRadiance+=co*vEx.z*2.4*(.6+.8*n1.g);');
    c('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao*ao; reflectedLight.directSpecular*=mix(.2,1.,ao); reflectedLight.directDiffuse*=mix(.55,1.,ao);
      #if NUM_DIR_LIGHTS>0
      { vec3 V=normalize(vViewPosition),S=vec3(0.); for(int i=0;i<NUM_DIR_LIGHTS;i++){ vec3 L=directionalLights[i].direction; float d=dot(nonPerturbedNormal,L); S+=directionalLights[i].color*(max(0.,(d+.55)/1.55)-max(0.,d)+.55*pow(saturate(dot(V,-normalize(L+nonPerturbedNormal*.35))),3.)); }
      reflectedLight.directDiffuse+=S*vM2.w*(1.-den)*mix(uSangre,co,.65)*.2*ao; }
      #endif`);
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'piel' + JSON.stringify(defs);
  const o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.receiveShadow = true; o.userData.u = v;
  const q = new THREE.Mesh(g, INVISIBLE); q.castShadow = true; q.frustumCulled = false; q.customDepthMaterial = sombra(u, defs); o.add(q); return o;
}

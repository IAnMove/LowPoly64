// Lee con la tarjeta gráfica lo que hace el sombreado de cada estilo, sin saber cómo está escrito por dentro:
//  - vertices(): posición, normal y color de cada vértice ya deformado.
//  - hornear(): color, rugosidad, normal y luz propia pintados sobre las cartas de textura.
import * as THREE from 'three';
const SIN = THREE.Material.prototype.onBeforeCompile;
export const propio = m => m.onBeforeCompile !== SIN;
const cierra = (s, t) => { const i = s.lastIndexOf('}'); return s.slice(0, i) + t + '\n}'; };

export class Captura {
  constructor(r) {
    this.r = r; this.esc = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(20, 1, 1, 2000); this.cam.position.z = 1000; this.cam.updateMatrixWorld();
    if (!r.extensions.has('EXT_color_buffer_float')) throw Error('Este navegador no deja leer los datos de la tarjeta gráfica (EXT_color_buffer_float).');
  }
  // Copia del material que escribe datos en vez de luz.
  copia(m, clave, vert, frag, extra) {
    const k = m.clone(); k.defines = { ...m.defines }; k.side = THREE.DoubleSide; k.transparent = false; k.blending = THREE.NoBlending; k.depthTest = k.depthWrite = false; k.alphaTest = 0; k.fog = false; k.toneMapped = false;
    k.onBeforeCompile = (s, r) => {
      m.onBeforeCompile(s, r); Object.assign(s.uniforms, extra);
      s.vertexShader = vert.cab + cierra(s.vertexShader, vert.fin);
      s.fragmentShader = frag.cab + cierra(s.fragmentShader.replace(/\bdiscard\b/g, 'tirado=true'), frag.fin);
    };
    k.customProgramCacheKey = () => m.customProgramCacheKey() + clave; return k;
  }
  pinta(o, rt, limpia) {
    const r = this.r, a = r.getRenderTarget(), c = r.autoClear, s = r.shadowMap.enabled, q = r.getClearAlpha(), col = r.getClearColor(new THREE.Color());
    r.autoClear = false; r.shadowMap.enabled = false; r.setClearColor(0, 0); r.setRenderTarget(rt); if (limpia) r.clear(); this.esc.add(o); o.frustumCulled = false; o.matrixAutoUpdate = false; o.updateMatrixWorld(true); r.render(this.esc, this.cam); this.esc.remove(o);
    r.setRenderTarget(a); r.autoClear = c; r.shadowMap.enabled = s; r.setClearColor(col, q);
  }
  lee(rt, i, Tipo) { const d = new Tipo(rt.width * rt.height * 4); this.r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, d, undefined, i); return d; }

  // base: { pos, nv } cambia la tira de las geometrías repetidas por otra más ligera. n: cuántas copias.
  vertices(malla, { base, n } = {}) {
    const g0 = malla.geometry, g = g0.isInstancedBufferGeometry ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]);
    if (base) { g.setAttribute('position', new THREE.BufferAttribute(base, 3)); g.setAttribute('normal', new THREE.BufferAttribute(base, 3)); }
    const nv = g.attributes.position.count, ni = g.isInstancedBufferGeometry ? n ?? g0.instanceCount : 1; if (ni > 1 || g.isInstancedBufferGeometry) g.instanceCount = ni;
    const W = 2048, H = Math.ceil(nv * ni / W), rt = new THREE.WebGLRenderTarget(W, H, { count: 3, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    const k = this.copia(malla.material, 'vertices', { cab: 'uniform vec4 uCap; varying vec3 vCapP,vCapN;\n', fin: 'vCapP=transformed; vCapN=objectNormal; { int q=gl_InstanceID*int(uCap.x)+gl_VertexID; gl_Position=vec4((float(q%int(uCap.y))+.5)/uCap.y*2.-1.,(float(q/int(uCap.y))+.5)/uCap.z*2.-1.,0.,1.); gl_PointSize=1.; }' },
      { cab: 'layout(location=1) out highp vec4 capB; layout(location=2) out highp vec4 capC; bool tirado=false; varying vec3 vCapP,vCapN;\n', fin: 'gl_FragColor=vec4(vCapP,1.); capB=vec4(vCapN,1.); capC=vec4(diffuseColor.rgb,1.);' }, { uCap: { value: new THREE.Vector4(nv, W, H, 0) } });
    const o = new THREE.Points(g, k); this.pinta(o, rt, true); const N = nv * ni, corta = i => { const d = this.lee(rt, i, Float32Array), s = new Float32Array(N * 3); for (let j = 0; j < N; j++) { s[j * 3] = d[j * 4]; s[j * 3 + 1] = d[j * 4 + 1]; s[j * 3 + 2] = d[j * 4 + 2]; } return s; };
    const s = { pos: corta(0), nor: corta(1), col: corta(2), nv, ni }; rt.dispose(); k.dispose(); return s;
  }

  // Lienzo de cuatro capas donde se van pintando todas las mallas de una misma textura.
  lienzo(S) { return new THREE.WebGLRenderTarget(S, S, { count: 4, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); }
  // La geometría trae aAt (sitio en la textura, 0..1) y aTg (hacia dónde crece u); si es de tiras repetidas, aCel dice el hueco de cada una.
  hornear(material, g, rt, limpia, tiras) {
    const v = { cab: `attribute vec2 aAt; attribute vec3 aTg; ${tiras ? 'attribute vec4 aCel;' : ''} varying vec3 vCapN,vCapT;\n`, fin: `vCapN=objectNormal; vCapT=aTg; vec2 capAt=${tiras ? 'aCel.xy+vec2(position.x+.5,position.y)*aCel.zw' : 'aAt'}; gl_Position=vec4(capAt*2.-1.,0.,1.);` };
    const f = { cab: 'layout(location=1) out highp vec4 capB; layout(location=2) out highp vec4 capC; layout(location=3) out highp vec4 capD; bool tirado=false; varying vec3 vCapN,vCapT;\n', fin: `
      vec3 capL=clamp(diffuseColor.rgb,0.,1.); gl_FragColor=vec4(mix(capL*12.92,1.055*pow(capL,vec3(1./2.4))-.055,step(.0031308,capL)),tirado?.004:1.);
      float capO=1.;
      #ifdef CAP_AO
      capO=mix(.35,1.,vEx.x);
      #endif
      capB=vec4(capO,clamp(roughnessFactor,.05,1.),clamp(metalnessFactor,0.,1.),1.);
      ${tiras ? 'capC=vec4(.5,.5,1.,1.);' : 'vec3 capN=normalize(vCapN),capT=normalize(vCapT-capN*dot(capN,vCapT)); capC=vec4(normalize(vec3(dot(normal,capT),dot(normal,cross(capN,capT)),max(.15,dot(normal,capN))))*.5+.5,1.);'}
      capD=vec4(sqrt(clamp(totalEmissiveRadiance/4.,0.,1.)),1.);` };
    const k = this.copia(material, 'horno' + (tiras ? 'T' : ''), v, f, {}); if (g.attributes.aEx) k.defines.CAP_AO = ''; if (material.flatShading) k.flatShading = false;
    const o = new THREE.Mesh(g, k); this.pinta(o, rt, limpia); k.dispose();
  }
  // Extiende el borde de cada carta para que no asome el fondo al filtrar.
  derrama(d, S, pasadas = 4) {
    const L = d[0], lleno = new Uint8Array(S * S); for (let i = 0; i < S * S; i++) lleno[i] = L[i * 4 + 3] ? 1 : 0;
    for (let p = 0; p < pasadas; p++) { const n = []; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; if (lleno[i]) continue; const v = x && lleno[i - 1] ? i - 1 : x < S - 1 && lleno[i + 1] ? i + 1 : y && lleno[i - S] ? i - S : y < S - 1 && lleno[i + S] ? i + S : -1; if (v >= 0) n.push(i, v); }
      for (let q = 0; q < n.length; q += 2) { for (const a of d) for (let c = 0; c < 4; c++) a[n[q] * 4 + c] = a[n[q + 1] * 4 + c]; lleno[n[q]] = 1; } }
    return lleno;
  }
}

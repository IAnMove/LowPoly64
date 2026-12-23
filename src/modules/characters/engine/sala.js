// Escenario neutro con suelo, y una luz para cada estilo.
import * as THREE from 'three';
const LUZ = {
  'Dibujo animado': { fondo: [0xa8d4e6, 0x4f8fb4], suelo: 0x7fb4cc, llave: [0xfff0dc, 2.6], cielo: [0xf2faff, 0x9aa8b0, 1.1], c1: [0xffe6c8, 1.8], c2: [0xc8dcff, 1.6], amb: .5, exp: 1 },
  Espuma: { fondo: [0xd9783a, 0x8a3420], suelo: 0xb85a30, llave: [0xffe6c8, 2.7], cielo: [0xffe9d6, 0x8a4a3a, .8], c1: [0xffd0a0, 2.2], c2: [0xa9c8ff, 1.8], amb: .42, exp: 1.02 },
  Cripta: { fondo: [0x27403f, 0x0a1214], suelo: 0x1d2b2b, llave: [0xffdcb8, 2.7], cielo: [0x5c8088, 0x3a2416, .6], c1: [0xa9d6e6, 3.2], c2: [0x6fa8d0, 2.2], amb: .5, exp: 1.12 },
  Ocaso: { fondo: [0x5a3a2e, 0x140c10], suelo: 0x2c1c1a, llave: [0xffdcb4, 2.8], cielo: [0x8a7280, 0x3a2016, .65], c1: [0xffb070, 2.6], c2: [0x8a9ad0, 2.2], amb: .5, exp: 1.1 },
  Cute: { fondo: [0xffdfe6, 0xf2a9bd], suelo: 0xf6b9c8, llave: [0xfff2e2, 2.3], cielo: [0xffffff, 0xffb8c8, 1.35], c1: [0xffe0c8, 1.4], c2: [0xd8d0ff, 1.4], amb: .55, exp: .98 },
};
function entorno(r) {
  const s = new THREE.Scene(), p = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color(0x241c1a); p(0xfff0dc, 8, 4, 4, -6, 6, 7); p(0xffd9b0, 3, 3, 6, 9, 2, 4); p(0xbfd4ff, 4, 7, 2, 0, 8, -7); return new THREE.PMREMGenerator(r).fromScene(s, .03).texture;
}
export function sala(scene, r) {
  scene.environment = entorno(r); const llave = new THREE.DirectionalLight(), c1 = new THREE.DirectionalLight(), c2 = new THREE.DirectionalLight(), cielo = new THREE.HemisphereLight();
  llave.position.set(-4.5, 6.5, 7.5); llave.target.position.set(0, .9, 0); llave.castShadow = true; llave.shadow.mapSize.set(2048, 2048); Object.assign(llave.shadow.camera, { left: -3.2, right: 3.2, top: 3.4, bottom: -2.6, near: 1, far: 22 }); llave.shadow.bias = -.0006; llave.shadow.normalBias = .03; llave.shadow.radius = 5; c1.position.set(5.5, 5, -5); c2.position.set(-6, 4, -5); scene.add(llave, llave.target, c1, c2, cielo);
  const u = { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, t: { value: new THREE.Vector2(1, 1) } };
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,.999,1.); }', fragmentShader: 'varying vec2 v; uniform vec3 a,b; void main(){ float d=length((v-vec2(0.,.1))*vec2(.75,.85)); gl_FragColor=vec4(mix(a,b,smoothstep(.1,1.15,d)),1.); gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)*.008;\n#include <colorspace_fragment>\n }' })); fondo.frustumCulled = false; fondo.renderOrder = -10; scene.add(fondo);
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: .42 })); sombra.rotation.x = -Math.PI / 2; sombra.receiveShadow = true; scene.add(sombra);
  const mancha = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: .5 } }, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float k; void main(){ gl_FragColor=vec4(0.,0.,0.,k*pow(max(0.,1.-length(v)),1.6)); }' })); mancha.rotation.x = -Math.PI / 2; mancha.position.y = .003; mancha.scale.set(3.4, 2.8, 1); scene.add(mancha);
  const puntos = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xff8a38, 0, 5, 1.8); scene.add(l); return l; });
  return { llave, estilo(n) { const L = LUZ[n] || LUZ.Cripta; u.a.value.set(L.fondo[0]); u.b.value.set(L.fondo[1]); for (const [l, k] of [[llave, 'llave'], [c1, 'c1'], [c2, 'c2']]) { l.color.set(L[k][0]); l.intensity = L[k][1]; } cielo.color.set(L.cielo[0]); cielo.groundColor.set(L.cielo[1]); cielo.intensity = L.cielo[2]; scene.environmentIntensity = L.amb; r.toneMappingExposure = L.exp; sombra.material.opacity = n === 'Cute' ? .22 : .4; mancha.material.uniforms.k.value = n === 'Cute' ? .3 : .55; },
    paso(t, luces) { puntos.forEach((p, i) => { const s = luces[i]; if (!s) { p.intensity = 0; return; } s.o.getWorldPosition(p.position); p.position.y += s.y || 0; p.position.z += .12; p.color.set(s.c); p.intensity = s.f * (.86 + .1 * Math.sin(t * 11 + i * 3)); }); } };
}

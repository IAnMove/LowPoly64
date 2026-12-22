// One figure on the set of one style: light, set, movement and the last pass.
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildEyes } from './eyes.js';
import { landscape } from './landscape.js';
import { PLAIN } from './looks.js';
import { pacedTime, sway } from './motion.js';
import { decorate } from './sets.js';
import { FILTERS, aoBlur, aoMaterial, isRigid, make, postMaterial, rim, rimProp, styleInfo } from './surface.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), UP = V(0, 1, 0), HALF_VIEW = Math.tan(11 * Math.PI / 180);
// Bigger heads and hands, as real puppets and toys have.
const PROPORTIONS = { clay: { head: 1.16, hands: 1.18 }, psx: { head: 1.20, hands: 1.15 }, felt: { head: 1.24, hands: 1.15 }, crochet: { head: 1.26 }, tin: { head: 1.10 }, wood: { head: 1.16, hands: 1.12 }, paper: { head: 1.12 }, porcelain: { head: 1.08 }, shadow: { head: 1.10 } };
// Flat styles show a quadruped from the side.
const FACING = { paper: [-.3, -1.1], shadow: [-.75, -1.35] };
const FLAT = { paper: .07, shadow: .02 };

// Long soft lamps in the dark, for enamel and glaze.
function photoStudio(renderer) {
  const room = new T.Scene();
  room.background = new T.Color('#1b1a20');
  const lamp = (x, y, z, w, h, power, color = '#ffffff') => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  lamp(-4, 3, 3, 1.6, 5, 13, '#fff3e0'); lamp(4.5, 2, 1.5, .8, 5, 9, '#dfeaff'); lamp(0, 6, 0, 5, 2, 2.2);
  lamp(0, 1.5, 7, 9, 5, 1.1, '#ffeeda'); lamp(0, -5, 2, 10, 10, .35, '#c98a55'); lamp(1, 2, -6, 8, 2, 3, '#ffd9a8');
  return new T.PMREMGenerator(renderer).fromScene(room, .02).texture;
}
// Wall and floor in one curved sheet.
function backdrop() {
  const line = [V(0, 0, 4)], position = [], index = [];
  for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; line.push(V(0, 1.2 - 1.2 * Math.cos(a), -1.8 - 1.2 * Math.sin(a))); }
  line.push(V(0, 7, -3));
  for (const p of line) position.push(-12, p.y, p.z, 12, p.y, p.z);
  for (let i = 0; i < line.length - 1; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const wall = new T.Mesh(g, new T.MeshStandardMaterial({ roughness: 1, envMapIntensity: .3 }));
  wall.receiveShadow = true;
  return wall;
}
function litCloth() {
  const c = document.createElement('canvas'), g = (c.width = c.height = 256, c.getContext('2d')), glow = g.createRadialGradient(128, 120, 10, 128, 128, 180);
  [[0, '#fff0c0'], [.35, '#ffc765'], [.7, '#d4701f'], [1, '#4a1606']].forEach(([at, color]) => glow.addColorStop(at, color));
  g.fillStyle = glow;
  g.fillRect(0, 0, 256, 256);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const cloth = new T.Mesh(new T.PlaneGeometry(6, 4.2), new T.MeshBasicMaterial({ map }));
  cloth.position.set(0, .75, -1.9);
  return cloth;
}

export function createStage(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NoToneMapping;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(22, 1, .5, 30), room = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .03).texture, studio = photoStudio(renderer);
  const key = new T.DirectionalLight(), hemi = new T.HemisphereLight(), back = new T.DirectionalLight('#ffffff', 1.4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = .015;
  key.shadow.bias = -.0004;
  key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: .5, far: 12 });
  key.target.position.set(0, .5, 0);
  back.position.set(2.5, 2.4, -2.5);
  const turn = new T.Group(), squash = new T.Group(), pose = new T.Group(), decor = new T.Group(), extras = new T.Group(), wall = backdrop(), cloth = litCloth();
  turn.add(squash);
  squash.add(pose);
  scene.add(key, key.target, hemi, back, turn, decor, extras, wall, cloth);

  // Last pass
  const post = postMaterial(), occlusion = aoMaterial(), soften = aoBlur(), quad = new T.Mesh(new T.PlaneGeometry(2, 2), post), flatScene = new T.Scene(), flatCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  flatScene.add(quad);
  const targets = {};
  const pass = (material, to) => { quad.material = material; renderer.setRenderTarget(to); renderer.render(flatScene, flatCamera); };

  // Shared by every material of the figure
  const U = { uK: { value: 1 }, uOff: { value: V() }, uBoil: { value: 0 }, uForm: { value: 1 }, uMat: { value: 1 }, uSnap: { value: 0 }, uRigid: { value: 0 }, uFacet: { value: 0 }, uMid: { value: 0 }, uEye0: { value: V() }, uEye1: { value: V() }, uEyeR: { value: .1 } };
  const sets = {};
  const setFor = look => sets[look.id] ??= look.id === 'engraving' ? landscape(look, color => make(look.id, { color, U, prop: true }))
    : decorate(look, { make: (color, shell = 0) => make(look.id, { color, U, prop: true, shell }), shells: styleInfo[look.id].shells ?? 0, rim: rimProp });
  const rod = (color, radius) => { const m = new T.Mesh(new T.CylinderGeometry(radius, radius, 1, 8), new T.MeshStandardMaterial({ color, roughness: .8 })); m.visible = false; extras.add(m); return m; };
  const strings = [0, 1, 2].map(() => rod('#e8d9b8', .0035)), rods = [0, 1].map(() => rod('#0a0503', .007));
  const link = (m, a, b) => { const d = b.clone().sub(a); m.position.copy(a).addScaledVector(d, .5); m.scale.y = d.length(); m.quaternion.setFromUnitVectors(UP, d.normalize()); };

  const S = { actor: null, look: PLAIN, clip: 'idle', on: {}, yaw: 0, pitch: .06, zoom: 1, clock: 0, quality: 1, parts: null };
  const has = layer => !!S.look.caps[layer] && S.on[layer] !== false;

  // Where the surface is, looking from the front (or from behind) at a point of the resting body.
  function surface(actor, x, y, way = -1) {
    actor.probe ??= new T.Mesh(actor.skin.geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }));
    const far = actor.span * 60;
    return new T.Raycaster(V(x, y, -way * far), V(0, 0, way), 0, far * 2).intersectObject(actor.probe)[0]?.point ?? null;
  }
  function pin(actor, bone, at, thing) {
    const { skeleton } = actor.skin, hold = new T.Group(), s = 1 / actor.k;
    hold.matrixAutoUpdate = false;
    hold.matrix.copy(skeleton.boneInverses[skeleton.bones.indexOf(bone)]).multiply(new T.Matrix4().makeTranslation(at)).multiply(new T.Matrix4().makeScale(s, s, s));
    hold.add(thing);
    bone.add(hold);
    thing.traverse(o => { o.castShadow = true; });
    return hold;
  }

  // Meshes and small parts of one figure in one style. `form` belongs to the
  // shape layer and `solid` to the material layer.
  function dress(actor, look) {
    if (actor.looks[look.id]) return actor.looks[look.id];
    const parts = actor.looks[look.id] = { meshes: [], form: [], solid: [], eyes: [] }, { skin } = actor, id = look.id, B = actor.bones;
    const copy = material => {
      const m = new T.SkinnedMesh(skin.geometry, material);
      m.bind(skin.skeleton, skin.bindMatrix);
      m.frustumCulled = false;
      m.position.copy(skin.position);
      m.quaternion.copy(skin.quaternion);
      m.scale.copy(skin.scale);
      skin.parent.add(m);
      return m;
    };
    const tex = { ...actor.maps, U, open: actor.open }, body = copy(make(id, tex));
    body.castShadow = body.receiveShadow = true;
    parts.meshes.push(body);
    for (let i = 1; i <= (styleInfo[id].shells ?? 0); i++) { const s = copy(make(id, { ...tex, shell: i })); s.receiveShadow = true; parts.solid.push(s); }
    if (id === 'paper') parts.form.push(copy(rim(U, '#f6efdf', .019)));
    if (id === 'shadow') parts.form.push(copy(rim(U, '#050202', .013)));
    if (actor.fused) {
      const eyes = buildEyes(actor, id, { surface: (x, y) => surface(actor, x, y), pin: (...a) => pin(actor, ...a) });
      parts.eyes = eyes.eyes;
      parts.solid.push(...eyes.parts);
    }
    const each = (pattern, build) => { for (const [name, bone] of Object.entries(B)) if (pattern.test(name)) build(bone, actor.bindPosition(bone)); };
    const enamel = (color, more) => new T.MeshPhysicalMaterial({ color, ...more });
    if (id === 'paper') each(/^(arm|foreleg)_(left|right)(_low)?$/, (bone, at) => {
      const p = surface(actor, at.x, at.y);
      if (!p) return;
      const brad = new T.Mesh(new T.SphereGeometry(.017, 20, 12), enamel('#d8a53a', { metalness: .9, roughness: .35 }));
      brad.position.z = .02;
      parts.form.push(pin(actor, bone, p, brad));
    });
    if (id === 'wood') each(/^(arm|leg|foreleg|hindleg)_(left|right)(_2)?_low$/, (bone, at) => parts.form.push(pin(actor, bone, at, new T.Mesh(new T.SphereGeometry(.036, 22, 16), new T.MeshStandardMaterial({ color: '#b98350', roughness: .6 })))));
    if (id === 'tin' && B.chest) {
      const at = actor.bindPosition(B.chest), p = surface(actor, at.x, at.y, 1) ?? at, brass = enamel('#d9b04a', { metalness: 1, roughness: .28 }), whole = new T.Group(), bow = new T.Group(), stem = new T.Mesh(new T.CylinderGeometry(.013, .013, .22, 16), brass);
      stem.rotation.x = Math.PI / 2;
      stem.position.z = -.08;
      for (const x of [-1, 1]) { const ring = new T.Mesh(new T.TorusGeometry(.055, .014, 12, 28), brass); ring.position.set(x * .062, 0, -.2); bow.add(ring); }
      whole.add(stem, bow);
      parts.key = bow;
      parts.form.push(pin(actor, B.chest, p, whole));
    }
    return parts;
  }
  const hide = parts => parts && [...parts.meshes, ...parts.form, ...parts.solid].forEach(o => { o.visible = false; });

  let ticket = 0;
  /** Changes the figure, the style, the clip or the layers. Resolves false when a later call won. */
  async function set(change) {
    const mine = ++ticket, next = { actor: S.actor, look: S.look, ...change };
    // Ink and no style at all draw the model with its own materials.
    const raw = !!styleInfo[next.look.id].raw;
    if (next.actor && (!raw || next.actor.fused && next.look.id !== 'plain')) await next.actor.prepare();
    if (mine !== ticket) return false;
    hide(S.parts);
    if (S.actor && S.actor !== next.actor) pose.remove(S.actor.root);
    Object.assign(S, change);
    const { actor, look } = S, form = has('shape'), solid = has('material'), lit = has('light');
    if (!actor) return true;
    pose.add(actor.root);
    const own = raw && !(actor.fused && look.id !== 'plain');
    for (const mesh of actor.meshes) { mesh.visible = own; mesh.castShadow = mesh.receiveShadow = own; mesh.frustumCulled = false; }
    S.parts = own ? { meshes: [], form: [], solid: [], eyes: [] } : dress(actor, look);
    S.parts.meshes.forEach(o => { o.visible = true; });
    S.parts.form.forEach(o => { o.visible = form; });
    S.parts.solid.forEach(o => { o.visible = solid; });
    if (!own) {
      const { min, max } = actor.bounds, { bones: B, k } = actor, spine = B.chest ?? B.root;
      U.uK.value = k;
      U.uOff.value.set((min.x + max.x) / 2, min.y, (min.z + max.z) / 2);
      U.uMid.value = spine ? (actor.bindPosition(spine).z - U.uOff.value.z) * k : 0;
      // Without eyes the face is out of reach, so nothing is kept calm.
      const [a, b = a] = actor.eyes;
      for (const [u, eye] of [[U.uEye0, a], [U.uEye1, b]]) if (eye) u.value.copy(eye.at).sub(U.uOff.value).multiplyScalar(k); else u.value.set(99, 99, 99);
      U.uEyeR.value = a ? a.w * k : .1;
    }
    U.uForm.value = +form;
    U.uMat.value = +solid;
    U.uRigid.value = +isRigid(look.id);
    const q = lit ? look : PLAIN, ink = look.id === 'engraving';
    wall.material.color.set(q.bg).multiplyScalar(lit ? .9 : 1);
    key.color.set(q.key[0]);
    key.intensity = q.key[1] * (ink ? .68 : lit ? 1 : .8);
    key.position.set(...q.key[2]);
    hemi.color.set(q.hemi[0]);
    hemi.groundColor.set(q.hemi[1]);
    hemi.intensity = q.hemi[2] * (ink ? .7 : lit ? 1 : .8);
    back.intensity = lit && !['paper', 'shadow', 'engraving'].includes(look.id) ? look.rim ?? 1.6 : 0;
    back.color.set(look.rimColor ?? '#ffffff');
    scene.environmentIntensity = lit ? .6 : .4;
    scene.environment = lit && ['tin', 'porcelain'].includes(look.id) ? studio : room;
    Object.values(sets).forEach(o => { o.visible = false; });
    if (lit) { const set = setFor(look); if (!set.parent) decor.add(set); set.visible = true; }
    wall.position.y = lit && look.id === 'paper' ? -.8 : -.09;
    cloth.visible = lit && look.id === 'shadow';
    wall.visible = !cloth.visible;
    strings.forEach(o => { o.visible = form && look.id === 'wood'; });
    rods.forEach(o => { o.visible = form && look.id === 'shadow' && !!actor.bones.arm_left_hand && !!actor.bones.arm_right_hand; });
    for (const [name, bone] of Object.entries(actor.bones)) if (!/^blink/.test(name)) bone.scale.setScalar(1);
    actor.mixer.stopAllAction();
    // In a whole scene every figure brings a clip of its own under one name.
    const name = [S.clip, 'idle', actor.clips[0]?.name].find(n => actor.clips.some(c => c.name === n));
    for (const clip of actor.clips) if (clip.name === name) actor.mixer.clipAction(clip).reset().play();
    actor.clean.clear();
    return true;
  }

  function animate() {
    const { actor, look, parts, clock: c } = S, id = look.id, moves = has('motion'), form = has('shape'), B = actor.bones;
    const t = moves ? pacedTime(id, c, look.fps) : c;
    U.uBoil.value = moves ? Math.floor(c * Math.min(12, look.fps)) % 64 : 0;
    // A style bends bones after the clip, so the clip has to find them clean.
    actor.clean.forEach((q, bone) => bone.quaternion.copy(q));
    actor.mixer.setTime(t + .0001);
    for (const bone of Object.values(B)) { let q = actor.clean.get(bone); if (!q) actor.clean.set(bone, q = new T.Quaternion()); q.copy(bone.quaternion); }
    pose.rotation.set(0, 0, 0);
    squash.scale.set(1, 1, 1);
    squash.position.set(0, 0, 0);
    squash.rotation.set(0, 0, 0);
    for (const [name, scale] of Object.entries(PROPORTIONS[id] ?? {})) for (const bone of name === 'hands' ? [B.arm_left_hand, B.arm_right_hand] : [B[name]]) bone?.scale.setScalar(form ? scale : 1);
    for (const eye of parts.eyes) eye.scale.y = eye.userData.tall * ((c + 1.6) % 3.7 < .14 ? .1 : 1);
    pose.rotation.y = form && FACING[id] ? FACING[id][+actor.quadruped] : actor.quadruped ? -.75 : -.32;
    if (form && FLAT[id]) squash.scale.z = FLAT[id];
    if (moves) sway(id, { squash, B, c, t, look });
    if (parts.key) parts.key.rotation.z = moves ? t * 2.4 : 0;
    turn.rotation.y = S.yaw;
    scene.updateMatrixWorld(true);
    const at = bone => bone.getWorldPosition(V());
    if (strings[0].visible) {
      const top = B.head ? at(B.head) : V(0, 1.1, 0), hand = (bone, x) => bone ? at(bone) : V(x, .7, 0);
      top.y += .2;
      [[top, 0], [hand(B.arm_left_hand ?? B.tail, .3), .22], [hand(B.arm_right_hand ?? B.chest, -.3), -.22]].forEach(([p, x], i) => link(strings[i], p, V(p.x * .8 + x * .3, 2.6, p.z)));
    }
    if (rods[0].visible) [B.arm_left_hand, B.arm_right_hand].forEach((bone, i) => { const p = at(bone); p.z += .03; link(rods[i], p, V(p.x * 1.5, -.6, p.z)); });
  }

  function resize(width, height, dots) {
    if (targets.view?.width === width && targets.view.height === height && targets.dots === dots) return;
    for (const k of ['view', 'shade', 'soft']) targets[k]?.dispose();
    const view = targets.view = new T.WebGLRenderTarget(width, height, { type: T.HalfFloatType, samples: dots ? 0 : 4, depthTexture: new T.DepthTexture(width, height, T.UnsignedIntType) });
    view.texture.minFilter = view.texture.magFilter = dots ? T.NearestFilter : T.LinearFilter;
    if (!dots) { view.texture.generateMipmaps = true; view.texture.minFilter = T.LinearMipmapLinearFilter; }
    const part = dots ? 1 : 2;
    for (const k of ['shade', 'soft']) targets[k] = new T.WebGLRenderTarget(Math.ceil(width / part), Math.ceil(height / part), { depthBuffer: false });
    targets.dots = dots;
  }
  /** Draws the figure at `S.clock`, in CSS pixels times `ratio`. */
  function draw(width = canvas.clientWidth, height = canvas.clientHeight, ratio = Math.min(devicePixelRatio, 1.6) * S.quality) {
    if (!S.actor || !width || !height) return;
    const { look } = S, fx = has('filter') ? FILTERS[look.id] : { mode: 0 }, dots = fx.mode === 2, W = Math.max(1, Math.round(width * ratio)), H = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== W || canvas.height !== H) { renderer.setPixelRatio(1); renderer.setSize(W, H, false); }
    const h = dots ? 240 : H, w = dots ? Math.round(240 * width / height) : W;
    resize(w, h, dots);
    U.uSnap.value = dots ? 240 : 0;
    animate();
    camera.aspect = width / height;
    const frame = has('light') ? look.cam : undefined, y = frame?.y ?? .64, need = Math.max(frame?.h ?? 1.72, 1.75 / camera.aspect) / S.zoom, away = need / 2 / HALF_VIEW;
    camera.position.set(0, y + away * Math.sin(S.pitch), away * Math.cos(S.pitch));
    camera.lookAt(0, y, 0);
    camera.far = away + 9;
    camera.near = Math.max(.1, away - 3.5);
    camera.updateProjectionMatrix();
    const { view, shade, soft } = targets;
    renderer.setRenderTarget(view);
    renderer.render(scene, camera);
    const lens = u => { u.tD.value = view.depthTexture; u.uNF.value.set(camera.near, camera.far); u.uT.value.set(HALF_VIEW * camera.aspect, HALF_VIEW); };
    if (fx.ao) {
      lens(occlusion.uniforms);
      occlusion.uniforms.uR.value.set(w, h);
      pass(occlusion, shade);
      lens(soften.uniforms);
      soften.uniforms.tA.value = shade.texture;
      soften.uniforms.uR.value.set(shade.width, shade.height);
      pass(soften, soft);
    }
    const u = post.uniforms;
    lens(u);
    u.tC.value = view.texture;
    u.tA.value = soft.texture;
    u.uAO.value = fx.ao ?? 0;
    u.uLens.value = fx.lens ?? 0;
    u.uBloom.value = fx.bloom ?? 0;
    u.uFocus.value = away;
    u.uMode.value = fx.mode;
    u.uR.value.set(w, h);
    u.uB.value = has('motion') ? U.uBoil.value : 0;
    u.uS.value = Math.max(.6, h / 640);
    pass(post, null);
  }
  function dispose() {
    ticket++;
    const parts = new Set([room, studio, post, occlusion, soften, quad.geometry]);
    scene.traverse(o => { if (o.geometry) parts.add(o.geometry); if (o.material) [o.material].flat().forEach(m => { parts.add(m); if (m === cloth.material) parts.add(m.map); }); });
    if (S.actor) pose.remove(S.actor.root);
    for (const k of ['view', 'shade', 'soft']) if (targets[k]) parts.add(targets[k]);
    parts.forEach(p => p?.dispose?.());
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { S, set, draw, has, dispose, renderer };
}

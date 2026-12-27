// The theatre: the cast, the camera and whoever is talking.
import * as T from 'three';
import { createPuppet } from './puppet.js';
import { sewPuppet } from './tailor/figure.js';
import { buildSet } from './set.js';
import { speak, syllables } from './voice.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Where the cloth stops needing more layers.
const FAR = 0.6, KEPT = 4;

export function createTheatre(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, 0.1, 60), { curtain } = buildSet(scene, renderer);
  const puppets = [], pointer = new T.Vector3(0, 1.3, 9), focus = new T.Vector3(0.2, 1.15, 0), goal = focus.clone();
  const orbit = { yaw: 0, pitch: 0.05, zoom: 1 }, eased = { ...orbit };
  let chosen = null, speech = null, clock = 0, distance = 13, wanted = 13, quality = 1, sharpness = Math.min(devicePixelRatio, 2), first = true;

  const visible = () => (chosen ? [chosen] : puppets.filter(p => !p.f.alone));
  const cloth = () => { const k = (chosen ? 1 : FAR) * quality; scene.traverse(o => o.userData.detail?.(k)); };
  const free = root => root.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material ?? [], o.customDepthMaterial ?? [])) { m.map?.dispose(); m.dispose(); } });

  function frame() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, aspect = w / h, f = chosen?.f;
    renderer.setPixelRatio(sharpness);
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    let width = 7.4, height = 4;
    if (!f) goal.set(0.3, aspect < 1 ? 0.7 : 1.32, -0.2);
    else {
      const object = f.whole ?? (!f.body || f.id === 'pincho');
      width = Math.max(object ? 2.7 : f.alone ? 2.9 : 3.1, (f.span ?? 0) * 1.1);
      if (f.alone) {
        const low = object ? 0 : -1.05, high = f.height + 0.3;
        height = (high - low) * 1.12;
        goal.set(0, (f.whole === undefined ? f.place[1] : f.whole ? 0 : f.place[1]) + (high + low) / 2 - (object ? 0.1 : 0), f.place[2] + 0.2);
      } else {
        height = object ? 2.35 : 3.1;
        goal.set(f.place[0], f.place[1] + (object ? 0.42 : 0.1), f.place[2] + 0.2);
      }
    }
    const t = Math.tan(camera.fov * Math.PI / 360) * 2;
    wanted = Math.max(height / t, width / t / aspect);
  }
  // A puppet with legs stands on the board; the others lean over it.
  function stand(p) {
    const { min, max } = new T.Box3().setFromObject(p.root), whole = !p.f.body || min.y > -0.1 || p.f.legs || p.f.body?.below;
    Object.assign(p.f, { alone: true, whole, place: whole ? [0, Math.max(0, -min.y), 0.3] : [0, 1.15, -0.9], height: max.y - (whole ? min.y : 0), span: Math.max(max.x - min.x, ...(p.arms ?? []).filter(a => a.b).map(a => 2 * (Math.abs(a.b.rest[0]) + 0.35))) });
  }
  function add(f, { below = false } = {}) {
    const p = f.sheet ? sewPuppet(f) : createPuppet(f);
    if (f.sheet) stand(p);
    p.root.position.set(...p.f.place);
    if (below) p.rise.x = 0;
    scene.add(p.root);
    puppets.push(p);
    return p;
  }
  function remove(p) {
    if (speech?.puppet === p) hush();
    scene.remove(p.root);
    free(p.root);
    puppets.splice(puppets.indexOf(p), 1);
    if (chosen === p) chosen = null;
  }
  function choose(p) {
    hush();
    chosen = p ?? null;
    for (const q of puppets) { q.rise.goal = q === chosen || (!chosen && !q.f.alone) ? 1 : 0; q.mouthByHand = null; }
    // The ones made from a card take turns: the latest stay ready.
    for (const q of puppets.filter(q => q.f.alone && q !== chosen).slice(0, -KEPT)) remove(q);
    orbit.yaw = 0;
    frame();
    cloth();
    if (first) { first = false; distance = wanted; focus.copy(goal); }
  }

  function hush() {
    if (!speech) return;
    const { puppet, silence, ended } = speech;
    speech = null;
    silence?.();
    puppet.talking = 0;
    puppet.syllable(0);
    ended?.();
  }
  // With an audio context the mouth follows its clock, so that sound and lips agree.
  function say(p, { audio, output, ended } = {}) {
    hush();
    p.mouthByHand = null;
    p.talking = 1;
    const list = syllables(p.f.say, p.f.voice.pace);
    speech = { puppet: p, list, start: clock, ended };
    if (audio) { speech.audio = audio; speech.start = audio.currentTime + 0.05; speech.silence = speak(audio, list, p.f.voice, speech.start, output); }
    return list.total;
  }

  const toward = new T.Vector3();
  function step(dt) {
    clock += dt;
    if (speech) {
      const { puppet, list, audio, start } = speech, t = (audio ? audio.currentTime : clock) - start, now = list.find(s => t >= s.t && t < s.t + s.d);
      puppet.syllable(now ? now.a * (t - now.t < now.d * 0.62 ? 1 : 0.15) : 0);
      if (t > list.total + 0.5) hush();
    }
    for (const p of puppets) {
      // The others turn to whoever is talking.
      const listens = speech && speech.puppet !== p && !chosen;
      if (listens) toward.copy(speech.puppet.root.position).add({ x: 0, y: 0.5, z: 1.6 });
      p.look.lerp(listens ? toward : pointer, Math.min(1, dt * (listens ? 3 : 4)));
      p.step(dt, clock);
      p.f.tick?.(p, clock);
    }
    const k = 1 - Math.exp(-dt * 5);
    focus.lerp(goal, k);
    distance += (wanted - distance) * k;
    for (const key in orbit) eased[key] += (orbit[key] - eased[key]) * k;
    const d = distance * eased.zoom, flat = Math.cos(eased.pitch) * d;
    camera.position.set(focus.x + Math.sin(eased.yaw) * flat, focus.y + Math.sin(eased.pitch) * d, focus.z + Math.cos(eased.yaw) * flat);
    camera.lookAt(focus);
    curtain.visible = camera.position.z > -2.4;
  }

  return {
    puppets, orbit, add, remove, choose, say, hush, step, frame,
    get chosen() { return chosen; },
    get speaking() { return speech?.puppet; },
    draw: () => renderer.render(scene, camera),
    // The point the puppets look at, from -1 to 1 in both directions.
    lookAt: (x, y) => pointer.set(x * 4.5 + focus.x, y * 2.5 + focus.y, 5),
    turn(dx, dy) { orbit.yaw -= dx * 0.007; orbit.pitch = clamp(orbit.pitch + dy * 0.005, -0.12, 0.9); },
    zoom(factor) { orbit.zoom = clamp(orbit.zoom * factor, 0.4, 1.6); },
    mouth(v) { for (const p of visible()) p.mouthByHand = v > 0.01 ? v : null; },
    tone(v) { for (const p of visible()) p.tone.value = v; },
    fur(v) {
      for (const p of visible()) {
        p.len.value = v;
        p.root.traverse(o => { const nap = o.userData.u?.uNap; if (nap) nap.value = (o.userData.nap ??= nap.value) * Math.min(1.5, 0.12 + 0.88 * v); });
      }
    },
    // A slow computer gets fewer dots and fewer layers before it gets fewer pictures.
    lighten() {
      if (sharpness <= 0.8 && quality <= 0.5) return;
      sharpness = Math.max(0.8, sharpness * 0.8);
      quality = Math.max(0.5, quality * 0.8);
      frame();
      cloth();
    },
    picture(done) {
      const before = sharpness, { clientWidth: w } = canvas;
      sharpness = Math.min(3840 / w, Math.max(2, devicePixelRatio));
      frame();
      scene.traverse(o => o.userData.detail?.(1));
      renderer.render(scene, camera);
      canvas.toBlob(done);
      sharpness = before;
      frame();
      cloth();
      renderer.render(scene, camera);
    },
    dispose() {
      hush();
      free(scene);
      scene.environment?.dispose();
      renderer.dispose();
    },
  };
}

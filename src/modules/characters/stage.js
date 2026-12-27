// The stage of the studio: one living character, its light and the camera.
import { ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { sala } from './engine/sala.js';
import { hablar, silabas } from './engine/voz.js';
import { MOUTH_RATE } from './voices.js';

export function characterStage(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 0.1, 80), set = sala(scene, renderer), controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.maxPolarAngle = 1.62;
  controls.enableDamping = true;
  let who, action = 'quieto', ratio = Math.min(devicePixelRatio, 2), time = 0, speech, audio;

  function clear() {
    if (!who) return;
    scene.remove(who.raiz);
    who.raiz.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material ?? [])) if (!['MeshBasicMaterial', 'SpriteMaterial'].includes(m.type)) m.dispose(); });
    who = undefined;
  }
  function frame(again) {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!who || !again) return;
    const { min, max } = who.alcance.caja, low = Math.min(0, Math.max(-0.3, min.y)), tall = max.y - low, tan = Math.tan(camera.fov * Math.PI / 360) * 2;
    const wide = Math.max(max.x - min.x, 1.85 * Math.max(max.x, -min.x), (max.z - min.z) * 0.85, max.z - min.z > max.x - min.x ? (max.x - min.x) * 0.9 + (max.z - min.z) * 0.55 : 0), far = Math.max(tall * 1.35 / tan, wide * 1.15 / tan / camera.aspect) + (max.z - min.z) * 0.4;
    controls.target.set(0, low + tall / 2, 0);
    camera.position.set(-Math.sin(who.f.giro) * far, low + tall / 2 + far * 0.1, Math.cos(who.f.giro) * far);
    controls.minDistance = far * 0.25;
    controls.maxDistance = far * 2;
    controls.update();
  }
  const hush = () => { speech?.stop(); speech = undefined; if (who) { who.habla = 0; who.silaba(0); } };
  return {
    get who() { return who; },
    get speaking() { return !!speech; },
    show(next, { keepView = false } = {}) {
      hush();
      clear();
      who = next;
      this.act(action);
      scene.add(who.raiz);
      set.estilo(who.f.estilo);
      who.raiz.updateMatrixWorld(true);
      frame(!keepView);
      return who;
    },
    act(name) {
      action = name;
      if (!who) return;
      who.accion = name;
      who.hacer?.(name === 'bailar' ? name : null, 1e9);
    },
    say() {
      hush();
      if (!who) return '';
      const list = silabas(who.f.frase, who.f.voz.ritmo);
      try { audio ??= new AudioContext(); void audio.resume(); } catch { /* Without sound the mouth still moves. */ }
      speech = { list, at: time, stop: audio ? hablar(audio, list, who.f.voz, audio.currentTime + 0.05) : () => {} };
      who.habla = 1;
      return who.f.frase;
    },
    /** Lip-sync with a recorded voice. Without its sound, only the mouth moves. */
    sing(mouth, sound) {
      hush();
      if (!who) return;
      const seconds = mouth.length / MOUTH_RATE;
      let node, clock = () => time;
      try {
        audio ??= new AudioContext();
        void audio.resume();
        if (sound) {
          node = audio.createBufferSource();
          node.buffer = sound;
          node.connect(audio.destination);
          node.start();
          clock = () => audio.state === 'running' ? audio.currentTime : speech.at;
        }
      } catch { /* Without sound the mouth still moves. */ }
      speech = { mouth, seconds, clock, at: node ? audio.currentTime : time, stop: () => { try { node?.stop(); } catch { /* It had ended. */ } } };
      who.habla = 1;
    },
    hush,
    frame,
    step(dt) {
      time += dt;
      if (!who) return;
      if (speech?.mouth) {
        const at = speech.clock() - speech.at;
        who.silaba(speech.mouth[Math.floor(at * MOUTH_RATE)] || 0);
        if (at > speech.seconds + 0.2) hush();
      } else if (speech) {
        const at = time - speech.at, s = speech.list.find(q => at >= q.t && at < q.t + q.d);
        who.silaba(s ? s.a * (at - s.t < s.d * 0.62 ? 1 : 0.12) : 0);
        if (at > speech.list.total + 0.4) hush();
      }
      who.mirar.lerp(new Vector3().copy(camera.position).setY(Math.max(0.6, camera.position.y)), Math.min(1, dt * 3));
      who.paso(dt, time);
      controls.update();
      set.paso(time, who.luces);
    },
    draw() { renderer.render(scene, camera); },
    lighten() { if (ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.8); frame(); } },
    dispose() { hush(); clear(); controls.dispose(); void audio?.close(); renderer.dispose(); renderer.forceContextLoss(); },
  };
}

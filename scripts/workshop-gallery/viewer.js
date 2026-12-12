import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const datasets = JSON.parse(document.getElementById('catalog').textContent);
const $ = (id) => document.getElementById(id);
let rows = datasets[0];
const buttons = [];
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000);
const scene = new T.Scene();
scene.add(new T.HemisphereLight(0xfffaff, 0xd7e3ff, 1.65));
for (const [color, power, x, y, z] of [
  [0xffedd5, 2.15, -4, 7, 5],
  [0xbde7ff, 1.3, 4, 3, -5],
]) {
  const light = new T.DirectionalLight(color, power);
  light.position.set(x, y, z);
  scene.add(light);
}
let renderer, controls, mixer, object, selected, paused, extent, tick;
try {
  renderer = new T.WebGLRenderer({ canvas: $('canvas'), alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  controls = new OrbitControls(camera, $('canvas'));
  controls.enablePan = false;
  controls.minZoom = 0.5;
  controls.maxZoom = 4;
  controls.addEventListener('change', draw);
} catch {
  $('hint').textContent = 'Vista PNG. Activa WebGL para girar el modelo.';
}
function draw() {
  if (renderer && object) renderer.render(scene, camera);
}
function resize() {
  if (!object || !renderer) return;
  const w = $('stage').clientWidth,
    h = $('stage').clientHeight;
  renderer.setSize(w, h, false);
  camera.right = extent * Math.max(1, w / h);
  camera.top = extent * Math.max(1, h / w);
  camera.left = -camera.right;
  camera.bottom = -camera.top;
  camera.updateProjectionMatrix();
  draw();
}
new ResizeObserver(resize).observe($('stage'));
function play() {
  cancelAnimationFrame(tick);
  $('motion').textContent = paused ? '▶ Reproducir' : 'Ⅱ Pausa';
  if (paused || !mixer) return;
  let previous = performance.now();
  function animate(now) {
    mixer.update(Math.max(0, Math.min(0.1, (now - previous) / 1000)));
    previous = now;
    draw();
    tick = requestAnimationFrame(animate);
  }
  tick = requestAnimationFrame(animate);
}
$('motion').onclick = () => {
  paused = !paused;
  play();
};
function reset() {
  if (!object) return;
  const box = new T.Box3().setFromObject(object, true);
  if (mixer) {
    const time = mixer.time;
    for (let i = 0; i < 24; i++) {
      mixer.setTime((i * rows[selected].seconds) / 24);
      box.expandByObject(object, true);
    }
    mixer.setTime(time);
  }
  const center = box.getCenter(new T.Vector3());
  extent = box.getBoundingSphere(new T.Sphere()).radius * 0.81;
  camera.position
    .set(rows[selected].plan.shaft === 'left' ? -0.79 : 0.76, 0.42, 1)
    .setLength(6 * extent)
    .add(center);
  camera.zoom = 1;
  controls.target.copy(center);
  controls.update();
  resize();
}
$('reset').onclick = reset;
const labels = {
  paint: 'el color principal',
  trim: 'los detalles',
  finish: 'el acabado',
  cap: 'el tejado',
  proportions: 'las proporciones',
  core: 'el volumen',
  crown: 'la cubierta',
  support: 'el apoyo',
  face: 'el frente',
  flanks: 'los laterales',
  tip: 'el remate',
  shaft: 'el eje',
  glazing: 'la ventana',
  blades: 'las aspas',
  cargo: 'la carga',
  sign: 'el indicador',
  visor: 'el visor',
  lid: 'la tapa',
  tool: 'las manos',
  wheels: 'las ruedas',
  stacks: 'las chimeneas',
  clasp: 'los cierres',
};
async function choose(i) {
  selected = i;
  const item = rows[i];
  buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
  $('name').textContent = item.title;
  $('prompt').textContent = '«' + item.brief + '»';
  $('counter').textContent = String(i + 1).padStart(2, '0') + ' / 08';
  $('stats').textContent =
    item.pieces +
    ' piezas  ·  ' +
    item.triangles +
    ' triángulos  ·  ' +
    item.outputTokens +
    ' tokens de salida';
  const model = rows === datasets[0] ? 'DeepSeek' : 'Qwen';
  const fields = Object.keys(item.plan).filter((key) => !item.fixed.includes(key));
  $('who').textContent =
    'Retrovisor fijó ' +
    item.fixed.length +
    ' de ' +
    Object.keys(item.plan).length +
    ' opciones a partir del encargo. ' +
    model +
    ' eligió ' +
    new Intl.ListFormat('es').format(fields.map((k) => labels[k] || k)) +
    '.';
  $('svg').href = 'data:image/svg+xml;base64,' + item.svg;
  $('svg').download = item.file + '.svg';
  $('glb').href = 'data:model/gltf-binary;base64,' + item.glb;
  $('recipe').href = 'data:application/json;base64,' + item.recipe;
  $('glb').download = item.file + '.glb';
  $('recipe').download = item.file + '.json';
  $('still').src = item.png;
  $('still').hidden = false;
  $('canvas').hidden = true;
  $('motion').hidden = true;
  $('reset').hidden = !renderer;
  cancelAnimationFrame(tick);
  if (!renderer) return;
  if (object) scene.remove(object);
  object = null;
  mixer = null;
  item.parsed ??= new GLTFLoader().parseAsync(
    Uint8Array.from(atob(item.glb), (v) => v.charCodeAt(0)).buffer,
    '',
  );
  const result = await item.parsed;
  if (item !== rows[selected]) return;
  object = result.scene;
  scene.add(object);
  $('canvas').hidden = false;
  $('still').hidden = true;
  if (result.animations.length) {
    mixer = new T.AnimationMixer(object);
    mixer.clipAction(result.animations[0]).play();
    $('motion').hidden = false;
    paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
    play();
  }
  reset();
}
rows.forEach((item, i) => {
  const button = document.createElement('button');
  const image = new Image();
  image.src = item.png;
  image.alt = '';
  button.append(image, document.createTextNode(item.title));
  button.onclick = () => choose(i);
  $('items').append(button);
  buttons.push(button);
});
for (const [idx, button] of [$('deep'), $('qwen')].entries()) {
  button.onclick = () => {
    rows = datasets[idx];
    $('deep').setAttribute('aria-pressed', String(!idx));
    $('qwen').setAttribute('aria-pressed', String(!!idx));
    buttons.forEach((b, i) => (b.firstChild.src = rows[i].png));
    choose(selected);
  };
}
choose(0);

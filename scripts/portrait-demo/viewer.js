import {
  Box3, DirectionalLight, HemisphereLight, LineBasicMaterial, LineSegments,
  MeshBasicMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer, WireframeGeometry,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const byId = id => document.getElementById(id);
const view = byId('view');
const status = byId('loading');
const looks = [...document.querySelectorAll('[data-look]')];
const format = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
const models = new Map();
let selected = 'ps2';
let framing = 'portrait';
let wire = false;
let render = () => {};

// Show the saved request and preserve the original response bytes on export.
const receipt = JSON.parse(byId('source').textContent);
byId('brief').textContent = '«' + receipt.brief + '»';
byId('tokens').textContent = receipt.outputTokens;
byId('receipt').textContent = receipt.model + ' · ' + receipt.outputTokens + ' tokens de salida';
byId('raw').href = URL.createObjectURL(new Blob([receipt.raw], { type: 'application/json' }));
const dialog = byId('plan');
const preview = dialog.querySelector('pre');
const pretty = JSON.stringify(JSON.parse(receipt.raw), null, 2);
preview.textContent = pretty;
const help = byId('result').textContent;
byId('show-plan').onclick = () => {
  byId('result').textContent = help;
  dialog.showModal();
  preview.scrollTop = 0;
};
byId('close').onclick = () => dialog.close();
byId('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(receipt.raw);
    byId('result').textContent = 'Plano copiado. Ya puedes pegarlo en Retrovisor.';
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    preview.textContent = receipt.raw;
    range.selectNodeContents(preview);
    selection.removeAllRanges();
    selection.addRange(range);
    byId('result').textContent = 'Texto seleccionado. Usa el menú para copiarlo o guarda el JSON.';
  }
};
dialog.onclose = () => { preview.textContent = pretty; };

// Keep both downloads usable even if the device has WebGL disabled.
const encoded = JSON.parse(byId('models').textContent);
byId('models').remove();
for (const look of ['psx', 'ps2']) {
  const binary = atob(encoded[look]);
  delete encoded[look];
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: 'model/gltf-binary' });
  models.set(look, { blob, url: URL.createObjectURL(blob) });
}

function stats(comparing) {
  const item = models.get(selected);
  if (!comparing) {
    byId('first').textContent = 'Triángulos';
    byId('second').textContent = 'Textura facial';
    byId('triangles').textContent = item.tris ? format.format(item.tris) : '—';
    byId('face').textContent = item.face ? item.face + ' px' : '—';
    return;
  }
  for (const [key, title, size] of [['psx', 'first', 'triangles'], ['ps2', 'second', 'face']]) {
    const model = models.get(key);
    byId(title).textContent = key.toUpperCase() + ' · ' + format.format(model.tris) + ' tris';
    byId(size).textContent = model.face + ' px';
  }
}

function select(look) {
  selected = look;
  const item = models.get(look);
  const link = byId('download');
  link.href = item.url;
  link.download = 'Retrovisor-Reina-' + look.toUpperCase() + '.glb';
  link.querySelector('span').textContent = 'Guardar GLB · ' + look.toUpperCase();
  for (const button of looks) button.setAttribute('aria-pressed', button.dataset.look === look);
  byId('compare').setAttribute('aria-pressed', false);
  byId('split').hidden = true;
  stats(false);
  render();
}
for (const button of looks) button.onclick = () => select(button.dataset.look);
select(selected);

async function start() {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Reina en 3D. Usa las flechas para girar y las teclas más y menos para acercar o alejar.');
  view.append(canvas);
  const scene = new Scene();
  const camera = new PerspectiveCamera(29, 1, 0.015, 25);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.rotateSpeed = 0.66;
  controls.minPolarAngle = Math.PI * 0.08;
  controls.maxPolarAngle = Math.PI * 0.92;
  const loader = new GLTFLoader();
  const bounds = new Box3();
  const surfaces = [];
  const base = new MeshBasicMaterial({ color: 0x18202d, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const lines = new LineBasicMaterial({ color: 0x92e4d7, transparent: true, opacity: 0.73 });

  for (const item of models.values()) {
    const { scene: root } = await loader.parseAsync(await item.blob.arrayBuffer(), '');
    item.root = root;
    item.tris = 0;
    root.traverse(node => {
      if (!node.isMesh) return;
      const geometry = node.geometry;
      item.tris += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
      surfaces.push({ node, material: node.material });
    });
    const face = root.getObjectByName('Rostro_1')?.children[0]?.material.map?.image;
    if (face) item.face = face.width + ' × ' + face.height;
    bounds.expandByObject(root, true);
    scene.add(root);
  }

  // The models retain their exported lights. Both share one fill rig and camera.
  scene.add(new HemisphereLight(0xfffaf7, 0x9a73a8, 1.56));
  function light(color, strength, x, y, z) {
    const key = new DirectionalLight(color, strength);
    key.position.set(x, y, z);
    scene.add(key);
  }
  light(0xffeed9, 1.72, -3, 6, 6);
  light(0x71e6ff, 2.1, 3, 3, -4);
  light(0xffb697, 0.6, -1, 2, -3);
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  controls.minDistance = size.y * 0.25;
  controls.maxDistance = size.y * 6;

  // Both passes use the full camera projection. Only the scissor changes,
  // so a feature stays in place as the divider crosses it.
  const split = byId('split');
  const divider = byId('divider');
  function draw(look) {
    for (const [id, model] of models) model.root.visible = id === look;
    renderer.render(scene, camera);
  }
  let requested = false;
  render = () => {
    if (requested) return;
    requested = true;
    requestAnimationFrame(() => {
      requested = false;
      if (split.hidden) return draw(selected);
      const width = view.clientWidth;
      const height = view.clientHeight;
      const cut = Math.round(width * divider.valueAsNumber / 100);
      renderer.setScissorTest(true);
      renderer.setScissor(0, 0, cut, height);
      draw('psx');
      renderer.setScissor(cut, 0, width - cut, height);
      draw('ps2');
      renderer.setScissorTest(false);
    });
  };
  controls.addEventListener('change', render);
  canvas.addEventListener('webglcontextrestored', render);
  byId('compare').onclick = () => {
    split.hidden = !split.hidden;
    byId('compare').setAttribute('aria-pressed', !split.hidden);
    stats(!split.hidden);
    if (!split.hidden) divider.focus({ preventScroll: true });
    render();
  };
  divider.oninput = () => {
    split.style.setProperty('--divider', divider.value + '%');
    divider.setAttribute('aria-valuetext', divider.value + '% PSX, ' + (100 - divider.valueAsNumber) + '% PS2');
    render();
  };
  function frame(next) {
    framing = next;
    const portrait = framing === 'portrait';
    byId('portrait').setAttribute('aria-pressed', portrait);
    byId('figure').setAttribute('aria-pressed', !portrait);
    const height = size.y;
    const radius = height * (portrait ? 0.815 : 2.58) * Math.max(1, 0.65 / camera.aspect);
    const aim = bounds.min.y + height * (portrait ? 0.848 : 0.448);
    controls.target.set(center.x, aim, center.z);
    const angle = portrait ? 0.14 : 0.61;
    camera.position.set(center.x + Math.sin(angle) * radius, aim + height * 0.065, center.z + Math.cos(angle) * radius);
    controls.update();
    render();
  }

  byId('portrait').onclick = () => frame('portrait');
  byId('figure').onclick = () => frame('figure');
  byId('wire').onclick = () => {
    wire = !wire;
    byId('wire').setAttribute('aria-pressed', wire);
    for (const surface of surfaces) {
      if (!surface.overlay) {
        surface.overlay = new LineSegments(new WireframeGeometry(surface.node.geometry), lines);
        surface.node.add(surface.overlay);
      }
      surface.node.material = wire ? base : surface.material;
      surface.overlay.visible = wire;
    }
    render();
  };
  canvas.onkeydown = event => {
    const { key } = event;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = Math.PI / 24;
    if (key === 'ArrowLeft') controls.rotateLeft(step);
    else if (key === 'ArrowRight') controls.rotateLeft(-step);
    else if (key === 'ArrowUp') controls.rotateUp(step);
    else if (key === 'ArrowDown') controls.rotateUp(-step);
    else if (key === '+' || key === '=') controls.dollyIn(0.89);
    else if (key === '-') controls.dollyOut(0.89);
    else if (key === 'Home') frame(framing);
    else return;
    event.preventDefault();
    controls.update();
  };
  function resize() {
    const { clientWidth: w, clientHeight: h } = view;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    frame(framing);
  }
  select(selected);
  resize();
  new ResizeObserver(resize).observe(view);
  status.hidden = true;
}

start().catch(error => {
  status.hidden = true;
  byId('still').hidden = false;
  byId('still').querySelector('p').textContent =
    'Vista estática. La vista 3D requiere WebGL. Puedes guardar los dos modelos GLB y el plano de Flash.';
  for (const node of document.querySelectorAll('.tools, .hint, #view, dl')) node.hidden = true;
  console.error(error);
});

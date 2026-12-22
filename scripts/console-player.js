// This entry is bundled into the portable HTML. All models are embedded.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mountConsole } from '../src/modules/consoles/viewer.js';

const assets = JSON.parse(document.getElementById('assets').textContent);
async function unpack(recipe) {
  const encoded = assets[JSON.stringify(recipe)];
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
mountConsole(document.querySelector('main'), {
  id: location.hash === '#ps1' ? 'ps1' : 'n64',
  async load(recipe) {
    const gltf = await new GLTFLoader().parseAsync(await unpack(recipe), '');
    const [stage, actor] = gltf.scene.children[0].children;
    if (!stage.getObjectByName('FICHA_4') || !actor.getObjectByName('Hips') || gltf.animations.length !== 16)
      throw Error('GLB incompleto');
    return { recipe, stage, actor, clips: gltf.animations };
  },
  glb: unpack,
});

// Turns a model of the editor into what the stage draws: one skin that keeps
// the skeleton and the clips of the original, with its maps ready.
import * as T from 'three';
import { clone as cloneModel } from 'three/addons/utils/SkeletonUtils.js';
import { ATLAS } from './bake.js';
import { countTriangles, lighten } from '../reduce/reduce.js';
import { MAX_TRIANGLES, isFused, modelMeshes, readModel } from './model.js';

export const HEIGHT = 1.22;

async function runBake(job) {
  if (typeof Worker !== 'undefined') {
    const worker = new Worker(new URL('./style-worker.js', import.meta.url), { type: 'module' });
    try {
      const answer = await new Promise((resolve, reject) => {
        worker.onmessage = e => resolve(e.data);
        worker.onmessageerror = reject;
        worker.onerror = e => { e.preventDefault(); reject(e); };
        worker.postMessage(job);
      });
      if (answer.ok) return answer.maps;
    } catch { /* The same code follows below. */ } finally { worker.terminate(); }
  }
  return (await import('./prepare.js')).prepareStyle(job);
}

// Clips can name a node by its identity, and a copy has identities of its own.
function copyClips(clips, ids) {
  return clips.map(clip => {
    const next = clip.clone();
    for (const track of next.tracks) {
      const dot = track.name.indexOf('.'), id = ids.get(track.name.slice(0, dot));
      if (id) track.name = id + track.name.slice(dot);
    }
    return next;
  });
}

// Normals shared by every corner at one place, and how much it sticks out:
// above 0 on edges, below 0 in folds.
export function outline(geometry, span, side = .07) {
  const { position: p, normal: n } = geometry.attributes, index = geometry.index?.array ?? Uint32Array.from({ length: p.count }, (_, i) => i);
  const ids = new Map(), id = new Int32Array(p.count), grain = 2e4 / span;
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * grain)).join();
    if (!ids.has(key)) ids.set(key, ids.size);
    id[i] = ids.get(key);
  }
  const m = ids.size, place = new Float32Array(m * 3), way = new Float32Array(m * 3), lean = new Float32Array(m * 5);
  for (let i = 0; i < p.count; i++) {
    const j = id[i] * 3;
    place.set([p.getX(i), p.getY(i), p.getZ(i)], j);
    way[j] += n.getX(i); way[j + 1] += n.getY(i); way[j + 2] += n.getZ(i);
  }
  for (let j = 0; j < m * 3; j += 3) { const l = Math.hypot(way[j], way[j + 1], way[j + 2]) || 1; for (let a = 0; a < 3; a++) way[j + a] /= l; }
  const add = (a, b) => {
    const d = [0, 1, 2].map(c => place[b * 3 + c] - place[a * 3 + c]), l = Math.hypot(...d);
    if (!l) return;
    for (let c = 0; c < 3; c++) lean[a * 5 + c] += d[c] / l;
    lean[a * 5 + 3]++;
    lean[a * 5 + 4] += l;
  };
  for (let i = 0; i < index.length; i += 3) {
    const t = [id[index[i]], id[index[i + 1]], id[index[i + 2]]];
    for (const a of t) for (const b of t) if (a !== b) add(a, b);
  }
  const out = new Float32Array(p.count * 3), curve = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const a = id[i], o = a * 5, count = lean[o + 3] || 1;
    out.set(way.subarray(a * 3, a * 3 + 3), i * 3);
    // The corner of a large flat side says nothing about its middle.
    const local = Math.min(1, side * span / (lean[o + 4] / count || 1)) ** (side < .07 ? 2 : 1);
    curve[i] = -(lean[o] * way[a * 3] + lean[o + 1] * way[a * 3 + 1] + lean[o + 2] * way[a * 3 + 2]) / count * local;
  }
  geometry.setAttribute('aOut', new T.BufferAttribute(out, 3));
  geometry.setAttribute('aCurv', new T.BufferAttribute(curve, 1));
}

function readAtlas(texture, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingEnabled = texture.image.width >= 512;
  context.drawImage(texture.image, 0, 0, size, size);
  return new Uint8Array(context.getImageData(0, 0, size, size).data.buffer);
}
function atlasTexture(data, size, color) {
  const t = new T.DataTexture(data, size, size);
  if (color) t.colorSpace = T.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Copies the model. `prepare` adds what the material and the shape need. */
export function createActor(model) {
  const source = cloneModel(model), ids = new Map(), root = new T.Group(), owned = [];
  const pair = (a, b) => { ids.set(a.uuid, b.uuid); a.children.forEach((c, i) => b.children[i] && pair(c, b.children[i])); };
  pair(model, source);
  source.position.set(0, 0, 0);
  source.visible = true;
  const holder = new T.Group();
  holder.add(source);
  root.add(holder);
  const clips = copyClips(model.userData.animationClips ?? [], ids), mixer = new T.AnimationMixer(source);
  root.updateMatrixWorld(true);
  const meshes = modelMeshes(source), fused = isFused(meshes);
  if (!meshes.length) throw new RangeError('EMPTY');
  // The size is that of a person standing.
  const idle = clips.find(c => c.name === 'idle');
  let skin, bones, quadruped = false, prepared;

  const nodes = {};
  if (fused) {
    skin = meshes[0];
    // The styles add numbers of their own to each corner.
    skin.geometry = skin.geometry.clone();
    owned.push(skin.geometry);
    bones = skin.skeleton.bones;
    bones.forEach(b => { nodes[b.name] = b; });
    quadruped = bones.some(b => /^foreleg/.test(b.name));
  }
  const bindPosition = bone => { const s = skin.skeleton; return new T.Vector3().setFromMatrixPosition(s.boneInverses[s.bones.indexOf(bone)].clone().invert()); };
  const box = new T.Box3();
  if (fused && idle) { mixer.clipAction(idle).play(); mixer.setTime(0); root.updateMatrixWorld(true); }
  for (const mesh of meshes) box.expandByObject(mesh, true);
  mixer.stopAllAction();
  root.updateMatrixWorld(true);
  const size = box.getSize(new T.Vector3()), middle = box.getCenter(new T.Vector3()), span = Math.max(size.y, .8 * Math.max(size.x, size.z)) || 1, k = HEIGHT / span;
  if (!Number.isFinite(k)) throw new RangeError('EMPTY');
  root.scale.setScalar(k);
  root.position.set(-middle.x * k, -box.min.y * k, -middle.z * k);

  const blinks = fused ? bones.filter(b => /^blink/.test(b.name)) : [], places = blinks.map(bindPosition);
  const apart = places.length > 1 ? places[0].distanceTo(places[1]) : .2 * span;
  const eyes = blinks.map((bone, i) => {
    const note = bone.userData.eye ?? {}, n = note.n ?? [0, 0, 1];
    return { bone, at: places[i], n: new T.Vector3(...n), w: note.w ?? .37 * apart, h: note.h ?? .43 * apart, iris: note.iris, brow: note.brow, painted: !!note.brow || !note.w, mood: note.mood };
  });

  // Two moments of each clip, for whoever needs to know how the model bends.
  function poses(note) {
    note();
    for (const clip of clips.slice(0, 5)) for (const at of [.3, .7]) {
      mixer.stopAllAction();
      mixer.clipAction(clip).play();
      mixer.setTime(clip.duration * at);
      root.updateMatrixWorld(true);
      note();
    }
    mixer.stopAllAction();
    root.updateMatrixWorld(true);
  }

  const actor = {
    root, source, meshes, fused, clips, mixer, bones: nodes, k, eyes, quadruped, span, looks: {}, clean: new Map(), bindPosition,
    bounds: undefined, skin: undefined, maps: undefined,
    /** Unwraps, reads the colours and finds the borders. It takes seconds, so it runs once. */
    prepare() {
      return prepared ??= (async () => {
        let geometry, made, material, open = false;
        if (fused) {
          geometry = skin.geometry;
          material = skin.material;
          const { position, normal, uv, skinIndex, skinWeight } = geometry.attributes, lid = new Float32Array(position.count);
          for (let i = 0; i < position.count; i++) for (let j = 0; j < 4; j++) {
            if (/^blink/.test(bones[skinIndex.getComponent(i, j)].name)) lid[i] += skinWeight.getComponent(i, j);
          }
          geometry.setAttribute('aLid', new T.BufferAttribute(lid, 1));
          const plain = a => { const v = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) v[i * a.itemSize + c] = a.getComponent(i, c); return v; };
          made = await runBake({
            model: { position: plain(position), normal: plain(normal), uv: plain(uv), index: Uint32Array.from(geometry.index.array), lid },
            image: readAtlas(material.map, ATLAS),
            options: { span, colours: model.userData.colours, coarse: material.map.image.width < 512, eyes: eyes.map(({ at, n, w, h, painted }) => ({ at: at.toArray(), n: n.toArray(), w, h, brow: painted })) },
          });
          for (const eye of eyes) { eye.skin = made.skin; eye.iris ??= made.iris; }
        } else {
          // Read at rest, wherever a clip has left the copy.
          const pose = [root.scale.clone(), root.position.clone()];
          mixer.stopAllAction();
          root.scale.setScalar(1);
          root.position.set(0, 0, 0);
          root.updateMatrixWorld(true);
          let read;
          try {
            const light = countTriangles(meshes) > MAX_TRIANGLES ? await lighten(meshes, { budget: MAX_TRIANGLES, poses }) : undefined;
            read = readModel(source, light?.meshes ?? meshes, light?.geometries);
            if (light) actor.lightened = { before: light.before, after: light.after };
          } finally {
            root.scale.copy(pose[0]);
            root.position.copy(pose[1]);
            root.updateMatrixWorld(true);
          }
          const { data } = read;
          geometry = new T.BufferGeometry();
          geometry.setAttribute('position', new T.BufferAttribute(data.position, 3));
          geometry.setAttribute('normal', new T.BufferAttribute(data.normal, 3));
          geometry.setAttribute('skinIndex', new T.BufferAttribute(data.joint, 4));
          geometry.setAttribute('skinWeight', new T.BufferAttribute(data.weight, 4));
          geometry.setAttribute('aLid', new T.BufferAttribute(new Float32Array(data.position.length / 3), 1));
          open = read.open;
          made = await runBake({ pieces: { position: data.position, normal: data.normal, group: data.group, fine: data.fine, texels: data.texels }, options: { span } });
          geometry.setAttribute('uv', new T.BufferAttribute(made.uv, 2));
          material = { map: atlasTexture(made.colour, made.size, true) };
          owned.push(geometry, material.map);
          skin = new T.SkinnedMesh(geometry, new T.MeshBasicMaterial());
          skin.bind(new T.Skeleton(read.bones, read.inverses), new T.Matrix4());
          skin.visible = false;
          // Beside the copy: a piece alone is a mesh, and hiding it would hide this too.
          holder.add(skin);
        }
        if (!geometry.attributes.aOut) outline(geometry, span, fused ? .07 : .02);
        geometry.computeBoundingBox();
        const flat = atlasTexture(made.flat, made.size, true), detail = atlasTexture(made.detail, made.size, false);
        owned.push(flat, detail);
        Object.assign(actor, { skin, open, bounds: geometry.boundingBox, colours: made.colours, maps: { map: material.map, normalMap: material.normalMap, roughnessMap: material.roughnessMap, metalnessMap: material.metalnessMap, flat, detail } });
        return actor;
      })();
    },
    dispose() {
      mixer.stopAllAction();
      root.removeFromParent();
      const parts = new Set(owned);
      // Geometry and textures of the copied model still belong to the editor.
      for (const look of Object.values(actor.looks)) for (const thing of [...look.meshes, ...look.form, ...look.solid]) thing.traverse(o => {
        if (o.material) parts.add(o.material);
        if (o.geometry && o.geometry !== skin?.geometry) parts.add(o.geometry);
      });
      parts.forEach(p => p.dispose());
      skin?.skeleton?.boneTexture?.dispose();
    },
  };
  return actor;
}

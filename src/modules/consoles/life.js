// What moves around the hero of a console scene: a neighbour who greets and
// talks, birds that take off, and dust under the feet. All of it is a layer of
// the preview, like the distant scenery, and never enters the editable scene.
import * as T from 'three';
import { randomSequence } from './sculpt.js';

// Ground covered per second by a walking or running clip, in units of the
// actor's parent. It is read from the foot that is on the floor, so that any
// recipe, tall or short, can move at the speed that its steps ask for.
export function strideSpeed(actor, clip) {
  const feet = ['L', 'R'].map((side) => {
    const node = actor.getObjectByName('LEG_' + side + '_LOW');
    if (!node) return null;
    node.updateWorldMatrix(true, true);
    const box = new T.Box3().setFromObject(node, true);
    const sole = new T.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
    return { node, sole: node.worldToLocal(sole) };
  });
  if (!clip || feet.includes(null)) return 0;
  const mixer = new T.AnimationMixer(actor);
  mixer.clipAction(clip).play();
  const steps = 32,
    point = new T.Vector3(),
    speeds = [];
  let before = [];
  for (let i = 0; i <= steps; i++) {
    mixer.setTime((clip.duration * i) / steps);
    actor.updateWorldMatrix(true, true);
    const now = feet.map(({ node, sole }) => actor.worldToLocal(node.localToWorld(point.copy(sole))).clone());
    if (i) {
      const low = now[0].y + before[0].y < now[1].y + before[1].y ? 0 : 1;
      speeds.push((Math.abs(now[low].z - before[low].z) * steps) / clip.duration);
    }
    before = now;
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(actor);
  actor.updateWorldMatrix(true, true);
  speeds.sort((a, b) => a - b);
  return speeds[speeds.length >> 1] * actor.scale.z;
}

// Turns a node towards a point. The rigs look towards -Z.
export function face(node, x, z, dt, rate = 7) {
  const diff = Math.PI + Math.atan2(x - node.position.x, z - node.position.z) - node.rotation.y;
  node.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-dt * rate));
}

export function player(actor, clips) {
  const mixer = new T.AnimationMixer(actor);
  const actions = new Map(clips.map((clip) => [clip.name, mixer.clipAction(clip)]));
  let action,
    current = '';
  return {
    mixer,
    get name() {
      return current;
    },
    play(name, fade = 0.16) {
      const next = actions.get(name);
      if (!next || next === action) return next;
      action?.fadeOut(fade);
      action = next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(fade).play();
      current = name;
      return next;
    },
    stop() {
      mixer.stopAllAction();
      mixer.uncacheRoot(actor);
    },
  };
}

// A neighbour looks at whoever comes close, waves once, says a line and chats.
export function neighbour({ actor, clips }, { seated, lines }, surface) {
  const body = player(actor, clips),
    home = actor.rotation.y;
  const bubble = document.createElement('p');
  bubble.className = 'rv-say';
  bubble.setAttribute('aria-live', 'polite');
  bubble.hidden = true;
  surface.append(bubble);
  const head = new T.Vector3(),
    rest = seated ? 'sit' : 'idle';
  let greeted = false,
    since = 9,
    shown = '';
  body.play(rest, 0);
  if (seated) body.mixer.setTime(1.2);
  const top = new T.Box3().setFromObject(actor, true).max.y;
  function say(text) {
    if (text === shown) return;
    shown = text;
    bubble.hidden = !text;
    if (text) bubble.textContent = text;
  }
  return {
    reset() {
      greeted = false;
      since = 9;
      actor.rotation.y = home;
      say('');
      body.play(rest);
    },
    update(dt, hero, camera, won) {
      const near = Math.hypot(hero.x - actor.position.x, hero.z - actor.position.z) < 2.5;
      since += dt;
      if (won || near) {
        if (!greeted) {
          greeted = true;
          since = 0;
        }
        say(lines[won ? 1 : 0]);
        if (!seated) {
          face(actor, hero.x, hero.z, dt, 5);
          body.play(won ? 'cheer' : since < 1.9 ? 'wave' : 'talk');
        }
      } else {
        say('');
        if (!seated) {
          body.play(rest);
          const back = home - actor.rotation.y;
          actor.rotation.y += Math.atan2(Math.sin(back), Math.cos(back)) * (1 - Math.exp(-dt * 3));
        }
      }
      body.mixer.update(dt);
      if (shown) {
        head.set(actor.position.x, top + 0.12, actor.position.z).project(camera);
        bubble.style.left = Math.min(84, Math.max(16, 50 * (1 + head.x))) + '%';
        bubble.style.top = 50 * (1 - head.y) + '%';
      }
    },
    dispose() {
      body.stop();
      bubble.remove();
    },
  };
}

// Small birds. They peck and hop, take off when somebody comes near and glide
// back once the place is quiet.
export function flock(scene, { spots, colors }, limits) {
  const [coat, breast, beak] = colors.map((color) => new T.MeshLambertMaterial({ color, flatShading: true }));
  const egg = new T.IcosahedronGeometry(1, 0),
    cone = new T.ConeGeometry(1, 2.4, 4).rotateX(Math.PI / 2),
    wing = new T.BufferGeometry();
  wing.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 0, 0.09, 0, 0, -0.12, 0.27, 0.01, -0.1, 0, 0, 0.09, 0.27, 0.01, -0.1, 0.2, 0.01, 0.04], 3),
  );
  wing.computeVertexNormals();
  const sheet = coat.clone();
  sheet.side = T.DoubleSide;
  const random = randomSequence(77);
  const birds = spots.map(([x, z], index) => {
    const root = new T.Group(),
      body = new T.Group();
    const add = (geometry, material, at, size, parent = body) => {
      const mesh = new T.Mesh(geometry, material);
      mesh.position.set(...at);
      mesh.scale.set(...size);
      parent.add(mesh);
      return mesh;
    };
    add(egg, coat, [0, 0, 0], [0.085, 0.08, 0.135]);
    add(egg, breast, [0, -0.02, 0.045], [0.072, 0.066, 0.085]);
    add(egg, coat, [0, 0.02, -0.16], [0.045, 0.014, 0.09]);
    const head = new T.Group();
    head.position.set(0, 0.075, 0.115);
    add(egg, coat, [0, 0.02, 0.01], [0.056, 0.056, 0.06], head);
    add(cone, beak, [0, 0.012, 0.085], [0.017, 0.015, 0.02], head);
    const wings = [-1, 1].map((side) => {
      const mesh = add(wing, sheet, [side * 0.06, 0.035, 0], [side, 1, 1]);
      return mesh;
    });
    const legs = [-1, 1].map((side) => add(cone, beak, [side * 0.03, -0.1, 0], [0.008, 0.045, 0.004]));
    body.add(head);
    root.add(body);
    root.position.set(x, 0.17, z);
    root.rotation.y = random() * 6;
    scene.add(root);
    return { root, body, head, wings, legs, index, home: new T.Vector3(x, 0.17, z), from: new T.Vector3(), to: new T.Vector3(), clock: random() * 5, air: 0, turn: root.rotation.y };
  });
  const way = new T.Vector3();
  return {
    reset() {
      for (const bird of birds) {
        bird.root.position.copy(bird.home);
        bird.air = 0;
      }
    },
    update(dt, hero) {
      for (const bird of birds) {
        const { root, head, wings, legs } = bird,
          away = Math.hypot(root.position.x - hero.x, root.position.z - hero.z);
        bird.clock += dt;
        if (!bird.air && away < 1.5) {
          // Up and away from the hero, to a perch out of reach.
          const side = Math.sign(root.position.x - hero.x) || 1;
          bird.from.copy(root.position);
          bird.to.set(side * (limits[1] + 5 + bird.index * 0.7), 5.4 + bird.index * 0.5, -4.5);
          bird.air = 0.001;
          bird.back = false;
        }
        if (bird.air) {
          bird.air += dt / (bird.back ? 2.6 : 1.9);
          const u = Math.min(1, bird.air),
            ease = bird.back ? 1 - (1 - u) ** 2 : u * u * (1.6 - 0.6 * u);
          way.copy(root.position);
          root.position.lerpVectors(bird.from, bird.to, ease);
          root.position.y = bird.from.y + (bird.to.y - bird.from.y) * (bird.back ? ease : Math.sqrt(u));
          const dx = root.position.x - way.x,
            dz = root.position.z - way.z;
          if (Math.hypot(dx, dz) > 1e-4) root.rotation.y = Math.atan2(dx, dz);
          bird.body.rotation.x = bird.back ? -0.5 * Math.max(0, u - 0.7) * 3 : -0.35 * (1 - u);
          const beat = Math.sin(bird.clock * (bird.back && u < 0.7 ? 9 : 34));
          wings.forEach((node, i) => {
            node.rotation.z = (i ? 1 : -1) * (0.25 + 0.95 * beat);
            node.scale.x = i ? 1 : -1;
          });
          legs.forEach((node) => (node.visible = u > 0.86 && bird.back));
          if (u === 1 && !bird.back) {
            // It waits out of sight until its spot is free.
            if (Math.hypot(bird.home.x - hero.x, bird.home.z - hero.z) > 2.6 && bird.air > 3.2) {
              bird.from.copy(root.position);
              bird.to.copy(bird.home);
              bird.back = true;
              bird.air = 0.001;
            }
          } else if (u === 1) {
            bird.air = 0;
            bird.turn = root.rotation.y;
            root.position.copy(bird.home);
          }
          continue;
        }
        // On the floor: three pecks, a look around, a hop.
        const cycle = (bird.clock + bird.index * 1.7) % 4.6;
        const peck = cycle < 1.5 ? Math.max(0, Math.sin(cycle * Math.PI * 4)) : 0;
        const hop = cycle > 3.7 && cycle < 4 ? Math.sin(((cycle - 3.7) / 0.3) * Math.PI) : 0;
        if (hop > 0.9) bird.turn += dt * 9 * (bird.index % 2 ? 1 : -1);
        root.rotation.y += (bird.turn - root.rotation.y) * (1 - Math.exp(-dt * 14));
        root.position.y = bird.home.y + 0.07 * hop;
        bird.body.rotation.x = 0.55 * peck;
        head.rotation.x = 0.5 * peck;
        head.rotation.y = cycle > 1.9 && cycle < 3.4 ? 0.7 * Math.sign(Math.sin((cycle - 1.9) * 4.2)) : 0;
        // Folded wings lie along the back.
        wings.forEach((node, i) => {
          node.rotation.z = (i ? 1 : -1) * (hop ? 0.5 * hop : -1.15);
          node.scale.x = (i ? 1 : -1) * (hop ? 0.8 : 0.4);
        });
        legs.forEach((node) => (node.visible = true));
      }
    },
  };
}

// Puffs under the feet: one for each step of a run and a ring on landing.
export function dust(scene, color) {
  const geometry = new T.IcosahedronGeometry(0.1, 0);
  const puffs = Array.from({ length: 14 }, () => {
    const mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }),
    );
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, life: 1, drift: new T.Vector3() };
  });
  let next = 0;
  return {
    puff(x, z, dx, dz, size = 1) {
      const item = puffs[next++ % puffs.length];
      item.life = 0;
      item.size = size;
      item.mesh.position.set(x, 0.09, z);
      item.drift.set(dx, 0.35, dz);
    },
    update(dt) {
      for (const item of puffs) {
        if (item.life >= 1) continue;
        item.life = Math.min(1, item.life + dt * 2.4);
        item.mesh.visible = item.life < 1;
        item.mesh.position.addScaledVector(item.drift, dt * (1 - item.life));
        item.mesh.scale.setScalar(item.size * (0.5 + 1.5 * item.life));
        item.mesh.material.opacity = 0.55 * (1 - item.life);
      }
    },
  };
}

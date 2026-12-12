import { pair, sidename, warm, ink, ivory, mix, chamfer } from './kit.js';

const eyeHeight = {
  mushroom_hopper: [1.09, -0.397],
  spore_blob: [1.665, -0.599],
  jelly_floater: [1.87, -0.918],
  rock_mimic: [1.545, -0.892],
  lantern_wisp: [1.692, -0.443],
  mole_driller: [2.618, -1.644],
  shell_runner: [2.174, -1.546],
  bone_hound: [2.766, -1.718],
  bomb_snail: [2.162, -1.502],
  ice_beetle: [2.196, -1.507],
};

export function monsters(id, { pieces, get, box, cut, oval, drum, wheel, rail }) {
  const magic = '#62e0d1';
  const face = get('FACE_DECAL');
  const skull = get('HEAD');
  for (const p of pieces) {
    if (id === 'crab_snapper' && p.name.startsWith('LEG_')) continue;
    if (id === 'bomb_snail' && p.name === 'SPARK') {
      p.geometry.params.widthSegments = 5;
      p.geometry.params.heightSegments = 3;
    }
    if (
      /^(BODY|HEAD|ARM_|LEG_|SHELL|SNOUT|CLAW|RIBCAGE|ROCK|LEFT_WING|RIGHT_WING|MID|BASE|MASK)/.test(p.name)
    )
      chamfer(p, 0.228);
  }
  if (Object.hasOwn(eyeHeight, id)) {
    const [y, z] = eyeHeight[id];
    for (const s of pair) {
      const name = 'EYE_' + sidename(s);
      const old = get(name);
      const x = old.position[0];
      const parent = old.parent;
      const r = id === 'rock_mimic' ? 0.159 : 0.112;
      const p = oval(name, [r, r * 1.202, 0.074], [x, y, z], id === 'rock_mimic' ? warm : eyeColor(id), {
        parent,
      });
      p.pivot = p.position;
      oval('GLINT_' + s, [0.038, 0.052, 0.026], [x - 0.027, y + 0.036, z - 0.063], ivory, { parent }, 5, 3);
      if (skull)
        oval('CHEEK_' + s, [0.114, 0.049, 0.043], [x * 1.356, y - 0.127, z + 0.021], '#ef926c', { parent });
    }
  }
  if (id === 'rock_mimic') {
    for (const s of pair) get('FANG_' + sidename(s)).position[2] = -1.04;
    for (let i = 0; i < 4; i++)
      oval(
        'LICHEN_' + i,
        [0.365, 0.142, 0.252],
        [-0.41 + i * 0.23, 2.008, 0.026 + (i % 2) * 0.224],
        i % 2 ? '#9bb456' : '#5f9552',
      );
  }
  if (id === 'mushroom_hopper') {
    const cap = get('CAP');
    cap.position[1] = 2.26;
    cap.pivot = cap.position;
    get('STEM').geometry.params.height = 1.37;
    for (const [i, name] of ['SPOT_L', 'SPOT_C', 'SPOT_R'].entries()) {
      const x = (i - 1) * 0.745;
      const p = get(name);
      p.position = [x, i === 1 ? 3.065 : 2.947, i === 1 ? -0.704 : -0.502];
      p.pivot = p.position;
      p.scale = [1.29, 0.49, 1.31];
      p.rotation = [-0.433, 0, -x * 0.47];
    }
    for (const s of pair) get('FOOT_' + sidename(s)).position[1] = 0.446;
  }
  if (id === 'jelly_floater' || id === 'lantern_wisp') {
    const bell = id === 'jelly_floater';
    const parent = 'BODY_CORE';
    wheel('FRILL', bell ? 0.904 : 0.643, 0.051, [0, bell ? 1.796 : 1.482, 0], magic, {
      rotation: [Math.PI / 2, 0, 0],
      parent,
    });
    if (bell)
      for (const s of pair)
        drum(
          'TENDRIL_' + s,
          0.079,
          0.023,
          1.023,
          [s * 0.649, 1.224, 0.229],
          magic,
          { parent, rotation: [0, 0, s * 0.287] },
          5,
        );
  }
  if (id === 'totem_idol' || id === 'thorn_pod') {
    const y = id === 'totem_idol' ? 2.46 : 1.41,
      z = id === 'totem_idol' ? -0.592 : -0.881;
    const parent = skull ? 'HEAD' : 'BODY_CORE';
    if (!skull) get('SEED_CORE').position[2] = z;
    wheel('SOCKET_RIM', 0.289, 0.062, [0, y, z], warm, { parent });
    for (const s of pair) {
      if (!skull) {
        const p = get('PETAL_' + sidename(s));
        p.position[0] = s * 0.982;
      }
      rail('GOLD_INLAY_' + s, [s * 0.45, y - 0.27, z + 0.029], [s * 0.31, y + 0.3, z + 0.029], 0.073, ivory, {
        parent,
      });
    }
  }
  if (id === 'bone_hound')
    for (let i = 0; i < 3; i++)
      box('RIB_' + i, [1.746, 0.11, 0.129], [0, 2.641, -0.315 + i * 0.261], ivory, { parent: 'BODY_FRONT' });
  if (id === 'shell_runner' || id === 'bomb_snail' || id === 'ice_beetle') {
    for (const s of pair) {
      const p = get('ARM_' + sidename(s));
      oval(
        'SHOULDER_' + s,
        [0.241, 0.259, 0.26],
        [p.position[0], p.position[1] + 0.181, p.position[2]],
        mix(p.color, ivory, 0.18),
        { parent: 'BODY_FRONT' },
      );
    }
    if (id === 'bomb_snail')
      for (const s of pair)
        wheel(
          'SPIRAL_' + s,
          0.345,
          0.064,
          [s * 0.764, 2.286, 0.542],
          '#9c87db',
          {
            rotation: [0, Math.PI / 2, 0],
            parent: 'BODY_REAR',
          },
          9,
        );
  }
  if (id === 'lava_toad' || id === 'crab_snapper') {
    for (const s of pair) {
      const p = get('EYE_' + sidename(s));
      if (id === 'crab_snapper') {
        p.geometry.params.radius = 0.153;
        p.position[1] = 3.05;
        const stalk = get('EYE_STALK_' + sidename(s));
        stalk.geometry.params.height = 0.736;
        stalk.position[1] = 2.666;
        oval('PUPIL_DOT_' + s, [0.087, 0.124, 0.052], [p.position[0], 3.05, -1.247], ink, { parent: 'HEAD' });
      } else {
        p.position = [p.position[0], 2.855, -1.651];
        p.pivot = p.position;
      }
      const iris = get('PUPIL_' + sidename(s));
      if (iris) iris.position = [p.position[0], p.position[1], p.position[2] - 0.196];
      oval(
        'REFLECTION_' + s,
        [0.041, 0.048, 0.045],
        [p.position[0] + 0.021, p.position[1] + 0.05, p.position[2] - (iris ? 0.214 : 0.108)],
        ivory,
        { parent: 'HEAD' },
        5,
        3,
      );
    }
    box(
      'SMILE',
      [0.51, 0.046, 0.057],
      [0, id === 'lava_toad' ? 2.26 : 2.143, id === 'lava_toad' ? -1.778 : -1.462],
      ink,
      { parent: 'HEAD' },
    );
  }
  if (id === 'slime') {
    get('BODY').color = '#25ac78';
    get('BODY_TOP').color = '#75d64f';
    for (const s of pair)
      oval('BUBBLE_' + s, [0.165, 0.169, 0.145], [s * 0.778, 1.899, -0.89], ivory, {
        parent: 'BODY_TOP',
        opacity: 0.68,
      });
  }
  if (id === 'bat') {
    for (const p of pieces) if (/WING/.test(p.name)) p.color = '#624d83';
    oval('BIB', [0.388, 0.594, 0.207], [0, 1.926, -0.541], '#a492c1', { parent: 'BODY' });
  }
  if (id === 'masked_critter') cut('SCARF', [1.447, 0.263, 1.124], [0, 1.978, 0], warm, { parent: 'BODY' });
  if (id === 'skeleton')
    for (let i = 0; i < 3; i++)
      box('RIB_LINE_' + i, [1.219, 0.071, 0.142], [0, 2.986 + i * 0.274, -0.429], '#a3abbc', {
        parent: 'RIBCAGE',
      });
  if (id === 'spiked_beetle')
    wheel('RIM', 0.89, 0.084, [0, 1.034, 0.08], '#faaf50', { rotation: [Math.PI / 2, 0, 0], parent: 'BODY' });
  if (id === 'eye_turret') wheel('LENS_RIM', 0.486, 0.072, [0, 2.2, 0.902], warm, { parent: 'HEAD' });
  if (id === 'ghost' && face) {
    face.position[2] = 0.943;
    for (const s of pair)
      oval('WISP_' + s, [0.143, 0.256, 0.143], [s * 0.489, 0.97, 0.138], magic, {
        parent: 'BODY',
        opacity: 0.67,
      });
  }
}

function eyeColor(id) {
  return ['bomb_snail', 'mole_driller'].includes(id) ? '#ffcd68' : ink;
}

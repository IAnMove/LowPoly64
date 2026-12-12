import { pair, sidename, warm, wood, ink, ivory, mix, chamfer } from './kit.js';

// Transparent facial artwork for round characters. It occupies the original
// editable FACE_DECAL slot and leaves the skin and silhouette visible.
function expression(id) {
  const angry = /goomba|boo|bulbasaur|skull|slim_guard/.test(id);
  const sleepy = /snorlax|moogle/.test(id);
  const round = /jigglypuff|bub|squirtle|charmander|frogger|yoshi/.test(id);
  const blush = /kirby|jigglypuff|moogle|villager|slime/.test(id);
  const masked = /bobomb|bomberman|black_mage/.test(id);
  const flat = /cactuar|bobomb/.test(id);
  const eyes = pair
    .map((s) => {
      const x = 64 + s * (round ? 31 : 26);
      const pupil = masked ? '#ffef9f' : '#221d30';
      const iris = /jigglypuff|bub/.test(id) ? '#318aa9' : '#894538';
      return [
        round ? '<ellipse cx="' + x + '" cy="44" rx="22" ry="28" fill="#ffffec"/>' : '',
        sleepy
          ? '<path d="M' + (x - 12) + ' 42q12 11 24 0" fill="none" stroke="#362739" stroke-width="7"/>'
          : '<ellipse cx="' +
            x +
            '" cy="45" rx="' +
            (round ? 15 : 10) +
            '" ry="' +
            (flat ? 25 : 19) +
            '" fill="' +
            pupil +
            '"/>',
        round ? '<ellipse cx="' + x + '" cy="55" rx="10" ry="7" fill="' + iris + '"/>' : '',
        !sleepy && !flat ? '<circle cx="' + (x - 3) + '" cy="37" r="5" fill="#fff"/>' : '',
        blush ? '<ellipse cx="' + (x + 10 * s) + '" cy="78" rx="12" ry="5" fill="#ee7b7f"/>' : '',
        angry
          ? '<path d="M' +
            (x + 19 * s) +
            ' 13l' +
            -33 * s +
            ' 15" stroke="#382536" stroke-width="10" stroke-linecap="round"/>'
          : '',
      ].join('');
    })
    .join('');
  let mouth =
    '<path d="M46 81q18 17 36 0" fill="none" stroke="#371e2c" stroke-width="6" stroke-linecap="round"/>';
  if (/boo|goomba/.test(id))
    mouth =
      '<path d="M23 76 Q64 56 105 76 Q66 136 23 76" fill="#401f32"/><path d="M33 73L42 92L51 71 M77 71L86 92L95 73" fill="#fff"/><ellipse cx="64" cy="97" rx="19" ry="8" fill="#e8627a"/>';
  if (/cactuar/.test(id)) mouth = '<ellipse cx="64" cy="96" rx="10" ry="23" fill="#1e2732"/>';
  if (masked || /yoshi|koopa|chocobo|qbert|charmander/.test(id)) mouth = '';
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="120" viewBox="0 0 128 120">' +
    eyes +
    mouth +
    '</svg>';
  return { dataURL: 'data:image/svg+xml;base64,' + btoa(svg) };
}

const singleBody = {
  n64_bobomb_reference_cm: [3.03, -0.862, 0.776, 0.77],
  n64_boo_reference_cm: [3.19, -1.025, 1.43, 1.29],
  n64_kirby_reference_cm: [3.04, -1.071, 1.23, 1.21],
  n64_goomba_reference_cm: [3.031, -0.894, 1.32, 1.25],
  n64_cactuar_reference_cm: [4.43, -0.503, 0.69, 0.937],
  n64_pacman_reference_cm: [3.09, -0.891, 1.215, 1.154],
  n64_jigglypuff_reference_cm: [3.11, -1.033, 1.44, 1.24],
  n64_slime_reference_cm: [2.98, -0.742, 1.026, 0.85],
  n64_yoshi_voxel_test_cm: [4.463, -0.658, 0.576, 0.451],
};

// Templates store pivots and centers in absolute model coordinates. Move an
// entire branch together so the neck joint, eyes and headwear stay aligned.
function settleHead(pieces, dy) {
  const branch = new Set(['HEAD']);
  while (true) {
    const count = branch.size;
    for (const p of pieces) if (branch.has(p.parent)) branch.add(p.name);
    if (branch.size === count) break;
  }
  for (const p of pieces)
    if (branch.has(p.name)) {
      p.position[1] += dy;
      if (p.pivot && p.pivot !== p.position) p.pivot[1] += dy;
    }
}

function mascot(id, { pieces, get, put, turn, drum, oval, box }) {
  const face = get('FACE_DECAL'),
    head = get('HEAD'),
    body = get('TORSO');
  if (!face) return;
  if (Object.hasOwn(singleBody, id)) {
    const [y, z, width, height] = singleBody[id];
    const parent = body ? 'TORSO' : 'NECK_2';
    // Restore the missing transform instead of turning a face into a root.
    put('HEAD', { type: 'label', params: {} }, [0, y, 0], ink, { parent });
    face.parent = 'HEAD';
    face.position = [0, y, z];
    face.geometry.params = { width, height };
    if (id === 'n64_yoshi_voxel_test_cm') {
      const green = get('BODY_CORE_MID').color;
      box('NECK_BASE', [0.32, 0.32, 0.32], [0, 3.04, 0], green, { parent: 'BODY_CORE_TOP' });
      for (const s of pair) {
        const side = sidename(s);
        box('HIP_' + side, [0.32, 0.32, 0.32], [s * 0.32, 1.76, 0], green, { parent: 'LEG_' + side + '_01' });
        box('SHOULDER_' + side, [0.32, 0.32, 0.32], [s * 0.48, 2.72, -0.08], green, {
          parent: 'ARM_' + side + '_01',
        });
        box('ELBOW_' + side, [0.32, 0.32, 0.32], [s * 0.8, 2.4, -0.08], green, {
          parent: 'ARM_' + side + '_01',
        });
      }
    }
    if (id === 'n64_slime_reference_cm') {
      turn(
        'TORSO',
        [
          [0, -1],
          [0.69, -0.93],
          [0.876, -0.56],
          [0.755, 0.066],
          [0.43, 0.55],
          [0.193, 0.71],
          [0, 1.19],
        ],
        body.position,
        '#259ed7',
      );
    }
    if (/goomba|kirby|jigglypuff|bobomb/.test(id)) {
      for (const side of ['L', 'R']) {
        const p = get('FOOT_' + side);
        if (!p) continue;
        p.position[1] = body.position[1] - body.geometry.params.radius - 0.07;
        p.pivot = p.position;
        p.scale = [1.28, 0.762, 1.516];
      }
    }
  } else if (head?.geometry.type === 'sphere') {
    if (/toad|bomberman|moogle|pikachu/.test(id)) {
      settleHead(pieces, id.includes('toad') ? -0.601 : -0.391);
      body.geometry.params.radius *= id.includes('toad') ? 1.27 : 1.146;
    }
    if (id === 'n64_moogle_reference_cm') {
      const stem = get('POM_STEM');
      stem.geometry.params.height = 0.973;
      stem.geometry.params.radiusTop = stem.geometry.params.radiusBottom = 0.049;
      for (const s of pair)
        oval('ARM_' + sidename(s), [0.304, 0.189, 0.188], [s * 0.753, 2.862, -0.046], head.color, {
          parent: 'TORSO',
        });
    }
    const r = head.geometry.params.radius;
    const raised = get('SNOUT') || get('BEAK');
    face.position = [
      head.position[0],
      head.position[1] + (raised ? 0.317 : 0.04) * r,
      head.position[2] - r - 0.024,
    ];
    face.geometry.params = { width: r * 1.506, height: r * (raised ? 1.071 : 1.403) };
    if (id === 'n64_toad_reference_cm') {
      const hat = get('CAP');
      hat.position[1] = head.position[1] + 0.786;
      hat.pivot = hat.position;
      for (const p of pieces) if (p.name.startsWith('SPOT_')) p.position[1] += 0.377;
      for (const s of pair) {
        const spot = get('SPOT_' + sidename(s));
        spot.position = [s * 0.624, hat.position[1] + 0.13, -0.765];
        spot.pivot = spot.position;
        spot.geometry.params.radius = 0.246;
      }
      const crown = get('SPOT_TOP');
      crown.position = [0, hat.position[1] + 0.986, -0.066];
      crown.pivot = crown.position;
      crown.scale = [1.54, 0.47, 1.54];
    }
    if (id === 'n64_bomberman_reference_cm') {
      const visor = get('VISOR');
      visor.geometry.params.height = 0.608;
      visor.color = ink;
      face.position = [0, visor.position[1] - 0.093, -0.94];
      face.geometry.params = { width: 1.04, height: 0.831 };
    }
    if (id === 'n64_snorlax_reference_cm') {
      face.position = [0, 4.432, -0.998];
      face.geometry.params = { width: 0.961, height: 0.804 };
    }
    if (id === 'n64_yoshi_reference_cm') {
      face.position = [0, 4.93, -0.983];
      face.geometry.params = { width: 1.04, height: 0.819 };
      for (const s of pair)
        oval('NOSTRIL_' + s, [0.072, 0.039, 0.083], [s * 0.221, 4.569, -1.62], ink, { parent: 'SNOUT' });
    }
    // Some original heads are well above the shoulders. Bridge that distance
    // with an actual neck attached to the torso, without moving rig pivots.
    if (body?.geometry.type === 'sphere' && !get('NECK')) {
      const y0 = body.position[1] + body.geometry.params.radius * 0.654;
      const y1 = head.position[1] - r * 0.486;
      if (y1 > y0 + 0.08)
        drum(
          'COLLAR_LINK',
          r * 0.495,
          r * 0.64,
          y1 - y0,
          [0, (y1 + y0) / 2, 0],
          head.color,
          { parent: 'TORSO' },
          7,
        );
    }
  }
  face.pivot = face.position;
  face.texture = expression(id);
  // Rounding and extending the joints closes the visible gaps in the source
  // mascot rigs while preserving names, parent pivots and skeleton bindings.
  for (const p of pieces) {
    // Reserve the denser rings for heads and silhouettes. A tiny joint
    // otherwise costs as many triangles as the entire head.
    if (p.geometry.type === 'sphere' && p.geometry.params.radius <= 0.33) {
      p.geometry.params.widthSegments = 6;
      p.geometry.params.heightSegments = p.geometry.params.radius <= 0.21 ? 3 : 4;
    }
    if (p.geometry.type === 'cylinder' && /^(ARM|LEG|LEFT_ARM|LEFT_LEG|RIGHT_ARM|RIGHT_LEG)/.test(p.name)) {
      const g = p.geometry.params;
      g.radiusTop *= 1.46;
      g.radiusBottom *= 1.52;
      g.height *= 1.32;
    }
    if (/^(HAND|PAW|FOOT|SHOE)_[LR]$/.test(p.name) && !singleBody[id] && p.geometry.type === 'sphere') {
      p.geometry.params.radius *= 1.18;
      p.pivot = p.position;
    }
  }
  if (body?.geometry.type === 'sphere' && !singleBody[id]) {
    const r = body.geometry.params.radius;
    for (const s of pair) {
      const suffix = sidename(s);
      for (const [kind, part] of [
        ['LEG', get('LEG_' + suffix) || get((s < 0 ? 'LEFT' : 'RIGHT') + '_LEG_THIGH')],
        ['ARM', get('ARM_' + suffix) || get((s < 0 ? 'LEFT' : 'RIGHT') + '_ARM_UPPER')],
      ]) {
        if (!part || part.geometry.type !== 'cylinder') continue;
        const [x, y, z] = part.position;
        const isLeg = kind === 'LEG';
        const startY = y + part.geometry.params.height * 0.38;
        const rootY = body.position[1] - (isLeg ? r * 0.538 : -0.17);
        const mid = (startY + rootY) * 0.5;
        const radius = Math.max(0.148, Math.min(0.342, r * 0.357));
        oval(
          kind + '_JOINT_' + suffix,
          [radius, radius + Math.abs(startY - rootY) / 2, radius],
          [x * (isLeg ? 0.862 : 0.826), mid, z],
          part.color,
          { parent: part.parent || 'TORSO' },
          6,
          3,
        );
      }
    }
  }
}

function companion(id, { get, box, oval, drum }) {
  const body = get('BODY'),
    head = get('HEAD');
  const { width: w, depth: d, height: h } = body.geometry.params;
  const [x, y, z] = body.position;
  const [hx, hy, hz] = head.position;
  if (id === 'cat')
    for (let i = -1; i <= 1; i++) {
      box('TABBY_' + i, [w * 0.842, 0.066, 0.173], [x, y + h / 2 - 0.012, z + i * d * 0.182], '#b35b2d', {
        parent: 'BODY',
      });
    }
  if (id === 'dog') {
    const snout = get('SNOUT');
    box('JAW', [0.513, 0.133, 0.51], [0, 1.244, -2.445], '#99562e', {
      parent: 'HEAD',
      pivot: [0, 1.308, -2.19],
    });
    box('TAG', [0.192, 0.229, 0.082], [0, 1.21, -1.549], warm, { parent: 'BODY' });
    chamfer(snout, 0.23);
  }
  if (id === 'mouse' || id === 'rat') {
    const face = get('FACE_DECAL');
    oval('NOSE', [0.089, 0.066, 0.062], [0, hy - 0.082, face.position[2] - 0.034], '#f69796', {
      parent: 'HEAD',
    });
  }
  for (const s of pair) {
    if (id !== 'dog')
      oval(
        'INNER_EAR_' + s,
        [0.109, 0.139, 0.043],
        [
          hx + s * head.geometry.params.width * 0.312,
          hy + head.geometry.params.height * 0.51,
          hz - head.geometry.params.depth * 0.23,
        ],
        '#f2a59c',
        { parent: 'HEAD' },
      );
    if (id === 'squirrel')
      oval('CHEEK_' + s, [0.181, 0.15, 0.145], [s * 0.318, hy - 0.14, hz - 0.327], ivory, { parent: 'HEAD' });
  }
  for (const a of ['FL', 'FR', 'BL', 'BR']) {
    const leg = get('LEG_' + a);
    if (!leg) continue;
    const [lx, ly, lz] = leg.position;
    const hh = leg.geometry.params.height || 0.536;
    oval(
      'PAW_' + a,
      [0.164, 0.106, 0.227],
      [lx, ly - hh * 0.425, lz - 0.065],
      mix(head.color, ivory, 0.49),
      { parent: leg.name },
      6,
      3,
    );
  }
  chamfer(body, 0.244);
  chamfer(head, 0.199);
}

function costume(id, { pieces, get, put, box, cut, oval }) {
  const torso = get('TORSO_VISUAL') || get('BODY') || get('TORSO');
  const belt = get('CINTURON') || get('BELT') || get('BELT_WRAP');
  if (id === 'chicken_cm') {
    // The bird profile animates TAIL. Make the existing feathers follow it.
    put('TAIL', { type: 'label', params: {} }, [0, 1.4, 0.8], ivory, { parent: 'BODY' });
    get('TAIL_BASE').parent = get('TAIL_FEATHER').parent = 'TAIL';
    for (const s of pair) {
      const eye = get('EYE_' + sidename(s));
      eye.position[2] = -1.05;
      oval('TAIL_PLUME_' + s, [0.14, 0.335, 0.095], [0.249 * s, 1.726, 1.014], '#ffdda3', {
        parent: 'TAIL',
        rotation: [0.349, 0, -0.437 * s],
      });
    }
  }
  if (id === 'mocap_human') {
    for (const p of pieces)
      if (p.geometry.type === 'capsule') {
        p.geometry.params.radialSegments = 6;
        p.geometry.params.capSegments = 2;
      }
  }
  if (id === 'hero') {
    const cape = get('CAPA');
    cape.position[2] = 0.775;
    cape.rotation[0] = -0.213;
    cape.geometry.params.depth = 0.208;
    cut('CHEST_INLAY', [0.551, 0.551, 0.096], [0, 2.964, -0.692], warm, {
      parent: 'TORSO_VISUAL',
      rotation: [0, 0, Math.PI / 4],
    });
    cut('INLAY_STONE', [0.303, 0.303, 0.053], [0, 2.964, -0.751], '#37d3d5', { parent: 'CHEST_INLAY' });
  }
  if (torso?.geometry.type === 'cube' && torso.geometry.params.width > 0.64) {
    const [x, y, z] = torso.position;
    const { width: w, height: h, depth: d } = torso.geometry.params;
    const sign = id === 'knight_horse' ? 1 : -1;
    const material = /sage|archer|merchant|villager/.test(id) ? '#784832' : ink;
    const attachment = { parent: torso.name };
    cut('COLLAR_TRIM', [w * 1.04, h * 0.079, d * 1.055], [x, y + h * 0.431, z], material, attachment);
    for (const s of pair)
      box(
        'TUNIC_TRIM_' + s,
        [0.071, h * 0.778, 0.047],
        [x + s * w * 0.343, y, z + sign * d * 0.503],
        mix(torso.color, ivory, 0.41),
        attachment,
      );
    if (!belt) cut('SASH', [w * 1.041, h * 0.103, d * 1.064], [x, y - h * 0.324, z], material, attachment);
    if (/hero|archer|sage|villager|mage|merchant|ranger|guard|knight|bomber|princess/.test(id)) {
      cut('CLASP', [0.245, 0.248, 0.097], [x, y + h * 0.379, z + sign * (d * 0.5 + 0.066)], warm, {
        ...attachment,
        rotation: [0, 0, 0.785],
      });
    }
  }
  if (belt && !get('HEBILLA') && !get('BELT_BUCKLE')) {
    const [x, y, z] = belt.position;
    const d = belt.geometry.params.depth || belt.geometry.params.depthBottom;
    if (d) cut('BUCKLE', [0.344, 0.242, 0.11], [x, y, z - d * 0.5], warm, { parent: belt.name });
  }
  for (const p of pieces) {
    if (
      /^(HEAD|TORSO_VISUAL|TORSO|BODY|PELO|HELMET|HAT|HAIR_CAP|LEFT_FOOT|RIGHT_FOOT|SHOE_[LR]|ARMADURA_PECHO|PACK|CART_BODY|CART_BOX|TABARDO|PAULDRON_[LR]|BOOT_[LR])$/.test(
        p.name,
      )
    )
      chamfer(p, p.name === 'HEAD' ? 0.099 : 0.152);
  }
  if (id === 'knight_horse') {
    const [x, y, z] = get('HORSE_HEAD').position;
    for (const s of pair) {
      oval('HORSE_EAR_' + s, [0.162, 0.394, 0.174], [x + s * 0.401, y + 0.761, z - 0.364], wood, {
        parent: 'HORSE_HEAD',
      });
      oval('HORSE_EYE_' + s, [0.138, 0.102, 0.136], [x + s * 0.505, y + 0.223, z + 0.264], ink, {
        parent: 'HORSE_HEAD',
      });
    }
    cut('BRIDLE', [1.126, 0.15, 1.646], [x, y - 0.275, z], warm, { parent: 'HORSE_HEAD' });
    cut('VISOR', [1.288, 0.336, 0.191], [0, 6.204, 0.594], ink, { parent: 'HEAD' });
    chamfer(get('HORSE_BODY'));
    chamfer(get('HORSE_HEAD'));
  }
  if (id === 'old-sage') get('FACE_DECAL').position[2] = -1.024;
  if (id === 'n64_simple_villager_cm' || id === 'psx_slim_guard_cm') {
    const decal = get('FACE_DECAL');
    decal.texture = expression(id);
    decal.geometry.params = { width: 0.868, height: 0.72 };
    decal.position[2] = 0.615;
  }
  if (id === 'psx_mecha_unit_cm') {
    for (const s of pair)
      for (let i = 0; i < 3; i++)
        box('VENT_' + s + '_' + i, [0.19, 0.043, 0.046], [s * 0.504, 3.54 + 0.104 * i, -0.445], '#e8be64', {
          parent: 'CHEST',
        });
    get('VISOR_SLAB').color = '#65eee7';
  }
  if (id === 'psx_black_mage_cm') {
    get('HEAD').color = '#22243d';
    delete get('HEAD').faceColors;
    for (const s of pair)
      oval('GOLD_EYE_' + s, [0.073, 0.138, 0.043], [s * 0.189, 5.093, -0.441], '#ffc357', {
        parent: 'HEAD',
        materialType: 'Basic',
      });
  }
  if (id === 'n64_fenix_chick_cm') {
    oval('RUFF', [0.284, 0.309, 0.331], [0, 1.718, -0.283], '#ee7331', { parent: 'BODY' });
    for (const s of pair) {
      const side = sidename(s);
      const leg = get('LEG_' + side);
      leg.geometry.params.height = 0.764;
      leg.position[1] = 0.452;
      const wingTip = get('WING_' + side + '_TIP');
      wingTip.position[1] = 1.361;
      wingTip.position[0] = Math.sign(get('WING_' + side).position[0]) * 1.048;
      wingTip.pivot = wingTip.position;
      oval('PUPIL_' + s, [0.063, 0.099, 0.058], [s * 0.199, 2.082, -0.664], ink, { parent: 'HEAD' });
      oval('SHINE_' + s, [0.021, 0.026, 0.018], [s * 0.199, 2.115, -0.708], ivory, { parent: 'HEAD' }, 5, 3);
    }
  }
}

export function characters(id, k, template) {
  if (template.assetRole === 'mold' || id.includes('_mold_')) {
    // Stock mannequins double as Avatar Forge construction geometry. Keep
    // dimensions and part counts identical for generated faces and outfits.
    for (const p of k.pieces) if (/BOOT|FOOT|HAND|PAULDRON/.test(p.name)) chamfer(p, 0.119);
    return;
  }
  // The moving jaw and noses augment the decal. They need to be visible so
  // their motion has a node to bind to in both the editor and exported GLB.
  if (['dog', 'mouse', 'rat'].includes(id)) template.faceMode = 'hybrid';
  // The moving jaw and noses augment the decal. They need to be visible so
  // their motion has a node to bind to in both the editor and exported GLB.
  if (['dog', 'mouse', 'rat'].includes(id)) template.faceMode = 'hybrid';
  if (['cat', 'dog', 'mouse', 'rat', 'squirrel'].includes(id)) return companion(id, k);
  if (id.startsWith('n64_') && /_reference_cm|_voxel_test_cm/.test(id) && !id.includes('goemon'))
    return mascot(id, k);
  costume(id, k);
}

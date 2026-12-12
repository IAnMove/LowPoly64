import { pair, TAU, ivory, warm } from './kit.js';

// A burst starts at zero area. Give the resting model a representative pose.
// The original tracks still play from their authored first frame.
function pose(template, get) {
  const clip = template.animations?.[0];
  if (!clip || clip.loop) return;
  const time = 0.41 * clip.duration;
  for (const { target, property, keyframes } of clip.tracks) {
    const p = get(target);
    if (!p || !['scale', 'position'].includes(property)) continue;
    const i = keyframes.findIndex((f) => f.time >= time);
    if (i < 1) continue;
    const a = keyframes[i - 1],
      b = keyframes[i];
    if (!Array.isArray(a.value) || b.time === a.time) continue;
    p[property] = a.value.map((x, j) => x + ((b.value[j] - x) * (time - a.time)) / (b.time - a.time));
  }
}

export function effects(id, { get, pieces, box, oval, wheel, drum, rail }, template) {
  pose(template, get);
  const cyan = '#6fe3ff',
    snow = '#d8fbff',
    fire = '#ff8131';
  const horizontal = { rotation: [Math.PI / 2, 0, 0] };
  for (const p of pieces) {
    if (/RING|FLAME|BOLT|SPARK|FLASH|CORE|STREAK/.test(p.name)) p.materialType = 'Basic';
  }
  if (id === 'lightning_strike') {
    get('GLOW').opacity = 0.012;
    const points = [
      [0.34, 3.54, 0],
      [-0.35, 2.01, 0],
      [0.36, 2.14, 0],
      [-0.18, 0.153, 0],
    ];
    ['BOLT_TOP', 'BOLT_MID', 'BOLT_LOW'].forEach((n, i) =>
      rail(n, points[i], points[i + 1], 0.204, warm, { materialType: 'Basic' }),
    );
    for (const s of pair)
      rail('FORK_' + s, [0, 2, s * 0.06], [s * 0.89, 1.44, 0.2], 0.067, snow, { parent: 'GLOW' });
  }
  if (id === 'snow_flurry')
    for (const p of pieces.slice(0, 4)) {
      if (!p.name.startsWith('FLAKE')) continue;
      for (let i = 0; i < 3; i++)
        box(p.name + '_RAY_' + i, [0.38, 0.059, 0.06], p.position, snow, {
          rotation: [0, 0, (i * Math.PI) / 3],
          parent: p.name,
        });
    }
  if (['smoke_puff', 'dust_trail', 'ghost_trail', 'poison_cloud', 'bubble_burst'].includes(id)) {
    const cloud = pieces.filter((p) => p.geometry.type === 'sphere').slice(0, 3);
    const color = id === 'poison_cloud' ? '#bddc56' : id === 'dust_trail' ? '#dca367' : snow;
    for (const p of cloud) {
      const [x, y, z] = p.position,
        r = p.geometry.params.radius;
      for (const s of pair) {
        const bubble = id === 'bubble_burst';
        const radius = (bubble ? 0.175 : 0.36) * r;
        oval(
          p.name + '_WISP_' + s,
          [radius, radius * (bubble ? 0.47 : 1.04), radius],
          [x + r * s * 0.469, y + r * (s < 0 ? 0.633 : 0.459), z + r * (bubble ? 0.659 : 0.5)],
          color,
          { parent: p.name, opacity: bubble ? 0.92 : 0.457 },
          5,
          3,
        );
      }
    }
  }
  if (
    ['teleport_column', 'healing_aura', 'sparkle_ring', 'magic_shield', 'shockwave', 'energy_orb'].includes(
      id,
    )
  ) {
    const p = pieces.find((p) => p.geometry.type === 'torus');
    const [x, y, z] = p.position;
    const r = p.geometry.params.radius;
    const color = id === 'healing_aura' ? '#94ffbc' : id === 'sparkle_ring' ? warm : cyan;
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      // Children follow the ring's local XY plane, including spin and scale.
      box(
        'SIGIL_' + i,
        [0.092, 0.193, 0.08],
        [x + Math.sin(a) * r, y + Math.cos(a) * r, z],
        i % 2 ? color : ivory,
        { parent: p.name, rotation: [0, 0, -a], materialType: 'Basic' },
      );
    }
    if (id === 'healing_aura')
      for (const s of pair)
        box('PLUS_' + s, s < 0 ? [0.482, 0.143, 0.1] : [0.143, 0.482, 0.1], [0, 0.981, 0.18], snow, {
          parent: 'GLOW',
        });
    if (id === 'teleport_column')
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        box(
          'BEAM_' + i,
          [0.052, 1.124 + i * 0.17, 0.054],
          [0.562 * Math.sin(a), 1.376, 0.562 * Math.cos(a)],
          snow,
          { parent: 'COLUMN', opacity: 0.68 },
        );
      }
  }
  if (id === 'slash_arc') {
    for (const s of pair)
      wheel('AFTERIMAGE_' + s, 0.886, 0.033, [0, 1, 0.143 * s], cyan, { parent: 'ARC', opacity: 0.61 });
  }
  if (
    ['lava_geyser', 'fire_blast', 'explosion_burst', 'water_splash', 'ice_shard_burst', 'hit_flash'].includes(
      id,
    )
  ) {
    const cool = /ice|water/.test(id);
    const anchor = get('FLAME_OUTER') || get('PLUME') || get('MIST') || get('RING') || get('FLASH');
    const [x, y, z] = anchor.position;
    const flat = anchor.geometry.type === 'torus';
    const flash = id === 'hit_flash';
    const base = flat ? 0.39 : flash ? 0.62 : 0.487;
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7;
      const r = base * (1 + 0.118 * (i % 3));
      const h = flat ? 0.23 + (i % 3) * 0.116 : flash ? 0.32 : 0.563 + (i % 3) * 0.255;
      const at = flat
        ? [x + Math.sin(a) * r, y + Math.cos(a) * r, z - h / 2]
        : flash
          ? [x + Math.sin(a) * r, y + Math.cos(a) * r, z]
          : [x + r * Math.sin(a), y - 0.086, z + r * Math.cos(a)];
      const rotation = flat
        ? [-1.16, 0.13, a]
        : flash
          ? [0, 0, -a]
          : [0.48 * Math.cos(a), 0, -0.48 * Math.sin(a)];
      const color = cool ? (i % 2 ? cyan : snow) : flash ? ivory : i % 2 ? fire : warm;
      drum(
        'RAY_' + i,
        0.009,
        flat ? 0.067 : 0.146,
        h,
        at,
        color,
        { parent: anchor.name, rotation, materialType: 'Basic' },
        5,
      );
    }
    if (cool && !flat)
      wheel('FROST', 0.68, 0.04, [0, 0.246, 0], cyan, { ...horizontal, parent: anchor.name });
  }
}

// Only a restricted basename and numeric distances enter a Godot resource.
// No user-supplied paths, labels, workshop text or script bodies are evaluated.
import { crc32 } from './rgb-png.js';

export function godotId(name, recipeBytes) {
  const hint = String(name ?? '').normalize('NFD').toLowerCase()
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_')
    .slice(0, 30).replace(/^_+|_+$/g, '') || 'model';
  return 'rv_' + hint + '_' + crc32(recipeBytes).toString(16).padStart(8, '0');
}

export function godotScene(id, scale, nested = false) {
  if (!/^[a-z][a-z0-9_]{0,47}$/.test(id) || !Number.isFinite(scale) || scale <= 0)
    throw Error('Invalid Godot asset name or size.');
  // Relative resources let the whole folder move together inside a project.
  const base = (nested ? id + '/' : '') + id;
  return [
    '[gd_scene load_steps=5 format=3]', '',
    '[ext_resource type="Script" path="game_asset.gd" id="1"]',
    ...[0,1,2].map(n => '[ext_resource type="PackedScene" path="' + base + '_LOD' + n + '.glb" id="' + (n+2) + '"]'),
    '',
    '[node name="' + id + '" type="Node3D"]',
    'script = ExtResource("1")',
    'middle_model = ExtResource("3")',
    'far_model = ExtResource("4")',
    'middle_distance = ' + (scale * 3.2).toFixed(3),
    'far_distance = ' + (scale * 6).toFixed(3), '',
    '[node name="LOD0" parent="." instance=ExtResource("2")]', '',
  ].join('\n');
}

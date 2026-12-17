import { stageWorldField } from '../retro/world-spec.js';
// Shared by the browser, MCP and scene-file validation.
const number = (minimum, maximum) => ({ type: 'number', minimum, maximum });
const vector = (n, low, high, description) => ({
  type: 'array', minItems: n, maxItems: n, items: number(low, high), description,
});
const record = (properties, required = []) => ({ type: 'object', additionalProperties: false, properties, required });
const color = { type: 'string', pattern: '^#(?:[a-fA-F0-9]{3}|[a-fA-F0-9]{6})$' };
const position = vector(3, -1000, 1000, 'World XYZ, Y up, +Z towards the viewer.');
export const texture = {
  type: 'string', maxLength: 164,
  pattern: '^(?:facade|tower|shop|road|glass|brick|concrete|metal|wood|tile|glow|none|neon:[^<>\\x00-\\x1f]{1,16}|svg:M[MLHVQCZ0-9., +\\-]{3,159})$',
  description: 'PSX pixel map, tinted by color. One tall box = facade or tower. Thin boxes: shop, neon:HOTEL, svg:M16 1L31 30H1Z (32x32 filled path). Flat road runs along Z, wet with lanes. none removes.',
};
const stylePattern = new RegExp(texture.pattern, 'u');
const pathArity = { M:2, L:2, H:1, V:1, Q:4, C:6, Z:0 };
export function validTexture(style) {
  if (typeof style !== 'string' || style.length>texture.maxLength || !stylePattern.test(style)) return false;
  if (style.startsWith('neon:')) return style.slice(5).trim().length>0;
  if (!style.startsWith('svg:')) return true;
  // Invalid Path2D data can silently create a blank sign. Check absolute commands,
  // arity and bounded coordinates before scheduling a scene or committing a map.
  let edges=0;
  for (const [,command,params] of style.slice(4).matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)) {
    const arity=pathArity[command];
    if (!arity) {
      if (params.trim()) return false;
      continue;
    }
    if (/(^|,)\s*,|,\s*$/.test(params)) return false;
    const values=params.trim().split(/[\s,]+/);
    if (!params.trim() || values.length%arity || values.some(n=>!Number.isFinite(+n) || Math.abs(+n)>128)) return false;
    edges+=values.length/arity-(command==='M'?1:0);
  }
  return edges>=2;
}
export const surface = {
  texture,
  material: { type: 'string', enum: ['Lambert', 'Basic', 'Phong', 'Standard'],
    description: 'Lambert for matte lit surfaces, Basic for unlit color, Phong for highlights, Standard for metal.' },
  opacity: number(0, 1),
  roughness: number(0, 1),
  metalness: number(0, 1),
};
export const finishes = { type: 'array', minItems: 1, maxItems: 240,
  items: record(surface), description: 'Optional material per mesh in preview order, including copies.' };

export const sceneSchemas = {
  set_camera: record({
    position, target: { ...position, description: 'Look at this world point.' },
    fov: { ...number(15, 100), description: 'Vertical field of view in degrees.' },
  }, ['position', 'target']),
  set_lighting: {
    ...record({
      world: stageWorldField,
      sky: { ...color, description: 'Sky at the top of the frame.' },
      horizon: { ...color, description: 'Lower sky and distance fog color.' },
      ambient: color, ambient_intensity: number(0, 5),
      bounce: { ...number(0, 4), description: 'Soft hemisphere fill for dark faces, e.g. 1.2.' },
      studio: { type:'boolean', description:'Studio backdrop, rim light and contact shadows on an invisible floor.' },
      contact: { ...number(0, 1), description: 'Soft contact shadow strength on terrain or visible floor. Try 0.65.' },
      finish: { type: 'string', enum: ['natural', 'cartridge', 'arcade'], description: 'Stylize lit materials. Cartridge softens dark facets, arcade adds stepped shading and a rim.' },
      sun: color, sun_intensity: number(0, 8),
      sun_position: { ...position, description: 'Direction from the origin to the distant key light.' },
      points: { type: 'array', maxItems: 8, description: 'Replace local lights. Empty array clears them.',
        items: record({ at: position, color,
          halo: number(0.001, 50),
          intensity: { ...number(0, 5000), description: 'Candela, inverse square falloff. 20 lights a few scene units.' },
          range: { ...number(0.1, 500), description: 'Cutoff distance in scene units.' },
        }, ['at', 'color', 'intensity', 'range']) },
      fog: { anyOf: [vector(2, 0, 3000, 'Near, far distances. Far must exceed near.'), { const: false, type: 'boolean' }] },
      guides: { type: 'boolean', description: 'Show editor grid, axes and floor. Defaults to hidden with scene lighting.' },
      reset: { type: 'boolean', description: 'Restore editor lighting before applying other fields.' },
    }), minProperties: 1,
  },
  add_terrain: record({
    name: { type: 'string', minLength: 1, maxLength: 80, pattern: '\\S' },
    size: vector(2, 1, 500, 'Full X width and Z depth.'),
    at: { ...position, description: 'Center of the level clearing, default [0,0,0].' },
    style: { type: 'string', enum: ['hills', 'valley', 'island', 'plain'] },
    height: { ...number(0, 100), description: 'Maximum relief from the clearing. Island edges drop below center.' },
    flat_radius: { ...number(0, 350), description: 'Keep a flat central disk for placing objects.' },
    color: { ...color, description: 'Main ground color.' },
    edge_color: { ...color, description: 'Blend toward this color at the edges.' },
    segments: { type: 'integer', minimum: 4, maximum: 40, description: 'Grid cells along each axis. Default 22.' },
    seed: { type: 'integer', minimum: 0, maximum: 2147483647 },
  }, ['name','size','color']),
};

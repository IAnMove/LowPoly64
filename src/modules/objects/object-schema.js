import { DETAILS } from './surface-detail.js';
import { gameLooks, classicLooks } from '../shared/game-art.js';
import { styleIDs } from './object-styles.js';
import { COMPONENTS } from './object-components.js';
import { MARKS } from './front-art.js';
import { PRINT_PATTERNS } from './print-art.js';

// One closed contract for pasted recipes, MCP, local models and strict providers.
const record = (properties, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
const vector = (minimum, maximum) => ({
  type: 'array',
  minItems: 3,
  maxItems: 3,
  items: { type: 'number', minimum, maximum },
});
const hex = { type: 'string', pattern: '^#(?:[a-fA-F0-9]{3}|[a-fA-F0-9]{6})$' };
const partName = { type: 'string', minLength: 1, maxLength: 48, pattern: '^[a-zA-Z0-9_-]+$' };
export const DEFAULT_PALETTE = Object.freeze({
  body: '#268984',
  shadow: '#192639',
  trim: '#ffdfa8',
  accent: '#eb653d',
  light: '#fff3ce',
});
export const SHAPES = [
  'box',
  'bevel',
  'taper',
  'wedge',
  'pyramid',
  'cylinder',
  'hex',
  'cone',
  'sphere',
  'ring',
  'hoop',
  'lathe',
];
export const FINISHES = ['plain',...classicLooks,'ps2',...gameLooks,'story','worn'];
export const SURFACES = ['plain','paint','cloth','leather','fur','skin','metal','glass','wood','stone','rubber','leaf','light','eye','paper'];
export const MAX_CYCLES = 8;
export const MAX_FOLLOWERS = 7;
export const MAX_PARTS = 96;
export const MAX_PIECES = 240;
export const MAX_TRIANGLES = 32768;
export const MAX_MODULES = 16;
export const MAX_DEPTH = 6;
export const copyCount = (p) => (p?.repeat?.count ?? p?.radial?.count ?? 1) * (p?.repeat?.rows ?? 1) *
  (p?.mirror==='xz' ? 4 : p?.mirror ? 2 : 1);
export const EXAMPLE_IDS = [
  'stool',
  'lantern',
  'radio',
  'camper',
  'fan',
  'arcade',
  'bonsai',
  'toucan',
  'seaplane',
  'guitar',
  'camera',
];
export const FACES = ['top', 'bottom', 'left', 'right', 'front', 'back'];
export const FORM_SHAPES = ['extrude', 'loft', 'solid'];
const anchor = record(
  {
    to: partName,
    face: { type: 'string', enum: FACES },
    pin: { ...partName, description: 'Optional named component child, e.g. hub of a wheel.' },
    gap: { type: 'number', minimum: 0, maximum: 100, description: 'Intentional clearance along the face normal.' },
    align: {
      ...vector(-1, 1),
      minItems: 2,
      maxItems: 2,
      description: 'Edges -1 to 1, center 0. XY front/back, XZ top/bottom, ZY sides.',
    },
    copy: {
      type: 'integer',
      minimum: 1,
      maximum: MAX_PIECES,
      description: '1-based copy. Default all copies together.',
    },
    surface: {
      type: 'boolean',
      description: 'Hit the actual target mesh at this point, including slopes. Default false.',
    },
  },
  ['to', 'face'],
);
// Center and local ends are connector targets only. Ordinary mounts and
// motion pivots still require one of the six axis-aligned faces.
export const LINK_POINTS = ['center','base','tip'];
const endpoint = { anyOf: [vector(-500, 500), { $ref: '#/$defs/anchor' }] };
const contour = {
  type: 'array',
  minItems: 3,
  maxItems: 48,
  items: { ...vector(-500, 500), minItems: 2, maxItems: 2 },
};
// Inline the grammar once per tool. Local references keep the shared fields
// out of every alternative in both root parts and user-defined modules.
const definitions = {
  anchor: {
    ...anchor,
    properties:{...anchor.properties, face:{type:'string',enum:[...FACES,...LINK_POINTS]}},
  },
  mount: {
    ...anchor,
    properties: {
      ...anchor.properties,
      tip: { type:'boolean', description:'Mount the center at a single parent mesh local top or bottom, even after rotation.' },
      pad: { type:'string',enum:['disc','tile'],description:'With surface, measure contact across a round or rectangular mounting area.' },
      center: { type:'boolean', description:'Place the center on the support. Align uses the full parent extent, independent of child size.' },
      self: { type: 'string', enum: FACES, description: 'Local face of the new part to turn toward the support.' },
    },
  },
  endpoint,
  contour,
  color: { anyOf: [hex, { type: 'string', enum: Object.keys(DEFAULT_PALETTE) }] },
  repeat: record({ count: { type: 'integer', minimum: 2, maximum: 32 }, step: vector(-100, 100),
    rows: {type:'integer', minimum:2, maximum:32}, rowStep:vector(-100,100),
    centered: {type:'boolean', description:'Center the array on at instead of starting there.'} }, [
    'count',
    'step',
  ]),
  radial: record(
    {
      count: { type: 'integer', minimum: 2, maximum: 32 },
      axis: { type: 'string', enum: ['x', 'y', 'z'] },
      pivot: partName,
    },
    ['count', 'axis'],
  ),
};
const color = { $ref: '#/$defs/color' };
const material = {type:'string',enum:SURFACES,description:'Optional hint for the local painted finish.'};
const detail = record({
  pattern: {type:'string',enum:DETAILS},
  count: {type:'integer',minimum:1,maximum:24},
  ink: hex,
},['pattern']);
const copies = {
  name: partName, material, detail,
  mirror: {
    type: 'string',
    enum: ['x', 'z', 'xz'],
    description: 'Add reflected copies across the indicated zero planes.',
  },
  mirrorAbout: { ...partName, description: 'Center reflection planes on this earlier sibling instead of zero.' },
  repeat: { $ref: '#/$defs/repeat' },
  radial: { $ref: '#/$defs/radial' },
};
const placement = {
  ...copies,
  size: { ...vector(0.01, 100), description: 'Full width, height, depth before rotation. Optional for use.' },
  at: { ...vector(-500, 500), description: 'Center XYZ, or offset from an attachment. Default [0,0,0].' },
  rotation: { ...vector(-360, 360), description: 'XYZ degrees.' },
  attach: { $ref: '#/$defs/mount' },
};
const print = record({
  pattern: {type:'string',enum:PRINT_PATTERNS},
  face: {type:'string',enum:[...FACES,'sides','all']},
  text: {type:'string',maxLength:20,pattern:'^[a-zA-Z0-9À-ÿА-Яа-яЁё .:+!?&_-]+$'},
  ink:hex, accent:hex, seed:{type:'integer',minimum:0,maximum:65535},
  rows:{type:'array',minItems:2,maxItems:32,items:{type:'string',pattern:'^[0-9a-fA-F]{2,32}$'}},
  colors:{type:'array',minItems:2,maxItems:16,items:hex},
},['pattern']);
const marks={
  type:'array',minItems:1,maxItems:12,
  items:record({op:{type:'string',enum:MARKS},color:hex,
    points:{type:'array',minItems:2,maxItems:25,items:{type:'number',minimum:-1,maximum:2}},
  },['op','color','points']),
  description:'Paint on local +Z in normalized XY. Oval [x,y,w,h], ink [width,x,y,x,y,...], eyes [spread,y,w,h,tilt], mouth [y,w,bend,opening].',
};
const primitive = record(
  {
    ...placement,
    shape: { type: 'string', enum: SHAPES },
    color, print, marks,
    colors:{type:'array',minItems:2,maxItems:16,items:color,description:'Cycle colors across repeats before mirroring.'},
    chamfer:{type:'number',minimum:0.001,maximum:0.49,description:'Bevel only. Fraction of the shortest dimension.'},
    capTop: { type:'boolean', description:'Lathe only. Close the upper rim with a flat face.' },
    capBottom: { type:'boolean', description:'Lathe only. Close the lower rim with a flat face.' },
    profile: {
      type: 'array',
      minItems: 3,
      maxItems: 12,
      items: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number', minimum: 0, maximum: 1 } },
      description: 'Lathe only. Normalized [radius,height] pairs from bottom to top.',
    },
  },
  ['name', 'shape', 'size'],
);
const style = { type: 'string', enum: styleIDs, description: 'Color family. Explicit palette slots take precedence.' };
const instance = record(
  {
    ...placement,
    use: {
      ...partName,
      description:
        'Built-in component or local module name. Reuse its original dimensions if size is omitted.',
    },
    style,
    palette: record(Object.fromEntries(Object.keys(DEFAULT_PALETTE).map((key) => [key, color]))),
  },
  ['name', 'use'],
);
const span = record(
  {
    ...copies,
    shape: { type: 'string', enum: ['beam', 'rod'] },
    from: { $ref: '#/$defs/endpoint' },
    to: { $ref: '#/$defs/endpoint' },
    width: {
      type: 'number',
      minimum: 0.01,
      maximum: 100,
      description: 'Square beam width or round rod diameter.',
    },
    endWidth: {type:'number',minimum:.01,maximum:100,description:'Optional second diameter for a rounded, tapered rod.'},
    color,
  },
  ['name', 'shape', 'from', 'to', 'width'],
);
const curve = record(
  {
    ...copies,
    attach: placement.attach,
    at: {...placement.at,description:'Offset from a mount, or translation of all path coordinates.'},
    shape: { type: 'string', enum: ['sweep'] },
    color,
    path: {
      type: 'array',
      minItems: 2,
      maxItems: 16,
      description: 'Closed six-sided tube passing through [x,y,z,diameter] sections. Diameter 0.01..100.',
      items: {
        type: 'array',
        minItems: 4,
        maxItems: 4,
        items: { type: 'number', minimum: -500, maximum: 500 },
      },
    },
  },
  ['name', 'shape', 'path'],
);
// Brushes share the ordinary editable path. Keep the cross-section profile
// separate so a translation can never change its depth.
const brushCurve = record({
  ...curve.properties,
  marks,
  brush: record({
    depths: { type:'array', minItems:2, maxItems:16, items:{type:'number',minimum:.01,maximum:100} },
    plane: { type:'string', enum:['xy','xz','yz'] },
  }),
}, curve.required);
const tube = record({
  ...curve.properties,
  shape: { type:'string', enum:['tube'] },
  wall: { type:'number', minimum:0.001, maximum:10, description:'Hollow sweep wall, less than the smallest radius.' },
}, ['name','shape','path','wall']);
const extrude = record(
  {
    ...placement,
    shape: { type: 'string', enum: ['extrude'] },
    marks,
    color,
    outline: { $ref: '#/$defs/contour' },
    holes: {
      type: 'array',
      maxItems: 4,
      items: { $ref: '#/$defs/contour' },
      description: 'Interior XY contours in outline coordinates.',
    },
  },
  ['name', 'shape', 'size', 'outline'],
);
const loft = record(
  {
    ...placement,
    shape: { type: 'string', enum: ['loft'] },
    boxiness: {type:'number',minimum:0,maximum:1,description:'Cross-section from elliptical (0) to gently squared (1).'},
    marks,
    color,
    sections: {
      type: 'array',
      minItems: 2,
      maxItems: 8,
      items: { ...vector(-1, 1), maxItems: 5 },
      description:
        '[height,width,depth] or [height,width,depth,dx,dz]. Width and depth positive. Heights strictly 0 to 1.',
    },
  },
  ['name', 'shape', 'size', 'sections'],
);
const solid = record(
  {
    ...placement,
    shape: { type: 'string', enum: ['solid'] },
    marks,
    color,
    ops: {
      type: 'array',
      minItems: 1,
      maxItems: 8,
      items: record(
        {
          op: { type: 'string', enum: ['cut', 'add', 'intersect'] },
          size: vector(0.01, 100),
          at: vector(-100, 100),
        },
        ['op', 'size', 'at'],
      ),
    },
  },
  ['name', 'shape', 'size', 'ops'],
);
const band = record(
  {
    name: partName, material, detail,
    shape: { type: 'string', enum: ['band'] },
    on: { ...partName, description: 'Earlier one-mesh body, including copies. Follows each actual local Y section.' },
    range: { ...vector(0, 1), minItems: 2, maxItems: 2, description: 'Fractional heights, from bottom to top.' },
    thickness: { type: 'number', minimum: 0.0001, maximum: 2 },
    color,
  },
  ['name', 'shape', 'on', 'range'],
);
const stroke = record(
  {
    ...copies,
    shape: { type:'string', enum:['stroke'] },
    on: { ...partName, description:'Project onto the visible +Z surface of an earlier part.' },
    width: { type:'number', minimum:0.01, maximum:100, description:'Line diameter in metres.' },
    points: {
      type:'array', minItems:2, maxItems:12,
      items:{ ...vector(-1,1), minItems:2, maxItems:2 },
      description:'Normalized [x,y] pairs on the front of the parent. The center is [0,0].',
    },
    color,
  },
  ['name','shape','on','width','points'],
);
const drive = {
  cycles: { type:'integer', minimum:1, maximum:MAX_CYCLES, description:'Full cycles during the shared clip.' },
  target: { ...partName, description: 'Root part or module to move as one rigid assembly.' },
  pivot: { ...partName, description: 'Optional root part defining the center of rotation.' },
  pivotFace: { type:'string',enum:FACES,description:'Hinge, swing or spin about this face center. Local for one mesh, assembly bounds for groups.' },
  independent: { type: 'boolean', description: 'Rotate each copy around its own center. Omit pivot.' },
  kind: { type: 'string', enum: ['spin', 'swing', 'lift', 'hinge', 'orbit'] },
  axis: { type: 'string', enum: ['x', 'y', 'z'] },
  amount: {
    type: 'number',
    minimum: -360,
    maximum: 360,
    description: 'Swing or hinge degrees, lift distance, or negative for reverse spin.',
  },
};
const partVariants = (sweep, line, contour=extrude) => ({ anyOf: [primitive, instance, span, sweep, contour, loft, solid, band, tube, line] });
const $defs = { ...definitions, part: partVariants(curve, stroke) };
const tracedStroke = record({
  ...stroke.properties,
  marks,
  trace: { type:'boolean', description:'Round the ends and project on the first instance before reflecting.' },
}, stroke.required);
const inflated = record({
  ...extrude.properties,
  inflate:{type:'boolean',description:'Dome both caps from the declared perimeter and any holes.'},
}, extrude.required);
const drawingDefs = {
  ...definitions,
  mount: record({
    ...definitions.mount.properties,
    nearest: { type:'boolean', description:'If a surface ray misses, hug the closest visible edge.' },
  }, definitions.mount.required),
  part: partVariants(brushCurve, tracedStroke, inflated),
};
const parts = { type: 'array', minItems: 1, maxItems: MAX_PARTS, items: { $ref: '#/$defs/part' } };

const fields = {
  style,
  finish: {type:'string',enum:FINISHES,description:'Optional local material pass. Native prints take priority.'},
  format: { type: 'string', enum: ['retrovisor-object'] },
  version: { type: 'integer', enum: [1] },
  origin: { ...vector(-1000, 1000), description: 'Fixed base center in author coordinates. Omit for automatic grounding.' },
  name: { type: 'string', minLength: 1, maxLength: 80, pattern: '\\S' },
  palette: record(Object.fromEntries(Object.keys(DEFAULT_PALETTE).map((key) => [key, hex]))),
  motion: record(
    {
      ...drive,
      seconds: { type: 'number', minimum: 0.25, maximum: 60 },
      followers: {
        type: 'array',
        minItems: 1,
        maxItems: MAX_FOLLOWERS,
        items: record(drive,['target','kind']),
      },
    },
    ['target', 'kind'],
  ),
  parts,
  modules: {
    type: 'array',
    maxItems: MAX_MODULES,
    items: record({ name: partName, parts }, ['name', 'parts']),
  },
};
// An editing/rendering hint saved by Workshop. Keep the provider's strict
// nullable recipe contract stable, including its set of required keys.
const paintMode = { type:'string', enum:['palette'], description:'Use explicit materials and mesh-based shading only.' };
export const OBJECT_SCHEMA = { ...record({ ...fields, paintMode }, ['name', 'parts']), $defs: drawingDefs };

const variantByShape = new Map([
  ['beam', 2],
  ['rod', 2],
  ['sweep', 3],
  ['extrude', 4],
  ['loft', 5],
  ['solid', 6],
  ['band', 7],
  ['tube', 8],
  ['stroke', 9],
]);
// Keep diagnostics focused on the branch that the author actually used.
// Both the UI and agent need actionable paths for the next revision.
export function recipeErrors(errors, input) {
  const relevant = errors.filter((error) => {
    if (
      error.instancePath === '/recipe' &&
      error.keyword === 'type' &&
      (typeof input.recipe === 'string' ||
        (input.recipe && typeof input.recipe === 'object' && !Array.isArray(input.recipe)))
    )
      return false;
    const match = error.schemaPath.match(
      /^(?:#|#\/\$defs\/part)\/anyOf\/(\d+)\/(?:properties\/|required|additionalProperties|type)/,
    );
    if (!match) return error.keyword !== 'anyOf';
    const path = error.instancePath.match(/^((?:\/recipe)?(?:\/modules\/\d+)?\/parts\/\d+)/)?.[1];
    const part = path
      ?.slice(1)
      .split('/')
      .reduce((value, k) => value?.[k], input);
    const variant = part?.use !== undefined ? 1 : (variantByShape.get(part?.shape) ?? 0);
    return variant === Number(match[1]);
  });
  const unique = new Map();
  for (const error of relevant.length ? relevant : errors) {
    unique.set(JSON.stringify([error.instancePath, error.keyword, error.params]), error);
    if (unique.size >= 12) break;
  }
  return [...unique.values()];
}
const previewId = { type: 'string', pattern: '^preview_[a-zA-Z0-9_-]{8,80}$' };
export const OBJECT_TOOL_SCHEMAS = {
  get_object_capabilities: record({
    example: { type: 'string', enum: EXAMPLE_IDS, default: 'stool' },
    component: {
      type: 'string',
      enum: Object.keys(COMPONENTS),
      description: 'Return the editable source of one built-in component.',
    },
  }),
  search_templates: record(
    {
      query: { type: 'string', minLength: 1, maxLength: 80, pattern: '\\S' },
      limit: { type: 'integer', minimum: 1, maximum: 20, default: 8 },
    },
    ['query'],
  ),
  preview_object: {
    ...record(
      {
        recipe: {
          anyOf: [
            record(fields),
            {
              type: 'string',
              minLength: 1,
              maxLength: 16000,
              description: 'Workshop statements, one per line. See get_object_capabilities.',
            },
          ],
        },
        base: {
          type: 'string',
          pattern: '^(?:' + EXAMPLE_IDS.join('|') + '|preview_[a-zA-Z0-9_-]{8,80})$',
          description:
            'Prior previewId or example ID. Merge palette and replace or add whole parts or modules by name.',
        },
        remove: { type: 'array', minItems: 1, maxItems: MAX_PARTS, items: partName },
        render: {
          anyOf: [{ type: 'boolean' }, { type: 'string', enum: ['all'] }],
          default: true,
          description: 'true for three views, all adds the back, false for metrics only.',
        },
      },
      ['recipe'],
    ),
    $defs,
  },
  commit_object: record(
    {
      preview_id: previewId,
      position: {
        ...vector(-1000, 1000),
        description: 'Base center in scene. Omit for automatic placement.',
      },
    },
    ['preview_id'],
  ),
};

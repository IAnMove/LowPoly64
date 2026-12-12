import { COMPONENTS } from './object-components.js';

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
export const MAX_PARTS = 96;
export const MAX_PIECES = 240;
export const MAX_MODULES = 16;
export const MAX_DEPTH = 6;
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
  anchor,
  endpoint,
  contour,
  color: { anyOf: [hex, { type: 'string', enum: Object.keys(DEFAULT_PALETTE) }] },
  repeat: record({ count: { type: 'integer', minimum: 2, maximum: 32 }, step: vector(-100, 100) }, [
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
const copies = {
  name: partName,
  mirror: {
    type: 'string',
    enum: ['x', 'z', 'xz'],
    description: 'Add reflected copies across the indicated zero planes.',
  },
  repeat: { $ref: '#/$defs/repeat' },
  radial: { $ref: '#/$defs/radial' },
};
const placement = {
  ...copies,
  size: { ...vector(0.01, 100), description: 'Full width, height, depth before rotation. Optional for use.' },
  at: { ...vector(-500, 500), description: 'Center XYZ, or offset from an attachment. Default [0,0,0].' },
  rotation: { ...vector(-360, 360), description: 'XYZ degrees.' },
  attach: { $ref: '#/$defs/anchor' },
};
const primitive = record(
  {
    ...placement,
    shape: { type: 'string', enum: SHAPES },
    color,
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
const instance = record(
  {
    ...placement,
    use: {
      ...partName,
      description:
        'Built-in component or local module name. Reuse its original dimensions if size is omitted.',
    },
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
    color,
  },
  ['name', 'shape', 'from', 'to', 'width'],
);
const curve = record(
  {
    ...copies,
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
const extrude = record(
  {
    ...placement,
    shape: { type: 'string', enum: ['extrude'] },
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
const drive = {
  target: { ...partName, description: 'Root part or module to move as one rigid assembly.' },
  pivot: { ...partName, description: 'Optional root part defining the center of rotation.' },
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
const $defs = { ...definitions, part: { anyOf: [primitive, instance, span, curve, extrude, loft, solid] } };
const parts = { type: 'array', minItems: 1, maxItems: MAX_PARTS, items: { $ref: '#/$defs/part' } };

const fields = {
  format: { type: 'string', enum: ['retrovisor-object'] },
  version: { type: 'integer', enum: [1] },
  name: { type: 'string', minLength: 1, maxLength: 80, pattern: '\\S' },
  palette: record(Object.fromEntries(Object.keys(DEFAULT_PALETTE).map((key) => [key, hex]))),
  motion: record(
    {
      ...drive,
      seconds: { type: 'number', minimum: 0.25, maximum: 60 },
      followers: {
        type: 'array',
        minItems: 1,
        maxItems: 7,
        items: record(
          {
            ...drive,
            cycles: { type: 'integer', minimum: 1, maximum: 6 },
          },
          ['target', 'kind'],
        ),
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
export const OBJECT_SCHEMA = { ...record(fields, ['name', 'parts']), $defs };

const variantByShape = new Map([
  ['beam', 2],
  ['rod', 2],
  ['sweep', 3],
  ['extrude', 4],
  ['loft', 5],
  ['solid', 6],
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

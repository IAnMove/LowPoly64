import { STYLES } from './object-styles.js';
import {
  DEFAULT_PALETTE,
  SHAPES,
  FORM_SHAPES,
  MAX_PARTS,
  MAX_PIECES,
  MAX_MODULES,
  MAX_DEPTH,
} from './object-schema.js';
import { MODULAR_EXAMPLES } from './modular-examples.js';
import { workshopGuide, workshopSamples } from './workshop.js';
import { SHAPE_EXAMPLES } from './shape-examples.js';
import { COMPONENTS } from './object-components.js';
import { getComponentList } from './object-design.js';

const part = (name, shape, size, at, color, extra) => ({ name, shape, size, at, color, ...extra });
const recipe = (name, palette, parts) => ({ format: 'retrovisor-object', version: 1, name, palette, parts });

export const OBJECT_EXAMPLES = {
  ...SHAPE_EXAMPLES,
  ...MODULAR_EXAMPLES,
  stool: recipe('Miel', { body: '#a85335', trim: '#f5bc68', accent: '#347570' }, [
    part('seat', 'bevel', [1.8, 0.26, 1.48], [0, 1.51, 0], 'trim'),
    part('apron', 'taper', [1.58, 0.26, 1.25], [0, 1.26, 0], 'accent'),
    part('leg', 'box', [0.19, 1.24, 0.19], [0.64, 0.63, 0.46], 'body', {
      mirror: 'xz',
      rotation: [-5, 0, 6],
    }),
    part('footrest', 'box', [1.43, 0.09, 0.1], [0, 0.47, 0.48], 'trim', { mirror: 'z' }),
  ]),
  radio: recipe('Onda 64', { body: '#22928c', shadow: '#192a3e', trim: '#f9d49b', accent: '#fe7045' }, [
    part('case', 'bevel', [3.6, 2.12, 1.12], [0, 1.2, 0], 'body'),
    part('foot', 'box', [0.5, 0.18, 0.78], [1.19, 0.09, 0], 'shadow', { mirror: 'x' }),
    part('face', 'bevel', [3.24, 1.75, 0.12], [0, 1.2, 0.59], 'trim'),
    part('speaker', 'bevel', [1.63, 1.48, 0.08], [-0.64, 1.2, 0.68], 'shadow'),
    part('grille', 'box', [1.47, 0.068, 0.06], [-0.64, 0.62, 0.74], 'body', {
      repeat: { count: 8, step: [0, 0.166, 0] },
    }),
    part('display', 'box', [1.14, 0.47, 0.09], [0.88, 1.64, 0.68], 'shadow'),
    part('tick', 'box', [0.026, 0.12, 0.024], [0.44, 1.74, 0.735], 'light', {
      repeat: { count: 9, step: [0.11, 0, 0] },
    }),
    part('needle', 'box', [0.054, 0.34, 0.06], [1.04, 1.64, 0.75], 'accent'),
    part('dial', 'cylinder', [0.5, 0.17, 0.5], [0.6, 0.94, 0.73], 'shadow', {
      rotation: [90, 0, 0],
      repeat: { count: 2, step: [0.56, 0, 0] },
    }),
    part('knob', 'cylinder', [0.37, 0.12, 0.37], [0.6, 0.94, 0.85], 'accent', {
      rotation: [90, 0, 0],
      repeat: { count: 2, step: [0.56, 0, 0] },
    }),
    part('marker', 'box', [0.045, 0.16, 0.02], [0.64, 1.015, 0.916], 'light', {
      rotation: [0, 0, -28],
      repeat: { count: 2, step: [0.56, 0, 0] },
    }),
    part('handle_post', 'box', [0.17, 0.55, 0.21], [0.93, 2.5, 0], 'shadow', { mirror: 'x' }),
    part('grip', 'bevel', [2.12, 0.25, 0.3], [0, 2.8, 0], 'shadow'),
    part('switch', 'box', [0.27, 0.14, 0.22], [1.34, 2.3, 0.06], 'accent'),
  ]),
  lantern: recipe('Lucero', { body: '#315973', shadow: '#192937', trim: '#e99544', light: '#ffe695' }, [
    part('base', 'lathe', [1.7, 0.56, 1.7], [0, 0.28, 0], 'body', {
      profile: [
        [0, 0],
        [1, 0.03],
        [1, 0.32],
        [0.75, 0.82],
        [0.75, 0.96],
        [0, 1],
      ],
    }),
    part('rim', 'cylinder', [1.51, 0.12, 1.51], [0, 0.56, 0], 'trim'),
    part('globe', 'lathe', [1.24, 1.48, 1.24], [0, 1.32, 0], 'light', {
      profile: [
        [0, 0],
        [0.8, 0.03],
        [1, 0.24],
        [0.78, 0.84],
        [0.74, 0.98],
        [0, 1],
      ],
    }),
    part('strut', 'box', [0.09, 1.56, 0.09], [0.48, 1.32, 0.48], 'shadow', { mirror: 'xz' }),
    part('cap', 'cylinder', [1.56, 0.16, 1.56], [0, 2.1, 0], 'trim'),
    part('hood', 'lathe', [1.68, 0.65, 1.68], [0, 2.48, 0], 'body', {
      profile: [
        [0, 0],
        [1, 0.04],
        [0.97, 0.18],
        [0.49, 0.6],
        [0.49, 0.94],
        [0, 1],
      ],
    }),
    part('finial', 'cylinder', [0.94, 0.13, 0.94], [0, 2.8, 0], 'shadow'),
    part('loop', 'ring', [0.65, 0.71, 0.14], [0, 3.12, 0], 'trim'),
  ]),
};

const moduleExample = {
  name: 'Twin',
  modules: [
    {
      name: 'pod',
      parts: [
        { name: 'body', shape: 'bevel', size: [1, 1, 1] },
        { name: 'lens', use: 'lamp', attach: { to: 'body', face: 'front' } },
      ],
    },
  ],
  parts: [
    { name: 'bar', shape: 'beam', from: [-1, 0, 0], to: [1, 0, 0], width: 0.15, color: 'shadow' },
    { name: 'unit', use: 'pod', at: [0.8, 0, 0], mirror: 'x', palette: { trim: 'accent' } },
  ],
};

export function objectCapabilities(example = 'stool', component) {
  return {
    example: OBJECT_EXAMPLES[example],
    examples: Object.keys(OBJECT_EXAMPLES),
    palette: DEFAULT_PALETTE,
    shapes: SHAPES,
    formShapes: [...FORM_SHAPES, 'band'],
    band: 'A surface stripe costs one row. {name:"stripe",shape:"band",on:"vase",range:[0.5,0.6],color:"accent"} follows each copy of an earlier cone, cylinder, taper, pyramid, sphere, box, bevel, loft or lathe (one mesh per copy). Range is local height from 0 to 1.',
    mounts: 'attach.self turns the named local face toward the support, e.g. wheel attach:{to:"body",face:"right",self:"back"}. gap is deliberate clearance. pin targets a named component child. mirrorAbout centers mirror copies on a sibling.',
    pathShapes: ['beam', 'rod', 'sweep', 'tube'],
    limits: {
      parts: MAX_PARTS,
      expanded: MAX_PIECES,
      modules: MAX_MODULES,
      depth: MAX_DEPTH,
      suggestedTriangles: 800,
    },
    coordinates:
      'Y up, +Z front. at defaults to [0,0,0]. size is full XYZ before rotation in degrees. Layout reports centers and sizes in recipe coordinates before grounding.',
    geometry:
      'Ring and thin hoop lie in XY. Cylinder, hex, cone and lathe stand on Y. Taper top is 72%. Lathe profile uses 3–12 [radius,height] pairs in 0..1, max radius 1, height strictly from 0 to 1. Use 0 radius at ends to close.',
    curves:
      'For branches, pipes or cables use {name,shape:"sweep",path:[[x,y,z,diameter],...],color?}. Supply 2–16 sections with gentle bends. Use smaller diameters for tight bends.',
    forms:
      'Use shape extrude with size and outline of 3–48 ordered XY points. Up to 4 holes use the same coordinates. No crossing or touching. Example guitar. For organic forms use shape loft with size and 2–8 sections [height,width,depth] or [height,width,depth,dx,dz]. Widths and depths 0.001..1, offsets -1..1. Start at height 0, strictly increase to 1. Both shapes fit the full size including offsets. Example toucan.',
    layout:
      'Unique ASCII part names (letters, digits, _ or -). color is palette key or hex. mirror x, z or xz. repeat {count:2..32,step:[x,y,z]} or radial {count:2..32,axis:"z"} around local origin includes original. Repeats precede mirrors.',
    styles:Object.fromEntries(Object.entries(STYLES).map(([id,f])=>[id,f.components])),
    components: getComponentList().map(({ id, size, en, pieces, triangles }) => ({
      id,
      size,
      label: en,
      pieces,
      triangles,
    })),
    ...(component && Object.hasOwn(COMPONENTS, component)
      ? { module: { name: 'my_' + component, parts: COMPONENTS[component].parts } }
      : {}),
    assemblyExample: moduleExample,
    workshop:{ guide:workshopGuide, example:{recipe:workshopSamples.rotor.join('\n')} },
    solids:'shape solid starts as a box. ops is an ordered list of 1..8 {op:cut|add|intersect,size:[w,h,d],at:[x,y,z]} in local coordinates. Use extrude with holes for drilled plates.',
    motion: 'Optional {target, kind:spin|swing|lift|hinge|orbit, axis:x|y|z, seconds, pivot?, amount?, independent?, followers?}. Swing and hinge use degrees, lift distance. Spin turns once. Orbit translates around a stationary pivot without rotating. Use independent:true for wheels. Up to 7 followers have the same fields except seconds and followers, with optional cycles:1..6. Max 64 tracks.',
    assembly:
      'Use {name,use,at?,size?,rotation?,palette?} for a component or your own named module. Fit size before rotation, preserve native proportions where possible. Omit size for native dimensions. Override palette slots with hex or parent keys. Define reusable modules once as {name,parts}. Ask get_object_capabilities({component:"wheel"}) for editable source.',
    connections:
      'attach:{to:"earlierSibling",face:"top",align:[1,-1],copy:1,surface:true}. Only to and face required. Faces front/back use XY, top/bottom XZ, left/right ZY. align from -1 to 1 places matching edges, default center. copy is 1-based, default union. surface hits the real mesh at the chosen point. at offsets the attachment. For beam or rod use width and from/to endpoints, each XYZ or the same anchor object. See seaplane.',
    workflow:
      'preview_object({recipe}) → inspect views, layout and issues. Revise with {base:previewId,recipe:{modules:[whole replacements by name],parts:[whole replacements or new parts],palette:{...}},remove:[root part names]}. Latest 12 retained. commit_object({preview_id:previewId}) adds one group.',
  };
}

export function objectPrompt(description, language = 'es', current = null, base = null) {
  const es = language === 'es';
  const kits = Object.values(STYLES).flatMap((f) => f.components);
  const catalog = getComponentList().filter(({id}) => !kits.includes(id)).map(({id}) => id).join(' ')
    + '\nstyle → use\n' + Object.entries(STYLES).map(([id,f]) => id + ' → ' + f.components.join(' ')).join('\n');
  const shapes = SHAPES.join(' ');
  const rules = es
    ? [
        'Para Retrovisor devuelve solo JSON {name,parts,palette?,modules?}. Silueta low-poly original, apoyos reales, 3–5 tonos, detalles funcionales, sin caras coincidentes. Objetivo 800 triángulos.',
        'Piezas con name único [A-Za-z0-9_-]. Y arriba, +Z frente. at centro XYZ (0 por defecto), size medidas XYZ 0.01–100 antes de rotation (grados XYZ). color hex o clave de paleta.',
        'shape con size — ' +
          shapes +
          '. Aros XY. lathe sobre Y con profile de 3–12 [radio,altura], radio máx 1, altura creciente 0 a 1.',
        'extrude con size, outline de 3–48 puntos XY y holes opcional (contornos). loft con size y 2–8 sections [altura,ancho,fondo,dx?,dz?]. Altura sube de 0 a 1. Ancho y fondo >0 hasta 1.',
        'Módulos {name,parts}. use sustituye a shape. size, style y palette opcionales. Bases — ' +
          catalog,
        'attach {to,face} a pieza anterior. front/back XY, top/bottom XZ, left/right ZY. Opcionales align [u,v] de -1 a 1 (0 centro), copy desde 1, surface true para tocar la malla. at desplaza.',
        'Sin size ni at — shape beam o rod con width y extremos from/to (XYZ o anclaje como attach). sweep con path de 2–16 [x,y,z,diámetro].',
        'mirror x/z/xz. repeat {count,step:XYZ} o radial {count,axis,pivot?} fuera del eje. 2–32 copias. Máx 16 módulos, 6 niveles, 96 piezas, 240 expandidas.',
      ]
    : [
        'Return only Retrovisor JSON {name,parts,palette?,modules?}. Original low-poly silhouette, solid supports, 3–5 tones, functional details, avoid coincident faces. Aim for 800 triangles.',
        'Unique part name [A-Za-z0-9_-]. Y up, +Z front. at center XYZ (default zero), size full XYZ 0.01–100 before rotation (XYZ degrees). color hex or palette key.',
        'shape with size — ' +
          shapes +
          '. Rings in XY. lathe around Y with profile of 3–12 [radius,height], max radius 1, height increasing from 0 to 1.',
        'extrude uses size, outline of 3–48 XY points and optional holes (inner contours). loft uses size and 2–8 sections [height,width,depth,dx?,dz?]. Heights increase 0 to 1. Widths and depths >0 up to 1.',
        'Local modules {name,parts}. use replaces shape. Optional size, style, palette. Components — ' +
          catalog,
        'attach {to,face} to earlier part. front/back XY, top/bottom XZ, left/right ZY. Optional align [u,v] from -1 to 1 (0 center), copy from 1, surface true for a real mesh hit. at adds offset.',
        'Without size or at — shape beam or rod with width and from/to (XYZ or anchor as in attach). sweep with path of 2–16 [x,y,z,diameter].',
        'mirror x/z/xz. repeat {count,step:XYZ} or radial {count,axis:x/y/z} about local origin. Keep centers off axis. 2–32 copies including original. 16 modules, depth 6, 96 parts, 240 expanded.',
      ];
  rules.push(es
    ? 'motion:{target:"rotor",kind:"spin",axis:"y",seconds:2}. spin/swing/lift/hinge/orbit. pivot o independent:true para ruedas. followers sincronizados.'
    : 'motion:{target:"rotor",kind:"spin",axis:"y",seconds:2}. spin/swing/lift/hinge/orbit. pivot or independent:true for wheels. Synced followers.');
  rules.push(JSON.stringify({ palette: DEFAULT_PALETTE }));
  if (current && base) {
    rules[0] = es
      ? 'Edita el objeto de Retrovisor. Devuelve solo JSON con los cambios. Respeta las proporciones, la paleta y el estilo low-poly salvo indicación contraria.'
      : 'Edit the Retrovisor model. Return only JSON changes. Preserve proportions, palette and low-poly style unless asked to change them.';
    const example = JSON.stringify({ base, recipe: { palette: { body: '#125e67' } } });
    rules.push((es ? 'Receta de partida ' : 'Original recipe ') + JSON.stringify(current));
    rules.push((es ? 'Ejemplo de formato de respuesta ' : 'Example reply format ') + example);
    rules.push(
      es
        ? 'Conserva el identificador base. En recipe incluye solo los cambios. Combina palette por clave. En parts y modules devuelve las definiciones completas nuevas o modificadas con el mismo name. Para eliminar piezas raíz añade remove con sus nombres al nivel de base.'
        : 'Keep the exact base identifier. Put only changes in recipe. Merge palette by key. In parts and modules send complete new or modified definitions with matching names. To delete root parts put their names in remove next to base.',
    );
  } else if (current)
    rules.push(
      (es
        ? 'Modifica solo lo pedido. Devuelve la receta completa. '
        : 'Only change what was requested. Return the complete recipe. ') + JSON.stringify(current),
    );
  else rules.push(JSON.stringify(OBJECT_EXAMPLES.stool), JSON.stringify(moduleExample));
  rules.push((es ? 'Encargo — ' : 'Brief — ') + description);
  return rules.join('\n\n');
}

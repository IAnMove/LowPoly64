import { DETAILS } from './surface-detail.js';
import { PAINTS, STYLES, styleIDs } from './object-styles.js';
import { COMPONENTS } from './object-components.js';
import { compileObject, getComponentList } from './object-design.js';
import { Box3, Vector3 } from 'three';
import { FINISHES, SURFACES } from './object-schema.js';
import { MARKS } from './front-art.js';
import { PRINT_PATTERNS } from './print-art.js';
import { workshopGuide } from './workshop.js';
import { exampleForShape } from './catalog-shape-recipes.js';
import { invalid } from './object-assembly.js';
import { failure } from './object-report.js';
import { repairRules } from './object-fix.js';
import { buildObject, disposeObject, objectSource } from './object-review.js';
import { ASSET_BUDGETS, DEFAULT_STYLE_BUDGET } from '../viewport/style-budget.js';
import {
  DEFAULT_PALETTE, FACES, LINK_POINTS, SHAPES, FORM_SHAPES, OBJECT_SCHEMA, MAX_MODULES, MAX_DEPTH,
  MAX_PARTS, MAX_PIECES, MAX_TRIANGLES, MAX_CYCLES,
} from './object-schema.js';
import { machines, machinePlan } from './mechanism-plan.js';
import { checkData, families, normalizeDesign } from './template-source.js';

const header = { format: 'retrovisor-object', version: 1 };
const normals = { left: [-1,0,0], right: [1,0,0], top: [0,1,0], bottom: [0,-1,0], front: [0,0,1], back: [0,0,-1] };
const planes = { x: 'ZY', y: 'XZ', z: 'XY' };
const faces = FACES.map((id) => {
  const normal = normals[id], index = normal.findIndex(Boolean);
  return { id, normal, alignAxes: planes['xyz'[index]], opposite: FACES.find((face) => normals[face][index] === -normal[index]) };
});

function anchors(size, center = [0,0,0]) {
  return Object.fromEntries(faces.map(({ id, normal }) => [id, normal.map((n, i) => center[i] + n * size[i] / 2)]));
}

const examples = [
  { ...header, name: 'Rover', parts: [
    { name: 'deck', shape: 'bevel', size: [2,0.5,3], at: [0,0.75,0] },
    { name: 'wheels', use: 'wheel', attach: { to: 'deck', face: 'right', self: 'back' },
      at: [0,-0.25,-0.9], mirror: 'x', mirrorAbout: 'deck', repeat: { count: 2, step: [0,0,1.8] } },
  ], motion: { target: 'wheels', kind: 'spin', axis: 'x', independent: true } },
  { ...header, name: 'Vase', parts: [
    { name: 'clay', shape: 'lathe', size: [1,1.6,1], profile: [[0,0],[0.65,0.04],[1,0.4],[0.45,0.8],[0.55,1]] },
    { name: 'glaze', shape: 'band', on: 'clay', range: [0.34,0.56], thickness: 0.008, color: 'trim' },
  ] },
];

const workshopExamples = [
  { ...header,name:'Newsstand',program:'rack=box(2.15,1.52,.25) | paint(#372523)\nbooks=box(.3,.4,.06) | front(rack) | grid(6,3,xy,.34,.45) | colors(#ad3049,#2786af,trim,#2f604d,accent) | print(cover)' },
  { ...header,name:'Door',program:'wall=box(4,3,.2) | print(brick)\ndoor=box(1.3,2.4,.15) | front(wall,0,-1) | paint(#724736) | print(boards) | hinge(3s,y,edge_left,-85)' },
];

function describe(id, family) {
  const recipe = normalizeDesign({ template: id });
  const result = compileObject(recipe);
  const parameters = Object.hasOwn(machines, id) ? machines[id] : {};
  const defaults = Object.keys(parameters).length ? machinePlan(id) : {};
  const { base, ...values } = defaults;
  return {
    id, family, name: recipe.name, parameters, defaults: values, paletteSlots: result.paletteSlots,
    parts: recipe.parts.map((p) => p.name),
    anchors: result.layout.map(({ name, center, size },i) => {
      const { shape, use, ...fields } = recipe.parts[i];
      return {to:name, center, size, ...(shape ? {shape} : {use}),
        editable:Object.keys(fields).filter((key)=>key!=='name')};
    }),
    ...(recipe.motion ? { motion: recipe.motion } : {}),
  };
}

function catalog() {
  const templates = Object.entries(families).flatMap(([family, ids]) => ids.map((id) => describe(id, family)));
  const components = getComponentList().map(({ id, es, en, size, pieces, triangles }) => {
    const group = buildObject({ name:id, origin:[0,0,0], parts:[{name:'sample',use:id}] });
    try {
      const pinBounds = group.children.map((node)=>{
        const box=new Box3().setFromObject(node,true);
        const point=(v)=>v.toArray().map((n)=>+n.toFixed(7));
        return {pin:node.name.slice('sample__'.length),
          center:point(box.getCenter(new Vector3())), size:point(box.getSize(new Vector3()))};
      });
      return {id,es,en,size,pieces,triangles,paletteSlots:objectSource(group).paletteSlots,
        anchors:anchors(size), pins:pinBounds.map((row)=>row.pin), pinBounds};
    } finally { disposeObject(group); }
  });
  return {
    format: 'retrovisor-capabilities', version: 1, design: header,
    coordinates: {
      handedness: 'right', up: '+Y', front: '+Z', right: '+X', unit: 'scene unit', metersPerUnit: 1,
      size: 'full XYZ before rotation', rotation: 'XYZ degrees', matrices: 'column-major, local to grounded world',
      origin: 'base center, or explicit recipe.origin in author coordinates',
    },
    limits: { parts: MAX_PARTS, pieces: MAX_PIECES, modules: MAX_MODULES, depth: MAX_DEPTH,
      triangles: MAX_TRIANGLES, suggestedTriangles: DEFAULT_STYLE_BUDGET.maxTriangles, tracks: 64 },
    shapes: [...SHAPES, ...FORM_SHAPES, 'beam', 'rod', 'sweep', 'tube', 'band', 'stroke'],
    palette: DEFAULT_PALETTE, styles: STYLES, faces, components, templates,
    repairs: Object.entries(repairRules).map(([code,rule])=>({code,option:rule.key,default:rule.default,range:[0,rule.limit]})),
    families: [
      ...Object.entries(families).map(([id, ids]) => ({ id, templates: ids, examples: ids.slice(0, 2).map((template) => ({ ...header, template })) })),
      { id: 'freeform', templates: [], examples },
    ],
    parameters: {
      finish: FINISHES, material: SURFACES, marks: MARKS,
      gameAssets: {
        budgets: ASSET_BUDGETS, ps2plus:'painted, smooth contours', ps3:'PBR with normal and packed ORM maps',
        exportGLB: {game:true, description:'One atlas material, one mesh per rigid assembly. Editable nodes by default.'},
      },
      detail: {pattern:DETAILS,count:[1,24],ink:'#RRGGBB',example:'detail(inlay,6,#edc571)'},
      partName: { pattern: '^[a-zA-Z0-9_-]+$', length: [1,48] },
      print: { shape:'box', pattern:PRINT_PATTERNS, face:[...FACES,'sides','all'], text:[1,20], seed:[0,65535],
        rows:'pixels only, 2..32 equal rows of 2..32 hexadecimal palette indices, top to bottom', colors:[2,16] },
      size: [0.01,100], at: [-500,500], rotation: [-360,360],
      attach: { to: 'earlier sibling', face: FACES, self: FACES, align: [-1,1], gap: [0,100],
        copy: [1, MAX_PIECES], pin: 'component child name', surface: 'raycast to actual mesh', center:'embed center on mount and align within full parent',
        pad:['disc','tile'], tip:'center at local top or bottom of one parent mesh, including rotated rods' },
      mirror: ['x','z','xz'], mirrorAbout: 'earlier sibling, default origin',
      repeat: { count: [2,32], step: [-100,100], rows:[2,32], rowStep:[-100,100],
        centered: 'center around at instead of starting there', colors:'part.colors cycles 2..16 colors across primitive copies' },
      bevel:{chamfer:[0.001,0.49],default:0.18},
      radial: { count: [2,32], axis: ['x','y','z'], pivot: 'earlier sibling' },
      lathe: { profile: '[radius,height] from bottom 0 to top 1, max radius 1', rows: [3,12], values: [0,1],
        capTop:'boolean, defaults to false',capBottom:'boolean, defaults to false' },
      loft: { sections: '[height,width,depth,dx?,dz?] from bottom 0 to top 1', rows: [2,8], boxiness:[0,1], size: [0.001,1], offset: [-1,1] },
      extrude: { outline: 'XY polygon', points: [3,48], holes: [0,4], inflate:'optional, dome both faces within size', coordinate: [-500,500] },
      solid: { ops: ['cut','add','intersect'], count: [1,8], at: [-100,100] },
      sweep: { path: '[x,y,z,diameter]', rows: [2,16], coordinate: [-500,500], diameter: [0.01,100],
        brush: { optional:true, depths:'optional depth in metres per knot, same length as path', plane:['xy','xz','yz'] } },
      tube: { path: 'like sweep, hollow and open at both ends', wall: [0.001,10], maxWall: 'less than the minimum radius' },
      beam: { from: 'XYZ or anchor', to: 'XYZ or anchor', width: [0.01,100], face:[...FACES,...LINK_POINTS] },
      rod: { from: 'XYZ or anchor', to: 'XYZ or anchor', width: [0.01,100], endWidth:[.01,100], face:[...FACES,...LINK_POINTS] },
      stroke: { on:'earlier part, visible +Z surface', points:'[x,y] relative to center', rows:[2,12], coordinate:[-1,1], width:[0.01,100] },
      band: { on: 'earlier body with one mesh per copy, including repeated or mirrored bodies', range: 'two increasing local Y fractions in 0..1', thickness: [0.0001,2],
        bodies: ['box','bevel','taper','pyramid','cylinder','hex','cone','sphere','loft','lathe','ring','wedge','extrude'] },
      motion: { kind: ['spin','hinge','swing','lift','orbit'], axis: ['x','y','z'], seconds: [0.25,60],
        amount: [-360,360], lift: [-100,100], cycles: [1,MAX_CYCLES], followers: [0,7], pivotFace:FACES },
    },
    editing: 'Use template + parameters, override palette or replace whole parts by name. Compile once to expand into a standalone editable design. Use attach.gap for a deliberate separation.',
  };
}

let cached;

// The full catalog is for a controller. Compact mode gives a bounded index
// to the model. Ask for details only on the IDs chosen in the previous turn.
function select(index, options) {
  checkData(options);
  const fail = (field, message, code='INVALID_OPTION') => invalid('/options/'+field,message,undefined,code);
  if (!options || typeof options !== 'object' || Array.isArray(options)) fail('','Provide a catalog options object.');
  for (const key of Object.keys(options))
    if (!['schema','workshop','compact','family','template','components','shapes'].includes(key)) fail(key,'Unknown catalog option.');
  const {schema=false,workshop=false,compact=false,family,template,components,shapes} = options;
  for (const [key,value] of Object.entries({schema,compact,workshop}))
    if (typeof value !== 'boolean') fail(key,'Expected a boolean.');
  const chosen = index.families.filter((f)=>family===undefined || f.id===family);
  if (!chosen.length) fail('family','Choose a family ID from capabilities().','UNKNOWN_FAMILY');
  const presets = index.templates.filter((t)=>(family===undefined || family===t.family) &&
    (template===undefined || template===t.id));
  if (template!==undefined && !presets.length)
    fail('template','Choose a template ID from the selected family.','UNKNOWN_TEMPLATE');
  const subset = (key,list,values,code) => {
    if (list===undefined) return values;
    if (!Array.isArray(list)) fail(key,'Expected a list of IDs.');
    const i=list.findIndex((id)=>!values.includes(id));
    if (i>=0) fail(key+'/'+i,'Choose an ID from capabilities().',code);
    return values.filter((id)=>list.includes(id));
  };
  const ids=subset('components',components,index.components.map((c)=>c.id),'UNKNOWN_COMPONENT');
  const allowed=subset('shapes',shapes,index.shapes,'UNKNOWN_SHAPE');
  const ranges = Object.fromEntries(Object.entries(index.parameters).filter(([key]) =>
    !index.shapes.includes(key) ? !compact || ['size','at','rotation','attach','finish','material','detail'].includes(key)
      : allowed.includes(key) && (!compact || shapes!==undefined)));
  const list = chosen.filter((f)=>template===undefined || f.templates.includes(template));
  const result = {
    ...index, parameters:ranges, shapes:allowed,
    ...(!compact || shapes!==undefined ? {
      shapeExamples:Object.fromEntries(allowed.map((id)=>[id,exampleForShape(id)])),
    } : {}),
    families:compact && family===undefined && template===undefined
      ? list.map(({id,templates})=>({id,templates})) : list,
    templates:compact && template===undefined ? presets.map(({id})=>({id})) : presets,
    components:index.components.filter((c)=>ids.includes(c.id))
      .map((c)=>compact && components===undefined ? {id:c.id} : c),
    ...(schema ? {schema:OBJECT_SCHEMA} : {}),
    ...(workshop ? {workshop:{syntax:workshopGuide,paints:PAINTS,examples:workshopExamples,lines:192,characters:16000}} : {}),
  };
  if (compact) {
    delete result.repairs;
    result.styles = styleIDs;
    result.faces=index.faces.map(({id,alignAxes})=>({id,alignAxes}));
    result.editing='Use name + parts. Use shape + size or use + component ID. Request details via family, template, components or shapes.';
  }
  return structuredClone(result);
}

export function capabilities(options = {}) {
  try {
    cached ??= catalog();
    return select(cached, options);
  } catch (e) { return failure(e,options,'capabilities'); }
}

/** A small, independently queryable index. Only send source for the module
 * that the model wants to take apart. Keep every other mesh out of the reply. */
export function styles(options = {}) {
  try {
    checkData(options);
    if (!options || typeof options !== 'object' || Array.isArray(options) ||
        Object.keys(options).some((k) => !['style','component','paints'].includes(k)) ||
        (options.paints !== undefined && typeof options.paints !== 'boolean'))
      invalid('/options','Choose style, component or paints.',undefined,'INVALID_OPTION');
    const { style, component } = options;
    if (style !== undefined && !styleIDs.includes(style))
      invalid('/options/style','Choose ' + styleIDs.join(', '),undefined,'UNKNOWN_STYLE');
    if (component !== undefined && (typeof component !== 'string' || !Object.hasOwn(COMPONENTS,component)))
      invalid('/options/component','Choose a component from capabilities().',undefined,'UNKNOWN_COMPONENT');
    const selected = style ?? styleIDs.find((id) => STYLES[id].components.includes(component));
    const data = selected ? { [selected]: STYLES[selected] }
      : Object.fromEntries(styleIDs.map((id) => [id, STYLES[id].components]));
    return structuredClone({
      format:'retrovisor-styles',version:1,ok:true,styles:data,
      ...(options.paints ? {paints:PAINTS} : {}),
      ...(component ? { module:{ name:'my_' + component, parts:COMPONENTS[component].parts } } : {}),
    });
  } catch (e) { return failure(e,options,'styles'); }
}

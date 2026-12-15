import { retroSchemas } from '../retro/contract.js';
import { validatedPlan } from '../retro/plan-file.js';
import { compileWorkshop } from '../objects/workshop.js';
import { repair } from '../objects/object-fix.js';
import { checkData } from '../objects/template-source.js';
import { STYLES } from '../objects/object-styles.js';

// Expose a short subset of the existing editor grammar. The model never picks
// an editor command, file, URL, provider or tool. No current project is sent.
const actor = retroSchemas.design_actor.properties;
const scene = retroSchemas.compose_set.properties;
const item = scene.items.items.properties;
const enums = (fields,keys)=>keys.split(' ').map(key=>key+'='+fields[key].enum.join('|')).join(' ');
const common = 'Return one JSON object. No Markdown, code, asset references or links. Use only fields specified here. Omit unused keys, never use null. All colors are #RRGGBB strings. Use metres, Y up, X right, +Z front, angles in degrees.';
const eras = enums(scene,'era light');
const person = [
  'Person: name (short), face and outfit required. Choose specific hair, expression, pose and clothing colors.',
  enums(actor,'face outfit expression build frame hair cut hat skin pose prop gesture shoes bottom sleeves jaw'),
  'Optional color,accent,pants,hairColor,skinColor, yaw (0 faces +Z, 90 faces right),look (-65..65), nod (-30..40), twist (-55..55), scale (.55..1.35), gear (array of up to 5 from '+actor.gear.items.enum.join('|')+').',
  'Optional fabric:{pattern,ink,tiles(1..12)}. '+enums(actor.fabric.properties,'pattern')+'.',
].join(' ');
const example = {
  actor:{era:'ps2',light:'warm',shot:'bust',name:'Alba',face:'freckles',outfit:'work',color:'#21636F',cut:'bun',
    expression:'grin',gear:['glasses','scarf'],gesture:'wave'},
  set:{era:'ps1',light:'dusk',ground:'paving',world:{palette:'gold',horizon:'city',weather:'clear'},
    camera:[3,2,6,0,1,0],hero:'Quiosco',items:[
      {kind:'kiosk',label:'Quiosco',x:0,z:-1,color:'#A83928'},
      {kind:'lamp',x:-2,z:0,repeat:2,step:[4,0]},
    ],actors:[{x:0,z:1,face:'gentle',pose:'walk',outfit:'jacket',color:'#247995'}]},
  object:{name:'Portillo',program:['style(works)','hull=bevel(2,1.3,.85)',
    'port=porthole(.83,.83,.2) | front(hull,-.68,0) | spin(5s,z)',
    'plate=box(.7,.23,.05) | front(hull,.7,.5) | print(sign,PORT)'].join('\n')},
};

const instructions = {
  set:[
    'Design an original, playable-looking retro diorama of the request. Start with a clear focal silhouette assembled from real parts. Aim for 18-32 item rows. Layer foreground detail, action and distant scenery. Use contrasting materials, lit signs and repeated details. Do not copy the example. All animals, machines and unique buildings are assembled from items. For any object outside the kind list combine primitives and profiles, never invent a kind. Show the full focal point.',
    'Root fields: '+eras+' '+enums(scene,'ground')+'. world is an object with '+enums(scene.world.properties,'palette horizon weather art sun orbit')+'. cel for anime, ink for comics, wash for gouache, noir for etching. Omit art for natural realism. Optional integer seed 0..2147483647.',
    'camera:[eyeX,eyeY,eyeZ,aimX,aimY,aimZ] looking mainly toward -Z, fov 30..64. Frame generously. hero is a unique placed item label. For a moving object optionally use swing:{pivot:label,axis:"yaw",degrees:360,seconds:6} to spin a labeled solid or copy, OR slide:{part:label,by:[0,1,0],seconds:4} to translate it.',
    'items is an array. Every item has kind,x,z. Optional y (base height unless centered below), label (max 40 chars), yaw,scale (.08..5), color,trim,glow (0..3),opacity (.05..1),material,finish. Repeat with repeat (2..12) AND step:[dx,dz]. Omit empty arrays. Do not repeat a hero or pivot. Every dimension must be positive.',
    enums(item,'kind material')+'.',
    'size:[width,height,depth] in metres. Box, cylinder, cone, sphere are CENTERED on [x,y,z]. For boxes optional panel=port|dial|vent|arch|grid|console. Beam runs from XYZ to end:[x,y,z], optional radius. Ring in XY with radius, thickness (tube radius), optional spokes 2..24. Box may have bevel up to half shortest side. Use radius AND height instead of size only for cylinders, cones, lamps, poles or columns. Profile solids use local profile rows: sweep [[x,y,z,radius],...] for curved bodies, lathe [[radius,y],...] from base to rim, loft [[z,xRadius,yRadius,yCenter],...] increasing z. For pipe use profile [[x,y,z],...] and radius. Extrude takes a polygon profile [[x,y],...] and depth. Positive radii. Use 2-12 points. Omit profile on primitives.',
    'Apartment with windows: size e.g. [5,4,4], optional roofShape gable|hip|spire|dome. Sign: size and finish:{text:"SHOP",ink:"#E2CB84"}. Short text <=16. For surfaces finish:{pattern,ink,tiles(1..12)}. '+enums(item.finish.properties,'pattern')+'.',
    'Optional groups: give real shapes the same def string in local coordinates then place with one {kind:"copy",of:"groupName",x:0,z:0}. No kind def. Prefer direct rows. Optional paths array of {kind,points:[[x,z],[x,z]],width}. '+enums(scene.paths.items.properties,'kind')+'.',
    'Optional actors array: people only, add x,z to each. y means foot height. Use targets:{rightHand:label} for reaching an item. '+person,
  ],
  actor:[
    'Design a single expressive retro character with a memorable silhouette, an intentional pose, a coordinated palette and distinct features. '+eras+' '+enums(actor,'shot')+'.',
    person,
    'Optional '+enums(actor,'faceArt ears noseShape teeth')+'. For a fantasy character combine ear shape, skinColor and gear. Optional headScale .8..1.7, armScale .7..1.4, legScale .6..1.3. Add features:{eyes,nose,mouth,iris,marks}. For eyes,nose,mouth choose from face values, iris hex, marks an array up to 4 distinct choices from '+actor.features.properties.marks.items.enum.join('|')+'.',
  ],
  object:[
    'Build an original editable object, not a whole scene. Return a short name and a program string with one workshop line per part. Aim for 8-20 lines and 800 triangles. Use a distinct silhouette, details, trim and surface motifs.',
    'Start with style(id). Select components freely from these palettes, id first on each line:',
    ...Object.entries(STYLES).map(([id,f])=>id+' '+f.components.join(' ')),
    'One unique ASCII name=shape(width,height,depth) or name=component(). Shapes: box bevel taper pyramid wedge cylinder cone sphere hex ring. Or lathe(w,h,d,r,y,r,y,r,y) with increasing y from 0 to 1 and radius up to 1.',
    'After | attach to earlier part using on(parent), under(parent), left(parent), right(parent), back(parent) or front(parent). Optional front(parent,u,v) with u,v from -1 to 1. No fourth argument. Only for unattached shapes at(x,y,z) sets center.',
    'To connect shapes use bridge=beam(a,top,b,bottom,.1) between existing parts or bar=rod(x,y,z,x,y,z,width). Bent tube curve=sweep(x,y,z,diameter,x,y,z,diameter,x,y,z,diameter). A fitted stripe: stripe=band(body,.3,.5) | paint(trim).',
    'Chain commands: paint(body) or trim,shadow,accent,light,brass,steel,wood,ivory,#RRGGBB. rotate(x,y,z), mirror(x,parent), row(count,x,spacing), around(hub,8,z). On box: print(sign,TEXT) with <=12 characters. For movement spin(6s,z) or hinge(4s,x,edge_back,-65).',
  ],
};

export function directInstructions(profile) {
  if (!Object.hasOwn(instructions,profile)) throw Error('Elige escena, personaje u objeto.');
  return [common,...instructions[profile],'Minimal syntax example only. Invent the requested design: '+JSON.stringify(example[profile])].join('\n');
}

// A single direct request has no tool-retry loop. Accept common JSON spelling
// variants without guessing parts, clamping geometry or dropping unknown keys.
// Always pass the resulting plan through the exact editor validators.
function canonical(value, spec, path, edits) {
  function mark() { edits.push(path); }
  if (typeof value === 'string') {
    if (spec.enum) {
      const match = spec.enum.find(s=>typeof s==='string' && s.toLowerCase()===value.trim().toLowerCase());
      if (match && match!==value) { mark(); return match; }
    }
    if ((spec.type==='number' || spec.type==='integer') && /^-?(?:0|[1-9]\d*)(\.\d+)?$/.test(value.trim())) {
      mark();
      return Number(value);
    }
    if (spec.pattern===actor.color.pattern && /^[a-fA-F0-9]{6}$/.test(value)) {
      mark();
      return '#'+value;
    }
  }
  if (Array.isArray(value) && spec.items) {
    return value.map((v,i)=>canonical(v,spec.items,path+'/'+i,edits));
  }
  if (!spec.properties || !value || typeof value!=='object' || Array.isArray(value)) return value;
  const out={...value};
  const move=(from,to)=>{
    if (Object.hasOwn(out,from) && !Object.hasOwn(out,to)) {
      out[to]=out[from];
      delete out[from];
      edits.push(path+'/'+to);
    }
  };
  if (spec.properties===item) {
    move('type','kind');
    move('name','label');
    if (Array.isArray(out.position) && out.position.length===3 && !['x','y','z'].some(k=>Object.hasOwn(out,k))) {
      [out.x,out.y,out.z]=out.position;
      delete out.position;
      edits.push(path+'/position');
    }
    if (typeof out.text==='string' && (out.finish===undefined ||
        (out.finish && typeof out.finish==='object' && !Array.isArray(out.finish) && !Object.hasOwn(out.finish,'text')))) {
      out.finish={...out.finish,text:out.text};
      delete out.text;
      edits.push(path+'/finish/text');
    }
  }
  for (const [k,v] of Object.entries(out)) {
    if (!Object.hasOwn(spec.properties,k)) continue;
    const field=spec.properties[k], key=path+'/'+k;
    if (!spec.required?.includes(k) && (v===null || (field.minItems && Array.isArray(v) && !v.length))) {
      delete out[k];
      edits.push(key);
    } else out[k]=canonical(v,field,key,edits);
  }
  return out;
}

function guideIssue(error) {
  const issue=error.cause?.details?.[0];
  if (!issue) {
    if (error.cause?.code==='VALIDATION_ERROR') return 'Revisa el plano. '+error.cause.message;
    return error.message;
  }
  const hint = {
    enum:'Elige uno de estos valores · '+issue.allowed?.join(', '),
    required:'Falta el campo '+issue.missingProperty+'.',
    additionalProperties:'El campo '+issue.additionalProperty+' no pertenece a esta pieza.',
    maximum:'El máximo es '+issue.limit+'.', minimum:'El mínimo es '+issue.limit+'.',
    maxItems:'Usa como máximo '+issue.limit+' elementos.', minItems:'Usa al menos '+issue.limit+' elementos.',
    maxLength:'Usa como máximo '+issue.limit+' caracteres.',
  }[issue.keyword];
  return hint ? error.message+' '+hint : error.message;
}

export function prepareDirect(profile, input, edits=[]) {
  checkData(input);
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Se esperaba un objeto JSON.');
  if (profile === 'object') {
    if (Object.keys(input).some(k=>!['name','program'].includes(k)) || typeof input.program !== 'string'
      || /(?:^|\n|\x60{3}(?:retrovisor|text)?)\s*build\s*\(/i.test(input.program)) throw Error('El objeto necesita un programa de piezas.');
    const design = { ...compileWorkshop(input.program), name:input.name ?? 'Objeto', format:'retrovisor-object',version:1 };
    const result = repair(design);
    if (!result.ok) throw Error('Revisa las medidas y nombres del objeto.');
    const changes = result.changes.map(c=>c.piece);
    return { design:result.design, program:input.program, changes,
      ...(changes.length ? {original:design,appliedOnInsert:true} : {}) };
  }
  const command = profile === 'set' ? 'compose_set' : profile === 'actor' ? 'design_actor' : null;
  if (!command) throw Error('Tipo de plano desconocido.');
  const source = Object.hasOwn(input,'command') ? input : {command,args:input};
  if (source.command!==command) throw Error('El tipo de plano no coincide con tu elección.');
  const fields=[];
  const args=canonical(source.args,retroSchemas[command],'',fields);
  try {
    const plan=validatedPlan({...source,args});
    edits.push(...fields);
    return plan;
  } catch (error) {
    throw Error(guideIssue(error));
  }
}

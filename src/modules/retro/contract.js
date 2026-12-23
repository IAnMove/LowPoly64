import { checkWatch } from './watch-targets.js';
import { heroRow } from './hero.js';
import { realmKinds, realmFields, realmSurfaces } from './realm-fields.js';
import { worldField } from './world-spec.js';
import { completeCamera } from './aim.js';
import { checkPathSection } from './path-strip.js';
import { bodyFields } from './body-fields.js';
import { solidKinds, solidFields, checkSolid, primitiveSize } from './solid-fields.js';
import { checkAssembly, checkTargets } from './assembly.js';
import { validTexture } from '../agent/scene-schema.js';

// These two deliberately small contracts are also the entire MCP catalogs for
// the actor and set profiles. Distances are metres, headings are degrees.
const pick = (...values) => ({type:'string',enum:values});
const num = (minimum,maximum) => ({type:'number',minimum,maximum});
const list = (items,minItems,maxItems) => ({type:'array',items,minItems,maxItems});
const obj = (properties,required=[]) => ({type:'object',properties,required,additionalProperties:false});
const text = {type:'string',maxLength:40,minLength:1,pattern:'^[^<>\\x00-\\x1f]+$'};
const hex = {type:'string',pattern:'^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$'};
const pos = num(-180,180);
const yaw = num(-360,360);
const common = {
  era:{...pick('ps1','ps2','n64'),description:'PS1 crisp pixels, PS2 finer maps, N64 soft filtered color ramps.'}, light:pick('day','dusk','night','warm','snow','studio'),
  seed:{type:'integer',minimum:0,maximum:2147483647},
};
const face=pick('moustache','smile','freckles','beard','gentle','young');
const finish=obj({
  pattern:pick('plain','stripe','check','plaid','dots','diamond','brick','panel','metal','grid','stone','brocade','seal','wood','scale','wave','star','rust','fold'),
  ink:hex, tiles:{type:'integer',minimum:1,maximum:12}, wear:num(0,1),
  text:{...text,maxLength:16},
  art:{type:'string',minLength:4,maxLength:159,description:'Filled SVG path in 32x32, e.g. M16 1L31 30H1Z.'},
});
const actor = {
  name:text,
  face:pick('custom',...face.enum),...bodyFields,
  features:{...obj({eyes:face,nose:face,mouth:face,iris:hex,
    marks:{...list(pick('freckles','mole','scar','wrinkles','blush','liner','stubble','lipstick','paint'),1,4),uniqueItems:true}}),
    description:'Build a new face texture by mixing regions from different faces, then tint and add marks.'},
  fabric:{...finish,description:'Print on torso.'},
  build:pick('slim','regular','stocky'),
  hair:pick('black','brown','grey','auburn','blond'),
  hat:pick('ushanka','beanie','scarf','hair','cap','peaked','flat','hood'),
  outfit:pick('leather','tracksuit','overcoat','knit','hockey','work','suit','jacket','overalls','coverall','tunic'),
  color:hex,accent:hex,pants:hex,
  pose:pick('stand','walk','offer','toast','eat','sit','sweep','push','skate','carry','read'),
  prop:pick('none','tape','glass','burger','bag','broom','stick','case','fries','lantern','vial','tome','flower'),
  look:{...num(-65,65),description:'Turn head degrees.'},
  scale:num(.55,1.35),
};
export const propKinds = ['cabin','apartment','room','pine','birch','palm','oak','patch','rock','kiosk','car','bus','van','pole','signal','bridge',
  'lamp','table','chair','counter','radio','tv','tapes','tray','burger','cup','bottle','plate','fruit','tree',
  'goal','bench','awning','arch','chandelier','window','box','cylinder','cone','sphere','roof','sign','beam','cloth','crag','shard','column',...realmKinds,...solidKinds];
const address={...text,maxLength:245};
const target={anyOf:[address,list(pos,3,3)]};
const targets={...obj({rightHand:target,leftHand:target,rightFoot:target,leftFoot:target}),minProperties:1,
  description:'Use a label or copy/child path for contact. Use the same lathe label twice for cupped hands, table for resting palms. XYZ = fixed in space. Beam midpoint. Give both hands the SAME beam label to spread fingers along a rail (length >= .24 m, radius .02 m, use standoff for clearance). Target a pipe or ring directly to grip its rim (tube radius .02-.04 m). Copy pivot. Right = local −X. Shoulders Y 1.36 standing, 1 seated. Reach .65 m.'};
const fit={type:'boolean',description:'False keeps an intentional gap.'};
const attachment=obj({of:text,fit,slot:pick('hand','other','head','back','chest','waist','pack','rightShoulder','leftShoulder'),
  offset:list(num(-3,3),3,3),yaw,pitch:yaw,roll:yaw,scale:num(.03,4),color:hex},['of','slot']);
const slots=maximum=>({type:'integer',minimum:1,maximum});
const fill={...obj({of:text,cols:slots(12),rows:slots(12),layers:slots(6),margin:num(0,40),yaw},['of']),
  description:'For loose contents and stock. On the horizontal supporting box, table or counter, stack a detailed def with fill:{of:"unit",cols:3,rows:2,layers:2}. X columns, Z rows, Y layers. Up to 36. Uniform shrink to fit. Margin in metres from edges.'};
const pathKinds=['rail','road','river','fence','wire','walk','wall','boards','metro','strip'];
export const retroSchemas={
  design_actor:obj({...actor,...common,world:worldField,shot:pick('full','bust','portrait'),yaw},['face','outfit']),
  compose_set:obj({
    ...common,
    snap:{type:'boolean',description:'Leave on by default for seats, legs, platforms, contact and reach. False for literal placement.'},
    world:worldField,
    dialogue:{...obj({actors:{...list({type:'integer',minimum:0,maximum:15},2,2),uniqueItems:true},
      seconds:num(3,18),lines:list({...text,maxLength:88},2,2)},['actors']),
      description:'Two actor indices speaking in turns, optional caption per speaker. Default 6 seconds. No audio files in JSON.'},
    framing:{...pick('wide','cast','duo','first','second'),description:'Optional. Fit scenery (wide) or actors (cast) to the viewport from the camera direction. Takes precedence over hero. Omit for the original camera.'},
    watch:{...list(address,1,3),uniqueItems:true,
      description:'Check 1-3 key subjects at the first frame before MCP insertion. Use placed labels, copy/detail paths, and @0 for actor 0. No repeated rows. If occluded, send only the suggested fix or a small edit of your own.'},
    hero:{anyOf:[text,{type:'integer',minimum:0,maximum:79}],
      description:'Optional. Pick a placed item by unique label or zero-based items index. Improve the starting camera to show this subject and the first actor, testing which angles are blocked. Omit for an exact camera.'},
    ground:pick('snow','ice','tile','wood','concrete','grass','sand','paving','water','none'),
    slide:{...obj({part:address,by:list(num(-180,180),3,3),seconds:num(.5,20)},['part','by']),
      description:'One loop. Move a labeled item or copy by world [dx,dy,dz] metres, then back. +Y lifts. For access, use a box with wall and opening. Keep the whole sweep outside it. A flat dark box blocks the cut. For carried parts, put grips and load in one def. Hand targets follow labels, e.g. "copy/handle". Check reach at both ends. Use slide OR swing.'},
    swing:{...obj({pivot:address,axis:pick('yaw','pitch','roll'),degrees:{anyOf:[num(1,150),{type:'number',enum:[-360,360]}]},seconds:num(.5,20)},['pivot']),
      description:'Pivot = labeled copy or solid. 360 or -360 degrees = continuous turns; 1..150 = back and forth. yaw Y, pitch X, roll Z. Group moving parts in ONE def and place one copy at the pivot. Keep supports outside it or mark them fixed. Label the grip inside the def. For moving hands use targets.rightHand="pivot/grip" (replace both labels). Shoulder to axle + orbit radius < .65 m.'},
    camera:{anyOf:[list(pos,3,3),list(pos,6,6)],description:'Eye XYZ for auto aim, or [eyeX,eyeY,eyeZ,aimX,aimY,aimZ]. Prefer all six for scenes. Compose a near-square shot. Separate silhouettes. For a face-to-object scene put the nearest actor 20-40% of frame height. Y up, view from +Z.'},
    fov:num(18,88),
    items:{...list(obj({
      kind:pick(...propKinds,'copy'),x:pos,z:pos,y:pos,yaw,scale:num(.08,5),color:hex,label:text,
      ...solidFields,...realmFields,finish,fit,fill,
      panel:{...pick('port','dial','vent','arch','grid','console'),description:'Raised detailed +Z front on a solid box. Port = round glass hatch. Dial = gauge. Turn via yaw.'},
      trim:{...hex,description:'Loft, coil or sweep underside, roof edge, panel accent, column band, crag turf, tree trunk, patch flowers or room wainscot.'},
      cut:{...pick('square','triangle','fork'),description:'Cut of a cloth or hanging banner. Cloth is centered, with its mast on the left for a triangle. Banner is base-anchored and tapers downward.'},
      glow:{...num(0,3),description:'Emit the item color. .25 for a rune, 1 for a luminous object or neon tube, 2 for a local lamp. Cluster small sources.'},
      opacity:{...num(.05,1),description:'1 opaque, .4 translucent. Combine with glow for magic or tinted glass.'},
      empty:{type:'boolean',description:'Tray without its meal.'},
      def:{...text,description:'Group real shapes with def on EACH local row. Center members near 0. No kind def, no header. Put world XYZ on the copy only.'},
      fixed:{type:'boolean',description:'On a def member only. Keep this support at rest when the containing copy moves. A fixed subassembly holds all its children.'},
      of:{...text,description:'Place a definition: kind copy, of its name, XYZ pivot. May nest. Copy color fills unpainted pieces.'},
      mirror:{type:'boolean',description:'Reflect local X.'},
      size:list(num(.001,110),3,3),
      group:text, end:list(pos,3,3),
      standoff:{...list(num(-5,5),3,3),description:'Beam only. Mounts at XYZ and end. Offset the bar by this vector with two supports. E.g. [0,0,.09] toward +Z. Leaves space for fingers. Target the beam label.'},
      radius:num(.004,3), pitch:yaw,roll:yaw,
      roofShape:{...pick('gable','hip','spire','dome'),description:'Roof or apartment. For a facade with windows and a pitched roof use apartment with size [width, total height, depth], roofShape, wall color and roof trim. Omit roofShape for a flat roof.'},
      height:{...num(.001,110),description:'Column, pole and lamp start at base y. Cylinder and cone center at y. Cone points up. Use radius + height OR size. A pole with dimensions is a plain shaft, otherwise a utility pole.'},
      material:pick('shingles','ceramic','timber','glass','wool','leather','stone','concrete','tiles','ice','snow','metal','rust','paper','enamel','crystal','canvas','shale','moss','sand','water','flow','foliage','paving',...realmSurfaces),
      repeat:{type:'integer',minimum:1,maximum:24},step:list(pos,2,3),
      around:{...list(pos,2,2),description:'Repeat in a circle round [x,z], rotating each.'},
      scatter:num(.01,85),
    },['kind','x','z']),1,80),description:'Props only. 80 rows. For modular scenery combine a sized arch (crown, infill, stock), rosette, plinth, steps, lantern, candle, brazier, vial, tome, shelf, banner, snag, flower (single stem) and bouquet (vase with flowers). All sit on Y, face +Z and scale to size. Stained and runes are surface maps.  +Z front. XYZ on base except centered primitives and profiles. Size XYZ metres. Crag = rugged tapered rock shelf, flat TOP exactly at y, extends down by height. Column = fluted support, shard = faceted crystal, both grow UP from y. Palm = tall fronds, oak = leafy, tree = Christmas only, patch = tuft with optional trim flowers, rock = boulder, all sized from base. Water is horizontal, material flow for vertical currents. Room material glass makes a see-through hall with a curved roof and iron ribs. Other materials cover walls. Use window for outdoor views and rain on glass. Polylines in paths. Repeat with step [dx,dz] or [dx,dy,dz], around or scatter. Invent with box/cylinder/sphere (CENTER XYZ, size XYZ, cylinder axle Y, pitch 90 for axle Z, roll 90 for axle X. Angles in degrees), sign/roof/window (base, size XYZ, sign finish.text), beam (XYZ to end [X,Y,Z], radius .04). Apply finish to primitives. Cup is a soda with straw. For hollow vessels use lathe with wall, optionally handle. Table/counter heights .76/1.05. Awning Y=0 on posts, above 1.5 is wall-mounted. Sit/eat at chair XZ. Room size XYZ (default 8,3.2,7). Apartment is exterior. Give it a size for small houses. Without size a block is 14x24x9 metres.'},
    paths:{...list(obj({kind:pick(...pathKinds),points:list(list(pos,2,2),2,12),width:num(.01,18),
      cars:{type:'integer',minimum:0,maximum:9},color:hex,height:num(.01,18)},['kind','points']),1,10),
      description:'Polyline [x,z]. Strip = solid ribbon (width,height from .01). For road, river, walk omit height. Rail with width <= .4 and no cars = one metal rail. Otherwise width >= .1, height >= .2. Rail or metro: cars adds solid vehicles (9m each, sealed). For accessible interiors use 0 cars and build hollow shells.'},
    actors:{...list(obj({...actor,x:pos,z:pos,y:pos,yaw,targets,repeat:{type:'integer',minimum:1,maximum:12},scatter:num(.4,40),
      step:list(pos,2,3),around:list(pos,2,2),
      attach:{...list(attachment,1,8),description:'Wear custom defs. hand=right, other=left. pack seats cargo in a backpack. Optional local XYZ offset.'}},['x','z']),1,16),description:'Humanoid people only. Build animals, flying creatures and machines in items with solid parts. At yaw 0 face +Z, 90 faces +X. Use look and nod to aim the head. Y is sole height on platform tops, not body center. Accent colors scarves and capes.'},
  }),
};

// Solo portraits use exactly the same attachment contract as a cast
// member. Restrict its rows to local definitions in checkPortrait.
const stage=retroSchemas.compose_set.properties;
Object.assign(retroSchemas.design_actor.properties,{
  parts:{...list(stage.items.items,1,40),description:'Custom local def rows for the attachments of this portrait.'},
  attach:stage.actors.items.properties.attach,
});
export function checkPortrait(args){
  if(!args.parts&&!args.attach)return;
  if(!args.attach||!args.parts||args.parts.some(row=>!row.def))
    return 'Usa parts con definiciones locales y attach para colocarlas en el personaje.';
  return checkSet({items:args.parts,actors:[{x:0,z:0,attach:args.attach}]});
}

export function validPrint(spec) {
  return spec?.art===undefined || validTexture('svg:'+spec.art);
}
// Used by the editor and by MCP diagnostics for other valid rows. Exactly
// the same solid rules must run on either side of the connection.
export function solidProblem(row,index){
  const message=checkSolid(row);
  if(!message)return;
  const fields=['handle','opening','wall','bevel','profile','radius','depth','thickness','arc','spokes','turns','taper'];
  const field=fields.find(k=>row[k]!=null&&message.toLowerCase().includes(k))??
    fields.find(k=>row[k]!=null)??'kind';
  const path='/items/'+index+'/'+field;
  if(field==='bevel'&&row.kind==='box'&&!row.wall&&!row.opening){
    const max=Math.min(...primitiveSize(row))/2;
    return {path,message:'Box bevel must be 0 or between .0001 and '+max+' m.',maximum:max};
  }
  return {path,message};
}

// Report independently correctable field mismatches together. Both the
// strict editor validator and the MCP draft diagnostics use this list.
export function itemConflicts(row,index){
  const issues=[];
  const wrong=(field,message)=>{
    const path='/items/'+index+'/'+field;
    issues.push({path,keyword:'incompatible',message,changes:{[path]:null}});
  };
  if(row.roofShape!=null&&!['roof','apartment'].includes(row.kind))wrong('roofShape','Use roofShape only with roof or apartment.');
  if(row.height!=null&&(!['column','cylinder','cone','pole','lamp'].includes(row.kind)||row.size))
    wrong('height','height requires a cylinder, cone, lamp, pole or column. Choose radius + height or size.');
  if(row.panel&&(row.kind!=='box'||row.opening||row.wall))wrong('panel','Use panel on a solid box.');
  if(row.cut!=null&&!['cloth','banner'].includes(row.kind))wrong('cut','Use cut only with cloth or banner.');
  if(row.crown!=null&&row.kind!=='arch')wrong('crown','Use crown on an arch.');
  if(row.surround!=null&&row.kind!=='arch')wrong('surround','Use surround on an arch.');
  if(row.infill!=null&&row.kind!=='arch')wrong('infill','Use infill on an arch.');
  if(row.stock!=null&&row.kind!=='shelf'&&!(row.kind==='arch'&&(!row.infill||row.infill==='shelves')))
    wrong('stock','Use stock on a shelf or an arch with shelves.');
  if(row.steps!=null&&row.kind!=='steps')wrong('steps','Use steps on a staircase.');
  if(row.empty!=null&&row.kind!=='tray')wrong('empty','Use empty only for trays.');
  if(row.standoff&&row.kind!=='beam')wrong('standoff','Use standoff only on a beam.');
  if(row.end&&row.kind!=='beam')wrong('end','Use end for a beam.');
  if(row.radius!=null&&!['beam','pipe','coil','ring','cylinder','cone','pole','lamp','sphere','column'].includes(row.kind))
    wrong('radius','Use radius for beam, coil, pipe, ring, cylinder, cone, lamp, pole, column or sphere.');
  return issues;
}

export function checkSet(plan) {
  if(plan.dialogue){
    const pair=plan.dialogue.actors.map(i=>plan.actors?.[i]);
    if(pair.some(a=>!a||a.repeat>1))return 'El diálogo necesita dos personajes individuales que existan en actors.';
    if(pair.some(a=>a.targets))return 'Para el diálogo deja las manos libres de objetivos fijos. Puedes usar attach.';
    if(Math.hypot(pair[0].x-pair[1].x,pair[0].z-pair[1].z)<.5)return 'Separa a los dos interlocutores al menos medio metro.';
  }
  if(['duo','first','second'].includes(plan.framing)&&!plan.dialogue)return 'Este encuadre necesita dos personas en diálogo.';
  let count=0,people=0;
  for (const list of [plan.actors,plan.items]) for (const row of list ?? []) {
    const n=row.repeat??1;
    if(!row.def)count+=n;
    if(!validPrint(row.finish)||!validPrint(row.fabric))return 'Use a filled 32x32 SVG path for art.';
    if(row.kind==='copy'?!row.of:row.of)return 'Use kind copy and of together.';
    if(list===plan.items){
      if(row.fixed&&!row.def)return 'fixed needs a member of a definition. A free-standing support is already stationary.';
      if(row.fill){
        const path='/items/'+list.indexOf(row)+'/fill';
        const {cols=1,rows=1,layers=1,margin=0}=row.fill;
        if(!['box','counter','table'].includes(row.kind)||row.pitch||row.roll)
          return path+' needs a horizontal box, counter or table. Use yaw only.';
        if(cols*rows*layers>36)return path+' allows at most 36 copies across all layers.';
        const [width,,depth]=primitiveSize(row);
        if(Math.min(width,depth)-2*(margin+(row.wall??0))<.001-1e-10)return path+' needs a smaller margin measured from the inside edges.';
      }
      const invalid=solidProblem(row,list.indexOf(row));
      if(invalid)return invalid.path+': '+invalid.message;
      const [issue]=itemConflicts(row,list.indexOf(row));
      if(issue)return issue.path+': '+issue.message;
    }
    if(row.kind==='room'&&row.size?.some(v=>v<1))return 'Room dimensions must be at least one metre.';
    if(row.kind==='beam'){
      const [x,y,z]=row.end??[];
      const u=x-row.x,v=y-(row.y??0),w=z-row.z;
      const length=Math.hypot(u,v,w);
      if(!row.end||length<.01)return 'Each beam needs a distinct end [x,y,z].';
      if(row.standoff){
        const [a,b,c]=row.standoff;
        const clearance=Math.hypot(v*c-w*b,w*a-u*c,u*b-v*a)/length;
        if(clearance<.01-1e-10)return 'A beam standoff needs at least 1 cm perpendicular to the bar.';
      }
    }
    if (list===plan.actors) people+=n;
    if(n>1 && !row.scatter && !row.step?.some(Boolean) && !row.around)return 'Repeated items need scatter, around or step.';
    if([row.step,row.scatter,row.around].filter(Boolean).length>1)return 'Choose one repeat method per row.';
    const start=row.step?.length===3?[row.x,row.y??0,row.z]:[row.x,row.z];
    if (row.step?.some((s,i)=>Math.abs(start[i]+(n-1)*s)>240)) return 'Row too long.';
  }
  if (people>28 || count>170) return 'Use at most 28 people and 170 objects.';
  if(plan.hero!=null&&!heroRow(plan.items,plan.hero))
    return 'Use the unique label of a placed item or its zero-based items index for hero.';
  const invalid=checkAssembly(plan)??checkTargets(plan)??checkWatch(plan);
  if(invalid)return invalid;
  let length=0;
  for (const path of plan.paths??[]) {
    const sectionError=checkPathSection(path);
    if(sectionError)return sectionError;
    for(let i=1;i<path.points.length;i++) {
      const [x,z]=path.points[i-1], [xx,zz]=path.points[i];
      const d=Math.hypot(xx-x,zz-z);
      if (d<.1) return 'Consecutive points must differ.';
      length+=d;
    }
  }
  if (length>750) return 'Use shorter paths (750 m total).';
  if (!length && !count) return 'Place a copy of your definition or add items, actors or paths.';
  const camera=completeCamera(plan);
  if (camera && Math.hypot(...camera.slice(0,3).map((v,i)=>v-camera[i+3]))<.1)
    return 'Separate the camera and target.';
}

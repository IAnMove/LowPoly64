import { volumeChoice } from './stage-gap.js';
import { buildChoice } from './build-choice.js';
import { stageGuide, formGuide, tailoringGuide, wantsDialogue } from './stage-guide.js';
import { isGameArt } from '../shared/game-art.js';
import { realmGuide, realmExample } from './realm-guide.js';
import { portraitWords, portraitChoices } from './portrait-words.js';
import { direction, portraitGuide, visageBrief } from './art-direction.js';
import { positionChoices, lineChoices, offsetChoices, dimensionChoices } from './scene-line.js';
import { innerWallChoice, mountingChoices, sceneRows, portraitRows, themeColors } from './scene-rows.js';
import { retroSchemas } from '../retro/contract.js';
import { validatedPlan } from '../retro/plan-file.js';
import { assembleDirect, assembleDrawing } from './direct-program.js';
import { drawingGuide } from './drawing-guide.js';
import { drawingProgram } from '../objects/free-drawing.js';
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
const tailorBrief='Overcoat or tunic: hem 0..1 (hip to ankle), flare 0..1. Coat collar stand|lapels|scarf. For finery layer epaulets, cape or earrings.';
const paintedPerson=[
  tailorBrief,
  'Required face:"custom", outfit, name. '+enums(actor,'outfit frame jaw skin cut expression pose prop gesture hat'),
  'Optional yaw, look -65..65, nod -30..40, twist -55..55, color, accent, pants, hairColor, skinColor. gear is an array of up to 5 from '+actor.gear.items.enum.join('|')+'.',
  'Optional fabric:{pattern,ink,tiles(1..12)}. '+enums(actor.fabric.properties,'pattern')+'.',
].join(' ');
const person = [
  'Person: name (short), face and outfit required. Choose specific hair, expression, pose and clothing colors.',
  enums(actor,'face outfit expression build frame hair cut hat skin pose prop gesture shoes bottom sleeves jaw'),
  'Optional color,accent,pants,hairColor,skinColor, yaw (0 faces +Z, 90 faces right),look (-65..65), nod (-30..40), twist (-55..55), scale (.55..1.35), gear (array of up to 5 from '+actor.gear.items.enum.join('|')+').',
  'Optional fabric:{pattern,ink,tiles(1..12)}. '+enums(actor.fabric.properties,'pattern')+'.',
].join(' ');
const example = {
  actor:{name:'Eco',program:[
    'shell=form(.92,1,.76,.62,.48,.12) | paint(#407A8A)',
    'mask=form(1.35,.95,.84,.42,.49,.05) | top(shell) | paint(#F4DEAA) | eyes(#234869,.4,.1,.36,.33,.2) | mouth(#652338,-.37,.42,.08)',
    'crest=cone(.2,.3,.2) | top(mask) | inset() | paint(#245471)',
    'paw=form(.38,.25,.52,.86,.54,.24) | at(-.26,-.56,.12) | pair() | paint(#B3453B)',
    'elbow=sphere(.18) | at(.43,.2,0) | paint(#307A88)',
    'claw=bevel(.21,.19,.28) | at(.78,.32,.2) | paint(#B3453B)',
    'limb=rod(elbow,claw,.18,.12) | paint(#307A88)',
  ]},
  human:{era:'ps2',light:'warm',shot:'bust',name:'Alba',face:'freckles',outfit:'work',color:'#21636F',cut:'bun',
    expression:'grin',gear:['glasses','scarf'],gesture:'wave'},
  set:{era:'ps1',light:'dusk',ground:'paving',world:{palette:'gold',horizon:'city',weather:'clear'},
    camera:[3,2,6,0,1,0],hero:'Quiosco',items:[
      {kind:'kiosk',label:'Quiosco',x:0,z:-1,color:'#A83928'},
      {kind:'lamp',x:-2,z:0,repeat:2,step:[4,0]},
    ],actors:[{x:0,z:1,face:'gentle',pose:'walk',outfit:'jacket',color:'#247995'}]},
  object:{name:'Portillo',program:['style(works)','hull=bevel(2,1.3,.85)',
    'port=porthole(.83,.83,.2) | front(hull,-.68,0) | spin(5s,z)',
    'plate=tile(hull,front,.7,.5,.7,.23) | print(sign,PORT)',
    'bolt=sphere(.12) | front(hull,.55,-.4)',
    'ball=sphere(.19) | at(.82,.08,.72) | paint(#F4573E)',
    'lever=rod(bolt,ball,.07) | paint(#8999A9)']},
};

const assembly = [
  'Output name and program (JSON array of strings). One ASCII id=shape(w,h,d) | modifier() per string. Flat calls only, never nest shapes. Every | must be followed by a call with parentheses. Full sizes >=.01. Only the calls below.',
  'Shapes: box bevel taper pyramid wedge cylinder cone sphere hex ring. Use bevel(w,h,d) for softened edges. Cylinders point up Y, rotate(90,0,0) faces front. profile(w,h,d,r1,r2,r3,...) sculpts a closed solid with 3-8 radii bottom to top (0..1). For a vessel add | open(top).',
  'form(w,h,d,base,top,bend) joins 5 rings. End widths base/top 0..1 (.25 round, .85 flat). Optional bend -1..1 pushes base forward (+Z). Optional seventh value 0..1 squares the section. Choose 3 main colors and a small bright accent. Use descriptive IDs like leatherBag or brassRim. The editor paints surfaces. Optional | material(cloth|leather|fur|skin|metal|wood|glass|rubber|paint|leaf|stone|paper).',
  'Use | at(x,y,z) OR mount on an earlier part. front(p,u,v) is +Z (u right,v up). back is -Z. top(p) is +Y, bottom(p) is -Y (u right,v forward). left/right use u forward,v up. u,v=-1..1 align edges, default 0. Mounts touch bounding boxes. ALWAYS add | surface() on curved supports, especially off-center details, or | inset() to embed half the part. | rotate(x,y,z) degrees. | tip(p,top) or tip(p,bottom) touches a tilted local end. | pair() mirrors X about parent or origin. Never pair separate L and R.',
  'Color with | paint(#RRGGBB). No comments or alternatives. One paint and one = per part. For fitted trim use band(parent,.2,.3) with heights 0..1. Band fits all copies of a box, bevel, sphere, cylinder, cone, ring, form or profile.',
  'Use existing IDs only for links. First "knob=sphere(.12) | right(case) | gap(.28)" then "link=rod(case,knob,.04)". Use gap ONLY if bridged by a link. A rod has no mount. rod(a,b,.2,.13) tapers. beam(a,b,.04) is square. rod(a,center,b,base,.04) targets local base or tip. For curves use ONLY numbers: curve(diameter,x,y,z,x,y,z,...).',
  'Paint directly on a shape with | oval(#hex,x,y,w,h) or | ink(#hex,thickness,x,y,x,y,...) for 2..12 points. Local FRONT xy -1..1. No geometry cost.',
  'Only for requested motion: use | spin(6s,z) on an asymmetric rotor so movement shows. For a group use | hinge(3s,z,pin,-30) | carry(lid,tag) with a fixed part pin. List moving details once. Max 8 moving names.',
  'Repeat around the CENTER of a compact hub: blade=bevel(.13,.4,.06) | around(hub,6,z). Use z to face front or y to face up. For a fan on a stand put its hub at the top first, never repeat around the long support.',
];
const objectGuide = [
  'Model the individual prop in 14-26 parts, as a handcrafted game asset in the requested style. Make each shape hold together from several angles. Preserve the requested features and color placement. Use fitted rims, panel lines, one legible graphic, small fasteners and one asymmetric functional detail. Contrast matt paint with reflective surfaces. Design the focal detail large enough to read at thumbnail size.',
  ...assembly,
  'Prefer mounting ALL details, not at(). disc(parent,face,u,v,diameter,depth) sits flat facing out. tile(parent,face,u,v,width,height) makes a thin panel. Use left/right for sides, front/back, top/bottom. Width,height in metres. E.g. dial=disc(boxId,front,-.5,.1,.4,.06) | pair().',
  'Make functional layers shallow. Mount details on the part directly below (inset on rim, rim on plate). A lens, dial or button has a thin dark outer cylinder, a smaller inset and a glint. Reuse exact IDs for all supports. For frames or supports place compact joints then connect each consecutive pair with beam(A,B,.08). Connect a tilted end using rod(C,center,endPart,tip,.06). Use curve for a flexible loop with both ends INSIDE the case.',
  'Vehicles: long axis Z, nose +Z. Use 2 rows of disc(body,left,u,-.92,diameter,depth) | inset() | pair() with u=+.68 then -.68 for four tires. Give the cabin contrasting glass tile(cab,left,...) | pair() and tile(cab,front,...). Layer roof details with top() on their actual support. Front lights are paired discs. No at() except body and cable endpoints.',
  'Optional first line style(id) sets palette. Optional component() names after each style below:',
  ...Object.entries(STYLES).map(([id,f])=>id+' '+f.components.join(' ')),
  'Repeated detail example: slot=box(.03,.24,.02) | front(case,0,0) | row(6,x,.07) | paint(#223344). Row is centered. Keep count times spacing inside its parent. On a box add | print(sign,TEXT) up to 12 letters. Ring faces +Z already.',
];

const characterGuide = [
  'Sculpt a character from 20-34 parts. Face +Z. Invent the silhouette and pose. Outer clothing IS the torso, centered at origin. People: torso .82 wide by 1 high, head .59 high, legs plus boots 1.26 high. Use head=portrait(w,h,d,jaw,cheek,boxiness) with traits 0..1. Mount on top of the highest clothing. Avoid stacking multiple torsos.',
  ...assembly,
  'For mascots make the head even wider than the torso. Pose rounded ears using top(head,-.66,0) | inset() | pair(). For human hair, hair=drape(head,.8,-.6) fits around the face. First number is length .5..2, second is sweep -1..1. Add asymmetric bangs in front at the forehead corners with form and mark. Layer cuffs and trim with band.',
  'Legs: use two rounded trouser legs from bottom(torso,-.54,0) | pair(). Mount shoe(w,h,d) from bottom(legs) | pair() with projection along +Z. Never start two legs at a single point. Avoid spindly sticks. When a part is paired use | pair() on each child too (except band).',
  'Set shoulders just inside the torso, hands OUTSIDE. Place both ends first. Use rod(shoulder,hand,.21,.15) | pair() when BOTH ends are paired. Mount a held object directly on a hand away from the face. For a handle use rod(hand,prop,.05).',
  'Paint human or anime faces on ONE head line ending with | eyes(#iris,spread,y,w,h,tilt) for two detailed eyes centered at ±spread, AND | mouth(#hex,y,width,smile,opening) for lips. Front XY -1..1. Try spread .38, y .12, w .36, h .3. Tilt -1..1. Mouth near y=-.35, smile -.12.. .12, opening 0.. .2. Use ink for nose and scars. No separate eye parts.',
  'For raised details: extrude(w,h,d,x,y,x,y,x,y,...) uses a simple XY outline. spot(parent,u,v,width,height) embeds an oval. stroke(parent,thickness,u,v,u,v,...) follows the surface. Keep points inside. Keep a muzzle small, LOW and inset via | mark(head,0,-.38). Use tip(arm,bottom) for a hand on a hanging arm.',
];
const instructions = {
  set:[
    'Design an original, playable-looking retro diorama of the request. Start with a clear focal silhouette assembled from real parts. Aim for 18-32 item rows. Layer foreground detail, action and distant scenery. Use contrasting materials, lit signs and repeated details. Do not copy the example. All animals, machines and unique buildings are assembled from items. For any object outside the kind list combine primitives and profiles, never invent a kind. Show the full focal point.',
    'Root fields: '+eras+' '+enums(scene,'ground')+'. world is an object with '+enums(scene.world.properties,'theme palette horizon weather art sun orbit')+'. psx for dither, ps2 for painted portraits, cel for anime, ink for comics, wash for gouache, noir for etching. Omit art for natural realism. Optional integer seed 0..2147483647.',
    'camera:[eyeX,eyeY,eyeZ,aimX,aimY,aimZ] looking mainly toward -Z, fov 30..64. Frame generously. hero is a unique placed item label. For a moving object optionally use swing:{pivot:label,axis:"yaw",degrees:360,seconds:6} to spin a labeled solid or copy, OR slide:{part:label,by:[0,1,0],seconds:4} to translate it.',
    'items is an array. Every item has kind,x,z. Optional y (base height unless centered below), label (max 40 chars), yaw,scale (.08..5), color,trim,glow (0..3),opacity (.05..1),material,finish. Repeat with repeat (2..12) AND step:[dx,dz]. Omit empty arrays. Do not repeat a hero or pivot. Every dimension must be positive.',
    enums(item,'kind material')+'.',
    'size:[width,height,depth] in metres. Box, cylinder, cone, sphere are CENTERED on [x,y,z]. For boxes optional panel=port|dial|vent|arch|grid|console. Beam runs from XYZ to end:[x,y,z], optional radius. Ring in XY with radius, thickness (tube radius), optional spokes 2..24. Box may have bevel up to half shortest side. Use radius AND height instead of size only for cylinders, cones, lamps, poles or columns. Profile solids use local profile rows: sweep [[x,y,z,radius],...] for curved bodies, lathe [[radius,y],...] from base to rim, loft [[z,xRadius,yRadius,yCenter],...] increasing z. For pipe use profile [[x,y,z],...] and radius. Extrude takes a polygon profile [[x,y],...] and depth. Positive radii. Use 2-12 points. Omit profile on primitives.',
    'Apartment with windows: size e.g. [5,4,4], optional roofShape gable|hip|spire|dome. Sign: size and finish:{text:"SHOP",ink:"#E2CB84"}. Short text <=16. For surfaces finish:{pattern,ink,tiles(1..12)}. '+enums(item.finish.properties,'pattern')+'.',
    'Use group:"uniqueName" on every connected piece of the main subject (e.g. body plus wings). Still use world coordinates. Put side scenery well to either side, away from the hero. A crag has its flat TOP at y, extends DOWN by size[1]. Place trees and buildings at the crag TOP y inside its XZ footprint. Put house bases, lamps and all trees on solid ground. A walk path is ground paint. Use box for boards and decks. Tray is a food tray.',
    'Reusable copies: give real shapes the same def string in local coordinates then place with one {kind:"copy",of:"groupName",x:0,z:0}. No kind def. Prefer direct rows. Optional paths array of {kind,points:[[x,z],[x,z]],width}. '+enums(scene.paths.items.properties,'kind')+'.',
    'Optional actors array: people only, add x,z to each. y means foot height. Use targets:{rightHand:label} for reaching an item. '+person,
  ],
  actor:characterGuide,
  human:[
    'Design a single expressive retro character with a memorable silhouette, an intentional pose, a coordinated palette and distinct features. '+eras+' '+enums(actor,'shot')+'.',
    person,
    tailorBrief,visageBrief+' Optional world:{art,theme,horizon,weather}. '+enums(scene.world.properties,'art theme horizon weather')+'.',
    'Optional '+enums(actor,'faceArt ears noseShape teeth facialHair')+'. For a fantasy character combine ear shape, skinColor and gear. Optional headScale .8..1.7, armScale .7..1.4, legScale .6..1.3. Add features:{eyes,nose,mouth,iris,marks}. For eyes,nose,mouth choose from '+actor.features.properties.eyes.enum.join('|')+', iris hex, marks an array up to 4 distinct choices from '+actor.features.properties.marks.items.enum.join('|')+'.',
  ],
  object:objectGuide,
};

export function revisionGuide(profile,legacyHuman=false) {
  if (legacyHuman) return [common,...instructions.human].join('\n');
  if (profile==='set') return [common,...instructions.set.slice(1)].join('\n');
  if (!['object','actor'].includes(profile)) throw Error('Tipo de plano desconocido.');
  return [common,...assembly.slice(1),...instructions[profile].slice(assembly.length+1)].join('\n');
}

// Cheap models spend less of the reply reproducing the tool catalogue
// when static builds get a small, task-specific geometry vocabulary.
// Keep the full guide available for manual clients and visual revisions.
const motionWords=/\b(?:anim\w*|mov\w*|gira\w*|gir[oe]s?|rotat\w*|spin\w*|swing\w*|action|oscil\w*|vueltas?|abat\w*|abrir|abre|sube|circul\w*|funcion\w*|desliz\w*|loop)\b/i;
const vehicleWords=/\b(?:auto|coche|camion\w*|furg\w*|bici\w*|van|camper|bus|autobus|caravana|automovil|tren|motos?|motociclet\w*|motorcycles?|motorbikes?|vehicul\w*|autos|automoviles|autobuses|automobiles?|truck|wagon|car|bike|trike|kart|tyres?|ruedas?|tires?|wheels?|vehicle)\b/i;
const designTips={
  object:[
    'Handcraft one distinctive game prop, readable from three angles. Plan 3 big masses first, contrasting functional layers second, lettering, fasteners and glints last. 15-26 parts. A bevel has a rectangular footprint. Form is OVAL like a pear. Use bevel for cases, roofs and machines.',
    'Use actual mounts instead of at() for details. tile(p,face,u,v,width,height) is a thin plaque. disc(p,face,u,v,diameter,depth) sits flat facing outward. face=front|back|left|right|top|bottom. Sizes in metres. Use stacked discs to recess a dark dial or glass lens inside a bright rim. For trim use band, NOT an oversized box. Every part must touch its support.',
    'Row of slots: slot=box(.03,.24,.02) | front(case) | row(6,x,.07). Add a short printed label to a box or tile with | print(sign,PORT). ring(.6,.6,.07) faces front: width and height are the outside diameter, depth is thin. For a slot make the depth shallow or use ink. Keep lettering clear. Avoid floating cables.',
  ],
  actor:[
    'Invent a memorable game character, 20-30 parts. Face +Z. Use one clothed torso at the origin. People: torso .82 wide by 1 high, legs and boots 1.26 high. Head .59 high (.78 for JRPG or 1.14 for chibi). Animal mascots: head wider than body. Favor expressive curves and an asymmetric pose.',
    'Use top(torso) for the head, NEVER inset the head. Human head=portrait(w,h,d,jaw,cheek,boxiness) with traits 0..1 e.g. portrait(.49,.59,.48,.44,.61,.28). Append | eyes(#iris,.38,.1,.4,.32,.12) | mouth(#lips,-.36,.41,.09,.03) on the SAME head line. Customize spread,y,w,h,tilt and mouth y,w,bend,opening. Ears via right(head,0,-.08) | inset() | pair(). hair=drape(head,.83,-.5) fits the scalp, drop .5..2, sweep -1..1. Add asymmetric bangs with | mark(head,.58,.64).',
    'Animal face: spot(parent,u,v,w,h) embeds an oval. Mount pupils on the eye with spot and pair both. Muzzle LOW via | mark(head,0,-.38). Ears: top(head,-.66,0) | inset() | pair(). stroke(parent,thickness,u,v,u,v,...) follows the surface.',
    'Place separated legs with bottom(torso,-.6,0) | pair() then shoe(w,h,d) | bottom(legs) | pair(). Toes face +Z. Mount paired shoulders onto the sides of the outfit. Place hands before arms. hand=sphere(.18) | right(shoulder) | move(0,-.57,.29) then arm=rod(shoulder,hand,.21,.14). Repeat pair() on a child mount when its parent is paired. Fit a small prop to a visible hand.',
  ],
};
function briefGuide(profile,brief) {
  const idea=brief.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const animated=motionWords.test(idea);
  if(profile==='set') {
    const [opening,world,camera,items,kinds,shapes]=instructions.set;
    return [
      opening.replace('18-32','16-26'),
      'Compose a coherent small place in 3 planes. 1. Large focal object and one person at different x. 2. Functional supports and small details in contact. 3. Distant landscape comes from world.horizon, never floating props. Keep the sky clear. Spend rows on silhouette and asymmetry, not filler. Limit each JSON row to useful fields.',
      world,camera.split(' For a moving')[0]+(animated?' '+camera.slice(camera.indexOf('For a moving')):''),
      items,kinds,shapes,
      'Assign the SAME group string to all pieces of a custom main object, XYZ remain world coordinates. Use hero ONLY if an item has that exact label. Include the main subject as actual geometry. A sign alone cannot stand in for it. Do not group the floor, actors or background with it. Crag Y is its flat TOP. Place trees and buildings on dry ground, paths only on land. Box for slabs. Tray includes food. A cabin is 6x5x5 with its own roof. For custom buildings use apartment with size [5,4,4] and optional roofShape gable|hip|spire|dome.',
      'A sign uses finish:{text:"SHOP"} max 16 letters. Colored box surfaces can use finish:{pattern,ink,tiles:3}. '+enums(item.finish.properties,'pattern')+'. Texture broad areas. Kiosk spans 3.75x2.7x2.9. Put a sign above its awning.',
      'Optional actors:[{x,z,face,outfit,pose,color,accent,yaw}]. Feet start at y=0. '+enums(actor,'face outfit pose hat')+'. Optional hair,skin and gesture: '+enums(actor,'hair skin gesture')+'. Turn actors toward the action. Keep hands away from faces.',
      'Optional paths:[{kind,points:[[x,z],[x,z]],width}]. '+enums(scene.paths.items.properties,'kind')+'. Boards is a fence. Use walk for a footpath.',
    ];
  }
  if(!designTips[profile]) return instructions[profile];
  return [
    ...designTips[profile].slice(0,1),...assembly.slice(0,7),
    ...(animated?[assembly[7]]:[]),
    ...designTips[profile].slice(1),
    ...(profile==='object' ? [
      'Optional first line style(id) sets palette. id: '+Object.keys(STYLES).join('|')+'.',
      assembly[8],
      ...(vehicleWords.test(idea)?[
        'Road vehicles: bevel lower hull, bevel upper cabin stacked via top(hull). +Z forward, Z length > X width. Glass is thin tiles on the cabin, roof via top(cabin), roof items via top(roof). Side tire example: tire=disc(hull,left,.66,-.91,.7,.27) | inset() | pair() | paint(#292733). Rear pair with u=-.66. Give both axles hubs and add paired headlights on the LOWER hull front below glass.',
      ]:[]),
    ]:[]),
    'Check each line: one =, no nested calls, names already defined. band is its own shape. ink, oval, material and print go AFTER | on a solid. Use open(top) on a profile. Output JSON only.',
  ];
}

const staticProp={name:'Brújula',program:[
  'base=bevel(1.62,.35,1.42) | paint(#144C41)',
  'dial=disc(base,top,0,0,1.24,.09) | paint(#B98444)',
  'face=disc(dial,top,0,0,1.12,.025) | paint(#FADF9A)',
  'needle=bevel(.08,.05,.85) | top(face) | rotate(0,30,0) | paint(#D34938)',
  'pin=sphere(.13) | top(needle) | inset() | paint(#DDC46D)',
  'badge=tile(base,front,0,0,.68,.19) | print(sign,NORTH)',
]};

export function directInstructions(profile,legacyHuman=false,brief='',theme,options={}) {
  if(options.free)return drawingGuide(profile,direction(profile,brief,undefined,options).art,options.technique,options.maxTokens);
  if (legacyHuman && profile==='actor') profile='human';
  if (!Object.hasOwn(instructions,profile)) throw Error('Elige escena, personaje u objeto.');
  const request=direction(profile,brief,theme,options);
  const {human,art,era}=request;
  if(human){
    const custom=['psx','dreamcast','n64'].includes(art)||!request.fantasy;
    return [common,...portraitGuide(request,paintedPerson,brief),...(custom?
      [tailoringGuide,formGuide,'Use builds and wear to sculpt signature details for this person. Use at most 24 local shapes and 4 attachments. No items, no actors array.']:[])].join('\n');
  }
  if(profile==='set'&&request.fantasy&&!wantsDialogue(brief)){
    const sample={...realmExample,era,world:{...realmExample.world,art}};
    if(request.theme)sample.world.theme=request.theme;
    return [common,...realmGuide(request.theme,art),'Syntax only. Invent the scene: '+JSON.stringify(sample)].join('\n');
  }
  if(profile==='set'&&brief)return [common,stageGuide(request,brief,motionWords.test(brief))].join('\n');
  const guide=brief ? briefGuide(profile,brief) : instructions[profile];
  let sample=brief && profile==='object' && !motionWords.test(brief) ? staticProp : example[profile];
  const look=[];
  if(profile==='set'&&art){
    sample={...sample,era,world:{...sample.world,art}};
    look.push('Required era "'+era+'" and world.art "'+art+'".');
    if(era==='ps2')look.push('Give a foreground actor a haircut, iris, expressive brows and a print. '+visageBrief);
  }
  if((profile==='object'||profile==='actor')&&art==='ps2')
    look.push('PS2 painted finish applied locally. Use material for each surface, inset details, three controlled colors and a small warm highlight.');
  if((profile==='object'||profile==='actor')&&isGameArt(art)) {
    look.push('Local '+art+' rendering. Layer bevels, fitted bands and recessed features. Use | material(metal|paint|glass|cloth|leather|rubber|wood|stone|light) on key parts. For fine detail add | detail(panel) to a case, or detail(vents|grip|wrap|flute|inlay|scales|circuit,count,#hex) with optional count 1..24 and ink, e.g. detail(inlay,5,#deb569). Keep broad quiet areas. Use a single luminous accent.');
  }
  return [common,...guide,...look,'Minimal syntax example only. Invent the requested design: '+JSON.stringify(sample)].join('\n');
}

// A single direct request has no tool-retry loop. Accept common JSON spelling
// variants without dropping unknown parts, properties or supports.
// Always pass the resulting plan through the exact editor validators.
function canonical(value, spec, path, edits) {
  function mark() { edits.push(path); }
  if (typeof value === 'string') {
    if(value==='nothing'&&path.endsWith('/prop')&&spec.enum?.includes('none')){
      mark();return 'none';
    }
    if (spec.enum) {
      const alias=path.endsWith('/pattern')?{plank:'wood',planks:'wood',stripes:'stripe',bricks:'brick',tiles:'grid'}:
        path.endsWith('/outfit')?{overall:'overalls',coveralls:'coverall',uniform:'work'}:null;
      const key=value.trim().toLowerCase();
      if(alias&&Object.hasOwn(alias,key)&&spec.enum.includes(alias[key])){
        edits.push(path+' · '+value+' → '+alias[key]);
        return alias[key];
      }
      // Only a unique spelling in a short list of appearance values.
      // Names, IDs, colours, mounts and shape kinds are never guessed.
      if(/\/(?:cut|outfit|expression|frame)$/.test(path)&&/^[a-z]{5,19}$/.test(key)&&!spec.enum.includes(key)){
        const matches=spec.enum.filter(s=>typeof s==='string'&&s.length===key.length-1&&
          [...key].some((_,i)=>key.slice(0,i)+key.slice(i+1)===s));
        if(matches.length===1){
          edits.push(path+' · '+value+' → '+matches[0]);
          return matches[0];
        }
      }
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
  if(spec.properties===actor||/^\/actors\/\d+$/.test(path)) {
    portraitWords(out,path,edits,actor.features.properties.eyes.enum);
    if(actor.pose.enum.includes(out.gesture)&&(!out.pose||out.pose==='stand'||out.pose===out.gesture)){
      out.pose=out.gesture;delete out.gesture;
      edits.push(path+'/gesture → pose');
    }
    if(Array.isArray(out.attach)&&out.attach.some(pin=>pin?.slot==='head'&&pin.fit)&&['cap','beanie','peaked','flat'].includes(out.hat)){
      out.hat='hair';
      edits.push(path+'/hat · usar la pieza personalizada');
    }
    // Standalone display names can have a subtitle. Never rename a
    // referenced scene item, actor or a name containing invalid characters.
    if(!path && typeof out.name==='string' && out.name.length>actor.name.maxLength &&
       out.name.length<=100 && new RegExp(actor.name.pattern).test(out.name)) {
      const [short,subtitle]=out.name.split(/,\s+|\s+[-–—]\s+/,2).map(s=>s.trim());
      if(short && short.length<=actor.name.maxLength && subtitle) {
        out.name=short;
        edits.push('/name · nombre sin subtítulo');
      }
    }
    if(['overcoat','tunic'].includes(out.outfit) && out.coat && typeof out.coat==='object' &&
       !Array.isArray(out.coat) && Object.keys(out.coat).length &&
       Object.keys(out.coat).every(k=>['hem','flare','collar'].includes(k) && !Object.hasOwn(out,k))) {
      Object.assign(out,out.coat);
      delete out.coat;
      edits.push(path+'/coat · separar medidas y cuello');
    }
    for (const field of ['hair','skin']) {
      const color=out[field+'Color'];
      if(out[field]===field && typeof color==='string' && /^#[\da-f]{6}$/i.test(color)) {
        delete out[field];
        edits.push(path+'/'+field+' · usar '+field+'Color');
      }
    }
  }
  if(path==='/world' && typeof out.theme==='string' && !spec.properties.theme.enum.includes(out.theme)) {
    // A landscape accidentally put in the palette slot. Preserve explicit
    // artistic direction and let a conflicting horizon fail validation.
    const scenery={coast:'sea',beach:'sea',ocean:'sea',forest:'pines',mountains:'peaks'};
    const horizon=Object.hasOwn(scenery,out.theme)?scenery[out.theme]:out.theme;
    if(spec.properties.horizon.enum.includes(horizon) && (!Object.hasOwn(out,'horizon')||out.horizon===horizon)) {
      delete out.theme;
      out.horizon=horizon;
      edits.push('/world/theme → /world/horizon');
    }
  }
  const move=(from,to)=>{
    if (Object.hasOwn(out,from) && !Object.hasOwn(out,to)) {
      out[to]=out[from];
      delete out[from];
      edits.push(path+'/'+to);
    }
  };
  if(spec===scene.swing && typeof out.axis==='string' && ['x','y','z'].includes(out.axis)) {
    out.axis=({x:'pitch',y:'yaw',z:'roll'})[out.axis];
    edits.push(path+'/axis · '+out.axis);
  }
  if(/^\/actors\/\d+$/.test(path) && out.expression==='gentle') {
    out.expression='smile';
    edits.push(path+'/expression · gentle → smile');
  }
  if (spec.properties===item) {
    // The operation and its required parameter must agree. Avoid guessing
    // colours or replacing a known shape with a different one.
    if(typeof out.kind==='string'&&!item.kind.enum.includes(out.kind)&&/^[a-zA-Z]+$/.test(out.kind)){
      const implied=out.of&&!out.size?'copy':out.roofShape&&out.size?'roof':null;
      if(implied){
        edits.push(path+'/kind · '+out.kind+' → '+implied);
        out.kind=implied;
      }
    }
    move('type','kind');
    move('name','label');
    // Keep the entire item and its authored dimensions. Only translate
    // familiar material names, a regular plural or a dimensioned crate.
    if (typeof out.kind==='string') {
      const kind=out.kind.toLowerCase();
      const singular=kind.endsWith('s') ? kind.slice(0,-1) : '';
      if (['box','sphere','cone','cylinder','ring'].includes(singular)) {
        out.kind=singular;
        edits.push(path+'/kind · '+kind+' → '+out.kind);
      } else if (['crate','door'].includes(kind) && Array.isArray(out.size) && out.size.length===3) {
        out.kind='box';
        edits.push(path+'/kind · '+kind+' → box');
      }
    }
    if(out.kind==='rosette'&&out.size===undefined&&Number.isFinite(out.radius)&&out.radius>0&&out.radius<=55&&
        Number.isFinite(out.depth)&&out.depth>0&&out.height===undefined&&out.width===undefined){
      out.size=[out.radius*2,out.radius*2,out.depth];
      delete out.radius;
      delete out.depth;
      edits.push(path+'/size · diámetro y fondo del rosetón');
    }
    if(out.kind==='coil'&&!out.size&&out.radius>out.thickness&&out.radius<=3&&out.thickness>=.004&&
        !out.profile&&out.turns==null){
      out.size=[out.radius*2,out.thickness*2,out.radius*2];
      out.radius=out.thickness;
      delete out.thickness;
      edits.push(path+'/size · convertir radio exterior y grosor en espiral');
    }
    // A cabin already includes a gabled roof. Large round solids use
    // their equivalent explicit dimensions and the usual size limits.
    if(out.kind==='crag'&&!out.size&&Number.isFinite(out.scale)&&out.scale>5&&out.scale<=27.5){
      out.size=[4,3,4].map(n=>n*out.scale);
      delete out.scale;
      edits.push(path+'/scale → size');
    }
    if(out.kind==='cabin' && out.roofShape==='gable') {
      delete out.roofShape;
      edits.push(path+'/roofShape · tejado a dos aguas integrado');
    }
    if(['cone','cylinder'].includes(out.kind) && out.size===undefined &&
       typeof out.radius==='number' && out.radius>item.radius.maximum && out.radius<=55 &&
       typeof out.height==='number' && out.height>0) {
      out.size=[out.radius*2,out.height,out.radius*2];
      delete out.radius;
      delete out.height;
      edits.push(path+'/size · diámetro y altura');
    }
    if(['pine','birch','oak','snag','rock','shard','lantern','candle','brazier','vial'].includes(out.kind)
       && out.size===undefined && Number.isFinite(out.radius)&&out.radius>0&&out.radius<=55
       && Number.isFinite(out.height)&&out.height>0&&out.height<=110){
      out.size=[out.radius*2,out.height,out.radius*2];
      delete out.radius;
      delete out.height;
      edits.push(path+'/size · diámetro y altura');
    }
    if(out.kind==='pave'&&out.material==='paving'){
      out.kind='slab';
      edits.push(path+'/kind · losa de pavimento');
    }
    const surfaces={wood:'timber',brass:'metal',iron:'metal',steel:'metal',cloth:'canvas',rubber:'leather'};
    const material=typeof out.material==='string'?out.material.toLowerCase():'';
    if (Object.hasOwn(surfaces,material)) {
      out.material=surfaces[material];
      edits.push(path+'/material · '+material+' → '+out.material);
    }
    if(out.material==='brick'&&(!out.finish||!out.finish.pattern||out.finish.pattern==='brick')){
      out.material='stone';
      out.finish={...out.finish,pattern:'brick'};
      edits.push(path+'/material · textura de ladrillo');
    }
    if(out.kind==='box'&&out.panel==='vent'&&out.finish?.pattern==='vent'){
      out.finish={...out.finish,pattern:'stripe'};
      edits.push(path+'/finish/pattern · lamas de ventilación');
    }
    if (out.material==='tiles' && out.finish?.pattern==='tiles') {
      out.finish={...out.finish,pattern:'grid'};
      edits.push(path+'/finish/pattern · tiles → grid');
    }
    if (typeof out.opacity==='number' && out.opacity>=.01 && out.opacity<item.opacity.minimum) {
      edits.push(path+'/opacity · '+out.opacity+' → '+item.opacity.minimum);
      out.opacity=item.opacity.minimum;
    }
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

// A named group is a real selection in the editor. Only substitute its
// first row when a missing hero uniquely names an existing assembly.
// Existing individual (including duplicate) labels always take priority.
function matchHero(args,fields) {
  if(typeof args?.hero!=='string' || !Array.isArray(args.items) || args.items.length>80 ||
     args.items.some(row=>!row || !row.def && (row.label===args.hero || row.of===args.hero))) return;
  const key=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const tokens=key(args.hero).split(/[\s_-]+/);
  const hits=new Map();
  for(const [i,row] of args.items.entries()) {
    if(row.def || typeof row.group!=='string') continue;
    const group=key(row.group);
    if(group===key(args.hero) || group.length>=5 && tokens.includes(group)) {
      if(!hits.has(row.group)) hits.set(row.group,i);
    }
  }
  if(hits.size===1) {
    const [[group,i]]=hits;
    args.hero=i;
    fields.push('/hero · encuadre del grupo '+group);
  }
}

// A set has one motion track. Never throw away other proposed animations
// silently. Offer only replays that pass the entire editor validator.
export function sceneChoices(source) {
  const args=source?.command==='compose_set'?source.args:source;
  const swings=args?.swing;
  if(!Array.isArray(swings)&&Array.isArray(args?.items)&&args.items.length<=80){
    const options=[];
    function propose(changes,to){
      const next={...args,...changes};
      if(changes.hero===undefined&&Object.hasOwn(changes,'hero'))delete next.hero;
      const input=source===args?next:{...source,args:next};
      try{prepareDirect('set',input);}catch{return;}
      options.push({to,input,action:'scene'});
    }
    const candidate=buildChoice(args);
    if(candidate)propose({builds:candidate.builds},candidate.to);
    const proxy=volumeChoice(args);
    if(proxy&&!options.length)propose(candidate?{items:proxy.items,builds:candidate.builds}:{items:proxy.items},
      [proxy.to,candidate?.to].filter(Boolean).join(' · '));
    // Character fields may have been placed beside the cast instead of
    // inside it. A shallow merge would leave the unwanted fields in place.
    for(const {input,to} of portraitChoices(args)){
      const clean=source===args?input:{...source,args:input};
      try{prepareDirect('set',clean);}catch{continue;}
      options.push({input:clean,to,action:'scene'});
    }
    if(options.length)return options;
    const rings=args.items.filter(o=>o?.kind==='sphere'&&o.spokes!=null&&o.thickness!=null);
    if(rings.length===1){
      const row=rings[0],name=row.label??'Pieza '+(args.items.indexOf(row)+1);
      const replace=(spec,to)=>propose({items:args.items.map(item=>item===row?spec:item)},to);
      replace({...row,kind:'ring'},name+' · usar aro con radios');
      const sphere={...row};
      delete sphere.spokes;delete sphere.thickness;
      replace(sphere,name+' · esfera sin radios');
    }
    if(!options.length){
      const fallback=themeColors(args);
      if(fallback)propose({items:fallback.items},fallback.to);
    }
    if(!options.length){
      const fix=innerWallChoice(args);
      if(fix)propose({items:fix.items},fix.to);
    }
    if(!options.length)for(const {items,to} of positionChoices(args.items))
      propose({items},to);
    if(!options.length&&!Number.isInteger(args.hero)&&!args.slide&&!args.watch)
      for(const {items,to} of lineChoices(args.items))propose({items},to);
    if(!options.length)for(const {items,to} of dimensionChoices(args.items))
      propose({items},to);
    if(!options.length)for(const {items,to} of offsetChoices(args))
      propose({items},to);
    if(!options.length)for(const {items,to} of mountingChoices(args.items))
      propose({items},to);
    // A single unfinished prop can be set aside explicitly. Only isolated
    // names with 0–2 coordinates: no code, labels, links, IDs or options.
    if(!options.length&&(!args.hero||typeof args.hero==='string')&&!args.watch&&!args.slide&&args.items.length>=8&&
       args.items.every(s=>typeof s==='string'&&!s.includes(':#'))){
      const lost=args.items.map((row,i)=>({i,row})).filter(({row})=>
        /^[a-z][a-zA-Z]{1,23}(?:\s+-?(?:\d+(?:\.\d+)?|\.\d+)){0,2}$/.test(row.trim()));
      if(lost.length===1){
        const {row,i}=lost[0];
        propose({items:args.items.filter((_,k)=>i!==k)},'Montar sin la pieza incompleta «'+row.trim()+'» · '+(i+1));
      }
    }
    if(!options.length&&typeof args.hero==='string'){
      const entries=args.items.map((row,index)=>({o:Array.isArray(row)?{...row.at(-1),kind:row[0]}:row,index})).
        filter(({o})=>o&&!o.def&&o.label===args.hero);
      if(entries.length>=2&&entries.length<=4)for(const {o,index} of entries)
        propose({hero:index},'Enfocar '+args.hero+' · '+o.kind+' '+(index+1));
      if((!entries.length||entries.length>4)&&args.camera?.length===6)
        propose({hero:undefined},'Usar la cámara sin enfocar «'+args.hero+'»');
    }
    return options.length?options:undefined;
  }
  if(!Array.isArray(swings) || swings.length<2 || swings.length>3 ||
     swings.some(row=>!row || typeof row.pivot!=='string' || row.pivot.length>40)) return;
  const choices=[];
  for(const swing of swings) {
    const next={...args,swing};
    const input=source===args?next:{...source,args:next};
    try { prepareDirect('set',input); }
    catch { return; }
    choices.push({to:swing.pivot,input});
  }
  if(new Set(choices.map(c=>c.to)).size===choices.length) return choices;
}

export function prepareDirect(profile, input, edits=[], {free=false,art,technique,brief=''}={}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Se esperaba un objeto JSON.');
  if(free && !Object.hasOwn(input,'draw'))
    throw Error('Desde cero requiere name y draw. La paleta es opcional. No se admiten plantillas, personajes de catálogo ni programas en este modo.');
  if (['object','actor','set'].includes(profile) && Object.hasOwn(input,'draw')) {
    const plan=assembleDrawing(drawingProgram(input,edits),profile,edits,art);
    plan.free.input=structuredClone(input);
    plan.free.technique=['curves','relief','contour','anchors','paint'].includes(technique)?technique:'sections';
    plan.free.edits=[...edits];
    return plan;
  }
  checkData(input);
  if (profile === 'object' || (profile === 'actor' && Object.hasOwn(input,'program')))
    return assembleDirect(input,profile==='actor',edits);
  const command = profile === 'set' ? 'compose_set' : profile === 'actor' ? 'design_actor' : null;
  if (!command) throw Error('Tipo de plano desconocido.');
  const source = Object.hasOwn(input,'command') ? input : {command,args:input};
  if (source.command!==command) throw Error('El tipo de plano no coincide con tu elección.');
  const fields=[];
  let request=profile==='set'?sceneRows(source.args,fields,brief):portraitRows(source.args,fields);
  // A small model may put the graphics label in the rig field.
  const era=typeof request?.era==='string' ? request.era.toLowerCase().replace(/^ps2\+$/,'ps2plus') : '';
  if ((isGameArt(era)||era==='dreamcast') && (request.world===undefined ||
      (request.world && typeof request.world==='object' && !Array.isArray(request.world) &&
       (!Object.hasOwn(request.world,'art') || request.world.art===era)))) {
    request={...request,era:'ps2',world:{...request.world,art:era}};
    fields.push('/era → /world/art');
  }
  const args=canonical(request,retroSchemas[command],'',fields);
  if(profile==='set') matchHero(args,fields);
  try {
    const plan=validatedPlan({...source,args});
    edits.push(...fields);
    return plan;
  } catch (error) {
    throw Error(guideIssue(error));
  }
}

import { consoleEra } from '../shared/game-art.js';

// Describe a construction language, never an example of a finished subject.
// The same local coordinates work for a pocket, a building or a vehicle.
export const outlineGuide='Custom silhouettes: "extrude X Y Z depth=.04 profile=-.2:0,.2:0,.1:.3,-.15:.25" (3-12 noncrossing XY points). Tapered curves: "sweep X Y Z profile=0:0:0:.08,.1:.2:0:.05,.3:.3:0:0" (x:y:z:radius, zero only at tip).';

export const formGuide = [
  'Use builds, a dictionary from short ASCII IDs to lists of 3–9 geometry strings each. Invent the key prop and 1–3 pieces of distinctive equipment here. Keep local parts touching. Local metres. Origin on the bottom center. String syntax: "box X BOTTOM Z W H D color=#RRGGBB". BOTTOM is 0 for the first shape. Always THREE positive full sizes W H D even for sphere cylinder cone. Cylinder along Y, pitch=90 points forward. For flush details name a box with label=B, use "box front:B 0 .4 .1 .05 .02" (u,v = -1..1 right/up, then W H D). Optional yaw=degrees, material=metal|glass|enamel|timber|leather|wool. To sculpt a curved shape from scratch use "lathe X Y Z profile=.08:0,.04:.1,.06:.2" with your own 3-8 radius:height pairs from bottom up, or "pipe X Y Z radius=.02 profile=0:0:0,.1:.1:0,.3:.1:0" with local points.',
  outlineGuide,
  'wear is an object on each actor. Keys head, chest, hand (right), other (left), back. Values are build IDs. Share the SAME IDs when appropriate. For headwear sculpt a DISTINCTIVE silhouette. Fit the brow at Y=0 (radius .105). Use a lathe profile for a shaped brim, band and crown, then sculpt visible insignia. Face points +Z. Make details frontmost. A chest accessory is small, at most .12 wide. Make hat brims horizontal, include thickness. Leave hands empty unless holding a key object. Never build clothes or body parts in builds. The rig already includes these.',
].join('\n');

export const tailoringGuide='Customize the silhouette with anatomy:{shoulders,waist,hips,depth,thickness} each .8..1.2. Design a graphic or trim on the clothing. For stripes and uniform details use bands:{color,width,torso,sleeves,legs} with contrasting hex color, width .01.. .09 metres. torso, sleeves and legs are arrays of 1–3 fractions bottom to top .1.. .9. Optional fabric:{ink,text} for initials only or {ink,art} for an emblem (one short filled SVG path in 32x32 coordinates).';

export function wantsDialogue(brief){
  const words=brief.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const speech=/\b(?:habl\w*|charl\w*|convers\w*|discut\w*|dialog\w*|platic\w*|talk\w*|chat\w*|argu\w*|discuss\w*|speaking)\b/i;
  const positive=words.replace(/\b(?:sin|no|ni|without|not|never)\s+(?:que\s+|ningun[ao]?\s+|any\s+)?\w+\b/gi,
    fragment=>speech.test(fragment)?'':fragment);
  return speech.test(positive);
}

export function stageGuide({art='psx',theme,fantasy},brief,animated) {
  const spoken=wantsDialogue(brief);
  return [
    'Design an original cinematic game scene for this exact request. Keep the requested cast count, setting, era and action. Never substitute a sign for a subject. Floor and sky automatic. Design the location in WORLD items in layers. Make ARCHITECTURE, side walls, trim, repeating structures, practical lights. Invent the place’s signature object in builds with 6–10 shapes; place via copy in items. Include its recognizable details and hardware. For a landscape or empty room use framing "wide", compose for depth, omit people. With a cast: foreground people at Z=0, keep the space in front clear and show the signature object through the gap near X=0, Y=1.6, Z=-2. Keep identifying details within X=-2..2 at heights .4 to 2.6. Back wall (Z=-4) and side walls should extend to the edges of close-ups indoors.',
    (spoken?'Start JSON with "dialogue":{"actors":[0,1],"lines":["…","…"]},"framing":"duo". Invent two short spoken lines in the user language. Give a specific question and answer about what is happening. No speaker names. Max 7 words each. ':'')+'Root fields: era "'+consoleEra(art)+'", world.art "'+art+'", light day|dusk|night|warm|snow, ground concrete|tile|wood|paving|grass|snow|sand|water, world:{art,palette,horizon,weather}, builds, actors, items. palette gold|neon|meadow|copper|coast|moon|jade|rose|ash. horizon city|foundry|plain|peaks|pines|sea|clouds|decks|terraces. weather clear|rain|mist|snow|stars. '+(theme?'Set world.theme "'+theme+'".':fantasy?'Set world.theme gothic|wisp|fable|cinder.':'No theme or orbit.'),
    formGuide,
    'actors is an array, people only. Each person: x,z (feet), name, face:"custom", outfit work|overalls|coverall|jacket|tracksuit|suit|overcoat|knit|leather|tunic, color and pants (hex), accent, frame slim|athletic|broad|regular|curvy|compact, skin light|olive|warm|brown|deep, hairColor, cut buzz|short|bob|bun|braid|swept, expression focused|smile|tired|angry|grin. Vary age, shape, hair and proportions boldly. visage:{age:0..1,arch:-1..1,cheeks:-1..1,bridge:-1..1,eyes:.75..1.35}. Optional noseShape broad|hooked|snub, features:{iris:"#RRGGBB",marks:["freckles"]}. Optional jaw narrow|round|long|square, facialHair moustache|beard|stubble, shoes boots, gear array of belt|gloves|epaulets|glasses|satchel|backpack, pose stand|walk|offer|sit|carry, wear. Vary the cast: vary stature via scale (.92..1.1). Pick outfits that match the actual place, time and occupation.',
    tailoringGuide,
    (spoken?'Include dialogue. ':'For a conversation set dialogue:true. ')+'With dialogue the first two people turn toward each other, speak in turns and gesture automatically. Stand them 1.2–1.5 m apart near x=0, similar z, NOTHING between them. Use waist-up framing "duo". Otherwise yaw 0 faces camera, 90 right. Optional framing "cast" for whole people, "wide" for whole scene, or camera:[eyeX,eyeY,eyeZ,aimX,aimY,aimZ], fov 30..56. Omit actors if none requested.',
    'items: 22–36 strings "box X BOTTOM Z W H D color=#RRGGBB". Box wall on floor: bottom 0; thin details slightly in front. Same shapes as builds plus sign, slab, roof, window, apartment, arch, column, steps. Use "copy X Y Z of=ID" only for your own builds. Ready props placed like "bench X 0 Z", replace bench by table counter shelf chair lamp car van bus pine oak palm rock pole awning. Optional pattern=panel|brick|grid|stripe|metal|wood|stone tiles=4 ink=#RRGGBB, glow=.2, opacity=.6, trim=#RRGGBB, material=stone|concrete, panel=vent|dial|grid for box. For repetition append repeat=4 step=dx,dz. Use sign with size and text=SHORT_NAME ink=#FFF5DA on dark color, max 16 chars. Use local language. Keep lettering visible below Y=2.5.',
    'Max 68 shapes total including all builds. Use few keys. Give openings and trim contrasting colors. Keep extra details on the VISIBLE front (+Z) of the main volumes. W H D are full sizes, Y always the bottom. Never invent functions. Check contacts and include every ID used in wear and copy. Omit blank fields.',
    ...(animated&&!spoken?['To move one item use label=ID and root slide:{part:ID,by:[dx,dy,dz],seconds:6} or swing:{pivot:ID,axis:"yaw",degrees:360,seconds:6}.']:[]),
    'Syntax example only. Invent the requested design: {"items":["box 0 0 -3 2 1 .1 color=#342857"]}',
  ].join('\n');
}

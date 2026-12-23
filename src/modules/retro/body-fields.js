// Shared by the solo and ensemble contracts. Keep the module free of Three.js
// imports so the provider sees the same choices as the browser.
const pick=(...values)=>({type:'string',enum:values});
const range=(minimum,maximum)=>({type:'number',minimum,maximum});
const bandPositions={type:'array',minItems:1,maxItems:3,uniqueItems:true,items:range(.1,.9)};
export const bodyFields={
  anatomy:{type:'object',additionalProperties:false,minProperties:1,
    properties:Object.fromEntries(['shoulders','waist','hips','depth','thickness'].map(key=>[key,range(.8,1.2)])),
    description:'Continuous local multipliers for shoulder span, waist, hips, body depth and limb thickness.'},
  bands:{type:'object',additionalProperties:false,minProperties:1,
    properties:{color:{type:'string',pattern:'^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$'},width:range(.01,.09),
      torso:bandPositions,sleeves:bandPositions,legs:bandPositions},
    description:'Fitted garment stripes. Positions from bottom to top, on the torso, forearms or lower legs. Width in metres.'},
  frame:pick('regular','slim','athletic','broad','curvy','lanky','compact'),
  jaw:pick('round','square','narrow','long'),
  skin:pick('light','warm','olive','brown','deep'),
  faceArt:{...pick('cel','ink','atlas','portrait'),description:'Override world.art. Cel = anime. Ink = drawn. Portrait = sculpted PS2 painting. Atlas = photo.'},
  visage:{type:'object',properties:{eyes:range(.75,1.35),spacing:range(.85,1.15),slant:range(-1,1),
    arch:range(-1,1),lids:range(.55,1.28),lips:range(.65,1.4),smirk:range(-1,1),
    bridge:range(-1,1),cheeks:range(-1,1),age:range(0,1),
    gazeX:range(-1,1),gazeY:range(-1,1),irisScale:range(.7,1.22)},minProperties:1,additionalProperties:false,
    description:'Continuous portrait proportions. Eye size, spacing and lips are multipliers. Slant raises outer eyelids, lids controls their opening, arch bends brows. Bridge changes the nose projection, smirk lifts one lip corner and cheeks sculpts the face. Age adds lines. Gaze moves both irises under their lids. Positive gazeX and gazeY point right and up in front view. irisScale changes iris size.'},
  facialHair:pick('clean','stubble','moustache','beard','goatee'),
  hairColor:{type:'string',pattern:'^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$'},
  shoes:pick('shoes','boots','rollers','blades'),
  skinColor:{type:'string',pattern:'^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$',description:'Override face and body in any color, including creatures.'},
  expression:pick('smile','focused','tired','angry','sad','grin','surprised'),
  nod:{...range(-30,40),description:'Head pitch in degrees. Positive looks down at the work.'},
  ears:pick('round','pointed','long','droop'),
  noseShape:pick('broad','hooked','snub'),
  teeth:pick('tusks','fangs'),
  headScale:range(.8,1.7),
  legScale:range(.6,1.3),
  armScale:range(.7,1.4),
  twist:{...range(-55,55),description:'Turn torso independently of planted feet, degrees.'},
  lean:{...range(-20,46),description:'Bend forward at the hips in degrees.'},
  stance:{type:'object',properties:{width:range(.19,.8),stride:range(-.76,.76),tuck:range(0,.33)},minProperties:1,
    additionalProperties:false,description:'Width across X, stride along Z. Seated tuck pulls heels back in metres.'},
  cut:pick('buzz','short','bob','long','bun','ponytail','curls','braid','swept'),
  hem:{...range(0,1),description:'Overcoat or tunic. 0 at hip, 1 at ankle.'},
  flare:{...range(0,1),description:'Overcoat or tunic. 0 straight, 1 flared.'},
  collar:pick('stand','lapels','scarf'),
  sleeves:pick('long','short','rolled'),
  bottom:pick('trousers','shorts','skirt'),
  gesture:{...pick('wave','point','hip','cheer','reach'),description:'Affects untargeted arms. Omit for relaxed arms.'},
  gear:{type:'array',maxItems:5,uniqueItems:true,items:pick(
    'glasses','shades','headphones','backpack','scarf','apron','belt','lanyard','vest','gloves','cape','satchel','circlet','epaulets','earrings'
  )},
};

// Shared defaults for the wardrobe sliders and the mesh. Length is
// specified as a proportion so a change of leg length does not drag the
// cloth through the stage. Scene weather and outfit remain independent.
export function garmentCut(actor,world=actor.world){
  const regalia=world?.theme&&actor.gear?.includes('circlet');
  const coat=actor.outfit==='overcoat';
  const hood=actor.hat==='hood';
  const city=!world?.theme;
  const collar=actor.collar??(actor.gear?.includes('scarf')||city?'scarf':regalia||hood?'stand':'lapels');
  return {
    hem:actor.hem??(regalia?.89:coat?city?.36:.547:.334),
    flare:actor.flare??(regalia?.68:city?.12:coat?.305:.18),
    collar,
  };
}

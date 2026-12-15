// Shared by the solo and ensemble contracts. Keep the module free of Three.js
// imports so the provider sees the same choices as the browser.
const pick=(...values)=>({type:'string',enum:values});
const range=(minimum,maximum)=>({type:'number',minimum,maximum});
export const bodyFields={
  frame:pick('regular','slim','athletic','broad','curvy','lanky','compact'),
  jaw:pick('round','square','narrow','long'),
  skin:pick('light','warm','olive','brown','deep'),
  faceArt:{...pick('cel','ink','atlas'),description:'Override world.art. Cel = anime. Ink = drawn. Atlas = real face.'},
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
  sleeves:pick('long','short','rolled'),
  bottom:pick('trousers','shorts','skirt'),
  gesture:{...pick('wave','point','hip','cheer','reach'),description:'Affects untargeted arms. Omit for relaxed arms.'},
  gear:{type:'array',maxItems:5,uniqueItems:true,items:pick(
    'glasses','shades','headphones','backpack','scarf','apron','belt','lanyard','vest','gloves','cape','satchel','circlet'
  )},
};

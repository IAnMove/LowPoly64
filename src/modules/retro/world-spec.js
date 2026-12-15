// One compact art direction for the model. The saved stage also records the
// resolved direction and framing so orbiting or reloading never moves the sun.
const pick=(...values)=>({type:'string',enum:values});
const range=(minimum,maximum)=>({type:'number',minimum,maximum});
const fields={
  art:{...pick('cel','ink','wash','noir'),description:'Shared look for people, textures, sky and light. Cel: anime. Ink: comic. Wash: hand-painted gouache. Noir: navy etching, ivory and red. Omit for realism.'},
  palette:pick('gold','neon','meadow','copper','coast','moon','jade','rose','ash'),
  horizon:pick('clouds','peaks','city','pines','canyon','sea','plain','spires','foundry','karst','terraces','decks'),
  weather:pick('clear','stars','rain','snow','dust','fireflies','petals','aurora','embers'),
  sun:pick('left','right','hidden'),
  orbit:{...pick('rings','moons','eclipse'),description:'Replace the sky disc with a ringed planet, twin moons or eclipse. Omit for a normal sky. Hidden sun hides this too.'},
  haze:range(0,1),
  reflect:{type:'boolean',description:'False disables reflections in water and wet streets.'},
};
export const worldField={
  type:'object',additionalProperties:false,minProperties:1,properties:fields,
  description:'For scenic compositions choose palette, horizon and weather. Full 360 sky, celestial light and distant depth. Clouds includes a cloud sea below (ground none). Spires = towers and arches. Foundry = factories. Karst = cliffs and waterfalls. Terraces = hillside town. Decks = futuristic layered city. Rain adds wet windows. No need to model sky, sun or particles. Use items for nearby landmarks.',
};
export const stageWorldField={
  type:'object',additionalProperties:false,
  properties:{...fields,seed:{type:'integer',minimum:0,maximum:2147483647},
    land:{type:'boolean'},sheen:range(0,1),sheltered:{type:'boolean'},time:pick('day','dusk','night','warm','snow','studio'),bearing:range(-3.142,3.142),
    elevation:range(.012,.85),disc:range(.015,.2),span:range(1,600),
    focus:{type:'array',minItems:3,maxItems:3,items:range(-10000,10000)}},
  required:['palette','horizon','weather','sun','seed','time','bearing','elevation','span','focus'],
};

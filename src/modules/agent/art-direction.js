import { classicLooks, consoleEra, isGameArt } from '../shared/game-art.js';
import { realmNames } from '../retro/realms.js';
import { isRealmBrief } from './realm-guide.js';

const dreamcast=/\b(?:dream[ -]?cast|sega dc)\b/i;
const nintendo=/\b(?:n[ -]?64|nintendo[ -]?64)\b/i;
const third=/\b(?:ps[- ]?3|play[ -]?station[ -]?(?:3|tres|three))\b/i;
const enhanced=/\b(?:ps[- ]?2|play[ -]?station[ -]?(?:2|dos|two))\s*(?:\+|plus\b|tardia\b|avanzada\b)/i;
const secondary=/\b(?:ps[- ]?2|play[ -]?station[ -]?(2|dos|two))\b/i;
const original=/\b(?:ps[- ]?[1x]|psone|play[ -]?station(?:[ -]?(?:1|uno|one))?)\b/i;
const subject=/\b(?:retratos?|portraits?|personajes?|personas?|mensajer[ao]s?|artesan[ao]s?|caminantes?|campesin[ao]s?|doncellas?|damas?|viej[oa]s?|aventurer[oa]s?|wanderer|wanderers|courier|messenger|humanoid\w*|human\w*|mujer\w*|hombre\w*|chic[oa]s?|elf[ao]s?|elf|elven|guardian\w*|monj\w*|clerig\w*|mag[ao]s?|mage|witch|knight|wizard|noble|man|woman|girl|boy|senor\w*|viajer\w*|guardia\w*|guerrer\w*|vendedor\w*|panader\w*|alquimist\w*|escriba\w*|mercader\w*|herrero\w*|bibliotecari\w*|princes\w*|rey|reina|caballer\w*|hechicer\w*|bruja\w*|brujo\w*|bard[ao]s?|paladin\w*|vampir\w*|druid\w*|peregrin\w*|sacerdot\w*|bomber[oa]s?|policias?|police|firefighters?|diver|buceador\w*|buz[oa]s?|piloto\w*|mecanic[oa]s?|explorador\w*|ladron\w*|aprendiz|arquera\w*|bailarin\w*|barquer\w*|cartograf\w*|viajant\w*|florist\w*|pirata\w*|bandoler\w*|monarcas?|regente\w*|soldad\w*|mercenari\w*|principe\w*|herrera\w*|herreri\w*|sastre\w*|nigromant\w*|ferrer\w*|posader\w*|ancian\w*|joven\w*|asesin\w*|orco\w*|enana\w*|enano\w*|queen\w*|king\w*|merchant\w*|rogue\w*|blacksmith\w*|ferryman|cloak\w*|ranger\w*|dwar(?:f|ves)|orcs?|assassin\w*)\b/i;
const creature=/\b(?:robot\w*|dragon\w*|zorr[oa]s?|fox|gat[ao]s?|cat|dog|perr[oa]s?|mascota\w*|raton\w*|buho\w*|rana\w*|criatura\w*|monster|monstruo\w*|animal\w*|hongo\w*|seta\w*|insecto\w*|ave|pajaro\w*|esquelet\w*|golem\w*|alien\w*|dinosaur\w*|mecha\w*|mecas?|android\w*|centaur\w*|peces|pez|tortug\w*|pulpos?|fantasmas?|serpient\w*|escarabaj\w*|aranas?|caballos?|horses?|aves?|aguila\w*|canguros?|lobos?|wolves|wolf|conejo\w*|oso\w*|por piezas|desde cero)\b/i;

// A hardware look and a palette are independent. Detect the explicit
// console before the unnumbered PlayStation spelling. Never silently turn
// a free-form assembly into a humanoid when the construction is pinned.
export function direction(profile,brief='',theme,options={}){
  const words=brief.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const chosen=realmNames.includes(theme)?theme:undefined;
  const consoleArt=consoleEra(options.art)?options.art:
    dreamcast.test(words)?'dreamcast':nintendo.test(words)?'n64':
    third.test(words)?'ps3':enhanced.test(words)?'ps2plus':
    secondary.test(words)?'ps2':original.test(words)?'psx':undefined;
  if(options.free){
    const art=consoleArt??'ps2plus';
    return {human:false,art,era:consoleEra(art),fantasy:false,theme:undefined};
  }
  const fantasy=isRealmBrief(words,chosen);
  // A profession need not be in a dictionary for a classic human rig.
  // Non-human silhouettes and an explicit "Por piezas" keep the free route.
  const suggest=!creature.test(words)&&(classicLooks.includes(consoleArt)||
    (fantasy||consoleArt||/\b(?:portrait|retrato)\b/i.test(words))&&subject.test(words));
  const human=profile==='actor'&&(options.body==='portrait'||options.body!=='parts'&&suggest);
  const scene=profile==='set'||human;
  const art=consoleArt??(human?'ps2':scene&&fantasy?'psx':undefined);
  return {human,art,era:consoleEra(art),theme:scene?chosen:undefined,fantasy:scene&&fantasy};
}

export const visageBrief='visage: number fields only. eyes .75..1.35, spacing .85..1.15, lids .55..1.28, lips .65..1.4 (1=normal), age 0..1, slant arch bridge cheeks smirk -1..1. Optional irisScale .7..1.22, gazeX gazeY -1..1 (positive right/up). Set 4-7 for a distinct face.';

export function portraitGuide({art,era,theme,fantasy},fields,brief=''){
  const palette=theme?'Set world.theme to "'+theme+'".':fantasy?
    'Choose world.theme gothic (wine, blood moon), wisp (spectral teal), cinder (embers) or fable (lavender).':
    'Optional light studio|night|dusk|warm|day|snow.';
  const shot=requestedShot(brief);
  return [
    'Design ONE original '+(isGameArt(art)||art==='dreamcast'?art:era).toUpperCase()+' character. Return a flat JSON object, not a program. Set era "'+era+'" and world:{"art":"'+art+'"}. '+palette,
    (shot?'Required shot:"'+shot+'".':'shot portrait (face), bust (hands) or full.')+' Yaw 12..30, look -15..0, eyes to camera. Emphasize silhouette, two tones and a bright accent. Use hat hair to show the haircut. No prop, hood, ears or noseShape unless relevant. For books pose read, omit gesture.',
    fields,visageBrief,
    'features accepts ONLY iris (hex) and marks (1-4 from freckles|mole|scar|wrinkles|blush|liner|stubble|lipstick|paint). Numbers in visage, not features. No prose. Optional ears pointed|long|droop, noseShape broad|hooked|snub, facialHair beard|stubble|moustache|goatee. Omit unused properties.',
  ];
}

// Resolve an unambiguous shot requested in the brief, without changing
// any pose, clothing, attached geometry or the text the model returned.
export function requestedShot(brief){
  const words=brief.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const shots={
    portrait:/\b(retrato|primer(?:isimo)? plano|portrait|headshot|close[ -]?up)\b/i,
    bust:/\b(busto|waist[ -]?up|bust|half body|plano (?:de |a la |hasta la )?cintura|hasta la cintura|plano medio)\b/i,
    full:/\b(cuerpo entero|cuerpo completo|de pies a cabeza|full[ -]?(?:body|length))\b/i,
  };
  const names=Object.keys(shots).filter(k=>shots[k].test(words));
  return names.length===1&&!/\b(?:no|sin|not|without)\s+(?:un |una |a )?(?:retrato|portrait|primer|plano|busto|cuerpo|full)\b/i.test(words)?names[0]:undefined;
}

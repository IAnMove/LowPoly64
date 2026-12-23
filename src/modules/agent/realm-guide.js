import { consoleEra, isGameArt } from '../shared/game-art.js';
import { realms } from '../retro/realms.js';

const fantasy=/\b(?:gothic\w*|dark[ -]?fantasy|grim[ -]?fantasy|grimdark|fantasi[ae] (?:oscura|negra|medieval|gotica)|oscuro de ps[x1]|ps[x1] oscuro|pocion\w*|torre encantada|aldea magica|fragua\w*|hechizo\w*|paladin\w*|elv[eo]\w*|medieval\w*|goti[ck]\w*|witch\w*|wizard\w*|high fantasy|fantasy (?:town|village|castle|forest)|hechicer\w*|bruj[ao]s?|alquimi\w*|nigromant\w*|catedral\w*|abadia\w*|monaster\w*|vidriera\w*|vitral\w*|roseton\w*|mazmorra\w*|dungeon\w*|catacumb\w*|crypt\w*|cripta\w*|castillo\w*|castle\w*|fortalez\w*|basilica\w*|santuario\w*|per[eiy]grin\w*|embrujad\w*|maldit[ao]s?|blood moon|luna roja|elf\w*)\b/i;
export function isRealmBrief(idea,theme){
  return Object.hasOwn(realms,theme)||fantasy.test(idea.normalize('NFD').replace(/[\u0300-\u036f]/g,''));
}
export function realmGuide(theme,art='psx'){
  const era=consoleEra(art)??'ps1';
  const preset=Object.hasOwn(realms,theme);
  return [
    'Design an original, atmospheric '+(isGameArt(art) ? art.toUpperCase()+' (set era "ps2")' : era.toUpperCase())+' RPG scene. Return era, ground, world, camera, framing, actors, items, optional builds. One clear action.',
    'ground paving|water|grass|wood|snow|tile|sand. world:{"art":"'+art+'","theme":"'+(preset?theme:'gothic')+'","weather":"mist"}. '+(preset?'Required theme "'+theme+'".':'Themes gothic (blood moon), wisp (turquoise grove), cinder (eclipse), fable (lavender).')+' Weather mist|rain|stars|fireflies|embers|snow|clear. Sky, light and textures automatic.',
    'camera [eyeX,eyeY,eyeZ,targetX,targetY,targetZ]. framing "cast" for close dialogue, "wide" for a vista. Action near Z=0, background Z=-4. Leave clear sightlines.',
    'actors is a JSON array, [] if empty. '+(era==='ps2'?'Example {"x":1,"z":0,"yaw":-20,"face":"custom","cut":"long","hairColor":"#443025","features":{"iris":"#53958a"},"visage":{"age":0.4}}. cut short|braid|bob|long|swept. ':'')+'Optional outfit tunic|overcoat|leather, hat hair|hood, pose stand|walk|offer|carry|read, prop lantern|flower|vial|tome, gear array of belt|satchel|cape|circlet|gloves. Yaw 0 faces camera.',
    'items is an array of 10-16 SHORT STRINGS: kind X bottomY Z then options. Use built-in sizes. To resize insert W H D (3 positive numbers) before options. For example "box -3 0 -4 1 4 .3 material=ashlar".',
    'Use ONLY: arch (crown=point|round|flat infill=open|glass|gate|wall|shelves surround=wall|ruin), column, rosette, steps, bridge, roof (roofShape=spire|gable|dome), banner, box, cylinder, cone, sphere, slab, counter, table, bench, awning, shelf (stock=books|vials|candles), plinth, sign, candle, candelabra, lantern, torch, brazier, vial, tome, flower, bouquet, snag, pine, oak, rock, patch, shard. Optional label=T text=ONE_WORD yaw=15 color=#rrggbb material=timber|stained|runes|ashlar|damask|patina|moss|water|stone|metal. Repeat from first toward +X: "arch -4.7 0 -5 repeat=3 step=4.7,0".',
    'Invent profiles too: "lathe 2 0 -2 profile=.5:0,.3:1,.45:1.2" (2-16 radius:height pairs). For an indoor scene set world.horizon "vault".',
    'Invent missing equipment or scenery in builds:{ID:["box X bottomY Z W H D color=#793235",...]} using your own local sizes and shapes. Set the origin on the floor. Add "copy X Y Z of=ID" to items for a model, or wear:{head:ID,hand:ID,chest:ID} on an actor for gear. Head radius .105. Optional actor anatomy:{shoulders,waist,hips,thickness} each .8..1.2. Max 80 rows total.',
    'For a table or counter with label=T: put details on top e.g. "vial top:T -.4 0" (x,z fractions -1..1 instead of XYZ). Host {"spot":"back:T","u":-0.45}, guest {"spot":"right:T","u":0.35} instead of x,z,yaw. Use existing labels only. Small props do not need sizes.',
  ];
}
export const realmExample={
  era:'ps1',ground:'paving',world:{theme:'gothic',art:'psx'},camera:[1.7,1.8,5.5,0,1.45,0],
  items:['plinth 1 0 0 label=P','candle top:P 0 .1'],
};

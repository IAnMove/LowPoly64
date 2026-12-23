// The instructions for a place. The model draws each different thing once, as
// it draws an object, and then says where the copies stand.
import { SHAPES } from './object-guide.js';

const EXAMPLE = ['un campamento junto a un lago al atardecer', {
  name: 'Campamento junto al lago',
  plan: ['open air, 14 wide and 11 deep; the lake is the horizon', 'centre: campfire at 0,0.6 with two logs around it', 'left: tent at -3,-1 open to the fire', 'right: canoe at 3.4,-0.6 and crates', 'behind: a row of pines at z -4..-6 of different sizes', 'front corners: rocks and grass, low, so nothing hides the fire'],
  world: { light: 'dusk', ground: 'grass', horizon: 'sea', weather: 'clear', palette: 'copper' },
  palette: { o: '#D9773A cloth', d: '#8E4322 cloth', w: '#7A5233 wood', k: '#3B2A20 wood', g: '#3F6B45 leaf', l: '#5C8A4E leaf', s: '#8A8C8F stone', f: '#FFB03A light', r: '#C23B2E paint' },
  models: {
    tent: { size: 2.6, draw: ['side* o box 27,42,0 6,100,116 0,0,33', 'back d pad -52,3 -54,0 54,0 0,84', 'flap* d box 34,30,59 26,62,3 0,0,33', 'floor k box 0,2,0 104,4,112', 'ridge w cyl 0,85,0 5,126,5 90,0,0', 'pole w cyl 0,42,60 4,84,4', 'bed r box -18,8,6 34,8,84', 'pillow s box -18,14,-30 28,8,18'] },
    campfire: { size: 1.1, draw: ['stoneA s ball 40,8,0 26,18,24', 'stoneB s ball 20,8,35 26,18,24', 'stoneC s ball -20,8,35 26,18,24', 'stoneD s ball -40,8,0 26,18,24', 'stoneE s ball -20,8,-35 26,18,24', 'stoneF s ball 20,8,-35 26,18,24', 'logA w cyl 0,16,0 12,66,12 70,30,0', 'logB k cyl 0,18,0 12,66,12 70,150,0', 'flame f cone 0,46,0 34,64,34', 'flame2 o cone 9,34,6 24,42,24', 'flame3 r cone -10,32,4 22,38,22'] },
    log: { size: 1.7, draw: ['trunk w cyl 0,16,0 32,120,32 0,0,90', 'cut* o cyl 61,16,0 26,3,26 0,0,90', 'knot k ball 14,28,10 12,8,12'] },
    pine: { size: 4.6, draw: ['trunk k cyl 0,14,0 12,30,12', 'low g cone 0,46,0 70,52,70', 'mid l cone 0,74,0 54,46,54', 'top g cone 0,100,0 36,42,36'] },
    canoe: { size: 3.4, draw: ['hull r pad 0,26 -60,26 -50,8 -36,2 36,2 50,8 60,26 40,18 -40,18', 'inside k box 0,17,0 78,3,18', 'bench w box -20,20,0 8,3,24', 'bench2 w box 20,20,0 8,3,24', 'paddle w path -30,22,6,3 34,26,8,3', 'blade w box 42,27,8 18,3,8'] },
    rock: { size: 0.8, draw: ['a s ball 0,24,0 110,60,80', 'b s ball 34,14,22 60,40,50'] },
  },
  place: ['campfire 0 0.6', 'log -1.3 1.5 60', 'log 1.4 1.4 -55', 'tent -3 -1 35', 'canoe 3.5 -0.8 -30', 'pine -6 -4.2 0', 'pine -4.2 -5.6 40 0.8', 'pine -1.6 -5 90 1.15', 'pine 1.4 -6 10 0.9', 'pine 3.6 -4.6 200', 'pine 6 -5.4 70 1.2', 'rock -5 2.6 20', 'rock 5 2.4 130 1.3', 'rock 4.4 3 40 0.6'],
}];

const GUIDE = `You build one place for a 3D editor out of simple solids. Answer with ONE JSON object and nothing else: {"name","plan","world","palette","models","place"}. At first glance it must be the place that was asked, with the things that make it recognisable, well filled and with one clear centre of interest.

FIRST "plan": 5 to 8 short lines in English, in metres: how big the place is, what stands in the centre, at the left, at the right, behind and in front. The viewer looks from the front (+z) and a little above. Tall things go behind (negative z), low things in front. Nothing overlaps by accident: leave free floor between things.
"world": light day|dusk|night|warm|snow, ground grass|sand|snow|paving|concrete|wood|tile|water|ice, horizon plain|city|peaks|pines|sea|clouds|canyon|terraces|foundry, weather clear|stars|rain|snow|mist|petals|fireflies, palette gold|neon|meadow|copper|coast|moon|jade|rose|ash. Sky, sun, ground and horizon are automatic: do not model them. Bare rock and the moon are ground concrete. The sea horizon puts water behind everything. The city horizon is modern skyscrapers: never for a village, the past or a fantasy.
Only for an interior add "room": {"w":6,"d":5,"h":2.8,"wall":"#RRGGBB"}. The program builds the back wall at z=-d/2 and the side walls at x=-w/2 and x=w/2, open to the viewer. Things on the back wall go at z=-d/2+0.05 with their height.
"palette": 6 to 12 letters for all the models, each "#RRGGBB material", material one of paint metal glass wood stone cloth leather rubber leaf light (light glows: lamps, windows at night, fire, neon). Clearly different tones for neighbouring parts.

"models": 5 to 9 different things, each drawn once and alone: "id": {"size": metres of its largest measure in real life, "draw": [..]}. The main one, which makes the place unique, takes 16 to 30 strings; the others 4 to 12. At most 110 strings in all.
Each model has its own grid of centimetres, integers: x right, y UP, z towards the viewer, standing on y=0, centred on x=0 and z=0, its largest measure about 120 whatever its size. Its front looks to +z. Each string is: id letter shape numbers. Parts share or overlap 2 or more, so nothing floats. Big masses first. A door, window, screen or handle is a thin part that sticks out 1 to 3 in front of the surface.
A building is one model with its roof, door and windows. A tree, a fence piece or a street lamp is one model with many copies.

${SHAPES}

"place": 8 to 30 strings "id x z turn scale y": metres on the floor, degrees around the vertical, then only if needed the scale of that copy (0.6 to 1.5) and the height of its base, for things on a table or on a wall. Repeat models with other turns and scales. Everything within x -12..12 and z -14..6, the main thing near 0,0.
"people": only if the request names people or the place needs them, up to 5: {"x","z","yaw","outfit":work|overalls|jacket|suit|overcoat|knit|leather|tunic,"color":"#RRGGBB","pants":"#RRGGBB","hat":hair|cap|beanie|hood,"pose":stand|walk|offer|sit|carry|read}. yaw 0 looks at the viewer. Never model people, animals or text.`;

// Who comes later, each one with its own model: the place is composed around them.
export const castNote = cast => !cast?.length ? '' : `\n\nPROTAGONISTS. They are built apart, so do not model them nor add them to "people": ${cast.map(({ name, size }, i) => `${i + 1}) ${name}, ${size ?? 1.7} m`).join('; ')}.
Compose the place around them, near 0,0, and add "spots": one string "x z turn y" for each, in that order. turn 0 looks at the viewer, 90 to the right (+x), -90 to the left, never more. y is 0 on the floor, more when it flies or stands on something. They act out the request: two that play face each other at both sides of the table. Leave each spot free as wide as its size, apart from each other, with nothing tall between it and the viewer.`;

export const sceneGuide = () => `${GUIDE}\n\nEXAMPLE. Request: ${EXAMPLE[0]}\n${JSON.stringify(EXAMPLE[1])}\n\nThe request is the next message. Write "name" in its language.`;
export const sceneExample = EXAMPLE[1];

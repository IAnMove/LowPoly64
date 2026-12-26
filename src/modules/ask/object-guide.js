// The instructions for one object. Small models draw a loose pile when they
// have to art-direct first. Here they measure first and decorate last.
const EXAMPLES = [
  ['a green ice cream van', { name: 'Ice cream van', plan: [
    'side to the viewer, front of the van at +x; whole x -95..95, y 0..125, z -40..40',
    'wheels y 0..34, centres x -55 and 58', 'body x -95..60 y 18..98 z -38..38', 'nose x 55..95 y 18..60, meets the body', 'roof y 96..104 on the body', 'giant cone y 104..150 stands on the roof'],
  palette: { g: '#5FB59A paint', c: '#F4E9CF paint', k: '#23262B rubber', m: '#C9CDD2 metal', b: '#7FB2CC glass', r: '#E0605A cloth', w: '#D79A4E wood' }, draw: [
    'body g box -18,58,0 156,80,76 | fill c -100,-10 100,-10 100,-34 -100,-34', 'nose g box 74,40,0 44,44,72', 'slope b box 62,72,0 26,44,66 0,0,28',
    'floor k box 0,18,0 184,8,70', 'roof c box -18,100,0 160,8,80', 'wheelA k cyl -55,17,34 34,10,34 90,0,0', 'hubA m cyl -55,17,39 16,4,16 90,0,0', 'wheelB k cyl 58,17,34 34,10,34 90,0,0', 'hubB m cyl 58,17,39 16,4,16 90,0,0',
    'wheelC k cyl -55,17,-34 34,10,34 90,0,0', 'wheelD k cyl 58,17,-34 34,10,34 90,0,0',
    'window b box -35,72,38 62,34,3 | border c 6,0', 'awning r box -35,94,48 70,4,24 18,0,0', 'stripe c box -35,95,48 6,4,24 18,0,0 | grid 6,1 12,0,0 0,0,0', 'counter w box -35,51,44 66,4,14', 'door c box 32,56,38 32,64,2 | border m 5,3 | fill b -65,82 65,82 65,20 -65,20', 'handle m box 22,52,40 7,3,3',
    'lamp c ball 95,42,22 8,12,12', 'lamp2 c ball 95,42,-22 8,12,12', 'bumper m box 95,22,0 8,8,74', 'cone w cone -18,122,0 26,38,26 180,0,0', 'scoop r ball -18,146,0 32,28,32', 'cherry k ball -18,161,0 8,8,8'] }],
  ['an antique cash register', { name: 'Cash register', plan: [
    'front to the viewer; whole x -52..58, y 0..104, z -36..50', 'drawer at the bottom x -50..50 y 0..18 z -36..40', 'body on it x -45..45 y 16..68 z -36..14', 'key bed slopes 30 degrees down to the front, y 20..42 z 2..42, joined to the body', '36 keys on the slope', 'display y 66..96 z -20..0 on the body', 'crank at the right side'],
  palette: { r: '#7E2230 paint', g: '#D2A548 metal', w: '#6B4428 wood', k: '#1F2024 metal', i: '#F3EAD2 paint', b: '#22364A glass', y: '#FFD98A light' }, draw: [
    'drawer w box 0,9,2 100,18,76', 'drawerFace r box 0,9,41 90,12,3', 'pull g path -12,9,42,3 -10,8,48,3 10,8,48,3 12,9,42,3', 'body r box 0,42,-11 90,52,50 | border g 4,3', 'bed r box 0,29,22 84,8,46 30,0,0',
    'keyBase k cyl 0,35,25 7,4,7 30,0,0 | grid 9,4 9,0,0 0,5,-8', 'key i cyl 0,38,27 6,3,6 30,0,0 | grid 9,4 9,0,0 0,5,-8', 'rail* g box 43,32,24 3,6,46 30,0,0', 'display k box 0,81,-10 76,30,20 | border g 6,2', 'glass b box 0,81,0 64,18,2', 'digit y box 0,81,2 6,11,1 | grid 6,1 10,0,0 0,0,0',
    'crest g pad -10,6 -30,95 30,95 22,101 8,100 0,106 -8,100 -22,101', 'vent k box 0,57,14 3,8,2 | grid 9,1 6,0,0 0,0,0', 'stud g ball 0,9,43 3,3,3 | grid 2,2 82,0,0 0,7,0', 'crank g path 44,46,-10,5 54,46,-10,5 54,30,-10,4', 'crankKnob w ball 54,27,-10 9,9,9', 'foot* k cyl 42,1,32 10,3,10', 'footBack* k cyl 42,1,-28 10,3,10'] }],
  ['an old armchair', { name: 'Old armchair', plan: [
    'front to the viewer; whole x -48..48, y 0..105, z -40..42', 'legs y 0..14', 'base x -44..44 y 12..34 z -36..38', 'cushion on the base y 32..48', 'back x -40..40 y 34..105 z -40..-18, leans back', 'arms x 34..50 both sides, y 14..64, joined to base and back'],
  palette: { v: '#7A2E3A cloth', d: '#54202B cloth', p: '#A8505A cloth', w: '#5B3A22 wood', b: '#D8B25A metal' }, draw: [
    'base v box 0,23,1 88,22,74', 'seat p box 0,41,6 70,16,66', 'back v pad -28,20 -40,32 40,32 42,88 26,103 0,107 -26,103 -42,88', 'inner p pad -19,8 -28,48 28,48 29,84 17,93 0,96 -17,93 -29,84',
    'arm* v box 43,38,2 16,46,76', 'roll* v cyl 43,62,2 20,78,20 90,0,0', 'rollEnd* d cyl 43,62,41 15,3,15 90,0,0', 'leg* w cone 36,7,32 11,16,11 180,0,0', 'legBack* w cone 36,7,-30 11,16,11 180,0,0',
    'button* b ball 13,70,-14 5,5,4', 'button2 b ball 0,82,-14 5,5,4', 'skirt d box 0,14,38 86,5,3', 'pillow d box 14,60,2 34,30,12 -18,0,12 | border b 5,4'] }],
];

export const SHAPES = `SHAPES. Centre and FULL size, the size as it is before turning:
box x,y,z w,h,d | ball x,y,z w,h,d | cyl x,y,z w,h,d (upright, axis y) | cone x,y,z w,h,d (point up) | ring x,y,z w,h,d (a hoop seen from the front, d is its thickness; a rim lying flat is turned 90,0,0)
An optional third group turns it in degrees: rx,ry,rz. "wheel k cyl 40,15,30 30,8,30 90,0,0" is a wheel facing the viewer; 0,0,90 lays the axis along x; 180,0,0 points a cone down; 0,0,20 leans to the left.
path x,y,z,thickness x,y,z,thickness ... 2 to 9 points: tube that bends and tapers: legs, handles, branches, cables, antennas, frames.
Y x,y,z,w,d x,y,z,w,d ... 2 to 8 slices from bottom to top, y growing: round body with a changing width: bottle, teapot, bell, tree trunk, lamp shade. At most 8 slices of five numbers each: "trunk w Y 0,0,0,34,34 0,14,0,20,20 0,80,0,16,16". B with the same numbers has square slices: roof, tower, funnel.
pad z,depth x,y x,y x,y ... a flat shape cut with an outline of 4 to 12 corners, in order around the edge, seen from the front: car side, guitar body, gable. depth is 1 or more; z is the middle of the depth. Walk once around the edge and never cross it. The hull of a ship seen from its side: "hull w pad 0,36 -52,34 -44,8 -30,0 34,0 52,14 64,40 40,30". padxz y,height x,z x,z ... is the same lying flat, seen from above.
id* also makes the twin at the other side of x=0 (legs, arms, lamps): write only the one at positive x. Not for things that are single.
Repeats go at the end of the string and are how fine detail is made, never one string per copy:
| row n,dx,dy,dz repeats the part n times from its place with that step: steps, bars, planks, slats.
| grid n,m dx,dy,dz ex,ey,ez makes n columns and m rows CENTRED on its place, with the step between columns and the step between rows: keys, buttons, windows, bricks, tiles, rivets, holes. On a slope the rows climb with it: 0,4,-7.
| orbit n,axis,id puts n copies around the axis x, y or z of an earlier part: spokes, petals, bolts, teeth. On a face that looks at the viewer the axis is z.
At most 200 pieces in all, copies included. Every id is different, only letters and digits.`;

const GUIDE = `You model one object for a 3D editor out of simple solids. Answer with ONE JSON object and nothing else: {"name","plan","palette","draw"}. Everything must read at first glance as the thing that was asked: right silhouette, right proportions, its characteristic parts, all joined.

SPACE. One grid in centimetres, integers. x to the right, y UP, z towards the viewer. The floor is y=0 and the object stands on it, centred on x=0, z=0. Its largest measure is about 120, whatever its real size. Turn it so its most recognisable side faces the viewer (+z): the screen of a device, the door of a house, the SIDE of a car, ship, bicycle or tool.

FIRST "plan": 4 to 8 short lines in English. The whole box as ranges x a..b, y a..b, z a..b; then each main mass with its ranges. Neighbours must share or overlap a range by 2 or more on every axis, so nothing floats. Check the real proportions: what is wider, taller, thicker than what.
THEN "palette": 4 to 9 letters, each "#RRGGBB material", material one of paint metal glass wood stone cloth leather rubber leaf light. Clearly different tones for neighbouring parts.
THEN "draw": 18 to 40 strings, big masses first, details last. Each string is: id letter shape numbers. A unique short id, a palette letter, a shape, then groups of numbers separated by spaces, with commas inside each group. Never write x= or units.

${SHAPES}

DETAIL. The large masses give the silhouette; the small repeated parts make it look real. After the masses, ask what this thing has in quantity (keys, screws, vents, tiles, spokes, stitches, buttons, shelves, pipes) and draw 3 to 8 groups of them with grid, row or orbit, in a contrasting tone. A separate piece in front, such as the keyboard of a computer, has its whole depth beyond the front face of the body. A roof slopes down outwards: right half turned 0,0,-30, left half 0,0,30. Details stand ON the surface: work out its height there first. A keyboard has 3 or 4 rows of separate keys, a wheel has spokes, a radio has a grille and dials.
FINISH. The editor sculpts what you draw: solids of the SAME letter that overlap melt into one smooth body with soft joins, and different letters meet in a clean seam. So build a curved or living mass from 3 to 6 overlapping balls, cones, Y and paths of one letter (the body of a teapot, a seat, a hull, a tree), taper what tapers in reality, and change letter where two materials or two parts must stay apart. Wood gets its grain along the longest side of each part, metal and glass their reflections. Glass around other parts (a tank, a jar, a dome with something inside) becomes see-through, and so does a light part whose id is "beam" (a ray of light): draw what is inside.
A feature on a surface is its own thin part that sticks out 1 to 3 in front of it: for a box centred at z 10 with depth 40 the front is z 30, so its door has centre z 31 and depth 3. Knobs, screens, windows, handles, lids, hinges and labels go this way.
A box, ball or pad can also carry 1 to 3 flat marks on its front, in percent of that part, u,v from -100 to 100 with 0,0 at the centre: "| border c 5,2" an edge of width 5, inset 2; "| oval c u,v w,h"; "| ink c width u,v u,v" a line; "| fill c u,v u,v u,v" a polygon. Do not paint what should have volume.
Do not add scenery, floor, smoke, light beams or text.`;

const samples = EXAMPLES.map(([idea, answer], i) => `\n\nEXAMPLE ${i + 1}. Request: ${idea}\n${JSON.stringify(answer)}`).join('');

export const objectGuide = () => GUIDE + samples + '\n\nThe request is the next message. Write "name" in its language.';
export const objectExamples = EXAMPLES.map(([, answer]) => answer);

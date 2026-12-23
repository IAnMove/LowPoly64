// Only teach strokes. The prompt contains no subject, asset ID or finished design.
import { anchorGuide } from './anchor-guide.js';
import { compactPaintGuide, paintGuide } from './paint-guide.js';
const subjects = {
  actor: 'character. Follow the requested action and anatomy. Build the line of action first. Offset the main masses and vary joint angles to express weight or flight. Match every joint in XYZ',
  object: 'prop. Respect gravity and function. Make the outline unmistakable from the front AND side',
  set: 'diorama. Let the requested setting determine the layout. Choose a view and vary silhouettes, scale and depth across it. Ground each supported mass',
};
const eras = { psx: 'low-poly PS1', n64: 'Nintendo 64', dreamcast: 'Dreamcast', ps2: 'PS2', ps2plus: 'late PS2', ps3: 'detailed PS3' };

export const holeGuide='Real openings in box or pad: append | hole 0,0 48,50 (local u,v -100..100, width%,height%) or | hole 0,0 38 (diameter % of shorter side). Overlapping rectangles cut a stepped opening. Leave its center empty.';

// At low output caps a large mandatory stroke count can exhaust the reply
// before its closing bracket. Keep the chosen tools, scale down the task.
export function drawingGuide(profile, look, technique='sections', limit) {
  if(technique==='paint'&&(limit===1024||limit===2048)&&Object.hasOwn(subjects,profile)){
    return compactPaintGuide(profile,Object.hasOwn(surfaces,look)?surfaces[look]:surfaces.ps2plus,limit);
  }
  const full=techniqueGuide(profile,look,technique);
  if(limit!==1024&&limit!==2048)return ['paint','contour'].includes(technique)?full+'\n'+holeGuide:full;
  const count=limit<=1024?'8-12':'14-21';
  return full.replace(/\b\d+-\d+ (?=parts\b|strings\b|lines\b)/g,count+' ')
    .replace('12-24 points',limit<=1024?'5-8 points':'8-14 points')+
    '\nShort reply. Draw the defining masses and their joints first. Keep only the most distinctive accents. Close the JSON.';
}

function techniqueGuide(profile, look, technique) {
  if (!Object.hasOwn(subjects, profile)) throw Error('Elige escena, personaje u objeto.');
  if(technique==='paint')return paintGuide(profile,Object.hasOwn(surfaces,look)?surfaces[look]:surfaces.ps2plus);
  if(technique==='anchors')return anchorGuide(profile,Object.hasOwn(surfaces,look)?surfaces[look]:surfaces.ps2plus);
  if(technique==='contour')return contourGuide(profile,look);
  if(technique==='curves')return curvesGuide(profile,look);
  if(technique==='relief')return reliefGuide(profile,look);
  const era = Object.hasOwn(eras, look) ? eras[look] : eras.ps2plus;
  const subject = subjects[profile];
  return [
    'Design an original ' + era + ' game ' + subject + '. Aim for a beautiful hand-painted illustration translated into 3D. Choose a distinctive visual motif and repeat it in structure and fine detail. Deep shadow colors, rich midtones, bright jewel accents. Avoid generic blobs, beads and boxes.',
    'Return JSON ONLY {"name":"...", "draw":[strings]}. 28-42 parts. Each string: "uniqueId #RRGGBB shape tuples". Short ASCII id. Repeat exact hex colors for harmony. No code, assets or links.',
    'ONE grid in cm, integers. Front view: X right, Y up. Large positive Z in front toward viewer. Main dimension 120. ALL widths are FULL and >=1. Use * after id for mirrored pairs, drawing ONLY one half with positive X. No * on central shapes.',
    'Only the following shapes. For large masses sculpt with slices. Every slice is FIVE numbers. Give major volumes an elegant profile with 4-7 slices. Vary the centers. Use layers and overhangs.',
    'Y = horizontal oval slices (x,y,z,width,depth) from low to high Y. "p #245E70 Y 0,10,0,38,28 0,28,-5,24,16 0,44,0,32,24 0,48,3,14,16". For square slices use B instead of Y. Z = vertical oval slices (x,y,z,width,height) from far to near in rising Z.',
    'path = smooth curved solid, 2-10 points (x,y,z,diameter). "q* #D7B647 path 5,22,0,10 23,29,6,6 30,46,2,1". For flattened curves use ribbon with x,y,z,width,depth. Taper tips to 1.',
    'Small details: box or ball takes center and size. "s #941B48 box 0,38,12 16,4,5". For a repeated detail append " | row N,dx,dy,dz" e.g. "k #F1DEAB box -12,30,18 2,7,2 | row 9,3,0,0".',
    'Place each mass with its base overlapping the last. Bury first points of appendages in their supports. Reuse XYZ. Carve ridges and decorative seams with thin paths along the surface. Avoid detached pieces. Return complete JSON.'
  ].join('\n');
}

// Alternate explanations of the same numeric grammar. Each example is
// an isolated operation. A technique changes how an author draws.
const motifs={
  object: "one highly distinctive game prop. Make its function plausible in side view. Place both ends of each handle, strut or axle inside their supports",
  actor: "an expressive game character in a clear pose. Push the gesture and the negative space around limbs. Joint centres have to match. Make its gaze and face legible with layered details",
  set: "an original miniature 3D world. Stage the requested subject in a clear silhouette. Place smaller elements at different depths to give context and scale. Ground the composition",
};
export const drawingLooks=Object.freeze({
  n64:'Nintendo 64. Rounded low-poly silhouettes, soft color gradients, vivid accents and filtered textures.',
  dreamcast:'Dreamcast. Tapered shapes, clean decals, luminous colors and cool shadows on glossy trim.',
  psx:'Bold PS1 silhouettes, faceted planes, limited hues and strong value shapes.',
  ps2:'PS2 painted style. Deliberate contours, broad masses and graphic accents.',
  ps2plus:'Illustrated PS2 style. Flowing shapes, rich midtones, sculpted trim and deep coloured shadows.',
  ps3:'PS3 game art. Layer contrasting materials. Add seams, thin trim, recessed shapes and one highlight.',
});
const surfaces=drawingLooks;
function reliefGuide(profile,look) {
  const count=profile==='set'?'36-52':'26-40';
  return [
    'Sculpt '+motifs[profile]+'. '+(Object.hasOwn(surfaces,look)?surfaces[look]:surfaces.ps2plus),
    "Return exactly one JSON object with name, palette, draw. palette maps 5-9 short IDs to \"#RRGGBB material\". Materials: paint, wood, glass, metal, leather, cloth, rubber, light, skin, stone, leaf. Main color, deep shadow hue, a jewel color, tiny bright accents. Avoid pure white.",
    "draw is an array of "+count+" strings \"id color shape tuples\". Short unique ASCII id, color MUST be in palette. For bilateral shapes append * to the id of the right half to reflect it. Never write the left half too. Never star a centered shape.",
    "ONE integer grid in cm: X right, Y up, +Z toward us. Main dimension 120. Put the nose at positive Z, the tail at negative Z. Full sizes >=1. Commas within tuples, spaces between.",
    "Design the three largest volumes first. Exaggerate the most unusual silhouette. Match joint XYZ exactly. Start attached curves WELL INSIDE supports. Stack centers LESS than half the combined height apart. Check the assembly from front AND side.",
    "ball, box, cyl, cone, ring: X,Y,Z W,H,D and optional rotation as three degrees. Cyl and cone point up Y, 90,0,0 aims forward. Ring faces +Z. Stretch balls.",
    "path: a smooth solid through 2-10 knots, EACH x,y,z,diameter. \"a* c path 6,30,0,12 32,47,5,7 30,65,4,1\". Taper tips to 1. For a flattened stroke use ribbon with x,y,z,width,depth at EVERY knot. Width spans the front view. Use ribbonxz for a broad horizontal blade.",
    "xy: Z,thickness then 3-12 X,Y corners in FRONT view. xz: Y,thickness then X,Z corners as seen from ABOVE. \"b* c xz 46,5 4,21 53,-4 62,-16 5,-8\". Absolute outline in order, never cross.",
    "dot@part U,V W,H,D embeds an oval in the FRONT of an earlier part. line@part thickness U,V U,V ... draws raised lines on it. ONLY U,V are percentages of that part, center 0,0 and edges ±100. Stay within ±70. Stack details on details.",
    "Use multiple curved strokes or cutouts as major shapes. Repeat a distinctive graphic motif in contrasting relief. Leave quiet areas. No generic stacks of boxes or beads. Check palette and mirror flags. No code, prefabs, links or prose.",
  ].join('\n');
}

function curvesGuide(profile,look) {
  const subject=profile==='actor'?'expressive 3D character with a clear line of action, offset masses, varied joint angles and connected ends':
    profile==='set'?'small 3D world with a strong focal silhouette and connected sets':'finely designed game object';
  const lines=[
    'Invent one '+subject+' from scratch. Return JSON only: name, palette (object mapping 5-9 short IDs to "#RRGGBB material"), draw (24-38 strings, each a part). Materials paint, wood, glass, metal, leather, cloth, rubber, light, skin, stone, leaf. Use mostly midtone paint with contrasting shadows, limited bright accents and little metal.',
    'Use ONE common XYZ grid in cm, integers. Front view: X right, Y up. Side view: Z towards viewer, large positive Z is the NOSE. Main shape spans ~120 cm. Establish major extremes and the location of key joints first. Equal points must have identical XYZ in different parts. All shapes overlap supports. Never place details in empty air.',
    'Every string is "id color shape tuples". Short unique ASCII id, color from palette. Append * to id to reflect across x=0: draw ONLY the right side once, never a centered part. Commas INSIDE tuples, spaces BETWEEN tuples. Positive full sizes, not radii.',
    'ball, box, cyl, cone, ring: X,Y,Z W,H,D and optional rotation rx,ry,rz degrees. Centered. Ball can stretch. Cyl and cone point up. Ring faces viewer. "a ink ball 0,38,-2 26,20,16".',
    'path: 2-10 knots, EACH x,y,z,diameter. A smooth tapered stroke. "b* ink path 4,21,0,9 19,28,5,6 30,24,8,1". End diameter 1 for a point. Use for curved volumes, seams and ornament.',
    'ribbon: like path with FIVE numbers at every knot x,y,z,width,depth. A sculpted broad solid, bends and tapers. "c* ink ribbon 10,34,0,8,4 26,39,4,18,6 36,64,5,1,1".',
    'xy: Z,thickness then 3-12 X,Y corners in FRONT view. "d ink xy 9,3 -8,12 0,18 8,12 0,8". xz: Y,thickness then X,Z corners as seen from ABOVE. "e* ink xz 6,5 5,0 24,-8 26,-20 8,-7". Trace a solid outline in order, never cross. Absolute positions.',
    'Use at least two flowing, multi-point ribbons or cutouts for the boldest silhouettes. Avoid stacks of boxes or beads. Give the subject a readable side profile. Layer a smaller contrasting volume inside the main outline. Draw meaningful markings with thin paths following the surface. Keep appendages thick at the base, taper outward. Push the most unusual feature. Check all coordinates. No prefabs, code or links, only JSON.'
  ];
  if(look && look!=='ps2plus' && Object.hasOwn(surfaces,look))lines.splice(1,0,surfaces[look]);
  return lines.join('\n');
}
function contourGuide(profile,look) {
  const subject={
    object:'prop. Respect how it works, and show that in its side profile',
    actor:'character. Show the requested action through asymmetry, negative space and a clear line of action. Connect the joints. Invent expressive features',
    set:'diorama. Arrange a foreground, middle and background. Include a small element to show scale. Ground the forms, leave space between them',
  }[profile];
  return [
    'Sculpt an original '+(eras[look]??eras.ps2plus)+' game '+subject+'. First imagine a striking full silhouette, then divide it into interlocking shapes. Elegant proportions, broad clean areas, rich dark hues and a single luminous accent.',
    'JSON only {"name":"...", "draw":[strings]}. 22-36 lines. Each is "id #RRGGBB shape numbers" with a unique short ASCII id. Repeat the same few colors. Optional #RRGGBB:metal or :glass. No code, assets, comments or links.',
    'One world grid in cm, integers. Front view X right Y up, Z points toward viewer. Whole subject about 120 cm. Use id* to mirror one part from +X to -X, never mirror central pieces. FULL dimensions, minimum 1.',
    'Sculpt from outlines. pad z,depth x,y x,y ... inflates a hand-drawn front silhouette, broad in the middle, thin at its edges. Example of notation "a* #1D7379 pad 0,14 4,25 9,40 26,48 21,31 11,23". Use 5-12 points in perimeter order, distinct, no crossings, absolute coordinates. Use padxz y,height x,z x,z ... for a top view. Use xy or xz instead of pad or padxz for flat panels. Use several distinctive silhouettes.',
    'For round parts use Y with 3-7 horizontal oval slices from low to high. Every slice is x,y,z,width,depth. "b #59868B Y 0,2,0,20,16 0,21,0,34,32 0,37,-4,12,16". For boxy slices use B.',
    'path uses 2-9 knots x,y,z,diameter to draw a curved solid. Vary thickness. "q #EEBC77 path 0,8,2,7 6,20,3,4 15,21,5,1". For small details use box or ball with center x,y,z and size w,h,d.',
    'Anchor details on the FRONT of an earlier part using dot@id u,v w,h,d or line@id thickness u,v u,v ... . Only u,v are percentages, center 0,0 and edges ±100. Raise trim and expressive marks. Finish each line. Check that adjacent forms overlap a little in all three axes. Keep all important features visible.',
  ].join('\n');
}

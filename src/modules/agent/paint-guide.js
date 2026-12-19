// The model authors the silhouette and every vector mark. Each example
// describes a single tool in a local coordinate frame.
const aim={
  actor:'a character in action. Draw a striking pose and expressive features. Give limbs distinct bends and readable gaps. Put the face art on ONE exposed surface. Count the limbs and make their ends touch whatever is held.',
  object:'a game prop. Make the requested silhouette, function and key mechanisms unmistakable. Describe the materials through their surface graphics.',
  set:'a 3D diorama. Ground the masses and keep open space between them. Design a foreground, middle distance and skyline. Paint the small architectural details directly on the surfaces.',
};

export function paintGuide(profile,look) {
  return [
    'Art-direct '+aim[profile]+' '+look+' Think in shapes like a screen print. Repeat a distinctive visual motif at three scales. Strong silhouettes, negative space, dark edges, selective luminous accents.',
    'Return JSON only with name, palette, draw. No code, assets or links. palette maps 5-9 single letters to "#RRGGBB" colors. draw is 16-28 strings, each "id color shape coordinates" with optional paint after |. Short ASCII ids. Reuse your palette exactly.',
    'One world grid in cm, integers. Front view x right, y up, z toward viewer. Whole subject about 120. Keep masses connected with overlapping depth. Push foreground forms toward positive z. Draw asymmetric elements separately. Use id* to mirror one right hand piece across x=0 when wanted.',
    'Sketch the silhouette and connections FIRST. Decide width, height, depth. Gravity is -Y. Horizontal forms extend in Z, never Y. TOP outline: "p a padxz 18,5 -8,12 7,9 16,-4 -4,-7" (y,height then x,z; paint faces up). FRONT outline: "f b pad 11,7 -9,3 11,4 8,22 -5,19" (z,depth then x,y). Numbers only. 4-12 corners in perimeter order. xy gives a flat FRONT panel. Overlap edges in 3D.',
    'path connects 2-9 knots x,y,z,diameter as a curved solid. Vary thickness and match end positions. "q b path 3,7,0,9 8,25,4,7 19,28,2,1". For minor parts use ball or box with center x,y,z and full size w,h,d.',
    'PAINT the important surfaces! Append 1-4 marks on the same line. Paint is LOCAL to that shape. u,v from -100 to 100, center 0,0. Widths in % of the whole shape. Paint layers in order with palette letters. All marks mirror with the piece.',
    '| border c 4,3 follows the real outline in color c with width 4 and inset 3. | fill d -55,-30 0,68 55,-30 paints a polygon of 3-10 corners. | ink e 5 -40,20 0,50 40,20 draws a stripe of width 5 through 2-8 points. | oval f 0,20 16,32 paints center u,v and full size w,h. Mix these tools for narrative details. Use actual numbers. Finish every line.',
  ].join('\n');
}

export function compactPaintGuide(profile,look,limit){
  const short=limit===1024;
  return [
    'Design '+aim[profile]+' '+look,
    'Tiny budget. JSON only {"name":"...", "draw":[strings]}. Use '+(short?'8-12':'14-21')+' strings, SHORT lines. Each is "id #RRGGBB shape numbers". Unique short ASCII ids. Reuse 4 colors. No code, assets or links.',
    'Centimetres, X right Y up +Z toward us. Main dimension 100. Overlap masses. id* mirrors one positive-X feature to both sides. box or ball takes center x,y,z then w,h,d. Example "k #245577 box 0,15,2 40,30,8".',
    'Sculpt with path using x,y,z,diameter knots: "p* #991142 path 12,22,0,9 24,36,3,7 30,39,12,2". FRONT silhouette: "a #183344 pad 0,12 -9,3 11,4 8,22 -5,19" (z,depth then x,y). TOP: padxz y,height then x,z. 4-6 corners.',
    'Complete the silhouette first. Decorate '+(short?'only two':'up to five')+' surfaces, ONE mark each. Append | border #EECC88 5 or | oval #EE8822 0,0 30,24 on a solid. For a real window on box use | hole 0,0 60,50. Local center ±100, sizes %. Close the JSON.',
  ].join('\n');
}

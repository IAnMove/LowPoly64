// Teach a generic reference, not any subject-specific skeleton.
const aim={
  actor:'a character caught in the requested action, readable in silhouette. Plan the pose first. Offset the main masses along a strong line of action. Give opposite limbs different bends, heights and depths. Use the actual number of limbs. Carry the weight or show real airtime. Keep a prop in contact with its grip. Make a deliberate expression',
  object:'one functional game prop. Express what makes it unusual in silhouette. Identify real contacts between the main volumes, extremities, braces and fine details. Preserve cutouts and negative space',
  set:'a diorama with an unmistakable subject and depth. Design its skyline, spaces and routes first. Reuse coordinates wherever structures meet. Show scale through a small foreground detail',
};

export function anchorGuide(profile,surface){
  return [
    'Design '+aim[profile]+'. '+surface,
    'Return one JSON object with name, anchors and draw only. No code, assets, templates, comments or explanations. One world grid in cm, integers. Front view X right, Y up, positive Z toward us. Overall size about 120. All widths are FULL. Choose 4-6 rich colors and one luminous accent.',
    'Invent 12-24 points to define your pose FIRST. anchors maps short ASCII names to numeric [x,y,z] triples. Plan the big masses AND their joints. Use @name to place each point in several strokes. No calculations.',
    'draw is an array of 24-36 strings, "id #RRGGBB shape tuples". Short unique IDs. The letters p,q,r below stand for YOUR named points. Draw sides independently. No mirror stars. Keep the silhouette legible. Start and end inside supports. Connect all masses.',
    'Use these tools only. ball and box: center then width,height,depth cm. "a #CCA660 ball @p 24,18,16". Build major masses with stretched volumes. Keep offsets clear. If one volume covers another push the smaller outward toward positive Z.',
    'path draws a smooth solid through 2-9 knots @point,diameter. "b #762049 path @p,12 @q,9 @r,2". Vary thickness and taper ends. Finish slender tips at 1. For a flattened stroke use ribbon with width,depth at EVERY knot: "c #ECA44D ribbon @p,8,4 @q,22,6 @r,2,1". For sweep and gesture, bend through three or more points. Tie all ends together by using the SAME anchor name.',
    'Layer expressive details on a real surface with stamp@id u,v width,height. ALL FOUR numbers are percentages. Center 0,0 and edges ±100. Width and height as % of the earlier part. "d #321030 stamp@a -35,25 18,16". For fine strokes use line@id thicknessInCm u,v u,v ... . Keep accents small. Leave quiet areas. Finish each line.',
  ].join('\n');
}

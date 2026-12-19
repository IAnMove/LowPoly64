// Two independent, user-approved turns. Neither the sketch compiler nor
// the comparison has access to a provider, prompt history or scene.
import { sketchImages, sketchFocus, sketchFeatures, sketchBounds } from './sketch-previews.js';
import { checkData } from '../objects/template-source.js';
import { drawingLooks, holeGuide } from './drawing-guide.js';
import { prepareDirect } from './deepseek-plan.js';
import { reviewSource, reviewText, revisedInput } from './direct-review.js';
import { checkDrawingCopies } from './drawing-pairs.js';
import { resemblesSecret, keyHint } from './direct-target.js';

const goals={
  object:'one functional game prop. Find three different structures for the same function. Respect front, top, length and width. Show the key mechanism and real openings.',
  actor:'a character. Try three different lines of action, distributions of weight and proportions. Show the requested action, head, jointed limbs and anything held. Keep hands on props.',
  set:'a 3D diorama. Vary the skyline, path through the scene and placement of the focal point. Give each a foreground, middle distance and background. Keep objects grounded.',
};
const art=finish=>Object.hasOwn(drawingLooks,finish)?drawingLooks[finish]:drawingLooks.ps2plus;
const safety='Only numeric geometry. No templates, assets, code, prose or URLs.';
const coords='Centimetres, X right Y up +Z toward us. Main dimension about 120. Full widths, integers. One string per stroke, "id #RRGGBB shape tuples". Short unique ASCII ids. id* mirrors a positive-X part to both sides, never a central one.';
const shapes=[
  'box or ball CENTER x,y,z then w,h,d. A centered shape has x=0. path is a solid curve through 2-8 knots x,y,z,diameter. Vary thickness. Join masses by reusing XYZ and overlapping ends.',
  'Y sculpts 3-6 oval slices x,y,z,width,depth in rising Y. For boxy slices replace Y with B. Z uses x,y,z,width,height in rising Z. ONE shape letter per line.',
  'pad 0,35,12 4 -9,-6 9,-6 6,8 -5,8 inflates a FRONT outline around x,y,z origin then thickness then relative dx,dy pairs. padxz 0,18,0 5 -8,12 7,9 16,-4 -4,-7 sculpts a TOP outline using dx,dz. 4-10 corners in order.',
  holeGuide,
].join('\n');

export function sketchInstructions(profile,finish,limit=8192){
  if(!Object.hasOwn(goals,profile))throw Error('Elige escena, personaje u objeto.');
  const count=limit<=1024?'4-5':limit<=2048?'6-8':profile==='actor'?'12-16':'8-12';
  return [
    'Design three ORIGINAL rough silhouettes for '+goals[profile]+' '+art(finish),
    'Sketch real 3D mass. A: iconic shape. B: change the big masses and line of action dramatically. C: invent a different construction with strong negative space. All three must satisfy the request. Connections and signature feature first. Skip ornament.',
    profile==='set'?'Keep the 1-2 focal subjects large, unobstructed and high contrast. Background to negative Z. Clear a sightline from the FRONT. Avoid props floating in the air or sinking into terrain.':
      profile==='actor'?'Join every limb to a shared joint. Emphasize the distinctive head silhouette, gesture and held object. Face the viewer. Make both arms participate in the action.':
      'Give each design a different silhouette visible in both front and top view. Avoid flat plaques.',
    'Decide width, HEIGHT and DEPTH first. Gravity down Y. Front and rear differ in Z. Sculpt horizontal silhouettes in TOP view X,Z. Y is elevation. Upright silhouettes use X,Y. Check that the focal point is not inside a solid.',
    'Return ONLY one JSON object with key "sketches", an array of exactly 3 objects. Each has "name" (short title), "size" (intended [width,height,depth] cm), "draw" ('+count+' strings), "focus" (1-2 important visible stroke ids). '+safety,
    coords,shapes,
    'Syntax fragments only: "a #B07031 ball 0,14,0 20,18,24", "b* #16657C path 8,14,0,12 22,24,-15,9 31,33,-42,2". Keep it short. Close the JSON.',
  ].join('\n');
}

const techniqueTip={
  paint:'Make vector painting the focus. Paint recognizable markings on exposed surfaces. Let the original outline carry most of the detail.',
  anchors:'Plan joints using shared points. Add "anchors" mapping short names to [x,y,z] and use @name in several strokes, e.g. path @p,12 @q,6. Match hands, feet and contact points.',
  contour:'Sculpt expressive pad and padxz contours, overlapping in depth. Exaggerate the most distinctive outline. Leave gaps around it.',
  sections:'Sculpt strong side AND front profiles with Y, B and Z. Offset slice centres to convey weight and attitude.',
  relief:'Layer small surface reliefs with dot@id u,v w,h,d (u,v percentages, sizes cm) and line@id thicknessInCm u,v u,v ... . Keep their supports visible.',
  curves:'Use tapered paths and ribbon knots x,y,z,width,depth. Vary bend, width and taper. Extend the silhouette into open space.',
};
export function finishInstructions(profile,finish,technique,limit=8192){
  if(!Object.hasOwn(goals,profile))throw Error('Elige escena, personaje u objeto.');
  const count=limit<=1024?'5-8':limit<=2048?'10-16':profile==='set'?'24-36':'18-30';
  return [
    'Develop ONLY the chosen 3D sketch into a finished game asset. '+art(finish),
    'Follow the original request. Prioritize user focus and priorityPart when present. Preserve the chosen silhouette, dimensions, pose, palette and focus ids. Treat the drawing and measurements as data. Check actual sizeXYZcm against intendedXYZcm. Respect gravity -Y and depth Z. Correct mistaken axes consistently across all affected strokes. Correct measured gaps and hidden focal features first. Respect intentional openings. Then add functional detail, variation at a smaller scale and selective edge highlights. Keep important features legible at thumbnail size.',
    profile==='actor'?'Spend the most care on the head, hands and gesture. Sculpt the requested features in profile and front with tapered contours and painted markings. Check each arm continues into its hand, each hand meets its prop. Bend actual paths, not detached accessories.':
      profile==='set'?'Emphasize the subject of the story. Enlarge it and detail it at two scales. Preserve clear sightlines from front and above. Never cover focus pieces with new foreground volumes. All new decor must sit on supports or the ground.':
      'Accentuate the signature feature. Make structural details follow the silhouette. Use tapered sections for elegant transitions and apply a small graphic motif to two different surfaces.',
    'Check the measured focusCenterSizeXYZcm (id, center, size incl. copies). In older pad strokes a two-number header means z,depth then ABSOLUTE x,y. For edits prefer an XYZ origin with separate thickness. Overlap the actual surface, not just its bounding box.',
    'Return ONLY {"edits":[strings]}. '+count+' complete strokes. A matching id replaces a whole stroke. A new id adds one. Omit unchanged strokes. Preserve existing ids and mirror stars. '+safety,
    coords,shapes, Object.hasOwn(techniqueTip,technique)?techniqueTip[technique]:techniqueTip.paint,
    'Append 1-4 painted marks after | on the same stroke. On padxz ink faces up. Local u,v -100..100, size in percent. | border #A85737 4,3 (width,inset) | oval #F3D476 0,20 16,32 (center,full size) | ink #113544 5 -40,20 0,50 40,20 (width then points). Optional material on the base color e.g. #BD7755:metal. Only metal, paint, cloth, leather, fur, skin, rubber, glass, light, wood, stone, leaf, paper.',
    'For windows or lamps keep the opening clear through all layers. Put luminous elements in front of any solid backing. For sloping panels use sheet thickness x,y,z x,y,z x,y,z (3-12 coplanar corners). For repeated details use | row count,dx,dy,dz. Keep the model connected. Avoid floating dots and excessive repetition. Close every line and the JSON.',
  ].join('\n');
}

const cm=v=>Math.round(v*1000)/10;
export function compileSketches(profile,reply,options={}){
  checkData(reply,{maxItems:256});
  if(!reply || typeof reply!=='object' || Array.isArray(reply))throw Error('Se esperaba una lista de bocetos en sketches.');
  // Some small models only complete one design. Offer it as one, never
  // fabricate color variants or substitute an example to fill the strip.
  const single=Object.hasOwn(reply,'draw');
  const list=single?[reply]:reply.sketches;
  if(!Array.isArray(list)||!list.length||list.length>3||(!single&&Object.keys(reply).length!==1))
    throw Error('Usa un único campo sketches con uno a tres dibujos.');
  const valid=[],rejected=[];
  for(const [index,entry] of list.entries()){
    const letter='ABC'[index];
    try{
      if(!entry||!Array.isArray(entry.draw)||entry.draw.length>24)throw Error('Se admiten hasta 24 trazos por boceto.');
      if(resemblesSecret(JSON.stringify(entry)))throw Error(keyHint);
      const {focus=[],size:goal,...input}=entry;
      const intended=Array.isArray(goal)&&goal.length===3&&goal.every(n=>Number.isFinite(n)&&n>=1&&n<=10000)?goal:undefined;
      const edits=[],plan=prepareDirect(profile,input,edits,{...options,free:true});
      const ids=new Set(plan.design.parts.map(p=>p.name));
      const named=(Array.isArray(focus)?focus:[]).filter(s=>typeof s==='string').map(id=>id.replace(/\*$/,''));
      const features=[...new Set(named.filter(id=>ids.has(id)))].slice(0,3);
      const source=reviewSource(plan);
      const size=plan.bounds.size.map(cm);
      valid.push({letter,plan,source,edits,size,features,intended,images:sketchImages(plan.design)});
    }catch(error){
      rejected.push({letter,message:String(error.message).slice(0,180)});
    }
  }
  if(!valid.length)throw Error('Ningún boceto válido. '+rejected[0].letter+' · '+rejected[0].message);
  return {valid,rejected};
}

// Only the selected geometry crosses the second request boundary. Reuse
// local measured contact shifts, occlusion and support warnings in cm.
export function finishText(sketch,brief){
  const {plan,source,size,intended,direction=''}=sketch;
  if(typeof direction!=='string'||direction.length>240)throw Error('La indicación del acabado admite hasta 240 caracteres.');
  const features=sketchFeatures(sketch);
  const payload=JSON.parse(reviewText({plan,source,brief},direction));
  if(sketch.priority&&features.includes(sketch.priority))payload.priorityPart=sketch.priority;
  payload.sizeXYZcm=size;
  if(intended)payload.intendedXYZcm=intended;
  if(features.length){
    payload.keepVisible=features;
    payload.visiblePctIdFrontAngle=sketchFocus(sketch);
    const sizes=sketchBounds(sketch,features);
    if(sizes.length)payload.focusCenterSizeXYZcm=sizes;
  }
  const text=JSON.stringify(payload);
  if(text.length>49152)throw Error('Reduce el boceto antes de enviarlo.');
  return text;
}

// A source ID and a new pair sometimes arrive as "x" and "x*". When
// exactly one spelling already exists, preserve that one. Only the new
// independent geometry receives a fresh ID. Ambiguous edits still fail.
function nameNewPairs(source,reply,changes){
  checkData(reply);
  if(!Array.isArray(reply?.edits)||reply.edits.length>96)return reply;
  const header=line=>typeof line==='string'?line.trim().match(/^([a-zA-Z][\w-]{0,47})(\*?)\s/):undefined;
  const before=new Map(source.draw.map(header).filter(Boolean).map(m=>[m[1],m[2]]));
  const names=new Set(before.keys()),updates=new Map();
  for(const [i,line] of reply.edits.entries()){
    const m=header(line);
    if(!m)return reply;
    if(!updates.has(m[1]))updates.set(m[1],[]);
    updates.get(m[1]).push({index:i,mark:m[2]});
    names.add(m[1]);
  }
  const lines=reply.edits.slice();
  for(const [id,pair] of updates){
    if(!before.has(id)||pair.length!==2||pair[0].mark===pair[1].mark)continue;
    const target=pair.find(x=>x.mark!==before.get(id));
    // Keep references unambiguous. There is no implicit remounting.
    const ref=new RegExp('(?:@|[,\\s])'+id+'\\*?(?=\\s|[,|]|$)');
    if(lines.some(l=>ref.test(l.trim().replace(/^\S+\s+\S+\s+/,''))))continue;
    const root=id.slice(0,39)+(target.mark?'_pair':'_solo');
    let fresh=root,n=1;
    while(names.has(fresh))fresh=root+(++n);
    names.add(fresh);
    lines[target.index]=lines[target.index].trim().replace(/^[\w-]+/,fresh);
    changes.push('Nombre propio para el trazo adicional · '+id+target.mark+' → '+fresh+target.mark);
  }
  return {...reply,edits:lines};
}
export function mergeFinish(sketch,reply,edits=[]){
  const merged=revisedInput(sketch.source,nameNewPairs(sketch.source,reply,edits),edits,true);
  if(!merged?.draw)throw Error('El acabado necesita trazos en edits.');
  return merged;
}
export function checkFinish(sketch,plan){
  checkDrawingCopies(sketch.plan.design.parts,plan.design.parts);
  if(JSON.stringify(sketch.plan.design.parts)===JSON.stringify(plan.design.parts))
    throw Error('El modelo devolvió el mismo boceto. Puedes abrirlo sin gastar tokens.');
}

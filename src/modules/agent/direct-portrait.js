import { compileWorkshop } from '../objects/workshop.js';
import { repair } from '../objects/object-fix.js';
import { geometryNotes, regression } from './direct-fit.js';

const round=v=>+v.toFixed(5);
const single=p=>p?.size&&!p.mirror&&!p.rotation&&!p.repeat&&!p.radial;
const side=p=>p.attach?.face==='left'?-1:p.attach?.face==='right'?1:0;
const words=name=>name.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_\d-]+/g,' ');
const ear=/\b(?:ear|oreja)s?\b/i;
const hand=/\b(?:hand|wrist|mano|muñeca)s?\b/i;
const shoulder=/\b(?:shoulder|hombro|socket|deltoid)s?\b/i;
const head=/\b(?:head|face|cabeza|cara|skull)s?\b/i;
const skin=(a,b)=>a.material==='skin'||Boolean(a.color&&b.color&&a.color.toLowerCase()===b.color.toLowerCase());
const simple=p=>!p.rotation&&!p.radial&&!p.repeat&&!p.print;
const segment=(a,b)=>Math.hypot(...a.center.map((v,i)=>v-b.center[i]));

// Only a matching pair of very short shoulder-to-hand connectors can be
// unfolded automatically. A raised hand in world space, an offset, a grip
// on a second limb or an explicit elbow are all intentional poses.
function sleeves(parts,layout,face) {
  const part=id=>parts.find(p=>p.name===id);
  const links=p=>parts.filter(q=>q.from?.to===p.name||q.to?.to===p.name);
  const arms=[];
  for(const p of parts){
    if(!single(p)||p.at||!side(p)||!hand.test(words(p.name))||!skin(p,face)||
       !['sphere','loft','bevel'].includes(p.shape)||p.attach.pin||p.attach.copy)continue;
    const joint=part(p.attach.to);
    if(!single(joint)||side(joint)!==side(p)||!shoulder.test(words(joint.name)))continue;
    const torso=part(joint.attach.to);
    if(!single(torso)||torso.size[1]<face.size[1]*.6)continue;
    const wires=links(p);
    if(wires.length!==1 || links(joint).length!==1)continue;
    const rod=wires[0];
    if(rod.shape!=='rod'||rod.from?.to!==joint.name||rod.to?.to!==p.name||rod.mirror||
      rod.from.face!=='center'||rod.to.face!=='center'||rod.width>torso.size[1]*.44)continue;
    const q=layout.get(p.name),anchor=layout.get(joint.name);
    const length=segment(q,anchor),h=torso.size[1];
    if(length>.395*h || length>2*rod.width || length<(p.size[0]+joint.size[0])*.25)continue;
    const carrying=parts.some(o=>o.attach?.to===p.name);
    // Keep a small item outside the torso and well in front of the hip.
    const delta=[side(p)*h*(carrying?.238:.172),-h*(carrying?.29:.674),h*(carrying?.529:.215)];
    const by=delta.map((d,i)=>round(d-(q.center[i]-anchor.center[i])));
    arms.push({p,torso,by});
  }
  if(arms.length===2 && arms[0].torso===arms[1].torso && side(arms[0].p)!==side(arms[1].p))
    return arms;
  return [];
}

// A soft-edge head with painted facial features, fitted hair and skin-
// matched hands gives enough evidence for the organic profile. Literal
// boxes, characters in helmets and explicit custom profiles are left alone.
function contours(parts,layout,face,torso,program,describe) {
  const part=id=>parts.find(p=>p.name===id);
  if(!program.includes('drape('+face.name+',')||face.at||face.attach.gap!=null||face.attach.center||face.attach.tip)return;
  if(face.shape==='bevel'&&!face.marks.some(m=>m.op==='oval') && !face.print){
    const [w,h]=face.size;
    const cheek=round(Math.min(.9,.48+.29*w/h));
    const neck=part(face.attach.to);
    const depth=neck?.shape==='cone'&&single(neck)&&neck.size[1]<h*.4?
      Math.min(h*.104,neck.size[1]*.45):0;
    describe(face,s=>s.replace(/=\s*bevel\(([^(),]+,[^(),]+,[^(),]+)\)/,
      '=portrait($1,.59,'+cheek+',.44)').trimEnd()+(depth?' | move(0,-'+round(depth)+',0)':''),
      'Mandíbula y mejillas sobre el cuello');
  }
  for(const p of parts) {
    if(!simple(p)||p.at||!p.attach||p.attach.gap!=null||p.attach.center||p.attach.tip||
      p.attach.pin||p.attach.pad||p.attach.surface||p.attach.copy&&p.mirror!=='x')continue;
    const anchor=part(p.attach.to),name=words(p.name);
    const [w,h,d]=p.size??[];
    // Boots on opposite legs share a tread. Do not apply to a rigid
    // articulated foot, a support base, a thin outsole or a block.
    if(p.shape==='bevel'&&p.mirror==='x'&&/\b(boots?|shoes?|botas?|zapatos?)\b/i.test(name)&&
      p.attach.face==='bottom'&&anchor?.mirror==='x'&&/\b(legs?|shins?|piernas?)\b/i.test(words(anchor.name))&&
      h>w*.49&&d>w*.98&&p.material==='leather'&&!p.marks){
      describe(p,s=>s.replace(/=\s*bevel\(([^(),]+,[^(),]+,[^(),]+)\)/,'=shoe($1)').trimEnd()+
        ' | move(0,0,'+round(.129*d)+')','Puntera y caña sobre la suela');
    } else if(p.shape==='bevel'&&p.mirror==='x'&&/\b(pauldrons?|hombreras?|epaulettes?)\b/i.test(name)&&
      anchor===torso&&p.attach.face==='top'&&Math.abs(p.attach.align?.[0])>.71&&
      w<torso.size[0]*.5&&h<torso.size[1]*.44&&d<=torso.size[2]&&
      (!p.material||p.material==='metal')&&!p.marks){
      const side=p.attach.align[0]<0?'left':'right';
      describe(p,s=>s.replace(/=\s*bevel\(([^(),]+,[^(),]+,[^(),]+)\)/,'=form($1,.96,.46,0,.57)')
        .replace(/\btop\([^()]*\)/,side+'('+torso.name+',0,.84) | surface()'),
        'Hombrera sobre el brazo');
    }else if(!p.mirror&&anchor?.shape==='band'&&anchor.on===torso.name&&p.attach.face==='top'&&
      p.material==='leather'&&/\b(bag|pouch|satchel|bolso|bolsa|morral)\b/i.test(name)&&w<.42*torso.size[0]){
      const {center:a}=layout.get(p.name),{center:b}=layout.get(torso.name);
      const buried=a.every((v,i)=>Math.abs(v-b[i])+p.size[i]*.5<torso.size[i]*.48);
      if(!buried)continue;
      const u=Math.sign(p.attach.align?.[0]??1)*.71;
      describe(p,s=>s.replace(/\btop\([^()]*\)/,'front('+torso.name+','+u+','+
        round(Math.max(-.84,Math.min(.84,2*(a[1]-b[1])/torso.size[1])))+') | surface()'),
        'Bolsillo visible en la cintura');
    }
  }
}

export function fitPortrait(program,recipe,result) {
  const parts=recipe.parts;
  if(recipe.motion||recipe.modules?.length||!program.includes('eyes(')||!program.includes('mouth('))return;
  const faces=parts.filter(p=>p.marks?.some(m=>m.op==='eyes')&&p.marks.some(m=>m.op==='mouth'));
  const face=faces[0];
  if(faces.length!==1 || !single(face) || !head.test(words(face.name)) || !face.attach ||
     face.attach.face!=='top'||face.material && face.material!=='skin')return;
  const lookup=new Map(result.layout.map(l=>[l.name,l]));
  const skull=lookup.get(face.name);
  if(!skull||skull.pieces!==1)return;
  const [w,h,d]=face.size;
  if(w/h<.54||w/h>1.46||d/w<.56||d/w>1.48)return;
  const lines=program.split(/\r?\n/),fixes=[],names=[];
  const describe=(p,change,message)=>{
    const i=lines.findIndex(l=>l.split('=')[0].trim()===p.name);
    if(i<0||lines[i].includes('//')||/\b(?:scale|copy|move)\(/.test(lines[i]))return;
    const next=change(lines[i]);
    if(lines[i]===next)return;
    lines[i]=next;
    names.push(p.name);
    fixes.push('Línea '+(i+1)+' · '+p.name+' · '+message);
  };
  // A mirrored pair centered one head-length below its face often has
  // head-local coordinates written as absolute values. Require matching
  // skin, lateral position and scale. Never drag a whole accessory along.
  const ears=parts.filter(p=>p.mirror==='x'&&p.shape==='sphere'&&simple(p)&&!p.attach&&
    p.at&&skin(p,face)&&ear.test(words(p.name))&&Math.max(...p.size)<w*.36&&
    Math.abs(Math.abs(p.at[0])-w/2)<w*.146&&Math.abs(p.at[1])<h*.31&&
    Math.abs(p.at[2])<d*.36&&Math.abs(p.at[1]-skull.center[1])>h*.79&&
    !parts.some(q=>q.attach?.to===p.name||q.from?.to===p.name||q.to?.to===p.name));
  if(ears.length===1){
    const p=ears[0],mount=p.at[0]<0?'left':'right';
    describe(p,s=>s.replace(/\bat\([^()]*\)/,mount+'('+[face.name,round(p.at[2]*2/d),round(p.at[1]*2/h)].join(',')+') | inset()'),
      'Orejas sobre la cabeza');
  }
  const arms=sleeves(parts,lookup,face);
  for(const {p,by} of arms)
    describe(p,s=>s.trimEnd()+' | move('+by.join(',')+')','Desplegar la manga sin soltar la mano');
  // Determine the body from the placement chain, not a particular order of
  // declarations. A matching ear or hand anchors the skin classification.
  const neck=parts.find(p=>p.name===face.attach.to);
  const base=neck?.attach?.face==='top' && neck.size?.[1]<h*.55 ?
    parts.find(p=>p.name===neck.attach.to):neck;
  const torso=arms[0]?.torso??base;
  const human=parts.some(p=>(ear.test(words(p.name))||hand.test(words(p.name))) && skin(p,face));
  if(human && recipe.finish!=='plain' && single(torso) &&
    /\b(torso|chest|outfit|body|jacket|coat|tunic|vest|cuerpo|busto|chaqueta)\b/i.test(words(torso.name)))
    contours(parts,lookup,face,torso,program,describe);
  if(!names.length)return;
  try {
    const next=lines.join('\n');
    const proposed=compileWorkshop(next);
    if(proposed.parts.length!==parts.length||proposed.parts.some((p,i)=>p.name!==parts[i].name))return;
    const revised=repair({...recipe,parts:proposed.parts});
    if(!revised.ok||revised.pieceCount!==result.pieceCount||
       regression({...result,warnings:geometryNotes(result.pending)},
        {...revised,warnings:geometryNotes(revised.pending)}))return;
    return {program:next,names,fixes,result:revised};
  }catch(error){if(error.code!=='INVALID_OBJECT_RECIPE')throw error;}
}

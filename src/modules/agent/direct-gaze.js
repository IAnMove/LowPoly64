import { compileWorkshop } from '../objects/workshop.js';
import { repair } from '../objects/object-fix.js';
import { geometryNotes, regression } from './direct-fit.js';
import { measureFront } from './direct-visibility.js';

const abs=Math.abs;
const word=s=>s.toLowerCase().replace(/[_-]/g,'');
const side=s=>/^(?:eye(?:l|left)|lefteye|ojo(?:i|izq|izquierdo))$/.test(word(s))?-1:
  /^(?:eye(?:r|right)|righteye|ojo(?:d|der|derecho))$/.test(word(s))?1:0;
const clean=p=>p.shape==='sphere' && !p.at && !p.rotation && !p.radial && !p.repeat && !p.marks &&
  (!p.mirror || p.mirror==='x') && p.attach && (!p.attach.copy || p.attach.copy===1) &&
  !p.attach.gap && !p.attach.tip && !p.attach.pin;
const samples=[[0,0],[.27,0],[-.27,0],[0,.27],[0,-.27]];

// Compare only with unrelated solids. A pupil and its glint are supposed
// to appear over the white of an eye. They cannot count as an obstruction.
function sight(result,names){
  return measureFront(result,(rows,front)=>{
    const obstacles=[];
    for(const [name,row] of rows)if(!names.has(name))obstacles.push(...row.meshes);
    const hits=new Map();
    for(const name of names){
      hits.set(name,rows.get(name).meshes.map(m=>samples.filter(([u,v])=>{
        const x=m.center.x+u*m.size.x,y=m.center.y+v*m.size.y,z=front(m,x,y);
        return Number.isFinite(z) && obstacles.every(o=>front(o,x,y)<z+.0001);
      }).length));
    }
    return hits;
  });
}

// "on" means top. A pair of independently named eyes can instead have
// been described in face coordinates. Require both a measured overlap
// and actual burial in a second volume. Leave visible top eyes alone.
export function revealFace(program,recipe,result){
  if(recipe.motion || recipe.modules?.length || !program.includes('on(') || !program.includes('spot('))return;
  const {parts}=recipe;
  const eyes=parts.filter(p=>side(p.name));
  if(eyes.length!==2 || eyes.some(p=>!clean(p)||p.attach.face!=='top'||!p.attach.align||
    p.attach.surface||p.attach.center||p.mirror&&p.mirrorAbout!==p.attach.to))return;
  const [a,b]=eyes;
  if(side(a.name)===side(b.name) || a.attach.to!==b.attach.to || a.color!==b.color ||
     a.size.some((n,i)=>n!==b.size[i]) || a.mirror && b.mirror)return;
  const face=parts.find(p=>p.name===a.attach.to);
  if(!face?.size||face.mirror||face.repeat||face.radial||face.rotation||face.marks||
    !/^(?:head|face|cabeza|cara|rostro)$/.test(word(face.name)))return;
  const [w,h]=face.size,[ew,eh]=a.size;
  if(ew<w*.12 || ew>w*.43 || eh>h*.64 || eh<h*.11 ||
     eyes.some(p=>abs(p.attach.align[0])>.2 || p.attach.align[0]*side(p.name)<0))return;
  const [one,two]=eyes.map(p=>result.layout.find(l=>l.name===p.name));
  if(Math.hypot(...one.center.map((v,i)=>v-two.center[i]))>ew*.27)return;
  const duplicates=eyes.filter(p=>p.mirror).length;
  if(duplicates && !result.pending.some(i=>i.code==='COINCIDENT' &&
    eyes.some(p=>p.name===i.piece) && eyes.some(p=>i.related===p.name+'_X')))return;
  const names=new Set(eyes.map(p=>p.name));
  const layers=[];
  for(const p of parts){
    if(names.has(p.from?.to)||names.has(p.to?.to))return;
    if(!names.has(p.attach?.to))continue;
    if(!clean(p) || p.attach.face!=='front' || !p.attach.center || !p.attach.surface ||
       !p.mirror || ![p.attach.to,face.name].includes(p.mirrorAbout) ||
       Math.max(p.size[0]/ew,p.size[1]/eh)>.94 || layers.length>=5)return;
    layers.push(p);
    names.add(p.name);
  }
  if(!layers.some(p=>/iris|pupil|pupila/i.test(p.name)))return;
  const cheeks=parts.filter(p=>p.attach?.to===face.name && clean(p) && p.attach.face==='top' &&
    p.mirrorAbout===face.name && p.mirror==='x' && p.attach.align?.[1]<-.1 &&
    abs(p.attach.align[0])>.46 && /^(?:cheeks?|mejillas?|blush)$/.test(word(p.name)));
  if(cheeks.length===1)names.add(cheeks[0].name);
  const seen=sight(result,names);
  if(!seen || eyes.some(p=>seen.get(p.name).some(n=>n>1)))return;
  if(cheeks.length===1 && seen.get(cheeks[0].name).some(n=>n>1))names.delete(cheeks[0].name);

  const lines=program.split(/\r?\n/),fixes=[];
  const spread=+Math.max(.32,ew/w+.11).toFixed(4);
  const level=+Math.min(.24,.57-.71*eh/h).toFixed(4);
  for(const name of names) {
    const i=lines.findIndex(l=>l.split('=')[0].trim()===name);
    if(i<0||lines[i].includes('//'))return;
    const stripped=lines[i].replace(/\s*\|\s*(?:copy|mirror|pair)\([^()]*\)/g,'');
    if(layers.some(p=>p.name===name)){
      if(!/=\s*spot\(/.test(stripped))return;
      lines[i]=stripped.trimEnd()+' | pair('+face.name+')';
    }else{
      const align=side(name)?[side(name)*spread,level]:cheeks[0].attach.align;
      if(!/\|\s*on\(/.test(stripped))return;
      lines[i]=stripped.replace(/\bon\([^()]*\)/,'mark('+[face.name,...align].join(',')+')')+
        (side(name)?'':' | pair('+face.name+')');
    }
    fixes.push('Línea '+(i+1)+' · '+name+' · Separar los ojos y mostrar los rasgos ocultos en '+face.name);
  }
  try{
    const next=lines.join('\n'),proposed=compileWorkshop(next);
    if(proposed.parts.length!==parts.length||proposed.parts.some((p,i)=>p.name!==parts[i].name))return;
    const revised=repair({...recipe,parts:proposed.parts});
    if(!revised.ok || revised.pieceCount!==result.pieceCount-duplicates ||
      regression({...result,warnings:geometryNotes(result.pending)},
        {...revised,warnings:geometryNotes(revised.pending)}))return;
    const exposed=sight(revised,names);
    if(!exposed || [...names].some(n=>exposed.get(n).some(count=>count<3)))return;
    return {program:next,names:[...names],fixes,result:revised};
  }catch(error){if(error.code!=='INVALID_OBJECT_RECIPE')throw error;}
}

// Small models know what they want to draw and miss the notation. This file
// reads what they meant: lists, colour names, units, synonyms and spaces. A
// line that is already correct is never touched, and every guess is reported.
import { SURFACES } from './object-schema.js';

const keys=new Map(Object.entries({
  name:'nombre title',say:'says phrase line quote dice frase voice',stance:'pose posture postura legsCount',trunk:'body torso cuerpo tronco chest abdomen thorax',neck:'cuello',
  head:'cabeza skull',legs:'leg piernas pierna patas feet limbs',arms:'arm brazos brazo',armL:'leftarm arm_l arm-l larm brazoizquierdo',armR:'rightarm arm_r arm-r rarm brazoderecho',
  ears:'ear orejas oreja',horns:'horn cuernos antlers',tail:'cola',wings:'wing alas ala',hair:'pelo mane cabello fringe',beard:'barba moustache mustache bigote',collar:'scarf bufanda',belt:'cinturon sash',
  skirt:'falda dress robe tunic apron',cape:'cloak capa mantle',pads:'shoulderpads shoulders pauldrons hombreras',eyes:'eye ojos ojo',nose:'nariz',mouth:'boca',
}).flatMap(([key,list])=>[key.toLowerCase(),...list.split(' ')].map(w=>[w.toLowerCase(),key])));
const parts=new Map(Object.entries({belly:'barriga vientre stomach',snout:'muzzle hocico beak pico',cheek:'cheeks mejillas mejilla',foot:'feet shoe shoes boots boot hoof hooves claws pie pies zapato zapatos botas',hand:'hands glove gloves mano manos paw paws',cuff:'cuffs puño',tip:'punta',pupil:'pupils iris pupila',buckle:'hebilla'})
  .flatMap(([k,list])=>[k,...list.split(' ')].map(w=>[w,k])));
const names={black:'#1C1A20',white:'#F4F1EA',gray:'#8A8F98',grey:'#8A8F98',silver:'#B4BCC6',red:'#B8322E',crimson:'#9E2438',maroon:'#6E2430',orange:'#D9772E',amber:'#D99A2E',gold:'#D9B24A',golden:'#D9B24A',yellow:'#E3C13F',cream:'#EFE2C2',beige:'#D9C6A0',tan:'#C79C6B',brown:'#6B4630',
  green:'#4C8A46',lime:'#8CBF3F',olive:'#6F7A3C',teal:'#2A8583',turquoise:'#3FB3AE',cyan:'#4CC3D9',blue:'#2F5D9E',navy:'#26365C',indigo:'#3E3A82',purple:'#6A3F8F',violet:'#7D55B8',magenta:'#B53C8C',pink:'#E08AA6',
  negro:'#1C1A20',blanco:'#F4F1EA',gris:'#8A8F98',rojo:'#B8322E',naranja:'#D9772E',amarillo:'#E3C13F',marron:'#6B4630',verde:'#4C8A46',azul:'#2F5D9E',morado:'#6A3F8F',rosa:'#E08AA6',dorado:'#D9B24A',plateado:'#B4BCC6',
  wood:'#8A5A33:wood',wooden:'#8A5A33:wood',metal:'#9AA4AF:metal',steel:'#9AA4AF:metal',iron:'#5F6870:metal',bronze:'#A9713A:metal',leather:'#6B4630:leather',stone:'#8C8A84:stone',bone:'#E6DCC3',skin:'#D9A074:skin',madera:'#8A5A33:wood',cuero:'#6B4630:leather'};
const filler=new Set('with and of the a an color colour size tall wide high height width depth length thick thickness long: con y de el la color: in is on at his her its long'.split(' '));
const shapes='ball|box|cyl|cone|ring|path|ribbon|ribbonxz|ribbonyz|pad|padxz|padyz|loft|loftz|block|blockz|sheet|oval|sphere|cylinder|cube|tube|line';
const shapeNames={sphere:'ball',cylinder:'cyl',cube:'box',tube:'path',line:'path'};
const points='handL handR head headTop face chest back hip tailTip footL footR'.split(' ');
const pointNames=new Map([...points.map(p=>[p.toLowerCase(),p]),...Object.entries({lefthand:'handL',righthand:'handR',hand:'handR',hand_l:'handL',hand_r:'handR',top:'headTop',hat:'headTop',crown:'headTop',eyes:'face',nose:'face',mouth:'face',trunk:'chest',torso:'chest',body:'chest',neck:'chest',belt:'hip',waist:'hip',hips:'hip',tail:'tailTip',lefthfoot:'footL',leftfoot:'footL',rightfoot:'footR'})]);
const colour=/^#[\da-f]{6}(?::[a-z]+)?$/i,size=/^\d{1,3}(?:\.\d)?(?:x\d{1,3}(?:\.\d)?){0,2}$/;

function paint(word){
  const [,base,kind]=word.match(/^([^:]+)(?::([a-z]+))?$/i)??[];if(!base)return null;
  let c;
  if(/^#?[\da-f]{6}$/i.test(base))c='#'+base.replace('#','');
  else if(/^#?[\da-f]{8}$/i.test(base)&&base.startsWith('#'))c=base.slice(0,7);
  else if(/^#[\da-f]{3}$/i.test(base))c='#'+[...base.slice(1)].map(v=>v+v).join('');
  else c=names[base.toLowerCase()];
  return c&&(SURFACES.includes(kind?.toLowerCase())&&!c.includes(':')?c+':'+kind.toLowerCase():c);
}
const trim=v=>String(+(+v).toFixed(1));
const measures=text=>text.replace(/(\d+(?:\.\d+)?)\s*(?:cm|units?|px)\b/gi,'$1').replace(/(\d)\s*[xX×*]\s*(?=\d)/g,'$1x').replace(/\d+\.\d+/g,trim);

// "+ red hat ball #c …" becomes "+ hat #c ball …".
function stroke(text,used,note){
  let body=text.replace(/\s*,\s*/g,',').replace(/(@[A-Za-z_]+)\s*((?:[,\s]*[+-]\s*\d+(?:\.\d+)?){1,3})/g,(_,at,move)=>at+move.replace(/[\s,]/g,''));
  body=body.replace(/@([A-Za-z_]+)/g,(all,id)=>{const known=pointNames.get(id.toLowerCase());if(known&&known.toLowerCase()!==id.toLowerCase())note('@'+id+' → @'+known);return '@'+(known??id);})
    .replace(/(@[A-Za-z]+(?:[+-]\d+(?:\.\d+)?)*)/g,all=>all.replace(/\d+\.\d+/g,trim)).replace(/\((-?[\d.,\s@A-Za-z+-]+)\)/g,'$1');
  const words=body.split(/\s+/),shape=words.findIndex((w,i)=>i>0&&(new RegExp('^(?:'+shapes+')$','i').test(w)||/^[YZB]$/.test(w)&&/[\d@]/.test(words[i+1]??'')));
  if(shape<0)return '+ '+body;
  const before=words.slice(0,shape),after=words.slice(shape+1);let c;
  const label=before.filter((w,i)=>{
    if(c&&!c.includes(':')&&SURFACES.includes(w.toLowerCase())){c+=':'+w.toLowerCase();return false;}
    const p=!c&&i>0&&paint(w);if(p)c=p;return !p;
  });
  if(!c&&after.length&&!/^[-\d@]/.test(after[0])&&paint(after[0]))c=paint(after.shift());
  if(!c){c='#8A8F98';note('Color de «'+label.join(' ')+'»');}
  const op=words[shape],plain=shapeNames[op.toLowerCase()]??(/^[YZB]$/.test(op)?op:op.toLowerCase());
  const mirrored=label.at(-1)?.endsWith('*')?'*':'';
  let id=label.join('-').normalize('NFD').replace(/[^\w-]/g,'').replace(/^[^a-zA-Z]+/,'').slice(0,40)||'trazo';
  if(used.has(id)){let n=2;while(used.has(id+n))n++;note('Repite '+id);id+=n;}
  used.add(id);
  return ['+',id+mirrored,c,plain,...after.map(w=>w.replace(/;$/,''))].join(' ');
}

function trait(text,note){
  const key=keys.get(text.match(/^[\p{L}_-]+/u)?.[0].normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()??'');
  if(!key)return null;
  const rest=text.replace(/^[\p{L}_-]+\s*[:=]?\s*/u,'');
  if(key==='name'||key==='say')return key+' '+rest.replace(/^["'«“]+|["'»”]+$/g,'');
  const spaced=measures(rest).replace(/(^|\s)(\p{L}+)\s*[:=]\s*/gu,'$1$2 ').replace(/[(),;]/g,' ');
  const out=[];let sized=false;
  for(const word of spaced.split(/\s+/).filter(Boolean)){
    const low=word.toLowerCase();
    if(!/^\d{6}$/.test(word)&&(colour.test(word)||size.test(word))){
      // "height 42 width 34" written as loose numbers is one measure.
      const last=out.length-1;
      if(size.test(word)&&sized&&size.test(out[last]??'')&&(out[last]+'x'+word).split('x').length<=3)out[last]+='x'+word;else out.push(word);
      sized=size.test(word);continue;
    }
    if(filler.has(low)&&!allowed[key].includes(low))continue;
    sized=false;
    if(SURFACES.includes(low)&&colour.test(out.at(-1)??'')&&!out.at(-1).includes(':')){out[out.length-1]+=':'+low;continue;}
    const c=paint(word);
    if(c){out.push(c);continue;}
    out.push(parts.get(low)??(/^[a-z]+$/i.test(word)?low:word));
  }
  return {key,words:out};
}

const allowed={stance:['two','four','none','float'],trunk:['belly'],neck:[],head:['snout','cheek'],legs:['foot'],arms:['hand','cuff','down','out','up','forward','hips','carry'],
  ears:['point','round','long'],horns:['curl'],tail:['up','down','curl','tip'],wings:['up'],hair:['short','long','spiky','bun','ponytail','pigtails'],beard:[],collar:[],belt:['buckle'],skirt:[],cape:[],pads:[],
  eyes:['pupil','calm','wide','sleepy','angry','happy','sad'],nose:[],mouth:['smile','open','frown']};
allowed.armL=allowed.armR=allowed.arms;
const stances={biped:'two',standing:'two',upright:'two',human:'two',humanoid:'two','2':'two',quadruped:'four',beast:'four','4':'four',floating:'float',flying:'float',hover:'float',fly:'float','0':'none',legless:'none'};
const near={standing:'down',relaxed:'down',raised:'up',open:'out',spread:'out',wavy:'long',curly:'short',curved:'curl',curled:'curl',pointy:'point',pointed:'point',floppy:'long',happy:'smile',grin:'smile',smiling:'smile',sad:'frown',neutral:'calm',normal:'calm',big:'wide',closed:'sleepy',mad:'angry',pigtail:'pigtails',braids:'pigtails',braid:'ponytail',spikes:'spiky',mohawk:'spiky'};

function fit({key,words},note){
  const list=allowed[key],seen={},out=[];let into='';
  for(const word of words){
    if(list.includes(word)){if([...parts.values()].includes(word))into=word;out.push(word);continue;}
    const kind=colour.test(word)?'c':size.test(word)?'s':'';
    if(!kind){
      const other=key==='stance'?stances[word]:near[word];
      if(list.includes(other)){note(word+' → '+other);out.push(other);}else note('«'+word+'» en '+key);
      continue;
    }
    const slot=into+kind;
    if(seen[slot]||key==='stance'){note((kind==='c'?'Color ':'Medida ')+word+' en '+key);continue;}
    seen[slot]=true;out.push(word);
  }
  return key+(out.length?' '+out.join(' '):'');
}

const flat=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(flat).join(' '):Object.entries(v).map(([k,x])=>k+' '+flat(x)).join(' '):String(v??'');
function lines(input){
  let list=typeof input==='string'?input:input?.figure??input;
  if(typeof list==='string')list=list.split(/\r?\n/);
  if(list&&!Array.isArray(list)&&typeof list==='object')list=Object.entries(list).flatMap(([k,v])=>Array.isArray(v)&&/^say|^\+|strokes?|free|extra/i.test(k)?v.map(x=>(/^say/i.test(k)?'say ':'+ ')+flat(x).replace(/^\+\s*/,'')):[k+' '+flat(v)]);
  return (list??[]).map(l=>typeof l==='string'?l:flat(l)).flatMap(l=>l.split(/\r?\n/));
}

export function tidyFigure(input){
  const notes=[],out=[],used=new Set(),had=new Set(),note=text=>{if(notes.length<12&&!notes.includes(text))notes.push(text);};
  for(const raw of lines(input)){
    let text=raw.trim();
    // A plain correct line is the common case.
    text=text.replace(/^```.*$/,'').replace(/^(?:[-*•]\s+|\d+[.)]\s+)/,'').replace(/^["'`]+|["'`,]+$/g,'').replace(/\*\*/g,'').trim();
    if(!text||/^[{}[\]]+$/.test(text)||/^(?:\/\/|#\s)/.test(text)||/^figure\b/i.test(text))continue;
    if(text.startsWith('+')){out.push(stroke(text.slice(1).trim(),used,note));continue;}
    const row=trait(text,note);
    // Chatter around the plan has no colour and no measure.
    if(!row){if(/[#\d]/.test(text))note('«'+text.slice(0,40)+'»');continue;}
    if(typeof row==='string'){if(row.startsWith('say ')||!had.has('name'))out.push(row);if(row.startsWith('name '))had.add('name');continue;}
    if(had.has(row.key)){note('Repite '+row.key);continue;}
    had.add(row.key);out.push(fit(row,note));
  }
  const at=key=>out.findIndex(l=>l.split(' ')[0]===key),first=key=>out[at(key)]?.match(/#[\da-f]{6}(?::[a-z]+)?/i)?.[0];
  // Without a single known line this is not a figure.
  if(![...had].some(k=>k!=='name')&&!used.size)return {lines:[],notes};
  if(at('trunk')<0){out.unshift('trunk '+(first('arms')??first('legs')??first('head')??'#5B6B7A')+' 40x32x26');note('Falta trunk');}
  else{
    let body=out[at('trunk')];
    if(!first('trunk'))body=body.replace('trunk','trunk '+(first('arms')??first('legs')??'#5B6B7A'));
    if(!/^trunk(?: #\S+)? \d/.test(body)&&!body.split(' belly')[0].split(' ').some(w=>size.test(w)))body=body.replace(/^(trunk #\S+)/,'$1 40x32x26');
    if(body!==out[at('trunk')]){note('Completa trunk');out[at('trunk')]=body;}
  }
  const needy=['ears','horns','hair','beard','eyes','nose','mouth'].find(k=>at(k)>=0);
  if(needy&&at('head')<0){out.splice(at('trunk')+1,0,'head '+first('trunk')+' 30x32x30');note('Falta head para '+needy);}
  else if(at('head')>=0&&!first('head')){out[at('head')]=out[at('head')].replace('head','head '+first('trunk'));note('Color de head');}
  for(const key of ['hair','beard','collar','skirt','belt','cape','pads'])if(at(key)>=0&&!first(key)){out[at(key)]=out[at(key)].replace(key,key+' '+(first('trunk')??'#5B6B7A').slice(0,7));note('Color de '+key);}
  const says=out.filter(l=>l.startsWith('say '));
  return {lines:out.filter(l=>!l.startsWith('say ')).slice(0,58).concat(says.slice(0,6).map(l=>l.slice(0,164))),notes};
}

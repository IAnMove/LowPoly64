// Small models know what they want to draw and miss the notation. This file
// reads what they meant: lists, colour names, units, synonyms and spaces. A
// line that is already correct is never touched, and every guess is reported.
import { SURFACES } from './object-schema.js';
import { eyewears } from './figure-eyewear.js';
import { wingKinds } from './figure-wings.js';
import { hats } from './figure-headwear.js';
import { hornKinds } from './figure-horns.js';
import { shells } from './figure-shell.js';
import { markings } from './skin-marks.js';

const keys=new Map(Object.entries({
  name:'nombre title',say:'says phrase line quote dice frase voice',stance:'pose posture postura legsCount',trunk:'body torso cuerpo tronco chest abdomen thorax',neck:'cuello',
  head:'cabeza skull',legs:'leg piernas pierna patas feet limbs',arms:'arm brazos brazo',armL:'leftarm arm_l arm-l larm brazoizquierdo',armR:'rightarm arm_r arm-r rarm brazoderecho',
  ears:'ear orejas oreja',horns:'horn cuernos cuerno antlers antler antennae antenna antennas antenas astas unicornhorn',tail:'cola',wings:'wing alas ala',hair:'pelo mane cabello fringe',beard:'barba moustache mustache bigote',hat:'cap helmet hood crown sombrero gorra gorro casco capucha corona beanie',collar:'scarf bufanda',belt:'cinturon sash',
  skirt:'falda dress robe tunic apron',cape:'cloak capa mantle',pads:'shoulderpads shoulders pauldrons hombreras',eyewear:'glasses goggles visor patch eyepatch monocle mask spectacles sunglasses gafas parche monoculo mascara facemask mouthmask antifaz domino',eyes:'eye ojos ojo',nose:'nariz',mouth:'boca',
  shell:'carapace caparazon concha',marks:'mark marking markings pattern patterns print stripes stripe spots patches mosaic checks estampado manchas rayas lunares',
}).flatMap(([key,list])=>[key.toLowerCase(),...list.split(' ')].map(w=>[w.toLowerCase(),key])));
const parts=new Map(Object.entries({belly:'barriga vientre stomach',snout:'muzzle hocico beak pico',cheek:'cheeks mejillas mejilla',foot:'feet shoe shoes boots boot hoof hooves claws pie pies zapato zapatos botas',hand:'hands glove gloves mano manos paw paws',cuff:'cuffs puño',tip:'punta',pupil:'pupils iris pupila',buckle:'hebilla',band:'ribbon cinta plume penacho',rim:'borde'})
  .flatMap(([k,list])=>[k,...list.split(' ')].map(w=>[w,k])));
const names={black:'#1C1A20',white:'#F4F1EA',gray:'#8A8F98',grey:'#8A8F98',silver:'#B4BCC6',red:'#B8322E',crimson:'#9E2438',maroon:'#6E2430',orange:'#D9772E',amber:'#D99A2E',gold:'#D9B24A',golden:'#D9B24A',yellow:'#E3C13F',cream:'#EFE2C2',beige:'#D9C6A0',tan:'#C79C6B',brown:'#6B4630',
  green:'#4C8A46',lime:'#8CBF3F',olive:'#6F7A3C',teal:'#2A8583',turquoise:'#3FB3AE',cyan:'#4CC3D9',blue:'#2F5D9E',navy:'#26365C',indigo:'#3E3A82',purple:'#6A3F8F',violet:'#7D55B8',magenta:'#B53C8C',pink:'#E08AA6',
  negro:'#1C1A20',blanco:'#F4F1EA',gris:'#8A8F98',rojo:'#B8322E',naranja:'#D9772E',amarillo:'#E3C13F',marron:'#6B4630',verde:'#4C8A46',azul:'#2F5D9E',morado:'#6A3F8F',rosa:'#E08AA6',dorado:'#D9B24A',plateado:'#B4BCC6',
  wood:'#8A5A33:wood',wooden:'#8A5A33:wood',metal:'#9AA4AF:metal',steel:'#9AA4AF:metal',iron:'#5F6870:metal',bronze:'#A9713A:metal',leather:'#6B4630:leather',stone:'#8C8A84:stone',bone:'#E6DCC3',skin:'#D9A074:skin',madera:'#8A5A33:wood',cuero:'#6B4630:leather'};
const filler=new Set('with and of the a an color colour size tall wide high height width depth length thick thickness long: con y de el la color: in is on at his her its long'.split(' '));
const shapes='ball|box|cyl|cone|ring|path|ribbon|ribbonxz|ribbonyz|pad|padxz|padyz|loft|loftz|block|blockz|sheet|oval|sphere|cylinder|cube|tube|line';
const shapeNames={sphere:'ball',cylinder:'cyl',cube:'box',tube:'path',line:'path'};
const points='handL handR head headTop face chest back hip tailTip footL footR'.split(' ');
const pointNames=new Map([...points.map(p=>[p.toLowerCase(),p]),...Object.entries({lefthand:'handL',righthand:'handR',hand:'handR',hand_l:'handL',hand_r:'handR',top:'headTop',hat:'headTop',crown:'headTop',eyes:'face',nose:'face',mouth:'face',trunk:'chest',torso:'chest',body:'chest',neck:'chest',belt:'hip',waist:'hip',hips:'hip',tail:'tailTip',lefthfoot:'footL',leftfoot:'footL',rightfoot:'footR',arml:'handL',armr:'handR',hipl:'hip',hipr:'hip',shoulderl:'chest',shoulderr:'chest',shoulder:'chest'})]);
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

// Replaced by the colour of the body once the whole plan has been read.
const UNPAINTED='#010203';
const plainPoint=/^-?\d+(?:\.\d+)?(?:,-?\d+(?:\.\d+)?){2,4}$/;
// "@handR+2-12+4" plus "0,48,0" is one point measured from the hand.
function shifted(anchor,point){
  const [,id,move='']=anchor.match(/^(@[A-Za-z]+)([^,]*)/),d=(move.match(/[+-][\d.]+/g)??[]).map(Number),v=point.split(',').map(Number);
  return id+[0,1,2].map(a=>{const x=+((d[a]??0)+v[a]).toFixed(1);return (x<0?'':'+')+x;}).join('')+v.slice(3).map(x=>','+x).join('');
}
// A stroke may name its joint first and count its points from there. A size
// has no zero and no negative, which tells it from a point.
const apart=w=>plainPoint.test(w)&&w.split(',').some(v=>+v<=0);
function placed(shape,words,hung){
  let list=words;const many=/^(?:path|[YZB]|ribbon\w*|loft\w*)$/.test(shape),first=list[0]??'';
  if(first.startsWith('@')&&!first.includes(',')&&list.length>(many?1:2)&&list.slice(1).every(w=>plainPoint.test(w))&&(many||apart(list[1]))){hung=first;list=list.slice(1);}
  if(hung&&list.length&&!list.some(w=>w.startsWith('@'))){
    if(many)list=list.map(w=>plainPoint.test(w)?shifted(hung,w):w);
    else if(list.length>1&&apart(list[0]))list=[shifted(hung,list[0]),...list.slice(1)];
    else list=[hung,...list];
  }
  if(shape==='path')list=list.map(w=>/^@[^,]+$/.test(w)||/^-?[\d.]+(?:,-?[\d.]+){2}$/.test(w)?w+',4':w);
  return list;
}

// "+ red hat ball #c …" becomes "+ hat #c ball …".
function stroke(text,used,note){
  let body=text.replace(/\s*,\s*/g,',').replace(/(@[A-Za-z_]+)\s*((?:[,\s]*[+-]\s*\d+(?:\.\d+)?){1,3})/g,(_,at,move)=>at+move.replace(/[\s,]/g,''));
  body=body.replace(/@([A-Za-z_]+)/g,(all,id)=>{const known=pointNames.get(id.toLowerCase());if(known&&known.toLowerCase()!==id.toLowerCase())note('@'+id+' → @'+known);return '@'+(known??id);})
    .replace(/(@[A-Za-z]+(?:[+-]\d+(?:\.\d+)?)*)/g,all=>all.replace(/\d+\.\d+/g,trim)).replace(/\((-?[\d.,\s@A-Za-z+-]+)\)/g,'$1');
  const words=body.split(/\s+/);let shape=words.findIndex((w,i)=>i>0&&(new RegExp('^(?:'+shapes+')$','i').test(w)||/^[YZB]$/.test(w)&&/[\d@]/.test(words[i+1]??'')));
  if(shape<0){
    // "+ tray #c @handR+0-4+8 30,3,30" has a place and a size: it is a box.
    const from=words.findIndex((w,i)=>i>0&&/^[-\d@].*[\d,]|^@/.test(w)),rest=words.slice(from),sized=rest.filter(w=>/^\d+(?:\.\d+)?(?:[x,]\d+(?:\.\d+)?){2}$/.test(w));
    if(from<0||rest.length!==2||sized.length!==1||rest[1]!==sized[0])return '+ '+body;
    words.splice(from,2,'box',rest[0],rest[1].replace(/x/g,','));shape=from;
  }
  const before=words.slice(0,shape).filter(w=>!w.startsWith('@')),hung=words.slice(0,shape).find(w=>w.startsWith('@'));let after=words.slice(shape+1),c;
  const label=before.filter((w,i)=>{
    if(c&&!c.includes(':')&&SURFACES.includes(w.toLowerCase())){c+=':'+w.toLowerCase();return false;}
    const p=!c&&i>0&&paint(w);if(p)c=p;return !p;
  });
  if(!c&&after.length&&!/^[-\d@]/.test(after[0])&&paint(after[0]))c=paint(after.shift());
  if(!c){c=UNPAINTED;note('Color de «'+label.join(' ')+'»');}
  const op=words[shape],plain=shapeNames[op.toLowerCase()]??(/^[YZB]$/.test(op)?op:op.toLowerCase());
  after=placed(plain,after.map(w=>w.replace(/;$/,'')),hung);
  const mirrored=label.at(-1)?.endsWith('*')?'*':'';
  let id=label.join('-').normalize('NFD').replace(/[^\w-]/g,'').replace(/^[^a-zA-Z]+/,'').slice(0,40)||'trazo';
  if(used.has(id)){let n=2;while(used.has(id+n))n++;note('Repite '+id);id+=n;}
  used.add(id);
  return ['+',id+mirrored,c,plain,...after].join(' ');
}

function trait(text,note){
  const key=keys.get(text.match(/^[\p{L}_-]+/u)?.[0].normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()??'');
  if(!key)return null;
  const rest=text.replace(/^[\p{L}_-]+\s*[:=]?\s*/u,''),own=text.match(/^[a-z]+/i)?.[0].toLowerCase();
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
    out.push(/^arm/.test(key)&&/^(?:pincers|pinzas?|tongs)$/.test(low)?'pincer':parts.get(low)??(/^[a-z]+$/i.test(word)?low:word));
  }
  // "helmet #c" is a hat with that shape.
  const shape=allowed[key].includes(own)?own:nearBy[key]?.[own]??near[own];
  if(own!==key&&allowed[key].includes(shape)&&!out.includes(shape))out.push(shape);
  return {key,words:out};
}

const allowed={stance:['two','four','none','float'],trunk:['belly'],neck:[],head:['snout','cheek'],legs:['foot'],arms:['hand','cuff','pincer','down','out','up','forward','hips','carry'],
  ears:['point','round','long','down','side'],horns:[...hornKinds,'tip'],tail:['up','down','curl','fin','tip'],wings:['up',...wingKinds],hair:['short','long','spiky','bun','ponytail','pigtails','mane'],hat:[...hats,'band'],beard:[],collar:[],belt:['buckle'],skirt:[],cape:[],pads:[],shell:[...shells,'rim'],marks:[...markings,'clothes'],
  eyewear:eyewears,eyes:['pupil','calm','wide','sleepy','angry','happy','sad'],nose:[],mouth:['smile','open','frown']};
allowed.armL=allowed.armR=allowed.arms;
const stances={biped:'two',standing:'two',upright:'two',human:'two',humanoid:'two','2':'two',quadruped:'four',beast:'four','4':'four',floating:'float',flying:'float',hover:'float',fly:'float','0':'none',legless:'none'};
const near={fluke:'fin',flukes:'fin',fish:'fin',mermaid:'fin',eyepatch:'patch',parche:'patch',mascara:'mask',antifaz:'mask',domino:'mask',bandit:'mask',facemask:'mouthmask',surgical:'mouthmask',medical:'mouthmask',monoculo:'monocle',round:'glasses',square:'glasses',feathers:'feather',feathered:'feather',angel:'feather',bird:'feather',membrane:'bat',leathery:'bat',dragon:'bat',insect:'bug',fairy:'bug',butterfly:'bug',dragonfly:'bug',bee:'bug',standing:'down',relaxed:'down',raised:'up',open:'out',spread:'out',wavy:'long',curly:'short',curved:'curl',curled:'curl',pointy:'point',pointed:'point',floppy:'down',droopy:'down',drooping:'down',hanging:'down',happy:'smile',grin:'smile',smiling:'smile',sad:'frown',neutral:'calm',normal:'calm',big:'wide',closed:'sleepy',mad:'angry',pigtail:'pigtails',braids:'pigtails',braid:'ponytail',spikes:'spiky',mohawk:'spiky'};
const nearHat={baseball:'cap',visor:'cap',beanie:'cap',round:'cap',wide:'brim',cowboy:'brim',bowler:'brim',fedora:'brim',sombrero:'brim',tricorn:'brim',bicorne:'brim',flat:'cap',bucket:'cap',captain:'cap',sailor:'cap',wizard:'cone',witch:'cone',party:'cone',nightcap:'cone',toque:'chef',baker:'chef',cook:'chef',tiara:'crown',cowl:'hood',helm:'helmet',straw:'brim',pointed:'cone',pointy:'cone',top:'tall',tophat:'tall',high:'tall'};
const nearBy={hat:nearHat,horns:{antennae:'antenna',antennas:'antenna',feelers:'antenna',antler:'antlers',deer:'antlers',branched:'antlers',unicorn:'single',one:'single',curly:'curl',straight:'point',ram:'curl'},shell:{snail:'spiral',coil:'spiral',coiled:'spiral',swirl:'spiral',dome:'round',turtle:'round',tortoise:'round'},
  marks:{stripe:'stripes',striped:'stripes',rayas:'stripes',bands:'stripes',tiger:'stripes',zebra:'stripes',bee:'stripes',spot:'spots',spotted:'spots',dots:'spots',dotted:'spots',polka:'spots',manchas:'spots',lunares:'spots',leopard:'spots',patch:'patches',patched:'patches',blotches:'patches',cow:'patches',
    giraffe:'mosaic',scales:'mosaic',plates:'mosaic',turtle:'mosaic',cracks:'mosaic',check:'checks',checkered:'checks',checked:'checks',plaid:'checks',tartan:'checks',shirt:'clothes'}};

function fit({key,words},note){
  const list=allowed[key],seen={},out=[];let into='';
  // "snout 0x0" means that there is none.
  const none=words.findIndex(w=>/^0(?:x|$)/.test(w)&&size.test(w)&&!/[1-9]/.test(w));
  if(none>0){const at=words.slice(0,none).findLastIndex(w=>[...parts.values()].includes(w)),end=words.findIndex((w,i)=>i>none&&list.includes(w));if(at>=0)words=[...words.slice(0,at),...(end<0?[]:words.slice(end))];}
  for(const word of words){
    if(list.includes(word)){if([...parts.values()].includes(word))into=word;out.push(word);continue;}
    const kind=colour.test(word)?'c':size.test(word)?'s':'';
    if(!kind){
      const other=key==='stance'?stances[word]:nearBy[key]?.[word]||near[word];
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

// The notation of colours itself can be misread: "#c" copied as it stands, or
// kept in front of every colour. A plan where all of them start with c is that.
const bare={cloth:'#4A6A8F',skin:'#D9A074',leather:'#6B4630',fur:'#8A6A4A',metal:'#9AA4AF',wood:'#8A5A33',stone:'#8C8A84',light:'#FFE08A'};
function colours(list,note){
  const found=new Set(list.flatMap(l=>[...l.matchAll(/#([\da-z]+)/gi)].map(m=>m[1].toLowerCase()))),all=[...found].filter(c=>c.length>1);
  if((all.length>4||all.some(c=>c.length===7))&&all.every(c=>/^c[\da-f]{5,6}$/.test(c))){list=list.map(l=>l.replace(/#c([\da-f]{5,6})/gi,(_,c)=>'#'+c.padEnd(6,'0')));note('Colores escritos con una c de más');}
  if(found.has('c')||found.has('rrggbb')){list=list.map(l=>l.replace(/#(?:c|rrggbb)(?::([a-z]+))?(?![\da-z])/gi,(_,kind)=>bare[kind]?bare[kind]+':'+kind:'#8A8F98'));note('Faltan colores');}
  // "34x30x26:skin" has the material after the measure.
  return list.map(l=>l.replace(new RegExp('(#[\\da-f]{6})(?!:)([^#]*?\\d):('+SURFACES.join('|')+')\\b','i'),'$1:$3$2'));
}

// A line for a part that belongs to another one, such as "cuff #c".
const hosts={belly:['trunk'],snout:['head'],cheek:['head'],foot:['legs'],hand:['arms','armL','armR'],cuff:['arms','armL','armR'],tip:['tail','horns'],pupil:['eyes'],buckle:['belt'],band:['hat'],rim:['shell']};
const partOf=text=>parts.get(text.match(/^[\p{L}]+/u)?.[0].toLowerCase()??'');
function attach(text,out,note){
  const part=partOf(text);
  if(!part)return false;
  const to=out.map((l,i)=>hosts[part].includes(l.split(' ')[0])&&!l.split(' ').includes(part)?i:-1).filter(i=>i>=0);
  const row=trait(hosts[part][0]+' '+text,note),words=row.words.slice(row.words.indexOf(part));
  if(!to.length||words.length<2)return false;
  // The belly and the snout may have a line of their own.
  if(part!=='belly'&&part!=='snout')note(part+' → '+hosts[part][0]);
  for(const i of to)out[i]=fit({key:out[i].split(' ')[0],words:[...out[i].split(' ').slice(1),...words]},note);
  return true;
}

export function tidyFigure(input){
  const notes=[],out=[],later=[],used=new Set(),had=new Set(),note=text=>{if(notes.length<12&&!notes.includes(text))notes.push(text);};
  for(const raw of colours(lines(input),note)){
    let text=raw.trim();
    // A plain correct line is the common case.
    text=text.replace(/^```.*$/,'').replace(/^(?:[-*•]\s+|\d+[.)]\s+)/,'').replace(/^["'`]+/,'').replace(/(?<!["'`,])["'`,]+$/,'').replace(/\*\*/g,'').trim();
    if(!text||/^[{}[\]]+$/.test(text)||/^(?:\/\/|#\s)/.test(text)||/^figure\b/i.test(text))continue;
    const drawing=/(?:^|\s)(?:[YZ]\s+[-\d@]|@)/.test(text)||new RegExp('\\s(?:'+shapes+')\\s+[-\\d@]','i').test(text);
    if(text.startsWith('+')){
      // "+ tail #c 30x8 up" is the tail of the body and not a drawing.
      const own=keys.get(text.slice(1).trim().match(/^\w+/)?.[0].toLowerCase()??'');
      if(drawing||!own||had.has(own)||['name','say'].includes(own)){out.push(stroke(text.slice(1).trim(),used,note));continue;}
      text=text.slice(1).trim();
    }
    const known=keys.get(text.match(/^\w+/)?.[0].toLowerCase()??'');
    // A drawing without its plus sign.
    if(drawing&&!known&&/#[\da-f]{6}/i.test(text)&&/^[a-z]\w*\s/i.test(text)){out.push(stroke(text,used,note));continue;}
    if((!known||had.has(known))&&attach(text,out,note))continue;
    // A snout may be written before its head.
    if(!known&&partOf(text)&&/#[\da-f]{6}/i.test(text)){later.push(text);continue;}
    const row=trait(text,note);
    // Chatter around the plan has no colour and no measure.
    if(!row){
      if(/[#\d]/.test(text))note('«'+text.slice(0,40)+'»');
      // A plan that opens with a bare title has given its name.
      else if(!out.length&&text.length<60&&!/[.:!?]$/.test(text)){out.push('name '+text);had.add('name');}
      continue;
    }
    if(typeof row==='string'){if(row.startsWith('say ')||!had.has('name'))out.push(row);if(row.startsWith('name '))had.add('name');continue;}
    if(had.has(row.key)){note('Repite '+row.key);continue;}
    had.add(row.key);
    // "wings 0x0" means that there are none.
    if(row.words.some(w=>size.test(w)&&!/[1-9]/.test(w))&&!row.words.some(w=>size.test(w)&&/[1-9]/.test(w))){note('Quita '+row.key);continue;}
    out.push(fit(row,note));
  }
  for(const text of later)if(!attach(text,out,note))note('«'+text.slice(0,40)+'»');
  const at=key=>out.findIndex(l=>l.split(' ')[0]===key),first=key=>out[at(key)]?.match(/#[\da-f]{6}(?::[a-z]+)?/i)?.[0];
  // Without a single known line this is not a figure.
  if(![...had].some(k=>k!=='name')&&!used.size)return {lines:[],notes};
  const usual=/^stance four/.test(out[at('stance')]??'')?' 40x32x64':' 40x32x26';
  if(at('trunk')<0){out.unshift('trunk '+(first('arms')??first('legs')??first('head')??'#5B6B7A')+usual);note('Falta trunk');}
  else{
    let body=out[at('trunk')];
    if(!first('trunk'))body=body.replace('trunk','trunk '+(first('arms')??first('legs')??'#5B6B7A'));
    if(!/^trunk(?: #\S+)? \d/.test(body)&&!body.split(' belly')[0].split(' ').some(w=>size.test(w)))body=body.replace(/^(trunk #\S+)/,'$1'+usual);
    if(body!==out[at('trunk')]){note('Completa trunk');out[at('trunk')]=body;}
  }
  // What is held needs a hand.
  const holds=side=>out.some(l=>l.startsWith('+')&&l.includes('@hand'+side)),four=/^stance four/.test(out[at('stance')]??'');
  if(!four&&!had.has('arms')&&!had.has('armL')&&!had.has('armR')&&(holds('L')||holds('R'))){
    const both=holds('L')&&holds('R');
    out.push('arms '+first('trunk')+(both?' forward':'')+' hand '+(first('head')??first('trunk')));
    if(!both)out.push('arm'+(holds('L')?'L':'R')+' forward');
    note('Faltan arms');
  }
  // Wings do not keep a body with legs in the air.
  if(/^stance float/.test(out[at('stance')]??'')&&at('legs')>=0&&at('wings')>=0){out[at('stance')]='stance two';note('float → two');}
  // A body on four legs is longer than it is wide.
  if(/^stance four/.test(out[at('stance')]??'')){
    const line=out[at('trunk')],[all,h,w,d=w*.8]=line.match(/ (\d+(?:\.\d)?)x(\d+(?:\.\d)?)(?:x(\d+(?:\.\d)?))?/)??[];
    if(+d<+w*.84){out[at('trunk')]=line.replace(all,' '+h+'x'+w+'x'+Math.round(Math.max(h,w)*1.6));note('Alarga el cuerpo de cuatro patas');}
  }
  const needy=['ears','horns','hair','beard','eyes','nose','mouth'].find(k=>at(k)>=0);
  if(needy&&at('head')<0){out.splice(at('trunk')+1,0,'head '+first('trunk')+' 30x32x30');note('Falta head para '+needy);}
  else if(at('head')>=0&&!first('head')){out[at('head')]=out[at('head')].replace('head','head '+first('trunk'));note('Color de head');}
  for(const key of ['hair','beard','collar','skirt','belt','cape','pads','shell','marks'])if(at(key)>=0&&!first(key)){out[at(key)]=out[at(key)].replace(key,key+' '+(first('trunk')??'#5B6B7A').slice(0,7));note('Color de '+key);}
  const skin=(first('trunk')??'#8A8F98');for(const [i,l] of out.entries())if(l.startsWith('+'))out[i]=l.replace(UNPAINTED,skin);
  const says=out.filter(l=>l.startsWith('say '));
  return {lines:out.filter(l=>!l.startsWith('say ')).slice(0,58).concat(says.slice(0,6).map(l=>l.slice(0,164))),notes};
}

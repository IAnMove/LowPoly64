// Skeleton first. A model names masses, proportions, joints and colours, and
// this file turns them into ordinary strokes. It holds no species, outfit or
// subject. Whatever makes a figure unique is written as free strokes that
// start from a named joint.
import { invalid } from './object-assembly.js';
import { draw } from './object-drawing.js';
import { failure } from './object-report.js';
import { checkData } from './template-source.js';
import { tidyFigure } from './figure-tidy.js';
import { raise, settle } from './figure-settle.js';
import { hats, headwear } from './figure-headwear.js';
import { eyewears, eyewear } from './figure-eyewear.js';
import { hornKinds, horns as hornStrokes } from './figure-horns.js';
import { wingKinds, wings as wingStrokes } from './figure-wings.js';
import { shell as shellStrokes, shells } from './figure-shell.js';
import { markings } from './skin-marks.js';

const hex=/^#[\da-f]{6}(?::[a-z]+)?$/i,measure=/^\d{1,3}(?:\.\d)?(?:x\d{1,3}(?:\.\d)?){0,2}$/;
const stances=['two','four','none','float'];
// Unit directions of the upper and lower half of the limb on the +X side.
const poses={
  // Hanging arms are modelled slightly open. A fused armpit cannot be
  // lifted without a web of skin, so the moves close the arm instead.
  down:[[.86,-1,.02],[.5,-1,.16]],out:[[1,-.08,0],[1,.02,.12]],up:[[.8,.55,0],[.12,1,.1]],
  forward:[[.3,-.75,.5],[-.05,.02,1]],hips:[[.95,-.6,0],[-.8,-.5,.3]],carry:[[.4,-.95,.2],[-.5,.2,.9]],
};
const words={
  name:[],say:[],stance:stances,trunk:['belly'],belly:[],snout:[],neck:[],head:['snout','cheek'],legs:['foot'],
  arms:['hand','cuff','pincer',...Object.keys(poses)],armL:['hand','cuff','pincer',...Object.keys(poses)],armR:['hand','cuff','pincer',...Object.keys(poses)],
  ears:['point','round','long','down','side'],horns:[...hornKinds,'tip'],tail:['up','down','curl','fin','tip'],wings:['up',...wingKinds],
  hair:['short','long','spiky','bun','ponytail','pigtails','mane'],hat:[...hats,'band'],beard:[],collar:[],belt:['buckle'],skirt:[],cape:[],pads:[],shell:[...shells,'rim'],marks:[...markings,'clothes'],
  eyewear:eyewears,eyes:['pupil','calm','wide','sleepy','angry','happy','sad'],nose:[],mouth:['smile','open','frown'],
};
export const figureKeys=Object.freeze(Object.keys(words));
const labels=new Set(['band','belly','snout','cheek','foot','hand','cuff','tip','pupil','buckle','rim']);

function read(line,i){
  const path='/figure/'+i,fail=text=>invalid(path,text,undefined,'INVALID_FIGURE');
  if(typeof line!=='string'||!line.trim()||line.length>512)fail('Escribe una línea de texto por rasgo.');
  const text=line.trim();
  if(text.startsWith('+'))return {key:'+',text:text.slice(1).trim(),fail};
  const [key,...tokens]=text.split(/\s+/);
  if(!Object.hasOwn(words,key))fail('Rasgo desconocido. Usa '+figureKeys.join(', ')+' o un trazo libre con +.');
  if(key==='name'||key==='say')return {key,text:tokens.join(' '),fail};
  const row={key,fail,label:{},words:[]};
  let into=row;
  for(const token of tokens){
    if(hex.test(token)){if(into.color)fail('Sobra el color '+token+'.');into.color=token;}
    else if(measure.test(token)){if(into.size)fail('Sobra la medida '+token+'.');into.size=token.split('x').map(Number);}
    else if(words[key].includes(token)){
      if(labels.has(token))into=row.label[token]={};
      else{row.words.push(token);into=row;}
    }else fail('No se entiende «'+token.slice(0,24)+'» en '+key+'.');
  }
  return row;
}

const n=v=>+v.toFixed(1),at=v=>v.map(n).join(',');
export function figureProgram(input){
  const source=typeof input==='string'?{figure:input.split('\n').filter(l=>l.trim())}:input;
  if(!source||typeof source!=='object'||!Array.isArray(source.figure)||!source.figure.length||source.figure.length>64)
    invalid('/figure','Usa de 1 a 64 líneas en figure.',undefined,'INVALID_FIGURE');
  const rows=source.figure.map(read),by=new Map(),free=[],says=[];
  for(const r of rows){
    if(r.key==='+'){free.push(r);continue;}
    if(r.key==='say'){if(!r.text||r.text.length>160||says.length===6)r.fail('Usa hasta 6 frases de 160 letras.');says.push(r.text);continue;}
    if(by.has(r.key))r.fail('Repite '+r.key+'.');
    by.set(r.key,r);
  }
  const get=k=>by.get(k),trunk=get('trunk');
  // The belly and the snout may be written inside their mass or on their own.
  for(const [part,host] of [['belly','trunk'],['snout','head']])if(by.has(part)){
    if(!by.has(host))by.get(part).fail('Añade '+host+' antes de '+part+'.');
    by.get(host).label[part]??=by.get(part);
  }
  if(!trunk?.size||!trunk.color)invalid('/figure','Falta trunk con color y medidas, por ejemplo «trunk #2F5D8A 42x34x28».',undefined,'INVALID_FIGURE');
  const four=get('stance')?.words[0]==='four',floats=get('stance')?.words[0]==='float',none=floats||get('stance')?.words[0]==='none'||!get('legs');
  // A lamp is a solid of its own, so a whole body of light would not fuse.
  const matte=c=>c?.replace(/:light$/i,':skin');
  if(/:light$/i.test(trunk.color))for(const k of ['trunk','neck','head','legs','arms','armL','armR','tail','hair','cape','skirt'])for(const v of by.has(k)?[by.get(k),...Object.values(by.get(k).label)]:[])v.color=matte(v.color);
  const main=trunk.color,strokes=[],put=(id,color,body)=>strokes.push(id+' '+color+' '+body);
  const [H,W=H*.8,D=four?H*2:W*.85]=trunk.size;
  const legs=get('legs'),[L,T=W*.3]=legs?.size??[four?H:H*.7],long=floats&&get('tail')&&(get('tail').size?.[0]??H*.8),
    // A tail in place of legs hangs from the hips, so the body floats higher.
    trailing=!!long&&get('tail').words.some(w=>w==='down'||w==='fin'),base=trailing?Math.max(H*.55,long*.86+8):floats?H*.55:none?4:L;

  const mid=base+H/2,top=base+H,limbs=[];
  // Points in metres from the centre of the trunk, for the animated skin.
  const limb=(kind,side,parts,from,to,{front=true,rest=0,toe,grip,...points}={})=>limbs.push({kind,side,front,parts,rest,...(toe?{toe:+(toe/100).toFixed(4)}:{}),...(grip?{grip}:{}),...Object.fromEntries(Object.entries({from,to,...points}).map(([k,v])=>[k,[v[0],v[1]-mid,v[2]].map(c=>+(c/100).toFixed(4))]))});
  if(four)put('trunk',main,'Z '+[[-.5,.06,.6,.62],[-.26,0,.94,.94],[.1,.02,.98,1],[.36,.08,.86,.86],[.5,.14,.6,.6]]
    .map(([z,y,w,h])=>at([0,mid+y*H,z*D,w*W,h*H])).join(' '));
  else put('trunk',main,'Y '+[[-.04,.66],[.2,.98],[.52,1],[.84,.86],[1,.48]]
    .map(([y,w])=>at([0,base+y*H,0,w*W,w*D])).join(' '));
  const belly=trunk.label.belly;
  if(belly?.color)put('belly',belly.color,four?
    'Z '+[[-.3,.5],[0,.62],[.34,.5]].map(([z,s])=>at([0,base+.24*H,z*D,s*W,.52*H])).join(' '):
    'ball '+at([0,base+.45*H,.24*D])+' '+at([.7*W,.78*H,.62*D]));

  const head=get('head'),neck=get('neck'),[N,NT=W*.34]=neck?.size??[four?H*.5:0];
  const [hh,hw=hh,hd=hw*.92]=head?.size??[W*.8];
  const nape=four?[0,mid+.26*H,.42*D]:[0,top-.06*H,0];
  const crown=four?[0,nape[1]+N*.86+.1*hh,nape[2]+N*.5]:[0,top+N+hh*.42,0];
  if(neck||four)put('neck',neck?.color??main,'path '+at([...nape,NT*1.25])+' '+at([...nape.map((v,a)=>(v+crown[a])/2),NT])+' '+at([...crown,NT*.95]));
  // A point of the head's ellipsoid, given as two directions from its centre.
  const face0=(x,y,out=1)=>[crown[0]+x*hw/2,crown[1]+y*hh/2,crown[2]+out*hd/2*Math.sqrt(Math.max(.05,1-x*x-y*y))];
  const points={hip:[0,base,0],chest:[0,four?mid:base+.62*H,(four?.5:.48)*D],back:four?[0,top,0]:[0,base+.66*H,-.48*D],
    head:crown,headTop:[0,crown[1]+hh/2,crown[2]],face:face0(0,0)};
  let snout;
  if(head){
    limb('head',0,['neck','head','cheek','snout','horn','hornTip','hornFork','eye','pupil','nose','mouth','eyewear','eyewearStrap','eyewearSnout','eyewearBridge','eyewearArm','eyewearChain',...(get('ears')?.words[0]==='round'||get('ears')&&!head.label.snout&&(!get('tail')||trailing)?['ear']:[])],[0,neck||four?nape[1]:crown[1]-hh*.45,neck||four?nape[2]:0],points.headTop);
    if(!head.color)head.fail('Indica el color de la cabeza.');
    // The jaw comes forward, so a face looks ahead instead of at the floor.
    put('head',head.color,'Y '+[[-.5,.4,.21],[-.42,.68,.12],[-.22,.92,.03],[.08,1,0],[.32,.86,0],[.45,.58,-.01],[.5,.3,-.02]].map(([y,s,z])=>at([0,crown[1]+y*hh,crown[2]+z*hd,s*hw,s*hd])).join(' '));
    const cheek=head.label.cheek;
    if(cheek?.color)put('cheek*',cheek.color,'ball '+at([.24*hw,crown[1]-.2*hh,crown[2]+.24*hd])+' '+at([.44*hw,.4*hh,.52*hd]));
    if(head.label.snout){
      const [l,w=hw*.46]=head.label.snout.size??[hd*.35],y=crown[1]-.17*hh,z=crown[2]+hd*.34;
      put('snout',head.label.snout.color??head.color,'Z '+at([0,y,z,w*1.25,w])+' '+at([0,y-.02*hh,z+(l+hd*.16)*.6,w,w*.8])+' '+at([0,y-.03*hh,z+l+hd*.16,w*.6,w*.5]));
      snout={y:y-.01*hh,z:z+l+hd*.16,w};points.face=[0,y,snout.z];
    }
  }

  if(legs&&!none){
    const foot=legs.label.foot,color=legs.color??main,x=Math.max(T*.56,W*(four?.3:.24));
    const pair=(id,z,bend)=>{
      // A leg shorter than its own width has no room for a knee and a calf.
      const sole=Math.min(T*.34,base*.3),knots=[[x*.94,base+.16*H,z,T*1.25],[x*.98,base*.78,z+bend*.6,T*1.12],[x,base*.5,z+bend,T*.9],[x,base*.32,z+bend*.5,T*.96]].filter(([,y],i)=>!i||y-sole>Math.max(1.5,base*.1));
      put(id+'*',color,'path '+[...knots,[x,sole,z,T*.76]].map(at).join(' '));
      put(id+'Foot*',foot?.color??color,'ball '+at([x,T*.34,z+T*.28])+' '+at([T*1.15,T*.7,T*1.7]));
      for(const side of [1,-1])limb('leg',side,[id,id+'Foot'],[side*x*.94,base,z],[side*x,0,z],{front:id!=='hindleg',mid:[side*x,base*.52,z+bend],ankle:[side*x,Math.min(T*.72,base*.3),z],toe:T});
    };
    if(four){pair('foreleg',D*.33,T*.12);pair('hindleg',-D*.33,-T*.3);}else pair('leg',0,T*.14);
    points.footL=[x,0,0];points.footR=[-x,0,0];
  }

  const both=get('arms');
  const arm=(id,row,side)=>{
    const [l,t=W*.2]=row.size??both?.size??[H*.8],pose=poses[row.words.find(w=>poses[w])??'down'];
    const unit=v=>{const s=Math.hypot(...v);return v.map((c,a)=>c/s*(a||side!=='R'?1:-1));},flip=side==='R'?-1:1;
    const shoulder=four?[flip*W*.4,mid+.2*H,D*.36]:[flip*W*.4,base+.8*H,0];
    const elbow=unit(pose[0]).map((v,a)=>shoulder[a]+v*l*.5),wrist=unit(pose[1]).map((v,a)=>elbow[a]+v*l*.5);
    const color=row.color??both?.color??main,hand=row.label.hand??both?.label.hand,star=side?'':'*',pincer=row.words.includes('pincer')||!!both?.words.includes('pincer');
    const part=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
    put(id+star,color,'path '+at([...shoulder,t*1.3])+' '+at([...part(shoulder,elbow,.5),t*1.14])+' '+at([...elbow,t*.96])+' '+at([...part(elbow,wrist,.4),t*1.04])+' '+at([...wrist,t*.8]));
    const cuff=row.label.cuff??both?.label.cuff;
    if(cuff)put(id+'Cuff'+star,cuff.color??color,'path '+at([...part(elbow,wrist,.68),t*1.24])+' '+at([...part(elbow,wrist,.9),t*1.42]));
    put(id+'Hand'+star,hand?.color??color,'ball '+at(wrist)+' '+at((pincer?[2,2,2]:[1.35,1.45,1.35]).map(v=>v*t)));
    for(const s of side?[flip]:[1,-1])limb('arm',s,[id,id+'Hand',id+'Cuff'],side?shoulder:[s*shoulder[0],...shoulder.slice(1)],side?wrist:[s*wrist[0],...wrist.slice(1)],{...(pincer?{grip:'pincer'}:{}),rest:pose===poses.down?20:pose===poses.out&&!four&&!none?52:0,mid:side?elbow:[s*elbow[0],...elbow.slice(1)]});
    if(side!=='R')points.handL=wrist;
    if(side!=='L')points.handR=side?wrist:[-wrist[0],...wrist.slice(1)];
  };
  if(both&&!get('armL')&&!get('armR'))arm('arm',both,'');
  else{
    if(both||get('armL'))arm('armL',get('armL')??both,'L');
    if(both||get('armR'))arm('armR',get('armR')??both,'R');
  }

  const skull=(key,x)=>{if(!head)get(key).fail('Añade head antes de '+key+'.');return [x*hw/2,crown[1]+hh/2*Math.sqrt(1-x*x)*.92,crown[2]];};
  const ears=get('ears'),person=!!head&&!snout&&(!get('tail')||trailing)&&!four&&(!!get('hair')||/:skin$/.test(head.color));
  // People carry their ears at the sides, animals on top of the head.
  if(ears&&(person||ears.words.includes('side'))){
    const kind=ears.words.find(w=>w!=='side'&&w!=='down')??(person?'round':'point'),[l,w=l*.62]=ears.size??[hh*.3],size=Math.min(l,hh*.5),x=.48*hw,y=crown[1]-.02*hh,color=ears.color??head.color;
    if(kind==='round')put('ear*',color,'ball '+at([x,y,crown[2]])+' '+at([size*.42,size,Math.min(w,size)*.7]));
    else put('ear*',color,'ribbon '+at([x*.94,y-size*.1,crown[2],w*.7,w*.5])+' '+at([x+l*.4,y+l*.2,crown[2]-l*.14,w*.8,w*.36])+' '+at([x+l*(kind==='long'?1:.8),y+l*(kind==='long'?.36:.55),crown[2]-l*.32,1.2,1]));
  }else if(ears){
    const kind=ears.words[0]??'point',[l,w=l*.62]=ears.size??[hh*.45],p=skull('ears',.62),color=ears.color??head.color;
    if(kind==='down'){
      for(const side of [1,-1])limb('ear',side,['ear'],[side*.4*hw,crown[1]+.34*hh,p[2]],[side*(.5*hw+w*.24),crown[1]+.3*hh-l,p[2]+.08*hd]);
      put('ear*',color,'ribbon '+at([.34*hw,crown[1]+.36*hh,p[2],w*.6,w*.4])+' '+at([.5*hw+w*.2,crown[1]+.3*hh-l*.3,p[2]+.03*hd,w,w*.36])+' '+at([.5*hw+w*.24,crown[1]+.3*hh-l*.75,p[2]+.07*hd,w*.94,w*.34])+' '+at([.5*hw+w*.2,crown[1]+.3*hh-l,p[2]+.08*hd,w*.4,1.4]));
    }else if(kind==='round')put('ear*',color,'ball '+at([p[0]*1.18,p[1]+l*.2,p[2]])+' '+at([w*1.5,l,w*.6]));
    else for(const side of [1,-1])limb('ear',side,['ear'],[side*p[0],p[1],p[2]],[side*p[0]*(kind==='long'?1.5:1.24),p[1]+l,p[2]-(kind==='long'?l*.25:0)]);
    if(kind!=='round'&&kind!=='down')put('ear*',color,'ribbon '+at([p[0],p[1]-l*.14,p[2],w,w*.6])+' '+at([p[0]*1.12,p[1]+l*.5,p[2]-(kind==='long'?l*.1:0),w*(kind==='long'?1.05:.72),w*.42])+' '+at([p[0]*(kind==='long'?1.5:1.24),p[1]+l,p[2]-(kind==='long'?l*.25:0),kind==='long'?w*.5:1,1.2]));
  }
  const horns=get('horns');
  if(horns){
    const word=horns.words[0],[l,w=l*(word==='antenna'||word==='antlers'?.16:.3)]=horns.size??[hh*.5],p=skull('horns',.4);
    // Hair and hats are thicker than the skull.
    if(get('hair')||get('hat')){p[0]*=1.2;p[1]+=.1*hh;}
    for(const [id,c,body] of hornStrokes({word,l,w,p,color:horns.color??'#E8D9B5',tip:horns.label.tip?.color,crown,hh,hd,at}))put(id,c,body);
  }
  const tail=get('tail');
  if(tail){
    const [l,t=W*.22]=tail.size??[H*.8],word=tail.words.find(w=>w!=='fin')??(trailing?'down':'up');
    const from=four?[0,mid+.22*H,-.42*D]:[0,base+.16*H,-.36*D],k={up:[[-.5,.12],[-.8,.72]],down:[[-.5,-.2],[-.86,-.42]],curl:[[-.62,.2],[-.34,.8]]}[word];
    const low=y=>Math.max(t*.6,from[1]+y*l),knots=k.map(([z,y])=>[0,low(y),from[2]+z*l]),end=tail.label.tip?.color;
    if(trailing){
      const root=Math.max(t,Math.min(W,D)*.8);from[1]=base+.12*H;from[2]=0;knots[0]=[0,base-l*.42,-l*.08];knots[1]=[0,base-l*.84,l*.1];
      put('tail',tail.color??main,'path '+at([...from,root])+' '+at([0,base-l*.16,-l*.02,root*.82])+' '+at([...knots[0],(root+t)*.36])+' '+at([...knots[1],t*.5]));
    }else put('tail',tail.color??main,'path '+at([...from,t*.8])+' '+at([...knots[0],t*1.25])+' '+at([...knots[1],t*.7]));
    if(tail.words.includes('fin')){
      // A forked fin, across the body when it hangs and upright behind it.
      const s=Math.max(t*1.9,l*.24),[,y,z]=knots[1],fork=[[0,-.5],[.5,.1],[1.05,.95],[.5,.8],[0,.42],[-.5,.8],[-1.05,.95],[-.5,.1]];
      put('tailFin',end??tail.color??main,'sheet '+at([Math.max(1.6,t*.22)])+' '+fork.map(([u,v])=>at(trailing?[u*s,y-v*s,z]:[0,y+u*s,z-v*s])).join(' '));
    }else if(end)put('tailTip',end,'ball '+at(knots[1])+' '+at([t*.95,t*1.1,t*1.05]));
    points.tailTip=knots[1];
    limb('tail',0,['tail','tailTip','tailFin'],from,knots[1],{mid:knots[0]});
  }
  const wings=get('wings');
  if(wings){
    const [l,w=l*.6]=wings.size??[H],y=four?mid+.34*H:base+.72*H,z=four?.08*D:-.36*D,color=wings.color??main,x=W*.2;
    // Skin and leather stretch between fingers. Anything else is feathered.
    const kind=wings.words.find(v=>v!=='up')??(/:(?:leather|skin)$/.test(color)?'bat':'feather');
    const drawn=wingStrokes({kind,l,w:Math.max(w,l*.4),up:wings.words.includes('up'),color,root:[x,y,z],at});
    for(const side of [1,-1])limb('wing',side,drawn.parts,[side*x,y,z],[side*drawn.end[0],...drawn.end.slice(1)]);
    for(const [id,c,body] of drawn.strokes)put(id,c,body);
  }

  // Clothes and hair are measured from the body, so they always fit it.
  const plain=c=>c?.slice(0,7),dark=(c,k)=>'#'+[1,3,5].map(i=>Math.round(parseInt(c.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('');
  const worn=(key,host,fn)=>{const row=get(key);if(!row)return;if(host&&!head)row.fail('Añade head antes de '+key+'.');if(!row.color)row.fail('Indica el color de '+key+'.');fn(row,row.size??[],row.words[0]);};
  const fur=c=>c.includes(':')?c:c+':fur',slices=rows=>'Y '+rows.map(at).join(' ');
  worn('hair',true,(row,[l],word='short')=>{
    const c=fur(row.color),[cx,cy,cz]=crown;
    if(four||word==='mane'){
      // A mane runs down the neck, or around the face of who stands on two.
      if(four)put('hair',c,'path '+at([0,cy+.42*hh,cz+.3*hd,.2*hw])+' '+at([0,cy+.52*hh,cz-.12*hd,.32*hw])+' '+at([0,cy+.12*hh,cz-.56*hd,.4*hw])+' '+at([0,(cy+nape[1])/2+.1*H,(cz+nape[2])/2-NT*.62,NT*.7])+' '+at([0,top+.02*H,nape[2]-NT*.7,NT*.3]));
      else put('hair',c,slices([[0,cy-.62*hh,cz-.16*hd,.8*hw,.5*hd],[0,cy-.3*hh,cz-.2*hd,1.42*hw,.8*hd],[0,cy+.14*hh,cz-.2*hd,1.5*hw,.84*hd],[0,cy+.5*hh,cz-.18*hd,1.14*hw,.72*hd],[0,cy+.7*hh,cz-.2*hd,.5*hw,.4*hd]]));
      return;
    }
    // Under a hat only the hair around the face is left to see.
    if(get('hat')&&word==='spiky'){word='long';l=Math.min(l??hh,hh*.6);}
    put('hair',c,slices([[0,cy+.04*hh,cz-.2*hd,.98*hw,.78*hd],[0,cy+.22*hh,cz-.1*hd,1.1*hw,1.02*hd],[0,cy+.4*hh,cz-.05*hd,.98*hw,.98*hd],[0,cy+.54*hh,cz-.05*hd,.66*hw,.68*hd],[0,cy+.6*hh,cz-.05*hd,.3*hw,.3*hd]]));
    if(word==='long'){
      const down=l??hh*1.1;
      limb('hair',0,['hairBack'],[0,cy+.1*hh,cz-.36*hd],[0,cy+.1*hh-down,cz-.44*hd]);
      put('hairBack',c,slices([[0,cy+.1*hh-down,cz-.44*hd,.66*hw,.24*hd],[0,cy+.1*hh-down*.6,cz-.42*hd,.98*hw,.36*hd],[0,cy+.16*hh,cz-.3*hd,1.08*hw,.6*hd]]));
      put('hairSide*',c,'path '+at([.5*hw,cy+.2*hh,cz+.08*hd,.22*hw])+' '+at([.53*hw,cy-.2*hh,cz+.04*hd,.24*hw])+' '+at([.46*hw,cy-.62*hh,cz+.02*hd,.08*hw]));
    }else if(word==='spiky'){
      const up=l??hh*.4;
      [[0,.5,.2,0,.9],[.26,.44,.1,.5,.8],[-.26,.44,.1,-.5,.8],[.36,.24,-.22,.9,.3],[-.36,.24,-.22,-.9,.3],[0,.36,-.4,0,.4]].forEach(([x,y,z,dx,dy],i)=>
        put('spike'+i,c,'path '+at([cx+x*hw,cy+y*hh,cz+z*hd,.4*hw])+' '+at([cx+x*hw+dx*up*.6,cy+y*hh+dy*up*.7,cz+z*hd-up*.25,.24*hw])+' '+at([cx+x*hw+dx*up,cy+y*hh+dy*up*1.1,cz+z*hd-up*.7,1])));
    }else if(word==='bun')put('bun',c,'ball '+at(get('hat')?[0,cy-.02*hh,cz-.6*hd]:[0,cy+.52*hh,cz-.34*hd])+' '+at([.46*hw,.42*hh,.46*hd]));
    else if(word==='ponytail'){const d=l??hh*1.2;limb('hair',0,['ponytail'],[0,cy+.24*hh,cz-.5*hd],[0,cy+.2*hh-d,cz-.7*hd],{mid:[0,cy+.1*hh,cz-.84*hd]});put('ponytail',c,'path '+at([0,cy+.28*hh,cz-.46*hd,.2*hw])+' '+at([0,cy+.2*hh,cz-.8*hd,.32*hw])+' '+at([0,cy+.2*hh-d*.6,cz-.86*hd,.3*hw])+' '+at([0,cy+.2*hh-d,cz-.7*hd,1.5]));}
    else if(word==='pigtails'){const d=l??hh*.9;for(const side of [1,-1])limb('hair',side,['pigtail'],[side*.5*hw,cy+.1*hh,cz-.16*hd],[side*.66*hw,cy-d,cz-.06*hd],{mid:[side*.74*hw,cy,cz-.15*hd]});put('pigtail*',c,'path '+at([.46*hw,cy+.12*hh,cz-.16*hd,.16*hw])+' '+at([.72*hw,cy+.04*hh,cz-.16*hd,.28*hw])+' '+at([.74*hw,cy-d*.5,cz-.12*hd,.28*hw])+' '+at([.66*hw,cy-d,cz-.06*hd,1.5]));}
  });
  const eyes=get('eyes'),nose=get('nose'),noseSize=nose?.size?.[0]??hh*.12,[h=hh*.2,w=h*.78]=eyes?.size??[];
  // Eyes make room for a large nose and never leave the front.
  const spread=Math.min(.62,Math.max(snout?.w>.5*hw?.5:.42,nose&&!snout?(noseSize*1.25+w*.9)/hw:0)),p=face0(spread,nose&&!snout&&noseSize>.2*hh?.2:.12);
  worn('hat',true,(row,size,word)=>{
    const {strokes:parts,top:tip}=headwear({word,size,color:row.color,band:row.label.band,crown,hh,hw,hd,brow:p[1]+h/2,at});
    for(const [id,color,body] of parts)put(id,color,body);
    points.headTop=[0,tip,crown[2]-.05*hd];
  });
  worn('beard',true,(row,[l=hh*.42])=>{
    const y=crown[1]-.3*hh,z=crown[2]+.3*hd;
    put('beard',fur(row.color),slices([[0,y-l,z+.06*hd,.14*hw,.1*hd],[0,y-l*.45,z+.08*hd,.52*hw,.36*hd],[0,y-.02*hh,z+.02*hd,.8*hw,.5*hd],[0,y+.12*hh,z-.1*hd,.86*hw,.44*hd]]));
  });
  const across=(y,k,z=0)=>four?[0,y,z,W*k,D*k]:[0,y,z,W*k,D*k];
  worn('collar',false,(row,[h=H*.12])=>put('collar',row.color,slices([across(top-.1*H,.74),across(top-.1*H+h*.6,.7),across(top-.1*H+h,.78)])));
  worn('skirt',false,(row,[l=L*.6,w=W*1.5])=>{const y=base+.2*H;put('skirt',row.color,slices([[0,y-l,0,w,w*D/W],[0,y-l*.5,0,(w+W)/2*1.02,(w*D/W+D)/2*1.02],[0,y,0,W*1.05,D*1.05]]));});
  worn('belt',false,(row,[h=H*.12])=>{
    const y=base+.2*H;
    put('belt',row.color.includes(':')?row.color:row.color+':leather',slices([across(y-h/2,1.07),across(y+h/2,1.1)]));
    const buckle=row.label.buckle;
    if(buckle)put('buckle',(buckle.color??'#D9B24A').slice(0,7)+':metal','box '+at([0,y,D*.55])+' '+at([h*1.5,h*1.3,Math.max(2,h*.4)]));
  });
  worn('cape',false,(row,[l=H+L*.6,w=W*1.5])=>{limb('cape',0,['cape'],[0,top-.06*H,-.36*D],[0,top-l,-.86*D],{mid:[0,top-.4*H,-.64*D]});put('cape',row.color,'ribbon '+at([0,top-.04*H,-.34*D,W*.8,3])+' '+at([0,top-.3*H,-.6*D,(W+w)/2,3])+' '+at([0,top-.6*l,-.72*D,w*.94,3])+' '+at([0,top-l,-.86*D,w,2.5]));});
  worn('pads',false,(row,[h=W*.42,w=h*1.1])=>{
    const s=four?[W*.4,mid+.3*H,D*.36]:[W*.46,base+.86*H,0];
    put('pad*',row.color,'ball '+at([s[0]+w*.14,s[1]+h*.08,s[2]])+' '+at([w,h*.8,w*1.05]));
  });
  // The colours of the skin that carry a pattern, and the ink of each one.
  const marks=[],print=(on,ink,kind,size,more)=>marks.push({on:on.slice(0,7).toUpperCase(),ink:ink.slice(0,7).toUpperCase(),kind,size:+(size/100).toFixed(4),along:four?2:1,...more});
  worn('shell',false,(row,size,word)=>{
    // A shell never shares the exact colour of the body, or both would be printed.
    const color=row.color.replace(/^#(.{6})/,(all,c)=>all.toUpperCase()===main.slice(0,7).toUpperCase()?'#'+((parseInt(c,16)^1).toString(16).padStart(6,'0')):all);
    const made=shellStrokes({word,size,color,rim:row.label.rim?.color,four,H,W,D,base,at});
    for(const [id,c,body] of made.strokes)put(id,c,body);
    points.back=made.back;
    if(word==='spiral')print(color,row.label.rim?.color??dark(color,.55),'coil',made.width);
    else print(color,dark(color,.62),'mosaic',W*.24,{loose:true,invert:true});
  });
  // The eyes and the mouth are strokes here and fine drawing on the skin.
  // Bodies without clothes are furry, except those with pincers.
  const armour=[both,get('armL'),get('armR')].some(r=>r?.words.includes('pincer')),wild=!armour&&!!(snout||tail&&!trailing||four||ears&&!person);
  const face={flesh:'head',nose:'nose',bare:['head','cheek','snout','ear','nose',...(neck?.color&&neck.color!==main?['neck']:[])],wild,hide:[],features:[]};
  const rel=v=>[v[0],v[1]-mid,v[2]].map(c=>+(c/100).toFixed(4));
  const feature=(kind,p,n,w,h,style,side=1)=>{
    const l=Math.hypot(...n),z=n.map(v=>+(v/l).toFixed(4)),r=Math.hypot(z[2],z[0])||1,u=[z[2]/r*side,0,-z[0]/r*side].map(v=>+v.toFixed(4)),s=side;
    const v=[(z[1]*u[2]-z[2]*u[1])*s,(z[2]*u[0]-z[0]*u[2])*s,(z[0]*u[1]-z[1]*u[0])*s].map(c=>+c.toFixed(4));
    face.features.push({kind,at:rel(p),n:z,u,v,w:+(w/200).toFixed(4),h:+(h/200).toFixed(4),depth:+(Math.max(w,h)/125).toFixed(4),side,style});
  };
  let seen=[1,-1],speaks=true;
  worn('eyewear',true,(row,size,word)=>{
    const made=eyewear({word,size,color:row.color,eye:{x:p[0],y:p[1],z:p[2],w,h},crown,hh,hw,hd,snout,hair:get('hair')||get('hat'),at});
    for(const [id,color,body] of made.strokes)put(id,color,body);
    seen=made.eyes;speaks=made.mouth!==false;
    if(made.crisp)face.crisp=made.crisp;
    if(made.mask)face.mask={at:rel([0,p[1],crown[2]]),x:+(p[0]/100).toFixed(4),w:+(hw/200).toFixed(4),h:+(made.mask.h/100).toFixed(4),color:plain(row.color)};
  });
  if(eyes){
    if(!head)eyes.fail('Añade head antes de eyes.');
    const pupil=eyes.label.pupil,white=eyes.color??'#1B1720',iris=pupil?.color??'#1B1720',star=seen.length>1?'*':'',one=seen.length>1?1:seen[0];
    if(one)put('eye'+star,white,'ball '+at([p[0]*one,p[1],p[2]-h*.06])+' '+at([w,h,h*.5]));
    if(one&&pupil)put('pupil'+star,iris,'ball '+at([p[0]*.97*one,p[1]-h*.04,p[2]+h*.13])+' '+at([w*.56,h*.66,h*.3]));
    const mood=eyes.words[0]??'calm',light=plain(white),bright=parseInt(light.slice(3,5),16)>110;
    const style={mood,aspect:+(w/h).toFixed(3),line:dark(plain(head.color),.2),iris:plain(iris),...(pupil||bright?{white:light}:{line:light,iris:'#8A8FA8'}),...(pupil?{brow:get('hair')?.color?dark(plain(get('hair').color),.62):dark(plain(head.color),.38)}:{})};
    for(const side of seen){
      const n=[(p[0]-crown[0])/(hw*hw)*side,(p[1]-crown[1])/(hh*hh),(p[2]-crown[2])/(hd*hd)],l=Math.hypot(...n);
      feature('eye',[p[0]*side,p[1],p[2]],[n[0]/l*.8,n[1]/l*.4,n[2]/l+.55],w*1.16,h*1.16,style,side);
    }
    face.hide.push('eye','pupil');
    if(speaks&&!snout&&!wild&&!/:/.test(head.color.replace(':skin','')))for(const side of [1,-1]){const q=face0(.56,-.24),c=plain(head.color),k=[1.12,.7,.68];
      feature('blush',[q[0]*side,q[1],q[2]],[.5*side,0,1],hw*.26,hh*.2,{color:'#'+k.map((m,i)=>Math.min(255,Math.round(parseInt(c.slice(1+2*i,3+2*i),16)*m)).toString(16).padStart(2,'0')).join('')},side);}
  }
  if(nose&&(speaks||snout)){
    const s=noseSize,p=snout?[0,snout.y+snout.w*.12,snout.z]:face0(0,-.08);
    put('nose',nose.color??'#1B1720','ball '+at(p)+' '+at([s*1.25,s,s]));
  }
  const mouth=get('mouth');
  if(mouth&&speaks){
    const [w=hw*.3]=mouth.size??[],y=-.42,edge=x=>{const p=face0(x,y+Math.abs(x)*.3);return at([...p,Math.max(1.2,hh*.035)]);},color=mouth.color??'#4A1E24',word=mouth.words[0],openness=word==='open'?.62:0;
    if(snout){
      put('mouth',color,'path '+[[-1,.12],[0,0],[1,.12]].map(([x,u])=>at([x*snout.w*.32,snout.y-snout.w*(.24-u),snout.z-snout.w*(x?.3:.12),Math.max(1.2,hh*.03)])).join(' '));
      feature('muzzle',[0,snout.y-snout.w*.16,snout.z-snout.w*.1],[0,-.3,1],snout.w*.74,snout.w*.74,{color:plain(color),open:openness*.7});
    }else{
      put('mouth',color,'path '+[-w/hw,0,w/hw].map(edge).join(' '));
      feature('mouth',face0(0,y),[0,-.12,1],w,w,{color:plain(color),bend:word==='frown'?-.3:.26,open:openness});
    }
    face.hide.push('mouth');
  }
  worn('marks',false,(row,[size],word='spots')=>{
    // Clothes over fur keep their colour: the pattern is that of the animal.
    // A tail tells which of the two colours is its own.
    const far=(a,b)=>Math.hypot(...[1,3,5].map(i=>parseInt(a.slice(i,i+2),16)-parseInt(b.slice(i,i+2),16)));
    const animal=wild&&!row.words.includes('clothes'),own=animal&&head&&far(head.color,main)>90&&!(get('tail')?.color&&far(get('tail').color,main)<=48)?head.color:main;
    // Shades of one colour are one coat.
    const coat=new Set(['trunk','neck','head','legs','arms','armL','armR','ears','tail','skirt'].map(k=>get(k)?.color??own).filter(c=>far(c,own)<=48).map(c=>plain(c).toUpperCase()));
    for(const on of coat)print(on,row.color,word,size??W*(word==='patches'?.36:word==='mosaic'?.26:.16),{loose:animal});
  });
  for(const {text,fail} of free)strokes.push(text.replace(/@([a-zA-Z]+)((?:[+-]\d+(?:\.\d)?){0,3})/g,(_,id,move)=>{
    if(!Object.hasOwn(points,id))fail('No existe el punto @'+id+'. Hay '+Object.keys(points).join(', ')+'.');
    const d=(move.match(/[+-][\d.]+/g)??[]).map(Number);
    return at(points[id].map((v,a)=>v+(d[a]??0)));
  }));
  return {name:(get('name')?.text||source.name||'Figura').slice(0,80),draw:strokes,points,joints:{trunk:'trunk',limbs,...(floats?{floats}:{}),...(head?{face}:{}),...(marks.length?{marks}:{}),...(says.length?{says}:{})}};
}

// With repair, a plan from a small model is read for what it means, and a
// free stroke that cannot be drawn is left out instead of losing the figure.
function mended(input,options){
  const {lines,notes}=tidyFigure(input);let result;
  if(!lines.length)invalid('/figure','No hay ninguna línea de personaje. Empieza por «trunk #2F5D8A 42x34x28».',undefined,'INVALID_FIGURE');
  for(let i=0;i<=8;i++){
    result=figure({figure:lines},options);
    if(result.ok)break;
    const issue=result.issues[0],count=result.strokes?.length??0,free=lines.map((l,at)=>l.startsWith('+')?at:-1).filter(at=>at>=0);
    const drawn=issue.path?.match(/^\/draw\/(\d+)/)?.[1],written=issue.path?.match(/^\/figure\/(\d+)/)?.[1];
    const bad=drawn!==undefined?free[+drawn-(count-free.length)]:free.includes(+written)?+written:undefined;
    if(bad===undefined)break;
    const id=lines[bad].split(' ')[1];for(let n=notes.length;n--;)if(notes[n]==='Color de «'+id+'»')notes.splice(n,1);
    notes.push('Quita «'+lines[bad].slice(2,40)+'»: '+issue.suggestion);lines.splice(bad,1);
  }
  if(result.ok&&raise(lines,text=>notes.push(text)))result=figure({figure:lines},options);
  const closer=result.ok&&settle(lines,result.strokes,text=>notes.push(text)),again=closer&&figure({figure:closer},options);
  return again?.ok?{...again,figure:closer,repairs:notes}:{...result,figure:lines,repairs:notes};
}

export function figure(input,{repair=false,...options}={}){
  try{
    checkData(input);
    if(repair)return mended(input,options);
    const {points,joints,...plan}=figureProgram(input);
    const result=draw(plan,{profile:'actor',finish:'psx',...options});
    // Report strokes, not lines, because the free ones reach the same parser.
    if(!result.ok)return {...result,operation:'figure',strokes:plan.draw};
    return {...result,operation:'figure',strokes:plan.draw,joints,
      points:Object.fromEntries(Object.entries(points).map(([k,v])=>[k,v.map(n)]))};
  }catch(error){return failure(error,input,'figure');}
}

// language is a name in English, such as Spanish. A brief of three words is
// too short for a small model to recognise it.
export const figureGuide=(brief,limit=28,language='')=>[
  'Design one original game character from its skeleton. Decide proportions first, then the silhouette, then two or three features nobody would forget. The program builds the body, joints, skin and animation.',
  'Return JSON only {"figure":[strings]}. At most '+limit+' short strings. Centimetres, whole numbers. Sizes are heightxwidthxdepth, limbs are lengthxthickness. Write a real colour wherever you read #RRGGBB, with a material when it matters: #8B4513:leather, :cloth, :metal, :fur, :skin, :wood, :stone or :light. The numbers below only show the notation. Choose your own: trunks go from 20 to 90, heads from 16 to 60, legs from 8 to 70.',
  'Masses: "name ...", "stance two|four|none|float", "trunk #RRGGBB 42x34x28", "neck #RRGGBB 8x10", "head #RRGGBB 34x36x32". Only trunk is required. Paint trunk, arms and legs like the clothes that cover them. Animals add "belly #RRGGBB" and "snout 12x14 #RRGGBB", from 6 long for a flat face to 40 for a long muzzle. On four legs the trunk is deeper than it is wide, as in 40x34x80, and it needs no arms. Without a legs line it crawls like a snail. With float there are no legs, and a tail with down or fin takes their place.',
  'Limbs: "legs #RRGGBB 30x12 foot #RRGGBB", "arms #RRGGBB 34x9 down|out|up|forward|hips|carry hand #RRGGBB cuff #RRGGBB". Use armL and armR when each arm does something different. An arm that holds something upright is forward. End the line with pincer for a crab or a machine.',
  'Features, only those the character would have: "eyes #RRGGBB 8 pupil #RRGGBB calm|wide|sleepy|angry|happy|sad", "nose #RRGGBB 5", "mouth #RRGGBB 12 smile|open|frown", "ears #RRGGBB 14x10 point|round|long|down", "horns #RRGGBB 16x5 curl|single|antenna|antlers", "tail #RRGGBB 40x9 up|down|curl|fin tip #RRGGBB", "wings #RRGGBB 40x26 up feather|bat|bug", "shell #RRGGBB round|spiral rim #RRGGBB", "marks #RRGGBB stripes|spots|patches|mosaic|checks" for the pattern of a tiger, a cow, a giraffe or a shirt.',
  'Clothes and hair fit the body on their own, so never draw them by hand: "hair #RRGGBB 20 short|long|spiky|bun|ponytail|pigtails|mane", "beard #RRGGBB 14", "hat #RRGGBB 20x50 cap|brim|cone|tall|chef|crown|hood|helmet band #RRGGBB", "eyewear #RRGGBB glasses|goggles|monocle|visor|patch|mask|mouthmask", "collar #RRGGBB 5", "belt #RRGGBB 5 buckle #RRGGBB", "skirt #RRGGBB 24x52", "cape #RRGGBB 60x44", "pads #RRGGBB 15". Choose the few that suit the character.',
  'Anything else is a free stroke, a line that starts with + and a unique id: "+ id #RRGGBB ball X,Y,Z W,H,D", "+ id #RRGGBB box X,Y,Z W,H,D", "+ id #RRGGBB path X,Y,Z,D X,Y,Z,D" or "+ id #RRGGBB Y X,Y,Z,W,D ..." with slices going up. X right, Y up, +Z to the viewer. id* mirrors a stroke.',
  'Hang free strokes on joints instead of guessing coordinates: @handL @handR @headTop @face @chest @back @hip @tailTip, with an offset such as @handR+0-10+4. @face, @chest and @back are points on the surface, so depth offsets there stay under 3. What a character holds tells its trade, so invent the object that fits and build it from two to four strokes. A staff is "+ staff #RRGGBB:wood path @handR+0-30+3,4 @handR+0+50+3,4", a blade "+ blade #RRGGBB:metal Y @handR+0+6+3,6,2 @handR+0+44+3,5,2 @handR+0+54+3,1,1", a round shield "+ shield #RRGGBB:metal ball @handL+4+0+4 34,34,5", a bag "+ bag #RRGGBB:leather box @handL+0-16+2 26,22,12".',
  'Give it a voice with one to three lines "say ...". Players read them when they talk to the character.',
  'Write name and say in '+(language||'the language of this request')+': '+brief,
].join('\n');

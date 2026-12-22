// Skeleton first. A model names masses, proportions, joints and colours, and
// this file turns them into ordinary strokes. It holds no species, outfit or
// subject. Whatever makes a figure unique is written as free strokes that
// start from a named joint.
import { invalid } from './object-assembly.js';
import { draw } from './object-drawing.js';
import { failure } from './object-report.js';
import { checkData } from './template-source.js';

const hex=/^#[\da-f]{6}(?::[a-z]+)?$/i,measure=/^\d{1,3}(?:\.\d)?(?:x\d{1,3}(?:\.\d)?){0,2}$/;
const stances=['two','four','none'];
// Unit directions of the upper and lower half of the limb on the +X side.
const poses={
  // Hanging arms are modelled slightly open. A fused armpit cannot be
  // lifted without a web of skin, so the moves close the arm instead.
  down:[[.86,-1,.02],[.5,-1,.16]],out:[[1,-.08,0],[1,.02,.12]],up:[[.8,.55,0],[.12,1,.1]],
  forward:[[.3,-.75,.5],[-.05,.02,1]],hips:[[.95,-.6,0],[-.8,-.5,.3]],carry:[[.4,-.95,.2],[-.5,.2,.9]],
};
const words={
  name:[],stance:stances,trunk:['belly'],neck:[],head:['snout','cheek'],legs:['foot'],
  arms:['hand',...Object.keys(poses)],armL:['hand',...Object.keys(poses)],armR:['hand',...Object.keys(poses)],
  ears:['point','round','long'],horns:['curl'],tail:['up','down','curl','tip'],wings:['up'],
  eyes:['pupil'],nose:[],mouth:[],
};
export const figureKeys=Object.freeze(Object.keys(words));
const labels=new Set(['belly','snout','cheek','foot','hand','tip','pupil']);

function read(line,i){
  const path='/figure/'+i,fail=text=>invalid(path,text,undefined,'INVALID_FIGURE');
  if(typeof line!=='string'||!line.trim()||line.length>512)fail('Escribe una línea de texto por rasgo.');
  const text=line.trim();
  if(text.startsWith('+'))return {key:'+',text:text.slice(1).trim(),fail};
  const [key,...tokens]=text.split(/\s+/);
  if(!Object.hasOwn(words,key))fail('Rasgo desconocido. Usa '+figureKeys.join(', ')+' o un trazo libre con +.');
  if(key==='name')return {key,text:tokens.join(' '),fail};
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
  const rows=source.figure.map(read),by=new Map(),free=[];
  for(const r of rows){
    if(r.key==='+'){free.push(r);continue;}
    if(by.has(r.key))r.fail('Repite '+r.key+'.');
    by.set(r.key,r);
  }
  const get=k=>by.get(k),trunk=get('trunk');
  if(!trunk?.size||!trunk.color)invalid('/figure','Falta trunk con color y medidas, por ejemplo «trunk #2F5D8A 42x34x28».',undefined,'INVALID_FIGURE');
  const four=get('stance')?.words[0]==='four',none=get('stance')?.words[0]==='none'||!get('legs');
  const main=trunk.color,strokes=[],put=(id,color,body)=>strokes.push(id+' '+color+' '+body);
  const [H,W=H*.8,D=four?H*2:W*.85]=trunk.size;
  const legs=get('legs'),[L,T=W*.3]=legs?.size??[four?H:H*.7],base=none?4:L;

  const mid=base+H/2,top=base+H,limbs=[];
  // Points in metres from the centre of the trunk, for the animated skin.
  const limb=(kind,side,parts,from,to,front=true,rest=0)=>limbs.push({kind,side,front,parts,rest,...Object.fromEntries([['from',from],['to',to]].map(([k,v])=>[k,[v[0],v[1]-mid,v[2]].map(c=>+(c/100).toFixed(4))]))});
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
  const face=(x,y,out=1)=>[crown[0]+x*hw/2,crown[1]+y*hh/2,crown[2]+out*hd/2*Math.sqrt(Math.max(.05,1-x*x-y*y))];
  const points={hip:[0,base,0],chest:[0,four?mid:base+.62*H,(four?.5:.48)*D],back:four?[0,top,0]:[0,base+.66*H,-.48*D],
    head:crown,headTop:[0,crown[1]+hh/2,crown[2]],face:face(0,0)};
  let snout;
  if(head){
    limb('head',0,['neck','head','cheek','snout','ear','horn','eye','pupil','nose','mouth'],[0,neck||four?nape[1]:crown[1]-hh*.45,neck||four?nape[2]:0],points.headTop);
    if(!head.color)head.fail('Indica el color de la cabeza.');
    put('head',head.color,'Y '+[[-.5,.5],[-.24,.9],[.08,1],[.34,.82],[.5,.42]].map(([y,s])=>at([0,crown[1]+y*hh,crown[2],s*hw,s*hd])).join(' '));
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
      put(id+'*',color,'path '+at([x*.94,base+.16*H,z,T*1.25])+' '+at([x,base*.52,z+bend,T*.92])+' '+at([x,T*.34,z,T*.8]));
      put(id+'Foot*',foot?.color??color,'ball '+at([x,T*.34,z+T*.28])+' '+at([T*1.15,T*.7,T*1.7]));
      for(const side of [1,-1])limb('leg',side,[id,id+'Foot'],[side*x*.94,base,z],[side*x,0,z],id!=='hindleg');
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
    const color=row.color??both?.color??main,hand=row.label.hand??both?.label.hand,star=side?'':'*';
    put(id+star,color,'path '+at([...shoulder,t*1.3])+' '+at([...elbow,t])+' '+at([...wrist,t*.84]));
    put(id+'Hand'+star,hand?.color??color,'ball '+at(wrist)+' '+at([1.35,1.45,1.35].map(v=>v*t)));
    for(const s of side?[flip]:[1,-1])limb('arm',s,[id,id+'Hand'],side?shoulder:[s*shoulder[0],...shoulder.slice(1)],side?wrist:[s*wrist[0],...wrist.slice(1)],true,pose===poses.down?20:0);
    if(side!=='R')points.handL=wrist;
    if(side!=='L')points.handR=side?wrist:[-wrist[0],...wrist.slice(1)];
  };
  if(both&&!get('armL')&&!get('armR'))arm('arm',both,'');
  else{
    if(both||get('armL'))arm('armL',get('armL')??both,'L');
    if(both||get('armR'))arm('armR',get('armR')??both,'R');
  }

  const skull=(key,x)=>{if(!head)get(key).fail('Añade head antes de '+key+'.');return [x*hw/2,crown[1]+hh/2*Math.sqrt(1-x*x)*.92,crown[2]];};
  const ears=get('ears');
  if(ears){
    const kind=ears.words[0]??'point',[l,w=l*.62]=ears.size??[hh*.45],p=skull('ears',.62),color=ears.color??head.color;
    if(kind==='round')put('ear*',color,'ball '+at([p[0]*1.18,p[1]+l*.2,p[2]])+' '+at([w*1.5,l,w*.6]));
    else put('ear*',color,'ribbon '+at([p[0],p[1]-l*.14,p[2],w,w*.6])+' '+at([p[0]*1.12,p[1]+l*.5,p[2]-(kind==='long'?l*.1:0),w*(kind==='long'?1.05:.72),w*.42])+' '+at([p[0]*(kind==='long'?1.5:1.24),p[1]+l,p[2]-(kind==='long'?l*.25:0),kind==='long'?w*.5:1,1.2]));
  }
  const horns=get('horns');
  if(horns){
    const [l,w=l*.3]=horns.size??[hh*.5],p=skull('horns',.4),curl=horns.words.includes('curl');
    put('horn*',horns.color??'#E8D9B5','path '+at([p[0],p[1]-l*.12,p[2],w])+' '+at([p[0]+l*(curl?.45:.18),p[1]+l*.5,p[2]-l*.15,w*.7])+' '+at([p[0]+l*(curl?.3:.22),p[1]+l*(curl?.85:1),p[2]+l*(curl?.3:-.3),1]));
  }
  const tail=get('tail');
  if(tail){
    const [l,t=W*.22]=tail.size??[H*.8],word=tail.words[0]??'up';
    const from=four?[0,mid+.22*H,-.42*D]:[0,base+.16*H,-.36*D],k={up:[[-.5,.12],[-.8,.72]],down:[[-.5,-.2],[-.86,-.42]],curl:[[-.62,.2],[-.34,.8]]}[word];
    const low=y=>Math.max(t*.6,from[1]+y*l),knots=k.map(([z,y])=>[0,low(y),from[2]+z*l]);
    put('tail',tail.color??main,'path '+at([...from,t*.8])+' '+at([...knots[0],t*1.25])+' '+at([...knots[1],t*.7]));
    if(tail.label.tip?.color)put('tailTip',tail.label.tip.color,'ball '+at(knots[1])+' '+at([t*.95,t*1.1,t*1.05]));
    points.tailTip=knots[1];
    limb('tail',0,['tail','tailTip'],from,knots[1]);
  }
  const wings=get('wings');
  if(wings){
    const [l,w=l*.6]=wings.size??[H],y=four?mid+.34*H:base+.72*H,z=four?.08*D:-.36*D,up=wings.words.includes('up')?.9:.34;
    for(const side of [1,-1])limb('wing',side,['wing'],[side*W*.2,y,z],[side*(W*.2+l*.9),y+l*up*.8,z-l*.26]);
    put('wing*',wings.color??main,'ribbon '+at([W*.2,y,z,w*.3,3])+' '+at([W*.2+l*.45,y+l*up*.62,z-l*.12,w*.9,4])+' '+at([W*.2+l*.9,y+l*up*.8,z-l*.26,w*.55,2]));
  }

  const eyes=get('eyes');
  if(eyes){
    if(!head)eyes.fail('Añade head antes de eyes.');
    const [h=hh*.2,w=h*.78]=eyes.size??[],p=face(snout?.w>.5*hw?.5:.42,.12),pupil=eyes.label.pupil;
    put('eye*',eyes.color??'#1B1720','ball '+at([p[0],p[1],p[2]-h*.06])+' '+at([w,h,h*.5]));
    if(pupil)put('pupil*',pupil.color??'#1B1720','ball '+at([p[0]*.97,p[1]-h*.04,p[2]+h*.13])+' '+at([w*.56,h*.66,h*.3]));
  }
  const nose=get('nose');
  if(nose){
    const [s=hh*.12]=nose.size??[],p=snout?[0,snout.y+snout.w*.12,snout.z]:face(0,-.08);
    put('nose',nose.color??'#1B1720','ball '+at(p)+' '+at([s*1.25,s,s]));
  }
  const mouth=get('mouth');
  if(mouth){
    const [w=hw*.3]=mouth.size??[],y=-.42,edge=x=>{const p=face(x,y+Math.abs(x)*.3);return at([...p,Math.max(1.2,hh*.035)]);};
    if(snout)put('mouth',mouth.color??'#4A1E24','path '+[[-1,.12],[0,0],[1,.12]].map(([x,u])=>at([x*snout.w*.32,snout.y-snout.w*(.24-u),snout.z-snout.w*(x?.3:.12),Math.max(1.2,hh*.03)])).join(' '));
    else put('mouth',mouth.color??'#4A1E24','path '+[-w/hw,0,w/hw].map(edge).join(' '));
  }

  for(const {text,fail} of free)strokes.push(text.replace(/@([a-zA-Z]+)((?:[+-]\d+(?:\.\d)?){0,3})/g,(_,id,move)=>{
    if(!Object.hasOwn(points,id))fail('No existe el punto @'+id+'. Hay '+Object.keys(points).join(', ')+'.');
    const d=(move.match(/[+-][\d.]+/g)??[]).map(Number);
    return at(points[id].map((v,a)=>v+(d[a]??0)));
  }));
  return {name:(get('name')?.text||source.name||'Figura').slice(0,80),draw:strokes,points,joints:{trunk:'trunk',limbs}};
}

export function figure(input,options={}){
  try{
    checkData(input);
    const {points,joints,...plan}=figureProgram(input);
    const result=draw(plan,{profile:'actor',finish:'psx',...options});
    // Report strokes, not lines, because the free ones reach the same parser.
    if(!result.ok)return {...result,operation:'figure',strokes:plan.draw};
    return {...result,operation:'figure',strokes:plan.draw,joints,
      points:Object.fromEntries(Object.entries(points).map(([k,v])=>[k,v.map(n)]))};
  }catch(error){return failure(error,input,'figure');}
}

export const figureGuide=(brief,limit=26)=>[
  'Design one original game character from its skeleton. Decide proportions first, then the silhouette, then two or three features nobody would forget. The program builds the body, joints, skin and animation.',
  'Return JSON only {"figure":[strings]}. At most '+limit+' short strings. Centimetres, whole numbers. Sizes are heightxwidthxdepth, limbs are lengthxthickness. Colours are #RRGGBB.',
  'Masses: "name ...", "stance two|four|none", "trunk #c 42x34x28 belly #c", "neck #c 8x10", "head #c 34x36x32 snout 12x14 #c cheek #c". Only trunk is required.',
  'Limbs: "legs #c 30x12 foot #c", "arms #c 34x9 down|out|up|forward|hips|carry hand #c". Replace one side with armL or armR to break the symmetry.',
  'Features: "ears #c 14x10 point|round|long", "horns #c 16x5 curl", "tail #c 40x9 up|down|curl tip #c", "wings #c 40x22 up", "eyes #c 8 pupil #c", "nose #c 5", "mouth #c 12".',
  'Anything else is a free stroke that starts with + and a unique id: "+ id #c ball X,Y,Z W,H,D", "+ id #c box X,Y,Z W,H,D", "+ id #c path X,Y,Z,D X,Y,Z,D" or "+ id #c Y X,Y,Z,W,D ..." with slices going up. X right, Y up, +Z to the viewer. id* mirrors a stroke.',
  'Hang free strokes on joints instead of guessing coordinates: @handL @handR @head @headTop @face @chest @back @hip @tailTip, with an offset such as @handR+0-10+4. Sink each one slightly into its support.',
  'Character: '+brief,
].join('\n');

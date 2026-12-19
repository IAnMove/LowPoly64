import { hex, mix, rgb } from './world-colors.js';
import { stream } from './world-noise.js';
import { portraitTraits } from './portrait-shape.js';

const dye=(a,b,t)=>hex(mix(rgb(a),rgb(b),t));

// All strokes are in the same 512-unit atlas space as the photographic
// faces. Translucent underpainting gives the cheeks, sockets and jaw a
// value range at a distance, even when the light is behind the actor.
function brush(ctx){
  function dab(x,y,rx,ry,c,turn=0,soft=false){
    ctx.save();ctx.translate(x,y);ctx.rotate(turn);ctx.scale(rx,ry);
    if(soft){
      const g=ctx.createRadialGradient(0,0,.03,0,0,1);
      g.addColorStop(0,c);g.addColorStop(.55,c.slice(0,7)+'38');g.addColorStop(1,c.slice(0,7)+'00');
      ctx.fillStyle=g;
    }else ctx.fillStyle=c;
    ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  function line(path,color,w){
    ctx.strokeStyle=color;ctx.lineWidth=w;ctx.lineCap='round';ctx.stroke(new Path2D(path));
  }
  function wash(path,color){ctx.fillStyle=color;ctx.fill(new Path2D(path));}
  function glaze(x,y,w,h,tone,angle=0){dab(x,y,w,h,tone,angle,true);}
  return {dab,line,wash,glaze};
}

function paintEye(ctx,p,s){
  const {t,shade,deep,ink,light,brow,marks,expression:e,seed}=p;
  const {dab,line,wash,glaze}=brush(ctx);
  const angry=e==='angry'||e==='focused',startled=e==='surprised';
  const liner=marks.has('liner'),sad=e==='sad';
  const open=(({angry:.77,focused:.83,grin:.82,smile:.9,tired:.64,surprised:1.28})[e]??1)*t.lids;
  const x=114*t.spacing;
  ctx.save();ctx.scale(s,1);ctx.translate(x,179);ctx.rotate(-t.tilt);
  ctx.scale(t.size*1.065,t.size*1.12);
  glaze(-3,-8,95,60,deep+'c9');
  glaze(6,23,76,24,shade+'c2',-.16);
  glaze(6,35,62,18,light+'73',-.15);
  line('M-51 -6 Q-25 -45 39 -33 L60 -25',deep+'7d',4);
  line('M-38 -19 Q-4 -38 32 -31',light+'8a',3);
  const age=marks.has('wrinkles')?1:t.age;
  if(age>.18){
    ctx.save();ctx.globalAlpha=age;
    line('M-38 25 Q8 50 53 16 M48 4 L73 -1 M49 11 L68 19',deep+'c9',3.3);
    line('M-30 32 Q8 49 37 32',light+'ad',3);
    ctx.restore();
  }
  // Draw iris under a lid mask. Keep catch lights on the same side of
  // both eyes instead of mirroring the illumination with the anatomy.
  ctx.save();ctx.scale(1,open);
  const almond='M-56 7 Q-13 -38 52 -8 Q20 26 -41 12Z';
  const white=ctx.createLinearGradient(0,-20,0,15);
  white.addColorStop(0,'#705a68');white.addColorStop(.52,'#cab6aa');white.addColorStop(1,'#fff0d6');
  wash(almond,white);
  ctx.save();ctx.clip(new Path2D(almond));ctx.scale(1,1/open);
  // Paint the irises under the stationary eyelids. Compensate for the
  // mirrored eye frame and its slope so both pupils track the same point.
  const dx=s*t.gazeX*21,dy=-t.gazeY*11*Math.min(1,open);
  const c=Math.cos(t.tilt),sn=Math.sin(t.tilt);
  ctx.translate(c*dx-sn*dy,sn*dx+c*dy);
  const iris=t.iris,m=-7;
  ctx.translate(m,-1);ctx.scale(t.irisScale,t.irisScale);ctx.translate(-m,1);
  dab(m,-1,22.5,23,ink);
  const jewel=ctx.createLinearGradient(0,-14,0,18);
  jewel.addColorStop(0,dye(iris,ink,.74));jewel.addColorStop(.62,iris);
  jewel.addColorStop(1,dye(iris,'#ffecaf',.59));
  dab(m,-1,19,20,jewel);
  for(let n=0;n<12;n++){
    const a=n*Math.PI/6;
    dab(m+Math.cos(a)*15,Math.sin(a)*15,3.8,1,ink+'68',a);
  }
  if(p.game) {
    for(let i=0;i<30;i++){
      const angle=i*2*Math.PI/30;
      const r=15+1.5*Math.sin(21*angle);
      dab(m+r*Math.cos(angle),r*Math.sin(angle),3.7,.67,i%3?light+'6d':ink+'90',angle);
    }
    glaze(m,-12,28,12,ink+'a0');
    glaze(m,11,14,6,light+'95');
  }
  dab(m,-2,10.5,12,ink);
  dab(m-7*s,-6,5.3,4.2,'#fffbe6');
  dab(m+9*s,6,2.4,2,'#e1e7e5df');
  if (p.game) line('M-25 2 Q-19 17 -8 17',light+'b2',1.8);
  ctx.restore();
  wash('M-56 7 Q-16 -46 55 -14 L63 -19 L49 -2 Q-15 -32 -56 7',ink);
  if(liner)wash('M-47 -2 Q-9 -42 48 -17 L76 -28 Q59 -6 33 4 Q61 -23 -9 -19Z',ink);
  line('M-55 7 Q-4 28 52 -8',deep,liner?4:2.6);
  line('M-34 16 Q-7 22 17 14',light,2.9);
  for(let i=0;i<5;i++){
    const j=28+i*5;
    line('M'+j+' '+(-16+i*1.6)+' l'+(6+i*2)+' -8',ink,2.8);
  }
  ctx.restore();
  ctx.translate(-6,(angry?6:sad?-8:startled?-23:0)+(s<0?1:-2));
  ctx.rotate(angry?-.115:sad?.17:.01);
  const lift=61+14*t.arch;
  glaze(0,-43,68,16,light+'aa',-.2);
  wash('M-68 -52 Q-11 -'+(lift+12)+' 35 -'+lift+' L76 -41 Q38 -'+(lift-7)+' 21 -'+(lift-5)+
    ' Q-8 -'+(lift-8)+' -61 -34Z',brow);
  for(let i=0;i<13;i++){
    const d=-65+i*7,y=-44-(lift-44)*Math.sin((d+65)/180*Math.PI);
    line('M'+d+' '+(y+seed()*5)+' l'+(12+i*.68)+' '+(-10+seed()*4+i*.48),i%3?brow:ink+'9b',2.4);
  }
  ctx.restore();
}

function paintLips(ctx,p){
  const {t,deep,light,ink,skin,brow,marks,expression:e}=p;
  const {wash,glaze,line,dab}=brush(ctx);
  const smile=e==='smile'||e==='grin',open=e==='grin'||e==='surprised';
  const corners=smile?-15:e==='angry'||e==='sad'?13:1;
  const rouge=dye(skin,'#88102a',marks.has('lipstick')?.81:.37);
  ctx.save();ctx.translate(0,371);ctx.rotate(-.119*t.smirk);ctx.scale(t.width*(smile?1.58:e==='surprised'?.75:1.55),t.lips*1.12);
  glaze(0,30,68,16,deep+'90');
  glaze(0,-3,101,41,rouge+'8e');
  wash('M-82 '+corners+' Q-29 -17 -16 -18 L0 -13 L15 -18 Q36 -16 82 '+corners+
    ' Q0 19 -82 '+corners+'Z',dye(rouge,deep,.38));
  const bottom=open?36:20;
  wash('M-82 '+corners+' Q-31 6 -4 1 Q13 3 82 '+corners+' Q33 '+bottom+' 4 '+bottom+
    ' Q-44 '+bottom+' -82 '+corners+'Z',rouge);
  if(open){
    wash('M-73 '+corners+' Q-8 -5 72 '+corners+' Q35 26 1 25 Q-50 24 -73 '+corners,ink);
    if(smile)wash('M-66 -10 Q-8 0 62 -10 Q29 13 -1 11 Q-43 11 -66 -10','#e3c9b0');
  }
  line('M-79 '+corners+' Q-20 -1 -9 1 L0 4 L13 1 Q44 0 80 '+corners,ink+'eb',4);
  for(const s of [-1,1])glaze(s*77,corners,12,8,deep+'a9');
  dab(-8,bottom-7,23,3.5,light+'91',.07);
  if(t.moustache||t.beard||t.goatee){
    for(const s of [-1,1]){
      ctx.save();ctx.scale(s,1);
      wash('M1 -37 Q21 -61 72 -32 Q90 -14 92 14 L76 -4 Q37 -23 2 -21Z',brow);
      for(let i=1;i<13;i++)line('M'+(i*5)+' '+(-44+i*.8)+' l23 '+(19+i*.55),ink+'70',3.4);
      ctx.restore();
    }
  }
  ctx.restore();
}

function nose(ctx,p){
  const {t,shade,deep,light,ink}=p;
  const {wash,glaze,line,dab}=brush(ctx);
  ctx.save();ctx.scale(t.nose,1);
  glaze(-1,238,30,87,light+'95');
  glaze(0,297,59,25,deep+'ca');
  for(const s of [-1,1]){
    ctx.save();ctx.scale(s,1);
    glaze(29,223,19,77,deep+(s>0?'af':'7f'),-.219);
    glaze(39,285,23,23,shade+'c5');
    wash('M12 302 Q26 282 44 292 Q39 298 12 302',ink+'d6');
    line('M42 269 Q58 293 40 296',deep+'7f',3);
    glaze(34,279,17,11,light+'ba');
    ctx.restore();
  }
  glaze(-5,266,25,16,light+'ea');
  dab(-6,264,8,3,light+'b5');
  line('M-16 304 Q-7 313 13 304',shade+'d7',4);
  glaze(0,332,13,22,deep+'86');
  line('M-15 321 L-20 346',light+'8b',5);
  ctx.restore();
}

export function paintPortrait(ctx,size,skin,a,game=false){
  const t=portraitTraits(a),marks=new Set(a.features?.marks);
  const seed=stream(a.seed??253),{dab,line,wash,glaze}=brush(ctx);
  const shade=dye(skin,'#54172a',.51),deep=dye(skin,'#230f29',.7);
  const light=dye(skin,'#fff1c8',.59),ink=dye(skin,'#0a0817',.948);
  const hair=a.hairColor??({grey:'#888186',auburn:'#883c22',blond:'#b1834a'})[a.hair]??'#382438';
  const brow=dye(hair,ink,.55);
  const p={t,skin,shade,deep,ink,light,brow,marks,seed,game,expression:a.expression};
  ctx.save();ctx.scale(size/512,size/512);ctx.translate(256,0);
  ctx.fillStyle=skin;ctx.fillRect(-256,0,512,512);
  const under=ctx.createRadialGradient(-13,201,14,0,213,316);
  under.addColorStop(0,light+'70');under.addColorStop(.52,skin+'35');
  under.addColorStop(1,deep+'c4');
  ctx.fillStyle=under;ctx.fillRect(-256,0,512,512);
  glaze(0,12,271,85,deep+'c4');
  glaze(-36,82,133,61,light+'bb');
  glaze(-6,434,86,33,light+'a5');
  if(marks.has('wrinkles')||t.age>.55)for(let i=0;i<3;i++){
    ctx.save();ctx.translate(0,-i*18);
    line('M-115 79 Q-48 59 20 74 L90 70',shade+'80',3.3);
    line('M-110 83 Q-48 64 20 78',light+'80',3);
    ctx.restore();
  }
  for(const s of [-1,1]){
    ctx.save();ctx.scale(s,1);
    glaze(198,151,72,151,deep+'86',-.2);
    glaze(163,314,66,136,shade+'76',.84);
    glaze(140,253,112,86,marks.has('blush')?'#da453eaa':'#ae414439',-.3);
    glaze(146,233,96,29,light+'a5',-.32);
    glaze(87,324,52,101,light+'85',-.24);
    if(t.age>.25||marks.has('wrinkles')){
      ctx.save();ctx.globalAlpha=marks.has('wrinkles')?.82:t.age*.89;
      if(game) {
        glaze(83,343,15,67,deep+'c5',-.41);
        glaze(91,337,16,61,light+'af',-.42);
        ctx.globalAlpha*=marks.has('wrinkles')?.72:.25;
      }
      line('M54 294 Q110 349 97 387',deep,3.8);
      line('M63 295 Q118 349 102 380',light,4);ctx.restore();
    }
    if(t.freckles||marks.has('freckles'))for(let i=0;i<44;i++)
      dab(21+seed()*171,227+seed()*48,1.3+seed()*2,1.65+seed(),deep+'a9');
    if(marks.has('paint')){
      const pigment=dye(a.accent??'#244670',ink,.26);
      wash('M211 162 L176 208 L101 227 L161 221 L144 299 L201 194Z',pigment+'dd');
      line('M198 210 L179 263',pigment,6);
    }
    ctx.restore();
    paintEye(ctx,p,s);
  }
  if(t.goatee){
    wash('M-100 404 Q-27 452 0 403 Q25 451 102 404 L69 512 H-66Z',brow+'ca');
    for(let i=0;i<110;i++){
      const x=seed()*130-65,y=432+seed()*78;
      line('M'+x+' '+y+'l'+(-x*.08)+' 22',i%3?ink+'92':light+'42',2.8);
    }
  }
  if(t.beard||t.stubble||marks.has('stubble')){
    if(t.beard)wash('M-256 250 Q-191 338 -127 346 L-66 416 L59 416 L129 342 Q166 355 256 248 V512 H-256Z',brow+'ad');
    for(let i=0;i<850;i++){
      const x=seed()*510-255,y=265+seed()*247;
      if(y<429-Math.abs(x)*.63||y<414&&Math.abs(x)<125)continue;
      line('M'+x+' '+y+'l'+(-x*.018)+' '+(4+seed()*(t.beard?20:5)),i%5?brow+'a6':light+'66',t.beard?3.5:2.55);
    }
  }
  nose(ctx,p);
  paintLips(ctx,p);
  if(marks.has('scar')){
    line('M-176 32 L-141 135 L-135 150 M-122 208 L-111 248 L-90 293',deep+'cb',8);
    line('M-178 31 L-148 131 L-136 161 M-128 200 L-116 246 L-92 292',light+'ce',3.7);
    line('M-143 109 l16 -5 M-127 231 l12 -4',shade,3.6);
  }
  if(marks.has('mole'))dab(108,328,5.4,6,deep);
  ctx.restore();
}

import { isPainted } from '../shared/game-art.js';
import { torsoBands, limbBands } from './garment-bands.js';
import { bindSpeaker } from './conversation.js';
import { dressArt } from './illustration.js';
import { Kit, loft, angles, mid, tint } from './kit.js';
import { makeCap } from './caps.js';
import { workCut, workDetails } from './workwear.js';
import { earrings, epaulet, shoulderBoard } from './finery.js';
import { carried, hood, readingBook } from './realm-details.js';
import { food } from './props.js';
import { armGesture, hasCustomBody, headFactor, bodyFit, torsoSections, shapeJaw, skinColor, packOrigin } from './body-fit.js';
import { hairStyle, headGear } from './body-style.js';
import { handDetails, outerwear, shorts, skirt } from './body-gear.js';
import { restHand, wrapFingers } from './grip.js';
import { portraitHand } from './portrait-hand.js';
import { footwear } from './footwear.js';
import { poseFrame } from './limb-ik.js';
import { contourFace, portraitTraits, refinePortrait } from './portrait-shape.js';
import { panelCoat, tailoredNeck, tailored } from './tailoring.js';
import { stitchedCuff } from './portrait-garb.js';
import { paintCut } from './portrait-hair.js';
import { sculptFace, addEars, addTeeth } from './face-shape.js';
import { rememberPerson } from './living.js';

const hairColors={black:'#241c1c',brown:'#432a20',grey:'#858185',auburn:'#843f26',blond:'#c89b5c'};
const faces=['moustache','smile','freckles','beard','gentle','young'];
const ink='#201d21', cream='#eee3ce';

// Each loop is a horizontal section of the skull, chin to crown. The UV
// landmarks follow the lips, nose and eyes on a six-cell skin atlas. The
// nose is part of the continuous mesh, including its profile and underside.
function head(map,a,idx,hair,skin,shade,trim) {
  const b=new Kit('Cabeza',map);
  const xScale=idx===2?.94:a.build==='stocky'?1.09:1;
  const rows=[
    [0,.038,.045,.043,.985,0],[.016,.063,.071,.025,.902,.002],
    [.043,.076,.085,.011,.758,.006],[.063,.082,.092,.002,.652,.003],
    [.075,.086,.093,.003,.6,.015],[.088,.089,.092,.006,.533,.026],
    [.116,.092,.097,.003,.395,.014],[.131,.091,.092,.003,.297,.009],
    [.152,.092,.101,.002,.167,.003],[.181,.09,.101,-.002,.015,0],
    [.211,.08,.092,-.005,.012,0],[.232,.057,.068,-.006,.011,0],[.244,.03,.034,0,.01,0],
  ];
  const portrait=a.faceArt==='portrait'?portraitTraits(a):null;
  const quality=portrait&&a.detail!==false?(map.detail??0):0;
  const columns=portrait&&a.detail!==false?44+quality*8:a.era==='ps1'?20:32;
  let skull=loft(rows,columns,(p,uv,t,j)=>{
    const u=Math.sin(t);
    const front=Math.abs(t)<Math.PI/2;
    if (front) {
      p[2]+=rows[j][5]*Math.exp(-u*u*33);
      if (j===7) p[2]-=.003*Math.exp(-((Math.abs(u)-.36)**2)*50);
      if (j===6) p[2]+=.004*Math.abs(u);
    }
    if(front)sculptFace(p,u,j,a.noseShape,!!portrait);
    if(portrait)contourFace(p,j,u,front,portrait);
    if(a.faceArt==='cel'){
      // Keep the eye line and hat mounts. Taper only the chin and
      // soften the projection of the nose under the inked highlight.
      if(j<5)p[0]*=.81+.038*j;
      if(front)p[2]-=rows[j][5]*Math.exp(-u*u*33)*.39;
    }
    shapeJaw(p,a.jaw);
    if(portrait&&a.jaw==='narrow'&&j<7)p[0]*=1+.206*Math.max(0,1-p[1]/.119);
    p[0]*=xScale;
    if(portrait){
      // Preserve the eye and lip landmarks while reserving UV space for
      // the temples and ears. Clamping here stretched one texel across
      // the whole cheek in profile, especially on a grey beard.
      const angle=Math.abs(t),start=.613;
      const edge=Math.sin(start)*.644;
      const ratio=Math.max(0,angle-start)/(Math.PI-start);
      const side=edge+(.493-edge)*(1-(1-ratio)**2.4);
      uv[0]=.5+Math.sign(t)*(angle<=start?Math.abs(u)*.644:side);
    }else uv[0]=Math.max(.012,Math.min(.988,.5+(front?u:Math.sign(t))*.644));
    uv[1]=1-rows[j][4];
  },quality*.25);
  // Spend extra samples on the painted features rather than on the back of
  // the head. All resolutions fit the editor's 4096-vertex custom mesh cap.
  const lip=mid(skull.vertices[2*(columns+1)+columns/2],skull.vertices[3*(columns+1)+columns/2],.32);
  if (quality) skull=refinePortrait(skull,columns,quality*2,portrait);
  b.custom('Rostro',[0,0,0],skull,a.faceArt||a.skin||a.skinColor?skin:'#ffffff',['face'+idx,1,1,a]);
  addEars(b,a.ears,skin,xScale,!!portrait&&map.era==='ps2');
  if(a.gear?.includes('earrings'))earrings(b,a,xScale,trim);
  addTeeth(b,a.teeth,xScale);
  const cap=loft([[0,.096,.109,-.006],[.033,.099,.108,-.009],[.061,.088,.098,-.01],
    [.082,.062,.073,-.006],[.096,.021,.029,0]],16+quality*8,(p,uv,t,j)=>{
    const front=Math.cos(t);
    if (!j) p[1]-=front<0?.069-front*.067:.062*(1-front)+.008*Math.sin(5*t);
    p[0]*=xScale;
    if (quality && a.cut!=='buzz') {
      // Swirl the parting over the head. Keep the centre under a circlet.
      uv[0] += .084*Math.sin(t+.72)*j/4;
      if(j===0)p[1]+=.004*Math.cos(9*t)+.002*Math.sin(16*t);
    }
    if(a.cut==='buzz'&&j>0)p[1]*=.779;
  });
  if(a.hat==='hood'){
    hood(b,xScale,shade,trim);
  }
  if(portrait||a.hat!=='hood')b.custom('Cabello',[0,.18,0],cap,hair,portrait?'tress':'wool');
  if (a.hat==='ushanka') {
    const fur='#543630';
    b.shape('Ushanka',[0,0,0],[[.169,.108,.122],[.196,.128,.145],[.263,.121,.133],[.288,.097,.115]],fur,'wool');
    b.ball('Visera de piel',[0,.213,.088],[.125,.055,.058],fur,'wool');
    for (const s of [-1,1]) b.ball('Orejeras',[s*.106,.199,-.026],[.036,.068,.096],tint(fur,.76),'wool',[.16,0,0]);
  } else if(['cap','peaked','flat'].includes(a.hat)){
    makeCap(b,a,xScale,shade,trim);
  } else if (a.hat==='beanie') {
    const c=shade;
    b.shape('Gorro',[0,0,0],[[.164,.106,.12],[.222,.116,.122],[.273,.092,.1,-.01],[.303,.042,.063,-.02]],c,'wool');
    b.cylinder('Dobladillo',[0,.188,0],.115,.112,.046,tint(c,1.28),'wool',null,16).scale=[1,1,1.12];
  } else if (a.hat==='scarf') {
    b.ball('Pañuelo',[0,.148,-.079],[.135,.145,.093],shade,'wool');
    for (const s of [-1,1]) b.ball('Pliegue',[s*.091,.137,-.011],[.041,.146,.094],shade,'wool',[.18,0,s*.14]);
    b.ball('Nudo',[0,.006,.077],[.066,.037,.045],shade,'wool');
  }
  if(portrait)paintCut(b,a,hair,xScale);
  else if(a.hat!=='hood')hairStyle(b,a,idx,hair,xScale);
  headGear(b,a,xScale,shade);
  if(a.speaking){
    // Position the inside of the mouth at the painted lip landmark of
    // this particular face, including any jaw or cheek sculpt.
    const width=.023*(a.visage?.lips??1);
    b.custom('Habla',[0,lip[1]-.001,lip[2]+.001],loft([
      [-.012,width*.33,.002],[-.009,width*.88,.004],
      [0,width,.005],[.005,width*.75,.004],[.006,width*.3,.001],
    ],10),'#391b22');
  }
  const group=b.build([0,0,0],a.look??0);
  if(a.speaking)group.children.at(-1).scale.y=.035;
  if(portrait&&map.era!=='ps1'){
    // Keep the hard facets on the hair and ornaments. The face is a
    // continuous indexed surface with UVs pinned to its painted landmarks.
    const face=group.children[0].children[0];
    face.material.flatShading=false;
  }
  return group;
}

function limb(k,name,a,b,start,end,color,surface='wool') {
  const d=Math.hypot(...b.map((v,i)=>v-a[i]));
  const rows=[[-.5*d-start*.3,start*.8],[-.47*d,start],[0,(start+end)*.535],[d*.36,end*1.08],[.5*d,end],[d*.5+end*.22,end*.79]];
  k.shape(name,mid(a,b),rows.map(([y,r])=>[y,r,r*.98]),color,surface,angles(a,b),9);
}

const poses={
  read:[[.301,1.061,.088],[.166,1.15,.366]],
  offer:[[.335,1.062,.062],[.454,1.13,.296]],
  toast:[[.33,1.127,.16],[.23,1.39,.4]],
  push:[[.3,1.18,.29],[.205,1.1,.56]],
  eat:[[.377,1.18,.225],[.143,1.416,.242]],
  sit:[[.31,1.025,.105],[.2,1.004,.382]],
  carry:[[.34,1.06,.02],[.181,1.04,.322]],
  sweep:[[.31,1.114,.075],[.13,1.08,.31]],
  skate:[[.358,1.056,.129],[.205,.89,.38]],
  stand:[[.313,1.075,.008],[.322,.785,.069]],
};
function reading(a){
  return (a.prop==='tome'||a.pose==='read'&&!a.prop)&&['stand','read','sit'].includes(a.pose??'stand')&&
    (!a.gesture||isPainted(a.world?.art)&&a.gesture==='reach')&&!a.attach&&!a.goals?.leftHand&&!a.goals?.rightHand;
}
function body(k,a,shade,trim,skin,anchors,legs,contacts,arms) {
  const {outfit,pose='stand',pants='#393443'}=a;
  const fit=bodyFit(a);
  const {seated,shoulders:broad,hips,depth:f,length,thickness:r}=fit;
  const frame=poseFrame(a,fit);
  const {low,stride}=frame;
  const report=({key,gap})=>{
    if(key && a.goals?.[key])contacts.push({limb:key,gap:+(gap*(a.scale??1)).toFixed(5)});
  };
  const track=outfit==='tracksuit'||outfit==='hockey';
  const cut=workCut(a);
  const coat=outfit==='overcoat';
  const leather=outfit==='leather';
  const knit=outfit==='knit'&&!a.color&&!a.fabric;
  const cloth=leather?'leather':knit?'knit':'wool';
  const dye=leather?tint(shade,3.8):knit?'#ffffff':shade;
  const chest=(y,x,d,span=broad)=>[y,x*span,d*f];
  const tailoredCloth=tailored(a);
  const torso=torsoSections(fit,coat&&!tailoredCloth);
  const hem=torso[0][0];
  const uniform={cut,shade,trim,plain:!!a.fabric};
  const sleeve=cut==='overalls'&&!a.fabric?'#a1afbc':dye;
  const skinMap=cut?[cloth,2,1,{work:uniform,finish:a.fabric}]:a.fabric?[cloth,1,1,{finish:a.fabric}]:cloth;
  k.shape('Cuerpo',[0,0,0],torso,sleeve,skinMap,null,16);
  torsoBands(k,torso,a.bands,trim);
  if(isPainted(a.world?.art)||hasCustomBody(a)){
    const neck=a.frame==='broad'||a.build==='stocky'?1.16:1;
    k.shape('Cuello',[0,0,0],[[1.39,.113,.11],[1.466,.067*neck,.073,-.006],
      [1.525,.052*neck,.056,-.011],[1.58,.058*neck,.058,-.014]],skin,'nape',null,16);
  }else k.cylinder('Cuello',[0,1.485,-.006],.075,.092,.17,skin);
  if(leather||outfit==='suit'){
    k.shape('Jersey',[0,0,0],[[.879,.132,.022,.149*f],[1.13,.14,.026,.148*f],
      [1.32,.134,.028,.141*f],[1.447,.101,.033,.119*f]],cream,a.fabric?['wool',1,1,{finish:a.fabric}]:leather?'knit':'wool');
    for(const s of [-1,1]){
      k.rod('Solapa',[s*.115,.893,.141*f],[s*.14,1.402,.128*f],.026,dye,cloth,.039);
      k.rod('Cuello vuelto',[s*.09,1.484,.072*f],[s*.195,1.345,.116*f],.068,leather?'#fff5de':shade,leather?'fur':'wool',.04);
      k.rod('Bolsillo',[s*.165,1.059,.13*f],[s*.209*broad,.98,.109*f],.014,ink);
    }
    if (!leather&&!a.fabric) k.rod('Corbata',[0,1.095,.177*f],[0,1.443,.159*f],.034,trim,null,.018);
  } else if (coat&&tailoredCloth) {
    tailoredNeck(k,a,fit,shade,trim);
  } else if (coat) {
    k.cylinder('Bufanda',[0,1.469,.01],.135,.166,.106,trim,'wool',null,12);
    k.box('Bufanda caída',[-.072,1.299,.173*f],[.108,.33,.041],trim,'wool',[.02,0,-.12]);
    for (let i=0;i<5;i++)k.ball('Botón',[.023,1.3-i*.129,.166*f],[.018,.018,.012],ink);
  } else if(cut){
    workDetails(k,a,cut,torso,shade,trim);
  } else if (track) {
    // Keep the print legible. The sleeve piping and collar still identify
    // the jacket, even without the stripes running across the artwork.
    const stripes=a.fabric?[]:['#efe3cf',trim];
    for(const s of [-1,1]) {
      stripes.forEach((c,i)=>{
        const h=1.169-i*.079;
        k.rod('Franja',[0,h,.151*f],[s*.127*broad,h+.053,.129*f],.036,c,'wool');
        k.rod('Franja',[s*.127*broad,h+.053,.129*f],[s*.224*broad,h+.11,.068*f],.036,c,'wool');
      });
      k.rod('Cuello alto',[s*.092,1.482,.032],[s*.113,1.39,.124*f],.053,shade,'wool',.042);
      k.rod('Bolsillo',[s*.124*broad,.909,.144*f],[s*.18*broad,1.048,.106*f],.01,tint(shade,.37));
    }
    if(!a.fabric){
      k.rod('Cremallera',[0,.86,.166*f],[0,1.18,.184*f],.008,ink);
      k.rod('Cremallera',[0,1.18,.184*f],[0,1.435,.146*f],.008,ink);
      k.box('Tirador',[0,1.346,.176*f],[.017,.043,.014],'#ccc8b7');
    }
  } else if(outfit==='knit'&&!knit){
    k.cylinder('Cuello de punto',[0,1.467,0],.106,.151,.078,trim,'wool',null,14);
    k.shape('Canalé',[0,0,0],[chest(hem-.012,.216,.159,hips),chest(hem+.046,.241,.168,hips)],trim,'wool');
  }
  if(tailoredCloth)panelCoat(k,a,fit,frame,shade,trim);
  outerwear(k,a,fit,shade,trim);
  anchors.back=[0,1.205,-.16*f];
  anchors.chest=[0,1.252,.17*f];
  anchors.waist=[0,1.015,.169*f];
  anchors.pack=packOrigin(fit);
  const openBook=reading(a);
  const prop=a.prop??({read:'tome',sweep:'broom',skate:a.shoes==='rollers'?'none':'stick',carry:'bag',eat:'fries',toast:'glass'}[pose]??'none');
  const legStart=k.parts.length;
  if(a.bottom==='skirt')skirt(k,fit,pants,stride);
  for(const s of [-1,1]){
    const first=s<0?legStart:k.parts.length;
    const leg=frame.legJoints(s);
    report(leg);
    const {hip,knee,foot}=leg;
    if(a.bottom==='shorts')shorts(k,hip,knee,foot,pants,skin,limb,r);
    else if(a.bottom==='skirt'){
      const hosiery=tint(pants,.46);
      limb(k,'Medias',hip,knee,.089*r,.066*r,hosiery);
      limb(k,'Medias',knee,foot,.072*r,.054*r,hosiery);
    }else{
      limb(k,'Muslo',hip,knee,.119*r,.092*r,pants);
      limb(k,'Pantalón',knee,foot,.097*r,.081*r,pants);
      limbBands(k,a,'legs',knee,foot,r,trim);
    }
    const boot=isPainted(a.world?.art)&&outfit==='tunic'&&!a.shoes;
    footwear(k,boot?{...a,shoes:'boots'}:a,foot,s,ink,trim);
    for(let i=first;i<k.parts.length;i++)legs.add(i);
    const start=k.parts.length;
    const shoulder=[s*.228*broad,1.357,0];
    anchors[s<0?'rightShoulder':'leftShoulder']=shoulder;
    const extended=prop!=='none'&&s===-1;
    const freeHand=pose==='push'&&a.goals?.[s<0?'leftHand':'rightHand']&&!a.goals?.[s<0?'rightHand':'leftHand'];
    const relaxed=pose==='carry'&&a.world&&a.snap!==false&&!extended&&['bag','case'].includes(prop);
    const stance=openBook?'read':pose==='walk'||freeHand||relaxed?'stand':(pose==='eat'||pose==='toast')&&!extended ? (seated?'sit':'stand')
      :extended&&pose==='stand'?'toast':pose;
    const targeted=a.goals?.[s<0?'rightHand':'leftHand'];
    const gesture=targeted||openBook?null:armGesture(a,s,extended);
    let [elbow,wrist]=(gesture??poses[stance]??poses.stand).map(([x,y,z])=>[x*s*broad,y,z]);
    const talking=!!arms&&!targeted&&!extended&&!gesture&&['stand','offer'].includes(stance);
    const near=talking&&s===-(Math.sign(a.look)||1);
    if(talking){
      // A participant turns one palm towards their partner. The resting
      // wrist stays out of the torso even with broad shoulders.
      elbow=[s*.318*broad,1.072,near?.065:-.006];
      wrist=near?[s*.212*broad,1.132,.324]:[s*.311*broad,.818,.115];
    }
    if(pose==='walk'&&!gesture) {elbow[2]-=s*.13;wrist[2]-=s*.217;wrist[1]+=.051;}
    if(pose==='sweep'||pose==='skate'){
      wrist[0]=s*.09;wrist[1]=s>0?1.26:1;wrist[2]=s>0?.227:.355;
    }
    const arm=frame.armJoints(s,shoulder,elbow,wrist,a.grips?.[s<0?'rightHand':'leftHand']);
    report(arm);
    ({elbow,wrist}=arm);
    const short=a.sleeves==='short',rolled=a.sleeves==='rolled';
    const cuff=short?mid(shoulder,elbow,.615):elbow;
    const armCloth=cut==='jacket'?['wool',2,1,{work:{part:'sleeve',trim}}]:cloth;
    limb(k,'Manga',shoulder,cuff,.113*r,(short?.095:.087)*r,sleeve,armCloth);
    k.ball('Hombro',shoulder,[.113*r,.104*r,.116*r],sleeve,cloth);
    if(a.gear?.includes('epaulets')){
      if(!a.world?.theme&&(a.speaking||a.bands||a.anatomy||a.attach?.some(pin=>pin.fit)))
        shoulderBoard(k,shoulder,s,r,shade,trim);
      else epaulet(k,shoulder,s,elbow,r,shade,trim);
    }
    let lower=k.parts.length;
    if(short||rolled){
      if(short)limb(k,'Brazo',mid(shoulder,elbow,.53),elbow,.078*r,.068*r,skin,'skin');
      lower=k.parts.length;
      limb(k,'Antebrazo',elbow,wrist,.075*r,.043*r,skin,'skin');
      const a0=mid(shoulder,cuff,short?.816:.796);
      const a1=mid(shoulder,cuff,1.025);
      k.rod('Vuelta',a0,a1,.107*r,tint(sleeve,1.32),cloth,.098*r);
      if(rolled&&a.detail!==false)k.rod('Pliegue del puño',a0,mid(a0,a1,.29),.109*r,tint(sleeve,.77),cloth,.108*r);
    }else{
      limb(k,'Antebrazo',elbow,wrist,.091*r,.068*r,sleeve,cloth);
      limbBands(k,a,'sleeves',elbow,wrist,r,trim);
      k.rod('Puño',mid(elbow,wrist,.83),wrist,.071*r,tint(shade,.78),'wool',.07*r);
    }
    if(isPainted(a.world?.art)&&outfit==='tunic'&&!short&&!rolled&&a.detail!==false)stitchedCuff(k,elbow,wrist,r,trim);
    if(track){
      k.rod('Banda',mid(shoulder,cuff,.35),mid(shoulder,cuff,.58),.114*r,trim,'wool',.107*r);
      k.rod('Vivo',mid(shoulder,cuff,.25),mid(shoulder,cuff,.343),.116*r,cream,'wool',.114*r);
      if(!rolled&&!short&&!gesture)for(const z of [-.018,.018]){
        const edge=(p,offset)=>[p[0]+s*offset*r,p[1],p[2]+z];
        k.rod('Ribete',edge(shoulder,.093),edge(elbow,.09),.008,cream);
        k.rod('Ribete',edge(elbow,.09),edge(wrist,.06),.008,cream);
      }
    }
    const hand=mid(elbow,wrist,1.17);
    const grip=arm.gap<(arm.handle ? .0001 : .012)&&a.grips?.[arm.key];
    anchors[s===-1?'hand':'other']=grip&&arm.handle?arm.handle.center:hand;
    const gloves=a.gear?.includes('gloves');
    if(gloves&&a.detail!==false){
      const size=((short||rolled)?.055:.074)*r;
      k.rod('Puño del guante',mid(elbow,wrist,.85),mid(wrist,hand,.47),size,
        tint(shade,.53),'leather',.048,9);
      k.rod('Costura del guante',mid(elbow,wrist,.845),mid(elbow,wrist,.89),
        size+.002,tint(shade,.93),'leather',size+.001,9);
    }
    const rest=arm.gap<.002&&!extended&&!a.attach?.some(pin=>pin.slot===(s<0?'hand':'other'))&&a.rests?.[arm.key];
    const handColor=gloves?tint(shade,.61):skin;
    if(grip)wrapFingers(k,hand,wrist,grip,s,handColor,arm.handle);
    else if(rest)restHand(k,hand,wrist,rest,s,handColor);
    else if((isPainted(a.world?.art)||hasCustomBody(a))&&a.detail!==false){
      const shape=talking?(near?'offer':null):openBook?'offer':gesture?a.gesture:pose==='offer'&&!extended?'offer':null;
      const holding=a.attach?.some(pin=>pin.slot===(s<0?'hand':'other'));
      portraitHand(k,hand,wrist,s,holding?null:shape,!openBook&&(holding||extended||pose==='sweep'||pose==='skate'),handColor,gloves);
    }
    else if(openBook)handDetails(k,{...a,pose:'offer'},hand,s,'offer',skin,shade);
    else handDetails(k,freeHand||talking&&!near?{...a,pose:'stand'}:a,hand,s,
      talking?(near?'offer':null):gesture?a.gesture:pose==='offer'&&!extended?'offer':null,skin,shade);
    if(extended){
      const [x,y,z]=hand;
      if(openBook){
        readingBook(k,hand);
      }else if(['vial','tome','lantern','flower'].includes(prop)){
        carried(k,prop,hand);
      }else if(prop==='stick'||prop==='broom'){
        const bottom=[-.735,.073-low,.85];
        k.rod('Mango',bottom,[.243,1.47,.112],.019,'#976032');
        k.box('Pala',bottom,prop==='stick'?[.39,.094,.056]:[.318,.16,.12],prop==='stick'?ink:'#bf8f4c');
      }else if(prop==='bag'||prop==='case'){
        for(const dx of [-.077,.077]) k.rod('Asa',[x,y,z],[x+dx,y-.145,z],.011,ink);
        const paper=prop==='bag';
        k.box('Bolsa',[x,y-.278,z],[.291,.29,.118],paper?'#e7d4be':'#302626',paper?'wool':'leather');
        if(a.world && a.detail!==false) {
          const trim=paper?'#a16a48':'#b4915d';
          k.box('Vivo del asa',[x,y-.149,z],[.296,.027,.123],trim);
          if(paper) {
            k.box('Etiqueta',[x,y-.283,z+.061],[.153,.103,.007],shade,'shop-panel');
            k.box('Doblez',[x,y-.4,z],[.293,.015,.122],trim);
          }else{
            for(const s of [-1,1])k.box('Cierre',[x+s*.094,y-.208,z+.06],[.031,.055,.013],trim,'metal');
          }
        }
      }else if(prop==='fries') k.rod('Patata',[x,y,z],[x+.148,y+.049,z-.096],.012,'#ffc252');
      else if(prop==='tape') k.box('Cinta',[x,y+.07,z+.036],[.128,.19,.031],'#404065','text:VIDEO',[.1,0,-.2]);
      else food(k,prop,[x+.051,y+.01,z+.022]);
    }
    arms?.push({side:s,start,lower,end:k.parts.length,shoulder,elbow,
      locked:openBook||pose==='sweep'||pose==='push'||pose==='skate'||a.gesture==='hip'||track||short||rolled});
  }
  return frame;
}

// Sample the same geometry recipe for motion without allocating meshes,
// canvas maps or face textures. The animation uses the existing pivots.
class PoseKit extends Kit {
  shape(name,position,rows,color,surface,rotation){
    return this.add(name,'custom',null,position,color,null,rotation);
  }
}
export function sampleBody(a){
  const k=new PoseKit('',Object.assign(()=>null,{era:a.era,world:a.world}));
  const anchors={},legs=new Set(),contacts=[];
  const frame=body(k,a,'#555555','#efefef','#bb8866',anchors,legs,contacts);
  return {parts:k.parts,frame,anchors,legs,contacts};
}

export function makeActor(map,options,attach,contacts=[]) {
  const a={face:'smile',outfit:'tracksuit',world:map.world,era:map.era,...options};
  dressArt(a,map.world);
  // The drawn faces ask for a larger head, and that choice comes first.
  a.headScale=headFactor(a);
  if(a.faceArt==='atlas')delete a.faceArt;
  const idx=a.face==='custom'?1:faces.indexOf(a.face);
  const skin=skinColor(idx,a.skin,a.skinColor), hair=a.hairColor??hairColors[a.hair??(idx===3?'grey':'brown')];
  const shade=a.color??({leather:'#57352b',work:'#ea5327',overalls:'#435e87',jacket:'#28664c',coverall:'#765137',overcoat:'#6f3a43'}[a.outfit]??'#29264c');
  const trim=a.accent??(a.outfit==='overcoat'?'#e2bc8c':workCut(a)?'#ddbd76':'#bd2448');
  const k=new Kit(a.name??'Personaje · '+a.face,map);
  const anchors={},legs=new Set();
  const arms=a.speaking?[]:null;
  const frame=body(k,a,shade,trim,skin,anchors,legs,contacts,arms);
  const actor=k.build([a.x??0,a.y??0,a.z??0],a.yaw??0,a.scale??1);
  actor.children.forEach((pivot,i)=>{
    if(legs.has(i))pivot.position.y+=frame.low;
    else frame.poseUpper(pivot);
  });
  const skull=head(map,a,idx,hair,skin,a.hat==='scarf'?trim:tint(shade,.72),trim);
  skull.position.set(0,1.507,.008);
  skull.scale.setScalar(a.headScale??1);
  const tilt=a.nod!=null?a.nod*Math.PI/180:reading(a)?.466:a.expression==='focused'?.18:
    a.expression==='tired'?.117:a.expression==='sad'?.08:0;
  const roll=({offer:-.11,walk:.035,eat:.05,skate:-.06})[a.pose]??0;
  // Pivot around the back of the jaw. Nodding lifts the jaw pivot just
  // enough to keep the chin above a collar when the neck tilts forward.
  if(a.faceArt&&tilt>0){
    skull.position.y+=.072*Math.sin(tilt);
    skull.position.z+=.029*Math.sin(tilt);
  }
  skull.rotation.set(tilt,skull.rotation.y,roll);
  frame.poseUpper(skull);
  actor.add(skull);
  if(attach){
    for(const slot of Object.keys(anchors))anchors[slot]=frame.upperPoint(anchors[slot]);
    const crown=skull.position.clone().set(0,.244*skull.scale.y,0).applyQuaternion(skull.quaternion).add(skull.position);
    anchors.head=crown.toArray();
    attach(actor,anchors,slot=>slot==='head'?skull.quaternion:frame.bend);
  }
  rememberPerson(actor,a,skull,sampleBody);
  if(arms)bindSpeaker(actor,skull,skull.children.at(-1),arms,frame,a.attach??[]);
  return actor;
}

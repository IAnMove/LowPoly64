import { isGameArt } from '../shared/game-art.js';

// Color ramps and marks for compact, indexed object textures. All patterns
// live on the model. There is no camera dependency or random session state.
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const hex=rgb=>'#'+rgb.map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,'0')).join('');
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const luma=([r,g,b])=>.27*r+.63*g+.1*b;
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const rules=[
  ['light',/\b(glint|spark|shine|led|bulb|glow|neon|lampglass|light|headlight|taillight|headlamp|beacon|faro|piloto|foco|brillo|luz|bombilla)s?\b/],
  ['plain',/\b(mouth|smile|lips?|brows?|lashes|lid|whisker|seam|thread|boca|sonrisa|ceja|costura)s?\b/],
  ['eye',/\b(eye|iris|pupil|ojo|pupila)s?\b/],
  ['glass',/\b(lens|glass|window|pane|screen|visor|glazing|optic|windscreen|windshield|sideglass|gem|crystal|vial|goggle|bottle|lente|ventana|pantalla|vidrio|cristal|gema|parabrisas)s?\b/],
  ['leaf',/\b(petal|plant|flower|leaf|leaves|stalk|stem|sprout|foliage|flor|hoja|petalo|tallo)s?\b/],
  ['leather',/\b(satchel|strap|bag|boot|shoe|belt|pouch|saddle|leather|pack|backpack|suitcase|wallet|sole|lapel|correa|bols[oa]|bota|zapato|mochila|cuero|cinturon|morral|maleta)s?\b/],
  ['rubber',/\b(tyre|tire|wheel|rueda|rubber|tread|gasket|grip|goma|neumatico)s?\b/],
  ['fur',/\b(hair|fringe|locks?|bangs?|pelo|mechon|flequillo|coleta)s?\b/],
  ['cloth',/\b(coat|jacket|clothes|overalls|bib|shirt|sleeve|hat|trousers|skirt|cloak|poncho|cape|tunic|towel|dress|apron|cap|hood|scarf|scarfband|wool|cuff|cloth|brim|pants|suit|torso|sock|fabric|cotton|canvas|ribbon|flag|denim|camisa|ropa|abrigo|bufanda|manga|chaqueta|gorro|peto|tela|lana|falda)s?\b/],
  ['fur',/\b(fur|mane|bushy|hair|tuft|tail|feather|wing|beard|mustache|moustache|braid|cola|pelo|melena|pluma|ala|barba|bigote)s?\b/],
  ['paper',/\b(photo|paper|print|letter|envelope|page|map|book|card|poster|ticket|label|foto|papel|carta|sobre|libro|etiqueta)s?\b/],
  ['wood',/\b(wood|timber|plank|desk|crate|bench|slat|board|bark|trunk|branch|hutch|pine|oak|barrel|madera|tronco|rama|mesa|tabla|caja|banco)s?\b/],
  ['stone',/\b(stone|rock|slab|brick|concrete|plinth|marble|roof|wall|ground|road|path|piedra|ladrillo|pared|suelo|tejado)s?\b/],
  ['metal',/\b(iron|metal|rim|chrome|steel|brass|gold|copper|capstan|hinge|gear|bolt|hub|bumper|fender|parachoques|tapacubos|axle|rail|trim|rod|shaft|buckle|clasp|rivet|knob|pin|pipe|joint|brace|bar|frame|chain|tube|ring|pedal|screw|spring|lever|ant|button|switch|aro|hierro|oro|cobre|metalico|bisagra|tornillo|hebilla|palanca|tubo|remache)s?\b/],
];
const words=s=>s.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_\d-]+/g,' ').toLowerCase().trim();
export function characterTraits(pieces) {
  const names=words(pieces.map(p=>p.name).join(' '));
  const figure=/\b(head|muzzle|snout|pupil|faceplate|cheek|cabeza|hocico|mejilla|legs?|hands?)s?\b/.test(names);
  return {figure,furry:figure && /\b(muzzle|snout|paw|fur|tail|wing|beak|whisker|pata|hocico|cola)s?\b/.test(names)};
}

export function paintClass(piece,traits) {
  const {name,surfaceHint,geometry}=piece;
  const tokens=words(name);
  if (surfaceHint) return surfaceHint;
  if (/\b(rim|ring|frame|marco|aro)\b/.test(tokens) && /\b(lens|glass|window|screen|visor|lente|ventana)\b/.test(tokens)) return 'metal';
  for (const [kind,match] of rules) if (match.test(tokens)) return kind;
  if (traits.figure && /\b(arm|hand|leg|paw|foot|feet|finger|nose|cheek|muzzle|ear|head|face|snout|chin|belly|neck|body|mask|nariz|mano|oreja|cuerpo|cabeza|brazo|cara)s?\b/.test(tokens))
    return traits.furry ? 'fur' : 'skin';
  return ['cylinder','torus'].includes(geometry.type)?'metal':'paint';
}

// Each swatch is built from the authored sRGB hue. The intentionally uneven
// steps reserve more values for diffuse midtones than for glints.
export function pigment(color,finish,kind,explicit=false) {
  const original=rgb(color),y=luma(original);
  const old=finish==='worn',story=finish==='story';
  const base=finish==='plain' || kind==='plain' ? original : mix(original,old?[y*.8+13,y*.87+11,y*.75+10]:[y,y,y],old ? .42 : story ? -.13 : .055);
  const painted=finish==='ps2' || isGameArt(finish);
  const ink=mix(base,painted?(kind==='skin'?[76,30,39]:[32,23,50]):kind==='skin'?[96,45,58]:story?[57,27,84]:old?[23,36,39]:[21,23,49],story ? .87 : .8);
  const shadow=mix(base,ink,story ? .74 : old ? .65 : .55);
  const light=story?[255,224,145]:painted?[255,231,186]:old?[229,202,166]:[255,239,210];
  const white=kind==='glass' || kind==='metal' ? [205,235,255] : light;
  const natural=['skin','fur','cloth','leather'].includes(kind);
  const hi=mix(base,white,painted?(natural?.36:.52):natural ? .41 : .61);
  const dark=mix(ink,[5,6,17],.42);
  const ramp=[dark,mix(dark,shadow,.54),shadow,mix(shadow,base,.26),mix(shadow,base,.5),
    mix(shadow,base,.72),mix(shadow,base,.9),base,mix(base,hi,.19),mix(base,hi,.38),
    mix(base,hi,.63),hi,mix(hi,white,.6),[255,252,238],
    mix(base,old?[171,92,42]:[255,203,103],story ? .88 : .7),
    mix(ink,old?[62,121,110]:[87,143,201],story ? .61 : .37)];
  if(finish==='n64'){
    for(let i=0;i<16;i++){
      const c=ramp[i],l=luma(c);
      ramp[i]=c.map((v,j)=>8*Math.round((l+1.12*(v-l)+[8,10,15][j]*(1-l/255))/8));
    }
  }else if(finish==='dreamcast'){
    for(let i=0;i<7;i++)ramp[i]=mix(ramp[i],[23,49,102],.22*(1-i/7));
    for(let i=8;i<14;i++)ramp[i]=mix(ramp[i],[255,245,219],(i-7)*.055);
  }else if (finish==='ps2plus') {
    // Deeper violet folds and warm rim light keep saturated shapes legible.
    for(let i=0;i<7;i++) ramp[i]=mix(ramp[i],[20,12,44],.31*(1-i/7));
    for(let i=8;i<13;i++) ramp[i]=mix(ramp[i],[255,227,161],(i-7)*.043);
  } else if (finish==='ps3') {
    // Preserve the albedo of the base paint. Most highlights are dynamic.
    for(let i=0;i<7;i++) ramp[i]=mix(ramp[i],base.map(v=>.18*v),.55*(1-i/7));
    for(let i=8;i<13;i++) ramp[i]=mix(ramp[i],base,kind==='metal'?.44:.26);
  }
  if(explicit&&finish!=='plain'&&kind!=='plain'){
    // Keep detail in near-white ceramic, paper and luminous colours under
    // the studio lights. Scale all channels together to preserve the hue.
    for(const swatch of ramp){
      const peak=Math.max(...swatch);
      if(peak<=166)continue;
      const ratio=(166+(peak-166)*(kind==='light'?.76:.53))/peak;
      for(let j=0;j<3;j++)swatch[j]*=ratio;
    }
  }
  return ramp.map(hex);
}

// Interpolate the existing ink stops on a finer scale for smooth shadows.
// 255 stays reserved for an empty texel during rasterization.
export function finePigment(tones,steps=16) {
  const values=tones.map(rgb);
  return Array.from({length:15*steps+1},(_,i)=>{
    const a=Math.floor(i/steps);
    return hex(mix(values[a],values[Math.min(15,a+1)],(i%steps)/steps));
  });
}

function noise(x,y,z) {
  let key=(Math.imul(Math.floor(x),73856093)^Math.imul(Math.floor(y),19349663)^Math.imul(z,83492791))|0;
  key=Math.imul(key^(key>>>16),0x7feb352d);
  return ((key^(key>>>15))>>>0)/4294967296;
}

function wash(x,y,seed) {
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
  const a=u*u*(3-2*u),b=v*v*(3-2*v);
  return ((1-a)*noise(i,j,seed)+a*noise(i+1,j,seed))*(1-b)+
    ((1-a)*noise(i,j+1,seed)+a*noise(i+1,j+1,seed))*b-.5;
}

export function brush({color,finish,kind,seed,name,rounded,segments,glint,size,explicit=false}) {
  const old=finish==='worn',story=finish==='story';
  const gleam=kind==='metal' || kind==='glass';
  const natural=kind==='skin'||kind==='fur'||kind==='leaf';
  const tokens=words(name);
  const pouch=kind==='leather' && /\b(satchel|pouch|bag|wallet|backpack|morral|bolso|bolsa|mochila)s?\b/.test(tokens)
    && !/\b(strap|belt|buckle|clasp|flap|zip|seam|correa|hebilla|cierre)\b/.test(tokens);
  const letter=kind==='paper' && /\b(envelope|sobre)s?\b/.test(tokens);
  const hand=kind==='skin' && segments==='sphere' && /\b(hand|mano|fist|puno)s?\b/.test(tokens);
  const locks=kind==='fur' && /\b(hair|fringe|locks?|bangs?|pelo|mechon|flequillo|coleta)s?\b/.test(tokens);
  const isBoot=kind==='leather' && /\b(boot|shoe|bota|zapato)s?\b/.test(tokens);
  const bright=luma(rgb(color))>160;
  const disc=segments==='cylinder';
  const button=disc && /\b(btn|button|keycap|boton|pulsador)s?\b/i.test(tokens);
  const hub=disc && /\b(hub|hubcap|tapacubos|llanta)s?\b/.test(tokens);
  const pane=segments==='box' && /\b(windows?|windshield|windscreen|sideglass|pane|glass|ventanas?|parabrisas|cristal)\b/.test(tokens);
  const band=segments==='band';
  const cloth=kind==='cloth',leather=kind==='leather';
  const painted=finish==='ps2' || isGameArt(finish);
  const game=isGameArt(finish),physical=finish==='ps3';
  const chips=old ? 1 : story||painted ? .1 : .35;
  const patina=old ? 1.48 : story ? .38 : painted ? .57 : .78;
  return function dab(a,b,c,nx,ny,nz,face,contact,px,py) {
    // a,b,c in -1..1 object space. Faces share a common grain direction
    // around the sides while end caps have their own planar brushwork.
    const cap=face===2 || face===3;
    const u=(face<2?c:a)*.5+.5, v=(cap?c:b)*.5+.5;
    const line=noise(u*41,v*38,seed)-.5;
    const broad=wash((u+line*.014)*7,v*6,seed+7);
    const grain=noise(px,py,seed+13)-.5;
    const dot=nx*-.43+ny*.68+nz*.5;
    const rim=Math.max(0,nx*.8+ny*.41-nz*.6);
    const edge=rounded && !cap?Math.min(v,1-v):Math.min(u,1-u,v,1-v);
    let value=6.22+.92*b+1.23*dot+.91*rim+line*.19+patina*broad*1.16;
    if(kind==='skin') value=6.4+.74*b+1.01*dot+.73*rim+.26*broad;
    const t=rounded&&!cap ? Math.atan2(a,c)/Math.PI+.5 : u;
    if (kind==='light') {
      if(disc && cap){
        const d=Math.hypot(a,c);
        if(d>.88)return 4;
        if(d>.76)return c<0?10:6;
        return d<.23?bright?13:11:Math.round((bright?10:7.7)+Math.cos(d*28)*1.24-.67*c);
      }
      return b>.22 || (a*a+b*b<.26 && c>0)?13: b<-.56?7:10;
    }
    if (kind==='eye') {
      if (bright) value=7.6+1.6*dot-2.45*Math.max(0,b);
      else {
        const d=Math.hypot(a,b);
        value=d>.77?1:d>.43 && b<.08?7.5-b*3:2;
        if (!glint && c>0 && (a+.28)**2+(b-.36)**2<.041) return 13;
        if (c>0 && (a-.35)**2+(b+.4)**2<.012) return 11;
      }
    } else if (kind==='glass') {
      const vertical=cap ? (face===2?-c:c) : b;
      const horizontal=face<2?c:a;
      const strip=horizontal*.64-vertical;
      value=4.8+1.25*vertical+1.4*dot+3.1*rim;
      if (strip>-.94 && strip<-.68) value+=3.8;
      if (strip>-.57 && strip<-.49) value+=4.5;
      if (vertical<-.52) value+=2;
      if (edge<.045) value-=1.6;
      if(segments==='sphere'){
        // Curved highlights and a narrow caustic at the far edge. The two
        // sides share the same horizon at the native sphere UV seam.
        const d=Math.hypot(a,b);
        value=4.2+1.6*b+.8*dot+1.8*rim+.37*line;
        if(d>.83) value+=2.9;
        if(b<-.26 && d<.82) value+=1.3+3*Math.max(0,1-Math.abs(d-.62)*9);
        if(b>.18 && Math.abs(a+.37-.26*b)<.22 && d<.82) value+=3.8;
        if(!glint && (a+.28)**2+(b-.46)**2<.028) return 13;
        if((a-.34)**2+(b+.41)**2<.012) value=11.6;
      } else if(pane&&!cap&&size){
        const aspect=(face<2?size.z:size.x)/size.y;
        const bays=aspect>3.32?Math.min(5,Math.round(aspect/1.82)):1;
        const at=u*bays;
        // A wide window reads at a distance with a seal, reflected sky,
        // dark interior and repeated window posts. Narrow tiles stay open.
        const seal=Math.min(Math.abs(at-Math.round(at))*aspect/bays,v,1-v);
        if(aspect>.45){
          if(v<.45+.063*horizontal)value-=1.38;
          if(v>.84)value+=1;
          if(seal<.061)value=seal<.038?1.18:vertical<0?8.57:3.64;
        }
      } else if(disc&&cap) {
        const d=Math.hypot(a,c);
        value=d>.88?1.65:d>.8?7.22:4.15+1.28*vertical+Math.sin(d*17)*.86;
        if(d<.3)value-=2.14;
        if(d<.72 && (a+.28)**2+(vertical-.29)**2<.036)value=12;
        else if(d>.54 && d<.67 && vertical<-.23)value+=3.94;
      }
    } else if (kind==='metal'&&explicit) {
      // A broad sky reflection plus a narrow highlight, continuous across
      // the UV seams of a curved sweep. Never tile a stripe around each axis.
      const k=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
      const n=(nx*-.48+ny*.74+nz*.47)*k, horizon=ny*k+b*.12+line*.023;
      const flash=Math.max(0,n)**14;
      value=5.45+1.55*horizon+.73*dot+.68*rim+3.26*flash
        -.9*Math.exp(-52*(horizon+.18)**2)+.55*broad+.25*grain;
      if(horizon>.34&&horizon<.46)value+=.55;
    } else if (kind==='metal') {
      const spec=Math.cos((t+.03*b)*Math.PI*6);
      value=5.8+dot+b*.65+1.25*spec+line*.38+noise(v*90,0,seed)*.72;
      if (spec>.88) value+=3.3;
      if (edge<.045) value+=b>0?2.3:-1.6;
      if (v>.55 && v<.59) value+=1.35;
      if(disc&&cap){
        const d=Math.hypot(a,c),ang=Math.atan2(a,c);
        const ring=d>.9?-2:d>.796?1.65:d>.7?-1.42:0;
        value=6.85+1.4*Math.cos(2*ang+.72)+ring+line*.62;
        if(d>.72 && d<.81 && c<.15)value+=2.6;
        if(hub){
          if(d>.45&&d<.69&&Math.cos(6*ang)>.23)value=2.1;
          if(d<.35)value=d<.244?8.63:4.14;
        }
      }
    } else if (cloth || leather) {
      // Soft fabric folds, then a short row of stitches around each hem.
      const hem=Math.min(v,1-v);
      const seam=rounded&&!cap?Math.min(Math.abs(t-.25),Math.abs(t-.75)):Math.min(u,1-u);
      const fold=v+.055*Math.sin(5.5*u+b*2+seed)+.015*line;
      value+=patina*(line*.61+broad*1.25+grain*.36);
      value+=Math.sin(fold*23)*(.28+.52*Math.abs(b));
      if (fold>.12 && fold<.17) value-=1.3;
      if (seam<.026 || hem<.055) value-=1.8;
      if (hem>.068 && hem<.1) value+=.9;
      if (seam<.042 && seam>.019 && (v*16)%1<.58) value+=2.3;
      if (hem>.089 && hem<.118 && (t*25)%1<.59) value+=leather?2.3:1.55;
      if (isBoot && b<-.54) value=b<-.65?1.6:4.7;
      if (leather) value+=.7*dot+(.15+line)*.5;
      if (isBoot && c>.36 && b>-.54 && b<.6) {
        const seam=Math.abs(a)-.45+.13*b;
        if(Math.abs(seam)<.035) value-=1.75;
        if(Math.abs(seam+.07)<.035) value+=1.4;
        if(Math.abs(b+.25-.23*a*a)<.064) value+=1.27;
      }
      if(pouch && c>.28 && !cap && contact<.22){
        // A turned leather flap, a stitched edge, and one press stud.
        const flap=b-.03-.32*a*a,stud=Math.hypot(a,b-.14);
        if(flap>0)value+=.78;
        if(flap>-.15 && flap<.013)value-=3.9;
        if(flap>.07 && flap<.133 && ((a+1)*8)%1<.59)value+=2.2;
        if(Math.abs(a)<.16 && b>-.39 && b<.47)value=Math.abs(a)>.1?3:6+b*2;
        if(stud<.15)return stud<.096?14:2;
      }
      if (band) value+=1.3;
      if (story && !cap && contact<.3 && !band && !(isBoot && b<0)) {
        const diamond=Math.abs((t*(rounded?24:9))%1-.5);
        if (hem>.051 && hem<.081 || Math.abs(hem-.15)+diamond*.21<.042) return 14;
      }
    } else if (natural) {
      const slope=u*24+Math.sin(v*8+u*5+seed)*.82;
      const hair=noise(slope,v*5+line*.3,seed)-.5;
      value+=.56*Math.cos(a*2.7)+.42*ny;
      if (kind==='leaf') {
        value+=.55*Math.cos((v-Math.abs(a)*.35)*30)+1.2*hair;
        if (Math.abs(a)<.05) value+=1.4;
      } else if (kind==='fur') {
        value+=patina*(1.12*hair+.48*line+.54*broad);
        if (hair>.33 && line>0 && b>-.45) value+=.8;
        if (locks) {
          const shine=Math.abs(b-.27+.16*a*a+.078*Math.sin(5*a+2*c)+hair*.08);
          value+=1.55*hair-.56+1.4*dot;
          if(shine<.11 && c>-.42 && line+hair>-.21) value+=shine<.051?2.54:1.04;
        }
      } else value+=.08*line+.07*grain;
      if (b<-.54) value-=.65;
      if (hand && c>.06 && b<.18 && b>-.77) {
        // Indicate the knuckles on a closed palm with three short creases.
        const x=a+.12*b;
        const seam=Math.min(Math.abs(x),Math.abs(Math.abs(x)-.39));
        if(seam<.049 && b<.12-.43*x*x) value-=1.88;
        else if(b>-.26 && b<-.06 && seam>.096) value+=1.07;
      }
    } else if (kind==='wood') {
      const flow=v*16+1.2*Math.sin(u*4+v*5+seed)+.31*Math.sin(u*9-v*5);
      value+=1.15*Math.sin(flow*2.2)+noise(u*6,flow*3,seed)*1.1-.58;
      if (flow-Math.floor(flow)<.09) value-=1.35;
    } else if (kind==='stone') {
      value+=patina*(line*1.82+broad*2.05+grain*1.14);
      if (line>.41 && grain>.29) value-=1.75;
    } else if (kind==='rubber') {
      value+=grain+.5*broad-.88;
      if(disc&&cap){
        const d=Math.hypot(a,c);
        value+=d>.83?-1.41:d>.77?.96:d>.62?-.6:1;
      }else if(disc){
        const tread=(Math.atan2(a,c)/Math.PI*12+Math.abs(b)*.74+14)%1;
        value+=tread<.26?-2.17:tread<.38?.65:0;
      }else if ((v*17)%1<.19) value-=1;
    } else if (kind==='paper') {
      value+=grain*.78+line*.49;
      if (edge<.025) value-=1.61;
      if (letter && c>.28 && !cap) {
        const flap=b+.17-1.09*Math.abs(a);
        if (flap<0 && flap>-.099) value-=3.4;
        else if (flap>0 && flap<.084) value+=1.94;
        if (Math.abs(b-.33+.96*Math.abs(a))<.037 && flap<-.12) value-=1.8;
      }
    } else {
      value+=.36*dot+line*.45*patina;
      if (b>.2 && Math.abs(a+.32-.17*b)<.15) value+=.85;
      if (!band && edge<.046) value+=b>0?1.05:-.83;
    }
    if(button && (kind==='paint' || kind==='rubber' || kind==='metal')) {
      // A fingertip recess with a rolled edge. Keep its silhouette legible
      // even when a controller shrinks to a handful of pixels.
      if(cap) {
        const d=Math.hypot(a,c),light=-.42*a-.82*c*(face===2?1:-1);
        value=d>.91?3.5+light*2:d>.74?8+light*3.4:6.43-light*1.35+line*.41;
        if(d>.63 && d<.87 && light>.48) value=12;
      } else value=4.75+1.6*dot+.68*b+(Math.abs(b)>.68?.96:0);
    }
    if (!natural && !cloth && kind!=='eye' && kind!=='glass') {
      const wear=chips*clamp((.138-edge)*8)+chips*(old ? .21 : .06);
      if (grain+.45*line+.28*broad>.74-wear*.43) value+=2;
      if (old && line+broad>.57 && edge<.12 && grain>0 && contact<.21) return 14;
      if (old && broad<-.21 && grain<-.05 && kind==='metal' && v<.36) return 15;
      if (noise(v*67,0,seed+3)>.91 && broad>.1 && grain<.02) value-=chips*1.62;
    }
    const dither=(bayer[(px&3)+4*(py&3)]-7.5)/16;
    if(painted){
      // Long raised folds and smooth metal falloff read at a distance.
      // Keep stitches and edge highlights in the local 16-ink palette.
      if(cloth||leather){
        const ridge=Math.cos(37*t+2.6*b+.73*Math.sin(13*t+b*3));
        value+=ridge*.9*Math.max(.2,Math.abs(b))+.34*rim;
        if(!cap&&Math.abs(Math.abs(b)-.81)<.027&&contact<.25)value+=1.75;
      }else if(gleam){
        if(!physical && !explicit) value+=1.2*rim+1.62*Math.max(0,Math.sin((u-v*.13)*17))**6;
      }else if(kind==='skin'){
        value+=.48*Math.max(0,-nx*ny)+.38*broad;
      }else value+=.59*rim+.17*dot;
      value+=.14*dither+.15*grain;
    }else if(kind!=='skin')value+=dither*(story ? .28 : .54)+grain*(old ? .91 : .25);
    if(game && kind!=='eye') {
      // Work in the model's own coordinates so rotating the asset moves
      // the brushwork and edge wear with it. Keep markings on top.
      const streak=wash(u*6+v*3,v*31-u*6+1.32*broad,seed+21);
      const lip=clamp(1-edge*32);
      if(physical) {
        const bare=kind==='metal'||kind==='paint';
        if(bare || kind==='glass') {
          // A restrained horizon on optics, more exposed metal near edges.
          const discDetail=disc&&cap;
          value=7+(value-7)*(discDetail?.72:kind==='metal'?.35:.49)+.52*broad+.21*streak;
          if(!discDetail && kind!=='glass') {
            value+=lip*(1.9+line+.4*grain)+.27*dot;
            const score=streak+line*.33+grain*.25;
            if(score>.39-.25*lip) value+=lip*2+.45;
            if(score<-.48 && broad<-.05) value-=1.4;
          }
        } else if(kind!=='skin') value=7+(value-7)*.83+.41*streak;
      } else {
        const sweep=wash(u*10+broad,v*7+u*5,seed+6);
        value=6.9+(value-6.9)*1.12+.38*rim;
        value+=(natural?.29:.74)*streak+.57*sweep;
        if(!rounded && kind==='paint') value+=lip*(.97+.54*b);
      }
    }
    if(explicit && kind!=='eye'&&kind!=='light'){
      // Warm, deliberately narrow highlights leave broad, legible masses.
      value=6.15+(value-6.7)*(gleam?.93:.88)+.26*rim;
      if(!physical)value+=.24*b-.26*Math.max(0,-ny);
    }
    value-=contact*(kind==='eye'?1.5:explicit?6.4:old?5.7:physical?5.35:4.85);
    if (story && !gleam && kind!=='eye') {
      value+=.8*rim+.52*dot;
      // Chunkier painted shadow planes and warm edge highlights.
      if (value<5.5) value-=.82;
      if (value>8.6) value+=.52;
      if (kind==='paint' && edge<.036 && b>.15 && dot>0 && contact<.1) return 14;
    }
    return clamp(game ? value : Math.round(value),0,12);
  };
}

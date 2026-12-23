// One shader per style. Every style works on the model as it is: it reads the original texture,
// a flat version of it and a detail map: stitches, rivets, which colour lies on top and the distance to the next colour.
import * as T from 'three';

const NOISE = /* glsl */ `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15;}
// x: nearest, y: distance to the border between cells, z: id
vec3 vor(vec3 p,out vec3 c){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;float id=0.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),o=h33(i+g);vec3 r=g+o-f;float d=length(r);
  if(d<a){b=a;a=d;id=h31(i+g+5.);c=-r;}else if(d<b)b=d;}return vec3(a,b-a,id);}
// Flat coordinates on whichever side the surface faces, so patterns follow the body.
// Overlapping scales, as on old blue and white plates.
float scales(vec2 q){for(int k=0;k<3;k++){float r=ceil((q.y-.5)/.25)+float(k);float o=.5*mod(r,2.);vec2 c=vec2(floor(q.x-o)+.5+o,r*.25);float d=length(q-c);if(d<.5){float t=d*7.;return smoothstep(.30,.42,abs(fract(t)-.5));}}return 0.;}
vec2 side(vec3 p,vec3 n){n=abs(n);return n.y>.78?p.xz:n.x>n.z?p.zy:p.xy;}
`;

// H: relief of the surface. P: colour, roughness and metal. p is in units of one character's height.
// flt: clean colour, edge: distance to the next colour, cost.x stitches, cost.y rivets, cost.z which colour lies on top.
const CLAY = {
  H: `vec3 c;vec3 v=vor(p*3.6,c);float dent=smoothstep(.6,.1,v.x)*step(.35,v.z);vec3 c2;vec3 w=vor(p*6.+9.,c2);
  float ring=sin(length(c2*vec3(1.,.72,1.)+(vn(p*16.)-.5)*.06)*74.);float press=smoothstep(.55,.15,w.x)*step(.38,w.z);
  return fbm(p*6.)*.016-dent*.0085-press*.0035+ring*press*.0007+vn(p*70.)*.0005;`,
  P: `float m=vn(p*vec3(5.,16.,5.)+vn(p*7.)*3.);col=flt*(.95+.12*m);col=mix(col,col*vec3(1.10,1.04,.92),smoothstep(.55,.75,m));
  rough=.50+.14*vn(p*24.);crease=.016;ao=mix(.60,1.,smoothstep(0.,.30,edge));skinlight=.16;`,
  mat: { sheen: 0.1, sheenRoughness: 0.6, sheenColor: '#ffffff' },
};
const STYLES = {
  plain: { H: 'return 0.;', P: '', raw: 1 },
  engraving: { H: 'return 0.;', P: '', raw: 1 },
  clay: CLAY,
  psx: { ...CLAY, H: `vec3 c;vec3 v=vor(p*3.6,c);return fbm(p*6.)*.02-smoothstep(.6,.1,v.x)*step(.35,v.z)*.010;` },
  felt: {
    H: `return fbm(p*22.)*.004+vn(p*vec3(150.,90.,150.))*.0014+cost.x*.005;`,
    P: `float a=vn(p*vec3(210.,60.,210.)+vn(p*30.)*4.),b=vn(p*vec3(70.,220.,90.)+5.);col=flt*(.70+.34*a+.22*b);col=mix(col,vec3(.9,.8,.7)*max(flt.r,max(flt.g,flt.b))*1.2,smoothstep(.76,.9,b)*.22);
  rough=1.;crease=.030;ao=mix(.42,1.,smoothstep(0.,.26,edge));stitch=smoothstep(.35,.6,cost.x);
  vec3 th=dot(flt,vec3(.33))>.28?flt*.30:vec3(.86,.76,.56);col=mix(col,th,stitch);`,
    mat: { sheen: 0.35, sheenRoughness: 0.5, sheenColor: '#ffe9d2' },
    shells: 9,
    fuzz: { t: 0.00125, f: 230, a: 0.1, b: 0.1 },
  },
  tin: {
    H: `float n0=fbm(p*13.);float chip=smoothstep(.0,.03,n0+curv*.75-.80);float seam=smoothstep(.007,.0,abs(p.z-uMid));
  return fbm(p*3.5)*.007-chip*.0018+seam*.006*(PROP>0?0.:1.)+smoothstep(.1,.9,cost.y)*.007;`,
    P: `float n0=fbm(p*13.);float chip=smoothstep(.0,.02,n0+curv*.75-.80);float rim=smoothstep(-.03,.0,n0+curv*.75-.80)-chip;
  float seam=PROP>0?0.:smoothstep(.0055,.0035,abs(p.z-uMid));float l=max(flt.r,max(flt.g,flt.b));
  float gold=smoothstep(.30,.42,flt.r)*step(flt.b*3.2,flt.r)*step(flt.r*.50,flt.g);
  float steel=smoothstep(.10,.03,abs(flt.r-flt.g)+max(0.,flt.r-flt.b))*smoothstep(.10,.18,flt.b)*step(flt.r*1.02,flt.b)*step((l-min(flt.r,flt.g))/max(l,.01),.55)*(1.-smoothstep(.45,.52,min(flt.r,flt.g)));
  col=max(mix(vec3(dot(flt,vec3(.33))),flt,1.28),0.)*1.15;
  float sh=smoothstep(.95,.0,edge);vec2 q=side(p,n)*92.;q=mat2(.707,-.707,.707,.707)*q;float dotp=smoothstep(.09,-.02,length(fract(q)-.5)-sh*.52);
  col=mix(col,col*vec3(.42,.30,.36),dotp*.75*step(.02,sh));col=mix(col,vec3(.03,.02,.03),smoothstep(.075,.045,edge)*.85);
  rough=.22;metal=0.;col=mix(col,vec3(1.,.66,.22),gold);metal=mix(metal,1.,gold);col=mix(col,vec3(.70,.76,.84),steel);metal=mix(metal,.95,steel);rough=mix(rough,.27,max(gold,steel));
  col=mix(col,vec3(.12,.05,.02),rim*.7);float m=clamp(chip+seam*.8+smoothstep(.3,.6,cost.y),0.,1.);col=mix(col,vec3(.80,.77,.72),m);metal=mix(metal,1.,m);rough=mix(rough,.30,m);crease=.003;ao=1.;`,
    mat: { clearcoat: 0.7, clearcoatRoughness: 0.08 },
    env: 1.15,
  },
  paper: {
    H: `return vn(p*170.)*.0007+fbm(p*30.)*.0016;`,
    P: `float str=vn(vec3(p.x*8.+p.y*5.,p.y*64.-p.x*26.,2.));float wash=fbm(vec3(p.xy*5.,1.));col=flt*(.80+.20*str+.28*wash);
  float cut=step(.5,cost.z)*smoothstep(.095,.07,edge+.012*(vn(p*80.)-.5));col=mix(col,vec3(.95,.92,.85),cut);
  ao=cost.z>.5?1.:mix(.34,1.,smoothstep(0.,.62,edge));col*=.93+.10*vn(p*210.);rough=1.;crease=0.;`,
  },
  crochet: {
    H: `vec2 q=side(p,n)*vec2(36.,43.);float x=fract(q.x)-.5;float y=fract(q.y+abs(x)*1.25)-.5;
  float strand=sqrt(max(0.,1.-pow(abs(y)*2.0,2.)))*(1.-pow(1.-min(abs(x)*4.5,1.),3.)*.85)*(1.-pow(abs(x)*2.,6.)*.75);
  float ply=sin((abs(x)*3.6-y*1.7)*15.);return strand*.0115+ply*.0012*strand+vn(p*150.)*.0009;`,
    P: `float h=H(p,n);float s=smoothstep(.0008,.0095,h);s=mix(s,.62,smoothstep(.25,.6,length(fwidth(side(p,n)*vec2(36.,43.)))));float ply=vn(p*vec3(60.,190.,60.));col=flt*mix(.20,1.16,s)*(.86+.28*ply);col=mix(col,vec3(1.),.04*s);rough=1.;crease=.012;ao=mix(.6,1.,smoothstep(0.,.2,edge));`,
    mat: { sheen: 0.3, sheenRoughness: 0.55, sheenColor: '#ffffff' },
    shells: 3,
    fuzz: { t: 0.0019, f: 310, a: 0.02, b: 0.86 },
  },
  porcelain: {
    H: `vec3 c;vec3 q=p*2.3+fbm(p*4.)*.3+4.;vec3 v=vor(q,c);return smoothstep(1.,.0,v.y/gw(v.y,p))*.0065*calm(p);`,
    P: `vec3 c;vec3 q=p*2.3+fbm(p*4.)*.3+4.;vec3 v=vor(q,c);float w=gw(v.y,p);float gold=smoothstep(w,w*.75,v.y)*calm(p);
  float l=dot(flt,vec3(.3,.5,.2));vec2 s=side(p,n);float brush=.72+.5*fbm(p*vec3(22.,60.,22.));
  float field=smoothstep(.17,.13,l);float warm=smoothstep(.0,.06,flt.r-flt.b);
  float wave=scales(s*12.);vec2 g=s*6.5+vec2(0.,.5*mod(floor(s.x*6.5),2.));vec2 f=fract(g)-.5;float an=atan(f.y,f.x),rr=length(f);
  float flower=smoothstep(.03,-.01,rr-.20-.09*cos(an*5.))*(1.-smoothstep(.065,.04,rr))+smoothstep(.02,.0,abs(rr-.36)-.012)*step(.2,sin(an*7.+1.));
  float ink=mix(flower*.85*step(.55,edge)*step(l,.62),mix(1.,.10,wave),field);
  ink=max(ink,smoothstep(.13,.09,edge));ink=mix(ink,0.,smoothstep(.13,.16,edge)*smoothstep(.27,.24,edge));ink=max(ink,smoothstep(.025,.01,abs(edge-.30))*.9);
  ink=max(ink*calmFace(p),smoothstep(.08,.05,edge)*step(.01,1.-calmFace(p)));ink=clamp(ink*brush,0.,1.);col=mix(vec3(.93,.93,.90),mix(vec3(.05,.16,.55),vec3(.006,.025,.20),ink),ink);
  rough=.16;metal=gold;col=mix(col,vec3(1.,.60,.16),gold);rough=mix(rough,.20,gold);crease=0.;ao=1.;skinlight=.05;`,
    mat: { clearcoat: 1, clearcoatRoughness: 0.03 },
    env: 1.1,
  },
  wood: {
    H: `vec3 c;vec3 v=vor(p*vec3(9.,5.,9.),c);float w=length(p.xz*vec2(1.,.8)+vec2(.35,.1)+fbm(p*vec3(3.,.9,3.))*.07)*90.;
  return min(v.x*v.x,.6)*(PROP>0?.006:.018)+sin(w)*.0003;`,
    P: `float w=length(p.xz*vec2(1.,.8)+vec2(.35,.1)+fbm(p*vec3(3.,.9,3.))*.07)*90.;float ring=smoothstep(-.6,1.,sin(w));float grain=vn(p*vec3(170.,7.,170.));
  vec3 pale=mix(vec3(.70,.43,.21),vec3(.47,.24,.09),ring*.7)*(.80+.32*grain);vec3 dark=pale*vec3(.48,.36,.28);
  float l=max(flt.r,max(flt.g,flt.b));float bare=smoothstep(.40,.50,l)*smoothstep(-.02,.05,flt.r-flt.b)*(1.-smoothstep(.62,.80,(flt.r-flt.b)/max(l,.01)));
  if(PROP>0)bare=0.;float brown=step(flt.g,flt.r*.62)*step(flt.b,flt.g*.75)*step(l,.20);
  vec3 paint=flt*(.80+.22*grain)*(1.-.12*ring);paint=max(mix(vec3(dot(paint,vec3(.33))),paint,1.12),0.);
  float worn=smoothstep(.0,.05,curv-.13+(fbm(p*22.)-.5)*.30+grain*.03);worn=max(worn,smoothstep(.735,.76,fbm(p*vec3(19.,8.,19.)+3.))*(PROP>0?.35:1.));
  col=mix(mix(paint,pale,worn),pale,bare);col=mix(col,dark,brown);col*=mix(.62,1.,smoothstep(-.16,.02,curv));
  rough=mix(.42,.68,max(worn,bare));crease=.014;ao=mix(.45,1.,smoothstep(0.,.16,edge));`,
    mat: { clearcoat: 0.15, clearcoatRoughness: 0.45 },
  },
  shadow: {
    H: `return 0.;`,
    P: `float l=max(flt.r,max(flt.g,flt.b));float cut=smoothstep(.12,.17,edge);vec2 s=side(p,n);float kind=fract(l*7.3+flt.r*3.1);
  vec2 g=s*15.+vec2(.5*mod(floor(s.y*15.),2.),0.);vec2 f=fract(g)-.5;float r=length(f),an=atan(f.y,f.x);float hole;
  if(kind<.34)hole=smoothstep(.04,.0,r-.17);else if(kind<.67)hole=smoothstep(.05,.0,r-.20-.10*cos(an*4.));else hole=smoothstep(.05,.0,abs(f.x*.55)+abs(f.y)-.21);
  hole*=smoothstep(.42,.55,edge)*calmFace(p);vec3 gel=pow(flt/max(l,.02),vec3(1.7))*(.26+.42*l);
  gel*=.80+.4*fbm(p*6.);glow=mix(vec3(.004,.002,.002),gel*1.5,cut);glow=mix(glow,vec3(2.3,1.45,.60),hole*cut);
  if(PROP>0){vec2 z=p.xy*vec2(13.,13.);z.x+=.5*mod(floor(z.y),2.);vec2 y=fract(z)-.5;glow=vec3(.010,.005,.004)+flt*.10;}
  glow*=exp(-dot(vViewPosition.xy,vViewPosition.xy)*.35);col=vec3(0.);rough=1.;crease=0.;ao=1.;`,
  },
};

// How each style bends the body in the vertex shader ("shape").
const FORM = {
  clay: 'transformed+=normal*(vn(vB*5.+uBoil*3.7)*.032-.006+vn(vB*20.+uBoil*9.1)*.006)/uK;',
  psx: 'transformed+=normal*(vn(vB*5.+uBoil*3.7)*.030-.002)/uK;',
  felt: 'transformed+=normal*(.008+vn(vB*4.)*.014)/uK;',
  crochet: 'transformed+=normal*(.016+vn(vB*4.)*.012)/uK;',
};
const RIGID = new Set(['tin', 'paper', 'porcelain', 'wood', 'shadow']);

export const styleInfo = STYLES;

export function make(style, { map, flat, detail, normalMap, roughnessMap, metalnessMap, color, U, shell = 0, prop = false, open = false }) {
  const S = STYLES[style],
    opt = {};
  for (const [k, v] of Object.entries(S.mat ?? {})) opt[k] = k === 'sheenColor' ? new T.Color(v) : v;
  const m = new T.MeshPhysicalMaterial({
    map: map ?? null,
    normalMap: normalMap ?? null,
    roughnessMap: roughnessMap ?? null,
    metalnessMap: metalnessMap ?? null,
    roughness: roughnessMap ? 1 : 0.8,
    metalness: metalnessMap ? 1 : 0,
    ...opt,
    side: open || style === 'paper' || style === 'shadow' ? T.DoubleSide : T.FrontSide,
  });
  m.envMapIntensity = S.env ? 1 : 0.35;
  const own = {
    uShell: { value: shell },
    uColor: { value: new T.Color(color ?? '#fff') },
    uFlat: { value: flat ?? null },
    uDetail: { value: detail ?? null },
  };
  m.customProgramCacheKey = () => style + (prop ? 'p' : '') + (map ? 'm' : '');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, own);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
${NOISE}
uniform float uK,uBoil,uForm,uShell,uSnap,uMat,uRigid;uniform vec3 uOff;attribute float aCurv,aLid;attribute vec3 aOut;varying float vLid;varying vec3 vB,vBn,vR0,vR1,vR2;varying float vC;`,
      )
      .replace(
        '#include <skinbase_vertex>',
        `#ifdef USE_SKINNING
 vec4 sw=skinWeight;if(uForm*uRigid>.5){sw=pow(sw,vec4(5.));sw/=dot(sw,vec4(1.));}
#endif
${T.ShaderChunk.skinbase_vertex}`,
      )
      .replace(
        '#include <skinnormal_vertex>',
        T.ShaderChunk.skinnormal_vertex.replaceAll('skinWeight', 'sw') +
          `
 mat3 R=mat3(1.);
#ifdef USE_SKINNING
 R=mat3(skinMatrix);
#endif
 R=normalMatrix*R;vR0=normalize(R[0]);vR1=normalize(R[1]);vR2=normalize(R[2]);`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
 ${prop ? 'vB=(modelMatrix*vec4(position,1.)).xyz*vec3(1.,1.,1.);vBn=normalize(mat3(modelMatrix)*normal);' : 'vB=(position-uOff)*uK;vBn=normal;'}vC=aCurv;vLid=aLid;
 if(uForm>.5){${prop ? (FORM[style] ?? '').replaceAll('/uK', '') : (FORM[style] ?? '').replaceAll('normal', 'aOut')}}
 transformed+=${prop ? 'normal' : 'aOut'}*uShell*${(S.fuzz?.t ?? 0).toFixed(5)}*uMat/${prop ? '1.' : 'uK'};`,
      )
      .replace('#include <skinning_vertex>', T.ShaderChunk.skinning_vertex.replaceAll('skinWeight', 'sw'))
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
 if(uSnap>0.){vec2 g=vec2(uSnap*1.333,uSnap)*.5;gl_Position.xy=floor(gl_Position.xy/gl_Position.w*g+.5)/g*gl_Position.w;}`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
#define PROP ${prop ? 1 : 0}
${NOISE}
uniform float uMat,uForm,uShell,uFacet,uMid;uniform vec3 uColor,uEye0,uEye1;uniform float uEyeR;uniform sampler2D uFlat,uDetail;varying float vLid;varying vec3 vB,vBn,vR0,vR1,vR2;varying float vC;
float curv=0.,skinlight=0.;vec3 cost=vec3(0.);
// 0 on the face, 1 away from it.
float calmFace(vec3 p){if(PROP>0)return 1.;vec3 m=(uEye0+uEye1)*.5;m.y-=uEyeR*.9;return smoothstep(2.4,3.2,length((p-m)*vec3(1.,1.,.6))/uEyeR);}
float calm(vec3 p){if(PROP>0)return 1.;return smoothstep(1.15,1.35,min(length((p-uEye0).xy),length((p-uEye1).xy))/uEyeR);}
// Keeps a crack thin where it runs along the surface.
float gw(float y,vec3 p){return .054*clamp(length(vec2(dFdx(y),dFdy(y)))/max(length(vec2(length(dFdx(p)),length(dFdy(p)))),1e-6)/2.4,.06,1.);}
float H(vec3 p,vec3 n){${S.H}}
float crease=0.,ao=1.,edge=1.,stitch=0.,rough0=1.,metal0=0.;vec3 glow=vec3(0.);
void P(vec3 p,vec3 n,vec3 raw,vec3 flt,inout vec3 col,inout float rough,inout float metal){${S.P}}`,
      )
      .replace(
        '#include <map_fragment>',
        `
 vec3 raw=uColor,flt=uColor;
 #ifdef USE_MAP
 raw=texture2D(map,vMapUv).rgb;flt=texture2D(uFlat,vMapUv).rgb;vec4 det=texture2D(uDetail,vMapUv);edge=det.a;cost=det.rgb;
 #endif
 ${S.raw ? '' : 'if(uMat>.5&&vLid>.3)discard;'}
 curv=vC;vec3 bn=normalize(vBn);diffuseColor.rgb=raw;
 #if ${S.raw ? 0 : 1}
 if(uMat>.5){P(vB,bn,raw,flt,diffuseColor.rgb,rough0,metal0);diffuseColor.rgb*=ao;}
 if(uShell>.5){if(uMat<.5||(stitch>.5&&uShell<8.5))discard;float q0=${(S.fuzz?.f ?? 1).toFixed(1)};vec3 q=vB*q0;q+=(vec3(vn(vB*30.),vn(vB*34.+9.),vn(vB*38.+4.))-.5)*q0*.030*uShell*.35;float f=h31(floor(q));if(f<uShell*${(S.fuzz?.a ?? 0).toFixed(2)}+${(S.fuzz?.b ?? 0).toFixed(2)})discard;diffuseColor.rgb*=.80+uShell*.04;}
 #endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
 ${S.raw ? '' : 'if(uMat>.5)roughnessFactor=rough0;'}`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
 ${S.raw ? '' : 'if(uMat>.5)metalnessFactor=metal0;'}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
 if(uFacet*uForm>.5){vec3 fN=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));nonPerturbedNormal=fN;normal=fN;}
 #if ${S.raw ? 0 : 1}
 if(uMat>.5){vec3 N=nonPerturbedNormal;const float e=.0018;float h0=H(vB,bn);
  vec3 g=vec3(H(vB+vec3(e,0,0),bn),H(vB+vec3(0,e,0),bn),H(vB+vec3(0,0,e),bn))-h0;g/=e;
  vec3 G=vR0*g.x+vR1*g.y+vR2*g.z;
  if(crease>0.){float hd=smoothstep(0.,.32,edge)*crease;vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,N),r2=cross(N,sx);float det=dot(sx,r1);
   vec3 gd=(dFdx(hd)*r1+dFdy(hd)*r2)*sign(det)/max(abs(det),1e-9);G+=clamp(gd,-1.2,1.2);}
  normal=normalize(N-(G-dot(G,N)*N));}
 #endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
 if(uMat>.5){float fr=1.-saturate(dot(normalize(vViewPosition),normal));totalEmissiveRadiance+=glow+diffuseColor.rgb*skinlight*(.35+fr*fr*1.6);}`,
      );
  };
  m.userData.own = own;
  return m;
}

// White cut edge: the same mesh, swollen and drawn inside out.
export function rim(U, color, width) {
  const m = new T.MeshBasicMaterial({ color, side: T.BackSide });
  m.customProgramCacheKey = () => 'rim';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uW: { value: width } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uK,uW;attribute vec3 aOut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed+=aOut*uW/uK;');
  };
  return m;
}

export function rimProp(color, width) {
  const m = new T.MeshBasicMaterial({ color, side: T.BackSide });
  m.customProgramCacheKey = () => 'rimprop' + width;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 transformed+=normalize(normal)*${width.toFixed(4)}/vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),max(length(modelMatrix[2].xyz),.2));`,
    );
  };
  return m;
}

export const isRigid = s => RIGID.has(s);

// "Filtro": works on the finished picture and knows nothing about the model.
// mode, lens blur, soft shadows in corners, light bleeding
export const FILTERS = {
  plain: { mode: 0 },
  engraving: { mode: 4 },
  clay: { mode: 1, lens: 1, ao: 1, bloom: 0.1 },
  felt: { mode: 1, lens: 1.1, ao: 1.1, bloom: 0.08 },
  tin: { mode: 1, lens: 0.9, ao: 0.8, bloom: 0.3 },
  paper: { mode: 5, lens: 0, ao: 0, bloom: 0 },
  crochet: { mode: 1, lens: 1.2, ao: 1.2, bloom: 0.14 },
  porcelain: { mode: 1, lens: 1, ao: 0.7, bloom: 0.34 },
  wood: { mode: 1, lens: 1, ao: 1.15, bloom: 0.14 },
  shadow: { mode: 3, lens: 0, ao: 0, bloom: 0.55 },
  psx: { mode: 2, lens: 0, ao: 0.8, bloom: 0 },
};
const FULL = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const DEPTH = `float dep(vec2 p){float z=texture2D(tD,p).r*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
vec3 at(vec2 p){float d=dep(p);return vec3((p*2.-1.)*uT*d,-d);}`;
// Dark corners where two things touch.
export const aoMaterial = () =>
  new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { tD: { value: null }, uNF: { value: new T.Vector2() }, uT: { value: new T.Vector2() }, uR: { value: new T.Vector2() } },
    vertexShader: FULL,
    fragmentShader: `varying vec2 u;uniform sampler2D tD;uniform vec2 uNF,uT,uR;${DEPTH}
void main(){vec3 p=at(u);vec2 e=1./uR;vec3 a=at(u+vec2(e.x,0))-p,b=p-at(u-vec2(e.x,0)),c=at(u+vec2(0,e.y))-p,d=p-at(u-vec2(0,e.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
 vec2 g=mod(gl_FragCoord.xy,4.);float j=(g.x*4.+g.y+mod(g.x*7.+g.y*3.,5.)*.4)/16.,o=0.;
 for(int i=0;i<18;i++){float t=(float(i)+j)*2.39996,r=.21*sqrt((float(i)+j+.3)/18.);vec2 q=u+vec2(cos(t),sin(t))*r/(uT*-p.z)*.5;vec3 v=at(q)-p;float l=length(v);o+=max(0.,dot(v,n)/max(l,.001)-.10)*smoothstep(.30,.06,l);}
 gl_FragColor=vec4(clamp(1.-o/18.*2.6,0.,1.),0.,0.,1.);}`,
  });
export const aoBlur = () =>
  new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tA: { value: null },
      tD: { value: null },
      uNF: { value: new T.Vector2() },
      uT: { value: new T.Vector2(1, 1) },
      uR: { value: new T.Vector2() },
    },
    vertexShader: FULL,
    fragmentShader: `varying vec2 u;uniform sampler2D tA,tD;uniform vec2 uNF,uT,uR;${DEPTH}
void main(){float d=dep(u),s=0.,w=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 q=u+(vec2(x,y)+.5)/uR;float k=smoothstep(.12,.0,abs(dep(q)-d))+.001;s+=texture2D(tA,q).r*k;w+=k;}gl_FragColor=vec4(s/w,0.,0.,1.);}`,
  });
export const postMaterial = () =>
  new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tC: { value: null },
      tD: { value: null },
      tA: { value: null },
      uMode: { value: 0 },
      uAO: { value: 0 },
      uLens: { value: 0 },
      uBloom: { value: 0 },
      uFocus: { value: 6 },
      uT: { value: new T.Vector2(1, 1) },
      uR: { value: new T.Vector2() },
      uNF: { value: new T.Vector2() },
      uB: { value: 0 },
      uPaper: { value: new T.Color('#efe4cd') },
      uS: { value: 1 },
    },
    vertexShader: FULL,
    fragmentShader: `varying vec2 u;uniform sampler2D tC,tD,tA;uniform int uMode;uniform vec2 uR,uNF,uT;uniform float uB,uS,uAO,uLens,uBloom,uFocus;uniform vec3 uPaper;
${NOISE}
vec3 tone(vec3 c){float x=min(c.r,min(c.g,c.b)),o=x<.08?x-6.25*x*x:.04;c-=o;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float d=.24,n=1.-d*d/(p+d-.76);c*=n/p;return mix(c,vec3(n),1.-1./(.15*(p-n)+1.));}
vec3 srgb(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
vec3 px(vec2 p){return srgb(tone(texture2D(tC,p).rgb));}
${DEPTH}
vec3 lit(vec2 p){vec3 c=texture2D(tC,p).rgb;if(uAO>0.){float a=pow(texture2D(tA,p).r,uAO);c*=mix(c/(max(c.r,max(c.g,c.b))+.05)*.35+vec3(.02),vec3(1.),a);}return c;}
float coc(vec2 p){float d=dep(p)-uFocus;return clamp(d>0.?max(0.,d-.35)*4.2:max(0.,-d-.45)*6.,0.,7.)*uLens*uS;}
float bay(vec2 p){ivec2 i=ivec2(mod(p,4.));int a[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);return (float(a[i.x+i.y*4])+.5)/16.;}
float line(vec2 q,float ang,float gap,float w){vec2 d=vec2(cos(ang),sin(ang));float s=dot(q,d)/gap+(vn(vec3(q*.018,uB))-.5)*1.1;float f=abs(fract(s)-.5)*2.;float a=1.3/gap;return smoothstep(w+a,w-a,1.-f);}
void main(){vec2 q=u*uR/uS;vec3 c;
 if(uMode==4||uMode==0)c=px(u);else{
  vec3 h=lit(u);if(uLens>0.){float R=coc(u),w=1.;for(int i=0;i<28;i++){float t=float(i)*2.39996,r=sqrt((float(i)+.5)/28.)*7.*uLens*uS;vec2 o=u+vec2(cos(t),sin(t))*r/uR;float k=smoothstep(r-1.,r+.5,min(coc(o),max(R,coc(o)*step(dep(o),dep(u)))));vec3 s=lit(o);k*=1.+max(0.,max(s.r,max(s.g,s.b))-.8)*.5;h+=s*k;w+=k;}h/=w;}
  if(uBloom>0.){vec3 b=vec3(0);for(int i=0;i<8;i++){float t=float(i)*.785;vec2 o=vec2(cos(t),sin(t))/uR;b+=max(textureLod(tC,u+o*14.*uS,3.).rgb-.55,0.)+max(textureLod(tC,u+o*36.*uS,4.6).rgb-.55,0.)*.8;}h+=b/8.*uBloom;}
  c=srgb(tone(h));}
 if(uMode==1){vec2 v=u-.5;c*=1.-dot(v,v)*.55;c=mix(c,c*c*(3.-2.*c),.35);c+=(h31(vec3(floor(q),uB))-.5)*.022;}
 if(uMode==5){c*=.965+.06*vn(vec3(q*.45,3.));c+=(h31(vec3(floor(q),2.))-.5)*.02;}
 if(uMode==2){c=mix(c,c*c*(3.-2.*c),.25);c=floor(c*22.+bay(floor(u*uR)))/22.;}
 if(uMode==3){vec3 a=vec3(0);for(int i=0;i<12;i++){float t=float(i)*2.399,r=sqrt(float(i)+.5)/3.5;a+=px(u+vec2(cos(t),sin(t))*r*2.6*uS/uR);}c=mix(c,a/12.,.75);
  c*=.9+.1*vn(vec3(q.x*.9,q.y*.12,1.))+.06*(vn(vec3(q.x*.12,q.y*.9,2.))-.5);c+=(h31(vec3(floor(q*.8),uB))-.5)*.06;}
 if(uMode==4){float l=dot(c,vec3(.3,.59,.11));vec2 e=1.35*uS/uR;float d=dep(u);float dd=abs(dep(u+vec2(e.x,0))+dep(u-vec2(e.x,0))-2.*d)+abs(dep(u+vec2(0,e.y))+dep(u-vec2(0,e.y))-2.*d);
  vec3 gx=px(u+vec2(e.x,0))-px(u-vec2(e.x,0)),gy=px(u+vec2(0,e.y))-px(u-vec2(0,e.y));float ce=length(gx)+length(gy);
  float ink=max(smoothstep(.02,.05,dd),smoothstep(.34,.6,ce));
  float t=1.-smoothstep(.02,.80,l);ink=max(ink,line(q,.72,5.2,t*.82-.10));ink=max(ink,line(q,-.62,5.6,(t-.42)*1.15));ink=max(ink,line(q,1.57,4.6,(t-.72)*1.7));ink=max(ink,smoothstep(.93,.98,t));
  float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));float red=smoothstep(.34,.5,(mx-mn)/max(mx,.05))*step(c.g*1.25,c.r)*step(c.b*1.35,c.r)*smoothstep(.18,.3,mx);
  float grain=vn(vec3(q*.55,4.));vec3 pap=uPaper*(.95+.07*vn(vec3(q*.35,9.)));vec3 base=mix(pap,vec3(.80,.20,.10),red*step(.16,grain));
  c=mix(base,vec3(.09,.08,.09),clamp(ink,0.,1.)*(.86+.14*step(.25,grain)));}
 gl_FragColor=vec4(c,1.);}`,
  });

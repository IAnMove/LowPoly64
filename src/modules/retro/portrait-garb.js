import { fabric } from './cloth.js';
import { loft, mid, tint } from './kit.js';
import { realmOf } from './realms.js';

export function jewel(k,label,at,r,gem,gold,spin=0){
  const metal=loft([[-.28,.78],[0,1],[.13,.91],[.28,.49],[.44,.32],[.56,.04]]
    .map(([y,d])=>[y,d,d]),16,(p,uv,t,j)=>{
    const scallop=j===1?1-.075*Math.cos(8*t):1;
    p[0]*=scallop;p[2]*=scallop;
    uv[0]=.5+.486*p[0];uv[1]=.5-.486*p[2];
    for(let i=0;i<3;i++)p[i]*=r;
  });
  k.custom(label,at,metal,gem,['enamel-jewel',1,1,{trim:gold}],[Math.PI/2,0,-spin]);
}

function braid(gold){return ['galloon',2,1,{trim:gold}];}

// A continuous mantle flares towards both shoulders. Its bottom edge
// falls to the clasp at the sternum. Every ring uses the same cloth UVs.
export function livery(k,a,fit,shade,trim){
  const {depth,shoulders}=fit;
  const realm=realmOf(k.map.world),gold=realm?.metal??'#cfa470';
  const low=a.detail===false;
  k.shape('Cuello alto',[0,0,0],[[1.418,.121,.104],[1.492,.085,.081],[1.513,.079,.077]],tint(shade,.68),braid(gold),null,16);
  const rows=[[1.322,.284*shoulders,.184*depth],[1.348,.279*shoulders,.184*depth],
    [1.399,.263*shoulders,.17*depth],[1.47,.169*shoulders,.123*depth],[1.496,.094,.093]];
  const mantle=loft(rows,low?16:32,(p,uv,t,j)=>{
    const drop=Math.pow(Math.max(0,Math.cos(t)),5);
    const fold=(.009+.008*Math.cos(9*t))*(1-j/4);
    p[1]+=(1-j/4)*(.055*Math.sin(t)**2-.078*drop);
    p[2]+=fold*Math.cos(t);
    p[0]+=fold*Math.sin(t);
  });
  k.custom('Esclavina',[0,0,0],mantle,trim,braid(gold));
  const stone=realm?.jewel??'#68c5c6';
  jewel(k,'Camafeo',[0,1.346,.191*depth+.014],.048,stone,gold);
  if(low)return;
  for(const s of [-1,1]){
    const p0=[0,1.343,.198*depth+.017];
    let last=p0;
    for(let i=1;i<=5;i++){
      const u=i/5,ang=.77*u;
      const point=[s*Math.sin(ang)*.267*shoulders,1.343+.064*u**2,.183*depth*Math.cos(ang)+.019];
      k.rod('Cadena',last,point,.0049,gold,'metal',.0043,6);
      if(i<5)k.ball('Cuenta',point,[.007,.008,.007],gold,'patina');
      last=point;
    }
    jewel(k,'Fíbula',last,.024,shade,gold,s*.44);
  }
  k.rod('Colgante',[0,1.308,.197*depth+.012],[0,1.275,.204*depth+.01],.005,gold,'metal');
  k.shape('Lágrima',[0,1.227,.204*depth+.012],[[0,.003,.003],[.015,.016,.011],[.032,.011,.008],[.05,.003,.003]],
    stone,'crystal',null,7);
}

export function stitchedCuff(k,elbow,wrist,r,trim){
  const gold=realmOf(k.map.world)?.metal??'#bc9662';
  k.rod('Bocamanga',mid(elbow,wrist,.55),mid(elbow,wrist,.84),.091*r,trim,braid(gold),.084*r,14);
}

// Short folds wrap around the jaw, then turn into a panel over the chest.
// The loose end uses the same yarn with a narrower stitch pattern.
export function scarf(k,fit,shade,trim){
  const {depth,shoulders}=fit;
  const gold=realmOf(k.map.world)?.metal??'#bf995e';
  const loop=loft([[1.386,.185*shoulders,.141*depth,.019],[1.42,.176*shoulders,.149*depth,.012],
    [1.451,.143*shoulders,.133*depth,.012],[1.47,.141*shoulders,.132*depth,.01],
    [1.491,.115*shoulders,.097*depth,.008],[1.502,.088,.082,.008]],24,(p,uv,t,j)=>{
    const facing=Math.max(0,Math.cos(t));
    p[1]+=facing*(Math.sin(t+.72*j)*.017-.026)*(1-j*.16);
  });
  k.custom('Bufanda',[0,0,0],loop,trim,braid(gold));
  const tail=fabric(6,9,(u,v)=>{
    const d=1-v,t=u-.5;
    const x=(-.106+t*(.094+.015*d)+.05*d+.023*d*Math.sin(v*7))*shoulders;
    const y=1.412-.386*d+.051*t+.013*Math.sin(u*Math.PI);
    const z=(.174+.019*Math.cos(8*v)-.031*v**4+.011*Math.cos(u*7)+.014*Math.sin(13*d))*depth+.016;
    return [x,y,z];
  },[0,0,-.008]);
  k.custom('Bufanda caída',[0,0,0],tail,trim,['sash',1,1,{trim:gold}]);
  jewel(k,'Alfiler',[-.097*shoulders,1.396,.161*depth+.024],.031,shade,gold,-.23);
}

export function pendant(k,fit,shade){
  const {depth:d}=fit;
  const theme=realmOf(k.map.world);
  const gold=theme?.metal??'#bf995e';
  for(const s of [-1,1]){
    const p0=[s*.121,1.439,.118*d],p1=[s*.089,1.329,.188*d+.006],p2=[0,1.209,.208*d];
    k.rod('Cordón',p0,p1,.005,gold,'metal');
    k.rod('Cordón',p1,p2,.005,gold,'metal');
  }
  jewel(k,'Sello',[0,1.204,.21*d],.038,theme?.jewel??shade,gold);
}

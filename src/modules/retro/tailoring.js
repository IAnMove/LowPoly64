import { isPainted } from '../shared/game-art.js';
import { loft, tint } from './kit.js';
import { realmOf } from './realms.js';
import { garmentCut } from './body-fields.js';
import { fabric } from './cloth.js';
import { jewel, scarf } from './portrait-garb.js';

const origin=[0,0,0];
const braid=(gold,n=2)=>['galloon',n,1,{trim:gold}];
export const tailored=a=>(a.outfit==='overcoat'||a.outfit==='tunic')&&
  (isPainted(a.world?.art)||a.hem!=null||a.flare!=null||a.outfit==='overcoat'&&a.collar!=null);

// A single flared pattern, with a different extent for a stride or bent
// knees. Attach the hem braid and centre tape to the very same function
// as the cloth so that changing flare does not bury them in the coat.
export function panelCoat(k,a,fit,frame,shade,trim){
  const {hem,flare}=garmentCut(a);
  const {hips,waist,depth,seated}=fit;
  const depthShift=Math.max(0,frame.stride-.06);
  const bottom=seated?.779:Math.max(.138-frame.low,.845-hem*(.694+frame.low));
  const top=1.018;
  const angle=Math.abs(a.lean??0)*Math.PI/180;
  const length=Math.max(.083,top-bottom-.14*angle);
  const gold=realmOf(k.map.world)?.metal??'#bb9856';
  const low=a.era==='ps1'||a.detail===false;
  const toggles=a.outfit==='overcoat';
  const front=seated?.4:.189*depth+depthShift*.83;
  const spread=Math.max(.235*hips,(a.stance?.width??.24)*.5+.082);
  function drape(t,v,rise=0){
    const c=Math.cos(t),s=Math.sin(t),u=1-v;
    const wave=Math.cos(t*10)+.39*Math.cos(17*t+.3);
    const fold=wave*(.003+.012*u*(.46+flare));
    const flareAt=Math.pow(u,1.8);
    const hip=Math.min(1,u*length/.153);
    const width=.238*waist+hip*(.257*hips-.238*waist)+
      (spread-.235*hips+.031+.189*flare)*flareAt;
    const radius=.17*depth+hip*.015+(front+.092*flare-.185*depth)*flareAt;
    const cut=.062*Math.pow(Math.max(c,0),12)+.021*s*s;
    const lift=(.009+.016*flare)*Math.cos(8*t)+(toggles?cut:-.036*c);
    const y=top-length*u+u**3*lift;
    return [(width+fold+rise)*s,y,(radius+fold+rise)*c+(seated?.222:.022)*u*u];
  }
  const rings=[0,.07,.29,.63,.84,.945,1];
  function shell(name,levels,dye,material,offset=0){
    const rows=levels.map(v=>[v,1,1]);
    const geom=loft(rows,low?20:48,(p,uv,t,j)=>{
      const [x,y,z]=drape(t,levels[j],offset);
      p[0]=x;p[1]=y;p[2]=z;
    });
    k.custom(name,origin,geom,dye,material);
  }
  const panel=a.fabric?['wool',1,1,{finish:a.fabric}]:a.world?.theme?'damask':'wool';
  shell('Faldón plisado',rings,shade,panel);
  const edge=Math.min(.29,.076/length);
  // Remove both end caps of the trim: they would overlap the garment.
  const seam=loft([[0,1,1],[.5,1,1],[1,1,1]],low?20:48,(p,uv,t,j)=>{
    const point=drape(t,.006+edge*j*.5,.004);
    p[0]=point[0];p[1]=point[1];p[2]=point[2];
  });
  seam.faces.length=(low?20:48)*4;
  k.custom('Galón del bajo',origin,seam,tint(shade,1.25),braid(gold,4));
  if(toggles){
    const overlap=fabric(5,12,(u,v)=>drape(.029+(u-.5)*.257,v,.005),[0,0,-.006]);
    k.custom('Tapeta',origin,overlap,tint(shade,.68),braid(gold,1));
  }
}

export function tailoredNeck(k,a,fit,shade,trim){
  const {collar}=garmentCut(a);
  const t=realmOf(k.map.world),gold=t?.metal??'#bc9662';
  const {depth:d,shoulders:w}=fit;
  const small=k.map.era==='ps1';
  if(collar==='scarf')scarf(k,fit,shade,trim);
  else{
    // Raised back and an open throat. Fitted pleats pass in front of
    // the chest but clear a turning chin and the lower corners of the jaw.
    const tall=collar==='stand';
    const collarMesh=loft([[1.377,.243*w,.152*d],[1.417,.217*w,.151*d],
      [1.459,.141*w,.115*d],[1.498,.096,.089],[1.542,.112,.104]],small?14:32,(p,uv,t,j)=>{
      const front=Math.max(0,Math.cos(t));
      const height=tall?.063:.021;
      p[1]+=(height*(1-front)-front**3*.114)*j/4;
      p[2]-=.016*(1-front);
    });
    k.custom('Cuello de gala',origin,collarMesh,tint(shade,.68),braid(gold,3));
    for(const s of [-1,1]){
      const flap=fabric(7,14,(u,v)=>{
        // Each side rolls from the front seam onto the shoulder.
        const m=1-v,roll=Math.sin(Math.PI*m);
        const outer=(tall?.082:.118)*Math.sin(v*Math.PI*.85);
        const x=s*((.081*v+.012)+outer*(s<0?1-u:u))*w;
        const y=1.091+.387*v+.031*(s<0?1-u:u)*roll;
        const z=(.174+.022*roll-.071*v**3-.037*((s<0?1-u:u)**2)*v)*d+.012*Math.sin(u*Math.PI);
        return [x,y,z];
      },[0,0,-.008]);
      k.custom('Solapa bordada',origin,flap,tall?tint(shade,1.36):trim,braid(gold,1));
    }
    const bead=tall?.034:.024;
    jewel(k,'Broche de cuello',[0,1.408,.174*d+.01],bead,trim,gold);
    if(!small){
      k.rod('Cadena fina',[0,1.395,.177*d],[0,1.336,.198*d],.0032,gold,'metal');
      k.shape('Piedra de cuello',[0,1.314,.198*d],[[-.026,.001,.001],[0,.016,.009],[.018,.009,.006],[.026,.003,.003]],trim,'crystal',null,7);
    }
  }
  const color=t?.metal??tint(trim,.88);
  for(let i=0;i<3;i++){
    const y=1.273-i*.093;
    k.ball('Botón',[.012,y,.173*d+.004],[.012,.013,.008],color,'patina');
  }
}

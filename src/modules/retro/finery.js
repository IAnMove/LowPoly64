import { loft, tint } from './kit.js';
import { realmOf } from './realms.js';
import { jewel } from './portrait-garb.js';

// Thin chain, gem and ear cuff belong to the head transform. A long ear
// protruding through a hood takes the cuff on its exposed outer third.
export function earrings(k,actor,width,accent){
  const elf=['pointed','long','droop'].includes(actor.ears);
  const t=realmOf(k.map.world),gold=t?.metal??'#f1c475';
  for(const s of [-1,1]){
    const long=actor.ears==='long',droop=actor.ears==='droop';
    const wide=actor.hat==='hood'&&elf;
    const x=s*(wide?.07*width+(long?.113:droop?.094:.08):.099*width);
    const y=wide?(droop?.051:.129):.084;
    const z=wide?-.014:elf?.021:.012;
    const length=wide?.054:.046;
    k.ball('Cierre de pendiente',[x,y,z],[.008,.009,.007],gold,'patina');
    k.rod('Cadena de pendiente',[x,y,z],[x,y-length*.71,z+.004],.0023,gold,'metal',.002,6);
    k.shape('Lágrima',[x,y-length,z+.004],[
      [-.014,.001,.001],[-.003,.009,.009],[.005,.009,.009],[.014,.003,.003],
    ],t?.jewel??accent,'crystal',null,7);
    k.cylinder('Montura',[x,y-length+.009,z+.004],.006,.009,.005,gold,'patina',null,8);
  }
}

// Raised ceremonial embroidery. Each bell follows the arm angle and has
// a fitted lower edge. A gesture can raise either side independently without
// changing shoulder and hand coordinates in the animation.
// A soft shoulder board follows the slope of a modern work jacket.
// The ceremonial shell below is reserved for period costumes.
export function shoulderBoard(k,origin,side,width,base,accent){
  const [x,y,z]=origin;
  const rail=t=>[x+side*t*width,y+(.107-t*.18)*width,z+.008];
  const edge=[0,0,-side*.177];
  k.box('Hombrera',rail(-.016),[.158*width,.026*width,.102*width],tint(base,.71),'wool',edge);
  for(const t of [.014,.043])k.box('Galón',rail(t),[.012*width,.032*width,.106*width],accent,'enamel',edge);
  const pin=rail(-.067);
  pin[1]+=.016*width;
  k.cylinder('Botón de la hombrera',pin,.017*width,.018*width,.011*width,accent,'metal',edge,8);
}

export function epaulet(k,origin,side,arm,width,base,accent){
  const t=realmOf(k.map.world),gold=t?.metal??'#cfa470';
  const low=k.map.era==='ps1';
  const angle=Math.atan2(arm[0]-origin[0],origin[1]-arm[1]);
  const roll=Math.max(-.57,Math.min(.57,angle))*.46-side*.14;
  const radius=width*.124;
  const p=[origin[0]+side*.023,origin[1]+.017,origin[2]+.014];
  const transform=([x,y,z])=>[p[0]+x*Math.cos(roll)-y*Math.sin(roll),p[1]+y*Math.cos(roll)+x*Math.sin(roll),p[2]+z];
  function shell(name,tier,scale,c,print){
    const g=loft(tier,low?10:20,(v,uv,a)=>{
      const [x,y,z]=v;
      const flare=Math.pow(1-uv[1],1.7);
      const pleat=flare*(1+Math.cos(10*a));
      const factor=scale*radius*(1+pleat*.018);
      const drop=flare*(.031*Math.abs(Math.cos(a))+.009*pleat);
      v[0]=x*factor;v[1]=y*radius-drop;v[2]=z*factor;
    });
    k.custom(name,p,g,c,print,[0,0,roll]);
  }
  shell('Hombrera',[[-.71,.78,.85],[-.68,1.05,1.05],[-.3,1.03,1.07],[.28,.97,1],[.48,.65,.82],[.55,.21,.23]],1,tint(base,.88),['galloon',3,1,{trim:gold}]);
  shell('Sobrehombro',[[-.19,.96,.96],[-.13,1.05,1.08],[.15,1.035,1.075],[.58,.85,.96],[.82,.56,.67],[.91,.12,.19]],1.05,accent,['galloon',2,1,{trim:gold}]);
  shell('Filete de hombro',[[-.14,1.05,1.08],[-.052,1.055,1.088]],1.065,gold,'patina');
  jewel(k,'Medallón de hombro',transform([0,.034,radius*1.094]),width*.033,t?.jewel??base,gold,side*.19);
  if(!low)for(let i=-1;i<=1;i++){
    const a=side*(1.46+i*.42);
    const at=transform([radius*1.08*Math.sin(a),-.069,radius*1.09*Math.cos(a)]);
    const to=at.map((v,j)=>v+[side*.01,-.091+Math.abs(i)*.027,.007][j]);
    k.rod('Fleco',at,to,.005,gold,'metal',.007,7);
    k.ball('Cuenta del fleco',to,[.008,.009,.008],accent,'patina');
  }
}

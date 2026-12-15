import { townhouse, lantern } from './townhouse.js';
import { loft, tint } from './kit.js';
const white='#fbf8ff', ink='#34303d', steel='#aaa3a0', red='#b53d32', tau=Math.PI*2;
export function exterior(k,spec,rng,winter) {
  const {kind,color,label,y,finish}=spec;
  if(kind==='apartment'&&(spec.size||spec.roofShape)){
    townhouse(k,spec,winter);
    return true;
  }
  if(kind==='lamp'&&(spec.size||spec.height!=null||spec.radius!=null)){
    lantern(k,spec);
    return true;
  }
  const box=(...args)=>k.box(...args);
  const post=(x,z,h,top=.063,bottom=.084)=>k.cylinder('Poste',[x,h/2,z],top,bottom,h,'#52483f');
  if (kind==='pine'){
    k.cylinder('Tronco',[0,1.9,0],.106,.198,3.8,'#5e4944');
    const c=color??'#274842';
    // Jagged skirts with distinct silhouettes, including the tree line.
    for(let i=0;i<5;i++){
      const r=1.48-i*.218, y=.93+i*.94;
      const shape=loft([[0,r,r],[.24,r*.92,r*.92],[1.38,r*.41,r*.41],[2.28,.032,.032]],16,
        (p,uv,t,j)=>{
          if (j<2) {const f=.77+rng()*.33;p[0]*=f;p[2]*=f;p[1]+=rng()*.345;}
        });
      k.custom('Ramas',[0,y,0],shape,tint(c,.73+i*.109),'wool',[0,i*.53,0]);
      if(winter&&i>0) k.cylinder('Escarcha',[0,y+1.438,0],.041,r*.635,1.42,'#d7e6ea','snow',null,9);
    }
  } else if (kind==='birch') {
    k.cylinder('Abedul',[0,3.5,0],.026,.156,7,white,['birch',1,5]);
    for(let i=0;i<9;i++){
      const y=2.27+i*.404,dx=1.4*Math.cos(2.4*i),dz=1.4*Math.sin(2.4*i);
      k.rod('Rama',[0,y,0],[dx,y+1.8,dz],.052,'#877b75','birch',.013,5);
      k.rod('Ramita',[dx*.56,y+1.008,dz*.56],[dx*1.12,y+1.47,dz*1.19],.024,'#594e4d',null,.009,4);
    }
  } else if (kind==='cabin'||kind==='kiosk') {
    const home=kind==='cabin', w=home?6:3.75, d=home?4.8:2.9,h=home?2.945:2.5;
    const c=home?(color?tint(color,3.8):'#f0e2d3'):(color??'#497578');
    box('Base',[0,.162,0],[w+.08,.324,d+.08],'#938782','stone');
    box('Muro',[0,h/2+.1,0],[w,h-.2,d],c,home?['timber',2,2]:'wool');
    if(home){
      const params={vertices:[[-3,h,2.4],[3,h,2.4],[0,h+1.96,2.4],[-3,h,-2.4],[3,h,-2.4],[0,h+1.96,-2.4]],
        faces:[[0,1,2],[5,4,3],[2,5,3],[2,3,0],[1,4,5],[1,5,2],[3,4,1],[3,1,0]]};
      k.custom('Hastial',[0,0,0],params,c,'timber');
      for(const s of [-1,1]){
        box('Tejado',[1.64*s,h+.957,0],[4.086,.199,d+.59],winter?white:'#7f5042',winter?'snow':'wool',[0,0,-s*.594]);
        box('Alero',[1.64*s,h+.871,2.68],[4.084,.141,.129],'#664c46',null,[0,0,-s*.594]);
        for(const z of [-1.17,1.17]) box('Ventana',[s*(w*.5+.03),1.58,z],[1.22,1.42,.09],white,'pane',[0,Math.PI/2,0]);
      }
      box('Chimenea',[1.75,4.35,-1.23],[.56,1.75,.61],'#775348','stone');
      box('Chimenea',[1.75,5.17,-1.23],[.67,.22,.72],'#493938');
      for(const x of [-1.91,-.32])box('Ventana',[x,1.51,2.427],[1.16,1.441,.104],white,'pane');
      box('Puerta',[1.616,1.32,2.447],[1.077,2.273,.13],'#9fb5a4','timber');
      box('Peldaño',[1.616,.122,2.742],[1.322,.245,.624],'#9c8884','stone');
      box('Marco',[1.616,2.536,2.456],[1.28,.154,.172],'#8ba69d');
      k.ball('Pomo',[1.97,1.196,2.538],[.063,.077,.066],'#d19247');
    }else{
      box('Techo',[0,h+.075,0],[w+.39,.244,d+.4],winter?white:'#704b41',winter?'snow':'wool');
      const caption=finish?.text??label;
      box('Anuncio',[0,h-.23,d/2+.1],[w,.586,.26],'#25374b',caption?'text:'+caption:'wool').materialType='Basic';
      box('Escaparate',[0,1.31,d/2+.027],[3.3,1.157,.102],white,['pane',3,1]);
      box('Barra',[0,.795,d/2+.146],[3.44,.114,.383],ink);
    }
  } else if(kind==='apartment'){
    const c=color??white;
    box('Bloque',[0,12,0],[14,24,9],c,['flats',2,3]);
    for(const s of [-1,1]) {
      box('Galería',[s*3.601,12,4.964],[2.98,23.91,1.106],c,['balconies',1,3]);
      box('Cornisa',[0,23.989,s*4.631],[14.1,.235,1.802],winter?white:steel);
    }
    box('Portal',[0,1.359,4.634],[2.553,2.715,.472],ink);
    box('Puerta',[0,1.245,4.903],[1.56,2.47,.105],'#6c7776');
    box('Tejadillo',[0,2.836,5.1],[3.45,.213,2.32],steel,'stone');
  } else if(['car','van','bus'].includes(kind)) {
    const bus=kind==='bus', car=kind==='car',w=bus?2.57:car?1.8:2.08,d=bus?9.4:car?4.285:4.71;
    const h=bus?3.02:car?1.488:2.236;
    const c=color??(bus?'#32639d':car?'#a0482d':'#a39981');
    box('Carrocería',[0,.649,0],[w,.775,d],c,'wool');
    const cabD=car?d*.593:d-.04;
    box('Cristales',[0,(h+.885)*.5,0],[w-.13,h-.875,cabD],'#40404a');
    box('Techo',[0,h-.042,0],[w-.141,.127,cabD+.058],bus?white:c);
    for(const s of [-1,1]){
      const n=bus?6:2;
      for(let j=0;j<n;j++)
        box('Ventana',[s*(w/2-.05),(h+.92)*.5,(j+.5-n/2)*cabD/n],[cabD/n-.068,h-1.071,.048],
          '#a4a0a9','glass',[0,Math.PI/2,0]);
      for(const end of [-1,1]){
        const p=[s*w*.482,bus?.432:.324,end*d*.323];
        k.cylinder('Rueda',p,p[1],p[1],.213,'#23202a',null,[0,0,Math.PI/2]);
        k.cylinder('Llanta',[p[0]+s*.03,p[1],p[2]],p[1]*.606,p[1]*.606,.236,steel,null,[0,0,Math.PI/2]);
        box('Piloto',[end*w*.345,.68,s*(d/2+.022)],[w*.195,.2,.073],s>0?'#ffe9ae':red);
      }
      box('Luna',[0,(h+.927)/2,s*(cabD/2+.017)],[w-.226,h-1.05,.05],'#9599aa','glass');
      box('Parachoques',[0,.357,s*(d/2+.046)],[w+.049,.126,.133],steel);
      box('Matrícula',[0,.593,s*(d/2+.025)],[.613,.151,.047],ink,'text:'+(label??'B 734 MK'));
    }
    if(car)box('Capó',[0,1.006,1.676],[w-.074,.1,.888],c);
    if(bus)box('Línea',[0,1.075,0],[w+.026,.3,d+.023],white);
  } else if(kind==='lamp' && y>1.8){
    k.cylinder('Cable',[0,.58,0],.024,.024,1.16,ink);
    k.cylinder('Pantalla',[0,.064,0],.142,.374,.332,color??red);
    k.cylinder('Bombilla',[0,-.098,0],.322,.32,.034,'#fff1c1').materialType='Basic';
  } else if(kind==='pole'||kind==='lamp'){
    post(0,0,5.5);
    box('Brazo',[0,5.32,0],[2.3,.157,.15],ink);
    for(const s of [-1,1]) {
      if(kind==='lamp') k.ball('Luz',[s*.924,5.21,0],[.286,.181,.254],'#ffe7aa').materialType='Basic';
      else k.cylinder('Aislador',[s*.852,5.502,0],.091,.102,.235,white);
    }
  } else if(kind==='signal'){
    post(0,0,3.2);
    for(const s of [-1,1]){
      box('Cruz',[0,2.948,.065],[1.69,.184,.128],white,null,[0,0,s*.61]);
      k.cylinder('Semáforo',[s*.235,2.328,.115],.194,.194,.169,ink,null,[Math.PI/2,0,0]);
      k.ball('Luz',[s*.235,2.328,.201],[.143,.143,.05],s>0?'#f03222':'#881924');
    }
    for(let i=0;i<9;i++)box('Barrera',[(i+.5)*.49,1.123,.204],[.493,.184,.14],i%2?white:red);
  } else if(kind==='bridge'){
    box('Tablero',[0,.132,0],[3,.19,7.27],color??white,['timber',1,4]);
    for(const s of [-1,1]){
      box('Barandilla',[s*1.46,1.079,0],[.12,.128,7.33],ink);
      for(let i=-2;i<=2;i++)box('Barrote',[s*1.46,.57,i*1.73],[.123,1.13,.124],steel);
    }
  } else return false;
  return true;
}

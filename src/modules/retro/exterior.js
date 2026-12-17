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
  if(kind==='cabin'&&spec.separateRoof){
    // Use the entire authored height for the tower, leaving its custom
    // roof as a separate editable object rather than stacking two roofs.
    const trim=spec.trim??'#82413b',wall=color??'#f1d7bc';
    box('Torre',[0,1.5,0],[1.29,3,1.29],wall,spec.material??'stone');
    box('Zócalo',[0,.121,0],[1.43,.242,1.43],'#54414a','stone');
    box('Cornisa',[0,2.935,0],[1.47,.13,1.47],trim,'timber');
    box('Moldura',[0,2.66,0],[1.375,.12,1.375],trim,'timber');
    for(let i=0;i<4;i++){
      const s=Math.sin(i*Math.PI/2),c=Math.cos(i*Math.PI/2),a=[0,i*Math.PI/2,0];
      box('Marco',[.652*s,1.88,.652*c],[.436,.795,.061],trim,'timber',a);
      box('Ventana',[.689*s,1.88,.689*c],[.326,.681,.034],'#f4cb92','pane',a).materialType='Basic';
      box('Borde',[.684*s,1.46,.684*c],[.505,.094,.086],trim,null,a);
    }
    box('Puerta',[0,.62,.659],[.58,1.15,.048],'#52414b','timber');
    return true;
  }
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
    const arcade=!home && Boolean(k.map.world);
    const trim=spec.trim??'#cb8c49',panel=['shop-panel',1,1,{trim}];
    // Keep the editable print on the cladding instead of the foundation.
    box('Muro',[0,h/2+.1,0],[w,h-.2,d],c,home?['timber',2,2]:arcade?panel:'wool');
    box('Base',[0,.162,0],[w+.08,.324,d+.08],'#938782','stone');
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
      const caption=finish?.text??(spec.separateSign?null:label);
      const fascia=box('Anuncio',[0,h-.23,d/2+.1],[w,.586,.26],caption?'#25374b':c,
        caption?'text:'+caption:arcade?panel:'wool');
      if(caption||!arcade)fascia.materialType='Basic';
      const glass=['shop-glass',3,1,{trim}];
      const window=box('Escaparate',[0,1.31,d/2+.027],[3.3,1.157,.102],
        arcade?'#f8b96a':white,arcade?glass:['pane',3,1]);
      box('Barra',[0,.795,d/2+.146],[3.44,.114,.383],ink);
      if(arcade){
        window.materialType='Basic';
        for(const s of [-1,1]){
          const x=s*(w/2+.03);
          box('Pilar',[s*1.76,1.18,d/2+.07],[.13,1.74,.19],tint(c,.6),panel);
          box('Canto',[s*1.76,1.22,d/2+.172],[.033,1.45,.027],trim);
          box('Moldura',[0,h-.23+s*.265,d/2+.237],[w,.037,.023],trim);
          box('Postigo',[x,1.37,0],[.072,1.43,2.38],tint(c,.54),panel);
          box('Vidriera',[x+s*.045,1.4,0],[.069,1.05,1.84],'#fdb878',['shop-glass',2,1,{trim}]).materialType='Basic';
          box('Alféizar',[x+s*.035,.835,0],[.18,.091,2.12],trim,'timber');
          box('Dintel',[x+s*.035,1.974,0],[.184,.086,2.12],tint(c,.75),'timber');
          for(const j of [-1,0,1])box('Listón',[x+s*.081,1.39,j*.92],[.077,1.15,.058],tint(c,.5),'timber');
        }
        if(!caption) for(let i=0;i<7;i++){
          const x=(i-3)*.51;
          box('Cortina',[x,2.183,d/2+.242],[.474,.461,.043],i%2?c:tint(c,1.22),'canvas');
          box('Ribete',[x,2.025,d/2+.266],[.47,.038,.012],trim);
        }
      }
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
    const run=spec.dropLength??1.16;
    k.cylinder('Pantalla',[0,.064,0],.142,.374,.332,color??red,k.map.world?'canvas':null);
    k.cylinder('Cable',[0,run/2,0],.023,.023,run,ink);
    if(k.map.world){
      k.cylinder('Casquillo',[0,.235,0],.078,.112,.088,'#41282b','metal');
      k.cylinder('Aro',[0,-.091,0],.373,.378,.037,spec.trim??'#8b4936','metal');
    }
    k.cylinder('Bombilla',[0,-.098,0],.322,.32,.034,'#fff1c1').materialType='Basic';
  } else if(kind==='pole'||kind==='lamp'){
    post(0,0,5.5);
    box('Brazo',[0,5.32,0],[2.3,.157,.15],ink);
    for(const s of [-1,1]) {
      if(kind==='lamp') k.ball('Luz',[s*.924,5.21,0],[.286,.181,.254],'#ffe7aa').materialType='Basic';
      else k.cylinder('Aislador',[s*.852,5.502,0],.091,.102,.235,white);
    }
  } else if(kind==='signal'&&spec.streetSignal){
    // A suspended urban light has its origin at the lens. A regular
    // level crossing still uses the post's foot as its datum.
    const housing=color??'#292633',lamp=spec.trim??'#ff463b';
    k.cylinder('Luz',[0,.316,.172],.122,.122,.054,lamp,'opal',[Math.PI/2,0,0],12).materialType='Basic';
    k.cylinder('Soporte',[0,-y/2,-.067],.056,.087,y,'#504751','metal');
    k.cylinder('Pie',[0,.178-y,-.067],.096,.167,.356,'#403746','metal');
    box('Caja',[0,0,0],[.44,1.083,.326],housing,'metal');
    box('Marco',[0,0,.148],[.397,1.038,.036],'#ad8053','metal');
    for(let i=0;i<3;i++){
      const dy=.316*(1-i);
      k.cylinder('Visor',[0,dy,.171],.15,.15,.029,'#18182a',null,[Math.PI/2,0,0]);
      box('Visera',[0,dy+.14,.237],[.293,.026,.172],housing,'metal');
      if(i)k.cylinder('Luna',[0,dy,.181],.113,.113,.035,i===1?'#653c21':'#123637','glass',[Math.PI/2,0,0]);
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

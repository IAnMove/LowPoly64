import { glazedRoom } from './glazing.js';

// An open-faced room is visible from outside and can be orbited. The wall
// faces point inward. Each surface is a native mesh with its own editable UVs.
export function room(k,spec){
  if(spec.material==='glass')return glazedRoom(k,spec);
  const [width,height,depth]=spec.size??[8,3.2,7];
  const w=width/2,d=depth/2;
  const corners=[[-w,-d],[w,-d],[w,d],[-w,d]];
  const quad=(name,vertices,color,surface,u=1,v=1)=>{
    const uvs=[[0,0],[u,0],[u,v],[0,v]];
    k.custom(name,[0,0,0],{vertices,faces:[[0,1,2],[0,2,3]],uvs},color,surface);
  };
  const top=Math.min(.91,height*.32);
  const tiled=spec.material==='tiles'||(!spec.material&&k.map.world?.palette==='neon');
  const panel=tiled?'glazed':spec.material??'timber';
  const surface=tiled?'glazed':spec.material??'wallpaper';
  for(let i=0;i<4;i++){
    const [x,z]=corners[i],[xx,zz]=corners[(i+1)%4];
    const span=Math.hypot(x-xx,z-zz);
    const strip=(name,y,h,color,material,m=1,n=1)=>{
      quad(name,[[x,y,z],[xx,y,zz],[xx,h,zz],[x,h,z]],color,material,m,n);
    };
    strip('Rodapié',0,top*.091,'#4d3832','timber',span/2);
    strip('Panel',top*.091,top*.92,spec.trim??(tiled?'#7c99a1':'#af8167'),panel,span/1.53);
    strip('Moldura',top*.92,top,spec.trim??(tiled?'#546476':'#60483e'),tiled?'metal':'timber',span/1.8);
    strip(surface==='wallpaper'?'Papel pintado':'Revestimiento',top,height-.096,spec.color??(tiled?'#cfddd7':'#b5ae94'),surface,span/2,(height-top)/2);
    strip('Cornisa',height-.096,height,'#eddbbd','wool',span/2.5);
  }
  quad('Techo',[[-w,height,-d],[w,height,-d],[w,height,d],[-w,height,d]],tiled?'#c3cdd7':'#e3d8bd',tiled?'porphyry':'wool',width/3,depth/3);
}

export function indoorLamp(k,color){
  const c=color??'#776957';
  k.cylinder('Base',[0,.061,0],.25,.36,.122,c,'metal',null,14);
  k.rod('Pie',[0,.083,0],[0,2.52,0],.039,c,'metal');
  k.rod('Brazo',[0,2.46,0],[.57,2.87,0],.038,c,'metal');
  k.rod('Soporte',[.57,2.87,0],[.57,2.65,0],.03,c);
  k.cylinder('Pantalla',[.57,2.57,0],.112,.382,.317,c,'metal',null,14);
  k.cylinder('Interior',[.57,2.405,0],.36,.36,.012,'#fae3b4').materialType='Basic';
  k.ball('Bombilla',[.57,2.4,0],[.124,.087,.124],'#fff4c9').materialType='Basic';
}

export function cabinet(k,width,height,depth,color){
  const count=Math.max(2,Math.min(8,Math.round(width/.65))),span=width/count;
  for(let i=0;i<count;i++){
    const x=(i-(count-1)*.5)*span;
    k.box('Puerta',[x,height*.49,depth*.5],[span*.95,height*.84,.034],color??'#856355','timber');
    k.rod('Tirador',[x-span*.13,height*.79,depth*.5+.039],[x+span*.13,height*.79,depth*.5+.039],.017,'#c29d69');
  }
}

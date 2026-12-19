import { isPainted } from '../shared/game-art.js';
import { realmOf } from './realms.js';

// A ruled cloth panel, with separate front and lining and a narrow seam.
// The same grid supports hung fabric, asymmetric pennants, collars and hems.
export function fabric(columns,rows,point,offset){
  const vertices=[],faces=[],uvs=[];
  const stride=columns+1,count=stride*(rows+1);
  function quad(a,b,c,d){faces.push([a,b,c],[a,c,d]);}
  for(let side=0;side<2;side++)for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const u=i/columns,v=j/rows;
    const pos=point(u,v);
    vertices.push(side?pos.map((n,k)=>n+offset[k]):pos);
    uvs.push([u,v]);
    if(i&&j){
      const k=vertices.length-1,a=k-stride-1,b=k-stride;
      if(side)quad(a,k-1,k,b);
      else quad(a,b,k,k-1);
    }
  }
  for(let j=0;j<rows;j++){
    const left=j*stride,right=left+columns;
    quad(left,left+stride,left+stride+count,left+count);
    quad(right,right+count,right+stride+count,right+stride);
  }
  for(let i=0;i<columns;i++){
    const top=i+stride*rows;
    quad(i,count+i,count+i+1,i+1);
    quad(top,top+1,top+1+count,top+count);
  }
  return {vertices,faces,uvs};
}

const wave=Math.sin;
export function hungCloth([w,h,d],cut='square',low=false){
  return fabric(low?6:10,low?4:6,(u,v)=>{
    const y=cut==='fork'?(v+(1-v)*(1-Math.abs(2*u-1))*.31):v;
    const edge=cut==='triangle'?u*(1-.98*v):u;
    const bend=.77*wave(v*Math.PI)*wave(u*Math.PI)+.16*wave(4*u*Math.PI)*wave(v*2.7);
    return [(edge-.5)*w,(y-.5)*h,d*bend];
  },[0,0,-Math.min(.012,w*.01,h*.01,d*.41)]);
}

export function travelingCloth(k,fit,accessories,accent,fastened=false){
  const {shoulders,depth,seated}=fit;
  const back=accessories.includes('backpack'),cape=accessories.includes('cape');
  if(cape){
    const len=seated?.45:.96;
    const cut=fabric(10,6,(u,v)=>{
      const drop=1-v,t=u*2-1;
      const x=t*(.211*shoulders+.215*drop)+.21*drop*drop;
      const y=1.431-len*drop+.055*drop*wave(u*7)+.062*Math.abs(t)*drop;
      const z=-depth*.137-.11*drop-.28*drop**3+
        .075*t*t+.052*wave(6*u*Math.PI)*(.27+.67*drop);
      return [x,y,z];
    },[0,0,-.013]);
    const coat=realmOf(k.map.world)?'heraldry':['canvas',1,1,{part:true,finish:{pattern:'stripe',tiles:1,ink:'#e3ae5e',wear:.06}}];
    k.custom('Capa',[0,0,0],cut,accent,coat);
    if(!isPainted(k.map.world?.art)||!fastened)for(const s of [-1,1]){
      k.rod('Broche',[s*.172*shoulders,1.42,-.082],[s*.145*shoulders,1.427,.093],.044,accent,'wool');
      k.ball('Disco',[s*.145*shoulders,1.413,.109],[.041,.039,.023],'#e9b554','metal');
    }
  }
  if(!accessories.includes('scarf')||(!k.map.world&&!cape))return;
  // The tail clears a pack instead of vanishing inside it, and stays
  // attached to the same torso even when the actor twists or leans.
  const rich=isPainted(k.map.world?.art);
  const length=rich?(seated?.42:.72):seated?.54:.89;
  const scarf=fabric(12,rich?5:2,(u,v)=>{
    if(rich){
      const x=-.078-u*length;
      const y=1.458+(v-.5)*(.074+.084*u)+.056*wave(u*7.7)-.32*u+.041*u*v;
      const z=-.082-u*(back?.55:.41)+.042*wave(u*8)+.035*v+.019*wave(v*8);
      return [x,y,z];
    }
    const x=-.078-u*length;
    const y=1.49+(v-.5)*(.079+.051*u)+.088*wave(u*8.6)-.13*u;
    const z=-.082-u*(back?.55:.39)+.033*wave(u*9)+.024*v;
    return [x,y,z];
  },[0,0,.011]);
  k.custom('Pañuelo al viento',[0,0,0],scarf,accent,rich?'galloon':'canvas');
}

export function tunic(k,fit,shade,trim){
  const {hips,waist,depth,seated,length}=fit;
  const y=seated?.827:.62+length;
  k.shape('Faldón',[0,0,0],[[y,.294*hips,.233*depth],[.884,.269*hips,.19*depth],[1.012,.231*waist,.155*depth]],shade,'canvas');
  k.shape('Cenefa',[0,0,0],[[y+.011,.296*hips,.235*depth],[y+.062,.292*hips,.232*depth]],trim,'canvas');
  k.shape('Gola',[0,0,0],[[1.377,.234*fit.shoulders,.169*depth],[1.462,.177,.144],[1.505,.112,.114]],trim,'canvas');
  k.rod('Cordón',[-.08,1.413,.157*depth],[0,1.276,.178*depth],.008,'#d7ad63');
  k.rod('Cordón',[.08,1.413,.157*depth],[0,1.276,.178*depth],.008,'#d7ad63');
  k.ball('Medallón',[0,1.266,.178*depth],[.042,.051,.016],'#f4c064','metal');
  k.ball('Esmalte',[0,1.266,.191*depth],[.021,.031,.011],trim,'crystal');
}

import { tint } from './kit.js';
import { workCut } from './workwear.js';

// A thin curved brim, closed on the underside and at both tips. Front
// and rear edges share the same crown width across all head proportions.
function brim(w,long,steps){
  const vertices=[],faces=[],uvs=[];
  const stride=steps+1;
  for(let j=0;j<4;j++)for(let i=0;i<=steps;i++){
    const t=i/steps*2-1;
    const edge=j===1||j===2;
    const bend=1-t*t;
    const x=t*.106*w;
    const z=.05+bend*(edge?long:.034)+(edge?.004:0);
    const y=.188-.014*t*t-(edge?.002*bend:0)-(j>=2?.008:0);
    vertices.push([x,y,z]);uvs.push([i/steps,j===0||j===3?0:1]);
  }
  for(let j=0;j<4;j++)for(let i=0;i<steps;i++){
    const a=j*stride+i,b=((j+1)%4)*stride+i;
    faces.push([a,b,a+1],[a+1,b,b+1]);
  }
  for(const i of [0,steps]){
    const a=i,b=i+stride,c=i+2*stride,d=i+3*stride;
    if(i===0)faces.push([a,c,b],[a,d,c]);
    else faces.push([a,b,c],[a,c,d]);
  }
  return {vertices,faces,uvs};
}

export function makeCap(k,a,width,shade,trim){
  const cut=workCut(a);
  const peaked=a.hat==='peaked'||(a.hat==='cap'&&cut==='jacket');
  const flat=a.hat==='flat'||(a.hat==='cap'&&cut==='overalls');
  const w=Math.min(1.09,Math.max(1,width)),c=shade,ink=tint(c,.32);
  const low=a.era==='ps1';
  const rows=peaked?
    [[.164,.106,.114],[.207,.11,.119],[.235,.133,.137,.011],[.267,.128,.139,.014],[.293,.085,.098,.014],[.298,.033,.044,.014]]:
    flat?[[.166,.105,.112],[.197,.113,.126],[.216,.128,.149,.023],[.237,.124,.144,.022],
      [.27,.09,.112,-.007],[.288,.057,.063,-.018],[.292,.017,.024,-.016]]:
      [[.164,.104,.114],[.21,.111,.122],[.249,.097,.113],[.279,.068,.084],[.295,.025,.038]];
  k.shape('Copa',[0,0,0],rows.map(([y,x,z,d])=>[y,x*w,z,d]),c,'wool',null,16);
  k.cylinder('Cinta de la gorra',[0,.184,0],.115,.11,.038,ink,'wool',null,16).scale=[w,1,1.087];
  k.custom('Visera',[0,0,0],brim(w,peaked?.143:flat?.127:.145,low?8:14),tint(c,.44),'leather');
  if(peaked){
    k.cylinder('Cordón de la gorra',[0,.199,.001],.116,.116,.008,trim,'metal',null,16).scale=[w,1,1.094];
    for(const s of [-1,1]){
      k.ball('Botón de la visera',[s*.096*w,.198,.068],[.009,.009,.009],trim,'metal');
      k.rod('Ala de insignia',[s*.012,.243,.152],[s*.045,.252,.146],.009,trim,'metal',.003,6);
    }
    k.ball('Insignia',[0,.244,.152],[.02,.024,.005],trim,'metal');
    k.ball('Esmalte',[0,.244,.157],[.012,.015,.003],ink);
  }else{
    const tone=tint(c,1.46);
    k.ball('Botón superior',[0,.292,flat?-.016:0],[.015,.009,.015],tone,'wool');
    if(a.detail!==false)for(const s of [-1,1]){
      if(flat){
        const p=[s*.047*w,.214,.16];
        k.rod('Costura de gorra',p,[s*.042*w,.25,.136],.0024,tone);
        k.rod('Costura de gorra',[s*.042*w,.25,.136],[s*.021*w,.29,.036],.0024,tone);
      }else k.ball('Ventilación',[s*.093*w,.235,.059],[.006,.006,.006],ink);
    }
  }
}

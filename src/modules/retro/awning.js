// The raised version is mounted by its lower strut. A free-standing one
// starts on the floor. Size applies to the complete canopy, not one stripe.
export function canopy(spec) {
  const raised=(spec.y??0)>1.5;
  const [w,h,d]=spec.size??[3.24,raised?.49:2.76,2.35];
  const tilt=Math.atan2(Math.min(.144*d,h*.43),d);
  const c=Math.cos(tilt),s=Math.sin(tilt),t=Math.min(.05,h*.102,d*.092);
  const span=(d-t*s)/c,center=h-(span*s+t*c)/2;
  const underside=z=>center-z*s/c-t/(2*c);
  return {w,h,d,t,tilt,span,center,underside,raised};
}

export function makeAwning(k,spec) {
  const {w,h,d,t,tilt,span,center,underside,raised}=canopy(spec);
  const c=spec.color??'#ad3941',b=spec.trim??'#eacd91';
  const skin=spec.material && spec.material!=='canvas'?spec.material:['canopy',1,1,{trim:b}];
  // The main surface always goes first for finish / glow / opacity.
  k.box('Lona',[0,center,0],[w,t,span],c,skin,[tilt,0,0]);
  const hem=Math.min(.195,h*.195,w*.072),front=d*.5;
  const lip=Math.min(w*.009,d*.042,hem*.53);
  const edge=underside(front-lip/2);
  for(let i=0;i<8;i++){
    const ink=i%2?c:b;
    k.box('Volante',[(i-3.5)*w/8,edge-hem*.43,front-lip/2],[w/8,hem,lip],ink,'canvas');
  }
  k.box('Dobladillo',[0,edge-hem*.79,front-lip*.31],[w,hem*.108,lip*.62],b,'canvas');
  const r=Math.min(w*.012,d*.015,h*.051);
  for(const s of [-1,1]){
    const x=s*w*.42;
    if(raised) {
      if(spec.brace){
        const {drop,back}=spec.brace;
        const beam=Math.min(.052,w*.016,d*.066);
        k.rod('Montante',[x,-drop-.04,back],[x,underside(back),back],beam,b,'boards');
        k.rod('Tornapunta',[x,-drop*.54,back],[x,underside(d*.31),d*.31],.73*beam,c,'boards');
      }
      const z=-d*.443;
      k.cylinder('Ménsula',[x,underside(z)/2,z],r,r,underside(z),'#58343a','metal',null,7);
      k.rod('Escuadra',[x,r,z],[x,underside(d*.31),d*.31],r*.77,'#977764','metal');
    } else {
      k.cylinder('Soporte',[x,underside(0)/2,0],r,r,underside(0),'#856b53','metal',null,7);
    }
    k.rod('Varilla',[x,underside(-d*.449),-d*.449],[x,underside(.452*d),.452*d],r*.69,'#59403d','metal');
  }
}

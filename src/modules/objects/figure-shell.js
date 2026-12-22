// A shell carried on the back. It is measured from the trunk, so it always
// rests on it: a dome over whoever walks on four legs, or behind the back of
// whoever stands, and a coil for a snail.
export const shells=['round','spiral'];

export function shell({word='round',size:[tall]=[],color,rim,four,H,W,D,base,at}){
  const out=[],put=(id,c,body)=>out.push([id,c,body]),mid=base+H/2,top=base+H,k=Math.max(.4,Math.min(2,(tall??H)/H));
  if(word==='spiral'){
    const R=(four?.62:.7)*H*k,y=four?top+R*.5:base+.62*H+R*.1,z=four?-.12*D:-.4*D-R*.55,knots=[];
    for(let i=0;i<=12;i++){const a=-.9+i/12*3.5*Math.PI,r=R*(.74-.6*i/12);knots.push(at([0,y+Math.sin(a)*r,z+Math.cos(a)*r,R*(.72-.3*i/12)]));}
    put('shell',color,'path '+knots.join(' '));
    put('shellRim',color,'ball '+at([0,y,z])+' '+at([R*.95,R*1.05,R*1.05]));
    return {strokes:out,back:four?[0,y+R,z]:[0,y,z-R],width:R*.36};
  }
  if(four){
    const row=([y,w,d])=>at([0,top+y*H*k,-.05*D,w*W,d*D]);
    put('shell',color,'Y '+[[-.42/k,1.24,1.02],[-.1/k,1.3,1.06],[.12,1.12,.92],[.27,.74,.62],[.35,.26,.24]].map(row).join(' '));
    if(rim)put('shellRim',rim,'Y '+[[-.44/k,1.2,1],[-.36/k,1.42,1.15],[-.27/k,1.44,1.17],[-.2/k,1.3,1.06]].map(row).join(' '));
    return {strokes:out,back:[0,top+.35*H*k,-.05*D]};
  }
  const y=base+.5*H,row=([z,w,h])=>at([0,y,-z*D,w*W,h*H]);
  put('shell',color,'Z '+[[.5+.62*k,.3,.3],[.5+.48*k,.8,.8],[.5+.24*k,1.14,1.12],[.42,1.28,1.24],[.24,1.1,1.1]].map(row).join(' '));
  if(rim)put('shellRim',rim,'Z '+[[.48,1.28,1.24],[.42,1.42,1.36],[.33,1.42,1.36],[.26,1.2,1.2]].map(row).join(' '));
  return {strokes:out,back:[0,y,-(.5+.62*k)*D]};
}

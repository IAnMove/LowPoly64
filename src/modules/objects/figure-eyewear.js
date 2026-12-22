// What a face can wear without losing its expression. Everything is measured
// from the eyes and the head. A visor and a patch cover eyes, a mouthmask
// covers the mouth, and the drawing on the skin leaves out what is covered.
// A mask is painted around the eyes, as raccoons, thieves and heroes wear it.
export const eyewears=['glasses','goggles','monocle','visor','patch','mask','mouthmask'];

export function eyewear({word='glasses',size:[tall]=[],color,eye:{x,y,z,w,h},crown:[,cy,cz],hh,hw,hd,snout,hair,at}){
  const out=[],put=(id,c,body)=>out.push([id,c,body]),slices=rows=>'Y '+rows.map(at).join(' ');
  const round=v=>Math.sqrt(Math.max(.04,1-(v/.56)**2)),path=points=>'path '+points.map(at).join(' ');
  // A strap around the skull that rises by lift behind the head.
  const strap=(high,low,thick,k=hair?1.13:1.03)=>path([0,1,2,3,4,5,6,7,8].map(i=>{const a=i*Math.PI/4,s=Math.sin(a),v=(high+low)/2+(high-low)/2*Math.cos(a);return [Math.cos(a)*.5*hw*k*round((v-cy)/hh),v,cz+s*.5*hd*k*round((v-cy)/hh),thick];}));
  if(word==='visor'){
    const s=(tall??.4*hh)/hh,mid=(y-cy)/hh;
    put('eyewear',color,slices([-.5,-.42,0,.42,.5].map((v,i)=>{const at0=mid+v*s,k=round(at0)*(i%4?1:.94);return [0,cy+at0*hh,cz+.09*hd,1.04*hw*k,1.02*hd*k];})));
    return {strokes:out,eyes:[]};
  }
  if(word==='mask')return {strokes:out,eyes:[1,-1],mask:{h:Math.max(h*.95,.15*hh)}};
  if(word==='mouthmask'){
    put('eyewear',color,slices([[-.54,.46],[-.42,.8],[-.24,1.03],[-.06,1.07]].map(([v,k])=>[0,cy+v*hh,cz+.05*hd,k*hw,k*1.03*hd])));
    if(snout){const l=snout.z-cz-.3*hd;put('eyewearSnout',color,'Z '+[[0,1.42,1.2],[.5,1.2,1],[.84,.9,.78]].map(([v,a,b])=>at([0,snout.y,cz+.3*hd+v*l,a*snout.w,b*snout.w])).join(' '));}
    return {strokes:out,eyes:[1,-1],mouth:false};
  }
  if(word==='patch'){
    put('eyewear',color,'ball '+at([x,y,z+.1*h])+' '+at([Math.max(w*1.5,.3*hw),Math.max(h*1.3,.28*hh),h*.7]));
    put('eyewearStrap',color,strap(y+.02*hh,y+.3*hh,Math.max(1.3,.05*hh)));
    return {strokes:out,eyes:[-1]};
  }
  const crisp=['eyewear','eyewearBridge','eyewearArm','eyewearChain'],thick=Math.max(1.3,({goggles:.1,monocle:.07}[word]??.045)*hw),r=Math.max(w,h)*(word==='goggles'?.8:.74),front=z+.42*h;
  const ring=side=>path([0,1,2,3,4,5,6,7,8].map(i=>{const a=i*Math.PI/4,u=Math.cos(a)*r;return [side*(x+u),y+Math.sin(a)*r,front-Math.max(0,u)*.45,thick];}));
  if(word==='monocle'){
    put('eyewear',color,ring(1));
    put('eyewearChain',color,path([[x+r*.8,y-r*.5,front-.3*r,1.2],[x+r*1.2,y-.5*hh,z-.1*hd,1.2]]));
    return {strokes:out,eyes:[1,-1],crisp};
  }
  put('eyewear*',color,ring(1));
  put('eyewearBridge',color,path([[-Math.max(1,x-r),y+.1*r,front,thick],[Math.max(1,x-r),y+.1*r,front,thick]]));
  if(word==='goggles')put('eyewearStrap',color,strap(y+.04*hh,y+.06*hh,Math.max(2,.09*hh)));
  else put('eyewearArm*',color,path([[x+r*.96,y+.16*r,front-.45*r,1.3],[.52*hw,y+.1*r,cz+.02*hd,1.3]]));
  return {strokes:out,eyes:[1,-1],crisp};
}

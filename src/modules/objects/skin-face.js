// Eyes and mouth drawn as smooth shapes, at any resolution. u and v run from
// -1 to 1 across the eye, u towards the temple. Colours are 0 to 255.
const clamp=x=>Math.max(0,Math.min(1,x));
const step=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
export const luma=c=>.3*c[0]+.59*c[1]+.11*c[2];
export const blend=(out,c,k)=>{if(k>0)for(let a=0;a<3;a++)out[a]+=(c[a]-out[a])*Math.min(1,k);};
const tone=(c,k)=>c.map(v=>Math.min(255,v*k));
const toward=(c,d,k)=>c.map((v,a)=>v+(d[a]-v)*k);

export const moods=Object.freeze({
  // Height of the upper lid at the centre, its slope, the lower lid and the brow.
  calm:[.86,-.04,-1,1.56,.02],wide:[1.05,0,-1.1,1.72,.08],sleepy:[.18,-.1,-.9,1.42,-.06],
  angry:[.6,.42,-.8,1.2,.5],happy:[.92,0,-.34,1.66,.04],sad:[.62,-.34,-.95,1.5,-.42],
});

// Paints over out, which already holds the colour of the face.
export function drawEye(out,u,v,side,{white,iris,line,brow,mood='calm',aspect=1,soft=.05}){
  const r=Math.hypot(u,v),skin=[out[0],out[1],out[2]],[lid,slope,low,high,tilt]=moods[mood];
  if(brow){
    const t=(u+1.02)/2.1,mid=high+tilt*u-.2*(u-.05)**2,w=.2*(1-.62*clamp(t))*(t<0||t>1?0:1);
    if(w)blend(out,brow,1-step(w-soft,w+soft,Math.abs(v-mid)));
  }
  if(r>1.5)return;
  // The socket is a little darker than the rest of the face.
  blend(out,tone(skin,.74),.4*(1-step(1,1.4,r)));
  const lash=1+(v>-.1?.1+.09*clamp(u+.4):.05),upper=lid+slope*u-.16*u*u;
  if(!white){
    // One dark glossy ball.
    blend(out,line,1-step(1-soft,1+soft,r));
    if(r<1.02){
      blend(out,toward(line,iris,.5),.75*step(.1,-.85,v)*(1-step(.7,.98,r)));
      gloss(out,u*side*aspect,v,.9,soft);
    }
    return;
  }
  // A raised lower lid hides the lower lashes too.
  const under=1-step(low+.22*u*u-soft,low+.22*u*u+soft,v);
  blend(out,line,(1-step(lash-soft,lash+soft,r))*(1-(low>-.7?under:0)));
  const inside=1-step(.96-soft,.96+soft,r);
  if(inside>0){
    const eye=tone(white,1-.34*step(upper-.55,upper,v)-.14*r*r);
    const a=(u+.1)*aspect,b=v+.02,R=.72,q=Math.hypot(a,b)/R;
    if(q<1.2){
      const dark=luma(iris)<52,angle=Math.atan2(b,a);
      const glow=toward(tone(iris,.55),toward(tone(iris,1.35),[255,250,225],.16),step(.75,-.8,b/R));
      const color=dark?toward(iris,[120,96,90],.3*step(.3,-.9,b/R)):tone(glow,1+.09*Math.sin(angle*13)*step(.35,.7,q));
      blend(color,tone(iris,.28),step(.74,.96,q));
      blend(color,[14,11,18],1-step(.46-soft/R,.46+soft/R,q));
      blend(eye,color,1-step(1-soft/R,1+soft/R,q));
    }
    gloss(eye,(u+.1)*side*aspect,v+.02,.72,soft);
    blend(out,eye,inside);
    // Lids are folds of the same skin, so they take its colour.
    const cover=step(upper-soft,upper+soft,v);
    blend(out,tone(skin,.93+.1*step(upper,1,v)),inside*Math.max(cover,under));
    blend(out,line,inside*(1-step(.07,.07+2*soft,Math.abs(v-upper))));
    blend(out,tone(skin,.45),inside*.8*(1-step(.03,.03+2*soft,Math.abs(v-low-.22*u*u))));
  }
}
// The same eye with its lids closed.
export function drawLid(out,u,v,{line,soft=.05}){
  const r=Math.hypot(u,v),skin=[out[0],out[1],out[2]];
  blend(out,tone(skin,1.07),.8*(1-step(.5,1.05,Math.hypot(u,v-.2))));
  blend(out,tone(skin,.68),.8*(1-step(.04,.05+2*soft,Math.abs(v-.62+.3*u*u)))*(1-step(.8,1,Math.abs(u))));
  blend(out,line??tone(skin,.25),(1-step(.09,.1+2*soft,Math.abs(v+.42-.4*u*u)))*(1-step(.98,1.08,Math.abs(u))));
  blend(out,tone(skin,.74),.4*(1-step(1,1.4,r))*step(.8,1,r));
}
function gloss(out,x,y,R,soft){
  blend(out,[255,255,255],1-step(.27*R-soft,.27*R+soft,Math.hypot(x+.34*R,y-.4*R)));
  blend(out,[255,255,255],.65*(1-step(.13*R-soft,.13*R+soft,Math.hypot(x-.38*R,y+.4*R))));
}

// x runs from -1 to 1 across the mouth and y is measured in half widths.
export function drawMouth(out,x,y,{color,bend=.2,open=0,teeth=true,soft=.05}){
  const k=Math.abs(x);
  if(k>1.25)return;
  const mid=bend*(x*x-.35),t=clamp(1-x*x),skin=[out[0],out[1],out[2]];
  const line=.055+.05*t,gap=open*Math.sqrt(t),d=y-mid;
  blend(out,tone(skin,.8),.5*(1-step(.02,.3,Math.abs(d+gap+.2)))*t);
  if(gap>.03&&k<1){
    const inside=step(-gap-soft,-gap+soft,d)*(1-step(-soft,soft,d)),dark=tone(color,.42);
    if(teeth)blend(dark,[250,244,228],step(-.3*open-soft,-.3*open+soft,d)*step(.02,.2,t));
    blend(dark,[214,98,98],1-step(.5,.62,Math.hypot(x*.9,(d+gap)/(open||1))));
    blend(out,dark,inside);
    blend(out,color,1-step(line*.7,line*.7+soft,Math.abs(d+gap)));
  }
  blend(out,color,(1-step(line-soft*.5,line+soft,Math.abs(d)))*(1-step(1,1.08,k)));
  // Two short creases close the smile.
  blend(out,tone(color,.8),.7*(1-step(.04,.1,Math.hypot((k-1.02)*.9,(y-mid)*.6))));
}
// The two arcs of a muzzle under the nose.
export function drawMuzzle(out,x,y,{color,open=0,soft=.05}){
  const k=Math.abs(x);
  if(k>1.15||y>1.1)return;
  const arc=-.34*Math.sin(Math.min(1,k)*Math.PI)+.16*k*k,line=.06+.03*(1-k);
  if(open&&k<.62){
    const gap=open*Math.sqrt(1-(k/.62)**2);
    const mouth=[92,30,38];blend(mouth,[226,112,112],1-step(.3,.42,Math.hypot(x,(y-arc+gap)/(open*1.2))));
    blend(out,mouth,step(arc-gap-soft,arc-gap+soft,y)*(1-step(arc-soft,arc+soft,y)));
  }
  blend(out,color,(1-step(line-soft,line+soft,Math.abs(y-arc)))*(1-step(1,1.08,k)));
  if(y>0)blend(out,color,(1-step(line-soft,line+soft,k))*(1-step(.95,1.1,y)));
}

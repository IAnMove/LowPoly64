// The moves that every character shares. A move says where the hips, the feet,
// the chest and the hands go. This file bends the knees to reach those places,
// lets tails, capes, hair and ears trail behind, and keeps only the keys that
// matter. It reads anatomy and proportions, never the name of a character.
const rad=Math.PI/180,tau=2*Math.PI;
const add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),sub=(a,b)=>a.map((v,i)=>v-b[i]),size=v=>Math.hypot(...v),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=v=>{const l=size(v)||1;return v.map(c=>c/l);},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);},pulse=(u,a,b)=>smooth((u-a)/(b-a));

export const quat=(x,y=0,z=0)=>{
  const [a,b,c]=[x,y,z].map(v=>v*rad/2),[sa,sb,sc]=[a,b,c].map(Math.sin),[ca,cb,cc]=[a,b,c].map(Math.cos);
  return [sa*cb*cc+ca*sb*sc,ca*sb*cc-sa*cb*sc,ca*cb*sc+sa*sb*cc,ca*cb*cc-sa*sb*sc];
};
export const times=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const back=q=>[-q[0],-q[1],-q[2],q[3]];
export const turn=(q,v)=>{const t=cross(q,v).map(c=>2*c),u=cross(q,t);return v.map((c,i)=>c+q[3]*t[i]+u[i]);};
const between=(a,b)=>{const d=dot(a,b);if(d<-.9999)return [1,0,0,0];const c=cross(a,b),q=[...c,1+d],l=size(q);return q.map(v=>v/l);};
// The turn that carries one direction and its bending side onto another pair.
const frame=(d,side)=>{const x=norm(cross(side,d));return [x,cross(d,x),d];};
const basis=(a,b)=>{
  // Columns of b times the rows of a.
  const m=(r,c)=>a[0][c]*b[0][r]+a[1][c]*b[1][r]+a[2][c]*b[2][r],t=m(0,0)+m(1,1)+m(2,2);let q;
  if(t>0){const s=2*Math.sqrt(t+1);q=[(m(2,1)-m(1,2))/s,(m(0,2)-m(2,0))/s,(m(1,0)-m(0,1))/s,s/4];}
  else if(m(0,0)>m(1,1)&&m(0,0)>m(2,2)){const s=2*Math.sqrt(1+m(0,0)-m(1,1)-m(2,2));q=[s/4,(m(0,1)+m(1,0))/s,(m(0,2)+m(2,0))/s,(m(2,1)-m(1,2))/s];}
  else if(m(1,1)>m(2,2)){const s=2*Math.sqrt(1+m(1,1)-m(0,0)-m(2,2));q=[(m(0,1)+m(1,0))/s,s/4,(m(1,2)+m(2,1))/s,(m(0,2)-m(2,0))/s];}
  else{const s=2*Math.sqrt(1+m(2,2)-m(0,0)-m(1,1));q=[(m(0,2)+m(2,0))/s,(m(1,2)+m(2,1))/s,s/4,(m(1,0)-m(0,1))/s];}
  const l=size(q);return q.map(v=>v/l);
};

const hinge=(axis,degrees)=>{const s=Math.sin(degrees*rad/2);return [...axis.map(v=>v*s),Math.cos(degrees*rad/2)];};

// Poses at chosen moments. The value settles at each extreme and never
// overshoots a pose that the author did not write.
export function keyed(u,rows){
  const n=rows.length;
  if(u<=rows[0][0])return rows[0][1];
  if(u>=rows[n-1][0])return rows[n-1][1];
  let i=0;while(u>rows[i+1][0])i++;
  const one=k=>{
    const at=j=>k<0?rows[j][1]:rows[j][1][k],slope=j=>{
      if(j<=0||j>=n-1)return 0;
      const a=(at(j)-at(j-1))/(rows[j][0]-rows[j-1][0]),b=(at(j+1)-at(j))/(rows[j+1][0]-rows[j][0]);
      return a*b<=0?0:2*a*b/(a+b);
    };
    const h=rows[i+1][0]-rows[i][0],t=(u-rows[i][0])/h,a=at(i),b=at(i+1),p=slope(i)*h,q=slope(i+1)*h;
    return a+t*(p+t*(3*(b-a)-2*p-q+t*(2*(a-b)+p+q)));
  };
  return Array.isArray(rows[0][1])?rows[0][1].map((_,k)=>one(k)):one(-1);
}

export const moves=Object.freeze(['idle','walk','run','jump','wave','attack','fall','talk','cheer','hit','dance']);
// Seconds in which the lids close and the mouth opens during each move.
const winks={idle:[[1.02,1.14],[3.3,3.4],[3.5,3.62]],walk:[[.5,.58]],wave:[[1.42,1.52]],talk:[[.86,.97],[2.3,2.41]],cheer:[[.16,.4],[.86,1.08]],attack:[[.36,.44]],hit:[[.04,.42]],dance:[[.9,1]],fall:[[.08,.3],[.78,9]]};
const words={talk:[[.05,.18],[.28,.4],[.47,.68],[.8,.9],[1.02,1.24],[1.36,1.46],[1.7,1.84],[1.95,2.02],[2.12,2.34],[2.5,2.62],[2.72,2.95]],wave:[[.3,1.2]],cheer:[[.12,.96]],attack:[[.3,.56]],hit:[[.03,.3]],dance:[[1.5,1.8]],fall:[[.04,.5]]};

// ── Walking ────────────────────────────────────────────────────────
// One foot through its step, in leg lengths. It lands on the heel, stays
// where it landed while the body passes over it, and leaves from the toes.
function step(phase,{stance,stride,lift,strike,toe}){
  const f=phase-Math.floor(phase);
  if(f<stance){const t=f/stance;return {at:[0,0,stride*(1-2*t)],pitch:toe*pulse(t,.6,1)-strike*(1-pulse(t,0,.2))};}
  const w=(f-stance)/(1-stance);
  return {at:[0,keyed(w,[[0,0],[.34,lift],[.62,lift*.72],[1,0]]),keyed(w,[[0,-stride],[.12,-stride*1.03],[.88,stride*1.04],[1,stride]])],
    pitch:keyed(w,[[0,toe],[.2,toe*1.15],[.7,-strike*.4],[1,-strike]])};
}

const wave=(u,k=1,shift=0)=>Math.sin(tau*(k*u-shift)),cosine=(u,k=1,shift=0)=>Math.cos(tau*(k*u-shift));

function biped(m){
  const {heavy,arms,active,free,leap=1}=m,off=active?-active.side:1,loaded=l=>l.armed?.5:1;
  const swing=(u,l,{arm,elbow,bend,lag=.05})=>{
    // An arm goes with the opposite leg. The forearm and the hand arrive late.
    const p=u+(l.side>0?0:.5),h=l.hang*loaded(l);
    return {up:[h*(arm*cosine(p,1,lag)-arm*.18),0,l.side*(2+3*m.heavy)*l.hang],low:[l.hang*-(elbow+bend*(.5-.5*cosine(p,1,lag+.07)))],hand:[h*6*cosine(p,1,lag+.16)],steady:.55,tilt:[6,0,0]};
  };
  const legs=(u,s)=>l=>step(u+(l.side>0?0:.5),s);
  const stand=()=>({at:[0,0,0]});
  const gait=(name,seconds,s,b)=>({name,seconds,loop:true,speed:2*s.stride/(s.stance*seconds),pose:u=>({
    // The body falls onto each foot, rises over it and leans to its side.
    move:[b.sway*wave(u,1,b.late),-b.sink-b.bob*cosine(u,2,b.low),0],
    turn:[b.lean*.5,-b.twist*cosine(u),b.tilt*wave(u,1,b.late)],
    chest:[b.lean*.5+1.5*cosine(u,2,b.low+.08),b.twist*1.9*cosine(u,1,.02),-b.tilt*1.5*wave(u,1,b.late+.02)],
    look:[b.lean*.25-1.6*cosine(u,2,b.low+.14),b.twist*.25*cosine(u),-b.tilt*.35*wave(u,1,b.late)],
    foot:legs(u,s),arm:l=>swing(u,l,b),wing:()=>[0,b.flap*wave(u,2)],wind:1})});
  const wide=1-.25*heavy;
  const list={
    idle:{seconds:4.8,loop:true,pose:u=>{
      // The weight goes from one leg to the other while the chest breathes.
      const side=keyed(u,[[0,0],[.1,.4],[.22,1],[.46,.94],[.62,-.6],[.74,-1],[.92,-.8],[1,0]]),air=wave(u,2,.1),near=keyed(u,[[0,0],[.26,0],[.33,15],[.47,14],[.55,-3],[.66,-3],[.72,-17],[.84,-15],[.92,0],[1,0]]);
      return {move:[.075*side,-.03-.012*Math.abs(side)+.01*air,0],turn:[0,-2.5*side,-2.4*side],chest:[1.2-1.7*air,3*side,3.4*side],look:[-1.5*air+(near?1.5:0),near,1.6*side],foot:stand,
        arm:l=>({up:[2-1.5*air,0,l.side*(1.5+1.7*air)-1.6*side*l.hang],low:[l.hang*(-11-2.5*wave(u,2,.18))],hand:[-4+2*wave(u,2,.26)]}),tail:()=>[2*air,8*wave(u,2)],wing:()=>[0,3+4*air],ear:l=>[0,0,l.side*(-7*pulse(u,.3,.32)+7*pulse(u,.36,.4))]};
    }},
    walk:gait('walk',.94+.26*heavy,{stance:.6,stride:.5*wide,lift:.2,strike:20,toe:34},{sway:.055+.05*heavy,late:0,sink:.055,bob:.034,low:.06,lean:3,twist:6,tilt:2.6+2.4*heavy,arm:25,elbow:12,bend:22,flap:4}),
    run:gait('run',.6+.1*heavy,{stance:.36,stride:.78*wide,lift:.52,strike:8,toe:52},{sway:.03,late:.93,sink:.05,bob:.085,low:.16,lean:15,twist:10,tilt:3,arm:50,elbow:64,bend:34,lag:.03,flap:22}),
    jump:{seconds:1,loop:true,pose:u=>{
      const flight=clamp((u-.22)/.56),air=leap*(u>.22&&u<.78?4*flight*(1-flight):0);
      const low=(.6+.4*leap)*keyed(u,[[0,0],[.15,1],[.2,.9],[.26,-.12],[.5,0],[.77,-.05],[.85,.82],[1,0]]);
      const tuck=keyed(u,[[0,0],[.24,0],[.5,1],[.72,.1],[.78,0],[1,0]]);
      return {move:[0,-.36*low+1.05*air,-.07*low],turn:[13*low-4*tuck,0,0],chest:[15*low-9*tuck,0,0],look:[-6*low-6*air,0,0],
        foot:l=>({at:[0,1.05*air+.34*tuck,l.side*off>0?.2*tuck:-.16*tuck],pitch:keyed(u,[[0,0],[.19,4],[.25,48],[.5,28],[.74,-6],[.79,0],[1,0]])}),
        arm:l=>({up:[keyed(u,[[0,0],[.16,46],[.27,-92],[.5,-60],[.72,-34],[.86,22],[1,0]])*l.hang,0,l.side*keyed(u,[[0,0],[.18,6],[.34,24],[.55,44],[.76,30],[1,0]])],low:[l.hang*keyed(u,[[0,-11],[.17,-30],[.3,-12],[.5,-38],[.86,-34],[1,-11]])],steady:.6}),
        tail:()=>[8*low-14*air,0],wing:l=>[0,air?52*wave(flight,3):-10*low]};
    }},
    wave:{seconds:1.8,loop:true,pose:u=>{
      const up=keyed(u,[[0,0],[.06,-.06],[.2,1.04],[.27,1],[.78,1],[.95,0],[1,0]]),s=up*wave(u,3.5,.2),late=up*wave(u,3.5,.3),f=free?.side??1;
      return {move:[-.06*f*up,-.03+.02*s*.4,0],turn:[0,0,2.5*f*up],chest:[-2*up,-5*f*up,3*f*up],look:[-3*up,6*f*up,(5+2*s)*-f*up],foot:stand,
        arm:l=>l===free?{aim:up,up:[0,0,0],low:[-14*up-11*(1-up)*l.hang,0,f*(8*up+26*s)],hand:[0,0,f*20*late],free:up}:{up:[3*up,0,l.side*2],low:[-11*l.hang-6*up],hand:[0]},
        tail:()=>[0,16*s],wing:()=>[0,14*s],body:arms.length?0:s};
    }},
    attack:{seconds:.95,loop:true,pose:u=>{
      // A long wind-up, a very short blow and a slow recovery.
      const wind=keyed(u,[[0,0],[.24,1],[.35,1.06],[.43,0],[1,0]]),hit=keyed(u,[[0,0],[.35,0],[.45,1],[.5,1.1],[.64,1],[.92,0],[1,0]]),a=active?.side??1;
      return {move:[-.04*a*wind+.03*a*hit,-.05-.05*wind-.13*hit,-.17*wind+.3*hit],turn:[-4*wind+7*hit,a*(-16*wind+14*hit),0],chest:[-11*wind+17*hit,a*(-34*wind+38*hit),a*(5*wind-6*hit)],look:[2*hit,a*-6*wind,0],
        foot:l=>l.side===a?{at:[0,0,-.1*wind-.06*hit],pitch:22*hit}:{at:[0,.16*Math.sin(Math.PI*clamp((u-.27)/.15)),keyed(u,[[0,0],[.27,0],[.42,.42],[.7,.42],[.92,0],[1,0]])+0],pitch:-10*pulse(u,.28,.36)*(1-pulse(u,.38,.43)),lift:.13*Math.sin(Math.PI*clamp((u-.72)/.2))},
        arm:l=>l===active?{to:[[[a*.42,.72,-.55],clamp(wind)],[[-a*.3,-.42,.86],clamp(hit)]],low:[-11*l.hang*(1-Math.min(1,wind+hit))],flex:[78*wind+10*hit,clamp(wind+hit)],hand:[-26*wind+30*hit]}
          :{up:[-34*wind+36*hit,0,l.side*(16*wind+20*hit)],low:[-46*wind-52*hit-11*l.hang],hand:[0]},
        lunge:hit-.6*wind,tail:()=>[0,18*wind-18*hit],wing:()=>[0,30*wind-18*hit]};
    }},
    fall:{seconds:1.5,loop:false,pose:u=>{
      // Struck, the knees give way, then the back lands, bounces and rests.
      const down=keyed(u,[[0,0],[.1,.04],[.36,.42],[.52,1],[.6,.94],[.68,1],[1,1]]),flat=keyed(u,[[0,0],[.14,.06],[.36,.4],[.52,1],[.59,.95],[.68,1],[1,1]]),knock=keyed(u,[[0,0],[.08,1],[.3,.5],[.52,0],[1,0]]);
      return {move:[0,-(1-m.lying)*down,-.62*down],turn:[-88*flat,0,0],chest:[-13*knock+3*flat,7*knock,0],head:[-22*knock+keyed(u,[[0,0],[.5,8],[.58,-9],[.68,5],[1,4]]),14*pulse(u,.62,.95),0],
        foot:l=>({at:[l.side*.13*flat,.05*Math.sin(Math.PI*clamp((u-.3)/.4)),l.side*off>0?.2*flat:.5*flat],pitch:-34*flat*(l.side*off>0?.55:1),yaw:l.side*20*flat}),
        arm:l=>({up:[-66*knock-6*flat,0,l.side*(16*knock+46*flat)],low:[-34*knock-16*flat-11*l.hang*(1-flat)],hand:[-10*knock]}),tail:()=>[10*knock-20*flat,0],wing:()=>[0,30*knock-26*flat]};
    }},
    talk:{seconds:3.2,loop:true,pose:u=>{
      const beat=wave(u,4),one=keyed(u,[[0,.15],[.08,1],[.34,.9],[.46,.15],[1,.15]]),two=keyed(u,[[0,.1],[.44,.1],[.56,1],[.84,.92],[.96,.1],[1,.1]]),lean=one-two;
      const f=free?.side??1;
      return {move:[.05*f*lean,-.035,0],turn:[0,3*f*lean,-1.5*f*lean],chest:[2+1.6*beat,-6*f*lean,2*f*lean],look:[2.6*wave(u,4,.08),7*f*lean,4*f*wave(u,1.0,.1)],foot:stand,
        arm:l=>{const k=(l===free?one:two)*(l.armed?.25:1)*Math.max(.35,l.hang),b=wave(u,4,l===free?.04:.1);return {up:[-24*k-7*b*k,0,l.side*(8*k+2)],low:[-64*k-17*b*k-11*l.hang*(1-k),0,-l.side*14*k],hand:[-10*k-14*b*k,0,0],free:.55*k};},tail:()=>[0,12*wave(u,2)],wing:()=>[0,6*beat]};
    }},
    cheer:{seconds:1.2,loop:true,pose:u=>{
      const crouch=keyed(u,[[0,.35],[.1,1],[.17,.9],[.24,-.1],[.5,0],[.58,.85],[.72,.12],[.84,.3],[1,.35]]),flight=clamp((u-.2)/.34),air=u>.2&&u<.54?4*flight*(1-flight):0,up=keyed(u,[[0,.55],[.11,.12],[.27,1.05],[.5,1],[.6,.86],[.76,1],[1,.55]]);
      return {move:[0,-.05-.26*crouch+.62*air,-.03*crouch],turn:[7*crouch-3*air,0,0],chest:[9*crouch-10*up,0,4*wave(u,1)],look:[-13*up+4*crouch,0,4*wave(u,1,.1)],
        foot:l=>({at:[l.side*.04,.62*air+.16*air,-.12*air],pitch:44*pulse(u,.18,.24)*(1-pulse(u,.44,.54))}),
        arm:l=>({aim:(l.armed?.6:.9)*up,steady:.85*clamp(up),tilt:[0,0,-l.side*10],up:[0,0,0],low:[l.hang*(-46*(1-up)-11),0,l.side*(18+12*wave(u,3))*up],hand:[0,0,l.side*10*wave(u,3,.1)*up],free:clamp(up)}),tail:()=>[0,22*wave(u,3)],wing:()=>[0,34*up+16*wave(u,4)]};
    }},
    hit:{seconds:.62,loop:false,pose:u=>{
      const k=keyed(u,[[0,0],[.13,1],[.3,.72],[.55,-.14],[.8,.04],[1,0]]),late=keyed(u,[[0,0],[.22,1],[.42,.4],[.66,-.2],[.9,0],[1,0]]);
      return {move:[0,-.04-.1*Math.abs(k),-.26*k],turn:[-9*k,8*k,0],chest:[-17*k,13*k,4*k],head:[-22*late,-9*late,6*late],
        foot:l=>l.side*off>0?{at:[0,.12*Math.sin(Math.PI*clamp(u/.2))+.1*Math.sin(Math.PI*clamp((u-.62)/.3)),-.36*(pulse(u,0,.18)-pulse(u,.62,.92))]}:{at:[0,0,0],pitch:-14*Math.max(0,k)},
        arm:l=>({up:[-38*k,0,l.side*30*k],low:[-42*k-11*l.hang],hand:[-18*late]}),tail:()=>[16*k,0],wing:()=>[0,32*k]};
    }},
    dance:{seconds:2,loop:true,pose:u=>{
      // Two bounces for every step to the side, with the arms on the beat.
      const side=wave(u,1),sharp=Math.sign(side)*Math.min(1,Math.abs(side)*1.7),dip=.5-.5*cosine(u,4),twist=wave(u,2);
      return {move:[.17*sharp,-.05-.1*dip,0],turn:[2,10*twist,-5*sharp],chest:[4*dip,-16*twist,9*sharp],look:[-5*dip+2,7*twist,-5*sharp],
        foot:l=>({at:[0,.1*Math.max(0,-l.side*sharp)*(1-dip),0],pitch:22*Math.max(0,-l.side*sharp)}),
        arm:l=>{const k=.5+.5*l.side*sharp;return {aim:.72*k*(l.armed?.5:1),steady:.8,up:[-22*(1-k),0,0],low:[-(78-34*k)*l.hang,0,l.side*(24*k*wave(u,4))],hand:[0,0,l.side*16*wave(u,4,.08)],free:k};},tail:()=>[0,24*wave(u,2,.1)],wing:()=>[0,20+22*wave(u,4)]};
    }},
  };
  return moves.map(name=>({name,...list[name]}));
}

function beast(m){
  const {heavy}=m,stand=()=>({at:[0,0,0]}),phase=l=>(l.front?.25:0)+(l.side>0?0:.5),rush=l=>(l.front?.46:0)+(l.side>0?0:.11);
  const wag=(u,k,a=14)=>()=>[4,a*wave(u,k)];
  const list={
    idle:{seconds:4.8,loop:true,pose:u=>{
      const air=wave(u,2),side=wave(u,1),look=keyed(u,[[0,0],[.2,0],[.27,22],[.45,20],[.54,0],[.66,-4],[.72,-20],[.86,-16],[.94,0],[1,0]]),sniff=keyed(u,[[0,0],[.5,0],[.56,1],[.66,1],[.72,0],[1,0]]);
      return {move:[.03*side,-.03+.008*air,0],turn:[-.6*air,0,-1.4*side],chest:[1.2*air,2*side,1.2*side],look:[-2*air+12*sniff,look,3*side],foot:stand,tail:wag(u,4),wing:()=>[0,4+4*air],ear:l=>[0,0,-l.side*10*(pulse(u,.26,.28)-pulse(u,.33,.37))]};
    }},
    walk:{seconds:1+.2*heavy,loop:true,speed:.9/(.64*(1+.2*heavy)),pose:u=>({move:[.035*wave(u,1,.1),-.05-.016*cosine(u,2,.1),0],turn:[1.2*wave(u,2),2.5*wave(u,1),2.6*wave(u,1,.1)],chest:[-1.8*wave(u,2,.1),-4.5*wave(u,1,.05),-3*wave(u,1,.05)],look:[4*wave(u,2,.18),2*wave(u),0],
      foot:l=>step(u+phase(l),{stance:.64,stride:.45,lift:.17,strike:6,toe:30}),tail:wag(u,1,16),wing:()=>[0,4+3*wave(u,2)]})},
    run:{seconds:.5+.08*heavy,loop:true,speed:1.7/(.3*(.5+.08*heavy)),pose:u=>({move:[0,-.02+.12*wave(u,1,.12),0],turn:[-8*cosine(u,1,.22),0,1.5*wave(u)],chest:[13*cosine(u,1,.02),0,0],look:[4*wave(u,1,.1),0,0],
      foot:l=>step(u+rush(l),{stance:.3,stride:.85,lift:.42,strike:0,toe:46}),tail:()=>[-12+16*wave(u,1,.2),0],wing:()=>[0,14+26*wave(u)]})},
    jump:{seconds:1,loop:true,pose:u=>{
      const flight=clamp((u-.22)/.56),air=u>.22&&u<.78?4*flight*(1-flight):0,low=keyed(u,[[0,0],[.16,1],[.22,.7],[.28,0],[.76,0],[.85,.75],[1,0]]),tip=keyed(u,[[0,0],[.15,-4],[.3,-22],[.5,0],[.72,18],[.86,2],[1,0]]);
      return {move:[0,-.32*low+.95*air,-.1*low],turn:[tip,0,0],chest:[-.3*tip+6*low,0,0],look:[tip*.3-4*air,0,0],foot:l=>({at:[0,.95*air+(l.front?.3:.22)*air-(l.front?-.2:.2)*tip/22*air,(l.front?.3:-.34)*air],pitch:l.front?20*air:46*air}),tail:()=>[-24*air+10*low,0],wing:()=>[0,air?48*wave(flight,3):0]};
    }},
    wave:{seconds:1.8,loop:true,pose:u=>{
      // A paw goes up and the head tilts.
      const up=keyed(u,[[0,0],[.2,1.04],[.28,1],[.78,1],[.95,0],[1,0]]),s=up*wave(u,3.5,.2);
      return {move:[-.09*up,-.04*up,-.05*up],turn:[-3*up,0,3*up],chest:[-6*up,0,3*up],look:[-6*up,6*up,-11*up-2*s],foot:l=>l.front&&l.side>0?{at:[.05*up,(.5+.12*wave(u,3.5,.2))*up,.42*up],pitch:-20*up}:stand(),tail:wag(u,5,20),wing:()=>[0,16*up+10*s]};
    }},
    attack:{seconds:.95,loop:true,pose:u=>{
      const wind=keyed(u,[[0,0],[.25,1],[.36,1.05],[.44,0],[1,0]]),hit=keyed(u,[[0,0],[.36,0],[.46,1],[.52,1.08],[.66,1],[.92,0],[1,0]]);
      return {move:[0,-.16*wind-.04*hit,-.26*wind+.36*hit],turn:[-5*wind+9*hit,0,0],chest:[-9*wind+12*hit,0,0],look:[-14*wind+15*hit,0,7*hit],foot:l=>l.front?{at:[0,.26*Math.sin(Math.PI*clamp((u-.32)/.15))+.1*Math.sin(Math.PI*clamp((u-.7)/.2)),keyed(u,[[0,0],[.32,0],[.47,.4],[.7,.4],[.9,0],[1,0]])]}:{at:[0,0,0],pitch:24*hit},tail:()=>[-12*wind+10*hit,0],wing:()=>[0,42*wind-22*hit]};
    }},
    fall:{seconds:1.4,loop:false,pose:u=>{
      const down=keyed(u,[[0,0],[.12,.05],[.5,1],[.58,.93],[.67,1],[1,1]]),knock=keyed(u,[[0,0],[.1,1],[.5,0],[1,0]]);
      return {move:[-.3*down,-(1-m.lying)*down,0],turn:[0,0,84*down],chest:[-8*knock,0,4*down],head:[-14*knock+4*down,0,12*down],leg:l=>({up:[(l.front?-20:16)*down-14*knock,0,-l.side*5*down],low:[l.front?26*down:-24*down],foot:[18*down]}),slack:down,foot:l=>({at:[0,0,0]}),tail:()=>[10*knock,18*down],wing:()=>[0,-24*down]};
    }},
    talk:{seconds:3.2,loop:true,pose:u=>({move:[.02*wave(u),-.03,0],turn:[0,0,wave(u)],chest:[0,3*wave(u,1),0],look:[4*wave(u,4)-3,8*wave(u,1),5*wave(u,2,.1)],foot:stand,tail:wag(u,5),wing:()=>[0,5+5*wave(u,2)]})},
    cheer:{seconds:1.2,loop:true,pose:u=>{
      // It rears up a little and stamps.
      const hop=Math.max(0,wave(u,2)),rear=keyed(u,[[0,0],[.12,-.2],[.34,1],[.52,.9],[.7,0],[1,0]]);
      return {move:[0,-.03+.05*hop,-.1*rear],turn:[-17*rear,0,0],chest:[-8*rear,0,0],look:[-14*rear,0,8*wave(u,2)],foot:l=>l.front?{at:[0,(.46+.12*l.side*wave(u,3))*Math.max(0,rear),.2*rear],pitch:26*rear}:stand(),tail:wag(u,4,26),wing:()=>[0,30*rear+14*wave(u,4)]};
    }},
    hit:{seconds:.62,loop:false,pose:u=>{const k=keyed(u,[[0,0],[.14,1],[.34,.6],[.6,-.12],[1,0]]);return {move:[.03*k,-.09*Math.abs(k),-.2*k],turn:[-6*k,5*k,0],chest:[-7*k,9*k,0],head:[-15*k,14*k,8*k],foot:stand,tail:()=>[14*k,10*k],wing:()=>[0,30*k]};}},
    dance:{seconds:2,loop:true,pose:u=>{const side=wave(u),dip=.5-.5*cosine(u,4);return {move:[.09*side,-.04-.07*dip,0],turn:[0,4*wave(u,2),-4*side],chest:[4*dip,-7*wave(u,2),5*side],look:[-6*dip,0,11*side],foot:l=>({at:[0,.16*Math.max(0,(l.front?1:-1)*l.side*side)*dip*2,0]}),tail:wag(u,4,30),wing:()=>[0,16+20*wave(u,4)]};}},
  };
  return moves.map(name=>({name,...list[name]}));
}

// Without legs the whole body squashes and stretches, or hangs in the air.
function blob(m){
  const {active,free,arms,floats}=m;
  const soft=(l,u,k=1)=>({up:[4*wave(u,2),0,l.side*(4+5*wave(u,2,.1))*k],low:[-12*l.hang-5*wave(u,2,.2)],hand:[6*wave(u,2,.3)]});
  const hop=(u,{high,far=0,seconds,from=.24,to=.74})=>{
    const f=clamp((u-from)/(to-from)),air=u>from&&u<to?4*f*(1-f):0;
    return {move:[0,high*air,0],turn:[far*keyed(u,[[0,0],[.2,6],[.34,14],[.66,-9],[.8,-2],[1,0]]),0,0],squash:floats?1:keyed(u,[[0,1],[.17,.74],[.27,1.2],[.5,1.02],[.68,1.13],[.8,.76],[.91,1.06],[1,1]]),air};
  };
  const drift=(u,k=1)=>[.05*wave(u,k),.16+.12*wave(u,2*k,.1),0];
  const list={
    idle:{seconds:4.8,loop:true,pose:u=>({move:floats?drift(u):[0,0,0],squash:floats?1:1+.045*wave(u,3),turn:floats?[2*wave(u,1),0,4*wave(u,1,.2)]:[0,0,2*wave(u)],chest:[1.5*wave(u,2),0,2*wave(u,1,.1)],look:[0,keyed(u,[[0,0],[.26,0],[.33,16],[.5,14],[.58,0],[.72,-14],[.86,-12],[.94,0],[1,0]]),2*wave(u)],arm:l=>soft(l,u),tail:()=>[0,12*wave(u,2)],wing:()=>[0,floats?26*wave(u,8):5*wave(u,2)]})},
    walk:{seconds:floats?1.6:.9,loop:true,speed:1.1,pose:u=>{const h=hop(u,{high:.3,far:1});return floats?{move:drift(u),turn:[10,3*wave(u),5*wave(u,1,.1)],chest:[-3+2*wave(u,2),0,4*wave(u,1,.2)],look:[2,0,0],arm:l=>{const s=soft(l,u);return {...s,up:[14+s.up[0],0,s.up[2]]};},tail:()=>[8,14*wave(u,2)],wing:()=>[0,30*wave(u,4)],wind:1}:{...h,chest:[-.5*h.turn[0],0,0],look:[0,0,0],arm:l=>({up:[-20*h.air,0,l.side*26*h.air],low:[-12*l.hang-20*h.air]}),tail:()=>[-14*h.air,0],wing:()=>[0,30*h.air],wind:1};}},
    run:{seconds:floats?.9:.62,loop:true,speed:2.4,pose:u=>{const h=hop(u,{high:.5,far:1.7});return floats?{move:drift(u,1),turn:[24,3*wave(u),4*wave(u)],chest:[-6+3*wave(u,2),0,0],look:[4,0,0],arm:l=>{const s=soft(l,u);return {...s,up:[38+s.up[0],0,s.up[2]]};},tail:()=>[18,14*wave(u,2)],wing:()=>[0,36*wave(u,3)],wind:1}:{...h,chest:[-.5*h.turn[0],0,0],look:[0,0,0],arm:l=>({up:[-30*h.air,0,l.side*34*h.air],low:[-12*l.hang-26*h.air]}),tail:()=>[-20*h.air,0],wing:()=>[0,40*h.air],wind:1};}},
    jump:{seconds:1,loop:true,pose:u=>{const h=hop(u,{high:floats?1.1:1.2,from:.2,to:.78});return {...h,look:[-8*h.air,0,0],arm:l=>({up:[-30*h.air,0,l.side*48*h.air],low:[-12*l.hang-14*h.air]}),tail:()=>[-20*h.air,0],wing:()=>[0,44*wave(u,4)]};}},
    wave:{seconds:1.8,loop:true,pose:u=>{const up=keyed(u,[[0,0],[.2,1.04],[.28,1],[.78,1],[.95,0],[1,0]]),s=up*wave(u,3.5,.2),f=free?.side??1;return {move:floats?drift(u):[0,0,0],squash:floats?1:1+.05*wave(u,3),turn:[-4*up,0,arms.length?3*f*up:10*s],chest:[0,0,arms.length?2*f*up:7*s],look:[-4*up,4*up,arms.length?-7*f*up:-4*s],arm:l=>l===free?{aim:up,up:[0,0,0],low:[-11*(1-up)*l.hang,0,f*(8*up+26*s)],hand:[0,0,f*20*up*wave(u,3.5,.3)],free:up}:soft(l,u),tail:()=>[0,18*s],wing:()=>[0,20*s]};}},
    attack:{seconds:.95,loop:true,pose:u=>{const wind=keyed(u,[[0,0],[.25,1],[.36,1.05],[.44,0],[1,0]]),hit=keyed(u,[[0,0],[.36,0],[.46,1],[.52,1.1],[.66,.9],[.92,0],[1,0]]),a=active?.side??1;return {move:[0,floats?.16:.12*Math.sin(Math.PI*clamp((u-.36)/.16)),-.3*wind+.75*hit],turn:[-16*wind+24*hit,a*(-16*wind+12*hit),0],squash:floats?1:1-.2*wind+.14*hit,chest:[-10*wind+10*hit,0,0],look:[-8*wind+8*hit,0,0],arm:l=>l===active?{to:[[[a*.42,.75,-.5],clamp(wind)],[[-a*.2,-.3,.92],clamp(hit)]],low:[-12*l.hang*(1-Math.min(1,wind+hit))],flex:[60*wind+8*hit,clamp(wind+hit)],hand:[-20*wind+24*hit]}:{up:[-30*wind+30*hit,0,l.side*20*hit],low:[-12*l.hang-30*(wind+hit)]},tail:()=>[0,16*wind-16*hit],wing:()=>[0,34*wind-20*hit]};}},
    fall:{seconds:1.4,loop:false,pose:u=>{const down=keyed(u,[[0,0],[.12,.04],[.5,1],[.58,.92],[.68,1],[1,1]]),knock=keyed(u,[[0,0],[.1,1],[.5,0],[1,0]]);return {move:[0,floats?-.1*down:.1*Math.sin(Math.PI*clamp(u/.5)),-.3*down],turn:[floats?-80*down:-30*knock,0,14*knock],squash:floats?1:1-.52*down+.1*knock,chest:[-10*knock,0,0],head:[-14*knock+8*down,0,10*down],arm:l=>({up:[-60*knock,0,l.side*(20*knock+34*down)],low:[-20*down-12*l.hang*(1-down)]}),tail:()=>[12*knock,0],wing:()=>[0,30*knock-20*down]};}},
    talk:{seconds:3.2,loop:true,pose:u=>{const beat=wave(u,4),k=.5+.5*wave(u,1);return {move:floats?drift(u):[0,0,0],squash:floats?1:1+.04*beat,turn:[2*beat,4*wave(u),0],chest:[2*beat,0,3*wave(u)],look:[3*beat,7*wave(u),4*wave(u,2)],arm:l=>{const w=l.side>0?k:1-k;return {up:[-30*w-8*beat*w,0,l.side*12*w],low:[-50*w-14*beat*w-12*l.hang*(1-w)],hand:[-12*beat*w],free:.5*w};},tail:()=>[0,12*wave(u,2)],wing:()=>[0,8*beat]};}},
    cheer:{seconds:1.2,loop:true,pose:u=>{const h=hop(u,{high:.8});return {...h,look:[-10*h.air,0,4*wave(u)],arm:l=>({aim:.9*(.5+.5*h.air),up:[0,0,0],low:[-20*l.hang,0,l.side*18*wave(u,3)],free:.8}),tail:()=>[0,22*wave(u,3)],wing:()=>[0,40*wave(u,4)]};}},
    hit:{seconds:.62,loop:false,pose:u=>{const k=keyed(u,[[0,0],[.14,1],[.34,.5],[.6,-.16],[.82,.04],[1,0]]);return {move:[0,floats?.12:0,-.3*k],turn:[-16*k,6*k,0],squash:floats?1:1-.16*k,chest:[-10*k,0,0],head:[-14*k,0,0],arm:l=>({up:[-34*k,0,l.side*28*k],low:[-12*l.hang-30*k]}),tail:()=>[12*k,0],wing:()=>[0,30*k]};}},
    dance:{seconds:2,loop:true,pose:u=>{const s=wave(u),dip=.5-.5*cosine(u,4);return {move:[.2*s,(floats?.14:0)+.06*dip,0],turn:[0,12*wave(u,2),-9*s],squash:floats?1:1.06-.16*dip,chest:[0,-8*wave(u,2),12*s],look:[0,0,-6*s],arm:l=>{const k=.5+.5*l.side*s;return {aim:.7*k,up:[-20*(1-k),0,0],low:[-50*l.hang,0,l.side*18*wave(u,4)],free:k};},tail:()=>[0,24*wave(u,2)],wing:()=>[0,30*wave(u,4)]};}},
  };
  return moves.map(name=>({name,...list[name]}));
}

// ── From poses to bones ────────────────────────────────────────────
const wrap=a=>((a+540)%360+360)%360-180;
// Degrees around Z that turn a resting limb towards a direction seen from the front.
const aim=({from,to},x,y)=>wrap((Math.atan2(y,x)-Math.atan2(to[1]-from[1],to[0]-from[0]))/rad);
// How a part that nobody moves on purpose follows the one that carries it:
// pull back to its place, brake, how much the air holds it and the widest bend.
const springs={strand:[48,4.6,.2,62],antenna:[210,5,.05,30],tail:[70,5.6,.12,58],cape:[24,3.6,.36,72],hair:[80,6,.16,55],ear:[190,7,.05,34],wing:[130,11,.05,40]};

function legPose(l,hip,ankle,body,sole){
  const reach=l.thigh+l.shin,want=sub(ankle,hip),d=clamp(size(want),Math.abs(l.thigh-l.shin)*1.02+1e-5,reach*.9995),a=norm(want);
  const pole=turn(body,[0,0,l.bend]),flat=add(pole,a,-dot(pole,a)),side=norm(size(flat)>.05?flat:turn(body,[0,l.bend,0]));
  const c=clamp((l.thigh**2+d*d-l.shin**2)/(2*l.thigh*d),-1,1),s=Math.sqrt(1-c*c);
  const knee=add(add(hip,a,l.thigh*c),side,l.thigh*s),end=add(hip,a,d);
  const upper=basis(l.restUpper,frame(norm(sub(knee,hip)),side)),lower=basis(l.restLower,frame(norm(sub(end,knee)),side));
  return [upper,lower,sole];
}

// Drops the keys that a straight line between their neighbours already gives.
function thin(when,rows,limit){
  const keep=[0],last=rows.length-1,turned=limit===undefined;
  const off=(a,b,i)=>{const t=(when[i]-when[a])/(when[b]-when[a]),v=rows[a].map((c,k)=>c+(rows[b][k]-c)*t);
    if(!turned)return size(sub(v,rows[i]))/limit;
    const l=size(v);return Math.sqrt(Math.max(0,2-2*Math.abs(v.reduce((s,c,k)=>s+c*rows[i][k],0)/l)))*2/(.9*rad);};
  const split=(a,b)=>{let worst=1,at=0;for(let i=a+1;i<b;i++){const e=off(a,b,i);if(e>worst){worst=e;at=i;}}if(at){split(a,at);split(at,b);}else keep.push(b);};
  split(0,last);
  return {times:keep.map(i=>when[i]),values:keep.map(i=>rows[i])};
}

// "lead" names the side that acts when no hand holds anything, "leap" scales
// the jump, "stiff" how far the back turns while standing, and "extra" adds moves of its own.
// "raw" returns every frame.
export function clips(all,height,{lead,leap,stiff=1,extra,raw}={}){
  const bones=all.filter(b=>!b.patch),limbs=[...new Set(bones.map(b=>b.limb).filter(Boolean))],ground=all.ground??0,trunk=all.trunk??{lo:[-.2*height,.3*height,-.1*height],hi:[.2*height,.7*height,.1*height]};
  const legs=limbs.filter(l=>l.kind==='leg'),arms=limbs.filter(l=>l.kind==='arm'),wide=(trunk.hi[0]-trunk.lo[0])/height,deep=(trunk.hi[2]-trunk.lo[2]);
  const chest=bones.findIndex(b=>b.chest),head=bones.findIndex(b=>b.limb?.kind==='head');
  for(const l of arms){
    const shut=quat(0,0,l.rest?-l.side*l.rest:0),d=norm(sub(l.to,l.from)),a=norm(sub(l.knee,l.from)),b=norm(sub(l.to,l.knee)),c=cross(a,b);
    l.along=d;l.hang=clamp(-turn(shut,d)[1])**2;l.bent=Math.acos(clamp(dot(a,b),-1,1))/rad;l.hinge=l.bent>12?norm(c):[-1,0,0];
  }
  for(const l of legs){
    const [hip,knee,ankle]=[l.from,l.knee,l.ankle],a=sub(knee,hip),b=sub(ankle,knee),bow=add(sub(knee,hip),norm(sub(ankle,hip)),-dot(sub(knee,hip),norm(sub(ankle,hip))));
    l.thigh=size(a);l.shin=size(b);l.bend=legs.length>2&&(bow[2]<-1e-4||Math.abs(bow[2])<=1e-4&&!l.front)?-1:1;
    const base=[0,0,l.bend],rest=d=>frame(norm(d),norm(add(base,norm(d),-dot(base,norm(d)))));
    l.restUpper=rest(a);l.restLower=rest(b);
  }
  // Offsets are written in leg lengths, so a dwarf and a giant share a move.
  all.soft=!legs.length;
  const L=legs.length?Math.max(...legs.map(l=>l.from[1]))-ground:.42*height;
  // The hand that hangs lowest is the free one. The loaded hand strikes.
  for(const l of arms)l.armed=(l.load??0)>.22*height;
  const load=l=>l.armed?l.load:0,active=[...arms].sort((a,b)=>load(b)-load(a)||(b.side===lead)-(a.side===lead)||a.side-b.side)[0],free=[...arms].sort((a,b)=>load(a)-load(b)||a.to[1]-b.to[1]||(b.side===lead)-(a.side===lead)||a.side-b.side)[0];
  const m={leap,heavy:clamp((wide-.3)/.3),arms,active,free,floats:all.floats,lying:clamp((legs.length>2?.42*(trunk.hi[0]-trunk.lo[0]):.42*deep)/L,.05,.8)};
  const library=[...legs.length>2?beast(m):legs.length===2?biped(m):blob(m),...extra?.(m)??[]];
  const zero=[0,0,0],upright=quat(0);

  // Every bone at one moment, before anything trails.
  const place=(f,seen)=>{
    const local=[],world=[],spot=[],k=Math.sqrt(1/(f.squash??1)),grow=[k,f.squash??1,k];
    bones.forEach((b,i)=>{
      const {limb}=b,up=b.parent;let q=upright;
      if(up<0)q=quat(...(f.turn??zero).map(v=>v*f.firm));
      else if(b.chest)q=quat(...(f.chest??zero).map(v=>v*f.firm));
      else if(limb.kind==='head'&&i===head)q=f.head?quat(...f.head):times(back(world[up]),quat(...f.look??zero));
      else if(limb.kind==='arm'){
        const a=f.arm?.(limb)??{},open=limb.rest?-limb.side*limb.rest*(1-(a.free??0)):0;
        if(i===limb.bone){
          const lift=a.aim?aim(limb,limb.side*.5,.84)*a.aim:0,[x=0,y=0,z=0]=a.up??zero;
          q=times(quat(x,y,z+lift),quat(0,0,open));
          // Some moves say where the whole arm points, whatever it was doing.
          if(a.to){let k=1;const d=turn(q,limb.along),goal=[0,0,0];for(const [v,w] of a.to){k-=w;v.forEach((c,j)=>{goal[j]+=c*w;});}q=times(between(d,norm(add(goal,d,Math.max(0,k)))),q);}
        }else if(i===limb.lower){q=quat(...a.low??zero);if(a.flex)q=times(hinge(limb.hinge,(a.flex[0]-limb.bent)*a.flex[1]),q);}
        else{
          q=quat(...a.hand??zero);
          // Whoever holds something keeps it upright while the arm moves.
          if(a.steady&&limb.armed){const w=times(world[up],q),aimed=quat(...a.tilt??zero),same=w.reduce((v,c,j)=>v+c*aimed[j],0)<0?-1:1,m=w.map((c,j)=>c*(1-a.steady)+same*aimed[j]*a.steady),l=size(m);q=times(back(world[up]),m.map(c=>c/l));}
        }
      }else if(limb.kind==='tail'&&i===limb.bone)q=quat(...(f.tail?.(limb)??zero));
      else if(limb.kind==='wing'){const [y=0,z=0]=f.wing?.(limb)??zero;q=i===limb.bone?quat(0,-limb.side*y,limb.side*z):quat(0,0,limb.side*z*.35);}
      else if(limb.kind==='strand'&&all.soft)q=quat(7*wave(f.u,f.beat,.1*limb.order+.12*limb.chain.indexOf(i)),0,9*wave(f.u,f.beat,.17*limb.order+.12*limb.chain.indexOf(i)));
      else if(limb.kind==='ear'&&i===limb.bone)q=quat(...(f.ear?.(limb)??zero));
      else if(limb.kind==='leg'){
        if(i!==limb.bone)return;
        const hip=add(spot[up],turn(world[up],sub(b.at,bones[up].at))),t=f.foot?.(limb)??{at:zero},pitch=t.pitch??0,sole=quat(pitch,t.yaw??0);
        // The sole tips over the toes when it leaves and over the heel when it lands.
        const pivot=[0,ground-limb.ankle[1],pitch>0?limb.toe:-.3*limb.toe],rocked=add(pivot,turn(sole,pivot),-1);
        const target=add(add(limb.ankle,[t.at[0],t.at[1]+(t.lift??0),t.at[2]],L),rocked);
        let [u,s,e]=legPose(limb,hip,target,world[up],sole);
        if(f.slack){const g=f.leg(limb),loose=[times(world[up],quat(...g.up))];loose.push(times(loose[0],quat(...g.low)));loose.push(times(loose[1],quat(...g.foot)));
          const mix=(a,b)=>{const s=a.reduce((v,c,j)=>v+c*b[j],0)<0?-1:1,q=a.map((c,j)=>c*(1-f.slack)+s*b[j]*f.slack),l=size(q);return q.map(c=>c/l);};[u,s,e]=[mix(u,loose[0]),mix(s,loose[1]),mix(e,loose[2])];}
        [[i,u],[limb.lower,s],[limb.end3,e]].forEach(([j,q],n)=>{
          const p=bones[j].parent;world[j]=q;local[j]=times(back(world[p]),q);spot[j]=n?add(spot[p],turn(world[p],sub(bones[j].at,bones[p].at))):hip;
        });
        return;
      }
      local[i]=q;world[i]=up<0?q:times(world[up],q);
      spot[i]=up<0?add(b.at,f.move??zero,L):add(spot[up],turn(world[up],sub(b.at,bones[up].at)));
    });
    if(seen)seen(local,world,spot);
    return {local,world,spot,move:f.move??zero,grow:f.squash===undefined?undefined:grow};
  };

  // Tips swing on springs. The last turn of a loop starts where it ends.
  const trail=bones.map((b,i)=>({b,i,s:b.tip&&springs[b.limb.kind]})).filter(({b,s})=>s&&(b.limb.kind!=='wing'||!b.upper));
  const follow=(frames,seconds,loop,speed)=>{
    const dt=seconds/(frames.length-1),fast=speed*L/height,state=new Map(),rounds=loop?Math.ceil(3/seconds)+1:1;
    const run=(f,record)=>{
      for(const {b,i,s:[pull,brake,air,most]} of trail){
        const up=b.parent,arm=sub(b.tip,b.at),l=size(arm),q=times(f.world[up],f.local[i]),pin=add(f.spot[up],turn(f.world[up],sub(b.at,bones[up].at))),goal=add(pin,turn(q,arm));
        let s=state.get(i);if(!s)state.set(i,s={x:goal,v:[0,0,0]});
        for(let n=0;n<2;n++){
          const h=dt/2,force=s.x.map((c,a)=>pull*(goal[a]-c)-brake*s.v[a]+(a===2?-pull*air*fast*l:0));
          s.v=add(s.v,force,h);let x=add(s.x,s.v,h),d=sub(x,pin);
          // A cape never goes through the back it hangs from.
          if(b.limb.kind==='cape'){const r=turn(back(f.world[b.limb.host]),d),rest=turn(back(f.world[b.limb.host]),turn(f.world[b.limb.host],arm)),z=rest[2]+.03*l;if(r[2]>z){r[2]=z;d=turn(f.world[b.limb.host],r);}}
          const straight=norm(b.limb.kind==='cape'?turn(f.world[b.limb.host],arm):sub(goal,pin)),open=dot(norm(d),straight),limit=Math.cos(most*rad);
          if(open<limit){const flat=norm(add(norm(d),straight,-open));d=add(straight.map(v=>v*limit),flat,Math.sin(most*rad));}
          x=add(pin,norm(d),l);if(x[1]<ground+.012*height)x[1]=ground+.012*height;
          s.v=x.map((c,a)=>(c-s.x[a])/h);s.x=x;
        }
        const bend=between(norm(turn(q,arm)),norm(sub(s.x,pin))),w=times(bend,q);
        f.world[i]=w;f.spot[i]=pin;if(record)record(i,times(back(f.world[up]),w));
      }
    };
    const keep=frames.map(()=>new Map());
    for(let r=0;r<rounds;r++)frames.forEach((f,j)=>{if(j||!loop||!r)run({...f,world:[...f.world],spot:[...f.spot]},r===rounds-1||!loop?(i,q)=>keep[j].set(i,q):undefined);else if(r===rounds-1)frames[0].later=true;});
    if(loop)keep[0]=keep.at(-1);
    keep.forEach((k,j)=>k.forEach((q,i)=>{frames[j].local[i]=q;}));
  };

  return library.map(({name,seconds,loop,speed=0,pose})=>{
    const count=Math.max(12,Math.round(seconds*30)),when=Array.from({length:count+1},(_,i)=>i/count*seconds);
    const frames=when.map((_,i)=>place({u:i/count,firm:name==='fall'?1:stiff,beat:Math.max(1,Math.round(seconds/1.4)),...pose(i/count)}));
    follow(frames,seconds,loop,speed);
    if(raw)return {name,loop,seconds,speed:speed*L,when,frames};
    const tracks=[];
    bones.forEach((b,bone)=>{
      const rows=frames.map(f=>f.local[bone]);
      rows.forEach((q,i)=>{if(i&&q.reduce((s,v,k)=>s+v*rows[i-1][k],0)<0)rows[i]=q.map(v=>-v);});
      if(rows.some(q=>Math.abs(q[3])<1-1e-7))tracks.push({bone,path:'rotation',...thin(when,rows)});
      if(b.parent<0&&frames.some(f=>f.move.some(Boolean)))tracks.push({bone,path:'translation',...thin(when,frames.map(f=>f.move.map(v=>v*L)),.003*height)});
      if(b.parent<0&&frames.some(f=>f.grow))tracks.push({bone,path:'scale',...thin(when,frames.map(f=>f.grow??[1,1,1]),.006)});
    });
    return {name,loop,seconds,speed:+(speed*L).toFixed(4),tracks,shows:shows(all,name,seconds)};
  });
}

function shows(all,name,seconds){
  return all.map((b,bone)=>({b,bone})).filter(({b})=>b.patch).map(({b,bone})=>{
    const times=[0],on=[false];
    for(const [from,to] of (b.patch==='talk'?words:winks)[name]??[]){
      if(from>=seconds)continue;
      times.push(from);on.push(true);
      if(to<seconds){times.push(to);on.push(false);}
    }
    if(times.at(-1)<seconds){times.push(seconds);on.push(on.at(-1));}
    return {bone,times,on};
  });
}

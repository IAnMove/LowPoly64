// Coordinates are local to the road. Positive Z faces the viewer, on either side.
const districts = {
  arcade: { light:'#ffaa65', icon:'M8 3H12V7H20V3H24V7H28V12H31V24H26V20H6V24H1V12H4V7H8Z' },
  market: { light:'#ffb552', icon:'M3 11H29L25 28H7ZM7 10L13 2H16L10 10ZM16 2H19L25 10H22Z' },
  hotel:  { light:'#ffcb83', icon:'M3 13Q16 24 29 13V24H3ZM3 8H29V11H3Z' },
  office: { light:'#87cbff', icon:'M3 10H11V29H3ZM13 3H21V29H13ZM23 14H29V29H23Z' },
  garage: { light:'#9be2e4', icon:'M14 1H25L18 12H27L9 31L13 18H5Z' },
};

export function makeStreetPavement({side,roadWidth,walkWidth,length,seed,accent,lit,wet,style}) {
  const {light, icon}=districts[style];
  const parts=[];
  const x=offset=>side*(roadWidth/2+offset);
  const box=(at,size,color,finish={})=>parts.push({shape:'box',at,size,color,...finish});
  const steel=lit?'#3b3448':'#505368';
  const trim=lit?'#776882':'#96949d';

  // Three adjoining strips share the same top surface.
  box([x(.1),.065,0],[.2,.13,length],'#b5a59d',{texture:'concrete'});
  box([x(.235),.065,0],[.07,.13,length],style==='garage'?'#fabe53':steel);
  box([x((walkWidth+.27)/2),.065,0],[walkWidth-.27,.13,length],wet?'#766781':'#9b9094',{texture:'tile'});

  // Keep the denser guard rails in the foreground with a gap for pedestrians.
  const span=Math.min(14,length*.2);
  const end=length*.36;
  for (const z of [end-span/2,end-1.5*span-4]) {
    const rail=x(.14);
    box([rail,.91,z],[.074,.07,span],trim);
    box([rail,.52,z],[.05,.05,span],steel);
    for(let i=0;i<6;i++) box([rail,.52,z+span*(i/5-.5)],[.08,.78,.09],steel);
  }

  // Stagger the lights between the blade signs. The nearest pair frames the view.
  const phase=((seed%97)/96-.5)*1.3;
  const poles=[-.36,-.07,.37].map(f=>length*f+phase-(side===1?2:0));
  const head=style==='office'?5.8:5.35;
  const post=x(.29);
  const lens=x(-1.04);
  const base=.13, height=7.15, cableY=base+height-.04;
  for (const z of poles) {
    parts.push({shape:'cylinder',at:[post,base+height/2,z],size:[.1,height,.1],color:steel});
    box([post,.34,z],[.19,.42,.19],steel,{shape:'taper'});
    box([(post+lens)/2,head,z],[Math.abs(post-lens),.092,.1],steel);
    box([lens,head,z],[.74,.151,.426],steel);
    box([lens,head-.138,z],[.61,.126,.343],lit?'#fff5cf':'#c6c6bf',lit?{material:'Basic'}:{});
    if (lit) {
      box([lens,head-.138,z+.23],[1.84,1.66,.012],light,{texture:'glow',opacity:.56});
      box([lens,.018,z],[1.94,.012,wet ? 6.6 : 2.55],light,{texture:'glow',opacity:wet ? .43 : .19});
    }
  }

  // Two sloped segments per span suggest cable sag above the shop signs.
  const sag=.42+(seed%13)*.014;
  for (let i=1;i<poles.length;i++) {
    const half=(poles[i]-poles[i-1])/2;
    const angle=Math.atan2(sag,half)*180/Math.PI;
    for (const dir of [-1,1]) {
      box([post,cableY-sag/2,poles[i-1]+half*(1+dir/2)],
        [.037,.037,Math.hypot(half,sag)],'#261d32',{rotation:[-dir*angle,0,0]});
    }
  }

  // A curbside vending cabinet with a street-facing display and a district pictogram.
  const kiosk=length*.25+phase;
  const face=lit?'Basic':'Lambert';
  box([x(.69),1,kiosk],[.56,1.74,.89],trim,{texture:'metal'});
  box([x(.69),1.92,kiosk],[.63,.1,.97],accent);
  box([x(.39),1.23,kiosk],[.77,.95,.04],accent,{texture:'shop',rotation:[0,-side*90,0],material:face});
  box([x(.69),1.55,kiosk+.464],[.5,.5,.038],accent,{texture:'svg:'+icon,material:face});
  return parts;
}

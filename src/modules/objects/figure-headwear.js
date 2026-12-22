// Hats and helmets measured from the head, so that they fit any size of it.
// They are named after their shape. Nothing here knows who wears them.
export const hats=['cap','brim','cone','tall','chef','crown','hood','helmet'];

// crown is the centre of the head and hh, hw, hd are its measures. Returns
// strokes as [id, colour, body] and the height of the highest point.
export function headwear({word='cap',size=[],color,band,crown:[,cy,cz],hh,hw,hd,brow=cy,at}){
  const slices=rows=>'Y '+rows.map(([y,z,w,d=w])=>at([0,y,cz+z*hd,Math.max(1.4,w*hw),Math.max(1.4,d*hd)])).join(' '),out=[],put=(id,c,body)=>out.push([id,c,body]);
  const foot=cy+Math.max(.26,Math.min(.36,(brow-cy)/hh+.1))*hh,trim=band?.color??color;
  // A size smaller than the head is the height alone.
  const [tall=hh*({cone:1.15,tall:.8,chef:.8,crown:.4}[word]??.5),across=0]=size,l=Math.max(tall,.2*hh),reach=Math.max(across/hw,1.3);
  const ring=(y,w,h,c=trim)=>put('hatBand',c,slices([[y,-.05,w],[y+h,-.05,w*.99]]));
  if(word==='hood'||word==='helmet'){
    const hard=word==='helmet';
    put('hat',color,slices([[cy-.44*hh,-.2,.94,.72],[cy-.2*hh,-.18,1.16,.86],[cy+.12*hh,-.13,1.22,1.06],[cy+.34*hh,-.04,1.16,1.18],[cy+.5*hh,-.05,.84,.9],[cy+.6*hh,-.08,.36,.4]]));
    // The rim frames the face and leaves it free.
    put('hatRim',hard?color:trim,'path '+[[-.42,-.44],[-.58,-.1],[-.5,.24],[0,.42],[.5,.24],[.58,-.1],[.42,-.44]].map(([x,y])=>at([x*hw,cy+y*hh,cz+(hard?.34:.3)*hd*(1-.55*Math.abs(x))+.08*hd,.13*hw])).join(' '));
    if(hard&&band)put('hatBand',trim,'path '+at([0,cy+.44*hh,cz+.4*hd,.1*hw])+' '+at([0,cy+.68*hh,cz-.05*hd,.14*hw])+' '+at([0,cy+.3*hh,cz-.58*hd,.1*hw]));
    if(!hard)put('hatTip',color,'path '+at([0,cy+.42*hh,cz-.3*hd,.6*hw])+' '+at([0,cy+.2*hh,cz-.68*hd,.3*hw])+' '+at([0,cy-.06*hh,cz-.86*hd,1.5]));
    return {strokes:out,top:cy+(hard&&band?.75:.6)*hh};
  }
  if(word==='crown'){
    put('hat',color,slices([[foot,-.05,1.1],[foot+.5*l,-.05,1.18]]));
    for(const [i,a] of [90,30,-30,-90,-150,150].entries()){
      const x=Math.cos(a*Math.PI/180),z=Math.sin(a*Math.PI/180);
      put('hatPoint'+i,color,'path '+at([x*.5*hw,foot+.36*l,cz+(z*.5-.05)*hd,.3*hw])+' '+at([x*.56*hw,foot+l,cz+(z*.56-.05)*hd,1.5]));
      if(band)put('hatGem'+i,trim,'ball '+at([x*.59*hw,foot+.26*l,cz+(z*.59-.05)*hd])+' '+at([.14*hw,.14*hw,.14*hw]));
    }
    return {strokes:out,top:foot+l};
  }
  const body={
    cone:[[0,-.05,1.14],[.3,-.05,.8],[.62,-.1,.46],[.86,-.2,.22],[1,-.34,.05]],
    tall:[[0,-.05,1.06],[.5,-.05,1],[.98,-.05,1.12],[1,-.05,1.04]],
    chef:[[0,-.05,1.08],[.42,-.05,1.06],[.56,-.05,1.4],[.82,-.07,1.44],[1,-.08,.8]],
  }[word]??[[-.06,-.05,1.14],[.4,-.05,1.16],[.78,-.06,.86],[1,-.07,.4]];
  put('hat',color,slices(body.map(([y,z,w])=>[foot+y*l,z,w])));
  ring(foot+.02*l,word==='cone'?1.17:1.13,Math.max(1.5,(word==='chef'?.2:.1)*hh));
  if(word==='cap')put('hatBrim',trim,'ball '+at([0,foot+.02*hh,cz+.6*hd])+' '+at([.86*hw,Math.max(1.6,.08*hh),.62*hd]));
  else if(word!=='chef')put('hatBrim',color,slices([[foot-.05*hh,-.05,reach*.94+.3],[foot,-.05,reach+.35],[foot+.05*hh,-.05,reach*.9+.3]]));
  return {strokes:out,top:foot+l};
}

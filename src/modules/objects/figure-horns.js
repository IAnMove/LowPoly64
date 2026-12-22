// What grows on top of a head. p is the point of the skull on the +X side, l
// the length and w the thickness.
export const hornKinds=['curl','single','antenna','antlers'];

export function horns({word,l,w,p:[x,y,z],color,tip,crown,hh,hd,at}){
  const path=(...points)=>'path '+points.map(at).join(' ');
  if(word==='single')return [['horn',color,path([0,crown[1]+.4*hh,crown[2]+.22*hd,w],[0,crown[1]+.44*hh+l*.5,crown[2]+.26*hd+l*.2,w*.6],[0,crown[1]+.46*hh+l,crown[2]+.3*hd+l*.42,1])]];
  if(word==='antenna'){
    const thick=Math.max(1.4,Math.min(w,l*.16)),end=[x*1.3+l*.24,y+l,z+l*.18],ball=Math.max(3.4,thick*2.4);
    return [['horn*',color,path([x*.7,y-l*.1,z,thick],[x*.9+l*.06,y+l*.55,z,thick],[...end,thick])],['hornTip*',tip??color,'ball '+at(end)+' '+at([ball,ball,ball])]];
  }
  if(word==='antlers'){
    const a=[x+l*.42,y+l*.5,z-l*.12];
    return [['horn*',color,path([x*.8,y-l*.12,z,w*1.2],[...a,w],[x+l*.62,y+l,z-l*.1,1.4])],['hornFork*',color,path([x*.8+l*.24,y+l*.25,z-l*.06,w*.9],[x+l*.2,y+l*.72,z+l*.14,1.4])],
      ['hornTip*',color,path([...a,w*.9],[x+l*.86,y+l*.66,z+l*.04,1.4])]];
  }
  const curl=word==='curl';
  return [['horn*',color,path([x,y-l*.12,z,w],[x+l*(curl?.45:.18),y+l*.5,z-l*.15,w*.7],[x+l*(curl?.3:.22),y+l*(curl?.85:1),z+l*(curl?.3:-.3),1])]];
}

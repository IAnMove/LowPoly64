import { stream } from './world-noise.js';

// The facade is one low-resolution texture. A distant tower costs the same
// number of draw calls as a two-storey house. No external images or fonts.
export function paintFacade(ctx,color,{floors,columns,trim},seed=37){
  const {width:w,height:h}=ctx.canvas;
  const random=stream(seed^floors*37^columns*127);
  function rect(x,y,width,height,ink){
    ctx.fillStyle=ink;
    ctx.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(width)),Math.max(1,Math.round(height)));
  }
  rect(0,0,w,h,color);
  const col=w/columns,level=h/floors;
  for(let i=0;i<w*h*.04;i++){
    rect(random()*w,random()*h,random()*col*.18,random()*level*.058,random()<.58?'#55303a12':'#fff3da26');
  }
  const shade=['#3c4056','#4c5167','#30394c','#5a5264','#455c66'];
  for(let y=0;y<floors;y++){
    const edge=y*level;
    rect(0,edge,w,level*.051,'#5e3a4560');
    rect(0,edge+level*.054,w,level*.021,'#fff6d652');
    for(let x=0;x<columns;x++){
      const left=(x+.27)*col,top=edge+.24*level;
      const aw=col*.46,ah=level*.5;
      const light=random()<.22;
      const glass=light?'#ffc36d':shade[Math.floor(random()*shade.length)];
      rect(left-col*.062,top-level*.052,aw+col*.124,ah+level*.12,'#60384455');
      rect(left-col*.048,top-level*.044,aw+col*.096,ah+level*.08,'#f9e3be');
      rect(left,top,aw,ah,glass);
      rect(left,top,aw,level*.091,'#191e3347');
      rect(left,top+ah*.55,aw,ah*.41,light?'#fff5b95e':'#8893b242');
      rect(left+aw*.48,top,col*.037,ah,'#241e2e');
      rect(left,top+ah*.4,aw,level*.035,'#241e2e');
      if(col>=15)for(const side of [-.16,.5]){
        rect(left+col*side,top,col*.12,ah,trim);
        rect(left+col*side,top+level*.048,col*.12,ah*.35,'#201e3540');
      }
      rect(left-col*.09,top+ah,col*.64,level*.063,'#efe0c2');
      rect(left-col*.09,top+ah+level*.06,col*.64,level*.047,'#54343d99');
      if(y>0&&y<floors-1&&(y+x)%3===1){
        rect(left-col*.13,top+ah*.62,col*.72,level*.039,'#353444');
        for(let i=0;i<=6;i++)rect(left+col*(-.13+i*.12),top+ah*.62,1,level*.26,'#302c3de0');
        rect(left-col*.14,top+ah+level*.05,col*.75,level*.056,'#494153');
      }
    }
  }
  rect(0,0,w,level*.116,'#452e484f');
  for(const x of [0,w-col*.065])rect(x,0,col*.065,h,'#fae2b777');
}

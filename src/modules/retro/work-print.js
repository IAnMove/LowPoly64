// The loft UV wraps horizontally, with the sternum at u=.5. Draw in a
// fixed two-to-one atlas so PS1 and PS2 have the same seams at different
// pixel densities. All pigment is baked into the editable diffuse map.
export function paintWork(ctx,{cut,trim,shade,plain,part}){
  const {width:w,height:h}=ctx.canvas;
  const bib=cut==='overalls',jacket=cut==='jacket';
  const dark='#101825',sun='#fff2d6';
  ctx.save();
  ctx.scale(w/256,h/128);
  function paint(color,alpha=1){
    ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.fillStyle=color;
  }
  function rect(x,y,width,height,color,alpha){
    paint(color,alpha);ctx.fillRect(x,y,width,height);
  }
  function line(points,color,thickness=1,alpha=1){
    paint(color,alpha);ctx.lineWidth=thickness;ctx.beginPath();
    for(let i=0;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.stroke();
  }
  function fill(points,color,alpha){
    paint(color,alpha);ctx.beginPath();
    for(let i=0;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.closePath();ctx.fill();
  }
  function thread(x1,y1,x2,y2,alpha=.61){
    line([x1,y1,x2,y2],dark,2,.49);
    ctx.setLineDash([1.5,1.4]);
    line([x1+.45,y1-.5,x2+.45,y2-.5],sun,.87,alpha);
    ctx.setLineDash([]);
  }
  function pocket(x,y,w,d,flap){
    rect(x-1,y+1,w+2,d+2,dark,.31);
    rect(x,y,w,d,shade,.81);
    rect(x,y,w,d,flap?dark:sun,flap?.15:.07);
    thread(x+1,y,x+1,y+d-1);thread(x+w-1,y,x+w-1,y+d-1);
    thread(x+1,y+d-1,x+w-1,y+d-1);
    if(flap){
      fill([x-1,y,x+w+1,y,x+w+1,y+6,x+w*.52,y+9,x-1,y+6],dark,.64);
      fill([x-1,y-1,x+w+1,y-1,x+w+1,y+4.5,x+w*.52,y+7.5,x-1,y+4.5],shade,.98);
      rect(x-1,y-1,w+2,1.5,sun,.3);
      rect(x+w/2-.9,y+3,1.8,2,trim,.96);
    }else{
      rect(x,y,w,1.4,dark,.85);thread(x,y+3,x+w,y+3);
      rect(x+w-6,y+4,5,3,trim);rect(x+w-5,y+5,3,.8,dark,.65);
    }
  }
  if(part==='sleeve'){
    // The printed stripe follows the vertices at every elbow angle.
    // Separate cylinders used to intersect the tapered sleeve.
    rect(0,68,256,22,dark,.58);
    rect(0,70,256,14,trim,.96);
    rect(0,71,256,2,sun,.66);
    rect(0,87,256,3,trim,.94);
    for(const x of [37,165]){
      rect(x-2,0,4,128,dark,.32);
      thread(x,4,x,125,.53);
    }
    for(let i=0;i<8;i++){
      const x=i*34;
      line([x,13,x+16,31,x+29,36],dark,4,.27);
      line([x,9,x+16,27,x+29,32],sun,2,.19);
    }
    ctx.restore();return;
  }
  if(part==='bag'){
    for(const x of [4,64,128,192,251]){
      rect(x-2,0,4,128,dark,.29);
      thread(x,0,x,128);
    }
    for(const y of [5,10,117,122]){
      rect(0,y-1,256,2,dark,.35);thread(0,y,256,y);
    }
    for(let i=0;i<128;i+=3)rect(0,i,256,1,sun,.066);
    ctx.restore();return;
  }
  // Seam under each arm and a yoke across the shoulders.
  for(const x of [64,192]){
    rect(x-3,0,6,128,dark,.12);
    thread(x,4,x,125,.36);
  }
  line([0,31,43,29,64,18,89,29,128,40,167,29,192,18,213,29,256,31],dark,2,.47);
  if(!plain&&bib){
    rect(0,0,256,84,'#9bafbf',.21);
    for(let x=0;x<256;x+=6)rect(x,0,1,83,dark,.12);
    rect(0,84,256,44,shade,.96);
    rect(0,84,256,44,dark,.27);
    for(const side of [-1,1]){
      const x=128+side*20;
      const back=side<0?235:21;
      for(const [a,b] of [[x,x],[back,back-side*21]]){
        const path=[a,0,b,91];
        line(path,dark,12,.42);line(path,shade,10);
        for(const n of [-4,4])thread(a+n,0,b+n,91,.58);
      }
    }
    const panel=[102,42,154,42,156,78,174,90,82,90,100,78];
    fill(panel,shade);fill(panel,dark,.21);
    thread(102,44,154,44);thread(102,43,100,78);thread(154,43,156,78);
    thread(0,90,256,90);thread(0,94,256,94);
    pocket(113,50,30,27,false);
    thread(121,53,121,76,.47);
    for(const x of [116,119])rect(x,46,1.4,6,trim,.93);
  }else if(!plain){
    // Full-width coloured yoke with two reflective woven edges.
    if(jacket){
      for(const [y,n,c,a] of [[32,14,dark,.38],[32,9,trim,.97],[34,1,sun,.76],[44,1.5,trim,.83]])
        line([0,y,64,y-9,101,y,128,y+2,155,y,192,y-9,256,y],c,n,a);
      for(const x of [99,158])line([x,91,x+(x<128?6:-6),112],dark,4,.79);
      pocket(102,46,19,21,true);
      rect(136,47,19,7,dark,.67);rect(137,48,17,5,trim,.93);
      for(let x=140;x<151;x+=3)rect(x,49,1.5,3,dark,.76);
    }else{
      for(const x of [93,138])pocket(x,43,25,26,true);
      rect(0,87,256,8,dark,.31);
      thread(0,86,256,86);thread(0,95,256,95);
    }
    rect(125,15,6,107,dark,.79);
    for(let y=19;y<123;y+=3){
      rect(127,y,1.25,1.8,sun,.72);
      rect(128,y+1.6,1.25,1.5,trim,.8);
    }
    thread(124,18,124,122);thread(132,18,132,122);
  }
  fill([114,0,128,24,142,0],dark,.85);
  line([114,0,128,24,142,0],sun,1.4,.51);
  // Fine canvas weave, worn folds and the recessed edge of the hem.
  for(let i=0;i<256;i+=3)line([i,0,i+2,128],sun,.6,.092);
  for(const x of [0,64,128,192,256])for(const side of [-1,1])for(let i=0;i<4;i++){
    const y=76+i*11+(x%3),end=x+side*(12+(i*11)%25);
    line([x,y,end,y+6],dark,2.1,.19);line([x,y-2,end,y+5],sun,1.3,.16);
  }
  rect(0,121,256,7,dark,.35);thread(0,121,256,121);
  ctx.restore();
}

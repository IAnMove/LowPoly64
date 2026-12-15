// A small repeating paper tile, painted into the same local canvas as the
// fabric prints. No external fonts or images are needed for the pattern.
export function wallpaper(ctx,w,h,color){
  ctx.fillStyle=color;
  ctx.fillRect(0,0,w,h);
  ctx.save();
  ctx.scale(w/128,h/128);
  const light='#fff4c52a',dark='#4c341b26';
  ctx.lineWidth=.85;
  for(let x=0;x<128;x+=32){
    ctx.fillStyle=dark;ctx.fillRect(x,0,1,128);ctx.fillRect(x+4,0,.7,128);
    ctx.fillStyle=light;ctx.fillRect(x+2,0,2,128);
    for(let y=-16;y<=144;y+=32){
      ctx.save();
      ctx.translate(x+18,y);
      ctx.strokeStyle=dark;
      ctx.stroke(new Path2D('M0 -16 Q-15 -1 0 16 Q15 -1 0 -16'));
      ctx.fillStyle=dark;
      ctx.fill(new Path2D('M0 -9 Q-5 -3 0 1 Q5 -3 0 -9 M-7 -1 Q-1 -1 0 7 Q-5 5 -7 -1 M7 -1 Q1 -1 0 7 Q5 5 7 -1'));
      ctx.restore();
    }
  }
  ctx.restore();
}

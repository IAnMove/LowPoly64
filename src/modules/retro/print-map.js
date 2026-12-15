// Periodic, layered value noise prevents a straight seam at the UV wrap.
export function grain(x,y,n){
  const ix=Math.floor(x),iy=Math.floor(y);
  const smooth=t=>t*t*(3-2*t);
  const u=smooth(x-ix),v=smooth(y-iy);
  function hash(x,y){
    let h=Math.imul(x%n+59,0x1f1f1f1f)^Math.imul(y%n+37,0x9e3779b9);
    h=Math.imul(h^(h>>>16),0x45d9f3b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  return (1-v)*(hash(ix,iy)*(1-u)+hash(ix+1,iy)*u)+
    v*(hash(ix,iy+1)*(1-u)+hash(ix+1,iy+1)*u);
}

function patina(ctx,w,h,tiles,amount){
  const img=ctx.getImageData(0,0,w,h),data=img.data;
  for(let i=0;i<data.length;i+=4){
    const u=(i/4%w+.5)/w,v=(Math.floor(i/4/w)+.5)/h;
    const field=n=>grain(u*n,v*n,n);
    const pits=field(tiles*9),cloud=.5*field(tiles)+.36*field(tiles*3)+.14*pits;
    const level=cloud+.42*amount;
    const coverage=Math.max(0,Math.min(.95,(level-.72)*16));
    const rust=level>.86?[89,44,28]:level>.77?[153,73,35]:[203,123,55];
    for(let j=0;j<3;j++){
      const oxide=rust[j]*(.77+.34*pits);
      const base=data[i+j]*(.88+.23*pits);
      data[i+j]=base+(oxide-base)*coverage;
    }
  }
  ctx.putImageData(img,0,0);
}

// Flat prints become ordinary, exportable textures. The only vector input
// is a short, validated path (no HTML, URLs, image tags or script).
export function printMap(ctx,finish,shirt,low,board=false,aspect=1){
  const w=ctx.canvas.width,h=ctx.canvas.height;
  const {ink='#ffe6aa',pattern='plain',wear=0,text,art}=finish;
  const tiles=finish.tiles??(pattern==='fold'?1:4);
  if(pattern==='rust')patina(ctx,w,h,tiles,finish.wear??.55);
  ctx.save();
  ctx.scale(w,h);
  ctx.strokeStyle=ctx.fillStyle=ink;
  const dx=1/tiles,dy=shirt?2*dx:1/Math.max(1,Math.round(tiles*aspect));
  ctx.globalAlpha=.77;
  function star(cx,cy,r){
    ctx.beginPath();
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5,t=r*(i%2?.46:1);
      ctx.lineTo(cx+Math.sin(a)*t,cy-Math.cos(a)*t);
    }
    ctx.closePath();ctx.fill();
  }
  for(let i=0;i<tiles;i++)for(let j=0;j*dy<1;j++){
    ctx.save();ctx.translate(i*dx,j*dy);ctx.scale(dx,dy);ctx.lineWidth=.066;
    const rect=(...args)=>ctx.fillRect(...args);
    switch(pattern){
      case 'fold':
        ctx.strokeStyle='#6d4d328f';ctx.lineWidth=.018;
        ctx.stroke(new Path2D('M0 1L.44 .42M1 1L.56 .42 M0 0L.5 .55 1 0'));
        ctx.fillStyle='#68523224';ctx.fill(new Path2D('M0 0H1L.5 .55Z'));
        ctx.strokeStyle='#ffffeb';ctx.lineWidth=.012;
        ctx.stroke(new Path2D('M0 0L.5 .53 1 0'));
        ctx.fillStyle=ink;
        ctx.beginPath();ctx.ellipse(.5,.52,.057,.086,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#ffe4b68f';ctx.lineWidth=.009;ctx.stroke();
        break;
      case 'grid':
        ctx.lineWidth=.072;
        ctx.strokeRect(0,0,1,1);
        ctx.strokeStyle='#ffffe772';ctx.lineWidth=.021;
        ctx.strokeRect(.058,.058,.884,.884);
        break;
      case 'metal':{
        const grad=ctx.createLinearGradient(0,0,.98,.17);
        for(const [t,col] of [[0,'#1c173856'],[.14,'#afb4d229'],[.36,'#eee8d656'],[.44,'#ffffff3c'],
          [.49,'#ffffff16'],[.69,'#1e2c346e'],[.85,'#d7c6b51c'],[1,'#29183155']])grad.addColorStop(t,col);
        ctx.fillStyle=grad;rect(0,0,1,1);
        ctx.fillStyle=ink;
        ctx.globalAlpha=.42;rect(0,.91,1,.038);
        ctx.beginPath();ctx.arc(.116,.17,.036,0,Math.PI*2);ctx.fill();
        ctx.beginPath();ctx.arc(.871,.79,.036,0,Math.PI*2);ctx.fill();
        break;
      }
      case 'stripe':rect(0,.27,1,.41);break;
      case 'star':star(.5,.52,.45);break;
      case 'check':rect(0,0,.5,.5);rect(.5,.5,.5,.5);break;
      case 'plaid':
        ctx.globalAlpha=.48;rect(.19,0,.33,1);rect(0,.19,1,.33);
        ctx.globalAlpha=.9;rect(.62,0,.046,1);rect(0,.62,1,.046);break;
      case 'dots':ctx.beginPath();ctx.arc(.5,.5,.25,0,Math.PI*2);ctx.fill();break;
      case 'diamond':ctx.fill(new Path2D('M.5 0L1 .5L.5 1L0 .5Z'));break;
      case 'brick':
        rect(0,0,1,.06);rect(0,.5,1,.06);rect(0,0,.044,.5);rect(.5,.5,.044,.5);break;
      case 'stone':{
        ctx.globalAlpha=.6;
        ctx.fillStyle='#3229409e';
        rect(0,0,1,.053);rect(0,.5,1,.053);rect(0,0,.028,.5);rect(.5,.5,.028,.5);
        ctx.fillStyle=ink;
        ctx.globalAlpha=.38;rect(0,.053,1,.03);rect(0,.553,1,.03);
        break;
      }
      case 'brocade':{
        ctx.lineWidth=.043;
        ctx.stroke(new Path2D('M0 .5Q.39 .39 .5 0Q.61 .39 1 .5Q.61 .61 .5 1Q.39 .61 0 .5Z'));
        ctx.fill(new Path2D('M.5 .18Q.63 .31 .54 .44Q.68 .34 .82 .5Q.67 .66 .54 .56Q.63 .69 .5 .82Q.37 .69 .46 .56Q.32 .66 .18 .5Q.32 .34 .46 .44Q.37 .31 .5 .18Z'));
        break;
      }
      case 'seal':{
        ctx.translate(.5,.5);
        ctx.lineWidth=.028;
        for(const r of [.19,.4,.46]){
          ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
        }
        ctx.lineWidth=.019;
        for(let m=0;m<8;m++){
          ctx.rotate(Math.PI/4);
          rect(-.018,.397,.036,.07);
          ctx.stroke(new Path2D('M0 .181L.069 .257 0 .378 -.069 .257Z'));
          rect(-.018,.254,.036,.036);
        }
        star(0,0,.15);
        break;
      }
      case 'panel':
        ctx.strokeRect(.04,.04,.92,.92);
        for(const x of [.13,.8])for(const y of [.13,.8])rect(x,y,.07,.07);
        break;
      case 'scale':{
        const rows='M0 0Q.02 .4 .5 .57Q.98 .4 1 0 M0 1Q.47 .86 .5 .57Q.53 .86 1 1';
        ctx.globalAlpha=.41;ctx.strokeStyle='#271638';ctx.lineWidth=.135;
        ctx.stroke(new Path2D(rows));
        ctx.globalAlpha=.79;ctx.strokeStyle=ink;ctx.lineWidth=.064;ctx.stroke(new Path2D(rows));
        ctx.globalAlpha=.47;ctx.strokeStyle='#fffbda';ctx.lineWidth=.035;
        ctx.stroke(new Path2D('M.115 .09Q.144 .312 .46 .45 M.09 .855Q.161 .81 .237 .747'));
        break;
      }
      case 'wood':
        ctx.globalAlpha=.45;rect(0,0,1,.064);
        ctx.lineWidth=.037;
        ctx.stroke(new Path2D('M0 .6Q.25 .54 .44 .69Q.66 .84 1 .6 M0 .26Q.26 .38 .44 .26Q.69 .14 1 .26'));
        break;
      case 'wave':ctx.stroke(new Path2D('M0 .5C.4 -.36 .6 1.36 1 .5'));break;
    }
    ctx.restore();
  }
  ctx.globalAlpha=1;
  if(art||text){
    ctx.translate(.5,shirt?.38:.5);
    ctx.scale(shirt?.235:.84,shirt?.42:.84);
    if(art){
      ctx.save();
      const f=text?.73:1;
      ctx.translate(-.5*f,-.5);ctx.scale(f/32,f/32);
      ctx.fill(new Path2D(art));ctx.restore();
    }
    if(text){
      ctx.scale(1/128,(board?2.16:1)/128);
      ctx.font='900 '+(art?31:48)+'px sans-serif';ctx.textBaseline='middle';ctx.textAlign='center';
      ctx.lineWidth=4;ctx.strokeStyle='#15101a98';
      ctx.strokeText(text,0,art?48:0,128);
      ctx.fillText(text,0,art?48:0,128);
    }
  }
  ctx.restore();
  // Grain is deterministic at a fixed resolution, even across instances.
  const data=ctx.getImageData(0,0,w,h);
  let seed=1729;
  for(let i=0;i<data.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/4294967296;
    const shade=pattern==='rust'?(noise-.5)*(4+19*wear)-(noise<wear*.014?26:0):
      (noise-.5)*(7+66*wear)-(noise<wear*.055?51:0);
    for(let j=0;j<3;j++){
      const v=data.data[i+j]+shade;
      data.data[i+j]=low?Math.round(v/8)*8:v;
    }
  }
  ctx.putImageData(data,0,0);
}

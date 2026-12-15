import { latheSection } from './solid-fields.js';
import { grain } from './print-map.js';

// V on a swept lathe is normalised arc length, including horizontal ledges.
// Use that same distance to put the highlight at the rim and the darkest
// pigment inside. A solid never gets a painted opening.
export function innerBand(row){
  if(row.kind!=='lathe')return;
  const section=latheSection(row.profile,row.wall);
  const lengths=[0];
  let rim=0;
  for(let i=1;i<section.length;i++){
    const [r,y]=section[i],p=section[i-1];
    if(section[rim][1]<=y)rim=i;
    lengths.push(lengths.at(-1)+Math.hypot(r-p[0],y-p[1]));
  }
  if(!rim||rim===section.length-1)return;
  return lengths[rim]/lengths.at(-1);
}

export function paintCeramic(ctx,color,low){
  const {width:w,height:h}=ctx.canvas;
  ctx.fillStyle=color;
  ctx.fillRect(0,0,w,h);
  const image=ctx.getImageData(0,0,w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=y/h,i=(y*w+x)*4;
    const fleck=grain(u*83,v*83,83);
    const wash=grain(u*7,v*7,7);
    const band=Math.sin(v*156+wash*2);
    const shine=Math.pow(.5+.5*Math.cos((u-.24)*2*Math.PI),24);
    const factor=.8+.23*wash+.13*fleck+.036*band;
    for(let k=0;k<3;k++){
      const channel=image.data[i+k]*factor+(24-k*3)*shine+(fleck>.91?16:0);
      image.data[i+k]=low?Math.round(channel/8)*8:channel;
    }
  }
  ctx.putImageData(image,0,0);
}

export function shadeInterior(ctx,edge){
  const {width:w,height:h}=ctx.canvas;
  const at=h*edge;
  // The lathe already maps its first profile point to v=0. Canvas textures
  // are uploaded with flipY=false; use pixel rows, not the box painter's Y.
  ctx.save();
  ctx.resetTransform();
  const shade=ctx.createLinearGradient(0,at,0,h);
  shade.addColorStop(0,'#2d160e33');
  shade.addColorStop(.12,'#210f0b89');
  shade.addColorStop(.72,'#1c0d0ab3');
  shade.addColorStop(1,'#180b09ce');
  ctx.fillStyle=shade;
  ctx.fillRect(0,at,w,h-at);
  ctx.fillStyle='#ffebbb72';
  ctx.fillRect(0,Math.floor(at)-1,w,1);
  ctx.restore();
}

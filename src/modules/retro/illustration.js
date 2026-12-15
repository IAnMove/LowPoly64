// Apply color steps and ink accents in texture space. They follow the
// surface as it moves and remain in the GLB with no postprocessing.
export function plate(data,w,h,art,sky=false){
  if(art==='wash'||art==='noir')return printPlate(data,w,h,art==='noir',sky);
  const cel=art==='cel';
  const original=new Uint8ClampedArray(data);
  const light=(k)=>(original[k]*3+original[k+1]*6+original[k+2])*.1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(y*w+x);
    const l=light(i);
    const j=i+(x+1===w?1-w:1)*4;
    const k=i+(y+1===h?(sky?0:1-h):1)*4*w;
    const edge=Math.max(light(k)-l,light(j)-l);
    const ink=Math.min(1,Math.max(0,(edge-(cel?33:14))/44));
    const shade=Math.round(l/(cel?23:17))*(cel?23:17)-l;
    const hatch=!cel&&!sky?((x+2*y)%7===0&&l<146?.128:0)+((2*x-y)%9===0&&l<91?.114:0):0;
    const offset=shade*(sky?.32:cel?.69:.47);
    const contrast=cel?1.14:.89;
    const outline=(1-hatch)*(1-ink*(cel?.31:.64));
    for(let c=0;c<3;c++){
      const color=l+(original[i+c]-l)*contrast;
      const paper=cel?6-c:9-3*c;
      const dark=c===2?52:24;
      const bright=(color+offset)*(cel?.995:.952)+paper;
      data[i+c]=dark+(bright-dark)*outline;
    }
  }
}

export function dressArt(actor,world){
  const art=world?.art;
  actor.faceArt??=art==='wash'?'cel':art==='noir'?'ink':art;
  if(actor.faceArt==null)delete actor.faceArt;
  if(actor.faceArt==='cel')actor.headScale??=1.16;
}

// Grain follows the UVs, not the camera. Two sizes of overlapping marks
// break up large flat surfaces. No random calls, time or external pictures.
function pigment(x,y){
  let h=Math.imul(x,29163113)^Math.imul(y,49879379);
  h=Math.imul(h^(h>>>16),0x24188c05);
  return ((h^(h>>>15))&255)/255-.5;
}

function printPlate(a,w,h,noir,sky){
  const copy=new Uint8ClampedArray(a);
  const luma=i=>(copy[i]*3+copy[i+1]*6+copy[i+2])*.1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(y*w+x);
    const j=i+(x+1===w?1-w:1)*4;
    const k=i+(y+1===h?(sky?0:1-h):1)*4*w;
    const l=luma(i);
    const edge=Math.max(luma(j)-l,luma(k)-l,0);
    const r=copy[i],g=copy[i+1],b=copy[i+2];
    const tooth=pigment(x,y);
    if(noir){
      const black=Math.min(1,Math.max(0,(edge-9)/31));
      const v=l+tooth*7;
      const hatch=((x+y*2)%6===0&&v<145?1:0)+((2*x-y)%7===0&&v<78?1:0);
      const q=sky?1.42:1;
      const tone=Math.max(0,Math.min(1,v*q/255));
      const ink=(1-.81*black)*(1-.19*hatch);
      const t=(.28*tone+.72*Math.round(tone*5)*.2)*ink;
      const red=Math.max(0,Math.min(1,(r-Math.max(g,b)*1.7-16)/55));
      const cold=Math.min(t,1-t);
      a[i]=12+223*t-77*cold+red*98*ink;
      a[i+1]=16+211*t+23*cold-red*(17+153*t);
      a[i+2]=35+171*t+76*cold-red*(26+137*t);
    }else{
      const dash=pigment((x+(y>>1))>>3,y>>1);
      const stroke=pigment((x+(y>>2))>>4,y>>3);
      const paper=tooth*13+dash*9+stroke*13;
      const band=Math.round((l+paper*.43)/21)*21-l;
      const value=paper+band*.32-Math.min(37,edge*.51);
      const blend=Math.max(0,.14-edge*.002);
      for(let c=0;c<3;c++){
        const color=copy[i+c]+blend*(copy[k+c]+copy[j+c]-2*copy[i+c]);
        const shade=c===0?18:c===1?22:31;
        const light=c===0?254:c===1?242:216;
        a[i+c]=shade+(light-shade)*(l/255)+(color-l)*.97+value;
      }
    }
  }
}

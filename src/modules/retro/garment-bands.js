import { mid } from './kit.js';

// Bands follow the actual cut and the solved limb pose. Reuse the torso's
// sections at every change of slope, so the trim stays on the cloth.
export function torsoBands(k,rows,bands,accent){
  if(!bands?.torso)return;
  const start=rows[0][0],height=rows.at(-1)[0]-start;
  function section(y){
    const j=Math.max(1,rows.findIndex(r=>r[0]>=y));
    const a=rows[j-1],b=rows[j],t=(y-a[0])/(b[0]-a[0]);
    return [y,a[1]+(b[1]-a[1])*t+.0045,a[2]+(b[2]-a[2])*t+.005];
  }
  for(const u of bands.torso){
    const half=Math.min((bands.width??.045)*.5,height*Math.min(u,1-u)*.98);
    const y=start+height*u,lo=y-half,hi=y+half;
    const points=[lo,...rows.map(r=>r[0]).filter(v=>v>lo&&v<hi),hi];
    k.shape('Cinta del torso',[0,0,0],points.map(section),bands.color??accent,'wool',null,16);
  }
}

export function limbBands(k,a,region,upper,lower,radius,accent){
  const marks=a.bands?.[region];
  if(!marks)return;
  const d=Math.hypot(...upper.map((x,i)=>x-lower[i]));
  if(d<.02)return;
  const sleeve=region==='sleeves';
  const size=t=>radius*(sleeve?.069+.026*t:.082+.019*t)+.004;
  for(const u of marks){
    const half=Math.min((a.bands.width??.045)*.5/d,.099);
    const low=u-half,high=u+half;
    k.rod(sleeve?'Cinta de la manga':'Cinta del pantalón',mid(lower,upper,low),mid(lower,upper,high),
      size(low),a.bands.color??accent,'wool',size(high),11);
  }
}

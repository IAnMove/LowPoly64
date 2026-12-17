import { stream, ramp } from './world-noise.js';
import { realmOf } from './realms.js';
import { mix, rgb } from './world-colors.js';

// Distant, cylindrical stone gallery. Perspective within each bay follows its
// plane. All the dark/light borders are painted at the panorama's resolution.
export function paintVault(data,w,h,world,colors,noise){
  const t=realmOf(world);
  const lamp=rgb(t?.lightColor??'#ffbd80'),accent=rgb(t?.glass??'#82bbd1');
  const brass=rgb(t?.metal??'#bc9666'),ink=colors.far;
  const stone=mix(ink,rgb(t?.stone??'#847281'),.54);
  const dark=mix(ink,colors.shade,.24),cold=mix(accent,dark,.54),warm=mix(brass,ink,.5);
  const r=stream(world.seed^91317),count=18,width=Math.tan(Math.PI/count);
  const phase=r(),heights=Float32Array.from({length:h},(_,j)=>Math.tan((.5-(j+.5)/h)*Math.PI)/width);
  for(let i=0;i<w;i++){
    const sector=(i+.5)/w*count+phase;
    const bay=Math.floor(sector),side=Math.tan((sector-bay-.5)*Math.PI*2/count)/width;
    const u=Math.abs(side),stretch=Math.sqrt(1+(u*width)**2);
    const arch=1.53+Math.sqrt(Math.max(0,1.56**2-(u+.78)**2));
    const aperture=1.18+Math.sqrt(Math.max(0,1.15**2-(u+.606)**2));
    const pilaster=u>.77,lit=bay%3===0;
    const plain=.6+.2*Math.cos(side*5.2);
    const fluting=.78-.27*Math.cos((u-.77)*56)+.055*Math.cos(u*119);
    const oculus=u*u;
    for(let j=0;j<h;j++){
      const index=(j*w+i)*4;
      const y=heights[j]*stretch+.56;
      let c=stone,brightness=plain,glow=0;
      if(y>4){
        c=ink;brightness=.57+.18*ramp(18,4,y);
      }else if(y<-.1){
        c=dark;brightness=.8;
      }else{
        const row=Math.floor(8*y),joint=8*y-row;
        const mortar=joint<.064||Math.abs((u+.15*(row&1))%.31)<.012;
        const stoneTone=(mortar?.66:1)*(.78+noise(i*27/w,j*.051,27)*.24);
        if(pilaster){
          const band=Math.abs(y-1.49);
          brightness=fluting*stoneTone;
          if(band<.14||y<.28)brightness=(.95+Math.sin(y*105)*.26)*stoneTone;
          if(band<.026||Math.abs(y-.335)<.018)c=warm;
          if(y>1.64)brightness*=.84;
        }else if(y>arch+.12){
          // The ceiling ribs converge gradually at the pole.
          const radius=Math.abs((y-arch)*.28-u);
          brightness=stoneTone*(radius<.05?.98:.56)*ramp(4.5,2.4,y);
        }else if(y>=arch-.145){
          const d=y-arch;
          c=Math.abs(d+.063)<.024?warm:stone;
          brightness=stoneTone*(.92+.25*Math.sin(d*48));
        }else if(u>.552||y>aperture||y<.18){
          c=dark;brightness=(.8+Math.cos(u*37)*.21)*stoneTone;
          if(Math.abs(y-aperture)<.04)c=warm;
        }else{
          const y0=y-1.48;
          const radius=Math.sqrt(oculus+y0*y0);
          const mullion=y<1.074&&(u<.025||Math.abs(u-.27)<.024);
          const lattice=Math.abs(Math.sin(u*19.4)*Math.sin(y*14));
          const glass=lit||radius<.468;
          const rose=radius<.444;
          const lead=rose?Math.abs(Math.sin(Math.atan2(y0,side)*6))<.173||
            Math.abs(radius-.218)<.022:Math.abs(y-1.064)<.032||mullion||lattice<.095;
          c=glass?(lead?ink:rose&&radius>.224?warm:cold):ink;
          brightness=(glass?.85:.64)+.22*Math.sin(bay*17+row*.6);
          if(glass&&!lead&&rose)brightness*=1.43;
          if(rose&&radius<.09)c=lamp;
        }
        // A tiny lamp between consecutive bays and its pool of reflected light.
        const dx=u-.92,dy=y-.82;
        glow=.72/(1+51*dx*dx+21*dy*dy);
        if(Math.abs(dx)<.034&&dy>-.09&&dy<.11){
          c=lamp;glow=.36;brightness=1;
        }
        brightness*=1-.43*ramp(2.7,4.2,y);
      }
      const grain=(r()-.5)*6;
      for(let k=0;k<3;k++)data[index+k]=c[k]*brightness+lamp[k]*glow+grain;
      data[index+3]=255;
    }
  }
}

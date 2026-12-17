// Painted in spherical coordinates before the skyline and weather. Unlike a
// billboard, the discs keep their phase, tilt and angular size during an orbit.
import { mix } from './world-colors.js';
import { clamp, fractal, ramp } from './world-noise.js';

const pi=Math.PI;
function sphereLayer(data,w,h,body,veil,noise){
  const {bearing,elevation,radius,lit,shade,tilt,style,side}=body;
  const axis=Math.sin(elevation),up=Math.cos(elevation);
  const c=Math.cos(tilt),s=Math.sin(tilt);
  const size=Math.tan(radius);
  const rings=style==='rings',eclipse=style==='eclipse';
  const limit=rings?2.36:eclipse?1.98:1.28;
  const spread=Math.atan(size*limit),near=Math.cos(spread);
  const mixEdge=Math.min(.18,Math.PI/h/size*.63);
  const band=mix(lit,[255,212,159],.63);
  const east=new Float32Array(w),toward=new Float32Array(w);
  for(let i=0;i<w;i++){
    const angle=((i+.5)/w-.5)*2*pi-bearing;
    east[i]=Math.sin(angle);toward[i]=Math.cos(angle);
  }
  const start=Math.max(0,Math.floor(h*(.5-(elevation+spread)/pi)));
  const end=Math.min(h,Math.ceil(h*(.5-(elevation-spread)/pi)));
  for(let j=start;j<end;j++){
    const lat=(.5-(j+.5)/h)*pi;
    const radial=Math.cos(lat),altitude=Math.sin(lat);
    for(let i=0;i<w;i++){
      const depth=axis*altitude+up*radial*toward[i];
      if(depth<near)continue;
      // Project onto the local tangent plane. The atan2 seam never passes
      // through a texture lookup, including on a disc straddling +/-pi.
      const x=east[i]*radial/(depth*size);
      const y=(up*altitude-axis*radial*toward[i])/(depth*size);
      const u=c*x+s*y,v=c*y-s*x;
      const r=Math.hypot(u,v);
      const a=j*w+i,k=a*4;
      const visibility=veil[a]/255;
      const coverage=ramp(1+mixEdge,1-mixEdge,r);
      if(eclipse){
        const corona=ramp(1.95,1,r);
        const plume=noise(u*5+56,v*5+43)*.64+noise(u*21,v*21)*.36;
        const fire=Math.min(1,(.44+.75*plume)*corona*corona);
        const edge=ramp(.941,.998,r)*ramp(1.084,1,r);
        const diamond=ramp(.29,.012,Math.hypot(x-.696*side,y-.696));
        for(let l=0;l<3;l++){
          const base=data[k+l],back=base+(lit[l]-base)*fire;
          const moon=shade[l]*(.46+.47*clamp(r));
          const value=back+(moon-back)*coverage;
          const glare=clamp(edge+.96*diamond);
          const light=value+(band[l]+diamond*82-value)*glare;
          data[k+l]=base+(light-base)*visibility;
        }
        continue;
      }
      const rim=ramp(.77,1,r)*coverage;
      const glow=ramp(1.27,1,r)*.22;
      const z=Math.sqrt(Math.max(0,1-r*r));
      const litSide=clamp(.19+side*.77*u+.46*v+.32*z);
      let value=0;
      if(coverage){
        const terrain=fractal(noise,u*3+12*z+83,v*4+z*.5+49);
        if(rings){
          const stripe=v+.025*terrain-.10*z;
          const cloud=noise(36+u*1.6,stripe*32)*.14+noise(172+u*2,stripe*99)*.065;
          value=clamp(litSide*.72+cloud+.09*terrain+.05);
        }else{
          const high=noise(u*46+12*z,v*46+z);
          const rock=.13*high+.18*terrain;
          value=clamp(.14+litSide*(.64+rock)-.095*ramp(.57,.72,terrain));
          if(style==='blood')value=clamp(.36+.24*litSide+.4*high-.35*ramp(.48,.62,terrain));
        }
      }
      let ring=0,light=0;
      if(rings){
        const radial=Math.hypot(u,v/.314);
        // Negative v is the foreground half. The planet masks the arc
        // behind it, and throws a short shadow on the unlit ring edge.
        if(radial>1.17&&radial<2.31&&(v<0||coverage<1)){
          const mask=ramp(1.19,1.24,radial)*ramp(2.26,2.14,radial);
          const grains=noise(radial*56,83);
          const split=ramp(1.74,1.8,radial)*ramp(1.93,1.88,radial);
          const shadow=1-.64*ramp(.18,.62,-side*u)*ramp(.72,.04,v+.22);
          ring=mask*(.46+.37*grains+.16*Math.cos(radial*31))*(1-.89*split);
          ring*=v<0?1:1-coverage;
          light=shadow*(.79+.16*grains+.14*Math.sin(radial*96));
        }
      }
      for(let l=0;l<3;l++){
        const base=data[k+l],back=base+(lit[l]-base)*glow;
        const point=shade[l]+(lit[l]-shade[l])*value;
        const halo=point+(lit[l]-point)*rim*.85;
        let next=back+(halo-back)*coverage;
        next+=(band[l]*light-next)*ring;
        data[k+l]=base+(next-base)*visibility;
      }
    }
  }
}

export function paintOrbits(data,w,h,world,colors,veil,noise){
  const {bearing,elevation,orbit,disc=.117}=world;
  const side=world.sun==='right'?-1:1;
  const tint=orbit==='eclipse'?[255,185,92]:colors.dark?[173,231,255]:[255,232,193];
  const lit=mix(colors.edge,tint,orbit==='eclipse'?.93:.54);
  const shade=mix(colors.far,colors.dark?[27,35,77]:[54,49,105],.59);
  const basis={bearing,elevation,radius:disc,lit,shade,side,style:orbit,tilt:side*.41};
  if(orbit==='blood'){
    basis.lit=[255,132,88];
    basis.shade=[155,31,44];
    basis.tilt=side*.16;
  }
  sphereLayer(data,w,h,basis,veil,noise);
  if(orbit==='moons'){
    sphereLayer(data,w,h,{...basis,bearing:bearing+disc*side*1.42/Math.cos(elevation),
      elevation:elevation+disc*.82,radius:disc*.43,lit:mix(lit,[255,139,112],.77),
      shade:mix(shade,[141,49,74],.37)},veil,noise);
  }
}

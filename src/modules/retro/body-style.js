import { braid, circlet, sweptHair } from './ornaments.js';
import { tint } from './kit.js';

// The scalp covers the skull beneath every cut. These volumes are shared
// across face maps, including the hair that remains visible under hats.
export function hairStyle(k,a,idx,hair,w) {
  const cut=a.cut;
  const hat=(a.hat && a.hat!=='hair')||a.attach?.some(pin=>pin.fit&&pin.slot==='head');
  if(cut==='buzz'||a.hat==='scarf')return;
  const lock=(name,[x,y,z],[rx,ry,rz],rotation,light=1)=>
    k.ball(name,[x*w,y,z],[rx*w,ry,rz],tint(hair,light),'wool',rotation);
  if(cut==='swept'&&!hat)return sweptHair(k,a,hair,w);
  if(cut==='braid')braid(k,a,hair,w);
  if(cut==='curls'){
    const strands=a.detail===false?8:13;
    for(let i=0;i<strands;i++){
      const t=i*Math.PI*2/strands,front=Math.cos(t);
      if(hat&&front>.4)continue;
      const side=Math.sin(t),height=.157+front*.049+(i%2)*.012;
      lock('Rizo',[.092*side,height,.09*front-.009],[.042,.05,.043],[.125,0,-.275*side],.82+(i%4)*.1);
      if(!hat && i%2===0)lock('Rizo',[.064*side,.244,.056*front],[.048,.042,.053],null,1.08);
    }
    return;
  }
  if(!hat){
    if(!cut){
      for(let i=-2;i<=2;i++)k.ball('Flequillo',[i*.031,.21-Math.abs(i)*.005,.066-i*i*.004],
        [.044,.039,.047],tint(hair,1+i*.06),'wool',[.2,0,-.32]);
      if(idx===2||idx===4)for(const s of [-1,1])k.ball('Melena',[s*.082,.116,-.047],[.039,.137,.089],hair,'wool');
    }else{
      lock('Raya lateral',[-.035,.211,.073],[.066,.038,.045],[.11,0,.235],1.16);
      lock('Flequillo',[.052,.199,.073],[.047,.031,.042],[.1,0,-.42],.93);
      for(const s of [-1,1])lock('Patilla',[s*.086,.155,.029],[.014,.045,.032],[.19,0,-s*.057]);
    }
  }
  if(cut==='bob'||cut==='long'){
    const bob=cut==='bob', length=bob?.134:.189;
    lock('Melena',[0,.153-length*.5,-.091],[.115,length,.062],[.077,0,0],.78);
    for(const s of [-1,1]){
      lock('Mechón',[s*.091,.182-length*.69,-.051],[.038,length,.082],[.14,0,.086*s],.94);
      lock('Mechón',[s*.096,.183-length*.67,.016],[.023,length*.87,.034],[.031,0,.073*s],1.15);
    }
  }
  if(cut==='bun'||cut==='ponytail'){
    const top=cut==='bun'&&!hat?.239:.138;
    lock('Moño',[0,top,-.117],[.068,.064,.067],[.18,0,.12],.89);
    if(cut==='ponytail'){
      k.cylinder('Cinta',[0,top-.036,-.145],.053,.052,.025,a.accent??'#8e2c36','wool',[-.24,0,0]);
      lock('Coleta',[.01,top-.134,-.177],[.051,.131,.058],[.31,0,.1],1.09);
      lock('Punta',[.018,top-.233,-.19],[.036,.073,.043],[-.21,0,.19],.83);
    }
  }
}

// One closed ring per lens instead of a chain of little cylinders.
function rim(low,rx,ry){
  const n=low?10:16,vertices=[],faces=[],uvs=[];
  for(let i=0;i<n;i++){
    const t=i*Math.PI*2/n;
    for(let j=0;j<4;j++){
      const dr=(j===0||j===3)?.0027:-.0027;
      vertices.push([(rx+dr)*Math.cos(t),(ry+dr)*Math.sin(t),j<2?.0021:-.0021]);
      uvs.push([i/n,j/4]);
      const a=i*4+j,b=i*4+(j+1)%4;
      faces.push([a,(a+4)%(4*n),b],[(a+4)%(4*n),(b+4)%(4*n),b]);
    }
  }
  return {vertices,faces,uvs};
}

export function headGear(k,a,w,trim) {
  const gear=a.gear??[];
  if(gear.includes('circlet'))circlet(k,a,w,trim);
  const shade=gear.includes('shades');
  if(shade||gear.includes('glasses')){
    const ink='#24202b', rx=.035*w,ry=shade?.024:.022;
    const ring=rim(a.era==='ps1',rx,ry);
    for(const s of [-1,1]){
      const center=[s*.043*w,.128,.104],angle=[0,s*.269,0];
      k.custom('Montura',center,ring,ink,null,angle);
      if(shade)k.ball('Cristal',center,[rx,.024,.004],'#263344',null,angle).opacity=.94;
      k.rod('Varilla',[s*.077*w,.13,.095],[s*.101*w,.127,-.02],.0037,ink);
    }
    k.rod('Puente',[-.01*w,.133,.113],[.01*w,.133,.113],.0042,ink);
  }
  if(gear.includes('headphones')){
    const cover=a.hat&&a.hat!=='hair';
    const top=cover?.322:a.cut==='curls'?.298:.286;
    const x=(cover?.143:.118)*w;
    for(const s of [-1,1]){
      k.ball('Auricular',[s*x,.106,-.011],[.032,.061,.052],'#28252b','leather');
      k.ball('Cápsula',[s*(x+.021),.106,-.011],[.018,.044,.039],trim);
      k.rod('Diadema',[s*x,.113,-.01],[s*x,.217,-.012],.012,'#393439');
      k.rod('Diadema',[s*x,.217,-.012],[s*x*.59,top,-.007],.013,'#393439');
    }
    k.rod('Diadema',[-x*.59,top,-.007],[x*.59,top,-.007],.014,'#393439');
  }
}

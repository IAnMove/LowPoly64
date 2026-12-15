import { mid, tint } from './kit.js';

// A specific cut always wins. The short "work" request picks functional
// layers from the equipment, also for plans saved before the new cuts.
export function workCut(a){
  if(['overalls','jacket','coverall'].includes(a.outfit))return a.outfit;
  if(a.outfit!=='work')return;
  const gear=a.gear??[];
  if(gear.includes('backpack')||gear.includes('lanyard')||a.attach?.some(p=>p.slot==='pack'))return 'jacket';
  return gear.includes('belt')?'overalls':'coverall';
}

// Each panel sits on the same ellipse as the torso. Interpolate the actual
// horizontal sections so that buckles and collars follow any frame.
function surface(rows,u,y,lift){
  let i=1;
  while(i<rows.length-1&&rows[i][0]<y)i++;
  const [a,b]=[rows[i-1],rows[i]];
  const t=Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0])));
  const x=a[1]+(b[1]-a[1])*t,z=a[2]+(b[2]-a[2])*t;
  return [(x+lift)*Math.sin(u),y,(z+lift)*Math.cos(u)];
}

// Folded cloth uses geometry only where it changes the silhouette. Smaller
// seams, fasteners, pocket shading and wear are baked into the body texture.
export function workDetails(k,a,cut,rows,shade,trim){
  const bib=cut==='overalls';
  const hood=cut==='jacket';
  const layered=a.gear?.some(g=>['vest','apron'].includes(g));
  const edge=tint(shade,hood?.53:.74);
  const shirt=bib?'#8a9fac':tint(shade,1.3);
  const metal=a.accent??'#d0ad67';
  if(!a.gear?.includes('scarf')){
    k.cylinder('Pie de cuello',[0,1.467,.003],.118,.128,.077,edge,'wool',null,12).scale=[1.06,1,1];
    for(const s of [-1,1]){
      const p=surface(rows,s*.56,1.438,.021),q=surface(rows,s*.49,hood?1.31:1.338,.025);
      const far=surface(rows,s*.813,1.379,.014);
      const low=surface(rows,s*.21,1.412,.024);
      const vertices=[p,far,q,low,mid(p,q,.52)];
      vertices[4][2]+=.021;
      const faces=[[0,1,4],[1,2,4],[2,3,4],[3,0,4]];
      if(s>0)for(const f of faces)f.reverse();
      k.custom('Cuello doblado',[0,0,0],{vertices,faces,uvs:[[0,1],[1,.8],[.8,0],[0,.5],[.5,.5]]},hood?edge:shirt,'wool');
    }
  }
  if(a.detail===false||layered||a.fabric)return;
  if(bib)for(const s of [-1,1]){
    const at=(y,h)=>surface(rows,s*.5,y,h);
    const rot=[-.11,s*.38,0];
    k.box('Hebilla del peto',at(1.291,.006),[.064,.047,.017],metal,'metal',rot);
    k.box('Presilla de lona',at(1.295,.017),[.046,.029,.011],shade,'wool',rot);
    k.ball('Remache',at(1.243,.007),[.012,.012,.008],metal,'metal');
  }else if(!a.gear?.includes('lanyard')){
    k.box('Tirador del cierre',surface(rows,0,1.343,.012),[.022,.051,.014],metal,'metal',[.16,0,.06]);
  }
  if(hood){
    k.shape('Cintura de punto',[0,0,0],[[rows[0][0]-.008,rows[0][1]*1.02,rows[0][2]*1.016],
      [rows[0][0]+.043,rows[1][1]*1.006,rows[1][2]*1.025]],edge,'wool',null,16);
  }
}

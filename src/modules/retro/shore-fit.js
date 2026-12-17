import { primitiveSize } from './solid-fields.js';

// In assisted waterfront scenes a crag's given y can be the waterline
// instead of its summit. Require evidence in the form of a single base
// above it, matching the height, and no existing occupant on the summit.
// Preserve all authored buildings, grouped objects and deliberate gaps.
const plain=o=>!o.def && !o.group && !o.pitch && !o.roll && !o.scatter &&
  !o.repeat && !o.around && !o.fixed && o.fit!==false;
const buildings=new Set(['cabin','apartment','kiosk']);
const plants=new Set(['pine','birch','oak','palm']);
const dims=o=>primitiveSize(o).map(n=>n*(o.scale??1));

function offset(o,p) {
  const turn=(p.yaw??0)*Math.PI/180,c=Math.cos(turn),s=Math.sin(turn);
  const x=o.x-p.x,z=o.z-p.z;
  return {x:x*c-z*s,z:x*s+z*c};
}
function at(o,p) {
  const [w,,d]=dims(p),{x,z}=offset(o,p);
  return Math.hypot(x/w,z/d);
}
function report(fits,items,row,base,y) {
  const gap=y-(row.y??0);
  if(Math.abs(gap)<.001 || Math.abs(y)>180) return;
  fits.push({kind:'shore',item:items.indexOf(row),support:items.indexOf(base),gap:+gap.toFixed(5)});
  row.y=y;
}
export function fitShore(plan) {
  const fits=[];
  if(!plan.world || plan.snap===false || plan.swing || plan.slide || plan.ground!=='water') return fits;
  const items=plan.items??[];
  const shelves=items.filter(o=>plain(o)&&o.kind==='crag'&&o.size);
  const decks=items.filter(o=>plain(o)&&o.kind==='bridge');
  if(!shelves.length && !decks.length) return fits;
  const people=plan.actors??[];
  const structures=items.filter(o=>plain(o) && buildings.has(o.kind) && o.y>0 && o.size);
  for(const shelf of shelves) {
    const [w,h,d]=dims(shelf),top=shelf.y??0;
    if(h<.5 || top<0 || top>Math.min(.5,h*.19)) continue;
    const matches=structures.filter(b=>{
      if(at(b,shelf)>.39 || Math.abs(b.y-top-h)>h*.22 || b.y>h+.05) return false;
      const [x,,z]=dims(b);
      return Math.max(x/w,z/d)<=.75 && shelves.every(p=>p===shelf || at(b,p)>.45);
    });
    if(matches.length!==1) continue;
    const [house]=matches;
    if(people.some(o=>at(o,shelf)<.49) || items.some(o=>o!==shelf && !o.def && o!==house &&
      at(o,shelf)<.39 && Math.abs((o.y??0)-top)<.11 && !plants.has(o.kind))) continue;
    report(fits,items,shelf,house,house.y);
  }
  for(const o of items) {
    if(!plain(o) || o.y==null || o.y<=0) continue;
    if(plants.has(o.kind) && o.size) {
      // Only a tree directly over a single shelf. Do not drag a tree
      // towards a nearby island or down through a raised deck.
      const caps=shelves.filter(p=>at(o,p)<.36 && p.y>0);
      if(caps.length!==1 || Math.abs(o.y-caps[0].y)>.38*dims(o)[1]) continue;
      if(items.some(p=>p!==o && !p.def && ['box','bridge','cylinder','copy','lathe'].includes(p.kind) &&
          at(o,p)<.71)) continue;
      report(fits,items,o,caps[0],caps[0].y);
    } else if(o.kind==='lamp' && o.height && o.radius && !o.targets) {
      const caps=decks.filter(d=>{
        const {x,z}=offset(o,d),[w,,depth]=dims(d);
        return Math.abs(x)<=w/2 && Math.abs(z)<depth*.49;
      });
      if(caps.length!==1) continue;
      const deck=caps[0],y=(deck.y??0)+dims(deck)[1]*.227/1.14;
      if(o.y-y<.025 || o.y-y>Math.min(.8,.4*o.height*(o.scale??1)) ||
         items.some(p=>p!==o && p!==deck && !p.def && !p.repeat && ['box','cylinder','pole','copy'].includes(p.kind) &&
           at(o,p)<.72)) continue;
      report(fits,items,o,deck,y);
    }
  }
  return fits;
}

// A low unsupported tree on water beside a rock shelf gets a continuation
// of that bank at its roots. Do not bend or move the trunk, and do not
// extend the shore through authored supports or moving assemblies.
export function bankFor(plan,o) {
  if(plan.ground!=='water'||!plan.world||plan.snap===false||plan.swing||plan.slide||
    !plain(o)||!plants.has(o.kind)||!o.size||!(o.y>.035)||o.y>Math.min(.78,dims(o)[1]*.19))return;
  const items=plan.items??[];
  const shelves=items.filter(p=>p.kind==='crag'&&!p.def&&p.size&&p.y>0);
  const close=shelves.filter(p=>at(o,p)<.96);
  if(close.length!==1||!plain(close[0])||at(o,close[0])<.39)return;
  if(items.some(p=>p!==o&&!p.def&&['box','bridge','cylinder','copy','lathe','loft','roof'].includes(p.kind)&&
    at(o,p)<.78))return;
  const bank=close[0],[w,,d]=dims(o);
  return {kind:'crag',color:bank.color,trim:bank.trim,material:bank.material,
    size:[w*.84,Math.max(o.y*1.72,.35),d*.76]};
}

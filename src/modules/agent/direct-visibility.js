import { Box3, Raycaster, Vector3 } from 'three';
import { buildObject, disposeObject } from '../objects/object-review.js';
import { compileWorkshop } from '../objects/workshop.js';
import { repair } from '../objects/object-fix.js';
import { fitDirect, geometryNotes, regression } from './direct-fit.js';

const round=v=>+v.toFixed(5);
const eyeName=/(?:^|[_-])(?:eye|pupil|iris|ojo|pupila)s?(?:[LR\d_-]|$)/i;
const samples=[[0,0],[.27,0],[-.27,0],[0,.27],[0,-.27]];

// Spots are authored in front projection. Diagnose that projection on
// the actual triangles, before texture baking or image capture. Never
// change a camera, an animated model or an explicit offset to do this.
export function measureFront(result,fn) {
  const group=buildObject(result.design,undefined,undefined,false);
  try {
    let index=0, budget=180000;
    const rows=new Map();
    for (const [k,p] of result.design.parts.entries()) {
      const meshes=[];
      for(let j=0;j<result.layout[k].pieces;j++) {
        const mesh=group.children[index++].children[0];
        const box=new Box3().setFromObject(mesh,true);
        const triangles=(mesh.geometry.index ?? mesh.geometry.attributes.position).count/3;
        meshes.push({mesh,box,triangles,center:box.getCenter(new Vector3()),size:box.getSize(new Vector3())});
      }
      rows.set(p.name,{...p,meshes});
    }
    const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1));
    function front(item,x,y) {
      const {mesh,box,triangles}=item;
      if(x<box.min.x || x>box.max.x || y<box.min.y || y>box.max.y) return -Infinity;
      if((budget-=triangles)<0) return NaN;
      ray.ray.origin.set(x,y,box.max.z+1);
      return ray.intersectObject(mesh,false)[0]?.point.z ?? -Infinity;
    }
    const answer=fn(rows,front);
    return budget>=0 ? answer : undefined;
  } finally { disposeObject(group); }
}

function spotsOf(program,parts) {
  const spots=new Map();
  const lines=program.split(/\r?\n/);
  const known=new Map(parts.map(p=>[p.name,p]));
  for (const [i,line] of lines.entries()) {
    const m=/^\s*([a-zA-Z][\w-]*)\s*=\s*spot\(([^()]*)\)/.exec(line);
    if (!m) continue;
    const p=known.get(m[1]),a=p?.attach;
    if (!a?.center || !a.surface || a.face!=='front' || !a.align || a.copy || a.gap || a.pin ||
        p.repeat || p.radial || p.at || p.rotation || p.shape!=='sphere' ||
        (p.mirror && (p.mirror!=='x' || p.mirrorAbout!==a.to))) continue;
    const args=m[2].split(',').map(s=>s.trim());
    if (args[0]!==a.to || +args[1]!==a.align[0] || +args[2]!==a.align[1]) continue;
    spots.set(p.name,{i,args});
  }
  return {spots,lines};
}

function covered(child,layer,front) {
  const {center:c,size:s}=child;
  return samples.every(([u,v])=>{
    const x=c.x+u*s.x, y=c.y+v*s.y;
    const z=front(child,x,y);
    return Number.isFinite(z) && front(layer,x,y)>z+.0001;
  });
}

// A smaller detail hidden inside an earlier oval on the SAME surface
// belongs on its skin. Keep the original screen-plane center and size.
function layerFor(p,earlier,front) {
  const {center:c,size:s}=p.meshes[0];
  const options=[];
  for(const other of earlier) {
    if (p.attach.to!==other.attach.to || p.mirror!==other.mirror || p.meshes.length!==other.meshes.length) continue;
    const {center:o,size:r}=other.meshes[0];
    const u=2*(c.x-o.x)/r.x,v=2*(c.y-o.y)/r.y;
    if (s.x>r.x*.81 || s.y>r.y*.81 || Math.hypot(u,v)>.73 ||
        !p.meshes.every((m,i)=>covered(m,other.meshes[i],front))) continue;
    options.push({to:other.name,u:round(u),v:round(v),area:r.x*r.y});
  }
  options.sort((a,b)=>a.area-b.area);
  if(options.length===1 || options[0]?.area<options[1]?.area*.6) return options[0];
}

// Only lift a hidden mirrored gaze when a lower, central protrusion
// blocks BOTH eyes. Glasses, hats, one-sided patches, intentional gaps
// and unrelated foreground objects are not candidate blockers.
function clearGaze(eye,rows,front) {
  if (eye.mirror!=='x' || eye.meshes.length!==2 ||
      !(eye.material==='eye' || eyeName.test(eye.name))) return;
  const {to,align:[u,v]}=eye.attach;
  const parent=rows.get(to);
  if (parent.meshes.length!==1 || !parent.size || !u || v<-.2 || v>.5) return;
  const support=parent.meshes[0];
  const {size:s,center:c}=support;
  const blockers=[...rows.values()].filter(p=>p.attach?.to===to && !p.attach.gap &&
    p.attach.face==='front' && !p.attach.center && p.meshes.length===1 && p.size &&
    Math.abs(p.meshes[0].center.x-c.x)<.04*s.x && p.meshes[0].center.y<c.y &&
    p.meshes[0].size.y<=.62*s.y && p.meshes[0].size.x<=.74*s.x).map(p=>p.meshes[0]);
  if(!blockers.length) return;
  const clear=(m,dx,dy)=>{
    const x=m.center.x+dx,y=m.center.y+dy;
    if (!Number.isFinite(front(support,x,y))) return 0;
    return samples.filter(([a,b])=>{
      const px=x+a*m.size.x, py=y+b*m.size.y;
      const z=front(support,px,py);
      return Number.isFinite(z) && blockers.every(item=>front(item,px,py)<=z+.03*m.size.z);
    }).length;
  };
  if(eye.meshes.some(m=>clear(m,0,0)>1)) return;
  const options=[];
  for (let i=0;i<=6;i++) for (let j=0;j<=11;j++) {
    const du=i*.04*Math.sign(u),dv=j*.04;
    const dx=du*s.x/2,dy=dv*s.y/2;
    if (Math.abs(u+du)+eye.size[0]/s.x>.92 || v+dv+eye.size[1]/s.y>.94) continue;
    options.push({dx,dy,du,dv,cost:Math.hypot(dx,dy)});
  }
  for(const {dx,dy,du,dv} of options.sort((a,b)=>a.cost-b.cost)) {
    if(eye.meshes.every((m,i)=>clear(m,i?-dx:dx,dy)===samples.length))
      return {to,u:round(u+du),v:round(v+dv)};
  }
}

// A dial or emblem is often mounted on the chassis instead of the
// intervening faceplate. Consider only flat, shallow, single-copy mounts
// without authored offsets, gaps, or any ambiguity about the front.
function frontPlates(parts,lines) {
  const candidates=new Map();
  for(const [i,line] of lines.entries()) {
    const m=/^\s*([a-zA-Z][\w-]*)\s*=\s*(?:box|bevel|cylinder|hex)\(/.exec(line);
    if(!m) continue;
    const p=parts.find(p=>p.name===m[1]),a=p?.attach;
    if(!a || a.face!=='front' || Object.keys(a).some(k=>!['face','to','align'].includes(k)) ||
        p.at || p.mirror || p.repeat || p.radial) continue;
    const [x,y,z]=p.rotation??[0,0,0];
    const disc=p.shape==='cylinder'||p.shape==='hex';
    if(y || z || (disc ? Math.abs(x)!==90 : x!==0)) continue;
    const mounts=line.split('//',1)[0].split('|').slice(1).map(s=>s.trim());
    if(mounts.some(s=>!/^(?:paint|material|print|rotate|front)\(/.test(s))) continue;
    const refs=mounts.filter(s=>s.startsWith('front('));
    if(refs.length!==1 || refs[0].slice(6,-1).split(',')[0].trim()!==a.to) continue;
    candidates.set(p.name,{i,ref:refs[0],disc});
  }
  return candidates;
}

function stackPlates(plates,rows,front) {
  const edits=[],earlier=[];
  for(const [name,spot] of plates) {
    const p=rows.get(name),base=rows.get(p.attach.to);
    if(p.meshes.length!==1 || base.meshes.length!==1) continue;
    const child=p.meshes[0],{center:c,size:s}=child;
    const bound=base.meshes[0].size;
    const span=Math.max(bound.x,bound.y);
    const options=[];
    for(const parent of earlier) {
      if(p.attach.to!==parent.attach.to || s.z>.17*span || s.z>.8*Math.min(s.x,s.y)) continue;
      const plate=parent.meshes[0],{center:o,size:r}=plate;
      const du=r.x-s.x,dv=r.y-s.y;
      if(r.z>Math.min(.18*span,.3) || du<.004 || dv<.004 || r.x*r.y<1.38*s.x*s.y ||
          plate.box.max.z<=child.box.max.z+.0001) continue;
      const u=2*(c.x-o.x)/du,v=2*(c.y-o.y)/dv;
      if(Math.abs(u)>.99 || Math.abs(v)>.99 || !covered(child,plate,front)) continue;
      const edge=spot.disc ? .31 : .45;
      if (![-1,1].every(i=>[-1,1].every(j=>
          front(plate,c.x+edge*i*s.x,c.y+edge*j*s.y)>child.box.max.z+.0001))) continue;
      options.push({to:parent.name,u:round(u),v:round(v),area:r.x*r.y});
    }
    earlier.push(p);
    options.sort((a,b)=>a.area-b.area);
    if (options.length===1 || options[0]?.area<options[1]?.area*.8)
      edits.push({name,spot,layer:true,...options[0]});
  }
  return edits;
}

// A face painted on a central top mount can disappear inside a thicker
// garment mounted on the same core. Require measured obstruction across
// the mouth, the same assembly and an unambiguous flat top. Respect a
// scarf, an offset, a mask, any explicit gap and all animated mounts.
function portraitMounts(parts,lines) {
  const candidates=[];
  for(const [i,line] of lines.entries()) {
    const m=/^\s*([a-zA-Z][\w-]*)\s*=\s*(?:sphere|form|profile|loft|bevel|box)\(/.exec(line);
    if(!m || !line.includes('eyes(') || !line.includes('mouth(')) continue;
    const p=parts.find(p=>p.name===m[1]),a=p?.attach;
    if(!a || a.face!=='top' || Object.keys(a).length!==2 ||
        !p.size || p.rotation || p.at || p.mirror || p.repeat || p.radial ||
        p.marks?.filter(m=>m.op==='eyes').length!==1 || p.marks.filter(m=>m.op==='mouth').length!==1 ||
        !/^(?:head|cabeza|face|cara)$/i.test(p.name)) continue;
    const calls=line.split('//',1)[0].split('|').slice(1).map(s=>s.trim());
    if(calls.some(s=>!/^(?:top|paint|material|ink|oval|eyes|mouth)\(/.test(s))) continue;
    const refs=calls.filter(s=>s.startsWith('top('));
    if(refs.length!==1 || refs[0]!=='top('+a.to+')') continue;
    const [y,w]=p.marks.find(m=>m.op==='mouth').points;
    if(y>=0 || y<-.68) continue;
    candidates.push({name:p.name,spot:{i,ref:refs[0]},portrait:true,y,w});
  }
  return candidates;
}

function readMouth(option,rows,front) {
  const head=rows.get(option.name).meshes[0];
  const {center:c,size:s}=head;
  return [-.18,0,.18].map(t=>{
    const x=c.x+s.x*t*option.w,y=c.y+s.y*option.y/2;
    return {x,y,z:front(head,x,y)};
  });
}

function clearPortrait(option,rows,front) {
  const p=rows.get(option.name);
  const {center:c,size:s,box}=p.meshes[0];
  const core=rows.get(p.attach.to);
  if(core.meshes.length!==1 || core.rotation) return;
  const supports=[core.name];
  if(core.attach?.face==='top' && Object.keys(core.attach).length===2 &&
     core.meshes[0].size.y<=.5*s.y) supports.push(core.attach.to);
  const mouth=readMouth(option,rows,front);
  if(mouth.some(q=>!Number.isFinite(q.z))) return;
  const options=[];
  for(const [name,r] of rows) {
    if(name===p.name) break;
    const a=r.attach;
    if(!a?.center || !a.surface || a.face!=='top' || !supports.includes(a.to) ||
       Object.keys(a).length!==4 || r.meshes.length!==1 || r.rotation || r.at ||
       !['box','loft','cylinder','lathe'].includes(r.shape)) continue;
    const skin=r.meshes[0],lift=skin.box.max.y-box.min.y;
    if(skin.size.x<s.x*1.1 || skin.size.y<s.y || skin.size.y>4*s.y ||
       skin.center.y>=box.min.y || Math.abs(c.x-skin.center.x)>.03*s.x ||
       lift<.2*s.y || lift>.78*s.y) continue;
    if(mouth.every(({x,y,z})=>front(skin,x,y)>z+.002))
      options.push({...option,to:name,lift});
  }
  if(options.length===1) return options[0];
}

// An independent head may have two mirrored spots and a stroke instead
// of painted marks. Probe the actual lip and the lower part of BOTH eyes.
// A jacket hiding only a chin is not evidence that the head is misplaced.
function features({lip,eyes},rows,front) {
  function probe(m,u,v) {
    const x=m.center.x+m.size.x*u,y=m.center.y+m.size.y*v;
    return {x,y,z:front(m,x,y),owner:m};
  }
  const mouth=rows.get(lip).meshes[0];
  return [-.2,0,.2].map(u=>probe(mouth,u,-.09))
    .concat(rows.get(eyes).meshes.map(m=>probe(m,0,-.28)));
}

function clearDrawnFace(spots,lines,rows,front) {
  const all=[...rows.values()];
  const heads=all.filter(p=>/^(?:head|cabeza|face|cara)$/i.test(p.name));
  if(heads.length!==1) return;
  const p=heads[0];
  if(!p.at || p.attach || p.rotation || p.meshes.length!==1 || !p.size ||
     !['loft','lathe','sphere','bevel','box'].includes(p.shape)) return;
  const eyes=all.filter(q=>q.attach?.to===p.name && spots.has(q.name) &&
    q.mirror==='x' && q.meshes.length===2 && eyeName.test(q.name));
  const lips=all.filter(q=>q.on===p.name && q.shape==='stroke' && q.meshes.length===1 &&
    /^(?:mouth|lips|smile|boca|labios|sonrisa)$/i.test(q.name));
  if(eyes.length!==1 || lips.length!==1 || all.some(q=>q.from?.to===p.name || q.to?.to===p.name ||
     /mask|visor|scarf|helmet|mascara|bufanda|casco/i.test(q.name) ||
     (q.at && !q.attach && /hair|ear|nose|brow|pelo|oreja|nariz|ceja/i.test(q.name)))) return;
  const i=lines.findIndex(line=>line.split('=')[0].trim()===p.name);
  if(i<0 || lines[i].includes('//')) return;
  const calls=lines[i].split('|').slice(1).map(s=>s.trim());
  const refs=calls.filter(s=>/^at\(/.test(s));
  if(refs.length!==1 || calls.some(s=>!/^(?:at|paint|material)\(/.test(s))) return;
  const {center:c,size:s,box}=p.meshes[0];
  const face={name:p.name,portrait:true,spot:{i,ref:refs[0]},eyes:eyes[0].name,lip:lips[0].name};
  const rays=features(face,rows,front);
  if(rays.some(q=>!Number.isFinite(q.z)) || lips[0].meshes[0].center.y>=c.y) return;
  const matches=[];
  for(const body of all) {
    if(body===p) break;
    if(!body.at || body.attach || body.rotation || body.meshes.length!==1 ||
       !['box','loft','cylinder','lathe','bevel'].includes(body.shape) ||
       !/^(?:coat|poncho|torso|trunk|body|dress|tunic|vest|jacket|chest|abrigo|cuerpo|vestido|tunica|chaqueta)$/i.test(body.name)) continue;
    const support=body.meshes[0],lift=support.box.max.y-box.min.y;
    if(lift<.35*s.y || lift>.78*s.y || support.size.x<s.x*1.2 || support.size.x>s.x*3 ||
       support.size.y>4*s.y || support.size.y<s.y*.8 || support.center.y>=box.min.y ||
       Math.hypot(support.center.x-c.x,support.center.z-c.z)>.001) continue;
    if(rays.every(({x,y,z})=>front(support,x,y)>z+.002)) matches.push({...face,lift,to:body.name});
  }
  if(matches.length===1) return matches[0];
}

export function exposeDetails(program,recipe,result,figure) {
  const portrait=figure && program.includes('eyes(') && program.includes('mouth(');
  if (recipe.motion || recipe.modules?.length || (!portrait && !program.includes('spot(') && !program.includes('front('))) return;
  const {spots,lines}=spotsOf(program,recipe.parts);
  const plates=figure?new Map():frontPlates(recipe.parts,lines);
  const faces=portrait?portraitMounts(recipe.parts,lines):[];
  if((!spots.size && plates.size<2 && !faces.length) || spots.size+plates.size+faces.length>40) return;
  const proposals=measureFront(result,(rows,front)=>{
    const edits=stackPlates(plates,rows,front),earlier=[];
    if(faces.length===1) {
      const lifted=clearPortrait(faces[0],rows,front);
      if(lifted) edits.push(lifted);
    } else if(figure && !portrait && spots.size) {
      const lifted=clearDrawnFace(spots,lines,rows,front);
      if(lifted) edits.push(lifted);
    }
    for(const [name,spot] of spots) {
      const p=rows.get(name);
      const layer=layerFor(p,earlier,front);
      const change=layer || (figure && clearGaze(p,rows,front));
      earlier.push(p);
      if (change) edits.push({name,spot,layer:!!layer,...change});
    }
    return edits;
  });
  if(!proposals?.length || proposals.length>12) return;
  const fixes=[],names=[];
  for(const {name,spot:{i,args,ref},layer,to,u,v,portrait} of proposals) {
    if(portrait) lines[i]=lines[i].replace(ref,'top('+to+')');
    else if(ref) lines[i]=lines[i].replace(ref,'front('+[to,u,v].join(',')+')');
    else lines[i]=lines[i].replace(/spot\([^()]*\)/,'spot('+[to,u,v,...args.slice(3)].join(',')+')');
    names.push(name);
    fixes.push('Línea '+(i+1)+' · '+name+' · '+(portrait?'Cara visible sobre '+to:layer?'Detalle visible sobre '+to:'Ojos visibles por encima del volumen frontal'));
  }
  try {
    const next=lines.join('\n');
    const proposed=compileWorkshop(next);
    if (proposed.parts.length!==recipe.parts.length || proposed.parts.some((p,i)=>p.name!==recipe.parts[i].name)) return;
    const design={...recipe,parts:proposed.parts};
    const revised=repair(design);
    if (!revised.ok || revised.pieceCount!==result.pieceCount) return;
    // The occluded detail may have been the only point of contact
    // with an overhanging part. Recheck its own measured mount once.
    const extra=proposals.some(p=>!p.layer) && fitDirect(next,design,revised);
    const fitted=extra?.result ?? revised;
    if (regression({...result,warnings:geometryNotes(result.pending)},
        {...fitted,warnings:geometryNotes(fitted.pending)})) return;
    const visible=measureFront(fitted,(rows,front)=>proposals.every(option=>{
      const {name,to,spot}=option;
      if(option.portrait) {
        const a=result.layout.find(l=>l.name===name),b=fitted.layout.find(l=>l.name===name);
        const delta=b.center.map((v,i)=>v-a.center[i]);
        if(Math.hypot(delta[0],delta[1]-option.lift,delta[2])>.002) return false;
        const rays=option.lip?features(option,rows,front):readMouth(option,rows,front);
        return rays.every(({x,y,z,owner})=>Number.isFinite(z) && [...rows.values()].every(row=>
          (row.name===name && !owner) || row.meshes.every(m=>m===owner || front(m,x,y)<z)));
      }
      if(spot.ref) {
        const a=result.layout.find(l=>l.name===name),b=fitted.layout.find(l=>l.name===name);
        const dz=b.center[2]-a.center[2];
        if(!(dz>0 && dz<=.32) || Math.hypot(b.center[0]-a.center[0],b.center[1]-a.center[1])>.0001) return false;
      }
      const p=rows.get(name),base=rows.get(to);
      return p.meshes.every((m,k)=>{
        const {x,y}=m.center;
        const z=front(base.meshes[k]??base.meshes[0],x,y);
        return Number.isFinite(z) && front(m,x,y)>z+.0001;
      });
    }));
    if(visible) return {program:extra?.program ?? next,names:names.concat(extra?.names??[]),
      fixes:fixes.concat(extra?.fixes??[]),result:fitted};
  } catch (issue) {
    if (issue.code!=='INVALID_OBJECT_RECIPE') throw issue;
  }
}

import { Vector3 } from 'three';
import { invalid } from './object-assembly.js';
import { checkData } from './template-source.js';
import { summary, withObject } from './object-report.js';

// An opt-in pass for unprinted boxes only. No geometry, placement, palette
// values, motion or already-authored graphics are changed.
function card(part) {
  const [a,b,c]=part.size.slice().sort((x,y)=>x-y);
  return a/b<0.24 && b/c>0.42 && part.size[1]!==a;
}

function category(part) {
  const name=part.name.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_0-9]+/g,' ').toLowerCase();
  if (/\b(glass|panes?|windows?|win|cristal|ventana[s]?|vitrina|parabrisas|windscreen|windshield)\b/.test(name)) return 'pane';
  if (/\b(books?|mags?|magazines?|revistas?|covers?|libros?|poster[s]?|cartel|portada|album)\b/.test(name)) return 'cover';
  if (/\b(vent[s]?|grill[e]?|speaker[s]?|rejilla|altavoz)\b/.test(name)) return 'vent';
  if (/\b(controls?|console|monitor|meter|gauge|mandos|radio|dashboard|tablero)\b/.test(name)) return 'panel';
  if (/\b(building[s]?|tower|bldg?|edificio[s]?|blockhouse|apartments?|flats)\b/.test(name)) return 'facade';
  if (/\b(wood|boards?|planks?|crate|madera|tablones|counter(?:front|top)?|mostrador|cajon)\b/.test(name)) return 'boards';
}

const axes=['x','y','z'];
function facing(row, center, pattern) {
  if (pattern==='facade') return 'sides';
  const {part,children}=row;
  const axis=part.size.indexOf(Math.min(...part.size));
  const names=[['left','right'],['bottom','top'],['back','front']][axis];
  if (axis===1 && pattern==='boards' && !part.rotation?.some(Boolean)) return 'top';
  if (part.attach && names.includes(part.attach.face) && !part.rotation?.some(Boolean)) return part.attach.face;
  const normal=new Vector3();
  normal[axes[axis]]=1;
  normal.applyQuaternion(children[0].quaternion);
  const out=row.bounds.getCenter(new Vector3()).sub(center);
  return names[out.dot(normal)<-1e-5 ? 0 : 1];
}

export function decorate(input, options={}) {
  return withObject(input,'decorate',(ctx)=>{
    checkData(options);
    if (!options || typeof options!=='object' || Array.isArray(options) ||
      Object.keys(options).some((key)=>!['parts','seed'].includes(key)))
      invalid('/options','Choose optional parts and seed.',undefined,'INVALID_OPTION');
    const {parts,seed=0}=options;
    if (!Number.isInteger(seed) || seed<0 || seed>65535)
      invalid('/options/seed','Choose an integer from 0 to 65535.',undefined,'INVALID_OPTION');
    if (parts!==undefined && (!Array.isArray(parts) || parts.some((key)=>!ctx.rows.some((r)=>r.part.name===key))))
      invalid('/options/parts','Choose existing root parts.',undefined,'UNKNOWN_PART');
    const report=summary(ctx,'decorate');
    const center=new Vector3(...report.bounds.center);
    const design=structuredClone(ctx.design), changes=[];
    const candidates=ctx.rows.filter(({part})=>part.shape==='box' && !part.print && !part.marks && !part.detail);
    const groups=new Map();
    for(const {part} of candidates) if(card(part)) {
      const key=part.size.join(',');
      const colors=groups.get(key) ?? new Set();
      for(const value of part.colors ?? [part.color ?? 'body']) colors.add(value);
      groups.set(key,colors);
    }
    for (const row of candidates) {
      const {part,path,i}=row;
      if (parts && !parts.includes(part.name)) continue;
      const pattern=category(part) ?? (groups.get(part.size.join(','))?.size>=3 ? 'cover' : null);
      if (!pattern) continue;
      const print={pattern,face:facing(row,center,pattern),seed:(seed+i)%65536};
      design.parts[i].print=print;
      changes.push({piece:part.name,op:'add',path:path+'/print',value:print});
    }
    return { ...report,design,changes };
  });
}

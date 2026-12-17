import { realmBounds } from './realm-fields.js';
import { handleLayout } from './surface-handle.js';
import { boxSection } from './box-shell.js';

// All profiles use metres relative to the item's origin. Keep this module
// dependency-free: the editor and the companion validate the same contract.
export const solidKinds = ['lathe', 'extrude', 'pipe', 'ring', 'loft', 'sweep', 'coil'];
// Editor primitives, contact tests and carried items use the same local box.
export function primitiveSize({kind,size,radius,height}){
  if(size)return size;
  if(Object.hasOwn(realmBounds,kind))return [...realmBounds[kind]];
  if(kind==='cloth')return [1,1,.18];
  if(kind==='arch')return [4.68,5.84,.88];
  if(kind==='bridge')return [3,1.14,7.33];
  if(kind==='crag')return [4,3,4];
  if(kind==='table')return [1.66,.76,.954];
  if(kind==='counter')return [3.5,1.05,.82];
  if(kind==='chair')return [.51,.445,.51];
  if(kind==='bench')return [2.1,.445,.53];
  const d=(radius??(kind==='column'?.32:.5))*2;
  if(kind==='pole')return [2*(radius??.08),height??5.5,2*(radius??.08)];
  if(kind==='column')return [d,height??3,d];
  return {sphere:[d,d,d],cylinder:[d,height??1,d],cone:[d,height??1,d],window:[3.8,2.4,.15],sign:[2,.58,.13],roof:[6,1.8,4]}[kind]??[1,1,1];
}

const number = (minimum, maximum) => ({ type: 'number', minimum, maximum });
export const solidFields = {
  handle:{
    anyOf:[{type:'boolean',const:true},{type:'object',additionalProperties:false,properties:{
      side:{type:'string',enum:['right','left','both','front','back']},
      from:number(.01,.99),to:number(.01,.99),reach:number(.003,55),radius:number(.001,3),
    }}],
    description:'Fitted curved handle on a box, cylinder or ascending lathe. true for right, or {side,from,to,reach,radius}. from/to are height fractions (.22,.78). Reach and tube radius in metres. Both = left and right.',
  },
  wall:{...number(.001,5),description:'Hollow box or lathe with an open top and a floor. Metres. Lathe takes just the outer profile up to the rim. Use fill inside a box.'},
  opening:{
    type:'object',additionalProperties:false,required:['width','height'],
    properties:{side:{type:'string',enum:['front','back','left','right']},width:number(.001,110),height:number(.001,110),
      offset:number(-55,55),sill:number(0,110)},
    description:'Box only. True rectangular cut through a panel. With wall, makes a hollow shell with a roof and ONE opening on the chosen side. Front +Z (default), back -Z, left -X, right +X. Offset from centre along X (Z for left/right). Sill above base defaults to wall or 0. Put the moving panel outside.',
  },
  bevel: { ...number(0,55), description:'Box edge radius in local metres. At most half its smallest side. 0 keeps square corners.' },
  profile: {
    type: 'array', minItems: 2, maxItems: 16,
    items: { type: 'array', minItems: 2, maxItems: 4, items: number(-55, 55) },
    description: '2-16 points, local metres. sweep: smooth curved body [x,y,z,radius], zero radius at a tip allowed. loft: one continuous hull or organic body, 2-16 elliptical sections [z,xRadius,yRadius,yCenter] in increasing Z, radii > 0. lathe: [radius,y] base to rim; optional return down inside to axis. extrude: simple [x,y] polygon, depth along Z. pipe: [x,y,z] path, radius .04. Repeat first point to close a pipe.',
  },
  turns:{...number(-4,4),description:'Coil wraps up around Y. XYZ at axis base, size [path width,rise,path depth], tube radius .12. Starts on +Z, turns toward +X. Integer turns end at [0,rise,depth/2]. Negative reverses.'},
  taper:{...number(0,1),description:'Cone top radius relative to base, default 0. For a coil, initial radius relative to tube radius. 0 pointed, 1 uniform.'},
  depth: { ...number(.004, 110), description: 'Extrusion centered on Z=0, default .2.' },
  thickness: { ...number(.001, 3), description: 'Ring tube radius, default 10% of radius. Ring radius defaults to .5.' },
  spokes: { type:'integer', minimum:2, maximum:24, description:'Radial rods and hub for ring. Optional finish.ink sets their color.' },
  arc: { ...number(1, 360), description: 'Ring in XY, degrees from +X. 180 for overhead arch, default 360.' },
};

const same = (a, b) => a.every((v, i) => v === b[i]);
const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const sign = v => Math.abs(v) < 1e-10 ? 0 : Math.sign(v);

function intersects(a, b, c, d) {
  for (const k of [0, 1]) {
    if (Math.max(a[k], b[k]) < Math.min(c[k], d[k]) ||
        Math.max(c[k], d[k]) < Math.min(a[k], b[k])) return false;
  }
  return sign(turn(a, b, c)) * sign(turn(a, b, d)) <= 0 &&
    sign(turn(c, d, a)) * sign(turn(c, d, b)) <= 0;
}

// Accept either winding and a repeated closing point. Remove straight-through
// corners so the side and cap triangulations always share their boundary.
export function extrusionOutline(profile) {
  const points = same(profile[0], profile.at(-1)) ? profile.slice(0, -1) : profile.slice();
  for (let i = points.length - 1; i >= 0 && points.length >= 3; i--) {
    const a = points.at(i - 1), b = points[i], c = points[(i + 1) % points.length];
    if (!sign(turn(a, b, c))) {
      if ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) <= 0) return [];
      points.splice(i, 1);
    }
  }
  const n = points.length;
  let twiceArea = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i], b = points[(i + 1) % n];
    twiceArea += a[0] * b[1] - b[0] * a[1];
    for (let j = i + 2; j < n; j++) {
      if (!i && j === n - 1) continue;
      if (intersects(a, b, points[j], points[(j + 1) % n])) return [];
    }
  }
  if (!sign(twiceArea)) return [];
  return twiceArea < 0 ? points.reverse() : points;
}

// A half-section that starts and ends on the axis is already capped.
// Closing the outline along the axis would sweep a zero-area final band.
export function latheProfile(profile) {
  if(profile.length>=4 && profile[0][0]===0 && profile.at(-2)[0]===0 &&
      profile.at(-1)[0]===0 && profile.at(-1)[1]<=profile.at(-2)[1] &&
      profile.at(-1)[1]>=profile[0][1]) return profile.slice(0,-1);
  return profile;
}

// A section may run back down the inside of a hollow vessel. Close it in
// the radius/height plane the same way the mesh generator caps both ends.
// Reject self-intersection, an inverted bottom and an internal pole.
function simpleSection(profile){
  const first=profile[0],last=profile.at(-1);
  if(last[1]<=first[1])return false;
  const outline=[...profile];
  if(first[0])outline.unshift([0,first[1]]);
  if(last[0])outline.push([0,last[1]]);
  return extrusionOutline(outline).length>=3;
}

// The compact wall option uses radial thickness and a raised floor. Keep
// the rim, inner and outer walls on one uninterrupted sweep with shared UVs.
// A hand-authored inner contour also works without this option.
export function latheSection(profile,wall){
  const rows=latheProfile(profile);
  if(wall==null)return rows;
  const rim=rows.at(-1);
  const floor=rows[0][1]+wall;
  if(rim[1]-floor<.001||rim[0]<=wall)return;
  const inner=[];
  for(let i=rows.length-1;i>0;i--){
    const [r,y]=rows[i],[r0,y0]=rows[i-1];
    if(y0>y||r-wall<.001)return;
    inner.push([r-wall,y]);
    if(y0>floor)continue;
    if(y-floor>=.001){
      const bottom=r0+(r-r0)*(floor-y0)/(y-y0)-wall;
      if(bottom<.001)return;
      inner.push([bottom,floor]);
    }
    const result=[...rows,...inner,[0,inner.at(-1)[1]]];
    if(simpleSection(result))return result;
    return;
  }
}

export function validProfileNumbers(kind,profile) {
  const size=kind==='loft'||kind==='sweep'?4:kind==='pipe'?3:kind==='lathe'||kind==='extrude'?2:0;
  if(!size||!Array.isArray(profile)||profile.length<2||profile.length>16)return false;
  for(const point of profile){
    if(!Array.isArray(point)||point.length!==size)return false;
    for(const n of point)if(!Number.isFinite(n)||Math.abs(n)>55)return false;
  }
  return true;
}

export function checkSolid(row) {
  const error=checkBody(row);
  if(error||row.handle==null)return error;
  return handleLayout(row,primitiveSize(row)).error;
}

function checkBody(row) {
  const { kind, profile, depth, arc, thickness, radius } = row;
  if(row.turns!=null&&kind!=='coil')return 'Use turns only on coil.';
  if(row.taper!=null&&kind!=='coil'&&kind!=='cone')return 'Use taper only on a coil or cone.';
  if(row.wall!=null&&(!['lathe','box'].includes(kind)||!Number.isFinite(row.wall)||row.wall<.001||row.wall>5))
    return 'Use wall only on a lathe or box, from .001 to 5 m.';
  if(row.opening!=null&&kind!=='box')return 'Use opening only on a box.';
  if(kind==='box'&&(row.wall!=null||row.opening!=null)){
    if(row.bevel)return 'Remove bevel on a hollow or cut box.';
    const {error}=boxSection(primitiveSize(row),row.wall,row.opening);
    if(error)return error;
  }
  if (row.bevel!=null&&(kind!=='box'||!Number.isFinite(row.bevel)||(row.bevel!==0&&row.bevel<.0001)||row.bevel>Math.min(...primitiveSize(row))/2))
    return 'Box bevel must be 0 or between .0001 m and half the shortest side.';
  if (row.spokes!=null && (kind!=='ring' || !Number.isInteger(row.spokes) || row.spokes<2 || row.spokes>24))
    return 'Use 2 to 24 spokes on a ring.';
  if (kind !== 'extrude' && depth != null) return 'Only extrude takes depth.';
  if (kind !== 'ring' && (arc != null || thickness != null)) return 'Only ring takes arc or thickness.';
  for (const key of ['arc', 'thickness', 'depth']) {
    const { minimum, maximum } = solidFields[key];
    if (row[key] != null && (!Number.isFinite(row[key]) || row[key] < minimum || row[key] > maximum))
      return key + ' must be in the range ' + minimum + ' to ' + maximum + '.';
  }
  if ((kind === 'pipe' || kind === 'ring') && radius != null &&
      (!Number.isFinite(radius) || radius < .004 || radius > 3)) return 'Radius must be in the range .004 to 3.';
  if(kind==='coil'){
    const {size,turns=1,taper=1}=row;
    if(!Number.isFinite(turns)||Math.abs(turns)<.125||Math.abs(turns)>4)
      return 'Coil needs .125 to 4 turns in either direction.';
    if(!Number.isFinite(taper)||taper<0||taper>1)return 'Coil taper ranges from 0 to 1.';
    if(profile!=null||!Array.isArray(size)||size.length!==3||!size.every(v=>Number.isFinite(v)&&v>=.001&&v<=110))
      return 'Coil needs size [path width,rise,path depth] in metres, without profile.';
    const r=radius??.12;
    if(!Number.isFinite(r)||r<.004||r>3||Math.min(size[0],size[2])<=2*r)
      return 'Coil tube radius is .004 to 3 m, less than half the path width and depth.';
    if(Math.abs(turns)>1&&size[1]<2*r*Math.abs(turns))
      return 'Increase coil height or reduce tube radius to separate turns.';
    return;
  }
  if (kind === 'ring') {
    if (profile != null) return 'Ring uses radius and thickness without a profile.';
    if (thickness != null && (radius ?? .5) <= thickness) return 'Ring radius must exceed thickness.';
    return;
  }
  if (!solidKinds.includes(kind)) {
    if (profile != null) return 'Use profile with lathe, extrude, pipe, loft or sweep.';
    return;
  }

  const dim = kind === 'loft' || kind === 'sweep' ? 4 : kind === 'pipe' ? 3 : 2;
  if (!validProfileNumbers(kind,profile)) {
    return kind + ' needs 2-16 profile points of ' + dim + ' coordinates each.';
  }
  if(kind==='sweep'){
    if(radius!=null||row.size!=null)return 'Sweep uses local [x,y,z,radius] points without a separate size or radius.';
    if(profile.every(p=>!p[3])||profile.some((p,i)=>p[3]<0||p[3]===0&&i!==0&&i!==profile.length-1))
      return 'Sweep uses positive radii, with zero allowed only at an end.';
    if(same(profile[0].slice(0,3),profile.at(-1).slice(0,3)))return 'Use pipe for a closed path.';
    return checkBody({kind:'pipe',profile:profile.map(p=>p.slice(0,3))});
  }
  if(kind==='loft'){
    for(const [i,[z,rx,ry]] of profile.entries()){
      if(rx<.001||ry<.001)return 'Loft radii must be at least .001 m.';
      if(i&&z-profile[i-1][0]<.001-1e-10)return 'Loft sections use increasing Z, separated by at least 1 mm.';
    }
    return;
  }
  if (kind==='lathe' && latheProfile(profile)!==profile)
    return checkBody({...row,profile:latheProfile(profile)});
  for (let i = 1; i < profile.length; i++) {
    if (Math.hypot(...profile[i].map((v, j) => v - profile[i - 1][j])) < .001)
      return 'Separate consecutive profile points by at least 1 mm.';
  }
  if (kind === 'lathe') {
    const returns=profile.some((p,i)=>i>0&&p[1]<profile[i-1][1]);
    if(profile.at(-1)[1]<=profile[0][1]||
      profile.some(([r],i)=>r<0||(!r&&i>0&&i<profile.length-1)||(i&&!r&&!profile[i-1][0])))
      return 'Lathe needs [radius,y] bottom up, positive radii except at the ends.';
    if(returns){
      let descending=false;
      for(let i=1;i<profile.length;i++){
        const d=profile[i][1]-profile[i-1][1];
        if(d>0&&descending)return 'After the rim, descend along the inner wall.';
        if(d<0)descending=true;
      }
      if(!simpleSection(profile))return 'Lathe walls cannot cross. Use an outer profile with wall instead.';
    }
    if(row.wall!=null&&(returns||!latheSection(profile,row.wall)))
      return 'For wall give only the outside up to the rim. Use less than the narrowest radius and the height.';
  } else if (kind === 'extrude') {
    if (extrusionOutline(profile).length < 3) return 'Extrude needs a simple polygon of at least three corners.';
  } else {
    const closed = same(profile[0], profile.at(-1));
    for (let i = closed ? 0 : 1; i < profile.length - 1; i++) {
      const prev = i ? profile[i - 1] : profile.at(-2);
      const a = profile[i].map((v, k) => v - prev[k]);
      const b = profile[i].map((v, k) => profile[i + 1][k] - v);
      if (a.reduce((s, v, k) => s + v * b[k], 0) <= -.9999 * Math.hypot(...a) * Math.hypot(...b))
        return 'A pipe cannot turn directly back on itself.';
    }
  }
}

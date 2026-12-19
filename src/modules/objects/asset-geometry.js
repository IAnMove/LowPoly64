import { assemble } from './object-assembly.js';
import { gameLooks } from '../shared/game-art.js';

// Rounded rectangular sections. Corresponding points on successive rings
// let band() follow the exact mesh, even across a curved shoulder. Vertices
// at a cap corner are shared rather than emitting zero-area triangles.
export function roundedBlock([width, height, depth], fraction = .18, steps = 3) {
  const r = Math.min(width, height, depth) * fraction;
  const x = width / 2 - r, y = height / 2 - r, z = depth / 2 - r;
  const vertices = [], faces = [];
  let previous;
  for (const sign of [-1, 1]) {
    for (let k = 0; k <= steps; k++) {
      const row = [], level = sign < 0 ? steps - k : k;
      const a = level / steps * Math.PI / 2;
      const h = sign * (y + r * Math.sin(a)), radius = r * Math.cos(a);
      for (let corner = 0; corner < 4; corner++) {
        const cx = corner === 1 || corner === 2 ? -x : x;
        const cz = corner < 2 ? z : -z;
        for (let j = 0; j <= steps; j++) {
          const angle = (corner + j / steps) * Math.PI / 2;
          if (!j || level !== steps) {
            vertices.push([cx + radius * Math.cos(angle), h, cz + radius * Math.sin(angle)]);
          }
          row.push(vertices.length - 1);
        }
      }
      if (level === steps) {
        const ids = [...new Set(row)];
        if (sign > 0) ids.reverse();
        faces.push([ids[0], ids[1], ids[2]], [ids[0], ids[2], ids[3]]);
      }
      if (previous) for (let j = 0; j < row.length; j++) {
        const next = (j + 1) % row.length;
        const lo = previous[j], hi = row[j], b = previous[next], c = row[next];
        if (lo !== b) faces.push([lo, hi, b]);
        if (hi !== c) faces.push([b, hi, c]);
      }
      previous = row;
    }
  }
  return { type: 'custom', vertices, faces };
}

// Refine the most visibly curved intervals first. Interpolate the four
// outline coordinates independently so a displaced centre cannot bulge
// outside the authored bounding box. Keep the editor's eight-ring limit.
export function refineDrawingSections(sections) {
  if (sections.length < 3 || sections.length >= 8) return sections;
  const rails = sections.map(({offsetX:x,offsetZ:z,radiusX:w,radiusZ:d})=>[x-w,x+w,z-d,z+d]);
  const span = i => sections[i+1].y-sections[i].y;
  const slope = (i,k) => (rails[i+1][k]-rails[i][k])/span(i);
  const tangent = (i,k) => {
    if (!i) return slope(0,k);
    if (i===rails.length-1) return slope(i-1,k);
    const a=slope(i-1,k), b=slope(i,k);
    return a*b>0 ? 2*a*b/(a+b) : 0;
  };
  const inserts=[];
  for(let i=0;i<sections.length-1;i++){
    const height=span(i);
    if(height<.005)continue;
    const middle=rails[i].map((p,k)=>(p+rails[i+1][k])*.5);
    const delta=middle.map((_,k)=>height*(tangent(i,k)-tangent(i+1,k))*.125);
    const error=Math.max(...delta.map(Math.abs));
    if(error<.0005)continue;
    const [l,r,b,f]=middle.map((p,k)=>p+delta[k]);
    if(r-l<.001||f-b<.001)continue;
    const ring={y:sections[i].y+height*.5,radiusX:(r-l)*.5,radiusZ:(f-b)*.5,offsetX:(r+l)*.5,offsetZ:(f+b)*.5};
    inserts.push({ring,error});
  }
  const added=inserts.sort((a,b)=>b.error-a.error).slice(0,8-sections.length);
  return [...sections,...added.map(({ring})=>ring)].sort((a,b)=>a.y-b.y);
}

// Hex nuts, wedges and hard panels retain their original profiles.
// Subdivide before computing attachments, motion bounds or contact shadows.
function refine(part, path, geometryFor, tier, drawing) {
  const result = geometryFor(part, path, tier);
  if (part.shape === 'bevel') return { geometry: roundedBlock(part.size, part.chamfer, tier + 1) };
  const params = result.geometry.params;
  const n = tier === 2 ? 24 : 16;
  switch (part.shape) {
    case 'cylinder':
    case 'cone': params.radialSegments = n; break;
    case 'lathe': params.segments = n; break;
    case 'loft':
      params.sides = n;
      if(drawing&&!params.boxiness)params.sections=refineDrawingSections(params.sections);
      break;
    case 'sphere':
      params.widthSegments = n;
      params.heightSegments = tier === 2 ? 16 : 10;
      break;
    case 'hoop':
    case 'ring':
      params.radialSegments = tier === 2 ? 10 : 6;
      params.tubularSegments = tier === 2 ? 32 : 20;
      break;
  }
  return result;
}

export function assembleAsset(recipe, geometryFor) {
  // Dense arrays still have to fit the ordinary editor limits. If the
  // detailed mesh will not fit, retry with coarser rings and the same art.
  // Never drop a part, truncate a profile or increase the triangle budget.
  for (let tier = gameLooks.indexOf(recipe.finish) + 1; tier > 0; tier--) {
    try {
      return assemble(recipe, (part, path) => refine(part, path, geometryFor, tier, recipe.paintMode==='palette'), tier === 2 ? 14 : 10);
    } catch (error) {
      if (error.issueCode !== 'GEOMETRY_LIMIT' && !error.details?.[0]?.path?.endsWith('/surface')) throw error;
    }
  }
  return assemble(recipe, geometryFor);
}

import { Box3, OrthographicCamera, Vector3 } from 'three';
import { checkData } from './template-source.js';
import { invalid } from './object-assembly.js';
import { aimPreview, previewAngles } from './object-camera.js';
import { letteringIssues } from './print-visibility.js';
import { printFor } from './print-map.js';
import { boundsJSON, summary, withObject } from './object-report.js';
export { capabilities } from './object-catalog.js';
export { repair } from './object-fix.js';
export { revise } from './object-revise.js';

function meshData(geometry) {
  const pos = geometry.attributes.position;
  const values = (attr) => Array.from({ length: attr.count }, (_, i) =>
    Array.from({ length: attr.itemSize }, (_, j) => attr.getComponent(i,j)));
  const triangles = [];
  const count = geometry.index?.count ?? pos.count;
  const idx = (i) => geometry.index ? geometry.index.getX(i) : i;
  for (let i = 0; i < count; i += 3) triangles.push([idx(i), idx(i+1), idx(i+2)]);
  return {
    vertices: values(pos), triangles,
    ...(geometry.attributes.normal ? { normals: values(geometry.attributes.normal) } : {}),
    ...(geometry.attributes.uv ? { uv: values(geometry.attributes.uv) } : {}),
    ...(geometry.attributes.color ? { colors: values(geometry.attributes.color) } : {}),
  };
}

// A mesh's local vertices and its world matrix are a lossless pair. Never
// approximate an oriented cone's world bounds by transforming its local AABB.
function geometry(ctx) {
  const materials = new Map();
  const pieces = ctx.rows.flatMap(({ part, path, perCopy, children }) => children.map((pivot, index) => {
    const mesh = pivot.children[0], matrix = mesh.matrixWorld;
    const print=printFor(mesh);
    const color = print?.color ?? '#' + mesh.material.color.getHexString();
    const material = print?.id ?? 'lambert-' + color.slice(1);
    const surface=print?.surface;
    materials.set(material, { id: material, color,
      ...(surface ? { type: 'Standard', flatShading: false, ...surface } : { type: 'Lambert', flatShading: true }),
      ...(print ? {texture:print.image} : {}) });
    const data = meshData(mesh.geometry);
    const local = new Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
    return {
      id: pivot.name, name: pivot.name, part: part.name, path, copy: Math.floor(index / perCopy) + 1,
      geometryType: mesh.userData.geometryType, color, material, triangles: data.triangles.length,
      transform: {
        position: new Vector3().setFromMatrixPosition(matrix).toArray(),
        rotation: pivot.rotation.toArray().slice(0,3), quaternion: pivot.quaternion.toArray(),
        scale: pivot.scale.toArray(), matrix: matrix.toArray(),
      },
      localBounds: boundsJSON(local), bounds: boundsJSON(new Box3().setFromObject(mesh, true)), mesh: data,
    };
  }));
  return { pieces, materials: [...materials.values()] };
}

function views(group) {
  const box = new Box3().setFromObject(group, true);
  return Object.keys(previewAngles).map((id) => {
    const camera = new OrthographicCamera(-1,1,1,-1);
    const target = aimPreview(camera, box, id, group);
    return {
      id, type: 'orthographic', position: camera.position.toArray(), target: target.toArray(), up: camera.up.toArray(),
      height: 2 / camera.zoom, near: camera.near, far: camera.far,
      viewMatrix: camera.matrixWorldInverse.toArray(), projectionMatrix: camera.projectionMatrix.toArray(),
    };
  });
}

export function compile(input) {
  return withObject(input, 'compile', (ctx) => ({
    ...summary(ctx, 'compile'), design: ctx.design, ...geometry(ctx), joints: ctx.joints,
    views: views(ctx.group),
  }));
}

export function inspect(input, options = {}) {
  return withObject(input,'inspect',(ctx)=>{
    checkData(options);
    const fail=(field,msg,code='INVALID_OPTION')=>invalid('/options/'+field,msg,undefined,code);
    if (!options || typeof options!=='object' || Array.isArray(options)) fail('','Provide inspection options.');
    for (const key of Object.keys(options))
      if (!['compact','parts','limit','lettering'].includes(key)) fail(key,'Unknown inspection option.');
    const {compact=false,parts,limit,lettering=false}=options;
    if (typeof lettering!=='boolean') fail('lettering','Choose true or false.');
    if (typeof compact!=='boolean') fail('compact','Choose true or false.');
    if (limit!==undefined && (!Number.isInteger(limit) || limit<1 || limit>96))
      fail('limit','Show between 1 and 96 issues.');
    if (parts!==undefined) {
      if (!Array.isArray(parts) || !parts.length) fail('parts','Choose at least one root part.');
      const i=parts.findIndex((key)=>!ctx.rows.some((row)=>row.part.name===key));
      if (i>=0) fail('parts/'+i,'Choose an existing root part.','UNKNOWN_PART');
    }
    const result=summary(ctx,'inspect');
    if (lettering) result.issues.unshift(...letteringIssues(ctx));
    if (parts) {
      // Preserve source indices so the JSON Pointers can be applied directly.
      result.focus=ctx.rows.filter(({part})=>parts.includes(part.name)).map(({part,path,i})=>({
        path,part,center:result.layout[i].center,size:result.layout[i].size,
      }));
      result.issues=result.issues.filter((issue)=>parts.includes(issue.piece) || parts.includes(issue.related));
    }
    if (compact) delete result.layout;
    if (limit!==undefined || compact) {
      result.issueCount=result.issues.length;
      result.issues=result.issues.slice(0,limit ?? 8);
    }
    return result;
  });
}

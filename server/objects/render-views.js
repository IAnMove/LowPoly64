import { paletteIndex } from '../../src/modules/objects/print-art.js';
import { studioBackdrop, studioColors } from '../../src/modules/viewport/studio-background.js';
import { rgbPng } from '../../src/modules/objects/rgb-png.js';
// CPU orthographic previews for local visual agents. The input is the same
// bounded workshop recipe, never a shader, script, URL or filesystem path.
import { deflateSync } from 'node:zlib';
import { Box3, Color, Matrix4, OrthographicCamera, Vector3 } from 'three';
import { withPose } from './sample-motion.js';
import { checkPicks, pixelQueries } from './view-picks.js';
import { printFor } from '../../src/modules/objects/print-map.js';
import { aimPreview, previewAngles } from '../../src/modules/objects/object-camera.js';
import { invalid } from '../../src/modules/objects/object-assembly.js';
import { checkData } from '../../src/modules/objects/template-source.js';
import { resultHeader, withObject } from '../../src/modules/objects/object-report.js';

export function png(width, height, rgb) {
  return Buffer.from(rgbPng(width,height,rgb,deflateSync)).toString('base64');
}

function settings(options) {
  checkData(options);
  const fail = (field) => invalid('/options/'+field, 'Invalid offline view option.', undefined, 'INVALID_OPTION');
  if (options === null || typeof options !== 'object' || Array.isArray(options)) fail('');
  for (const key of Object.keys(options))
    if (!['views','width','height','time','background','mask','focus','isolate','picks','image','studio'].includes(key)) fail(key);
  const { views = ['front','profile','three-quarter'], width = 384, height = width, time = 0,
    studio = false, background = studio ? studioColors.sky : '#17202c', mask = false } = options;
  if (!Array.isArray(views) || !views.length || views.length > 4 || new Set(views).size !== views.length ||
    views.some((v) => typeof v !== 'string' || !Object.hasOwn(previewAngles,v))) fail('views');
  for (const [k,v] of Object.entries({width,height}))
    if (!Number.isInteger(v) || v < 64 || v > 1024) fail(k);
  if (!Number.isFinite(time) || time < 0 || time > 60) fail('time');
  if (typeof background !== 'string' || !/^#[a-fA-F0-9]{6}$/.test(background)) fail('background');
  if (typeof studio !== 'boolean') fail('studio');
  if (typeof mask !== 'boolean') fail('mask');
  const {focus,isolate=false,picks,image=true}=options;
  checkPicks(picks);
  if (typeof image!=='boolean') fail('image');
  if (focus!==undefined && (!Array.isArray(focus) || !focus.length ||
      focus.some((id)=>typeof id!=='string' || id.length>80))) fail('focus');
  if (typeof isolate!=='boolean' || (isolate && !focus)) fail('isolate');
  return {views,width,height,time,background,mask,focus,isolate,picks,image,studio};
}

const key = new Vector3(-4,7,5).normalize(), rim = new Vector3(4,3,-5).normalize();
const channel = (linear) => Math.round(255*Math.min(1, linear <= 0.0031308 ? 12.92*linear : 1.055*linear**(1/2.4)-0.055));

// Ground shadow footprints use the projected bounds of mesh contacts
// only. They are never written to the depth, picking or identity buffers.
function groundShadows(rgb,group,vp,width,height) {
  const shadows=new Uint8Array(width*height);
  const box=new Box3(),size=new Vector3(),p=new Vector3(),right=new Vector3(),back=new Vector3();
  let budget=width*height*6;
  for (const pivot of group.children) {
    box.setFromObject(pivot,true).getSize(size);
    const span=Math.min(size.x,size.z);
    if (!span || box.min.y>.36*span || box.max.y<.001) continue;
    box.getCenter(p);
    p.y=0;
    right.copy(p).add(new Vector3(size.x,0,0)).applyMatrix4(vp);
    back.copy(p).add(new Vector3(0,0,size.z)).applyMatrix4(vp);
    p.applyMatrix4(vp);
    right.sub(p);
    back.sub(p);
    const x=(p.x+1)*width/2,y=(1-p.y)*height/2;
    const rx=Math.max(1,Math.hypot(right.x,back.x)*width*.59);
    const ry=Math.max(height*.013,Math.hypot(right.y,back.y)*height*.6);
    const startX=Math.max(0,Math.floor(x-rx)),startY=Math.max(0,Math.floor(y-ry));
    const endX=Math.min(width,Math.ceil(x+rx)),endY=Math.min(height,Math.ceil(y+ry));
    if (startX>=endX || startY>=endY) continue;
    budget-=(endX-startX)*(endY-startY);
    if (budget<0) break;
    for (let j=startY;j<endY;j++) for(let i=startX;i<endX;i++) {
      const f=1-((i-x)/rx)**2-((j-y)/ry)**2;
      if (f>0) shadows[j*width+i]=Math.max(shadows[j*width+i],Math.round(f*f*163));
    }
  }
  for (let i=0;i<shadows.length;i++) if(shadows[i]) {
    const t=shadows[i]/255;
    rgb[3*i]+=(10-rgb[3*i])*t;
    rgb[3*i+1]+=(9-rgb[3*i+1])*t;
    rgb[3*i+2]+=(27-rgb[3*i+2])*t;
  }
}

function draw(ctx, id, options, focus, budget, raw=false) {
  const { group } = ctx;
  const { width, height, background, mask } = options;
  const aspect = width/height;
  const camera = new OrthographicCamera(-aspect,aspect,1,-1);
  const box=new Box3();
  if (focus) for (const pivot of focus) box.expandByObject(pivot,true);
  else box.setFromObject(group,true);
  aimPreview(camera,box,id,group,focus);
  const vp = new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const depth = new Float32Array(width*height).fill(Infinity);
  const ids = new Uint8Array(width*height);
  const query = pixelQueries(options,camera,ctx);
  const rgb = options.image && (options.studio ?
    studioBackdrop(width,height,background,studioColors.horizon) : new Uint8ClampedArray(width*height*3));
  const base = parseInt(background.slice(1),16);
  if (rgb && options.studio && !focus) groundShadows(rgb,group,vp,width,height);
  if (rgb && !options.studio) for (let i=0;i<rgb.length;i+=3) {
    rgb[i] = base>>16; rgb[i+1] = (base>>8)&255; rgb[i+2] = base&255;
  }
  const visibility = group.children.map((node,index) => ({
    piece:node.name, id:index+1, pixels:0, bounds:[width,height,0,0],
  }));
  const lower=new Color(),upper=new Color();
  function sample(print,u,v){
    const {width,height,filter}=print.image;
    const dx=Math.max(0,Math.min(width-1,u*width-(filter==='linear'?.5:0)));
    const dy=Math.max(0,Math.min(height-1,v*height-(filter==='linear'?.5:0)));
    const x=Math.floor(dx),y=Math.floor(dy);
    const first=print.colors[paletteIndex(print.image,x,y)];
    if(filter!=='linear')return first;
    // Use the same half-texel centres and linear-light interpolation as
    // the editor's sRGB material. Never change the palette entries.
    const r=Math.min(x+1,width-1),t=Math.min(y+1,height-1);
    lower.lerpColors(first,print.colors[paletteIndex(print.image,r,y)],dx-x);
    upper.lerpColors(print.colors[paletteIndex(print.image,x,t)],print.colors[paletteIndex(print.image,r,t)],dx-x);
    return lower.lerp(upper,dy-y);
  }
  function raster(a,b,c,material,index,print) {
    const area = (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    if (area >= -1e-8) return;
    const minX = Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))), minY = Math.max(0,Math.floor(Math.min(a.y,b.y,c.y)));
    const maxX = Math.min(width-1,Math.ceil(Math.max(a.x,b.x,c.x))), maxY = Math.min(height-1,Math.ceil(Math.max(a.y,b.y,c.y)));
    if (minX>maxX || minY>maxY) return;
    budget.pixels -= (maxX-minX+1)*(maxY-minY+1);
    if (budget.pixels<0)
      invalid('/options','Reduce resolution, overlap or view count. Try isolate with focus.',undefined,'GEOMETRY_LIMIT');
    const normal = b.world.clone().sub(a.world).cross(c.world.clone().sub(a.world)).normalize();
    const direct = Math.max(0,normal.dot(key)), reflected = Math.max(0,normal.dot(rim));
    const fill = 0.51 + normal.y*0.16 + 0.73*direct + 0.41*reflected;
    const kr=fill+0.05*direct, kg=fill, kb=fill+0.06*reflected+0.02;
    for (let y=minY;y<=maxY;y++) for (let x=minX;x<=maxX;x++) {
      const px=x+0.5-a.x, py=y+0.5-a.y;
      const t=(px*(c.y-a.y)-py*(c.x-a.x))/area;
      const u=(py*(b.x-a.x)-px*(b.y-a.y))/area;
      const s=1-t-u;
      if (s < -1e-7 || t < -1e-7 || u < -1e-7) continue;
      const i=y*width+x, z=a.z*s+b.z*t+c.z*u;
      if (z < -1 || z > 1 || z >= depth[i]) continue;
      depth[i]=z; ids[i]=index+1;
      if (query?.hits.has(i)) query.hits.set(i,{normal,z});
      if (!rgb) continue;
      let paint=material;
      if(print)paint=sample(print,a.u*s+b.u*t+c.u*u,a.v*s+b.v*t+c.v*u);
      rgb[3*i]=channel(paint.r*kr*(a.tint.r*s+b.tint.r*t+c.tint.r*u));
      rgb[3*i+1]=channel(paint.g*kg*(a.tint.g*s+b.tint.g*t+c.tint.g*u));
      rgb[3*i+2]=channel(paint.b*kb*(a.tint.b*s+b.tint.b*t+c.tint.b*u));
    }
  }
  group.children.forEach((pivot,index) => {
    if (options.isolate && !focus.has(pivot)) return;
    const mesh=pivot.children[0], geometry=mesh.geometry;
    const {position,color,uv}=geometry.attributes;
    const data=rgb && printFor(mesh);
    const print=data && {image:data.image,colors:data.image.palette.map((color)=>new Color(color))};
    const vertices=Array.from({length:position.count},(_,i) => {
      const world=new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      const screen=world.clone().applyMatrix4(vp);
      return { x:(screen.x+1)*width/2, y:(1-screen.y)*height/2, z:screen.z, world,
        u:print ? uv.getX(i) : 0,v:print ? uv.getY(i) : 0,
        tint:color ? new Color().fromBufferAttribute(color,i) : new Color(0xffffff) };
    });
    const v=(i)=>vertices[geometry.index ? geometry.index.getX(i) : i];
    const count=geometry.index?.count ?? vertices.length;
    for (let i=0;i<count;i+=3) raster(v(i),v(i+1),v(i+2),mesh.material.color,index,print);
  });
  if (raw) {
    // A one-pixel silhouette separates dark pins and spokes from the dark
    // sheet background. Keep inspection PNGs and ID masks unmodified.
    for (let y=1;y<height-1;y++) for (let x=1;x<width-1;x++) {
      const i=y*width+x;
      if (ids[i]) continue;
      for (let k=0;k<4;k++) {
        const j=i+(k===0 ? -1 : k===1 ? 1 : k===2 ? -width : width);
        if (!ids[j] || 2*rgb[3*j]+3*rgb[3*j+1]+rgb[3*j+2]>420) continue;
        rgb[3*i]=108; rgb[3*i+1]=133; rgb[3*i+2]=148;
        break;
      }
    }
    return rgb;
  }
  const maskBytes = mask && new Uint8Array(width*height*3);
  for (let i=0;i<ids.length;i++) {
    if (!ids[i]) continue;
    const v=visibility[ids[i]-1], box=v.bounds, x=i%width, y=Math.floor(i/width);
    v.pixels++;
    box[0]=Math.min(box[0],x); box[1]=Math.min(box[1],y);
    box[2]=Math.max(box[2],x); box[3]=Math.max(box[3],y);
    if (mask) maskBytes.fill(ids[i],i*3,i*3+3);
  }
  for (const row of visibility) if (!row.pixels) row.bounds=null;
  return { id, width, height, visibility,
    ...(rgb ? {mimeType:'image/png',data:png(width,height,rgb)} : {}),
    ...(query ? {picks:query.read(ids)} : {}),
    ...(mask ? {mask:png(width,height,maskBytes)} : {}) };
}

// Internal raw RGB route for catalog sheets. No external images or PNG decoders.
export function thumbnail(input,view,width,height,background,budget) {
  return withObject(input,'renderCatalog',(ctx)=>
    draw(ctx,view,{width,height,background,image:true},null,budget,true));
}

export function renderViews(input, options = {}) {
  return withObject(input,'renderViews',(ctx) => {
    const {group,rows}=ctx;
    const config=settings(options);
    const budget={pixels:120000000};
    let focus;
    if (config.focus) {
      focus=new Set();
      for (const [i,id] of config.focus.entries()) {
        const part=rows.find((r)=>r.part.name===id);
        const nodes=part?.children ?? group.children.filter((node)=>node.name===id);
        if (!nodes.length) invalid('/options/focus/'+i,'Choose an existing part or mesh ID.',undefined,'UNKNOWN_PART');
        nodes.forEach((node)=>focus.add(node));
      }
    }
    return withPose(group,(seek)=>{
      seek(config.time);
      return { ...resultHeader, operation:'renderViews', ok:true, time:config.time,
        ...(config.picks ? {origin:ctx.baseCenter} : {}),
        views:config.views.map((id)=>draw(ctx,id,config,focus,budget)) };
    });
  });
}

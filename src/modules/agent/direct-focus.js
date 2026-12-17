import { Box3, Mesh, Raycaster, Vector2, Vector3 } from 'three';
import { copyCount } from '../objects/object-schema.js';
import { objectSource } from '../objects/object-review.js';

// Raycast the view that produced the JPEG. Orbiting or resizing the live
// viewport later must not change the meaning of the selected pixel.
export function focusPicker(camera,group,instances=false) {
  const source=group && objectSource(group), layout=source?.layout;
  if (!layout || layout.reduce((n,r)=>n+r.pieces,0)!==group.children.length) return;
  const shot=camera.clone(false), meshes=[], names=new Map(), byPart=new Map();
  const counts=instances && new Map(source.design.parts.map(p=>[p.name,copyCount(p)]));
  let i=0;
  for (const {name,pieces} of layout) {
    const copies=counts?counts.get(name):1;
    for (let j=0;j<pieces;j++) {
      const id=copies>1?name+'@'+(Math.floor(j*copies/pieces)+1):name;
      group.children[i++].traverseVisible(node=>{
        if (!node.isMesh || !node.layers.test(shot.layers) || node.material?.visible===false ||
            node.material?.opacity===0) return;
        // Share geometry and materials, snapshot just the transform.
        const proxy=new Mesh(node.geometry,node.material);
        proxy.matrixWorld.copy(node.matrixWorld);
        meshes.push(proxy);
        names.set(proxy,id);
        if (instances) {
          if (!byPart.has(id)) byPart.set(id,[]);
          byPart.get(id).push(proxy);
        }
      });
    }
  }
  const pick=(x,y)=>{
    const ray=new Raycaster();
    ray.setFromCamera(new Vector2(2*x-1,1-2*y),shot);
    const hit=ray.intersectObjects(meshes,false).find(({point})=>{
      const depth=point.clone().project(shot).z;
      return depth>=-1 && depth<=1;
    });
    return names.get(hit?.object);
  };
  if (instances) pick.project=(id,end='center')=>{
    const nodes=byPart.get(id);
    if (!nodes?.length) return;
    const point=new Vector3(), bounds=new Box3();
    if (end==='center') {
      // Match the compiler's transformed vertices, not a rotated local
      // box whose center may differ on a taper or an asymmetric mesh.
      for (const mesh of nodes) {
        const pos=mesh.geometry.getAttribute('position');
        for (let i=0;i<pos.count;i++) {
          point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
          bounds.expandByPoint(point);
        }
      }
      bounds.getCenter(point);
    } else {
      if (nodes.length!==1) return;
      const mesh=nodes[0];
      bounds.setFromBufferAttribute(mesh.geometry.getAttribute('position'));
      bounds.getCenter(point);
      point.y=end==='base'?bounds.min.y:bounds.max.y;
      point.applyMatrix4(mesh.matrixWorld);
    }
    point.project(shot);
    if (Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))>1) return;
    return [(point.x+1)*.5,(1-point.y)*.5];
  };
  return pick;
}

export const pointControls = `
  <button type="button" class="ai-pin-view" aria-label="Señalar una zona de la imagen" aria-describedby="ai-pin-help">
    <img alt="Vista 3D que se enviará al modelo" data-preview>
    <span aria-hidden="true" hidden></span>
  </button>
  <div class="ai-key-info ai-pin-hint">
    <span id="ai-pin-help" aria-live="polite"></span>
    <button type="button" data-clear-point hidden>Quitar punto</button>
  </div>`;

const clamp=n=>Math.min(1,Math.max(0,n));
const percent=n=>Math.round(n*1000)/10;

export function mountPoint(el,onChange) {
  const button=el('.ai-pin-view'), image=el('[data-preview]'), marker=button.querySelector('span');
  const help=el('#ai-pin-help'), clear=el('[data-clear-point]');
  let picker, point;
  function reset(next) {
    picker=next;
    point=undefined;
    marker.hidden=clear.hidden=true;
    help.textContent=next?'Pulsa en la imagen para señalar una pieza.':'Pulsa en la imagen para señalar una zona.';
  }
  function position() {
    if (!point) return;
    const rect=image.getBoundingClientRect(), box=button.getBoundingClientRect();
    marker.style.left=rect.left-box.left+point.x*rect.width+'px';
    marker.style.top=rect.top-box.top+point.y*rect.height+'px';
  }
  const resize=new ResizeObserver(position);
  resize.observe(button);
  resize.observe(image);
  function choose(x,y) {
    const part=picker?.(x,y);
    point={x,y};
    position();
    marker.hidden=clear.hidden=false;
    const fromLeftPct=percent(x), fromTopPct=percent(y);
    help.textContent=part?'Pieza «'+part+'»':'Zona · '+fromLeftPct+' % a la derecha y '+fromTopPct+' % hacia abajo';
    onChange({fromLeftPct,fromTopPct,...(part?{part}:{})});
  }
  button.onclick=event=>{
    if (event.detail===0) {
      choose(point?.x ?? .5,point?.y ?? .5);
      return;
    }
    const rect=image.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x=(event.clientX-rect.left)/rect.width, y=(event.clientY-rect.top)/rect.height;
    if (x>=0 && x<=1 && y>=0 && y<=1) choose(x,y);
  };
  button.onkeydown=event=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    if (!delta) return;
    event.preventDefault();
    choose(clamp((point?.x ?? .5)+delta[0]*.025),clamp((point?.y ?? .5)+delta[1]*.025));
  };
  clear.onclick=()=>{
    reset(picker);
    onChange();
    button.focus({preventScroll:true});
  };
  return reset;
}

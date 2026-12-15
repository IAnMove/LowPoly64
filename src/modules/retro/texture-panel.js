// The swatches are taken from the actual meshes after the editor has
// committed the plan (or undone it), never from a second rendering.
export function textureSources(root){
  const found=new Map();
  root.traverse(node=>{
    if(!node.isMesh)return;
    const texture=node.material?.map;
    if(!texture?.name?.startsWith('Retrovisor ')||!texture.image?.width)return;
    if(found.has(texture.image))return;
    const kind=texture.name.slice(11);
    const order=kind.startsWith('face')?0:kind==='fabric'?1:kind==='print'?2:3;
    const name=order===0?'Cara':order===1?'Camiseta':order===2?'Estampado':
      (node.parent?.name||node.name||kind).replace(/_\d+$/,'');
    found.set(texture.image,{image:texture.image,order,name});
  });
  return [...found.values()].sort((a,b)=>a.order-b.order);
}

export function mountTexturePanel(el,scene,panorama){
  const tray=document.createElement('div');
  el.append(tray);
  const selector=document.createElement('select');
  selector.setAttribute('aria-label','Textura del modelo');
  const swatch=document.createElement('canvas');
  const download=document.createElement('a');
  const label=document.createElement('span');
  const text=document.createElement('div');
  download.textContent='Descargar PNG';
  text.append(selector,label,download);
  tray.append(swatch,text);
  function refresh(){
    if(!el.open)return;
    const maps=textureSources(scene());
    // Unlike the mesh atlases the equirectangular canvas is already
    // top-to-bottom. Export the exact panorama currently visible.
    const sky=panorama?.();
    if(sky?.width)maps.push({image:sky,name:'Cielo 360°',environment:true});
    const previous=selector.selectedIndex;
    selector.replaceChildren(...maps.map(({name},i)=>new Option((i+1)+' · '+name,i)));
    tray.hidden=!maps.length;
    selector.onchange=null;
    download.removeAttribute('href');
    if(!maps.length)return;
    selector.selectedIndex=Math.min(Math.max(0,previous),maps.length-1);
    selector.onchange=()=>{
      const {image,environment}=maps[selector.selectedIndex];
      const w=swatch.width=image.width;
      const h=swatch.height=image.height;
      const ctx=swatch.getContext('2d');
      if(!environment){ctx.translate(0,h);ctx.scale(1,-1);}
      ctx.drawImage(image,0,0);
      label.textContent=w+' × '+h+' px'+(environment?' · Panorama equirectangular':'');
      download.download=environment?'retrovisor-cielo-360.png':'retrovisor-'+(selector.selectedIndex+1)+'.png';
      download.href=swatch.toDataURL('image/png');
    };
    selector.onchange();
  }
  el.ontoggle=()=>{
    if(el.open)refresh();
    else {
      selector.onchange=null;
      download.removeAttribute('href');
    }
  };
  return refresh;
}

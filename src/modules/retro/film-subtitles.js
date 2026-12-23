// Cache two small strips. Never interpret dialogue as HTML, SVG or a URL.
function strip(width,height,text){
  const canvas=document.createElement('canvas');
  canvas.width=width;
  const size=Math.round(Math.min(width*.043,height*.045));
  const leading=Math.ceil(size*1.25);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const font='600 '+size+'px system-ui, sans-serif';
  ctx.font=font;
  const max=width*.84,measure=s=>ctx.measureText(s).width;
  const lines=[];
  let line='';
  for(const word of text.trim().split(/\s+/)){
    if(line&&measure(line+' '+word)>max){lines.push(line);line='';}
    if(line)line+=' ';
    for(const ch of word){
      if(measure(line+ch)>max){lines.push(line);line='';}
      line+=ch;
    }
  }
  if(line)lines.push(line);
  const w=Math.min(width,Math.ceil(Math.max(0,...lines.map(measure))+size*1.4));
  canvas.width=w;canvas.height=leading*lines.length+Math.round(size*.56);
  ctx.font=font;
  ctx.fillStyle='rgba(10,12,22,.86)';
  ctx.beginPath();
  ctx.roundRect(0,0,w,canvas.height,Math.ceil(size*.22));
  ctx.fill();
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillStyle='#fff9e7';
  lines.forEach((s,i)=>ctx.fillText(s,w/2,(i+.5)*leading+size*.22));
  const rgba=ctx.getImageData(0,0,w,canvas.height).data;
  const x=Math.floor((width-w)/2),y=Math.round(height*.924)-canvas.height;
  return pixels=>{
    let src=0;
    for(let j=0;j<canvas.height;j++){
      let dst=4*((y+j)*width+x);
      for(let i=0;i<w;i++,src+=4,dst+=4){
        const alpha=rgba[src+3]/255;
        for(let c=0;c<3;c++)pixels[dst+c]=pixels[dst+c]*(1-alpha)+rgba[src+c]*alpha;
      }
    }
  };
}

export function subtitleLayer({width,height},lines){
  if(!lines?.length)return;
  const strips=lines.map(s=>strip(width,height,s));
  return (pixels,time)=>strips[time<.5?0:1](pixels);
}

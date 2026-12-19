import { fitsOpening } from './object-forms.js';
import { removeStraight } from './drawing-rows.js';

// Negative space uses the same local coordinates as ink. A hole becomes
// real inner walls in the existing extrusion, including after GLB export.
// All coordinates here are in cm until the final workshop conversion.
const number=/^[+-]?(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/;
const metres=n=>+(n/100).toFixed(7);

export function panelBox(size){
  const [w,h]=size;
  const outline=[-w,-h,w,-h,w,h,-w,h].map(n=>metres(n/2));
  return 'extrude('+[...size.map(metres),...outline].join(',')+')';
}

// Up to four overlapping axis-aligned rectangular cuts can describe one
// stepped opening. Their edges define an exact grid (at most 7 x 7 cells),
// not a raster approximation. Walk only the exterior edges. Keep ambiguous
// contacts, fully redundant cutters and enclosed islands on the strict path.
function combinedCuts(rectangles){
  const axes=[0,1].map(k=>[...new Set(rectangles.flatMap(r=>[r[0][k],r[2][k]]))].sort((a,b)=>a-b));
  const [x,y]=axes;
  const cells=new Set(),distinct=new Set();
  let overlap=false;
  for(let i=0;i<x.length-1;i++)for(let j=0;j<y.length-1;j++){
    const hits=rectangles.filter(([[x0,y0],,[x1,y1]])=>x[i]>=x0&&x[i+1]<=x1&&y[j]>=y0&&y[j+1]<=y1);
    if(!hits.length)continue;
    if(hits.length===1)distinct.add(hits[0]);
    else overlap=true;
    cells.add(i*10+j);
  }
  if(!overlap||distinct.size!==rectangles.length)return;
  // Do not weld two disjoint cuts just because they touch at a seam.
  for(const [i,a] of rectangles.entries())for(const b of rectangles.slice(i+1)){
    const gap=[0,1].map(k=>Math.min(a[2][k],b[2][k])-Math.max(a[0][k],b[0][k]));
    if(Math.min(...gap)===0)return;
  }
  const next=new Map();
  for(const n of cells){
    const corners=[n,n+10,n+11,n+1,n];
    for(const [k,d] of [-1,10,1,-10].entries()){
      if(cells.has(n+d))continue;
      if(next.has(corners[k]))return;
      next.set(corners[k],corners[k+1]);
    }
  }
  const loops=[];
  while(next.size){
    const loop=[],start=next.keys().next().value;
    let n=start;
    do{
      const k=next.get(n);
      if(k===undefined)return;
      loop.push([x[Math.floor(n/10)],y[n%10]]);
      next.delete(n);
      n=k;
    }while(n!==start);
    removeStraight(loop);
    const twiceArea=loop.reduce((a,[x,y],i)=>a+x*loop[(i+1)%loop.length][1]-y*loop[(i+1)%loop.length][0],0);
    if(twiceArea<=0)return;
    loops.push(loop);
  }
  return loops;
}

export function throughHoles(holes,panel,fail,outline,amend){
  if(!holes.length)return [];
  if(!panel)fail('Usa hole sobre box, un contorno plano, pad o sheet.');
  if(holes.length>4)fail('Usa como máximo 4 huecos por pieza.');
  const [w,h,cx=0,cy=0]=panel;
  let rectangular=true;
  const cuts=holes.map(words=>{
    const coords=words.map(word=>word.split(',').map(s=>{
      if(!number.test(s)||Math.abs(+s)>100)fail('En hole usa posiciones locales entre −100 y 100.');
      return +s;
    }));
    if(coords.length<2||coords.length>12||coords[0].length!==2)
      fail('Usa hole u,v diámetro, hole u,v ancho,alto o de 3 a 12 pares de esquinas.');
    const project=([u,v])=>[cx+u*w/200,cy+v*h/200];
    let points;
    if(coords.length===2){
      const [x,y]=project(coords[0]);
      const [a,b]=coords[1];
      if(coords[1].length>2||coords[1].some(v=>v<1))
        fail('El hueco necesita un diámetro o dos medidas de 1 a 100 %.');
      if(b===undefined){
        rectangular=false;
        const r=a*Math.min(w,h)/200;
        points=Array.from({length:12},(_,i)=>[x+r*Math.cos(i*Math.PI/6),y+r*Math.sin(i*Math.PI/6)]);
      }else{
        const dx=a*w/200,dy=b*h/200;
        points=[[x-dx,y-dy],[x+dx,y-dy],[x+dx,y+dy],[x-dx,y+dy]];
      }
    }else{
      rectangular=false;
      if(coords.some(p=>p.length!==2))fail('Cada esquina de hole necesita dos coordenadas u,v.');
      points=coords.map(project);
    }
    if(points.some(([x,y])=>Math.abs(x-cx)>=w/2||Math.abs(y-cy)>=h/2))
      fail('Deja espacio entre cada hueco y el borde de la pieza.');
    // A pointed or concave panel can be much narrower than its bounding
    // box. Only a single regular opening may shrink, never move its centre,
    // modify a hand-drawn polygon, merge openings or cut through the rim.
    // Test the same rounded coordinates (metres) as the mesh compiler.
    const normalized=loop=>loop.map(p=>p.map(metres));
    let cut=normalized(points);
    if(outline&&holes.length===1&&coords.length===2){
      const edge=normalized(outline);
      if(!fitsOpening(edge,cut)){
        const [x,y]=project(coords[0]);
        let fitted=false;
        for(let percent=98;percent>=80;percent-=2){
          const ratio=percent/100;
          const trial=normalized(points.map(([a,b])=>[x+(a-x)*ratio,y+(b-y)*ratio]));
          if(!fitsOpening(edge,trial))continue;
          cut=trial;
          amend('Hueco reducido al '+percent+' % para dejar margen en el contorno');
          fitted=true;
          break;
        }
        if(!fitted)fail('El hueco se sale del contorno. Reduce sus medidas o cambia su centro.');
      }
    }
    return cut;
  });
  const joined=rectangular&&cuts.length>1&&combinedCuts(cuts);
  if(joined)amend('Cortes rectangulares solapados unidos · '+cuts.length+' → '+joined.length);
  return (joined||cuts).map(cut=>'hole('+cut.flat().join(',')+')');
}

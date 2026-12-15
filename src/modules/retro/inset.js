// A single embossed panel on the local +Z face. All dimensions and UVs
// scale with the front of the solid. No asset lookup or string matching.
import { Euler, Vector3 } from 'three';
import { hex, mix, rgb } from './world-colors.js';

export function facePlate(k,spec,[w,h,d],rotation){
  const round=['port','dial'].includes(spec.panel);
  const a=round?Math.min(w,h)*.424:w*.449,b=round?a:h*.446;
  const relief=Math.min(w*.054,h*.054,d*.18);
  const n=round?(k.map.era==='ps1'?12:20):4;
  const euler=new Euler(...rotation);
  const vertices=[],faces=[],uvs=[];
  const vec=(x,y,z)=>new Vector3(a*x,b*y,d*.5+relief*z).applyEuler(euler).toArray();
  const rings=[[1,-.04],[1,.54],[.91,1],[.77,1],[.702,.56]];
  for(const [j,[radius,z]] of rings.entries())for(let i=0;i<n;i++){
    const angle=(i/n+(round?0:.125))*Math.PI*2;
    const x=Math.cos(angle)*radius*(round?1:Math.SQRT2);
    const y=Math.sin(angle)*radius*(round?1:Math.SQRT2);
    vertices.push(vec(x,y,z));uvs.push([.5+x*.49,.5+y*.49]);
    if(j){
      const p=n*j+i,q=n*j+(i+1)%n;
      faces.push([p-n,q-n,q],[p-n,q,p]);
    }
  }
  const center=vertices.push(vec(0,0,.56))-1;
  uvs.push([.5,.5]);
  for(let i=0;i<n;i++){
    const a=(rings.length-1)*n+i,b=(rings.length-1)*n+(i+1)%n;
    faces.push([center,a,b]);
  }
  k.custom('Panel',[0,0,0],{vertices,faces,uvs},spec.trim??'#abc5c9','inset:'+spec.panel);
}

export function paintInset(ctx,panel,color){
  const {width:w,height:h}=ctx.canvas;
  const gold='#efbf68',tint=rgb(color);
  const steel=hex(mix(tint,[219,226,223],.63));
  const ink=hex(mix(tint,[16,20,37],.91));
  const plate=hex(mix(tint,[69,84,108],.69));
  ctx.save();ctx.scale(w/128,h/128);
  const rect=(x,y,w,h,t)=>{ctx.fillStyle=t;ctx.fillRect(x,y,w,h);};
  const circle=(x,y,r,t)=>{
    ctx.fillStyle=t;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
  };
  const border=ctx.createLinearGradient(0,2,43,122);
  for(const [pos,c] of [[0,steel],[.28,color],[.44,'#4c5568'],[.47,steel],[.94,plate],[1,ink]])
    border.addColorStop(pos,c);
  rect(0,0,128,128,border);
  if(panel==='port'||panel==='dial'){
    const dial=panel==='dial';
    circle(64,64,56,ink);circle(64,64,54,border);circle(64,64,48,plate);
    circle(64,64,45,ink);circle(64,64,43,dial?'#ede3c2':'#243952');
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      const x=64+50*Math.cos(a),y=64+50*Math.sin(a);
      circle(x,y,2,ink);circle(x-.5,y-.5,1.1,steel);
    }
    if(dial){
      ctx.save();ctx.translate(64,64);
      for(let i=0;i<32;i++){
        rect(-.9,27,1.8,i%4?7:13,i===0?'#ab3436':ink);ctx.rotate(Math.PI/16);
      }
      ctx.rotate(.67);rect(-2,-30,4,43,'#ce4533');ctx.restore();circle(64,64,6,ink);
    }else{
      const glass=ctx.createLinearGradient(43,26,75,97);
      glass.addColorStop(0,hex(mix(tint,[119,176,207],.65)));
      glass.addColorStop(.51,'#293348');glass.addColorStop(1,'#11192b');
      circle(64,64,39,glass);
      ctx.beginPath();ctx.arc(64,64,36,0,2*Math.PI);ctx.clip();
      ctx.translate(64,64);ctx.rotate(-.43);
      for(const [x,w] of [[-25,10],[-11,3],[20,5]])rect(x,-42,w,84,'#cfffff66');
      rect(-44,15,88,7,'#98eaff32');
    }
  }else{
    rect(13,13,102,102,plate);rect(17,17,94,94,ink);
    if(panel==='vent'){
      for(let j=0;j<8;j++){
        rect(21,21+j*11,86,6,plate);rect(21,21+j*11,86,2,steel);
      }
    }else if(panel==='arch'){
      circle(64,56,39,color);
      rect(25,55,78,56,color);circle(64,56,32,ink);
      rect(32,55,64,56,ink);rect(32,93,64,4,gold);
      rect(62,24,4,87,plate);circle(55,74,3,gold);circle(73,74,3,gold);
    }else if(panel==='grid'){
      for(let y=21;y<=92;y+=18)for(let x=21;x<98;x+=22){
        rect(x,y,18,14,(x+y)%3?color:plate);rect(x,y,18,3,steel);
      }
    }else{
      rect(22,22,84,43,'#174856');
      for(let j=0;j<46;j++){
        const y=43+Math.sin(j*.5)*7+Math.sin(j*.25)*8;
        rect(24+j*1.72,y,2,3,'#77f1c2');
      }
      for(let i=0;i<6;i++)rect(23+i*14,71,10,6,i<2?'#ff785f':gold);
      for(let i=0;i<4;i++){circle(32+i*21,94,9,plate);circle(31+i*21,93,6,steel);}
    }
    for(const x of [8,119])for(const y of [8,119])circle(x,y,2,ink);
  }
  ctx.restore();
}

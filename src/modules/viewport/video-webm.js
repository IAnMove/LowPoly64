// VP8, keyframe cues and an optional Opus track. The browser does the actual
// encoding. Packet times, cluster offsets and the duration are media times,
// independent of how long it took the GPU to render the frames.
const bytes=(...values)=>new Uint8Array(values);
function integer(value){
  if(!Number.isSafeInteger(value)||value<0)throw RangeError('WebM');
  const octets=[];
  do{ octets.unshift(value%256); value=Math.floor(value/256); }while(value);
  return new Uint8Array(octets);
}
function size(value){
  for(let n=1;n<=5;n++){
    const marker=2**(7*n);
    if(value<marker-1)return integer(marker+value);
  }
  throw RangeError('Vídeo demasiado grande.');
}
function float64(value){
  const out=new Uint8Array(8);
  new DataView(out.buffer).setFloat64(0,value);
  return out;
}
function tag(id,...contents){
  const body=new Blob(contents.map(v=>typeof v==='number'?integer(v):v));
  return new Blob([integer(id),size(body.size),body]);
}

export function webmTrack({width,height,frames,fps,audio}){
  const header=tag(0x1a45dfa3,tag(0x4286,1),tag(0x42f7,1),tag(0x42f2,4),tag(0x42f3,8),
    tag(0x4282,'webm'),tag(0x4287,4),tag(0x4285,2));
  const info=tag(0x1549a966,tag(0x2ad7b1,1000000),tag(0x4489,float64(frames*1000/fps)),
    tag(0x4d80,'Retrovisor'),tag(0x5741,'Retrovisor'));
  const dimensions=tag(0xe0,tag(0xb0,width),tag(0xba,height));
  const voice=audio?tag(0xae,tag(0xd7,2),tag(0x73c5,2),tag(0x83,2),tag(0x9c,0),tag(0x86,'A_OPUS'),
    tag(0x63a2,audio.header),tag(0x56aa,audio.delay),tag(0x56bb,80000000),
    tag(0xe1,tag(0xb5,float64(audio.sampleRate)),tag(0x9f,1))):'';
  const tracks=tag(0x1654ae6b,tag(0xae,tag(0xd7,1),tag(0x73c5,1),tag(0x83,1),
    tag(0x9c,0),tag(0x86,'V_VP8'),tag(0x23e383,Math.round(1e9/fps)),dimensions),voice);
  let timestamp=-1,count=0,base=0;
  let blocks=[],soundIndex=0;
  function interleave(until){
    if(!audio)return;
    const packets=audio.packets;
    while(soundIndex<packets.length&&packets[soundIndex].time<until){
      const {time,data}=packets[soundIndex++];
      const delta=time-base;
      if(delta<0||delta>32767)throw RangeError('Desfase en el audio.');
      blocks.push(tag(0xa3,bytes(0x82,delta>>8,delta&255,0x80),data));
    }
  }
  const clusters=[],cues=[];
  let offset=info.size+tracks.size;
  function flush(){
    if(!blocks.length)return;
    const cluster=tag(0x1f43b675,tag(0xe7,base),...blocks);
    clusters.push(cluster);
    cues.push(tag(0xbb,tag(0xb3,base),tag(0xb7,tag(0xf7,1),tag(0xf1,offset))));
    offset+=cluster.size;
    blocks=[];
  }
  return {
    add(chunk){
      const key=chunk.type==='key',time=Math.round(chunk.timestamp/1000);
      if(!Number.isFinite(time)||time<=timestamp||(!count&&!key))throw Error('Secuencia de vídeo no válida.');
      interleave(time);
      if(key){flush();base=time;}
      const relative=time-base;
      if(relative>32767)throw RangeError('Falta un fotograma clave.');
      const data=new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      blocks.push(tag(0xa3,bytes(0x81,relative>>8,relative&255,key?0x80:0),data));
      count++;timestamp=time;
    },
    finish(){
      if(!count||count!==frames)throw Error('El codificador no completó la toma.');
      interleave(frames*1000/fps);
      flush();
      const segment=tag(0x18538067,info,tracks,...clusters,tag(0x1c53bb6b,...cues));
      return new Blob([header,segment],{type:'video/webm'});
    },
  };
}

export const frameConfig=({width,height,fps})=>({
  codec:'vp8',width,height,framerate:fps,bitrate:5200000,latencyMode:'quality',
});
export async function videoSupported(options){
  if(!globalThis.VideoEncoder||!globalThis.VideoFrame)return false;
  try{return (await VideoEncoder.isConfigSupported(frameConfig(options))).supported;}
  catch{return false;}
}

// Queue only a few uncompressed frames. On a slow encoder, yield so the
// user can keep scrolling, cancel the render or replace the active scene.
export async function encodeVideo(options,draw,progress,signal){
  const {fps,frames}=options;
  const muxer=webmTrack(options);
  let failure;
  const encoder=new VideoEncoder({
    output(chunk){try{muxer.add(chunk);}catch(error){failure=error;}},
    error(error){failure=error;},
  });
  const check=()=>{
    signal.throwIfAborted();
    if(failure)throw failure;
  };
  const time=i=>Math.round(1e6*i/fps);
  try{
    encoder.configure(frameConfig(options));
    for(let i=0;i<frames;i++){
      check();
      while(encoder.encodeQueueSize>3){
        await new Promise(resolve=>setTimeout(resolve,12));
        check();
      }
      const frame=draw(i/frames,{timestamp:time(i),duration:time(i+1)-time(i)});
      try{encoder.encode(frame,{keyFrame:i%fps===0});}
      finally{frame.close();}
      if(i%3===0){
        progress(i+1,frames);
        await new Promise(resolve=>requestAnimationFrame(resolve));
      }
    }
    await encoder.flush();
    check();
    return muxer.finish();
  }finally{if(encoder.state!=='closed')encoder.close();}
}

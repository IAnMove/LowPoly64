// The recording stays in memory. All times entering the muxer are media
// times in milliseconds, relative to the first encoded packet.
export const sampleRate=48000;
const config={codec:'opus',sampleRate,numberOfChannels:1,bitrate:72000};

export async function voiceSupported(){
  if(!globalThis.AudioEncoder||!globalThis.AudioData||
     !globalThis.OfflineAudioContext||!globalThis.AudioContext)return false;
  try{return (await AudioEncoder.isConfigSupported(config)).supported;}
  catch{return false;}
}

function opusHeader(description){
  const supplied=description&&new Uint8Array(description);
  if(supplied?.length>=19&&new TextDecoder().decode(supplied.slice(0,8))==='OpusHead')return supplied;
  const header=new Uint8Array(19),view=new DataView(header.buffer);
  header.set(new TextEncoder().encode('OpusHead'));
  header.set([1,1],8);
  view.setUint16(10,312,true);
  view.setUint32(12,sampleRate,true);
  return header;
}

export async function encodeVoice(samples,signal){
  if(!samples)return undefined;
  const packets=[];
  let header,first,failure;
  const encoder=new AudioEncoder({
    output(chunk,metadata){
      first??=chunk.timestamp;
      header??=opusHeader(metadata?.decoderConfig?.description);
      const data=new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      packets.push({data,time:Math.round((chunk.timestamp-first)/1000)});
    },
    error(error){failure=error;},
  });
  const check=()=>{
    signal.throwIfAborted();
    if(failure)throw failure;
  };
  try{
    encoder.configure(config);
    for(let i=0;i<samples.length;i+=4800){
      check();
      const data=samples.subarray(i,i+4800);
      const frame=new AudioData({format:'f32',sampleRate,numberOfChannels:1,
        numberOfFrames:data.length,timestamp:Math.round(i*1e6/sampleRate),data});
      try{encoder.encode(frame);}finally{frame.close();}
      while(encoder.encodeQueueSize>8){
        await new Promise(resolve=>setTimeout(resolve,8));
        check();
      }
    }
    await encoder.flush();
    check();
    if(!header||!packets.length)throw Error('Faltan datos de sonido.');
    const skipped=new DataView(header.buffer,header.byteOffset,header.byteLength).getUint16(10,true);
    return {header,packets,sampleRate,delay:Math.round(skipped*1e9/sampleRate)};
  }finally{if(encoder.state!=='closed')encoder.close();}
}

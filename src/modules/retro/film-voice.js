import { analyzeSpeechAudio, sampleSpeechFrame } from '../character-studio/speech/speech-core.js';
import { sampleRate } from '../viewport/video-audio.js';

export async function readVoice(file){
  if(!file.size||file.size>6*1024*1024)throw Error('Elige un audio de hasta 6 MB.');
  let buffer;
  try{
    const context=new OfflineAudioContext(1,1,sampleRate);
    buffer=await context.decodeAudioData(await file.arrayBuffer());
  }catch{throw Error('No se pudo leer la grabación. Prueba con un archivo WAV.');}
  if(buffer.duration>9)throw Error('Cada intervención admite hasta 9 segundos.');
  const samples=new Float32Array(buffer.length);
  for(let ch=0;ch<buffer.numberOfChannels;ch++){
    const data=buffer.getChannelData(ch);
    for(let i=0;i<samples.length;i++)samples[i]+=data[i]/buffer.numberOfChannels;
  }
  return {samples,track:analyzeSpeechAudio(samples,sampleRate,{fps:24})};
}

// Do not attach private audio or voice tracks to the plan, glTF or scene.
// Only the preview and the chosen movie use the audio-driven mouth keys.
export function voiceTake(actor,voices){
  const original=actor.userData.animationClips[0];
  if(!voices.some(Boolean))return {clip:original};
  const clip=original.clone();
  const half=clip.duration/2;
  const samples=new Float32Array(Math.round(clip.duration*sampleRate));
  for(const [index,voice] of voices.entries()){
    if(!voice)continue;
    const start=index*half;
    if(voice.samples.length>Math.floor(half*sampleRate))throw Error('Amplía la duración del diálogo para que quepa el audio.');
    samples.set(voice.samples,Math.round(start*sampleRate));
    const speaker=actor.children[index];
    for(const channel of clip.tracks){
      if(!channel.name.endsWith('.scale'))continue;
      const mouth=speaker.getObjectByProperty('uuid',channel.name.split('.')[0]);
      if(!mouth?.name.startsWith('Habla'))continue;
      for(const [i,t] of channel.times.entries()){
        const local=t-start;
        const open=local>0&&local<voice.track.duration?sampleSpeechFrame(voice.track,local).open:0;
        channel.values[3*i+1]=.035+open;
      }
    }
  }
  return {samples,clip};
}

export function previewSound(samples){
  if(!samples)return;
  const context=new AudioContext();
  try{
    const buffer=context.createBuffer(1,samples.length,sampleRate);
    buffer.copyToChannel(samples,0);
    const player=context.createBufferSource();
    player.buffer=buffer;
    player.loop=true;
    player.connect(context.destination);
    player.start();
    return ()=>{player.stop();void context.close();};
  }catch(error){void context.close();throw error;}
}

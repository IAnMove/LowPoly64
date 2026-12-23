// A recorded voice as the opening of a mouth, thirty values a second from 0 to 1.
export const MOUTH_RATE = 30;
export const VOICE_LIMIT = { count: 12, seconds: 180 };

export function mouthOf(audio) {
  const { length, sampleRate, numberOfChannels, duration } = audio, sound = new Float32Array(length);
  const count = Math.max(1, Math.ceil(duration * MOUTH_RATE)), step = sampleRate / MOUTH_RATE;
  for (let c = 0; c < numberOfChannels; c++) {
    const channel = audio.getChannelData(c);
    for (let i = 0; i < length; i++) sound[i] += channel[i] / numberOfChannels;
  }
  // Only the band of the voice, about 150 to 3500 Hz: knocks and hisses do not open the mouth.
  const slow = Math.exp(-2 * Math.PI * 150 / sampleRate), quick = 1 - Math.exp(-2 * Math.PI * 3500 / sampleRate);
  let floor = 0, voice = 0;
  for (let i = 0; i < length; i++) {
    floor = floor * slow + sound[i] * (1 - slow);
    voice += (sound[i] - floor - voice) * quick;
    sound[i] = voice;
  }
  const loud = new Float32Array(count), mouth = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    const from = Math.max(0, Math.floor((k - 0.35) * step)), to = Math.min(length, Math.ceil((k + 1.1) * step));
    let sum = 0;
    for (let i = from; i < to; i++) sum += sound[i] * sound[i];
    loud[k] = Math.sqrt(sum / Math.max(1, to - from));
  }
  const sorted = [...loud].sort((a, b) => a - b), noise = sorted[Math.floor(count * 0.1)], high = sorted[Math.floor(count * 0.95)];
  if (high < 1e-4) return mouth;
  const quiet = Math.max(high * 0.07, Math.min(noise * 1.6, high * 0.3));
  // The mouth of a puppet closes between syllables: every moment is compared with what surrounds it.
  for (let k = 0; k < count; k++) {
    let peak = 0;
    for (let j = Math.max(0, k - 6); j <= Math.min(count - 1, k + 6); j++) peak = Math.max(peak, loud[j]);
    const open = Math.max(0, (loud[k] - quiet) / (high - quiet)), ratio = peak > quiet ? loud[k] / peak : 0;
    mouth[k] = Math.min(1, open ** 0.55) * Math.max(0, Math.min(1, (ratio - 0.3) / 0.55));
  }
  return mouth;
}

export const openAudio = bytes => new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes);

/** A name for the clip that no other clip has. */
export function voiceName(file, taken) {
  const base = file.replace(/\.[^.]+$/, '').trim().slice(0, 40) || 'Voz';
  let name = base;
  for (let i = 2; taken.includes(name); i++) name = base + ' ' + i;
  return name;
}

const isMouth = list => Array.isArray(list) && list.length > 0 && list.length <= VOICE_LIMIT.seconds * MOUTH_RATE && list.every(v => Number.isFinite(v) && v >= 0 && v <= 1);
export const validVoices = voices => Array.isArray(voices) && voices.length <= VOICE_LIMIT.count && voices.every(v => typeof v?.name === 'string' && v.name.length <= 60 && isMouth(v.mouth));

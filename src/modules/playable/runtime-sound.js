/* Every sound is made here from noise and simple waves. No file is loaded. */
/* exported playableSound */
const playableSound = () => {
  let audio, master, noise, muted = false;
  const start = (warm) => {
    if (audio) { audio.resume(); return; }
    const Context = window.AudioContext ?? window.webkitAudioContext; if (!Context) return;
    audio = new Context(); master = audio.createGain(); master.gain.value = muted ? 0 : .5; master.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate); const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // Quiet air, always there. A fire or a lamp adds its crackle.
    const air = audio.createBufferSource(), low = audio.createBiquadFilter(), level = audio.createGain(), slow = audio.createOscillator(), depth = audio.createGain();
    air.buffer = noise; air.loop = true; low.type = 'lowpass'; low.frequency.value = 320; level.gain.value = .05; slow.frequency.value = .09; depth.gain.value = .025;
    air.connect(low).connect(level).connect(master); slow.connect(depth).connect(level.gain); air.start(); slow.start();
    if (warm) setInterval(() => { if (Math.random() < .5) hiss(2600 + Math.random() * 2400, .012 + Math.random() * .02, .05 + Math.random() * .1); }, 170);
  };
  const hiss = (frequency, length, volume, end = frequency) => {
    if (!audio || muted) return;
    const t = audio.currentTime, source = audio.createBufferSource(), band = audio.createBiquadFilter(), gain = audio.createGain();
    source.buffer = noise; band.type = 'bandpass'; band.Q.value = .9; band.frequency.setValueAtTime(frequency, t); band.frequency.exponentialRampToValueAtTime(end, t + length);
    gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(1e-4, t + length);
    source.connect(band).connect(gain).connect(master); source.start(t, Math.random()); source.stop(t + length);
  };
  const tone = (frequency, length, volume, type = 'triangle') => {
    if (!audio || muted) return;
    const t = audio.currentTime, wave = audio.createOscillator(), gain = audio.createGain();
    wave.type = type; wave.frequency.setValueAtTime(frequency, t); wave.frequency.exponentialRampToValueAtTime(frequency * .86, t + length);
    gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(1e-4, t + length); wave.connect(gain).connect(master); wave.start(t); wave.stop(t + length);
  };
  return {
    start, foot: (hard) => hiss(hard ? 420 : 300, hard ? .09 : .07, hard ? .5 : .3, 140), whoosh: () => hiss(500, .22, .35, 1900),
    // Each neighbour speaks in short notes around a pitch of their own.
    voice: (pitch) => tone(pitch * (1 + Math.random() * .25), .07, .16, 'square'), page: () => tone(660, .06, .12),
    mute() { muted = !muted; if (audio) master.gain.value = muted ? 0 : .5; return muted; },
  };
};

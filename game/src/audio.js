// Synthesised audio for GatotKaca Air Rally: a WebAudio engine hum, wind rush
// and soft chimes. Nothing is recorded and nothing loads — every sound is an
// oscillator. Audio stays muted until the pilot's first input, per browser rules.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, windFilter = null, started = false;

  function ensureStarted() {
    if (started) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass'; engineFilter.frequency.value = 320;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      const windBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = windBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const wind = ctx.createBufferSource();
      wind.buffer = windBuffer; wind.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass'; windFilter.frequency.value = 500;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      wind.connect(windFilter).connect(windGain).connect(ctx.destination);
      wind.start();
      started = true;
    } catch { ctx = null; }
  }

  function updateAudio(state) {
    if (!started || !ctx) return;
    const t = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(48 + state.throttle * 68 + state.speed * 0.22, t, 0.08);
    engineGain.gain.setTargetAtTime(state.crashed ? 0 : 0.018 + state.throttle * 0.05, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.09, state.speed * 0.0011), t, 0.15);
    windFilter.frequency.setTargetAtTime(320 + state.speed * 9, t, 0.15);
  }

  function playChime(kind) {
    if (!started || !ctx) return;
    const notes = kind === 'success' ? [660, 880, 990] : kind === 'ring' ? [880, 1174] : [392, 330];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      const at = ctx.currentTime + i * 0.09;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.07, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.34);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at); osc.stop(at + 0.4);
    });
  }

  return { ensureStarted, updateAudio, playChime, get started() { return started; } };
}

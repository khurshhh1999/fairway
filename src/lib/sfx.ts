// Tiny synthesized sound effects (no audio files): card snap, flip, shuffle, chime.
let ctx: AudioContext | null = null;
let enabled = true;
export const setSoundEnabled = (v: boolean) => { enabled = v; };

function ac() {
  if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noiseBurst(duration: number, freq: number, gain: number, q = 1.2) {
  const a = ac();
  const len = Math.floor(a.sampleRate * duration);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

function tone(freq: number, start: number, dur: number, gain = 0.08) {
  const a = ac();
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, a.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, a.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.05);
}

export const sfx = {
  snap() { if (enabled) try { noiseBurst(0.07, 2400, 0.5); } catch { /* ignore */ } },
  flip() { if (enabled) try { noiseBurst(0.12, 1500, 0.35, 0.8); } catch { /* ignore */ } },
  shuffle() {
    if (!enabled) return;
    try { for (let i = 0; i < 7; i++) setTimeout(() => noiseBurst(0.05, 1800 + Math.random() * 900, 0.25), i * 45); } catch { /* ignore */ }
  },
  chime() { if (enabled) try { tone(659, 0, 0.4); tone(988, 0.09, 0.5); } catch { /* ignore */ } },
  win() { if (enabled) try { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.6, 0.07)); } catch { /* ignore */ } },
};

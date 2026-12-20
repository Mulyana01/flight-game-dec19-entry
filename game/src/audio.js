// Tiny WebAudio synth: engine hum tied to throttle, a two-note chime per
// ring, a soft thud for a crash. No audio files, nothing fetched. The
// context only starts after the first key or click, per browser rules.

let ctx = null;
let engine = null;
let muted = false;

export function ensureAudio() {
  if (ctx || typeof AudioContext === 'undefined') return;
  ctx = new AudioContext();
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  const sub = ctx.createOscillator();
  sub.type = 'triangle';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  osc.connect(filter); sub.connect(filter);
  filter.connect(gain); gain.connect(ctx.destination);
  osc.start(); sub.start();
  engine = { osc, sub, filter, gain };
}

export function engineSound(throttle, speed, flying) {
  if (!ctx || !engine) return;
  const t = ctx.currentTime;
  const base = 52 + throttle * 88 + speed * 0.22;
  engine.osc.frequency.setTargetAtTime(base, t, 0.08);
  engine.sub.frequency.setTargetAtTime(base / 2, t, 0.08);
  engine.filter.frequency.setTargetAtTime(320 + throttle * 760, t, 0.1);
  engine.gain.gain.setTargetAtTime(muted || !flying ? 0 : 0.028 + throttle * 0.035, t, 0.12);
}

function tone(freq, at, dur, type = 'sine', vol = 0.12) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(vol, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain); gain.connect(ctx.destination);
  osc.start(at); osc.stop(at + dur + 0.05);
}

export function ringChime(centre) {
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(880, t, 0.22);
  tone(centre ? 1568 : 1318, t + 0.09, 0.34);
}

export function finishFanfare() {
  if (!ctx) return;
  const t = ctx.currentTime;
  [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.14, 0.5, 'triangle', 0.14));
}

export function crashThud() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * 0.45);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 300;
  const gain = ctx.createGain();
  gain.gain.value = 0.3;
  src.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
  src.start(t);
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

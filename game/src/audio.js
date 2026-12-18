// SPDX-License-Identifier: MIT
// audio.js — every sound is synthesized with WebAudio: card snaps, reef
// clashes, a win flourish. No audio files, nothing loaded.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, type = 'sine', gain = 0.12) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t = ac.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(gain, t + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noiseBurst(start, dur, gain = 0.08, freq = 1800) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t = ac.currentTime + start;
  const buffer = ac.createBuffer(1, Math.max(1, ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t);
}

export const sounds = {
  select() { tone(660, 0, 0.08, 'triangle', 0.05); },
  play() { noiseBurst(0, 0.14, 0.1, 2400); tone(320, 0.02, 0.14, 'triangle', 0.09); tone(480, 0.07, 0.16, 'triangle', 0.07); },
  foePlay() { noiseBurst(0, 0.14, 0.08, 1400); tone(220, 0.02, 0.16, 'triangle', 0.08); },
  scorch() { noiseBurst(0, 0.25, 0.12, 900); tone(140, 0, 0.25, 'sawtooth', 0.05); },
  heal() { tone(523, 0, 0.2, 'sine', 0.07); tone(784, 0.1, 0.28, 'sine', 0.07); },
  draw() { noiseBurst(0, 0.1, 0.06, 3200); },
  clash() { tone(90, 0, 0.35, 'sine', 0.2); noiseBurst(0, 0.2, 0.14, 500); },
  tie() { tone(392, 0, 0.18, 'triangle', 0.07); tone(392, 0.16, 0.18, 'triangle', 0.07); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.13, 0.5, 'triangle', 0.11)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.18, 0.55, 'triangle', 0.1)); },
  turn() { tone(880, 0, 0.1, 'sine', 0.05); },
};

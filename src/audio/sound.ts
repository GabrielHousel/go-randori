declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

interface Synth {
  ctx: AudioContext;
  out: GainNode;
  noise: AudioBuffer;
}

const MASTER_VOLUME = 0.85;
const CAPTURE_DELAY = 0.09;
const NOISE_SECONDS = 0.075;

let enabled = true;
let synth: Synth | null = null;

export function setSoundEnabled(v: boolean): void {
  enabled = v;
  if (v) getSynth();
}

function getSynth(): Synth | null {
  if (!synth) {
    const AC = window.AudioContext ?? window.webkitAudioContext;

    if (!AC) return null;
    const ctx = new AC();
    const out = ctx.createGain();
    out.gain.value = MASTER_VOLUME;
    out.connect(ctx.destination);
    synth = { ctx, out, noise: makeNoise(ctx) };
  }
  if (synth.ctx.state === 'suspended') synth.ctx.resume().catch(() => {});
  return synth;
}

// White noise from a tiny fixed-seed generator instead of Math.random(), so
// the burst is the exact same samples every time

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 4294967296) * 2 - 1;
  }
  return buffer;
}

interface Tone {
  type: OscillatorType;
  freq: number;
  freqEnd?: number;
  glideTime?: number;
  volume: number;
  attack?: number;
  length: number;
}

function playTone(s: Synth, when: number, t: Tone): void {
  const osc = s.ctx.createOscillator();
  osc.type = t.type;
  osc.frequency.setValueAtTime(t.freq, when);
  if (t.freqEnd)
    osc.frequency.exponentialRampToValueAtTime(t.freqEnd, when + (t.glideTime ?? t.length));

  const gain = s.ctx.createGain();
  if (t.attack) {
    gain.gain.setValueAtTime(0.001, when);
    gain.gain.linearRampToValueAtTime(t.volume, when + t.attack);
  } else {
    gain.gain.setValueAtTime(t.volume, when);
  }
  gain.gain.exponentialRampToValueAtTime(0.001, when + t.length);

  osc.connect(gain).connect(s.out);
  osc.start(when);
  osc.stop(when + t.length + 0.02);

  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
}

function click(s: Synth, when: number, pitch: number, volume: number): void {
  const src = s.ctx.createBufferSource();
  src.buffer = s.noise;

  const filter = s.ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1400 * pitch, when);
  filter.Q.setValueAtTime(2.2, when);

  const gain = s.ctx.createGain();
  gain.gain.setValueAtTime(0.001, when);
  gain.gain.linearRampToValueAtTime(volume, when + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.001, when + NOISE_SECONDS);

  src.connect(filter).connect(gain).connect(s.out);
  src.start(when);
  src.stop(when + NOISE_SECONDS + 0.01);
  src.onended = () => {
    src.disconnect();
    filter.disconnect();
    gain.disconnect();
  };

  playTone(s, when, {
    type: 'triangle',
    freq: 280 * pitch,
    freqEnd: 120 * pitch,
    glideTime: 0.05,
    volume: volume * 0.6,
    attack: 0.002,
    length: 0.07,
  });
}

export function playStoneClick(pitch = 1, volume = 0.45): void {
  if (!enabled) return;
  const s = getSynth();
  if (s) click(s, s.ctx.currentTime + 0.025, pitch, volume);
}

export function playCaptureSound(count: number): void {
  if (!enabled || count <= 0) return;
  const s = getSynth();
  if (!s) return;
  const start = s.ctx.currentTime + CAPTURE_DELAY;
  for (let i = 0; i < Math.min(count, 5); i++) {
    click(s, start + i * 0.055, 1.15 + i * 0.05, 0.28);
  }
}

export function playPassSound(): void {
  if (!enabled) return;
  const s = getSynth();
  if (s)
    playTone(s, s.ctx.currentTime, {
      type: 'sine',
      freq: 440,
      freqEnd: 330,
      glideTime: 0.18,
      volume: 0.15,
      attack: 0.02,
      length: 0.22,
    });
}

export function playIllegalSound(): void {
  if (!enabled) return;
  const s = getSynth();
  if (s) playTone(s, s.ctx.currentTime, { type: 'square', freq: 120, volume: 0.08, length: 0.12 });
}

export function playChime(): void {
  if (!enabled) return;
  const s = getSynth();
  if (!s) return;
  const now = s.ctx.currentTime;
  playTone(s, now, { type: 'sine', freq: 523.25, volume: 0.18, attack: 0.02, length: 0.35 });
  playTone(s, now + 0.12, { type: 'sine', freq: 659.25, volume: 0.18, attack: 0.02, length: 0.35 });
}

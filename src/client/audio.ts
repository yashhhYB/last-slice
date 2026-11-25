// All sound is synthesized: no audio files to load.

let ctx: AudioContext | null = null;
let muted = false;

try {
  muted = localStorage.getItem('fs-muted') === '1';
} catch {
  // Storage can be blocked; sound just starts on.
}

export const isMuted = (): boolean => muted;

export const setMuted = (value: boolean): void => {
  muted = value;
  try {
    localStorage.setItem('fs-muted', value ? '1' : '0');
  } catch {
    // Not remembered, still applied.
  }
};

/** Call from a touch/click handler: browsers only start audio after a gesture. */
export const unlockAudio = (): void => {
  if (muted) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
};

const audio = (): AudioContext | null => {
  if (muted) return null;
  unlockAudio();
  return ctx;
};

const tone = (
  ac: AudioContext,
  type: OscillatorType,
  from: number,
  to: number,
  start: number,
  length: number,
  volume: number
): void => {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const t = ac.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
};

const vibrate = (ms: number): void => {
  try {
    // Browsers block (and log) vibration before the first touch, e.g. during the guest intro.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    navigator.vibrate?.(ms);
  } catch {
    // No haptics here.
  }
};

export const sfx = {
  /** Knife through syrupy cake, then a tap on the tray. */
  slice(): void {
    vibrate(12);
    const ac = audio();
    if (!ac) return;
    const length = 0.2;
    const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * length), ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ac.createBufferSource();
    noise.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    const t = ac.currentTime;
    filter.frequency.setValueAtTime(3600, t);
    filter.frequency.exponentialRampToValueAtTime(800, t + length);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    noise.connect(filter).connect(gain).connect(ac.destination);
    noise.start(t);
    tone(ac, 'sine', 2100, 1200, 0, 0.09, 0.08);
    tone(ac, 'sine', 190, 70, 0.1, 0.1, 0.4);
  },
  /** No cuts left. */
  thud(): void {
    vibrate(30);
    const ac = audio();
    if (ac) tone(ac, 'sine', 130, 55, 0, 0.16, 0.45);
  },
  undo(): void {
    const ac = audio();
    if (ac) tone(ac, 'triangle', 520, 250, 0, 0.13, 0.22);
  },
  /** A share label popping up; pitch rises with each one. */
  pop(index: number): void {
    vibrate(6);
    const ac = audio();
    if (!ac) return;
    const f = 440 * Math.pow(2, (index * 2) / 12);
    tone(ac, 'triangle', f, f * 1.5, 0, 0.1, 0.25);
  },
  serve(): void {
    const ac = audio();
    if (!ac) return;
    tone(ac, 'sine', 1560, 1560, 0, 0.5, 0.2);
    tone(ac, 'sine', 3120, 3120, 0, 0.3, 0.07);
  },
  /** Every plate has a piece: a bright two-note "ready". */
  ready(): void {
    vibrate(15);
    const ac = audio();
    if (!ac) return;
    tone(ac, 'triangle', 880, 880, 0, 0.12, 0.2);
    tone(ac, 'triangle', 1320, 1320, 0.1, 0.22, 0.2);
  },
  /** Something is not allowed yet (crumb, too many pieces, serve too early). */
  warn(): void {
    vibrate(20);
    const ac = audio();
    if (!ac) return;
    tone(ac, 'square', 220, 180, 0, 0.09, 0.08);
    tone(ac, 'square', 180, 150, 0.1, 0.12, 0.08);
  },
  /** A light tap for buttons and cards. */
  tap(): void {
    const ac = audio();
    if (ac) tone(ac, 'sine', 900, 700, 0, 0.05, 0.12);
  },
  /** A guest's little voice: each one has their own pitch. */
  voice(index: number): void {
    vibrate(6);
    const ac = audio();
    if (!ac) return;
    const f = [330, 494, 392, 587, 440][index % 5] ?? 440;
    tone(ac, 'triangle', f, f * 1.25, 0, 0.09, 0.22);
    tone(ac, 'triangle', f * 1.25, f * 0.95, 0.09, 0.12, 0.2);
  },
  /** Soft tick while the score counts up. */
  tick(): void {
    const ac = audio();
    if (ac) tone(ac, 'square', 1800, 1700, 0, 0.025, 0.03);
  },
  /** A new personal best for today. */
  best(): void {
    vibrate(25);
    const ac = audio();
    if (!ac) return;
    [784, 988, 1175, 1568].forEach((f, i) => tone(ac, 'triangle', f, f, i * 0.07, 0.3, 0.22));
  },
  /** A fresh cake lands on the table. */
  whoosh(): void {
    const ac = audio();
    if (ac) tone(ac, 'sine', 220, 520, 0, 0.22, 0.25);
  },
  fanfare(score: number): void {
    const ac = audio();
    if (!ac) return;
    const notes = score >= 95 ? [523, 659, 784, 1047] : score >= 80 ? [523, 659, 784] : [392, 370];
    notes.forEach((f, i) => tone(ac, 'triangle', f, f, i * 0.11, 0.22, 0.25));
  },
};

// Tiny synthesized sound effects (Web Audio) – no audio files, works offline.
let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean): void {
  enabled = v;
}

/** Must be called from a user gesture (iOS) before sounds can play. */
export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, at: number, dur: number, type: OscillatorType = 'sine', vol = 0.12): void {
  if (!ctx) return;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function play(fn: () => void): void {
  if (!enabled || !ctx) return;
  fn();
}

export const sfx = {
  /** Pitch climbs slightly with the combo. */
  correct(combo: number) {
    play(() => {
      const f = 660 * Math.pow(2, Math.min(combo, 30) / 60);
      tone(f, 0, 0.09, 'triangle', 0.1);
    });
  },
  wrong() {
    play(() => {
      tone(180, 0, 0.16, 'square', 0.06);
      tone(130, 0.06, 0.2, 'square', 0.05);
    });
  },
  /** Countdown beep; higher tone when the clock starts. */
  countdown(go: boolean) {
    play(() => tone(go ? 988 : 523, 0, go ? 0.18 : 0.1, 'sine', 0.1));
  },
  milestone() {
    play(() => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.05, 0.12, 'triangle', 0.08)));
  },
  finish() {
    play(() => [784, 659, 523].forEach((f, i) => tone(f, i * 0.11, 0.2, 'sine', 0.1)));
  },
  record() {
    play(() => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.08, 0.22, 'triangle', 0.09)));
  },
};

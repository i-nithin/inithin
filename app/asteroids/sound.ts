/** Tiny Web Audio beeps. Starts silent until the player enables sound. */

type Tone = {
  freq: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  slide?: number;
};

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") {
    void ctx.resume();
  }
  return ctx;
}

function beep(tone: Tone) {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = tone.type ?? "square";
  osc.frequency.setValueAtTime(tone.freq, ac.currentTime);
  if (tone.slide) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, tone.freq * tone.slide),
      ac.currentTime + tone.dur,
    );
  }
  const level = tone.gain ?? 0.04;
  gain.gain.setValueAtTime(level, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + tone.dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + tone.dur + 0.02);
}

export function playFire(enabled: boolean) {
  if (!enabled) return;
  beep({ freq: 880, dur: 0.06, type: "square", gain: 0.03, slide: 0.45 });
}

export function playBoom(enabled: boolean, big: boolean) {
  if (!enabled) return;
  beep({
    freq: big ? 120 : 180,
    dur: big ? 0.22 : 0.12,
    type: "sawtooth",
    gain: 0.05,
    slide: 0.3,
  });
}

export function playThrust(enabled: boolean) {
  if (!enabled) return;
  beep({ freq: 55, dur: 0.05, type: "triangle", gain: 0.018 });
}

export function playDie(enabled: boolean) {
  if (!enabled) return;
  beep({ freq: 220, dur: 0.28, type: "square", gain: 0.045, slide: 0.2 });
}

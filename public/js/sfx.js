// Synthesized sound effects for the winner reveal (Web Audio, no sound files needed):
// a snare drumroll that builds, then a cymbal crash, a brass "ta-da" and sleigh bells.
// Browsers only allow sound after a click or key press on the page, so call unlock() from one.

const MUTE_KEY = 'pd:tv-muted';
let ctx = null;
let master = null;
let noise = null;
let muted = (() => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
})();

export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 6;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(comp).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch {}
}

export const ready = () => !!ctx && ctx.state === 'running';
export const isMuted = () => muted;

export function toggleMute() {
  muted = !muted;
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {}
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.05);
  return muted;
}

function env(gain, t, peak, attack, decay) {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function noiseSource(t, dur) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  src.start(t, Math.random() * 1.5);
  src.stop(t + dur);
  return src;
}

function snare(t, vel) {
  const src = noiseSource(t, 0.14);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1400;
  const bp = ctx.createBiquadFilter();
  bp.type = 'peaking';
  bp.frequency.value = 3800;
  bp.gain.value = 6;
  const g = ctx.createGain();
  env(g, t, vel * 0.55, 0.002, 0.11);
  src.connect(hp).connect(bp).connect(g).connect(master);

  const body = ctx.createOscillator();
  body.type = 'triangle';
  body.frequency.setValueAtTime(230, t);
  body.frequency.exponentialRampToValueAtTime(150, t + 0.05);
  const bg = ctx.createGain();
  env(bg, t, vel * 0.3, 0.002, 0.06);
  body.connect(bg).connect(master);
  body.start(t);
  body.stop(t + 0.1);
}

/** A snare roll lasting `ms`, building from soft to loud. */
export function drumroll(ms) {
  if (!ready() || muted) return;
  const start = ctx.currentTime + 0.03;
  const dur = ms / 1000;
  let t = 0;
  let hand = 0;
  while (t < dur) {
    const p = t / dur;
    const vel = (0.18 + 0.82 * p ** 1.6) * (hand++ % 2 ? 0.82 : 1) * (0.92 + Math.random() * 0.16);
    snare(start + t, vel);
    t += 0.043 - 0.008 * p + (Math.random() - 0.5) * 0.006;
  }
  // Low timpani rumble underneath that swells towards the end.
  const rum = ctx.createOscillator();
  rum.type = 'sine';
  rum.frequency.value = 62;
  const trem = ctx.createOscillator();
  trem.frequency.value = 18;
  const tremGain = ctx.createGain();
  tremGain.gain.value = 0.12;
  const rg = ctx.createGain();
  rg.gain.setValueAtTime(0.0001, start);
  rg.gain.exponentialRampToValueAtTime(0.35, start + dur);
  rg.gain.exponentialRampToValueAtTime(0.0001, start + dur + 0.15);
  trem.connect(tremGain).connect(rg.gain);
  rum.connect(rg).connect(master);
  rum.start(start);
  trem.start(start);
  rum.stop(start + dur + 0.2);
  trem.stop(start + dur + 0.2);
}

/** Cymbal crash + bass drum hit. */
export function crash() {
  if (!ready() || muted) return;
  const t = ctx.currentTime + 0.01;
  const src = noiseSource(t, 3.2);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 3500;
  const g = ctx.createGain();
  env(g, t, 0.75, 0.004, 2.8);
  src.connect(hp).connect(g).connect(master);

  const kick = ctx.createOscillator();
  kick.frequency.setValueAtTime(150, t);
  kick.frequency.exponentialRampToValueAtTime(42, t + 0.18);
  const kg = ctx.createGain();
  env(kg, t, 1, 0.003, 0.45);
  kick.connect(kg).connect(master);
  kick.start(t);
  kick.stop(t + 0.5);
}

function brass(t, freq, dur, peak) {
  for (const detune of [-7, 7]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = freq;
    o.detune.value = detune;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.exponentialRampToValueAtTime(2600, t + 0.06);
    lp.frequency.exponentialRampToValueAtTime(1200, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.035);
    g.gain.setValueAtTime(peak * 0.8, t + Math.max(0.05, dur - 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

/** "Ta-DAAA!" */
export function tada() {
  if (!ready() || muted) return;
  const t = ctx.currentTime + 0.04;
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  for (const n of [67, 71, 74]) brass(t, hz(n), 0.16, 0.07); // G major, short
  for (const n of [60, 72, 76, 79]) brass(t + 0.2, hz(n), 1.7, 0.08); // C major, held
}

/** Sleigh bells shaking for `ms`. */
export function jingle(ms = 2600, delay = 0.25) {
  if (!ready() || muted) return;
  const start = ctx.currentTime + delay;
  for (let t = 0; t < ms / 1000; t += 0.12 + Math.random() * 0.03) {
    const strength = 1 - (t / (ms / 1000)) * 0.6;
    for (let k = 0; k < 5; k++) {
      const at = start + t + Math.random() * 0.03;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 2400 + Math.random() * 3600;
      const g = ctx.createGain();
      env(g, at, 0.05 * strength, 0.002, 0.12 + Math.random() * 0.1);
      o.connect(g).connect(master);
      o.start(at);
      o.stop(at + 0.3);
    }
  }
}

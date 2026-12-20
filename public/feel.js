// Zero-file adaptive WebAudio synth: rubber soles, tuned wooden blocks, brass
// finish bell, escalating combo harmonics and an optional subtle harmonic pulse.
// Everything is generated locally in WebAudio with zero external audio files and
// zero running oscillators when idle or muted.
let ctx,
  master,
  noise,
  priming = false;
let sound = true,
  volume = 75, // 0..100 master level remembered across sessions
  pulseEnabled = true,
  haptics = true,
  nextTile = 0,
  lastBuzz = -Infinity;
let comboHeat = 0,
  lastComboAt = 0,
  pulseTimer = null,
  pulseStep = 0;

const active = new Set();
const root = 293.665; // D4
const semitone = (n) => root * 2 ** (n / 12);
const scale = [0, 2, 4, 7, 9];
const ladder = [0, 2, 4, 7, 9, 12, 14, 16];
const MAX_GAIN = 0.82;

function targetGain() {
  if (!sound || volume <= 0) return 0;
  // Perceptual curve so low slider values remain finely controllable.
  const norm = Math.max(0, Math.min(1, volume / 100));
  return MAX_GAIN * norm ** 1.35;
}

function audioCtor() {
  const g = typeof window !== "undefined" ? window : globalThis;
  return g?.AudioContext || g?.webkitAudioContext || null;
}

function isHidden() {
  return typeof document !== "undefined" && Boolean(document.hidden);
}

function reducedMotion() {
  return Boolean(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

export function unlock() {
  if (!sound || volume <= 0) return false;
  try {
    if (!ctx || ctx.state === "closed") {
      const Context = audioCtor();
      if (!Context) return false;
      ctx = new Context({ latencyHint: "interactive" });
      master = ctx.createGain();
      master.gain.value = targetGain();
      master.connect(ctx.destination);
      const len = Math.max(1, Math.floor((ctx.sampleRate || 44100) * 0.24));
      noise = ctx.createBuffer(1, len, ctx.sampleRate || 44100);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
      // Prime WebKit's audio device while the original gesture is in scope.
      const primer = ctx.createBufferSource();
      primer.buffer = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
      primer.connect(master);
      primer.start();
    }
    if (ctx.state !== "running" && !priming) {
      priming = true;
      Promise.resolve(ctx.resume?.())
        .catch(() => {})
        .finally(() => {
          priming = false;
        });
    }
    return true;
  } catch {
    // Keep gestures and haptics working without a usable audio device.
    priming = false;
    return false;
  }
}

function stop(source) {
  active.delete(source);
  try {
    source.stop((ctx?.currentTime || 0) + 0.012);
  } catch {}
}

function syncMasterGain() {
  if (!ctx || !master) return;
  const g = targetGain();
  if (typeof master.gain.setTargetAtTime === "function") {
    master.gain.setTargetAtTime(g, ctx.currentTime, 0.008);
  } else {
    master.gain.value = g;
  }
}

export function stopPulse() {
  if (pulseTimer !== null) {
    clearTimeout(pulseTimer);
    pulseTimer = null;
  }
  pulseStep = 0;
}

export function resetCombo() {
  comboHeat = 0;
  lastComboAt = 0;
  stopPulse();
}

export function setSound(enabled) {
  const next = !!enabled;
  if (sound === next) return;
  sound = next;
  if (sound && volume > 0) unlock();
  syncMasterGain();
  if (!sound) {
    for (const source of active) stop(source);
    nextTile = 0;
    stopPulse();
  }
}

export function setVolume(level) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(level) || 0)));
  volume = clamped;
  if (sound && volume > 0) unlock();
  syncMasterGain();
  if (volume <= 0) {
    for (const source of active) stop(source);
    stopPulse();
  }
  return volume;
}

export function getVolume() {
  return volume;
}

export function setPulse(enabled) {
  pulseEnabled = !!enabled;
  if (!pulseEnabled) stopPulse();
}

export function getPulse() {
  return pulseEnabled;
}

export function getAudioState() {
  return {
    initialized: Boolean(ctx && ctx.state !== "closed"),
    state: ctx?.state || "uninitialized",
    sound,
    volume,
    effectiveGain: targetGain(),
    pulseEnabled,
    pulseActive: pulseTimer !== null,
    comboHeat,
    activeVoices: active.size,
  };
}

export function setHaptics(enabled) {
  haptics = !!enabled;
  if (!haptics) {
    try {
      navigator.vibrate?.(0);
    } catch {}
  }
}

const pulses = {
  tile: 7,
  back: 4,
  success: [9, 24, 5],
  tap: 5,
  start: 14,
  miss: 11,
  duplicate: [6, 28, 6],
  bell: [30, 42, 15],
  clash: 24,
  quake: [22, 30, 18],
  bonus: [10, 30, 15],
  victory: [14, 38, 20],
  pin: 8,
  unpin: 4,
  mult: 9,
  xmult: [12, 18, 10],
  impact: [14, 20, 12],
  synergy: [16, 22, 16, 22, 12],
};

function pulse(name) {
  if (!haptics || !pulses[name]) return;
  try {
    if (typeof navigator === "undefined" || !navigator.vibrate) return;
    const now = performance.now();
    if ((name === "tile" || name === "back") && now - lastBuzz < 27) return;
    lastBuzz = now;
    navigator.vibrate(reducedMotion() ? 4 : pulses[name]);
  } catch {}
}

// Each note has its own short attack and decay. Cap live voices, including
// scheduled ones, if several players' finds arrive in a single refresh.
function play(source, input, at, length, level) {
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, at);
  amp.gain.linearRampToValueAtTime(level, at + 0.003);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + length);
  input.connect(amp).connect(master);
  if (active.size >= 48) stop(active.values().next().value);
  active.add(source);
  source.onended = () => {
    active.delete(source);
    amp.disconnect();
  };
  source.start(at);
  source.stop(at + length + 0.005);
}

function note(at, hz, duration, level, bend = 1, wave = "sine") {
  const osc = ctx.createOscillator();
  osc.type = wave;
  osc.frequency.setValueAtTime(hz * bend, at);
  if (bend !== 1)
    osc.frequency.exponentialRampToValueAtTime(hz, at + Math.min(0.058, duration * 0.45));
  play(osc, osc, at, duration, level);
}

function scuff(at, hz, duration, level) {
  if (!noise) return;
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = hz;
  filter.Q.value = 1.3;
  source.connect(filter);
  play(source, filter, at, duration, level);
}

// Keep long swipes climbing without leaving the phone speaker's sweet spot.
// Fade the next lower octave in before the high octave disappears.
function tile(time, index) {
  const at = Math.min(time + 0.045, Math.max(time, nextTile));
  nextTile = at + 0.015;
  const lift = Math.min(4, Math.floor(comboHeat / 2));
  const n = scale[(index + lift) % 5] + 12 * Math.floor((index + lift) / 5);
  for (let step = n; step >= -6; step -= 12) {
    if (step > 28) continue;
    const weight = Math.cos(((step - 11) * Math.PI) / 36) ** 2;
    note(at, semitone(step), 0.19, 0.19 * weight, 1.035);
  }
  note(at, 170 + index * 3, 0.067, 0.108, 1.85);
  scuff(at, 2600, 0.039, 0.11);
}

function run(at, steps, gap, duration = 0.31, level = 0.14) {
  steps.forEach((step, i) => {
    const hz = semitone(step);
    note(at + i * gap, hz, duration, level, 0.985);
    note(at + i * gap, hz * 2.01, duration * 0.48, level * 0.21);
  });
}

// Optional subtle adaptive harmonic pulse that breathes warmly while combos are active
// and fades automatically to silence with zero idle oscillators.
function schedulePulseBeat() {
  pulseTimer = null;
  if (!sound || !pulseEnabled || volume <= 0 || !ctx || ctx.state !== "running" || isHidden()) {
    return;
  }
  const idleMs = Date.now() - lastComboAt;
  if (comboHeat <= 0 || idleMs > 5500) {
    comboHeat = 0;
    pulseStep = 0;
    return;
  }
  const heat = Math.min(8, comboHeat);
  const decay = Math.max(0.2, 1 - idleMs / 6200);
  const t = ctx.currentTime;
  const chord = [0, 7, 12, 16];
  const degree = ladder[Math.min(ladder.length - 1, Math.floor((heat - 1) / 2))];
  const offset = chord[pulseStep % chord.length];
  const hz = semitone(degree + offset - 12);
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(hz, t);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(420 + heat * 95, t);
  filter.frequency.exponentialRampToValueAtTime(220, t + 0.24);
  osc.connect(filter);
  const level = (0.024 + heat * 0.0045) * decay;
  play(osc, filter, t, 0.24, level);
  if (heat >= 3 && pulseStep % 2 === 0) {
    note(t, semitone(degree + 12), 0.16, 0.014 * decay, 1, "sine");
  }
  pulseStep++;
  const tempoMs = Math.max(290, 470 - heat * 24);
  pulseTimer = setTimeout(schedulePulseBeat, tempoMs);
}

export function setComboHeat(level, { pulse: triggerPulse = true } = {}) {
  const clamped = Math.max(0, Math.min(8, Math.trunc(Number(level) || 0)));
  comboHeat = clamped;
  if (clamped <= 0) {
    stopPulse();
    return;
  }
  lastComboAt = Date.now();
  if (triggerPulse && pulseEnabled && sound && volume > 0 && ctx?.state === "running" && !isHidden()) {
    if (pulseTimer === null) {
      pulseTimer = setTimeout(schedulePulseBeat, 260);
    }
  }
}

function soundCue(name, index) {
  const t = ctx.currentTime;
  const pitchLift = ladder[Math.min(ladder.length - 1, Math.max(0, comboHeat))];
  switch (name) {
    case "tile":
      tile(t, index);
      break;
    case "back":
      nextTile = 0;
      note(t, 295, 0.1, 0.12, 1.8);
      break;
    case "tap":
      note(t, 198, 0.088, 0.13, 1.74);
      scuff(t, 1450, 0.035, 0.12);
      break;
    case "pin":
      note(t, 640, 0.09, 0.16, 0.88, "triangle");
      note(t + 0.018, 960, 0.075, 0.09, 1.04, "sine");
      scuff(t, 2400, 0.04, 0.16);
      break;
    case "unpin":
      note(t, 360, 0.085, 0.12, 1.28, "triangle");
      scuff(t, 1200, 0.03, 0.09);
      break;
    case "join":
      run(t, [0, 7, 12], 0.052, 0.25);
      break;
    case "countdown":
      note(t, semitone(7), 0.17, 0.16);
      note(t, 212, 0.1, 0.11, 1.8);
      break;
    case "start":
      resetCombo();
      run(t, [0, 7, 16, 19], 0.035);
      scuff(t, 1750, 0.16, 0.21);
      break;
    case "success": {
      const lift = Math.min(7, pitchLift);
      const phrase =
        index >= 7 ? [4, 9, 12, 16, 19] : index >= 5 ? [4, 7, 12] : [7, 12];
      run(
        Math.max(t, nextTile) + 0.01,
        phrase.map((s) => s + lift),
        0.041,
        0.27,
        0.122,
      );
      break;
    }
    case "mult": {
      const step = ladder[Math.min(ladder.length - 1, index)];
      note(t, semitone(step + 7), 0.18, 0.14, 0.96, "triangle");
      note(t + 0.024, semitone(step + 14), 0.22, 0.11, 1.02, "sine");
      scuff(t, 3200, 0.032, 0.09);
      break;
    }
    case "xmult": {
      const step = ladder[Math.min(ladder.length - 1, index)];
      note(t, 82, 0.16, 0.22, 2.2, "sine");
      run(t, [step + 4, step + 11, step + 16], 0.026, 0.3, 0.13);
      scuff(t, 4400, 0.06, 0.14);
      break;
    }
    case "impact": {
      const tier = Math.max(1, Math.min(3, index || 1));
      note(t, tier >= 3 ? 62 : 76, 0.22 + tier * 0.04, 0.24 + tier * 0.03, 2.8, "sine");
      scuff(t, 2800 + tier * 900, 0.06 + tier * 0.02, 0.16 + tier * 0.03);
      const chord = tier >= 3 ? [0, 7, 12, 16, 19, 24] : tier === 2 ? [0, 7, 12, 16] : [0, 7, 12];
      run(t + 0.012, chord.map((s) => s + Math.min(5, pitchLift)), 0.018, 0.36 + tier * 0.06, 0.11);
      break;
    }
    case "synergy": {
      const lift = Math.min(7, index * 2);
      note(t, 66, 0.28, 0.28, 3.1, "sine");
      run(t + 0.015, [0, 4, 7, 12, 16, 19].map((s) => s + lift), 0.024, 0.42, 0.12);
      note(t + 0.09, semitone(24 + lift), 0.34, 0.075, 0.99, "triangle");
      scuff(t + 0.02, 5200, 0.11, 0.17);
      break;
    }
    case "miss":
      resetCombo();
      note(t, 130, 0.15, 0.14, 1.8);
      scuff(t, 580, 0.102, 0.15);
      break;
    case "duplicate":
      for (const dt of [0, 0.068]) note(t + dt, 248, 0.079, 0.13, 1.18);
      break;
    case "tick":
      note(t, 830, 0.056, 0.067, 1.18);
      scuff(t, 1550, 0.036, 0.085);
      break;
    case "bell":
      resetCombo();
      scuff(t, 2700, 0.08, 0.24);
      for (const [hz, length, level] of [
        [587, 1.2, 0.19],
        [591, 0.9, 0.07],
        [1202, 0.64, 0.09],
        [1760, 0.56, 0.04],
        [3100, 0.25, 0.024],
      ])
        note(t, hz, length, level);
      break;
    case "clash":
      scuff(t, 1350, 0.19, 0.38);
      note(t, 105, 0.32, 0.23, 2.7);
      note(t, 319, 0.17, 0.069, 1.7);
      note(t, 346, 0.16, 0.065, 1.8);
      break;
    case "quake":
      for (let i = 0; i < 5; i++) {
        note(t + i * 0.047, 96 + i * 12, 0.18, 0.18, 2.2);
        scuff(t + i * 0.047, 680, 0.15, 0.22);
      }
      break;
    case "award":
      run(t, [0, 4, 7, 16], 0.083, 0.5);
      break;
    case "bonus":
      run(
        t,
        [7, 12, 16, 19, 24].map((s) => s + Math.min(4, pitchLift)),
        0.046,
        0.39,
      );
      break;
    case "victory":
      resetCombo();
      run(t, [0, 4, 7, 12, 7, 16, 19], 0.099, 0.53);
      run(t + 0.594, [-12, 0, 4, 12], 0.008, 0.98, 0.097);
      break;
  }
}

// Instruments share the same voice limit, mute bus and gesture-unlocked context.
export function perform(instrument) {
  if (!sound || volume <= 0 || !ctx || isHidden() || ctx.state !== "running") return false;
  try {
    instrument({
      ctx,
      play,
      note,
      scuff,
      semitone,
      run,
      pulse,
      t: ctx.currentTime,
      comboHeat,
    });
    return true;
  } catch {
    return false;
  }
}

export function cue(name, index = 0) {
  if (isHidden()) return false;
  pulse(name);
  if (!sound || volume <= 0 || !ctx || (!priming && ctx.state !== "running")) return false;
  try {
    soundCue(name, Math.min(32, Math.max(0, Math.trunc(index) || 0)));
    return true;
  } catch {
    return false;
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopPulse();
  });
}

// Clean state reset helper used strictly by automated tests.
export function _resetForTest() {
  stopPulse();
  for (const source of active) stop(source);
  active.clear();
  try {
    ctx?.close?.();
  } catch {}
  ctx = undefined;
  master = undefined;
  noise = undefined;
  priming = false;
  sound = true;
  volume = 75;
  pulseEnabled = true;
  haptics = true;
  nextTile = 0;
  lastBuzz = -Infinity;
  comboHeat = 0;
  lastComboAt = 0;
}

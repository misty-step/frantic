// Rubber soles, tuned wooden blocks and a brass finish bell. Everything is
// generated locally. No audio request or running oscillator between cues.
let ctx,
  master,
  noise,
  priming = false;
let sound = true,
  haptics = true,
  nextTile = 0,
  lastBuzz = -Infinity;
const active = new Set();
const root = 293.665; // D4
const semitone = (n) => root * 2 ** (n / 12);
const scale = [0, 2, 4, 7, 9];

export function unlock() {
  if (!sound) return;
  try {
    if (!ctx || ctx.state === "closed") {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      ctx = new Context({ latencyHint: "interactive" });
      master = ctx.createGain();
      master.gain.value = 0.68;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.24), ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
      // Prime WebKit's audio device while the original gesture is in scope.
      const primer = ctx.createBufferSource();
      primer.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      primer.connect(master);
      primer.start();
    }
    if (ctx.state !== "running" && !priming) {
      priming = true;
      ctx
        .resume()
        .catch(() => {})
        .finally(() => {
          priming = false;
        });
    }
  } catch {
    // Keep gestures and haptics working without a usable audio device.
    priming = false;
  }
}

function stop(source) {
  active.delete(source);
  source.stop(ctx.currentTime + 0.012);
}

export function setSound(enabled) {
  if (sound === !!enabled) return;
  sound = !!enabled;
  if (sound) unlock();
  if (!ctx || !master) return;
  master.gain.setTargetAtTime(sound ? 0.68 : 0, ctx.currentTime, 0.003);
  if (!sound) {
    for (const source of active) stop(source);
    nextTile = 0;
  }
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
};

function pulse(name) {
  if (!haptics || !pulses[name]) return;
  try {
    if (!navigator.vibrate) return;
    const now = performance.now();
    if ((name === "tile" || name === "back") && now - lastBuzz < 27) return;
    lastBuzz = now;
    const quiet = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    navigator.vibrate(quiet ? 4 : pulses[name]);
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

function note(at, hz, duration, level, bend = 1) {
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(hz * bend, at);
  if (bend !== 1)
    osc.frequency.exponentialRampToValueAtTime(hz, at + Math.min(0.058, duration * 0.45));
  play(osc, osc, at, duration, level);
}

function scuff(at, hz, duration, level) {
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
  const n = scale[index % 5] + 12 * Math.floor(index / 5);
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

function soundCue(name, index) {
  const t = ctx.currentTime;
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
    case "join":
      run(t, [0, 7, 12], 0.052, 0.25);
      break;
    case "countdown":
      note(t, semitone(7), 0.17, 0.16);
      note(t, 212, 0.1, 0.11, 1.8);
      break;
    case "start":
      run(t, [0, 7, 16, 19], 0.035);
      scuff(t, 1750, 0.16, 0.21);
      break;
    case "success":
      run(
        Math.max(t, nextTile) + 0.01,
        index >= 7 ? [4, 9, 12, 16, 19] : index >= 5 ? [4, 7, 12] : [7, 12],
        0.043,
        0.27,
        0.119,
      );
      break;
    case "miss":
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
      run(t, [7, 12, 16, 19, 24], 0.048, 0.39);
      break;
    case "victory":
      run(t, [0, 4, 7, 12, 7, 16, 19], 0.099, 0.53);
      run(t + 0.594, [-12, 0, 4, 12], 0.008, 0.98, 0.097);
      break;
  }
}

// Instruments share the same voice limit, mute bus and gesture-unlocked context.
export function perform(instrument) {
  if (!sound || !ctx || document.hidden || ctx.state !== "running") return;
  try {
    instrument({ ctx, play, note, scuff, semitone, run, pulse, t: ctx.currentTime });
  } catch {}
}
export function cue(name, index = 0) {
  if (typeof document !== "undefined" && document.hidden) return;
  pulse(name);
  if (!sound || !ctx || (!priming && ctx.state !== "running")) return;
  try {
    soundCue(name, Math.min(32, Math.max(0, Math.trunc(index) || 0)));
  } catch {}
}

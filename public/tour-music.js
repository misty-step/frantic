import { perform } from "./feel.js";
// D major pentatonic. Tile clicks leave a pocket below them for the bass drum.
const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
const parts = [
  "keys",
  "bass",
  "kick",
  "brass",
  "delay",
  "fuzz",
  "snare",
  "bell",
  "pluck",
  "organ",
  "flute",
  "tom",
];
export function riff(event, step = 0, speed = 1) {
  perform(({ ctx, play, note, scuff, semitone, run, pulse, t }) => {
    const beat = 0.136 / speed;
    const root = scale[step % scale.length];
    function synth(hz, wave, level, length, cutoff = 1200, delay = 0) {
      const osc = ctx.createOscillator(),
        filter = ctx.createBiquadFilter();
      osc.type = wave;
      osc.frequency.value = hz;
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(cutoff, t + delay);
      filter.frequency.exponentialRampToValueAtTime(Math.max(100, hz * 0.85), t + delay + length);
      osc.connect(filter);
      play(osc, filter, t + delay, length, level);
    }
    function drum(at = t) {
      note(at, 64, 0.24, 0.31, 3.6);
      note(at, 123, 0.12, 0.15, 1.7);
      scuff(at, 1200, 0.036, 0.22);
    }
    if (event === "open" || event === "win") {
      [0, 7, 12, 16, 19, 24].forEach((x, i) => {
        synth(semitone(x - 12), "triangle", 0.18, 0.48, 1900, i * 0.064);
        scuff(t + i * 0.064, 5400, 0.04, 0.065);
      });
      drum();
      drum(t + 0.38);
      if (event === "win") {
        run(t + 0.38, [-12, 0, 4, 7, 12, 19], 0.011, 0.88, 0.12);
        scuff(t + 0.39, 6300, 0.23, 0.25);
      }
    } else if (event === "shake") {
      for (let i = 0; i < 8; i++) {
        const at = t + 0.035 * i;
        scuff(at, 1400 + i * 320, 0.096, 0.22);
        note(at, semitone(scale[i] - 12), 0.091, 0.096, 1.47);
      }
      drum(t + 0.29);
    } else if (event === "shop") {
      run(t, [12, 19, 24], 0.042, 0.22, 0.1);
      scuff(t, 3500, 0.055, 0.27);
      synth(147, "triangle", 0.21, 0.21);
    } else if (event === "land") {
      drum();
      pulse("success");
      scuff(t, 5200, 0.22, 0.16);
      run(t, [-12, 0, 7, 16], 0.012, 0.45, 0.13);
    } else if (event === "loss") {
      run(t, [4, 2, 0, -5, -12], 0.123, 0.58, 0.13);
      scuff(t + 0.45, 810, 0.24, 0.28);
    } else if (event === "pin") {
      synth(660, "triangle", 0.18, 0.095);
      scuff(t, 2100, 0.05, 0.17);
    } else if (event === "note" || event === "repeat") {
      if (!step) drum();
      if (event === "repeat") {
        scuff(t, 2400, 0.065, 0.2);
        note(t, 210, 0.072, 0.11, 2.3);
      }
      note(t, semitone(root), 0.22, 0.13, 1.04);
      note(t, semitone(root + 12), 0.15, 0.04);
      if (step % 2 === 0) synth(semitone((root % 12) - 24), "triangle", 0.16, 0.26);
    } else {
      const hz = semitone([0, 4, 7, 9, 12][step % 5]);
      const part = parts[event];
      pulse("tap");
      if (part === "bass" || part === "kick") {
        drum();
        synth(hz / 4, "square", 0.135, 0.32, 500);
      }
      if (part === "brass" || part === "fuzz" || part === "organ") {
        for (const ratio of [1, 1.005, 1.5])
          synth(
            (hz * ratio) / 2,
            part === "organ" ? "square" : "sawtooth",
            0.084,
            0.36,
            part === "fuzz" ? 2600 : 1350,
          );
      }
      if (part === "snare" || part === "tom") {
        for (const j of [0, 1, 2]) {
          scuff(t + (j * beat) / 3, part === "tom" ? 590 : 3200, 0.075, 0.24);
          note(t + (j * beat) / 3, 165 - j * 21, 0.11, 0.13, 1.75);
        }
      }
      if (part === "keys" || part === "delay" || part === "bell") {
        for (const j of [0, 1, 2]) {
          note(t + j * beat * 0.5, hz * (part === "bell" ? 2 : 1), 0.33, 0.135 / (1 + j));
          note(t + j * beat * 0.5, hz * 3.01, 0.21, 0.054 / (1 + j));
        }
      }
      if (part === "flute" || part === "pluck") {
        synth(hz, "triangle", 0.17, part === "flute" ? 0.54 : 0.2);
        scuff(t, 2200, 0.1, 0.1);
      }
      note(t, hz * 1.5, 0.32, 0.085);
    }
  });
}

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import {
  _resetForTest,
  cue,
  getAudioState,
  getPulse,
  getVolume,
  perform,
  resetCombo,
  setComboHeat,
  setPulse,
  setSound,
  setVolume,
  unlock,
} from "../public/feel.js";
import { riff } from "../public/tour-music.js";
import {
  classifyActionImpact,
  classifyStepImpact,
  classifyWordLanding,
} from "../public/juice.js";
import { play, preview, run, shake } from "../public/tour-engine.js";
import { initialize, records } from "../records.js";
import { createSharedPage, dailySvg, tourSvg } from "../ticket-core.js";
import { solve } from "../public/rules.js";

function walkFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function makeFakeAudioContext() {
  const log = { created: 0, resumed: 0, oscillators: 0, buffers: 0, stopped: 0, gainTargets: [] };
  class FakeAudioContext {
    constructor() {
      log.created++;
      this.state = "suspended";
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.destination = { connect() {} };
    }
    resume() {
      log.resumed++;
      this.state = "running";
      return Promise.resolve();
    }
    close() {
      this.state = "closed";
      return Promise.resolve();
    }
    createGain() {
      return {
        gain: {
          value: 0,
          setValueAtTime(v) {
            this.value = v;
          },
          linearRampToValueAtTime(v) {
            this.value = v;
          },
          exponentialRampToValueAtTime(v) {
            this.value = v;
          },
          setTargetAtTime(v) {
            this.value = v;
            log.gainTargets.push(v);
          },
        },
        connect(target) {
          return target;
        },
        disconnect() {},
      };
    }
    createBuffer(channels, length) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    }
    createBufferSource() {
      log.buffers++;
      return {
        buffer: null,
        connect(target) {
          return target;
        },
        start() {},
        stop() {
          log.stopped++;
        },
      };
    }
    createOscillator() {
      log.oscillators++;
      return {
        type: "sine",
        frequency: {
          value: 440,
          setValueAtTime(v) {
            this.value = v;
          },
          exponentialRampToValueAtTime(v) {
            this.value = v;
          },
        },
        connect(target) {
          return target;
        },
        start() {},
        stop() {
          log.stopped++;
        },
      };
    }
    createBiquadFilter() {
      return {
        type: "bandpass",
        frequency: {
          value: 1000,
          setValueAtTime(v) {
            this.value = v;
          },
          exponentialRampToValueAtTime(v) {
            this.value = v;
          },
        },
        Q: { value: 1 },
        connect(target) {
          return target;
        },
      };
    }
  }
  return { FakeAudioContext, log };
}

test("zero external audio files exist and WebAudio synth initializes cleanly on gesture and respects mute & volume", async (t) => {
  const audioAssets = walkFiles("public").filter((f) =>
    /\.(mp3|wav|ogg|aac|m4a|flac)$/i.test(f),
  );
  assert.deepEqual(audioAssets, []);

  const { FakeAudioContext, log } = makeFakeAudioContext();
  const prevAudio = globalThis.AudioContext;
  globalThis.AudioContext = FakeAudioContext;
  _resetForTest();
  t.after(() => {
    _resetForTest();
    if (prevAudio === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = prevAudio;
  });

  // Before any user gesture, audio context must NOT be constructed.
  assert.equal(cue("tile", 0), false);
  assert.equal(cue("impact", 3), false);
  setComboHeat(4);
  assert.equal(log.created, 0);
  assert.equal(getAudioState().initialized, false);

  // While muted, gesture unlock must stay silent and avoid constructing an active audio context.
  setSound(false);
  assert.equal(unlock(), false);
  assert.equal(log.created, 0);
  assert.equal(cue("success", 6), false);

  // Unmuting on a gesture initializes and resumes cleanly.
  setSound(true);
  assert.equal(log.created, 1);
  assert.equal(log.resumed, 1);
  await Promise.resolve();
  assert.equal(getAudioState().state, "running");

  const oscBefore = log.oscillators;
  assert.equal(cue("success", 6), true);
  assert.equal(cue("synergy", 2), true);
  riff("xmult", 2, 1, { escalation: 2 });
  assert(log.oscillators > oscBefore, "unmuted WebAudio cues should synthesize oscillators");

  // Volume scaling is monotonic and remembers clamped values.
  setVolume(30);
  const lowGain = getAudioState().effectiveGain;
  setVolume(90);
  const highGain = getAudioState().effectiveGain;
  assert.equal(getVolume(), 90);
  assert(highGain > lowGain && lowGain > 0);

  // Adaptive harmonic pulse activates on combo heat and shuts down cleanly on disable/mute.
  setComboHeat(3);
  assert.equal(getAudioState().pulseActive, true);
  setPulse(false);
  assert.equal(getPulse(), false);
  assert.equal(getAudioState().pulseActive, false);
  setPulse(true);
  setComboHeat(4);
  assert.equal(getAudioState().pulseActive, true);

  // Muting silences gain immediately, stops combo pulse, and blocks all new oscillators.
  const oscAtMute = log.oscillators;
  setSound(false);
  assert.equal(getAudioState().effectiveGain, 0);
  assert.equal(getAudioState().pulseActive, false);
  assert.equal(log.gainTargets.at(-1), 0);
  assert.equal(cue("tile", 2), false);
  assert.equal(cue("impact", 3), false);
  assert.equal(perform(() => { throw new Error("must not run while muted"); }), false);
  riff("land", 3, 1, { tier: 3 });
  assert.equal(log.oscillators, oscAtMute);

  // Volume 0 also keeps audio silent.
  setSound(true);
  setVolume(0);
  assert.equal(getAudioState().effectiveGain, 0);
  assert.equal(cue("success", 5), false);
  assert.equal(log.oscillators, oscAtMute);
  resetCombo();
});

test("presentation-only Balatro combo hitstop has zero impact on deterministic game scoring and respects reduced motion", () => {
  // Bounty Cat (7) × Copycat (8) deterministic setup.
  function makeSynergyTour() {
    const s = run("CATCAT");
    s.band = [
      { id: 8, power: 0 }, // Copycat copies Bounty Cat
      { id: 7, power: 0 }, // Bounty Cat ×3.5 + $4
    ];
    s.board.forEach((t, i) => (t.letter = "REDALOOPCATSZEAL"[i]));
    s.board[0].mod = "hot";
    s.board[1].mod = "glass";
    s.goal = 100000;
    s.hunt = { length: 4, i: 5 };
    return s;
  }

  const pure = makeSynergyTour();
  const juiced = makeSynergyTour();
  const reduced = makeSynergyTour();
  const loop = [4, 5, 6, 7];

  const rPure = play(pure, loop);
  const rJuiced = play(juiced, loop);
  const rReduced = play(reduced, loop);

  // Run presentation classifiers on juiced (normal motion) and reduced (prefers-reduced-motion: reduce).
  const normalImpacts = [];
  let catProcs = 0;
  for (const step of rJuiced.steps) {
    if (step.cat !== undefined) catProcs++;
    normalImpacts.push(
      classifyStepImpact(step, { speed: 1, catProcs, band: juiced.band, reducedMotion: false }),
    );
  }
  const landNormal = classifyWordLanding({
    total: rJuiced.total,
    goal: juiced.goal,
    length: rJuiced.word.length,
    catProcs,
    bounty: rJuiced.bounty,
    reducedMotion: false,
  });

  const reducedImpacts = rReduced.steps.map((step) =>
    classifyStepImpact(step, { speed: 1, catProcs, band: reduced.band, reducedMotion: true }),
  );
  const landReduced = classifyWordLanding({
    total: rReduced.total,
    goal: reduced.goal,
    length: rReduced.word.length,
    catProcs,
    bounty: rReduced.bounty,
    reducedMotion: true,
  });

  // Core game state and scoring results MUST remain 100% bit-for-bit identical!
  assert.deepEqual(rJuiced, rPure);
  assert.deepEqual(rReduced, rPure);
  assert.deepEqual(juiced, pure);
  assert.deepEqual(reduced, pure);

  // Pin & Shake presentation classifiers never mutate board state or RNG either.
  pure.pins = [0, 1];
  juiced.pins = [0, 1];
  const pinImpact = classifyActionImpact("pin", { reducedMotion: false });
  const shakeImpact = classifyActionImpact("shake", { count: 2, reducedMotion: false });
  assert(pinImpact.tier >= 1 && pinImpact.hitstopMs > 0);
  assert(shakeImpact.tier >= 2 && shakeImpact.hitstopMs > 0 && shakeImpact.flash);
  assert.equal(shake(pure), shake(juiced));
  assert.deepEqual(juiced, pure);

  // Copycat × Bounty synergy triggers Tier 3 jackpot hitstop & partner highlight.
  const synergyStep = normalImpacts.find((x) => x.synergy && x.tier === 3);
  assert(synergyStep, "Bounty Cat × Copycat synergy must trigger a Tier 3 impact frame");
  assert.equal(synergyStep.partnerSlot, 1);
  assert.match(synergyStep.callout, /COPYCAT × BOUNTY/i);
  assert(synergyStep.hitstopMs > 0 && synergyStep.flash);
  assert(landNormal.tier >= 2 && landNormal.hitstopMs > 0);

  // prefers-reduced-motion: reduce cleanly disables ALL hitstop, flashes, and recoil.
  for (const imp of [
    ...reducedImpacts,
    landReduced,
    classifyActionImpact("pin", { reducedMotion: true }),
    classifyActionImpact("shake", { count: 2, reducedMotion: true }),
  ]) {
    assert.equal(imp.tier, 0);
    assert.equal(imp.hitstopMs, 0);
    assert.equal(imp.flash, false);
    assert.equal(imp.shakePx, 0);
    assert.equal(imp.callout, "");
  }
});

test("og:image endpoint renders valid PNGs strictly for stored verified Daily & Tour run IDs and rejects/ignores untrusted score params", async () => {
  const db = new DatabaseSync(":memory:");
  const sql = {
    exec: (q, ...args) => (q.includes("CREATE TABLE") ? db.exec(q) : db.prepare(q).all(...args)),
  };
  initialize(sql);

  const owner = "aabbccdd1122";
  const now = Date.UTC(2026, 11, 20, 18, 0, 0);
  const day = "2026-12-20";

  // 1) Server-scored Daily run -> verified ticket ID
  const started = records(sql, owner, { type: "start", day }, now);
  const live = records(sql, owner, { type: "sync", day }, started.starts);
  const [word, path] = [...solve(live.board)][0];
  records(sql, owner, { type: "word", day, path }, started.starts + 500);
  records(sql, owner, { type: "finish", day }, started.starts + 2000);
  const dailyTicket = records(
    sql,
    owner,
    { type: "share", day, points: 99999, count: 999, streak: 999 },
    started.starts + 3000,
  );
  assert.match(dailyTicket.id, /^[0-9a-f]{32}$/);

  // 2) Unsaved Tour token cannot mint a share ticket
  const tourToken = crypto.randomUUID();
  assert.throws(
    () =>
      records(
        sql,
        owner,
        { type: "share", kind: "tour", token: tourToken, points: 999999, city: 8 },
        now,
      ),
    /Save this tour/,
  );

  // 3) Active Tour checkpoint saves without polluting finished history, then mints verified ticket
  const tourCheckpoint = {
    type: "record",
    kind: "tour",
    active: true,
    token: tourToken,
    seed: "M8TDFV-5R",
    city: 3,
    gig: 2,
    word: "CATS",
    best: 640,
    points: 2450,
    count: 9,
    won: false,
    band: [8, 7, 4],
    ended: now,
  };
  records(sql, owner, tourCheckpoint, now);
  assert.equal(records(sql, owner, { type: "history" }, now).games, 0);

  // Share request with spoofed parameters MUST ignore untrusted params and use stored snapshot!
  const tourTicket = records(
    sql,
    owner,
    {
      type: "share",
      kind: "tour",
      token: tourToken,
      points: 999999999,
      best: 999999999,
      count: 999,
      city: 99,
      seed: "SPOOFD",
      band: [0, 1, 2, 3, 4],
    },
    now + 1000,
  );
  assert.match(tourTicket.id, /^[0-9a-f]{32}$/);
  assert.equal(tourTicket.card.points, 2450);
  assert.equal(tourTicket.card.best, 640);
  assert.equal(tourTicket.card.count, 9);
  assert.equal(tourTicket.card.city, 3);
  assert.equal(tourTicket.card.seed, "M8TDFV-5R");
  assert.deepEqual(tourTicket.card.band, [8, 7, 4]);
  assert.equal(tourTicket.card.day, day);

  // Repeat share on unchanged snapshot returns the exact same stable ticket ID.
  assert.equal(
    records(sql, owner, { type: "share", kind: "tour", token: tourToken }, now + 2000).id,
    tourTicket.id,
  );

  // Initialize real resvg-wasm to verify actual 1200×630 PNG output!
  const wasmBytes = readFileSync("node_modules/@resvg/resvg-wasm/index_bg.wasm");
  await initWasm(wasmBytes);
  const sharedPage = createSharedPage({
    raster(svg, font) {
      const renderer = new Resvg(svg, {
        font: { fontBuffers: [font], loadSystemFonts: false, defaultFontFamily: "Barlow Condensed" },
      });
      const rendered = renderer.render();
      try {
        assert.equal(rendered.width, 1200);
        assert.equal(rendered.height, 630);
        return rendered.asPng();
      } finally {
        rendered.free();
        renderer.free();
      }
    },
  });

  const env = {
    LEDGER: {
      getByName: () => ({
        card(id) {
          const row = sql.exec(
            "SELECT card FROM tickets WHERE id=? UNION ALL SELECT card FROM portrait_tickets WHERE id=?",
            id,
            id,
          )[0];
          return row ? JSON.parse(row.card) : null;
        },
        tourCard(id) {
          const row = sql.exec("SELECT card FROM tour_tickets WHERE id=?", id)[0];
          return row ? JSON.parse(row.card) : null;
        },
      }),
    },
    ASSETS: {
      async fetch(input) {
        const pathname = new URL(input).pathname;
        const file = pathname === "/" ? "public/index.html" : join("public", pathname);
        return new Response(readFileSync(file));
      },
    },
  };

  // Valid verified Daily & Tour og:image endpoints return real PNGs with PNG magic bytes.
  const dailyPngRes = await sharedPage(
    new Request(`https://frantic.mistystep.io/s/${dailyTicket.id}.png?points=99999&score=99999`),
    env,
  );
  assert.equal(dailyPngRes.status, 200);
  assert.equal(dailyPngRes.headers.get("content-type"), "image/png");
  const dailyPng = new Uint8Array(await dailyPngRes.arrayBuffer());
  assert.deepEqual([...dailyPng.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert(dailyPng.byteLength > 20000);

  const tourPngRes = await sharedPage(
    new Request(
      `https://frantic.mistystep.io/tour/${tourTicket.id}.png?points=999999&score=999999&count=999&best=999999&city=99&band=0,1,2,3,4`,
    ),
    env,
  );
  assert.equal(tourPngRes.status, 200);
  assert.equal(tourPngRes.headers.get("content-type"), "image/png");
  const tourPng = new Uint8Array(await tourPngRes.arrayBuffer());
  assert.deepEqual([...tourPng.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert(tourPng.byteLength > 20000);

  // HTML unfurl ignores query params, strips them from og:url / og:image, and contains verified stats (never the secret word).
  const tourHtmlRes = await sharedPage(
    new Request(
      `https://frantic.mistystep.io/tour/${tourTicket.id}?points=999999&score=999999&word=SPOOF`,
    ),
    env,
  );
  assert.equal(tourHtmlRes.status, 200);
  const tourHtml = await tourHtmlRes.text();
  assert(tourHtml.includes(`property="og:image" content="https://frantic.mistystep.io/tour/${tourTicket.id}.png"`));
  assert(tourHtml.includes("2,450 points"));
  assert(tourHtml.includes("9 words"));
  assert(tourHtml.includes("M8TDFV-5R"));
  assert(!tourHtml.includes("999999"));
  assert(!tourHtml.includes("CATS"));

  // SVG contains stored verified values (score, word count, seed, date) and never spoofed values.
  const renderedTourSvg = tourSvg(tourTicket.card, { catUris: ["data:image/png;base64,AA=="], logoUri: "data:image/png;base64,AA==" });
  assert(renderedTourSvg.includes("2,450"));
  assert(renderedTourSvg.includes(">9<"));
  assert(renderedTourSvg.includes("M8TDFV-5R"));
  assert(renderedTourSvg.includes("DEC 20, 2026"));
  assert(renderedTourSvg.includes("OAKLAND"));

  const dailyCard = env.LEDGER.getByName("frantic").card(dailyTicket.id);
  const renderedDailySvg = dailySvg(dailyCard, { catUri: "data:image/png;base64,AA==", logoUri: "data:image/png;base64,AA==" });
  assert(renderedDailySvg.includes("DEC 20, 2026"));
  assert(renderedDailySvg.includes(`>${dailyCard.points}<`));
  assert(!renderedDailySvg.includes(">99999<"));
  assert(!renderedDailySvg.includes(word));

  // Unverified / nonexistent IDs and legacy spoofable stat-in-URL paths MUST return 404!
  for (const badPath of [
    "/tour/ABCDEF-8-999999999-abcde.png",
    "/tour/ABCDEF-8-999999999-abcde",
    "/tour/00000000000000000000000000000000.png",
    "/tour/00000000000000000000000000000000",
    "/s/00000000000000000000000000000000.png",
    "/s/00000000000000000000000000000000",
    "/s/not-a-valid-id.png",
  ]) {
    const res = await sharedPage(new Request("https://frantic.mistystep.io" + badPath), env);
    assert.equal(res.status, 404, `expected 404 for ${badPath}, got ${res.status}`);
  }

  db.close();
});

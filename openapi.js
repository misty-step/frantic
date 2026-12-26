// Complete OpenAPI 3.1.0 specification for Frantic's Headless-by-Default JSON HTTP API.
// Covers all four game modes (Solo, Daily, Tour, Party 2P-24P), deterministic replays,
// verified score tickets, Moneyball stats, leaderboards, friends, profile, auth, and reminders.
import { dailyVersion } from "./daily-replay.js";
import { soloVersion } from "./solo-engine.js";
import { maxTourReplayActions } from "./public/tour-engine.js";

const json = (schema) => ({ "application/json": { schema } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });

const errorResponse = (description) => ({
  description,
  content: json(ref("ErrorResponse")),
});

const keyParameters = [
  {
    name: "X-Frantic-Key",
    in: "header",
    required: false,
    description:
      "Player session capability key: either a guest UUID v4 (e.g. 550e8400-e29b-41d4-a716-446655440000) or member.<userId> when authenticated with a Better Auth session cookie. May alternatively be passed via Authorization: Bearer <key> or in the JSON body `key` field.",
    schema: { type: "string" },
  },
];

export function openapiSpec(origin = "https://frantic.mistystep.io") {
  return {
    openapi: "3.1.0",
    info: {
      title: "Frantic Headless API",
      version: "0.11.0",
      summary:
        "Headless-by-Default JSON HTTP contract for Frantic — Solo, Daily, Tour roguelike, and 2P–24P Party word games.",
      description:
        "Anything a human can do in Frantic's web app, an AI agent or native SwiftUI iOS client can do over this JSON HTTP contract. All four game modes (Classic Solo, Daily Puzzle, Tour Roguelike, Party Rooms) share pure deterministic server-side rules and replay verification.",
      license: {
        name: "MIT",
        url: `${origin}/terms`,
      },
    },
    servers: [{ url: origin, description: "Active Frantic origin" }],
    tags: [
      { name: "Discovery", description: "Health, OpenAPI contract, llms.txt, and static game catalog." },
      { name: "Solo", description: "Classic Solo timed word rounds with optional deterministic seeds." },
      { name: "Tour", description: "8-city + Encore Balatro-inspired roguelike word game with deterministic replay." },
      { name: "Daily", description: "One global board per calendar day with server-replayed rankings." },
      { name: "Party", description: "Real-time 2–24 player rooms (Classic clash cancellation & First Dibs)." },
      { name: "Replay", description: "Stateless deterministic replay and tamper verification endpoints." },
      { name: "Tickets", description: "Public verified Daily and Tour share card metadata." },
      { name: "Account", description: "Moneyball stats, history, profiles, friends, reminders, and Better Auth." },
    ],
    components: {
      securitySchemes: {
        FranticKeyHeader: {
          type: "apiKey",
          in: "header",
          name: "X-Frantic-Key",
          description: "Guest UUID v4 capability key or `member.<userId>` (with session cookie).",
        },
        BearerKey: {
          type: "http",
          scheme: "bearer",
          description: "Same capability key as `X-Frantic-Key`, supplied as `Authorization: Bearer <key>`.",
        },
        SessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: "better-auth.session_token",
          description: "Better Auth HTTP-only session cookie for signed-in accounts.",
        },
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          required: ["error"],
          properties: {
            error: { type: "string" },
          },
        },
        ClassicSettings: {
          type: "object",
          properties: {
            size: { type: "integer", enum: [4, 5, 6], default: 4 },
            min: { type: "integer", enum: [3, 4, 5, 6], default: 3 },
            seconds: { type: "integer", enum: [30, 45, 60, 90, 120, 180], default: 120 },
            rounds: { type: "integer", enum: [1, 3, 5], default: 3 },
            mode: { type: "string", enum: ["classic", "dibs"], default: "classic" },
            bounty: { type: "boolean", default: false },
            golden: { type: "boolean", default: false },
            quake: { type: "boolean", default: false },
            fog: { type: "boolean", default: false },
          },
        },
        TilePath: {
          type: "array",
          minItems: 2,
          maxItems: 36,
          items: { type: "integer", minimum: 0, maximum: 35 },
          description: "Ordered 0-based board tile indices tracing adjacent (8-way) tiles without reuse.",
        },
        ScoredWord: {
          type: "object",
          required: ["seat", "word", "path", "at", "points", "clash", "golden", "bounty", "quaked"],
          properties: {
            seat: { type: "integer", minimum: 0 },
            word: { type: "string" },
            path: ref("TilePath"),
            at: { type: "integer", description: "Server epoch timestamp in milliseconds." },
            points: { type: "integer", minimum: 0 },
            clash: { type: "boolean" },
            golden: { type: "boolean" },
            bounty: { type: "boolean" },
            quaked: { type: "boolean" },
          },
        },
        SoloRun: {
          type: "object",
          required: [
            "token",
            "kind",
            "rulesetVersion",
            "phase",
            "now",
            "starts",
            "ends",
            "remainingMs",
            "settings",
            "constraints",
            "board",
            "originalBoard",
            "words",
            "points",
            "count",
            "longest",
            "recorded",
          ],
          properties: {
            token: { type: "string", format: "uuid" },
            kind: { type: "string", const: "solo" },
            rulesetVersion: { type: "integer", const: soloVersion },
            seed: {
              type: "string",
              pattern: "^[456]:\\d{1,10}$",
              description: "Deterministic replay seed (present when supplied at start or once revealed).",
            },
            phase: { type: "string", enum: ["playing", "reveal"] },
            now: { type: "integer" },
            starts: { type: "integer" },
            ends: { type: "integer" },
            remainingMs: { type: "integer", minimum: 0 },
            settings: ref("ClassicSettings"),
            constraints: { type: "object" },
            board: { type: "array", items: { type: "string" } },
            originalBoard: { type: "array", items: { type: "string" } },
            gold: { type: "integer" },
            quakeAt: { type: "integer" },
            quaked: { type: "boolean" },
            bountyLength: { type: "integer" },
            bountyWord: { type: "string" },
            bountyPath: { type: "array", items: { type: "integer" } },
            words: { type: "array", items: ref("ScoredWord") },
            points: { type: "integer" },
            count: { type: "integer" },
            longest: { type: "integer" },
            possible: { type: "integer", description: "Total valid words on the board (included on reveal)." },
            recorded: { type: "boolean" },
          },
        },
        TourTile: {
          type: "object",
          required: ["index", "id", "letter", "mod", "burn", "cover", "display"],
          properties: {
            index: { type: "integer", minimum: 0 },
            id: { type: "integer", minimum: 0 },
            letter: { type: "string", description: "Single uppercase letter or '?' while hidden by The Censor." },
            mod: {
              type: ["string", "null"],
              enum: ["foil", "hot", "glass", "lead", "wild", "mosh", null],
            },
            burn: { type: "boolean" },
            cover: { type: "boolean" },
            display: { type: "string" },
          },
        },
        TourRun: {
          type: "object",
          required: [
            "token",
            "kind",
            "seed",
            "size",
            "remix",
            "phase",
            "city",
            "cityName",
            "gig",
            "gigName",
            "won",
            "score",
            "goal",
            "total",
            "best",
            "word",
            "count",
            "words",
            "wordsLeft",
            "shakes",
            "cash",
            "constraints",
            "board",
            "band",
            "pocket",
            "zines",
            "logLength",
            "recorded",
          ],
          properties: {
            token: { type: ["string", "null"], format: "uuid" },
            kind: { type: "string", const: "tour" },
            seed: { type: "string", description: "Canonical Tour seed code (e.g. M3WJ5X or M3WJ5X-5R)." },
            rawSeed: { type: "string" },
            size: { type: "integer", enum: [4, 5, 6] },
            remix: { type: "boolean" },
            phase: { type: "string", enum: ["play", "shop", "milestone", "over"] },
            city: { type: "integer", minimum: 1 },
            cityName: { type: "string" },
            gig: { type: "integer", minimum: 1, maximum: 3 },
            gigName: { type: "string" },
            won: { type: "boolean" },
            score: { type: "integer" },
            goal: { type: "integer" },
            total: { type: "integer" },
            best: { type: "integer" },
            word: { type: "string" },
            count: { type: "integer" },
            words: { type: "array", items: { type: "string" } },
            wordsLeft: { type: "integer", minimum: 0, maximum: 5 },
            shakes: { type: "integer", minimum: 0 },
            cash: { type: "integer", minimum: 0 },
            chain: { type: "integer", minimum: 0 },
            last: { type: ["string", "null"] },
            lastScore: { type: "integer" },
            constraints: {
              type: "object",
              properties: {
                boss: { type: ["object", "null"] },
                marks: { type: "array", items: { type: "string" } },
                hunt: { type: ["object", "null"] },
                blackout: { type: "integer" },
                swept: { type: "boolean" },
                quaked: { type: "boolean" },
                upcomingBill: { type: "array", items: { type: "object" } },
              },
            },
            board: { type: "array", items: ref("TourTile") },
            band: { type: "array", items: { type: "object" } },
            pocket: { type: "array", items: { type: "object" } },
            zines: { type: "array", items: { type: "object" } },
            shop: { type: ["object", "null"] },
            loot: { type: ["object", "null"] },
            bagCount: { type: "integer" },
            reserveCount: { type: "integer" },
            stats: { type: ["object", "null"] },
            logLength: { type: "integer", minimum: 0, maximum: maxTourReplayActions },
            log: { type: "array", items: { type: "array" } },
            recorded: { type: "boolean" },
          },
        },
        TourActionRequest: {
          type: "object",
          required: ["action"],
          properties: {
            key: { type: "string" },
            action: {
              type: "string",
              enum: ["play", "shake", "use", "discard", "buy", "reroll", "move", "sell", "next"],
            },
            path: ref("TilePath"),
            pins: {
              type: "array",
              maxItems: 4,
              items: { type: "integer", minimum: 0, maximum: 35 },
              description: "For `shake`: up to 4 tile indices to keep pinned.",
            },
            slot: { type: "integer", minimum: 0, description: "Band or pocket slot index for `use`, `discard`, `move`, `sell`." },
            targets: {
              type: "array",
              minItems: 1,
              maxItems: 2,
              items: { type: "integer", minimum: 0, maximum: 35 },
              description: "For `use`: 1 or 2 board tile indices required by the cutout.",
            },
            index: { type: "integer", minimum: 0, description: "For `buy`: Merch Table shop item index." },
            pick: { type: "integer", minimum: 0, description: "For `buy` on a Type Pack: chosen letter index (0–2)." },
            dir: { type: "integer", description: "For `move`: signed slot offset (e.g. -1 or 1)." },
            includeLog: { type: "boolean", default: true },
          },
        },
        PartyRoomView: {
          type: "object",
          required: ["code", "version", "now", "me", "host", "players", "roundId", "phase", "round", "settings", "board", "words"],
          properties: {
            code: { type: "string", pattern: "^[A-Z0-9]{4}$" },
            version: { type: "integer" },
            now: { type: "integer" },
            me: { type: "integer" },
            host: { type: "integer" },
            players: { type: "array", items: { type: "object" } },
            roundId: { type: "integer" },
            phase: { type: "string", enum: ["lobby", "playing", "reveal"] },
            round: { type: "integer" },
            settings: ref("ClassicSettings"),
            board: { type: "array", items: { type: "string" } },
            originalBoard: { type: "array", items: { type: "string" } },
            starts: { type: "integer" },
            ends: { type: "integer" },
            quakeAt: { type: "integer" },
            quaked: { type: "boolean" },
            gold: { type: "integer" },
            bountyLength: { type: "integer" },
            bountyWord: { type: "string" },
            bountyPath: { type: "array", items: { type: "integer" } },
            words: { type: "array", items: ref("ScoredWord") },
          },
        },
        TableCommand: {
          type: "object",
          required: ["type"],
          properties: {
            key: { type: "string", format: "uuid", description: "Guest UUID v4 player key (or pass via X-Frantic-Key / Bearer)." },
            type: {
              type: "string",
              enum: ["create", "join", "cats", "settings", "start", "sync", "word", "finish", "next", "rematch", "remove", "leave"],
            },
            code: { type: "string", description: "4-character room code (required for every command except `create`)." },
            name: { type: "string", minLength: 1, maxLength: 24 },
            cat: { type: "integer", minimum: 0, maximum: 23 },
            automatic: { type: "boolean" },
            settings: ref("ClassicSettings"),
            roundId: { type: "integer" },
            path: ref("TilePath"),
            quaked: { type: "boolean" },
            seat: { type: "integer", minimum: 0, maximum: 23 },
          },
        },
        AccountCommand: {
          type: "object",
          required: ["type"],
          properties: {
            key: { type: "string", description: "Guest UUID v4 or `member.<userId>` (or pass via X-Frantic-Key / Bearer)." },
            type: {
              type: "string",
              enum: [
                "today",
                "start",
                "sync",
                "word",
                "finish",
                "leaders",
                "history",
                "record",
                "share",
                "restore",
                "link",
                "signout",
                "profile",
                "resetProfile",
                "friends",
                "rotateLink",
                "invite",
                "accept",
                "decline",
                "cancelInvite",
                "removeFriend",
                "reminder",
                "setReminder",
                "disableReminder",
                "testPush",
              ],
            },
            day: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
            zone: { type: "string", description: "IANA time zone (defaults to UTC)." },
            path: ref("TilePath"),
            rulesetVersion: { type: "integer", enum: [1, dailyVersion] },
            scope: { type: "string", enum: ["everyone", "friends"] },
            page: { type: "integer", minimum: 0 },
            kind: { type: "string", enum: ["solo", "party", "tour"] },
            token: { type: "string" },
            seed: { type: "string" },
            log: { type: "array", items: { type: "array" } },
            handle: { type: "string" },
            name: { type: "string" },
            cat: { type: "integer", minimum: 0, maximum: 23 },
            look: { type: "array", items: { type: "integer" } },
            link: { type: "string" },
            score: { type: "string" },
            id: { type: "string" },
            device: { type: "string", format: "uuid" },
          },
        },
        TicketResponse: {
          type: "object",
          required: ["id", "kind", "card", "url", "imageUrl"],
          properties: {
            id: { type: "string", pattern: "^[a-f0-9]{32}$" },
            kind: { type: "string", enum: ["daily", "tour"] },
            card: { type: "object" },
            url: { type: "string", format: "uri" },
            imageUrl: { type: "string", format: "uri" },
          },
        },
      },
    },
    paths: {
      "/openapi.json": {
        get: {
          tags: ["Discovery"],
          operationId: "getOpenApiSpec",
          summary: "Get OpenAPI 3.1 contract",
          responses: {
            200: { description: "OpenAPI 3.1.0 JSON document.", content: json({ type: "object" }) },
          },
        },
      },
      "/llms.txt": {
        get: {
          tags: ["Discovery"],
          operationId: "getLlmsTxt",
          summary: "Get agent-readable API overview",
          responses: {
            200: { description: "Plain-text guide for agents.", content: { "text/plain": { schema: { type: "string" } } } },
          },
        },
      },
      "/api/health": {
        get: {
          tags: ["Discovery"],
          operationId: "getHealth",
          summary: "Service health and release SHA",
          responses: {
            200: {
              description: "Healthy service status.",
              content: json({
                type: "object",
                required: ["service", "status", "release"],
                properties: {
                  service: { type: "string", const: "frantic" },
                  status: { type: "string", const: "ok" },
                  release: { type: "string" },
                  reminders: { type: ["object", "null"] },
                },
              }),
            },
          },
        },
      },
      "/api/catalog": {
        get: {
          tags: ["Discovery"],
          operationId: "getCatalog",
          summary: "Static game rules, cats, Tour bandmates, headliners, cutouts, finishes, and scoring tables",
          responses: {
            200: { description: "Full game metadata catalog.", content: json({ type: "object" }) },
          },
        },
      },
      "/api/solo/runs": {
        get: {
          tags: ["Solo"],
          operationId: "listSoloRuns",
          summary: "List caller's Classic Solo runs",
          parameters: [
            ...keyParameters,
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
          ],
          responses: {
            200: { description: "Caller's Solo runs.", content: json({ type: "object", properties: { runs: { type: "array", items: { type: "object" } } } }) },
            400: errorResponse("Missing or invalid key."),
            401: errorResponse("Session expired."),
          },
        },
        post: {
          tags: ["Solo"],
          operationId: "createSoloRun",
          summary: "Start a new Classic Solo run",
          parameters: keyParameters,
          requestBody: {
            required: false,
            content: json({
              type: "object",
              properties: {
                key: { type: "string" },
                settings: ref("ClassicSettings"),
                seed: { type: "string", pattern: "^[456]:\\d{1,10}$", description: "Optional deterministic seed." },
                countdownMs: { type: "integer", minimum: 0, maximum: 3000, default: 0 },
              },
            }),
          },
          responses: {
            201: { description: "Solo run created.", content: json({ type: "object", required: ["run"], properties: { run: ref("SoloRun") } }) },
            400: errorResponse("Invalid request or key."),
            401: errorResponse("Session expired."),
            409: errorResponse("Invalid settings or seed."),
          },
        },
      },
      "/api/solo/runs/{token}": {
        get: {
          tags: ["Solo"],
          operationId: "getSoloRun",
          summary: "Inspect Classic Solo board, constraints, timer, and words",
          parameters: [
            ...keyParameters,
            { name: "token", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          responses: {
            200: { description: "Current Solo run state.", content: json({ type: "object", required: ["run"], properties: { run: ref("SoloRun") } }) },
            404: errorResponse("Solo run not found."),
          },
        },
      },
      "/api/solo/runs/{token}/words": {
        post: {
          tags: ["Solo"],
          operationId: "submitSoloWord",
          summary: "Submit a tile path in a Classic Solo run",
          parameters: [
            ...keyParameters,
            { name: "token", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          requestBody: {
            required: true,
            content: json({
              type: "object",
              required: ["path"],
              properties: {
                key: { type: "string" },
                path: ref("TilePath"),
                quaked: { type: "boolean" },
              },
            }),
          },
          responses: {
            200: {
              description: "Word accepted and scored.",
              content: json({
                type: "object",
                required: ["entry", "run"],
                properties: { entry: ref("ScoredWord"), run: ref("SoloRun") },
              }),
            },
            404: errorResponse("Solo run not found."),
            409: errorResponse("Illegal path, unknown word, duplicate, or timer expired."),
          },
        },
      },
      "/api/solo/runs/{token}/finish": {
        post: {
          tags: ["Solo"],
          operationId: "finishSoloRun",
          summary: "Finalize a Classic Solo run and record it to Moneyball stats",
          parameters: [
            ...keyParameters,
            { name: "token", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          requestBody: {
            required: false,
            content: json({ type: "object", properties: { key: { type: "string" } } }),
          },
          responses: {
            200: {
              description: "Solo run settled, replay seed revealed, and recorded to account history.",
              content: json({ type: "object", required: ["run"], properties: { run: ref("SoloRun") } }),
            },
            404: errorResponse("Solo run not found."),
            409: errorResponse("Run cannot be finished yet."),
          },
        },
      },
      "/api/tour/runs": {
        get: {
          tags: ["Tour"],
          operationId: "listTourRuns",
          summary: "List caller's Tour runs",
          parameters: [
            ...keyParameters,
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
          ],
          responses: {
            200: { description: "Caller's Tour runs.", content: json({ type: "object", properties: { runs: { type: "array", items: { type: "object" } } } }) },
          },
        },
        post: {
          tags: ["Tour"],
          operationId: "createTourRun",
          summary: "Start a new seeded or random Tour roguelike run",
          parameters: keyParameters,
          requestBody: {
            required: false,
            content: json({
              type: "object",
              properties: {
                key: { type: "string" },
                seed: { type: "string", description: "Optional canonical Tour code (e.g. M3WJ5X or M3WJ5X-5R)." },
                size: { type: "integer", enum: [4, 5, 6], default: 4 },
                remix: { type: "boolean", default: false },
                includeLog: { type: "boolean", default: true },
              },
            }),
          },
          responses: {
            201: { description: "Tour run created.", content: json({ type: "object", required: ["run"], properties: { run: ref("TourRun") } }) },
            409: errorResponse("Invalid Tour seed or setup."),
          },
        },
      },
      "/api/tour/runs/{token}": {
        get: {
          tags: ["Tour"],
          operationId: "getTourRun",
          summary: "Inspect Tour board, headliner constraints, band, pocket, zines, shop, and action log",
          parameters: [
            ...keyParameters,
            { name: "token", in: "path", required: true, schema: { type: "string", format: "uuid" } },
            { name: "includeLog", in: "query", schema: { type: "boolean", default: true } },
            { name: "billDepth", in: "query", schema: { type: "integer", minimum: 1, maximum: 8, default: 3 } },
          ],
          responses: {
            200: { description: "Current Tour run state.", content: json({ type: "object", required: ["run"], properties: { run: ref("TourRun") } }) },
            404: errorResponse("Tour run not found."),
          },
        },
      },
      "/api/tour/runs/{token}/preview": {
        post: {
          tags: ["Tour"],
          operationId: "previewTourWord",
          summary: "Non-mutating Balatro score preview for a candidate tile path",
          parameters: [
            ...keyParameters,
            { name: "token", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          requestBody: {
            required: true,
            content: json({
              type: "object",
              required: ["path"],
              properties: { key: { type: "string" }, path: ref("TilePath") },
            }),
          },
          responses: {
            200: {
              description: "Exact score breakdown or null if invalid.",
              content: json({
                type: "object",
                required: ["valid", "preview"],
                properties: { valid: { type: "boolean" }, preview: { type: ["object", "null"] } },
              }),
            },
            404: errorResponse("Tour run not found."),
          },
        },
      },
      "/api/tour/runs/{token}/actions": {
        post: {
          tags: ["Tour"],
          operationId: "applyTourAction",
          summary: "Execute a Tour action (play, shake, use, discard, buy, reroll, move, sell, next)",
          parameters: [
            ...keyParameters,
            { name: "token", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          requestBody: {
            required: true,
            content: json(ref("TourActionRequest")),
          },
          responses: {
            200: {
              description: "Action applied; returns step result and updated Tour run.",
              content: json({
                type: "object",
                required: ["result", "run"],
                properties: { result: { type: "object" }, run: ref("TourRun") },
              }),
            },
            404: errorResponse("Tour run not found."),
            409: errorResponse("Illegal action in current phase or insufficient cash/shakes."),
          },
        },
      },
      "/api/tour/runs/{token}/finish": {
        post: {
          tags: ["Tour"],
          operationId: "finishTourRun",
          summary: "Finalize/record a Tour run into Moneyball stats and optionally mint a verified share ticket",
          parameters: [
            ...keyParameters,
            { name: "token", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          requestBody: {
            required: false,
            content: json({
              type: "object",
              properties: {
                key: { type: "string" },
                share: { type: "boolean", default: false, description: "When true, verifies the full action log via verifyTourReplay and mints a /tour/:id ticket." },
                includeLog: { type: "boolean", default: true },
              },
            }),
          },
          responses: {
            200: {
              description: "Tour run finalized and recorded.",
              content: json({
                type: "object",
                required: ["run"],
                properties: { run: ref("TourRun"), ticket: { type: "object" } },
              }),
            },
            404: errorResponse("Tour run not found."),
          },
        },
      },
      "/api/table": {
        post: {
          tags: ["Party"],
          operationId: "postTableCommand",
          summary: "Multiplayer Party room lifecycle (2P–24P): create, join, cats, settings, start, sync, word, finish, next, rematch, remove, leave",
          parameters: keyParameters,
          requestBody: {
            required: true,
            content: json(ref("TableCommand")),
          },
          responses: {
            200: {
              description: "Room state snapshot (or null on leave, or cat availability on cats).",
              content: json({
                type: "object",
                required: ["room"],
                properties: { room: { oneOf: [ref("PartyRoomView"), { type: "object" }, { type: "null" }] } },
              }),
            },
            400: errorResponse("Invalid request, room code, or missing guest key."),
            409: errorResponse("Rule violation (taken name/cat, host-only action, duplicate word, time expired)."),
            429: errorResponse("Rate limit exceeded."),
          },
        },
      },
      "/api/account": {
        post: {
          tags: ["Daily", "Account"],
          operationId: "postAccountCommand",
          summary: "Daily puzzle, Moneyball stats/history, leaderboard, friends, profile, share tickets, and push reminders",
          description:
            "Unified Ledger endpoint supporting Daily (`today`, `start`, `sync`, `word`, `finish`, `leaders`, `share`), private stats & history (`history`, `record`), profiles (`profile`, `resetProfile`), friends (`friends`, `rotateLink`, `invite`, `accept`, `decline`, `cancelInvite`, `removeFriend`), reminders (`reminder`, `setReminder`, `disableReminder`, `testPush`), and account linking (`restore`, `link`, `signout`). Finished Daily responses include the deterministic `seed` and `possible` word count.",
          parameters: keyParameters,
          requestBody: {
            required: true,
            content: json(ref("AccountCommand")),
          },
          responses: {
            200: {
              description: "Command payload wrapped in `{ room }`.",
              content: json({ type: "object", required: ["room"], properties: { room: { type: "object" } } }),
            },
            400: errorResponse("Unknown command or missing key."),
            401: errorResponse("Signed-in session expired or retired guest key."),
            409: errorResponse("Rule violation."),
            429: errorResponse("Rate limit exceeded."),
          },
        },
      },
      "/api/replay/daily": {
        post: {
          tags: ["Replay"],
          operationId: "replayDaily",
          summary: "Deterministically replay and verify a Daily puzzle seed and timed path inputs",
          requestBody: {
            required: true,
            content: json({
              type: "object",
              required: ["seed", "inputs"],
              properties: {
                seed: { type: "string", description: "Daily seed (e.g. `4:1268`) or JSON board array for rulesetVersion 1." },
                rulesetVersion: { type: "integer", enum: [1, dailyVersion], default: dailyVersion },
                inputs: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["path", "elapsed"],
                    properties: {
                      path: ref("TilePath"),
                      elapsed: { type: "integer", minimum: 0, maximum: 119999 },
                    },
                  },
                },
              },
            }),
          },
          responses: {
            200: { description: "Verified Daily replay result.", content: json({ type: "object" }) },
            400: errorResponse("Invalid request."),
            409: errorResponse("Illegal seed, board, or move."),
          },
        },
      },
      "/api/replay/tour": {
        post: {
          tags: ["Replay"],
          operationId: "replayTour",
          summary: "Deterministically replay and SHA-256 verify a Tour seed and action log",
          requestBody: {
            required: true,
            content: json({
              type: "object",
              required: ["seed", "log"],
              properties: {
                seed: { type: "string", description: "Canonical Tour seed code (e.g. M3WJ5X or M3WJ5X-5R)." },
                log: {
                  type: "array",
                  maxItems: maxTourReplayActions,
                  items: { type: "array" },
                  description: "Recorded Tour action tuples: ['p', path], ['k', pins], ['u', slot, targets], ['d', slot], ['r'], ['b', idx, pick?], ['m', slot, dir], ['s', slot], ['n'].",
                },
              },
            }),
          },
          responses: {
            200: { description: "Verified Tour state, summary, and SHA-256 digest.", content: json({ type: "object" }) },
            400: errorResponse("Invalid or tampered Tour replay."),
          },
        },
      },
      "/api/replay/solo": {
        post: {
          tags: ["Replay"],
          operationId: "replaySolo",
          summary: "Deterministically replay and verify a seeded Classic Solo run",
          requestBody: {
            required: true,
            content: json({
              type: "object",
              required: ["seed", "inputs"],
              properties: {
                seed: { type: "string", pattern: "^[456]:\\d{1,10}$" },
                settings: ref("ClassicSettings"),
                inputs: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["path"],
                    properties: {
                      path: ref("TilePath"),
                      elapsed: { type: "integer", minimum: 0 },
                      quaked: { type: "boolean" },
                    },
                  },
                },
              },
            }),
          },
          responses: {
            200: { description: "Verified Solo replay result.", content: json({ type: "object" }) },
            400: errorResponse("Invalid request."),
            409: errorResponse("Illegal seed or move."),
          },
        },
      },
      "/api/tickets/daily/{id}": {
        get: {
          tags: ["Tickets"],
          operationId: "getDailyTicket",
          summary: "Inspect a verified Daily share ticket as JSON",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", pattern: "^[a-f0-9]{32}$" } }],
          responses: {
            200: { description: "Verified Daily score ticket.", content: json(ref("TicketResponse")) },
            400: errorResponse("Malformed ticket ID."),
            404: errorResponse("Ticket not found."),
          },
        },
      },
      "/api/tickets/tour/{id}": {
        get: {
          tags: ["Tickets"],
          operationId: "getTourTicket",
          summary: "Inspect a verified Tour share ticket (including replay seed) as JSON",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", pattern: "^[a-f0-9]{32}$" } }],
          responses: {
            200: { description: "Verified Tour score ticket.", content: json(ref("TicketResponse")) },
            400: errorResponse("Malformed ticket ID."),
            404: errorResponse("Ticket not found."),
          },
        },
      },
      "/api/telemetry": {
        get: {
          tags: ["Discovery"],
          operationId: "getTelemetryStatus",
          summary: "Check whether production telemetry is enabled on this origin",
          responses: {
            200: {
              description: "Telemetry feature flags.",
              content: json({
                type: "object",
                required: ["metrics", "errors"],
                properties: { metrics: { type: "boolean" }, errors: { type: "boolean" } },
              }),
            },
          },
        },
        post: {
          tags: ["Discovery"],
          operationId: "postTelemetryEvent",
          summary: "Submit an anonymous client funnel or error event (production only)",
          requestBody: { required: true, content: json({ type: "object" }) },
          responses: {
            204: { description: "Accepted or ignored on non-production origins." },
            400: errorResponse("Invalid payload."),
          },
        },
      },
      "/api/auth/{route}": {
        get: {
          tags: ["Account"],
          operationId: "getAuthRoute",
          summary: "Better Auth GET routes (get-session, magic-link/verify, passkey options)",
          parameters: [
            {
              name: "route",
              in: "path",
              required: true,
              schema: {
                type: "string",
                enum: [
                  "get-session",
                  "magic-link/verify",
                  "passkey/generate-register-options",
                  "passkey/generate-authenticate-options",
                ],
              },
            },
          ],
          responses: {
            200: { description: "Better Auth response." },
            404: errorResponse("Unknown auth route."),
            503: errorResponse("Accounts unavailable in this environment."),
          },
        },
        post: {
          tags: ["Account"],
          operationId: "postAuthRoute",
          summary: "Better Auth POST routes (sign-in/magic-link, passkey verify, sign-out)",
          parameters: [
            {
              name: "route",
              in: "path",
              required: true,
              schema: {
                type: "string",
                enum: [
                  "sign-in/magic-link",
                  "passkey/verify-registration",
                  "passkey/verify-authentication",
                  "sign-out",
                ],
              },
            },
          ],
          requestBody: { required: false, content: json({ type: "object" }) },
          responses: {
            200: { description: "Better Auth response." },
            403: errorResponse("Fresh sign-in required for passkey registration."),
            404: errorResponse("Unknown auth route."),
            429: errorResponse("Rate limit exceeded."),
            503: errorResponse("Accounts unavailable in this environment."),
          },
        },
      },
    },
  };
}

export function openapiResponse(request) {
  if (request.method !== "GET" && request.method !== "HEAD")
    return Response.json({ error: "Method not allowed." }, { status: 405, headers: { Allow: "GET, HEAD" } });
  const origin = new URL(request.url).origin;
  return Response.json(openapiSpec(origin), {
    status: 200,
    headers: {
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

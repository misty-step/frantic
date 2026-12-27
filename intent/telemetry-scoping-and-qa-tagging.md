# Frantic PostHog Scoping, Pageviews & QA Tagging

1. Production events identify Frantic and the page kind while distinguishing QA and simulated visits.
2. Preview traffic stays local. Production failures reach Sentry when configured.

## Why
Frantic is already emitting ~179 live PostHog events per week (`game_opened`, `round_started`, `results_viewed`, `daily_preview`, multiplayer rooms), but Overmind Vitals reports `0` because `telemetry.js` omits `$host`, `project`, and `repo` on product events (only setting `repo` on `failure()`) and never emits `$pageview`.

## Desired Behavior
- Production Worker `frantic` already has `POSTHOG_API_KEY`, `POSTHOG_HOST`, and `SENTRY_DSN` bound as Cloudflare secrets.
- In `telemetry.js`, stamp EVERY PostHog event (browser and worker) with:
  - `$host: "frantic.mistystep.io"`
  - `project: "frantic"`
  - `repo: "misty-step/frantic"`
  - `environment: env.ENVIRONMENT || "production"`
- Suppress PostHog and Sentry emission when running on localhost, `127.0.0.1`, `*.workers.dev`, or non-production environments.
- When the browser sends `game_opened` through the existing first-party beacon (keeping static `/` served directly by Cloudflare Assets without extra Worker invocations), also emit `$pageview` (with `$pathname`) so Overmind Vitals displays both pageviews and game funnel steps accurately.
- Inspect the incoming HTTP `User-Agent` header for `MistyStep-Simulacra` or `MistyStep-QA` and tag those events with `traffic_source: "simulacra"` or `"qa"`.
- Verify Sentry envelope forwarding in `failure()` remains valid against `env.SENTRY_DSN`.

## Verification
- Update `test/telemetry.test.js` to assert `$host`, `project`, `repo`, `environment`, `$pageview` emission, non-production suppression, QA/Simulacra UA tagging, and Sentry envelope structure.
- After deploy to `https://frantic.mistystep.io`, verify live events appear under `frantic.mistystep.io` in PostHog and Overmind `/api/projects/misty-step/frantic/vitals` reports non-zero activity and connected Sentry.

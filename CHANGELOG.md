# Changelog

## v1.1.0 — 2026-12-19

- Tour shakes retry seeded deals for a playable board. A dead board gets a free stage crew sweep that clears burns, so no gig can be stranded.
- Scorched Earth says shakes skip burnt spaces. The gig console explains a crew sweep.
- Add `scripts/tour-cli.mjs`, a headless Tour for agents, and `scripts/tour-audit.mjs`, a 500-seed softlock and balance sweep with a per-cat lab. Remove `scripts/tour-balance.mjs`.
- Add a wild-aware path finder in `rules.js`. Seeded deals are unchanged.
- Publish `docs/tour-balance-audit.md` and three blind Simulacra personas.

## v1.0.0 — 2026-12-18

- Select Saturday’s 5×5 Daily by calendar date, retaining frozen puzzle rules on resume.
- Count distinct found and missed spellings from the recap’s combined board solutions.
- Add optional same-origin PostHog and Sentry reporting with filtered fields and release tags.
- Include encrypted Daily pushes, subscription repair and bounded rejection diagnostics from master.

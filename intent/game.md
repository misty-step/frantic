# Frantic — Daily Word Hunt & Self-Healing Operations

Frantic (`https://frantic.mistystep.io`) is a fast, joyful word hunt played with friends on phones and desktop.

## Promises
1. **Reliable Daily Push Reminders:** Players who opt into daily reminders receive their scheduled local-time push reliably on iOS Safari, macOS, Android, and desktop Chrome (encrypting daily payloads cleanly via AES-128-GCM matching the verified test-push flow, logging non-2xx push diagnostics).
2. **Playful Daily Variants:** Daily puzzles stay primarily classic 4×4, while occasionally introducing a clearly badged variant day (e.g., 5×5 board or playful bonus/tile modifier) to keep the daily ritual fresh.
3. **Clear Post-Game Word Summary:** The post-game summary makes at-a-glance progress unmistakable right beside the score (showing exact Found vs. Missed counts cleanly—e.g. `24 found · 61 missed`—while keeping Lexicon Goblin and the rest of the recap uncluttered).
4. **Panopticon Self-Healing Telemetry:** Production Worker and client capture PostHog product/funnel metrics and Sentry error events cleanly (gracefully dormant when secrets are unset, active when Cloudflare Worker secrets are configured) so Overmind can automatically triage logged production errors.
5. **Authorized Production Releases:** Verified changes on `master` are owner-authorized to deploy live to `https://frantic.mistystep.io` via Cloudflare Workers (`wrangler deploy`).

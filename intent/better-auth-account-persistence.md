# Better Auth Account Persistence (Anonymous-First Cross-Device Sync)

Add Better Auth parity to Frantic while preserving instant anonymous/local play seamlessly, letting players optionally sign in to sync daily streaks, tours, stats, and push preferences across phone and desktop.

1. Optional Better Auth email links and passkeys protect saved progress on D1.
2. Start as a guest immediately, merge across devices without duplicates or loss, then sign out into a private guest session.
3. The compact account controls follow the system theme live on phone and desktop.

## Outcomes

1. **Better Auth Integration (Misty Step Parity)**
   - Add `better-auth` (with passwordless email link and passkey support via `@better-auth/passkey` matching Misty Step conventions in `linejam`/`maelstrom`), backed cleanly by Cloudflare D1 with proper migrations and environment/secret hygiene (zero hardcoded secrets).
   - Replace/consolidate any ad-hoc standalone auth plumbing cleanly rather than running parallel competing auth stacks, keeping existing player records safe.

2. **Anonymous-First Play & Seamless Sync**
   - Playing immediately without an account must stay 100% frictionless — zero sign-in walls, zero latency regressions on game start, daily runs, or tours.
   - Optional sign-in links and merges local/anonymous progress into the player's account without wiping data: **daily streaks**, **tour completion & bests**, **stats/history**, and **push notification preferences** sync reliably across phone and desktop.
   - Clean sign-out returns to a safe anonymous state without breaking local gameplay or leaking another user's synced data.

3. **Quiet Auth UI & Universal Theme Rule**
   - Keep sign-in/account controls compact and unobtrusive in the existing UI chrome.
   - Default to OS `prefers-color-scheme`, react live to system theme changes, and verify crisp readability in **both Light and Dark themes** on desktop (`1280px+`) and mobile (`390px`).

## Verification & Done Criteria
- Automated tests pass on the Boat worker covering anonymous play, Better Auth session lifecycle, local→account merge for streaks/tours/stats/push prefs, and idempotent re-sync.
- Inspect real screenshots in **both Light and Dark themes** on desktop (`1280px+`) and mobile (`390px`).
- Require an independent blind reviewer with fresh context before merging/releasing.

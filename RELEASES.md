# Release notes and films

A visitor deciding whether to play and a returning player looking for changes have different questions. Give each one a permanent destination.

| Destination | Question | What to publish | When to revisit |
| --- | --- | --- | --- |
| Product homepage | Why would I play this? | A 20–30 second overview. Show one full interaction, the payoff and how to start. | Watch it at each milestone. Refresh when the promise, first steps or visual identity change. |
| `/releases` | What did I miss? | Dated entries, newest first, with a short lead, up to three highlights and a link to the full notes. | Each user-visible release. Group small fixes into one entry. |
| `/releases/<slug>` | How does this update work? | A shareable article, concrete steps, source link and a 30–60 second film for substantial updates. | Keep the URL stable. Correct errors in place and date substantive corrections. |
| `/releases.xml` | How can I keep up? | An RSS item with the article URL as its permanent ID. | The same catalog publishes the page and feed together. |

Frantic’s homepage shows why shared words cancel. The Friends film follows one score from a challenge to a rematch. The Tour film follows a solo run to Brooklyn. Its QR code and article link open the same tour shown in the film. Each film has one job. A small change can ship as text alone.

## Make the next one

1. Start with a verified release and the last published milestone. Read the change history, play the shipped flow, and write one sentence explaining what a person can now do. Capture the source revision, date, actual entry point and an outcome that can be shown on screen.
2. Write the article first. Front-load the three most useful changes. Say where to tap, what happens next, and any limits that affect a player. Keep the rest available to readers who skip the film.
3. Choose one story. Open on the payoff, demonstrate the new action, show its consequence, and end with one invitation. Keep a consistent cast and scores throughout. For a solo run, use one replayable code from opening move to curtain call. Use demo accounts, never real private sessions. Route example codes to a safe public destination and label them.
4. Capture the running product. Record clean shots and keep the source assets and exact revision. Animate the interaction, let important text hold, and give each product its own typography, palette, motion and sound. Cut a 16:9 and a 9:16 composition from the same timeline. Check both muted and with sound.
5. Export 1080p masters, lighter fast-start H.264/AAC MP4s, a legible still for each orientation, a wide social preview, timed WebVTT captions and an editable project with its assets, licenses and render instructions. Keep a human-readable copy of the notes. Check the archive renders on a clean machine.
6. Watch both cuts on a phone-sized and desktop screen. Test sound, captions, seeking, close and return, slow connections, readable notes without scripts and a failed-video path. An independent viewer should be able to tell you what changed and how to try it. Verify the QR destination from the compressed export.

## Store and publish

Use a playback bucket per product and a separate private archive. Keep both buckets closed to direct public access. The product Worker receives only the playback binding. A small catalog maps published film URLs to exact objects. An upload by itself cannot publish a movie.

Frantic uses [releases.js](releases.js) as the editorial source. Keep the notes, date, source revision, preview and captions in Git. Use a real GitHub release tag for `version` when one exists. For untagged history link the actual commit. Never invent version numbers. A text entry omits `film`.

Prepare a directory outside the checkout with these exact filenames.

| Files | Purpose |
| --- | --- |
| `wide.mp4`, `vertical.mp4` | Public playback renditions after publication |
| `master-wide.mp4`, `master-vertical.mp4` | High-quality exports for recuts |
| `source.zip` | Editable project, captures, music, assets and instructions |
| `cover-wide.jpg`, `cover-vertical.jpg` | Distribution artwork |
| `poster.jpg`, `captions.vtt`, `notes.md` | Web preview, captions and release text |

From the repo root with dependencies installed, use a new slug for each release. Substitute the new path and slug below. Local playback needs only the two playback files.

```sh
node scripts/release-media.mjs my-update /path/to/package --plan
node scripts/release-media.mjs my-update /path/to/package --local
node scripts/release-media.mjs my-update /path/to/package --remote > /path/to/inventory.json
```

The remote command writes only the named files. It reads each back, compares SHA-256 and writes a manifest last. Retain the resulting inventory with the release record. Content-based filenames let you correct an export without replacing previously published bytes. Add the verified playback filenames and duration to the catalog. Copy the poster and captions to `public/films/<slug>.jpg` and `public/films/<slug>.en.vtt`. Preserve old files. Keep the homepage trailer selection independent.

Use a local Worker with both playback copies seeded for each entry. Run `npm test`, `node scripts/releases.mjs` and `node scripts/trailer.mjs http://localhost:8787` before deployment. Use a Chrome build with H.264 support. After publishing, verify both cuts and a two-byte range request, open the exact permalink, test the share payload and read the feed. Confirm the homepage still plays its featured overview. Roll back a broken deployment to the previous Worker and keep the stored media for recovery.

### Recover an edit

The private manifest records the bucket, key, original filename, byte count and full checksum for every file. Retrieve the manifest and then each required object with authorized Wrangler access. Compare each download to its checksum. The public app cannot fetch these manifests.

| Film | Manifest in `frantic-release-archive` |
| --- | --- |
| Copy Cats | `launch/manifest-571d0f27c95bb7c5.json` |
| The Friends Update | `friends/manifest-a2e980f72735e133.json` |
| Frantic goes on Tour | `tour/manifest-425c8b5891271120.json` |

```sh
npx wrangler r2 object get frantic-release-archive/friends/manifest-a2e980f72735e133.json --remote --file friends.json
```

## Get the word out

Publish the product page first. Share the **article URL** so a forwarded link still has context, accessible notes and a way to play. Use the product footer and RSS for discovery. A studio directory can link to the canonical feed. Avoid a duplicate archive.

For a social launch, give the person posting a ready-to-upload MP4, thumbnail and one short draft with the permalink. Use the portrait cut for full-screen mobile placement and the wide cut for landscape placements. Publish only through approved channels. Keep release marketing separate from player reminder and friend-alert preferences.

Judge the overview by whether a new visitor gets into a game. Judge a release by whether returning players try the demonstrated feature. Where opted-in measurement already exists, compare play starts, completion and feature use at the next milestone. Record what was confusing and adjust the next film.

## Applying this to another Misty Step product

Reuse the two destinations, article structure, package names and verification steps. Substitute the product’s storage, artwork, sign-in rules and real user journey. Respect the project’s own publishing policy. Projects with an established release feed should enrich that feed and keep existing links working.

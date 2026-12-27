# Copycat Mark: Clean Bold Cat Background

1. The real, unadorned Copycat identifies Frantic from a tiny tab to a shared poster in both themes.

## Why
Phaedrus reviewed the Frantic Copycat mark playground (`https://frantic-copycat-marks-7f92aa.overmind-labs.pages.dev`, run `7f92aa081bd068c74ff3ab0a1b7a3d1beb1fe0a7ec4961919cf111f2da6cfe19`) and chose the cleanest, boldest direction: strip the glasses and crown — just the clean, bold Copycat cutout in the background.

## User Story
As a player seeing Frantic in a browser tab, phone home screen, nav bar, Daily scorecard, or shared link:
1. I recognize Frantic immediately from the real Copycat artwork — clean, bold, unencumbered by glasses, crowns, letter-F monograms, or drawn cartoon substitutes.
2. The mark reads crisply at tiny favicon sizes (`16px`, `32px`), app/touch icon sizes, and desktop/phone navigation lockups.
3. The mark and its background feel intentional and high-contrast in both Light and Dark themes (defaulting to OS `prefers-color-scheme` and reacting live to theme changes).

## Constraints & Scope
- Use the existing real Copycat cutout artwork (`public/copy-cats.webp` / cat assets) with zero glasses, zero crown, zero letter F, and zero redrawn cartoon cat.
- Keep existing gameplay, Tour, Daily Puzzle, Moneyball Stats, calm cat hover polish, release notes, and OS-default Light/Dark theme behavior intact.
- Ship the refined mark across the app icons/favicons, manifest/touch icons, nav/header lockup, and any live mark placements where the Copycat emblem appears, keeping Manaburn/Parlor current if touched.

## Acceptance Criteria
- All automated tests pass cleanly.
- Independent blind verification (fresh context) inspects live desktop (`1280px`) and phone (`390px`) screenshots in both Light and Dark themes, confirming clean cat-only mark legibility (no glasses, no crown), crisp `16px`/`32px` favicon crops, and no visual regressions to the homepage, board, or Daily score poster.
- Deployed live to `https://frantic.mistystep.io` with a semantic tag and plain-language release notes.

# Frantic Homepage Cat Hover & Subtle Backdrop Polish

1. The cover lifts calmly on hover and stays still with reduced motion.
2. The textured backdrop keeps the actions readable in light and dark.

## Why
Phaedrus playtested live `Frantic v1.4.0` and spotted two small homepage visual rough edges (`U75`):
1. Hovering the cat artwork on the homepage triggers an overly frantic / jumpy hover motion ("goes crazy").
2. The homepage background feels slightly flat and could benefit from a subtle, richer atmospheric texture/depth that still keeps the bright Manaburn game energy legible.

## User Story
As a player landing on `https://frantic.mistystep.io`:
1. Hovering the homepage cat(s) gives a calm, crisp, tactile micro-lift (playful and controlled, never jittering or oscillating wildly — and strictly respecting `prefers-reduced-motion: reduce`).
2. The homepage canvas has subtle, cohesive tonal depth/texture behind the stage without hurting contrast or cluttering the daily puzzle CTA, Tour, or Moneyball Stats entry points.

## Business Rules
- Refresh `@misty-step/manaburn` and `@misty-step/parlor` from latest `master` if needed.
- Preserve all existing Tour, Daily Puzzle, daily push reminder (`16:00Z`), Moneyball Stats, Score Calculator, and Light/Dark OS-default theme behavior unchanged.

## Acceptance Criteria
- Automated tests pass cleanly.
- Independent blind verification confirms calm controlled cat hover behavior and refined backdrop in Light & Dark at `1280px` and `390px` before settle and deploy.

# Frantic Tactile Juice: Zero-File Adaptive WebAudio Synth, Combo Hitstop & Verified Share Cards

1. Gesture-gated WebAudio respects stored mute and volume.
2. Combo impact affects presentation alone and respects reduced motion.
3. Only verified saved scores determine shared images.

## Why
Phaedrus's favorite player feedback on Frantic highlighted how fun combos already are (*"Bounty Cat x Copy Cat combo is too broken"*), while asking for even richer Balatro-caliber animations, feel, and shareability. Inspired by `tibo.dog` (`X:2117043478140276847`) and `gamedev-cheatsheet` (`X:2116601766410326177`), let's level up Frantic's tactile game feel and share cards cleanly without touching core game-state determinism.

## User Stories & Experience
1. **Zero-File Adaptive WebAudio Synth:** Synthesize crisp, delightful procedural sound effects and an optional subtle adaptive combo-pitch/harmonic pulse purely in WebAudio (zero external MP3 assets!), cleanly gated on first user gesture with an accessible mute/volume toggle remembered across sessions.
2. **Balatro-Grade Combo Hitstop & Impact Frames:** High-scoring words, multiplier procs, Pin/Shake triggers, and big cat synergies land with crisp micro-hitstop / impact frames and animated score-step popups — **strictly decoupled from core simulation ticks** so visual hitstop can never affect scoring determinism, and cleanly disabled under `prefers-reduced-motion: reduce`.
3. **Verified-Score Dynamic `og:image` Share Cards:** Sharing a Daily or Tour run generates a crisp, high-craft `og:image` preview card (score, word count, band cats, seed/date) rendered strictly from **server-verified saved run/score IDs** (never trusting spoofable URL query parameters!).

## Acceptance Criteria
- Automated tests verify: WebAudio synth initializes cleanly on gesture and respects mute; visual hitstop is strictly presentation-only with zero impact on deterministic game scoring; `og:image` endpoint returns a valid image strictly for stored verified run IDs and rejects/ignores untrusted score params.
- Independent blind verification inspects desktop (`1280px`) and mobile (`390px`) Light & Dark play, mute toggle, combo animation feel, and generated `og:image` share card before settle and deploy.

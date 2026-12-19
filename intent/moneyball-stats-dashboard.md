# Frantic "Moneyball" Full Stats Dashboard

Replace the bare-bones `My Games` modal in Frantic with a rich, joyful **"Moneyball" Stats** experience where players can dig deep into their performance across every mode:

- **Full-mode coverage:** Dedicated tabs/sections for **Tour Mode**, **Puzzles**, **Multiplayer**, and **Solo**, plus an **Overview** summary strip.
- **Deep Tour Mode analytics (persisted cleanly in local storage / account state):**
  - Tours played, completed (Brooklyn clears), win rate, current & best win streaks, farthest city reached, and per-city / per-headliner clear rates (including Scorched Earth, Short Circuit, The Censor, etc.).
  - Scoring records: highest Tour total, highest single gig, highest single word (with the word itself & band lineup!), average words per gig, longest word played, and word-length distribution (3 / 4 / 5 / 6 / 7+ letters).
  - Band & economy stats: most-hired cats, highest win-rate cats & pairings, total cash earned/spent, interest earned, and shakes used.
- **Puzzles, Multiplayer & Solo stats:** Games played, win/loss/draw record, best scores, average score, longest words, accuracy/completion rate, and a clean filterable recent match history (with board/word highlights where recorded).
- **Craft & usability:** Match Frantic's punk-zine halftone aesthetic across Light & Dark themes and desktop (1280px) + phone (390px), keep every stat card scannable (big numbers, concise labels, clean visual bars/breakdowns, zero dense text slabs), and never regress Tour gameplay, 12 persona cats, Balatro scoring cascade, or 0% softlocks.
- Verify cleanly in isolated blind review (`pass` or `nits`), merge to `master`, and deploy live to `https://frantic.mistystep.io/`.

# Tour UX Polish from Blind Simulacra Playtest #1 (Theo)

Close the four concrete UX friction points observed during Theo's 168-turn blind playtest of Frantic Tour v1.2.0 (`01d00eba`, 2026-12-19):

1. **Make the animation speed toggle unmistakably a speed control:**
   - Replace the bare `1×` / `2×` / `4×` badge (which players misread as their active word-score multiplier) with a clear speed icon (`»` / fast-forward icon) and/or `"1× SPEED"` label + tooltip so it is never confused with scoring multipliers.
2. **Prevent Merch Table rerolls from dealing the exact same two cats:**
   - When a player spends cash to reroll the Merch Table, exclude the currently displayed shop cats from the new draw whenever enough unowned cats remain in the pool (so spending $4 never returns the exact same two cats in swapped slots).
3. **Keep the cat inspector open while reordering your band:**
   - Clicking `← MOVE LEFT` or `MOVE RIGHT` inside the bandmate inspector must update the band order in place and keep the inspector dialog open on that same cat (with updated slot position and arrow enabled/disabled state) instead of closing the modal after every click.
   - Also keep the Previous/Next cycling arrows vertically anchored at a fixed position inside the inspector header so rapid cycling doesn't shift the button target as cat descriptions vary in height.
4. **Show Chain Cat's live state and break rule clearly:**
   - Add a live current-multiplier status badge on Chain Cat's inspector card (matching Pyro Cat's `"Next play +N mult"` readout) and state plainly on the card how chain stacks behave when a word breaks the chain.

Preserve Tour's 0% softlock guarantee, 12 persona-matched cats, earned bare Opening Gig, Balatro `Chips × Mult` scoring cascade, and Word-Length Score Table. Verify across desktop (1280px) and mobile (390px) Light/Dark in isolated blind review (`pass` or `nits`), then merge to `master` and deploy live to `https://frantic.mistystep.io/`.

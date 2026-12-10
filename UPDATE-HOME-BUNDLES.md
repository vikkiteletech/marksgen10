# Home page: Topper Kit section

New animated section on the landing page, placed right under "Start from zero. Watch what happens." The Features section and everything below it are unchanged.

## Files (copy over your repo, commit, push, hard refresh)
- `index.html` (changed): the new `<section id="bundles">` plus one stylesheet link and one script tag
- `home-bundles.css` (new): all styles, every class starts with `hb-`
- `home-bundles.js` (new): behaviour, does not touch `home.js`
- `tests/home-bundles.test.js` (new, optional)

No SQL to run.

## v2 changes
- Heading shortened to "Meet the Topper Kit." with one short line, spacing tightened so the section is shorter
- Snap section rebuilt: camera viewfinder, flash, scanning beam, handwritten answer, tick and circle marks, score ring, checklist and floating step-mark chips (looping, paused off screen, simplified on phones)

## What it shows
- Hero line, then a dark glass stage with the Topper Kit hub in the middle and the four pillars (Theory, Practice, Strategies, Tests) around it
- Desktop: connector wires that draw themselves from the hub to each card, with travelling light dots; cards tilt and glow with the mouse, and hovering a card lights its wire
- Phones: a vertical spine that fills as you scroll, with each pillar plugging into it; no tilt, no heavy blur, fewer floating symbols, subject cards become a swipe row
- Curiosity question strips, three themed subject cards, animated AI answer checker phone, "Ordinary prep vs the Topper Kit", final call to action

## Prices and states (read from your database, nothing is hard-coded)
- Admin > Bundles mode **Coming soon**: teaser (no prices), button says "Be first to open the Topper Kit"
- **Live**: real prices appear (complete bundle, "From" price per subject, savings), button says "Get the Topper Kit"
- **Hidden**: the whole section disappears from the home page
All buttons go to `/app#/bundles`.

## Performance
Every animation pauses while the section is off screen. `prefers-reduced-motion` turns the motion off. Tilt only runs on mouse devices.

## Notes
- The mini previews are labelled "Sample"; nothing claims numbers that are not real.
- The top menu was left as it is. To add a "Topper Kit" link, add `<a href="#bundles" data-scroll="bundles">Topper Kit</a>` inside `<nav class="mnav">`.
- `tests/guest.test.js` "new Telegram bot link" was already failing before this update.

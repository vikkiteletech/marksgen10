# OnlyBoards: Bundles (paid subject bundles + AI answer checker)

## Deploy in this order
1. **Supabase > SQL Editor:** run `supabase/18_bundles.sql` once (safe to run twice). Students see "Coming soon" straight away.
2. Copy the files in this zip over the same files in your repo (new: `bundles.js`, `bundles.css`, `bundlecat.js`, `api/_bundles.js`, the SQL file, a test and this note; changed: `app.html`, `app.js`, `admin.js`, `api/ai.js`). Commit, push, redeploy, hard refresh.
3. Vercel env `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` must already be set (they are, for the Telegram bot and AI tools).

## Admin panel > Bundles
- **Visibility:** *Coming soon* (students see the surprise page, you see everything), *Live* (students can buy and open), *Hidden* (menu item disappears for students). Also the price and one-line description of each bundle, and checks per student per day for the AI checker.
- **Upload:** pick subject, section and optional chapter, then choose one or many PDF/JPG/PNG/WebP files (50 MB each). "Free preview" lets any logged-in student open that file before buying.
- **Files:** open, rename, preview on/off, hide, delete.
- **Payments:** approve or reject UPI payments (revoke an approved one too). Uses the UPI id and QR from Settings.
- **Templates:** the AI checker has built-in rules for the 5 templates. Paste your own template text to make it follow yours instead.

## What students get
Sidebar group **Bundles** with Maths, Science, SST. Each subject page shows the price, UPI pay box and every section. Sections (per subject): 1-2 page notes, topper notes, formula sheet, theorems and proofs (Maths), biology diagrams, chemical reactions (Science), dates/terms and map work (SST), unskippable topics, top questions, competency questions, sample papers, PYQs, common mistakes, solution approach, 5 mocks and the answer templates.

Each answer template (numerical, maths, biology, chemistry, SST) shows its files plus the **AI answer checker**: question as text or photo, photo of the answer, then the full-marks answer written in that template, step-wise CBSE marking, what to fix, and what not to miss.

## Notes
- Access is enforced by the database and the server (storage rules and `has_bundle()`), not only the page. In Coming soon or Hidden mode students cannot read any bundle rows or files.
- A bundle with price 0 cannot be bought, so nothing is accidentally free.
- The amount on a payment is always set from the bundle's real price by the database.
- Tests: `node --test tests/bundles.test.js`. (`guest.test.js` "new Telegram bot link" already failed before this update; unrelated.)

---
# v2: prices per file, complete bundle, new overview page, animated subject pages

## Deploy
1. **Supabase > SQL Editor:** run `supabase/19_bundles_pricing.sql` once (after 18). Safe to run twice.
2. Copy `bundles.js`, `bundles.css`, `app.js`, the SQL file, the test and this note over your repo, push, redeploy, hard refresh.

## Pricing rules
- **Every file has its own price. The default is ₹0 = free** (any logged-in student can open it once bundles are live).
- A file with a price unlocks by buying **that file**, **its subject bundle** or the **complete bundle**.
- **Complete bundle = ₹499** (all three subjects, every file and the AI checker). Change it in Admin > Bundles > Visibility, "Complete".
- The AI answer checker is part of a subject bundle or the complete bundle (not sold per file), and always open to you.
- Set prices in Admin > Bundles > Files: the ₹ box on each file, or "Set price for section" / "Set price for every file in Maths". Upload also has a price box.
- Payments tab now shows what was bought (a file, a subject or the complete bundle).
- **Before going Live:** files you have not priced are free. Price the ones you want to sell first.

## New look
- New first menu item **All bundles**: animated hero with the ₹499 price, scrolling section strip, three tilting subject cards, what is inside, an animated AI checker demo, three steps and a final call to action.
- Each subject page has its own theme (Maths blue-violet, Science green-teal, SST orange-pink), floating symbols, spinning orb, animated section tiles with mouse glow, and buy buttons.

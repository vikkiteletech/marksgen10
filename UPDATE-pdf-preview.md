# PDF page: two floating page cards + animated title/description box

Only the PDF detail page changed (`#/pdf/<id>`, and the same page under `/study-material/...` and `/cbse/...`). No SQL, no new env variable, nothing else on the site touched.

| File | What changed |
|---|---|
| `app.js` | The sticky note is replaced by two cards + a title/description box. New code that draws page 1 and page 2. Nothing else. |
| `v8.css` | New `pdp-*` style rules added at the end. No existing rule was edited. |
| `app.html` | Only two version tags bumped (`app.js?v=pdp2`, `v8.css?v=pdp2`) so browsers load the new files. |
| `tests/pdfpreview.test.js` | 4 quick guard tests |

## How it works
- Two cards float gently, each with a tape strip and a "Page 1" / "Page 2" label. Below them, a box with an animated moving border holds the title, then the description, then type and subject.
- The pages are drawn from the real PDF with pdf.js, loaded only on this page (pinned 3.11.174 from jsDelivr). v2: drawn at about twice the size they are shown at (900 to 1600 px wide, lossless PNG) so they stay crisp on sharp phone and laptop screens, and the card area is a bit bigger. They are cached for the visit.
- Only files the person can already download get a preview (free, or paid and approved, or admin). Paid, not-yet-approved files show locked cards and the file is never requested. The preview uses the same private storage rules as Download and never counts as a download.
- If a PDF has 1 page, one card is shown. Landscape PDFs get a landscape layout. If the file can't be read, calm blank pages with lines stay (nothing breaks).
- Animations switch off for people who set "reduce motion".

## Steps
Copy the files over the repo (same folders), push to Git, wait for Vercel. No Supabase step.

# OnlyBoards SEO update v3: Yoast-style sitemaps

Only 3 files changed (plus this note). No design, CSS, app code, Supabase table or SQL changed. No new SQL to run.

| File | What changed |
|---|---|
| `api/sitemap.js` | Rewritten: Yoast-style index and sub-sitemaps |
| `vercel.json` | Sitemap rewrites: one rule for every `sitemap-*.xml`, plus `/sitemap.xsl` and `/robots.txt` |
| `tests/seo.test.js` | Sitemap tests updated (+1 new test for the 1000-URL split) |

## What it looks like now
`/sitemap.xml` (also `/sitemap_index.xml`) is the index. It lists, in this order, with a last-modified date on each:
1. `sitemap-pages.xml`: home + public pages
2. `sitemap-blog.xml`: blog list + every post (`/blog/<link name>`)
3. `sitemap-study-material.xml`: study-material hub, subject pages, type pages
4. `sitemap-study-mathematics.xml`, `-science`, `-social-science`, `-english`, `-hindi` (+ `-general` if a PDF has no subject): every PDF a guest can open, at `/study-material/<subject>/<chapter>/<type>/<title>-<id>`
5. `sitemap-cbse.xml`: CBSE hub, type pages and files
6. `sitemap-ai-tools.xml`

- An empty sub-sitemap is left out of the index by itself.
- A sub-sitemap with more than 1000 URLs continues in `-2`, `-3` (same limit as Yoast).
- Every date is a full timestamp (`2026-12-01T00:00:00+00:00`). No priority or changefreq (Google ignores them).
- Open any sitemap in a browser and you see a clean table (the `/sitemap.xsl` file). Google reads the raw XML.
- Sitemap files send `X-Robots-Tag: noindex, follow`, so the sitemap pages themselves do not show up in Google (Yoast does this too).
- Still automatic: a new post or free PDF appears within about 15 minutes. Drafts, paid and locked files are never listed.

## Steps
1. Copy these files over the repo, push to Git, wait for Vercel.
2. Open `https://example.com/sitemap.xml` and `/sitemap-study-mathematics.xml` to check.
3. Search Console > Sitemaps: submit only `sitemap.xml`. (If you already submitted the old one, nothing to remove: it is the same address, Google re-reads it.)

## Honest limits
- Not tested on real Vercel or Google. Tested with a fake Supabase: 134 of 135 tests pass (the 1 failing test, "new Telegram bot link replaces the old one", already fails on your repo). The XML and the browser view file were checked for valid format.
- The dates are the date a post or PDF was created, because the database keeps no "edited on" date. Editing a post does not change its sitemap date.

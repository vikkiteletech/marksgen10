# OnlyBoards SEO update (v2): Google tag + Analytics, Search Console, automatic sitemaps, clean URLs

This zip holds ONLY the changed or new files. Copy them over the repo (same folders, replace when asked). `config.js` is not touched. No design, colour, layout or CSS changed. The app code (`app.js`, `style.css`, ...) is not touched.

## Files
| File | What changed |
|---|---|
| `index.html`, `app.html` | Head only: Google Tag Manager (GTM-XXXXXXX, with the start event it needs) + Google Analytics 4 (G-XXXXXXXXXX) + noscript fallback. `index.html` also gets canonical, social tags, WebSite data. Nothing visible. |
| `api/sitemap.js` | `/sitemap.xml` + sub-sitemaps + `/robots.txt`, built live from Supabase |
| `api/seo.js` | Clean URLs (`/blog/my-post`, `/study-material/...`) with right title, description, canonical, breadcrumbs, structured data |
| `api/_seo.js` | Shared helpers |
| `vercel.json` | Rewrites for the URLs above |
| `admin.js` | One new field on the blog post form: "Link name" |
| `supabase/17_seo_slugs.sql` | Adds `posts.slug`, fills old posts. Safe to run twice, deletes nothing |
| `tests/seo.test.js` | 7 tests |

## Steps, in this order
1. Supabase > SQL Editor: run `supabase/17_seo_slugs.sql`.
2. Copy the files into the repo, commit, push. Vercel deploys.
3. No new Vercel environment variable is needed (SITE_URL is optional now: it is only used if it is your example.com address, otherwise `https://example.com` is used).
4. Open and check: `example.com/sitemap.xml`, `/sitemap-blog.xml`, `/robots.txt`.
5. Search Console: verify the domain (DNS TXT record) or, faster, add a "URL prefix" property `https://example.com/` and verify with the "Google Tag Manager" method (the tag is now live in the page). Then Sitemaps > add `sitemap.xml` > Submit. Then URL inspection > request indexing for the home page and one post.
6. Analytics: GA4 is now sent straight from the page code. In tagmanager.google.com open GTM-XXXXXXX and make sure it has NO GA4 / Google tag inside (the tags list must be empty), otherwise visits count twice. Check GA4 > Reports > Realtime while you open the site.
7. Optional: Search Console > Settings > Associations > link your GA4 property.

## Sitemaps (automatic)
New post or PDF appears by itself within about 15 minutes. Listed: home, public pages, blog, study material (subject, type, every PDF at `/study-material/<subject>/<chapter>/<type>/<title>-<id>`), CBSE material, AI tools. Never listed: paid or locked files, login, planner, analytics, leaderboard, account, admin.

## Honest limits
- Not tested against real Google, Vercel or Supabase. Tested with a fake Supabase: 133 of 134 tests pass; the 1 failing test ("new Telegram bot link replaces the old one") already fails on your uploaded repo.
- Your app uses `#/...` screens, which Google ignores, so clean URLs are used. The address bar shows `/blog/my-post#/post/12`; harmless.
- Do not rename a post's Link name after Google indexed it (old address stops working).
- Indexing takes days to weeks.

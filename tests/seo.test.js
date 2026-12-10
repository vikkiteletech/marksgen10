"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
process.env.SUPABASE_URL = "https://x.supabase.co"; process.env.SUPABASE_ANON_KEY = "k"; process.env.SITE_URL = "https://example.com";
const S = require("../api/_seo.js"), seo = require("../api/seo.js"), sm = require("../api/sitemap.js");

const chapters = [
  { id: 1, subject: "Mathematics", name: "Real Numbers", pos: 1 }, { id: 2, subject: "Mathematics", name: "Polynomials", pos: 2 }, { id: 3, subject: "Mathematics", name: "Triangles", pos: 3 }];
const pdfs = [
  { id: 10, title: "Real Numbers short notes", subject: "Mathematics", type: "Notes", chapter_id: 1, price: 0, created_at: "2026-11-01T00:00:00Z", description: "Quick notes" },
  { id: 11, title: "Triangles notes", subject: "Mathematics", type: "Notes", chapter_id: 3, price: 0, created_at: "2026-11-02T00:00:00Z" },
  { id: 12, title: "Paid sample paper", subject: "Science", type: "Sample papers", chapter_id: null, price: 49, created_at: "2026-11-03T00:00:00Z" },
  { id: 13, title: "Date sheet 2027 & more", subject: null, type: "Date sheet", chapter_id: null, price: 0, created_at: "2026-11-04T00:00:00Z" }];
const posts = [{ id: 5, title: "Class 10 Date Sheet!", slug: "class-10-date-sheet", category: "News", excerpt: "Dates out", body: "## Heading\n- one **two**\n\n<script>alert(1)</script>", created_at: "2026-11-05T00:00:00Z" }];

function fakeFetch(opts) {
  opts = opts || {};
  globalThis.fetch = async url => {
    const u = new URL(url), t = u.pathname.split("/").pop(), q = u.searchParams;
    const ok = j => ({ ok: true, status: 200, json: async () => j });
    if (t === "posts") {
      if (opts.noSlug && q.get("select").includes("slug")) return { ok: false, status: 400, json: async () => ({}) };
      let l = posts; if (q.get("slug")) l = l.filter(p => "eq." + p.slug === q.get("slug")); if (q.get("id")) l = l.filter(p => "eq." + p.id === q.get("id")); return ok(opts.noSlug ? l.map(p => Object.assign({}, p, { slug: undefined })) : l);
    }
    if (t === "pdfs") { let l = pdfs; if (q.get("id")) l = l.filter(p => "eq." + p.id === q.get("id")); return ok(l); }
    if (t === "chapters") { let l = chapters; if (q.get("id")) l = l.filter(c => "eq." + c.id === q.get("id")); return ok(l); }
    return ok([]);
  };
}
const call = async (fn, query, headers) => { const r = { h: {} }; await fn({ query, headers: headers || {}, url: "/" }, { setHeader: (k, v) => { r.h[k] = v; }, end: b => { r.body = b; }, set statusCode(v) { r.code = v; }, get statusCode() { return r.code; } }); return r; };

test("slugify and paths", () => {
  assert.equal(S.slugify("Class 10 Date Sheet!"), "class-10-date-sheet");
  assert.equal(S.slugify("Maths & Science"), "maths-and-science");
  assert.equal(S.postPath(posts[0]), "/blog/class-10-date-sheet");
  assert.equal(S.postPath({ id: 7, title: "Hello World" }), "/blog/7-hello-world");
  const by = { 1: chapters[0] };
  assert.equal(S.pdfPath(pdfs[0], by), "/study-material/mathematics/real-numbers/notes/real-numbers-short-notes-10");
  assert.equal(S.pdfPath(pdfs[3], by), "/cbse/date-sheet/date-sheet-2027-and-more-13");
});

test("sitemap index, blog, study-material and cbse", async () => {
  fakeFetch();
  const idx = await call(sm, { t: "index" }); assert.equal(idx.code, 200);
  assert.match(idx.body, /xml-stylesheet type="text\/xsl" href="\/sitemap\.xsl"/);
  assert.match(idx.body, /https:\/\/example\.com\/sitemap-blog\.xml<\/loc><lastmod>2026-11-05T00:00:00\+00:00<\/lastmod>/);
  assert.match(idx.body, /https:\/\/example\.com\/sitemap-cbse\.xml/); assert.match(idx.body, /sitemap-study-mathematics\.xml/);
  assert.ok(!/sitemap-study-hindi\.xml/.test(idx.body), "an empty sub-sitemap is left out of the index");
  assert.equal(idx.h["X-Robots-Tag"], "noindex, follow");
  const blog = await call(sm, { t: "blog" }); assert.match(blog.body, /<loc>https:\/\/example\.com\/blog\/class-10-date-sheet<\/loc><lastmod>2026-11-05/);
  const hub = await call(sm, { t: "study-material" });
  assert.match(hub.body, /\/study-material\/mathematics<\/loc>/); assert.match(hub.body, /\/study-material\/notes<\/loc>/);
  assert.ok(!/real-numbers-short-notes-10/.test(hub.body), "PDFs are in their subject sitemap, not in the hub one");
  const st = await call(sm, { f: "sitemap-study-mathematics.xml" });
  assert.match(st.body, /real-numbers-short-notes-10/);
  assert.ok(!/triangles-notes-11/.test(st.body), "chapter 3 is locked for guests, so it must not be listed");
  assert.ok(!/paid-sample-paper/.test((await call(sm, { t: "study-science" })).body || ""), "paid files are not listed");
  const cb = await call(sm, { t: "cbse" }); assert.match(cb.body, /\/cbse\/date-sheet\/date-sheet-2027-and-more-13/); assert.match(cb.body, /and-more|&amp;|2027/);
  const rb = await call(sm, { t: "robots" }); assert.match(rb.body, /Sitemap: https:\/\/example\.com\/sitemap\.xml/);
  assert.equal((await call(sm, { f: "sitemap_index.xml" })).code, 200, "Yoast name works too");
  assert.equal((await call(sm, { f: "sitemap.xml" })).code, 200);
  const x = await call(sm, { t: "xsl" }); assert.equal(x.code, 200); assert.match(x.h["Content-Type"], /text\/xsl/);
  assert.equal((await call(sm, { t: "nope" })).code, 404);
  assert.equal((await call(sm, { t: "blog-2" })).code, 404, "no second page when there are under 1000 URLs");
});

test("a sub-sitemap over 1000 URLs continues in -2, -3 (like Yoast)", async () => {
  const many = Array.from({ length: 1500 }, (_, i) => ({ id: 100 + i, title: "Post " + i, slug: "post-" + i, category: "News", excerpt: "x", created_at: "2026-11-05T00:00:00Z" }));
  const keep = posts.slice(); posts.length = 0; many.forEach(p => posts.push(p)); fakeFetch();
  try {
    const idx = await call(sm, { t: "index" }); assert.match(idx.body, /sitemap-blog\.xml/); assert.match(idx.body, /sitemap-blog-2\.xml/);
    const a = await call(sm, { t: "blog" }), b = await call(sm, { t: "blog-2" });
    assert.equal((a.body.match(/<url>/g) || []).length, 1000); assert.equal((b.body.match(/<url>/g) || []).length, 501);
    assert.equal((await call(sm, { t: "blog-3" })).code, 404);
  } finally { posts.length = 0; keep.forEach(p => posts.push(p)); }
});

test("sitemap works before the slug column exists", async () => {
  fakeFetch({ noSlug: true });
  const blog = await call(sm, { t: "blog" }); assert.equal(blog.code, 200); assert.match(blog.body, /\/blog\/5-class-10-date-sheet/);
});

test("clean URL pages: post, pdf, redirect, 404, escaping", async () => {
  fakeFetch();
  let r = await call(seo, { p: "blog/class-10-date-sheet" });
  assert.equal(r.code, 200);
  assert.match(r.body, /<link rel="canonical" href="https:\/\/example\.com\/blog\/class-10-date-sheet">/);
  assert.match(r.body, /<title>Class 10 Date Sheet! \| OnlyBoards<\/title>/);
  assert.match(r.body, /"#\/post\/5"/);
  assert.match(r.body, /src="\/app\.js\?v=/, "assets must be absolute so nested URLs still load them");
  assert.ok(!/<script>alert\(1\)/.test(r.body), "post body must be escaped");
  assert.match(r.body, /GTM-XXXXXXX/);
  r = await call(seo, { p: "blog/5-old-title" }); assert.equal(r.code, 301); assert.equal(r.h.Location, "/blog/class-10-date-sheet");
  r = await call(seo, { p: "blog/missing" }); assert.equal(r.code, 404); assert.match(r.body, /noindex/);
  r = await call(seo, { p: "study-material/mathematics/real-numbers/notes/real-numbers-short-notes-10" });
  assert.equal(r.code, 200); assert.match(r.body, /"#\/pdf\/10"/); assert.match(r.body, /LearningResource/);
  r = await call(seo, { p: "study-material/mathematics/wrong/notes/real-numbers-short-notes-10" }); assert.equal(r.code, 301);
  r = await call(seo, { p: "study-material/mathematics" }); assert.match(r.body, /#\/subject\/Mathematics/);
  r = await call(seo, { p: "study-material/notes" }); assert.match(r.body, /#\/pdfs\/Notes/);
  r = await call(seo, { p: "cbse/date-sheet" }); assert.match(r.body, /#\/cbse\/Date%20sheet/);
  r = await call(seo, { p: "ai-tools/quiz" }); assert.match(r.body, /#\/t\/quiz/);
  r = await call(seo, { p: "about" }); assert.match(r.body, /#\/about/);
});

test("every rewrite in vercel.json points at a real function and the SEO files are wired", () => {
  const v = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8"));
  v.rewrites.forEach(r => assert.ok(fs.existsSync(path.join(root, r.destination.split("?")[0].replace(/^\//, "") + ".js")), r.destination));
  assert.equal(v.functions["api/seo.js"].includeFiles, "app.html");
  ["index.html", "app.html"].forEach(f => assert.equal((fs.readFileSync(path.join(root, f), "utf8").match(/'GTM-XXXXXXX'\)/g) || []).length, 1, f + " should have the Google tag exactly once"));
});

test("Google tag: GTM start event, GA4 and noscript are in both pages", () => {
  const fs = require("fs"), path = require("path");
  for (const f of ["index.html", "app.html"]) {
    const h = fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    assert.ok(h.includes("'gtm.start'") && h.includes("GTM-XXXXXXX"), f + " GTM start");
    assert.ok(h.includes("G-XXXXXXXXXX"), f + " GA4");
    assert.ok(h.includes("ns.html?id=GTM-XXXXXXX"), f + " noscript");
    assert.equal((h.match(/gtag\('config'/g) || []).length, 1, f + " GA4 configured once");
  }
});

test("site address never falls back to a vercel.app address", () => {
  const S = require("../api/_seo.js"), old = process.env.SITE_URL;
  process.env.SITE_URL = "https://myproject.vercel.app";
  assert.equal(S.siteUrl({ headers: { host: "myproject.vercel.app" } }), "https://example.com");
  process.env.SITE_URL = "https://example.com/";
  assert.equal(S.siteUrl({}), "https://example.com");
  process.env.SITE_URL = old;
});

"use strict";
// Clean, crawlable URLs for the single-page app (vercel.json rewrites send them here):
//   /blog                                          /blog/<slug>
//   /study-material                                /study-material/<subject>   /study-material/<type>
//   /study-material/<subject>/<chapter>/<type>/<title>-<id>
//   /cbse                                          /cbse/<type>                /cbse/<type>/<title>-<id>
//   /ai-tools                                      /ai-tools/<tool>
//   /about /contact /privacy /terms /refund /video-lessons ...
// The page returned is your own app.html, unchanged, with the right <title>, description, canonical
// link, social tags and structured data added to <head>. A one-line script then opens the matching
// screen of the app (the app itself still uses #/ screens), so the design and behaviour do not change.
const fs = require("fs"), path = require("path");
const S = require("./_seo.js");

let SHELL = null;
function shell() {
  if (SHELL) return SHELL;
  for (const p of [path.join(process.cwd(), "app.html"), path.join(__dirname, "..", "app.html")]) {
    try { SHELL = fs.readFileSync(p, "utf8"); return SHELL; } catch (e) { /* try next */ }
  }
  throw new Error("app.html not found");
}

const clip = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s; };
const plain = md => String(md || "").replace(/^\s*#{1,6}\s*/gm, "").replace(/^\s*[-*]\s+/gm, "").replace(/\*\*|__|`/g, "").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1");
const li = (base, items) => "<ul>" + items.map(i => '<li><a href="' + S.esc(base + i[0]) + '">' + S.esc(i[1]) + "</a></li>").join("") + "</ul>";

// ---- targeted reads for detail pages ----------------------------------------------------------
async function getPost(seg) {
  const cols = "id,title,category,excerpt,body,created_at";
  const m = /^(\d+)-/.exec(seg);
  const byId = id => S.sbGet("posts", "select=" + cols + "&published=eq.true&id=eq." + id + "&limit=1");
  let rows = [];
  try { rows = await S.sbGet("posts", "select=" + cols + ",slug&published=eq.true&slug=eq." + encodeURIComponent(seg) + "&limit=1"); } catch (e) { /* slug column not created yet */ }
  if (!rows.length && m) {
    try { rows = await S.sbGet("posts", "select=" + cols + ",slug&published=eq.true&id=eq." + m[1] + "&limit=1"); }
    catch (e) { rows = await byId(m[1]); }
  }
  return rows[0] || null;
}
async function getPdf(seg) {
  const m = /-(\d+)$/.exec(seg) || /^(\d+)$/.exec(seg);
  if (!m) return null;
  const rows = await S.sbGet("pdfs", "select=id,title,description,subject,type,chapter_id,year,price,pages,created_at&hidden=eq.false&id=eq." + m[1] + "&limit=1");
  const p = rows[0];
  if (!p) return null;
  const chaptersById = {};
  if (p.chapter_id) { const c = await S.sbGet("chapters", "select=id,subject,name&id=eq." + p.chapter_id + "&limit=1"); if (c[0]) chaptersById[c[0].id] = c[0]; }
  return { p, chaptersById };
}

// ---- route -> page info -------------------------------------------------------------------------
async function resolve(rel, base) {
  const seg = rel.split("/").filter(Boolean), top = seg[0], N = n => seg.length === n;
  const out = (o) => Object.assign({ status: 200, crumbs: [] }, o);
  const home = ["Home", "/"];

  // static pages
  const pg = S.PAGES.find(p => p.path === rel);
  if (pg) return out({ canonical: "/" + pg.path, hash: pg.hash, title: pg.title + " | OnlyBoards", desc: pg.desc, h1: pg.title, body: "<p>" + S.esc(pg.desc) + "</p>", crumbs: [home, [pg.title, "/" + pg.path]] });

  if (top === "blog") {
    if (N(1)) {
      const d = await S.loadData();
      return out({ canonical: "/blog", hash: "#/blog", title: "CBSE Class 10 blog: news, updates and study tips | OnlyBoards", desc: "News, exam updates and study strategy for CBSE Class 10 boards from OnlyBoards.", h1: "CBSE blog",
        body: li(base, d.posts.map(p => [S.postPath(p), p.title])), crumbs: [home, ["Blog", "/blog"]] });
    }
    if (N(2)) {
      const p = await getPost(seg[1]);
      if (!p) return { status: 404 };
      const canonical = S.postPath(p);
      if ("/" + rel !== canonical) return { status: 301, to: canonical };
      const text = plain(p.body), desc = clip(p.excerpt || text, 158);
      return out({ canonical, hash: "#/post/" + p.id, title: clip(p.title, 62) + " | OnlyBoards", desc, h1: p.title, og: "article",
        body: "<p>" + S.esc(clip(text, 6000)).replace(/\n{2,}/g, "</p><p>") + "</p>", crumbs: [home, ["Blog", "/blog"], [p.title, canonical]],
        ld: { "@context": "https://schema.org", "@type": "Article", headline: clip(p.title, 110), description: desc, datePublished: p.created_at, articleSection: p.category || undefined,
          author: { "@type": "Organization", name: "OnlyBoards" }, publisher: { "@type": "Organization", name: "OnlyBoards" }, mainEntityOfPage: base + canonical } });
    }
    return { status: 404 };
  }

  if (top === "ai-tools") {
    if (N(1)) return out({ canonical: "/ai-tools", hash: "#/tools", title: "Free AI study tools for CBSE Class 10 | OnlyBoards", desc: "AI quiz, notes, doubt solver, mock tests, flashcards, mind maps and formula sheets for CBSE Class 10.", h1: "AI tools",
      body: li(base, S.TOOLS.map(t => ["/ai-tools/" + t[0], t[1] + ": " + t[2]])), crumbs: [home, ["AI tools", "/ai-tools"]] });
    const t = N(2) && S.TOOLS.find(x => x[0] === seg[1]);
    if (!t) return { status: 404 };
    return out({ canonical: "/ai-tools/" + t[0], hash: "#/t/" + t[0], title: t[1] + " for CBSE Class 10 | OnlyBoards", desc: clip(t[2] + ". A free AI study tool for CBSE Class 10 boards on OnlyBoards.", 158), h1: t[1],
      body: "<p>" + S.esc(t[2]) + "</p>", crumbs: [home, ["AI tools", "/ai-tools"], [t[1], "/ai-tools/" + t[0]]] });
  }

  if (top === "study-material") {
    if (N(1)) {
      return out({ canonical: "/study-material", hash: "#/pdfs", title: "CBSE Class 10 study material: notes, sample papers, PYQs | OnlyBoards", desc: "Chapter-wise notes, handwritten notes, mind maps, NCERT solutions, sample papers and previous year papers for CBSE Class 10.", h1: "Study material",
        body: li(base, S.SUBJECTS.map(s => ["/study-material/" + S.subjectSlug(s), s]).concat(S.TYPES.map(t => ["/study-material/" + S.slugify(t), t]))), crumbs: [home, ["Study material", "/study-material"]] });
    }
    if (N(2)) {
      const sub = S.subjectFromSlug(seg[1]), ty = !sub && S.TYPES.find(t => S.slugify(t) === seg[1]);
      if (sub) return out({ canonical: "/study-material/" + seg[1], hash: "#/subject/" + encodeURIComponent(sub), title: "CBSE Class 10 " + sub + ": notes, PYQs, sample papers | OnlyBoards", desc: clip("Class 10 " + sub + " chapter-wise notes, previous year questions, sample papers and AI practice for CBSE boards.", 158), h1: "Class 10 " + sub,
        body: "<p>Class 10 " + S.esc(sub) + " study material.</p>", crumbs: [home, ["Study material", "/study-material"], [sub, "/study-material/" + seg[1]]] });
      if (ty) return out({ canonical: "/study-material/" + seg[1], hash: "#/pdfs/" + encodeURIComponent(ty), title: "Class 10 " + ty + " (CBSE) | OnlyBoards", desc: clip("Download Class 10 CBSE " + ty + " for every subject and chapter on OnlyBoards.", 158), h1: "Class 10 " + ty,
        body: "<p>Class 10 " + S.esc(ty) + ".</p>", crumbs: [home, ["Study material", "/study-material"], [ty, "/study-material/" + seg[1]]] });
      return { status: 404 };
    }
    if (N(5)) return pdfPage(seg[4], base, rel);
    return { status: 404 };
  }

  if (top === "cbse") {
    if (N(1)) {
      const d = await S.loadData(), l = d.pdfs.filter(p => S.MATT.includes(p.type)).slice(0, 60);
      return out({ canonical: "/cbse", hash: "#/cbse", title: "CBSE circulars, date sheet, syllabus and sample papers | OnlyBoards", desc: "Official CBSE circulars, date sheets, syllabus, sample papers, question banks and marking schemes for Class 10.", h1: "CBSE material",
        body: li(base, S.MATT.map(t => ["/cbse/" + S.slugify(t), t])).replace("</ul>", "") + l.map(p => '<li><a href="' + S.esc(base + S.pdfPath(p, d.chaptersById)) + '">' + S.esc(p.title) + "</a></li>").join("") + "</ul>", crumbs: [home, ["CBSE material", "/cbse"]] });
    }
    if (N(2)) {
      const ty = S.MATT.find(t => S.slugify(t) === seg[1]);
      if (!ty) return { status: 404 };
      return out({ canonical: "/cbse/" + seg[1], hash: "#/cbse/" + encodeURIComponent(ty), title: "CBSE " + ty + " for Class 10 | OnlyBoards", desc: clip("CBSE " + ty + " files for Class 10 boards, free to download on OnlyBoards.", 158), h1: "CBSE " + ty,
        body: "<p>CBSE " + S.esc(ty) + " for Class 10.</p>", crumbs: [home, ["CBSE material", "/cbse"], [ty, "/cbse/" + seg[1]]] });
    }
    if (N(3)) return pdfPage(seg[2], base, rel);
    return { status: 404 };
  }
  return { status: 404 };
}

async function pdfPage(last, base, rel) {
  const g = await getPdf(last);
  if (!g) return { status: 404 };
  const { p, chaptersById } = g, canonical = S.pdfPath(p, chaptersById), c = p.chapter_id && chaptersById[p.chapter_id];
  if ("/" + rel !== canonical) return { status: 301, to: canonical };
  const label = [p.subject, c && c.name, p.type].filter(Boolean).join(" · ");
  const desc = clip(p.description || ("Class 10 CBSE " + label + ". " + (+p.price > 0 ? "Paid study material." : "Free to download.")), 158);
  const crumbs = [["Home", "/"]];
  if (S.MATT.includes(p.type)) crumbs.push(["CBSE material", "/cbse"], [p.type, "/cbse/" + S.slugify(p.type)]);
  else { crumbs.push(["Study material", "/study-material"]); if (S.subjectFromSlug(S.slugify(p.subject))) crumbs.push([p.subject, "/study-material/" + S.slugify(p.subject)]); }
  crumbs.push([p.title, canonical]);
  return { status: 200, canonical, hash: "#/pdf/" + p.id, title: clip(p.title, 55) + (S.MATT.includes(p.type) ? "" : " | Class 10 " + (p.subject || "")) + " | OnlyBoards", desc, h1: p.title, og: "article",
    body: "<p>" + S.esc(label) + "</p><p>" + S.esc(desc) + "</p>", crumbs,
    ld: { "@context": "https://schema.org", "@type": "LearningResource", name: p.title, description: desc, educationalLevel: "Class 10", learningResourceType: p.type || undefined, inLanguage: p.subject === "Hindi" ? "hi" : "en",
      datePublished: p.created_at, isAccessibleForFree: !(+p.price > 0), publisher: { "@type": "Organization", name: "OnlyBoards" }, url: base + canonical } };
}

// ---- HTML --------------------------------------------------------------------------------------
const jsonLd = o => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, "\\u003c") + "</script>";

function render(info, base) {
  let html = shell();
  // the app's files are written relative to the site root; keep them working from nested URLs
  html = html.replace(/(\s(?:src|href)=")(?!https?:|\/|#|data:|mailto:)([^"]+)/g, "$1/$2");
  const url = base + info.canonical;
  html = html.replace(/<title>[\s\S]*?<\/title>/, "<title>" + S.esc(info.title) + "</title>")
    .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + S.esc(info.desc) + '">');
  const head = [
    '<link rel="canonical" href="' + S.esc(url) + '">',
    '<meta property="og:site_name" content="OnlyBoards"><meta property="og:type" content="' + (info.og || "website") + '"><meta property="og:title" content="' + S.esc(info.title) + '"><meta property="og:description" content="' + S.esc(info.desc) + '"><meta property="og:url" content="' + S.esc(url) + '">',
    '<meta name="twitter:card" content="summary"><meta name="twitter:title" content="' + S.esc(info.title) + '"><meta name="twitter:description" content="' + S.esc(info.desc) + '">',
    info.crumbs.length > 1 ? jsonLd({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: info.crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c[0], item: base + c[1] })) }) : "",
    info.ld ? jsonLd(info.ld) : "",
    // opens the matching screen of the app, only when the visitor has not already navigated inside it
    "<script>(function(){try{var h=" + JSON.stringify(info.hash) + ";if(!location.hash||location.hash==='#'||location.hash==='#/')history.replaceState(null,'',location.pathname+location.search+h)}catch(e){}})()</script>"
  ].join("\n");
  html = html.replace("</head>", head + "\n</head>");
  const nos = "<noscript><h1>" + S.esc(info.h1) + "</h1>" + info.body + '<p><a href="/">OnlyBoards home</a></p></noscript>';
  return html.replace(/<body[^>]*>/, m => m + nos);
}

const notFound = () => '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Page not found | OnlyBoards</title></head><body style="font-family:sans-serif;padding:40px"><h1>Page not found</h1><p><a href="/">Go to the OnlyBoards home page</a></p></body></html>';

module.exports = async function handler(req, res) {
  const base = S.siteUrl(req);
  let rel = String((req.query && req.query.p) || "");
  if (!rel) { try { rel = new URL(req.url, "http://x").searchParams.get("p") || ""; } catch (e) { rel = ""; } }
  rel = rel.replace(/^\/+|\/+$/g, "");
  const send = (code, body, cache, extra) => {
    res.statusCode = code;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", cache);
    Object.keys(extra || {}).forEach(k => res.setHeader(k, extra[k]));
    res.end(body);
  };
  try {
    const info = await resolve(rel, base);
    if (info.status === 301) return send(301, "", "public, max-age=0, s-maxage=600", { Location: info.to });
    if (info.status === 404) return send(404, notFound(), "public, max-age=0, s-maxage=60");
    return send(200, render(info, base), "public, max-age=0, s-maxage=600, stale-while-revalidate=86400");
  } catch (e) {
    return send(503, notFound().replace("Page not found", "Please try again in a moment"), "no-store");
  }
};
module.exports.resolve = resolve;
module.exports.render = render;

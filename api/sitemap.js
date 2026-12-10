"use strict";
// Yoast-style sitemaps, built live from Supabase (a new post or PDF shows up by itself, CDN cache 15 min).
//
//   /sitemap.xml  (also /sitemap_index.xml)   the index: lists every sub-sitemap with its own last-modified date
//   /sitemap-pages.xml                        home + public pages
//   /sitemap-blog.xml                         blog list + every published post          (domain/blog/<link-name>)
//   /sitemap-study-material.xml               study-material hub, subject pages, type pages
//   /sitemap-study-<subject>.xml              one file per subject: every PDF a guest can open
//                                             (/study-material/<subject>/<chapter>/<type>/<title>-<id>)
//   /sitemap-cbse.xml                         CBSE hub, type pages and every CBSE file
//   /sitemap-ai-tools.xml                     AI tools
//   /sitemap-<name>-2.xml ...                 a sub-sitemap that passes 1000 URLs continues in -2, -3 ... (same as Yoast)
//   /sitemap.xsl                              makes the sitemaps readable in a browser (Google ignores it)
//   /robots.txt                               allows crawling and points to the index
// An empty sub-sitemap is left out of the index. Only pages a logged-out visitor can open are listed.
const S = require("./_seo.js");

const LIMIT = 1000;                       // URLs per file, same default as Yoast
const NS = "http://www.sitemaps.org/schemas/sitemap/0.9";
const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>\n';

const iso = v => { const t = new Date(v); return isNaN(t) ? "" : t.toISOString().replace(/\.\d+Z$/, "+00:00"); };
const newest = list => { const l = list.map(x => iso(x.lastmod || x.created_at)).filter(Boolean).sort(); return l.length ? l[l.length - 1] : ""; };
const row = (loc, lastmod) => ({ loc, lastmod: lastmod || "" });

// ---- every sub-sitemap and its URLs (in the order they should appear) ---------------------------
function make(d, base) {
  const u = p => base + p, out = [];
  const add = (name, rows) => { if (rows.length) out.push({ name, rows }); };

  add("pages", [row(u("/"))].concat(S.PAGES.map(p => row(u("/" + p.path)))));

  if (d) {
    const posts = d.posts.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    add("blog", [row(u("/blog"), iso(S.newest(posts)))].concat(posts.map(p => row(u(S.postPath(p)), iso(p.created_at)))));

    const open = d.pdfs.filter(p => S.guestOpen(p, d)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || b.id - a.id);
    const study = open.filter(p => !S.MATT.includes(p.type)), cb = open.filter(p => S.MATT.includes(p.type));

    const hubs = [row(u("/study-material"), iso(S.newest(study)))];
    S.SUBJECTS.forEach(s => hubs.push(row(u("/study-material/" + S.subjectSlug(s)), iso(S.newest(study.filter(p => p.subject === s))))));
    S.TYPES.forEach(t => { const l = study.filter(p => p.type === t); if (l.length) hubs.push(row(u("/study-material/" + S.slugify(t)), iso(S.newest(l)))); });
    add("study-material", hubs);

    // one sub-sitemap per subject, in the order of the menu, then anything else as "general"
    const keyOf = p => S.slugify(p.subject) || "general";
    const order = S.SUBJECTS.map(s => S.slugify(s)).concat("general");
    const keys = order.concat([...new Set(study.map(keyOf))].filter(k => !order.includes(k)));
    keys.forEach(k => add("study-" + k, study.filter(p => keyOf(p) === k).map(p => row(u(S.pdfPath(p, d.chaptersById)), iso(p.created_at)))));

    const cbHubs = [row(u("/cbse"), iso(S.newest(cb)))];
    S.MATT.forEach(t => { const l = cb.filter(p => p.type === t); if (l.length) cbHubs.push(row(u("/cbse/" + S.slugify(t)), iso(S.newest(l)))); });
    add("cbse", cbHubs.concat(cb.map(p => row(u(S.pdfPath(p, d.chaptersById)), iso(p.created_at)))));
  }

  add("ai-tools", [row(u("/ai-tools"))].concat(S.TOOLS.map(t => row(u("/ai-tools/" + t[0])))));

  // order of the index: pages, blog, study material, subjects, cbse, ai tools
  const rank = n => n === "pages" ? 0 : n === "blog" ? 1 : n === "study-material" ? 2 : n.startsWith("study-") ? 3 : n === "cbse" ? 4 : 5;
  return out.map((g, i) => ({ g, i })).sort((a, b) => rank(a.g.name) - rank(b.g.name) || a.i - b.i).map(x => x.g);
}

const STATIC = ["pages", "ai-tools"];     // these two need no database
const NAMES = STATIC.concat(["blog", "study-material", "cbse"]);

// kept for the tests and for other code: the URLs of one sub-sitemap (all of them, before splitting into files)
async function build(name, base) {
  const d = STATIC.includes(name) ? null : await S.loadData();
  const g = make(d, base).find(x => x.name === name);
  return g ? g.rows : null;
}

const urlset = rows => HEAD + '<urlset xmlns="' + NS + '">\n' +
  rows.map(r => "<url><loc>" + S.xmlEsc(r.loc) + "</loc>" + (r.lastmod ? "<lastmod>" + r.lastmod + "</lastmod>" : "") + "</url>").join("\n") + "\n</urlset>\n";

const indexXml = (base, items) => HEAD + '<sitemapindex xmlns="' + NS + '">\n' +
  items.map(i => "<sitemap><loc>" + S.xmlEsc(base + "/sitemap-" + i.file + ".xml") + "</loc>" + (i.lastmod ? "<lastmod>" + i.lastmod + "</lastmod>" : "") + "</sitemap>").join("\n") + "\n</sitemapindex>\n";

// the list of files (a sub-sitemap with more than LIMIT URLs continues in name-2, name-3 ...)
const files = groups => {
  const items = [];
  groups.forEach(g => {
    const n = Math.ceil(g.rows.length / LIMIT);
    for (let i = 0; i < n; i++) items.push({ file: g.name + (i ? "-" + (i + 1) : ""), lastmod: newest(g.rows.slice(i * LIMIT, (i + 1) * LIMIT)) });
  });
  return items;
};

// ---- readable view in a browser (what Yoast does with its .xsl) ---------------------------------
const XSL = '<?xml version="1.0" encoding="UTF-8"?>\n' +
'<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform" xmlns:sm="' + NS + '" exclude-result-prefixes="sm">\n' +
'<xsl:output method="html" encoding="UTF-8" indent="yes"/>\n' +
'<xsl:template match="/">\n' +
'<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><meta name="robots" content="noindex, follow"/>\n' +
'<title>XML Sitemap | OnlyBoards</title>\n' +
'<style>body{font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1b2559;margin:0;background:#f5f7ff}.w{max-width:1000px;margin:0 auto;padding:28px 18px}h1{font-size:24px;margin:0 0 6px;color:#2547D0}p{margin:0 0 16px;color:#55608f}table{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 6px rgba(37,71,208,.12)}th{text-align:left;background:#2547D0;color:#fff;padding:10px 14px;font-weight:600}td{padding:9px 14px;border-top:1px solid #e6eaff;word-break:break-all}tr:hover td{background:#f0f3ff}a{color:#2547D0;text-decoration:none}a:hover{text-decoration:underline}.n{white-space:nowrap;width:1%}</style>\n' +
'</head><body><div class="w">\n' +
'<h1>XML Sitemap</h1>\n' +
'<xsl:choose>\n' +
'<xsl:when test="sm:sitemapindex">\n' +
'<p>This is the sitemap index of OnlyBoards. It lists <strong><xsl:value-of select="count(sm:sitemapindex/sm:sitemap)"/></strong> sitemaps, made automatically for search engines.</p>\n' +
'<table><tr><th>Sitemap</th><th class="n">Last modified</th></tr>\n' +
'<xsl:for-each select="sm:sitemapindex/sm:sitemap"><tr><td><a href="{sm:loc}"><xsl:value-of select="sm:loc"/></a></td><td class="n"><xsl:value-of select="substring(sm:lastmod,1,10)"/><xsl:if test="sm:lastmod"><xsl:text> </xsl:text><xsl:value-of select="substring(sm:lastmod,12,5)"/><xsl:text> UTC</xsl:text></xsl:if></td></tr></xsl:for-each>\n' +
'</table>\n' +
'</xsl:when>\n' +
'<xsl:otherwise>\n' +
'<p>This sitemap has <strong><xsl:value-of select="count(sm:urlset/sm:url)"/></strong> URLs. <a href="/sitemap.xml">Back to the index</a></p>\n' +
'<table><tr><th>URL</th><th class="n">Last modified</th></tr>\n' +
'<xsl:for-each select="sm:urlset/sm:url"><tr><td><a href="{sm:loc}"><xsl:value-of select="sm:loc"/></a></td><td class="n"><xsl:value-of select="substring(sm:lastmod,1,10)"/><xsl:if test="sm:lastmod"><xsl:text> </xsl:text><xsl:value-of select="substring(sm:lastmod,12,5)"/><xsl:text> UTC</xsl:text></xsl:if></td></tr></xsl:for-each>\n' +
'</table>\n' +
'</xsl:otherwise>\n' +
'</xsl:choose>\n' +
'</div></body></html>\n' +
'</xsl:template>\n</xsl:stylesheet>\n';

module.exports = async function handler(req, res) {
  const base = S.siteUrl(req), q = req.query || {};
  const send = (code, type, body, cache, noindex) => {
    res.statusCode = code;
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", cache || "public, max-age=0, s-maxage=900, stale-while-revalidate=86400");
    if (noindex) res.setHeader("X-Robots-Tag", "noindex, follow");   // the sitemap itself should not show in search results (Yoast does the same)
    res.end(body);
  };
  // the name: from /sitemap-<name>.xml (?f=) or from ?t=<name>
  let t = q.f ? String(q.f).toLowerCase().replace(/\.xml$/, "").replace(/^sitemap[-_]?/, "") : String(q.t || "index").toLowerCase();
  if (t === "") t = "index";
  try {
    if (t === "robots") {
      return send(200, "text/plain; charset=utf-8", "User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: " + base + "/sitemap.xml\n", "public, max-age=0, s-maxage=3600");
    }
    if (t === "xsl") return send(200, "text/xsl; charset=utf-8", XSL, "public, max-age=0, s-maxage=86400");
    if (t === "index") {
      const g = make(await S.loadData(), base);
      return send(200, "application/xml; charset=utf-8", indexXml(base, files(g)), null, true);
    }
    const m = /^(.*?)(?:-(\d+))?$/.exec(t), name = m[1], page = m[2] ? +m[2] : 1;
    const d = STATIC.includes(name) ? null : await S.loadData();
    const g = make(d, base).find(x => x.name === name);
    if (!g || page < 1 || (page - 1) * LIMIT >= g.rows.length) return send(404, "text/plain; charset=utf-8", "Not found", "public, s-maxage=60");
    return send(200, "application/xml; charset=utf-8", urlset(g.rows.slice((page - 1) * LIMIT, page * LIMIT)), null, true);
  } catch (e) {
    // never cache a failure; Search Console will simply retry
    return send(503, "text/plain; charset=utf-8", "Sitemap temporarily unavailable", "no-store");
  }
};
module.exports.build = build;
module.exports.make = make;
module.exports.NAMES = NAMES;
module.exports.LIMIT = LIMIT;

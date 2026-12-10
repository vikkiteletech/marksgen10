"use strict";
// Shared helpers for the crawlable URLs and the sitemaps (api/seo.js, api/sitemap.js).
// Reads public data only (pdfs, chapters, posts) with the browser-safe anon key that is already in Vercel.
// No new environment variable is needed. SITE_URL (already set for the Telegram bot) is the public address.

const SUBJECTS = ["Mathematics", "Science", "Social Science", "English", "Hindi"];
const TYPES = ["Notes", "Handwritten", "Mind map", "NCERT solutions", "Sample papers", "PYQ", "Question bank", "Mock test"];
const MATT = ["Circular", "Date sheet", "Syllabus", "Announcement", "CBSE sample paper", "CBSE question bank", "Marking scheme", "Document"];
const OPEN_CHAPTERS = 2; // same rule as guest.js: guests can open the first 2 chapters of each subject

const TOOLS = [
  ["quiz", "AI quiz", "Build a chapter-wise or subject-wise practice quiz"],
  ["summary", "Summariser", "Summarise a document, image or notes in short"],
  ["notesgen", "Notesgen", "Notes for any chapter or topic"],
  ["doubt", "DoubtAI", "Ask your Class 10 doubts"],
  ["mock", "Mock AI", "Attempt a timed 40-mark practice mock with analysis"],
  ["flashcards", "Flashcards", "Flip cards to memorise key points"],
  ["mindmap", "Mind maps", "See how ideas connect"],
  ["explain", "Concept explainer", "Simple explanations with examples"],
  ["mathsheet", "Maths formula sheet", "Every formula of a chapter on one printable sheet"],
  ["scisheet", "Science sheets", "Chemistry, Physics and Biology revision sheets"]
];

// Public app pages that have a clean URL. hash = where the single-page app shows it.
const PAGES = [
  { path: "about", hash: "#/about", title: "About OnlyBoards", desc: "OnlyBoards is a free home for CBSE Class 10 boards: notes, sample papers, previous year papers, video lessons, AI tools and a daily planner." },
  { path: "contact", hash: "#/contact", title: "Contact OnlyBoards", desc: "Questions, feedback or a payment problem? Contact the OnlyBoards team." },
  { path: "privacy", hash: "#/privacy", title: "Privacy policy", desc: "How OnlyBoards collects and uses your study data." },
  { path: "terms", hash: "#/terms", title: "Terms of use", desc: "The terms for using OnlyBoards." },
  { path: "refund", hash: "#/refund", title: "Refund policy", desc: "The OnlyBoards refund policy for paid study material." },
  { path: "video-lessons", hash: "#/videos", title: "Class 10 video lessons", desc: "Top YouTube lessons for every Class 10 CBSE chapter, subject-wise." },
  { path: "previous-year-questions", hash: "#/papers", title: "Class 10 CBSE previous year questions", desc: "Previous year question papers and sample papers for CBSE Class 10, subject-wise." },
  { path: "chapter-analysis", hash: "#/analysis", title: "Class 10 chapter-wise analysis", desc: "Chapter-wise marks and weightage analysis of CBSE Class 10 board papers." },
  { path: "topic-wise-analysis", hash: "#/topics", title: "Class 10 topic-wise analysis", desc: "Topic-wise question trends from CBSE Class 10 board papers." },
  { path: "quizzes", hash: "#/quizzes", title: "Class 10 chapter quizzes", desc: "Chapter-wise practice quizzes for CBSE Class 10 at easy, moderate and hard levels." },
  { path: "mock-tests", hash: "#/mocks", title: "Class 10 mock tests", desc: "Timed full-length CBSE Class 10 mock tests with analysis." }
];

const env = k => String(process.env[k] || "").trim();
const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const xmlEsc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

function slugify(s, max) {
  let x = String(s == null ? "" : s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (max && x.length > max) x = x.slice(0, max).replace(/-[^-]*$/, "") || x.slice(0, max);
  return x;
}

function siteUrl(req) {
  // Public address used in sitemaps and canonical links. Uses SITE_URL only when it is your real domain
  // (so a vercel.app address in SITE_URL can never leak into Google); otherwise the production address.
  const e = env("SITE_URL").replace(/\/+$/, "");
  if (/^https?:\/\//i.test(e) && !/\.vercel\.app$/i.test(e)) return e;
  return "https://example.com";
}

const subjectSlug = s => slugify(s);
const subjectFromSlug = sl => SUBJECTS.find(s => slugify(s) === sl) || null;
const typeFromSlug = sl => TYPES.concat(MATT).find(t => slugify(t) === sl) || null;

// ---- the public paths -------------------------------------------------------------------------
const postPath = p => "/blog/" + (p.slug ? slugify(p.slug) : p.id + "-" + slugify(p.title, 60));
const pdfPath = (p, chaptersById) => {
  const tail = slugify(p.title, 60) + "-" + p.id;
  if (MATT.includes(p.type)) return "/cbse/" + slugify(p.type) + "/" + tail;
  const c = p.chapter_id && chaptersById[p.chapter_id];
  return "/study-material/" + (slugify(p.subject) || "general") + "/" + (c ? slugify(c.name, 60) : "general") + "/" + slugify(p.type || "material") + "/" + tail;
};

// ---- Supabase (public, read-only) ----------------------------------------------------------------
async function sbGet(table, query) {
  const base = env("SUPABASE_URL").replace(/\/+$/, ""), key = env("SUPABASE_ANON_KEY");
  if (!base || !key) throw new Error("SUPABASE_URL / SUPABASE_ANON_KEY missing");
  const r = await fetch(base + "/rest/v1/" + table + "?" + query, { headers: { apikey: key, Authorization: "Bearer " + key } });
  if (!r.ok) { const e = new Error(table + " " + r.status); e.status = r.status; throw e; }
  return r.json();
}

async function loadData(opts) {
  const withBody = !!(opts && opts.body);
  const postCols = (withBody ? "id,title,category,excerpt,body,created_at" : "id,title,category,excerpt,created_at");
  const posts = sbGet("posts", "select=" + postCols + ",slug&published=eq.true&order=created_at.desc&limit=1000")
    .catch(() => sbGet("posts", "select=" + postCols + "&published=eq.true&order=created_at.desc&limit=1000")); // slug column not created yet
  const [pdfs, chapters, ps] = await Promise.all([
    sbGet("pdfs", "select=id,title,description,subject,type,chapter_id,year,price,pages,created_at&hidden=eq.false&order=created_at.desc&limit=5000"),
    sbGet("chapters", "select=id,subject,name,pos&order=pos.asc&limit=2000"),
    posts
  ]);
  const chaptersById = {};
  chapters.forEach(c => { chaptersById[c.id] = c; });
  return { pdfs, chapters, chaptersById, posts: ps };
}

// A guest can open this PDF in the app (mirrors pdfOpen in guest.js). Only these go in the sitemap,
// so a search result never lands on a page that bounces the visitor to a list.
function guestOpen(p, d) {
  if (MATT.includes(p.type)) return true;
  if (+p.price > 0) return false;
  if (p.chapter_id && (p.type === "PYQ" || p.type === "Sample papers")) return false;
  const c = p.chapter_id && d.chaptersById[p.chapter_id];
  if (c) {
    const sib = d.chapters.filter(x => x.subject === c.subject).sort((a, b) => (a.pos || 0) - (b.pos || 0) || a.id - b.id);
    return sib.findIndex(x => x.id === c.id) < OPEN_CHAPTERS;
  }
  const same = d.pdfs.filter(x => !x.chapter_id && x.type === p.type && (x.subject || "") === (p.subject || "") && !(+x.price > 0))
    .sort((a, b) => (b.year || 0) - (a.year || 0) || new Date(b.created_at) - new Date(a.created_at) || b.id - a.id);
  const i = same.findIndex(x => x.id === p.id);
  return i > -1 && i < OPEN_CHAPTERS; // same cut-off idea as the app; adjust here if you change guest.js
}

const day = v => { const t = new Date(v); return isNaN(t) ? "" : t.toISOString().slice(0, 10); };
const newest = list => list.map(x => x.created_at).filter(Boolean).sort().pop();

module.exports = { SUBJECTS, TYPES, MATT, TOOLS, PAGES, env, esc, xmlEsc, slugify, siteUrl, subjectSlug, subjectFromSlug, typeFromSlug, postPath, pdfPath, sbGet, loadData, guestOpen, day, newest };

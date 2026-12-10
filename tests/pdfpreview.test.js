"use strict";
// PDF page: the two floating page cards (page 1 and page 2) and the animated title + description box.
// The real-browser check (Chromium, real PDFs) was run when this was built; these are the fast guards.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8"), css = fs.readFileSync(path.join(root, "v8.css"), "utf8"), html = fs.readFileSync(path.join(root, "app.html"), "utf8");
const view = app.slice(app.indexOf("V.pdf="), app.indexOf("A.dl=async"));

test("the PDF page shows two page cards and a title + description box, not the sticky note", () => {
  assert.ok(!/class="paper"|class="tape"/.test(view), "old sticky note removed from the PDF page");
  assert.equal((view.match(/class="pdp-cap"/g) || []).length, 1);
  assert.ok(view.includes("[1,2].map"), "exactly two cards");
  assert.ok(view.indexOf("<h3>${esc(p.title)}</h3>") < view.indexOf("<p>${esc(p.description)}</p>"), "title above description");
  assert.ok(view.includes('<h1 class="h1s">') && view.includes('data-act="dl"') && view.includes('class="tb"'), "right column kept");
});
test("only a file the person may open is ever read for the preview (same rule as Download)", () => {
  assert.ok(view.includes("const op=!p.price||ok||(D.prof&&D.prof.is_admin)"), "same open rule as the Download button");
  const af = app.slice(app.indexOf("AF.pdf="), app.indexOf("A.dl=async"));
  assert.ok(af.includes('st.dataset.o!=="1"'), "locked file: stop before touching storage");
  assert.ok(!/download:\s*true|bump_download/.test(af), "a preview is never counted as a download");
  assert.ok(/createSignedUrl\(p\.file_path,300\)/.test(af), "signed link, short life, no download flag");
});
test("pdf.js is loaded lazily from a pinned version, only on this page", () => {
  assert.ok(/pdfjs-dist@"\+PDP\.V\+"\/build\//.test(app) && app.includes('V:"3.11.174"'), "pinned version");
  assert.ok(!/pdfjs/.test(html), "not loaded by app.html");
});
test("style rules exist, respect reduced motion, and cache-busting versions were bumped", () => {
  ["pdp-st", "pdp-c1", "pdp-c2", "pdp-fl", "pdp-cap", "pdpf", "pdpb"].forEach(k => assert.ok(css.includes(k), k));
  assert.ok(/prefers-reduced-motion:reduce\)\{\.pdp-fl/.test(css));
  assert.ok(html.includes("v8.css?v=pdp2") && html.includes("app.js?v=pdp3"));
});

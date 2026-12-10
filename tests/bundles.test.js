"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const CAT = require("../bundlecat.js"), B = require("../api/_bundles.js")._test;

test("catalog: every subject has sections and every template has a section", () => {
  CAT.SUBJECTS.forEach(s => assert.ok(CAT.sectionsFor(s).length >= 13, s));
  Object.keys(CAT.TEMPLATES).forEach(t => assert.ok(CAT.SECTIONS.some(x => x.tpl === t), t));
  assert.equal(new Set(CAT.SECTIONS.map(x => x.k)).size, CAT.SECTIONS.length);
});
const spec = { template: "numerical", subject: "Science", chapter: "", marks: 3, qtext: "q", atext: "", hasAnswer: true, custom: "" };
const good = { readable: true, question: "A car...", marks: 3, model: [{ h: "Given", t: "u=0" }, { h: "Formula", t: "v=u+at" }, { h: "Answer", t: "10 m/s" }], scheme: [{ s: "Formula", m: 1 }, { s: "Substitution", m: 1 }, { s: "Answer with unit", m: 1 }], keywords: ["acceleration"], dont_miss: ["Write the unit"], steps: [{ got: 1, note: "ok" }, { got: 0.5, note: "slip" }, { got: 0, note: "no unit" }], fix: ["Add the unit"], verdict: "ok" };
test("normTool accepts a valid marked answer and totals marks", () => { const r = B.normTool(good, spec); assert.equal(r.got, 1.5); assert.equal(r.steps[1].status, "partial"); assert.equal(r.steps[2].status, "missed"); });
test("normTool rejects a scheme that does not add up, wrong step count, and unexplained lost marks", () => {
  assert.equal(B.normTool(Object.assign({}, good, { scheme: [{ s: "a", m: 1 }] }), spec), null);
  assert.equal(B.normTool(Object.assign({}, good, { steps: [{ got: 1 }] }), spec), null);
  assert.equal(B.normTool(Object.assign({}, good, { fix: [] }), spec), null);
});
test("normTool works with no student answer and clamps marks given", () => {
  const s2 = Object.assign({}, spec, { hasAnswer: false }); const r = B.normTool(good, s2); assert.ok(!r.steps && r.scheme.length === 3);
  const hi = Object.assign({}, good, { steps: [{ got: 9 }, { got: 9 }, { got: 9 }], fix: [] }); assert.equal(B.normTool(hi, spec).got, 3);
});
test("normTool reports an unreadable answer", () => assert.equal(B.normTool({ readable: false, reason: "blurry" }, spec).unreadable, true));
test("prompt uses the admin's custom template when given, and treats inputs as data", () => {
  assert.ok(B.toolPrompt(spec).includes(CAT.TEMPLATES.numerical.rules));
  const p = B.toolPrompt(Object.assign({}, spec, { custom: "MY OWN RULES" })); assert.ok(p.includes("MY OWN RULES") && !p.includes(CAT.TEMPLATES.numerical.rules) && /DATA/.test(p));
});
test("ai.js routes bundletool, blocks guests, and never trusts the browser for access", () => {
  const a = read("api/ai.js"), b = read("api/_bundles.js");
  assert.ok(/BUN\.KINDS\.has\(b\.kind\)/.test(a) && /isGuest\) return res\.status\(401\)/.test(a.split("BUN.KINDS.has")[1].slice(0, 200)));
  assert.ok(/userRpc\(auth, "has_bundle"/.test(b) && /has !== true/.test(b));
});
test("migration 18 is repeatable, drops no user tables and guards every policy", () => {
  const s = read("supabase/18_bundles.sql");
  assert.ok(/begin;/i.test(s) && /commit;/i.test(s) && !/drop\s+table/i.test(s) && !/truncate/i.test(s));
  const pol = [...s.matchAll(/create policy (\w+) on (public\.\w+|storage\.objects)/g)].map(m => m[1]);
  assert.equal(new Set(pol).size, pol.length); pol.forEach(p => assert.ok(new RegExp("drop policy if exists " + p + " on").test(s), p));
  assert.ok(/'bundles_mode','soon'/.test(s), "students default to Coming soon");
  assert.ok(/revoke all on function public\.bundle_tool_left/.test(s) && /to service_role/.test(s), "usage counter is server-only");
});
test("app.html loads the bundle files after guest.js and admin2.js; nav and admin tab exist", () => {
  const h = read("app.html"); assert.ok(h.indexOf("bundlecat.js") > h.indexOf("guest.js") && h.indexOf("bundles.js") > h.indexOf("admin2.js") && h.includes("bundles.css"));
  assert.ok(/g:"Bundles"/.test(read("app.js")) && /"Bundles"/.test(read("admin.js")));
});

/* run the page code against stubs */
const box = { innerHTML: "" };
function boot(over) {
  const el = () => ({ classList: { toggle() {} }, dataset: {}, set innerHTML(v) { this.h = v }, get innerHTML() { return this.h || "" } });
  const D = Object.assign({ user: null, prof: null, set: {}, ch: [{ id: 1, subject: "Mathematics", name: "Real Numbers", pos: 1 }], pdfs: [] }, over.D || {});
  const A = {}, V = {}, AF = {}, noop = () => ({ then() {} });
  const sbStub = { from: t => { const q = { select: () => q, order: () => q, limit: () => q, then: r => r({ data: t === "bundles" ? (over.rows || []) : t === "bundle_items" ? (over.items || []) : (over.pays || []), error: null }) }; return q }, storage: { from: () => ({}) }, auth: { getSession: async () => ({ data: { session: null } }) } };
  const ctx = { window: {}, document: { addEventListener() {}, createElement: el, body: { appendChild() {} } }, location: { hash: "" }, Date, Math, JSON, Promise, setTimeout, console, sessionStorage: {}, TextDecoder, fetch: noop };
  ctx.window = ctx; ctx.BCAT = CAT;
  ctx.CH = { sb: sbStub, $: sel => sel === "#bnv" ? box : null, $$: () => [], esc: s => String(s == null ? "" : s).replace(/[&<>"']/g, "-"), V, AF, A, I: () => "", tt() {}, st: (k, d) => D.set[k] != null ? D.set[k] : d, pgh: t => "<h1>" + t + "</h1>", D, money: p => p ? "Rs" + p : "Free", date: () => "", modal() {}, closeModal() {}, chap: id => D.ch.find(c => c.id == id), WR: { box: () => "", reset() {}, payload: () => ({ files: [], text: "" }) }, AX: {} };
  vm.runInNewContext(read("bundles.js"), ctx); return { CH: ctx.CH, V, AF, D };
}
test("students see Coming soon (no contents, no prices) unless live; admin sees the real page", () => {
  const stu = boot({ D: { user: { id: "u" }, prof: { is_admin: false } } });
  const h = stu.V.bundles(""); assert.ok(/Coming soon/.test(h) && /Bundles are coming/.test(h) && !/Formula sheet|Rs/.test(h));
  const adm = boot({ D: { user: { id: "a" }, prof: { is_admin: true } } }); assert.ok(/id="bnv"/.test(adm.V.bundles("")));
  const live = boot({ D: { user: { id: "u" }, prof: { is_admin: false }, set: { bundles_mode: "live" } } }); assert.ok(/id="bnv"/.test(live.V.bundles("")));
  const hid = boot({ D: { set: { bundles_mode: "hidden" } } }); assert.ok(/Coming soon/.test(hid.V.bundles("")));
});
async function page(over, a) { box.innerHTML = ""; const t = boot(over); await t.AF.bundles(a); return box.innerHTML; }
const rowsB = [{ subject: "Mathematics", price: 199, blurb: "b" }, { subject: "All", price: 499 }];
const itm = (o) => Object.assign({ id: 1, subject: "Mathematics", section: "tpl_maths", title: "Maths template", mime: "application/pdf", preview: false, chapter_id: null, price: 0 }, o);
const stu = { user: { id: "u" }, prof: { is_admin: false }, set: { bundles_mode: "live", upi_id: "x@upi" } };
test("overview shows the 499 complete bundle, all three subjects and the AI demo", async () => {
  const h = await page({ D: stu, rows: rowsB }, "");
  assert.ok(/Rs|\u20B9499|₹499/.test(h) && /Get the complete bundle/.test(h) && /Mathematics/.test(h) && /Science/.test(h) && /Social Science/.test(h) && /bn-demo/.test(h) && /bn-marq/.test(h));
});
test("subject page: themed hero, buy buttons for the subject and the complete bundle, tiles with an AI badge", async () => {
  const h = await page({ D: stu, rows: rowsB }, "Mathematics");
  assert.ok(/bn-th-math/.test(h) && /data-a="s:Mathematics"/.test(h) && /data-a="all"/.test(h) && /class="bn-ai"/.test(h) && /bn-sh-orb/.test(h));
});
test("paid files are locked with a Buy button, free files open for a logged-in student", async () => {
  const paid = await page({ D: stu, rows: [rowsB[0]].concat([]), items: [itm({ price: 49 })] }, "Mathematics~tpl_maths");
  assert.ok(/data-a="i:1"/.test(paid) && /Buy /.test(paid) && !/data-act="bnopen"/.test(paid) && /Unlocks with the Maths bundle/.test(paid) && !/Check my answer/.test(paid));
  const free = await page({ D: stu, rows: rowsB, items: [itm({ price: 0 })] }, "Mathematics~tpl_maths");
  assert.ok(/data-act="bnopen"/.test(free) && /bn-pr free/.test(free) && !/Check my answer/.test(free));
});
test("an approved subject or complete purchase opens paid files and the checker; a file purchase opens only that file", async () => {
  const pays = a => [Object.assign({ user_id: "u", status: "approved", item_id: null }, a)];
  const sub = await page({ D: stu, rows: rowsB, items: [itm({ price: 49 })], pays: pays({ subject: "Mathematics" }) }, "Mathematics~tpl_maths"); assert.ok(/data-act="bnopen"/.test(sub) && /Check my answer/.test(sub));
  const all = await page({ D: stu, rows: rowsB, items: [itm({ price: 49 })], pays: pays({ subject: "All" }) }, "Mathematics~tpl_maths"); assert.ok(/data-act="bnopen"/.test(all) && /Check my answer/.test(all));
  const one = await page({ D: stu, rows: rowsB, items: [itm({ price: 49 }), itm({ id: 2, price: 49, title: "Other" })], pays: pays({ subject: "Mathematics", item_id: 1 }) }, "Mathematics~tpl_maths");
  assert.equal((one.match(/data-act="bnopen"/g) || []).length, 1); assert.ok(!/Check my answer/.test(one));
});
test("admin gets the file buttons and the working checker even in Coming soon mode", async () => {
  const D = { user: { id: "a" }, prof: { is_admin: true }, set: {} };
  const sec = await page({ D, rows: rowsB, items: [itm({ price: 99 })] }, "Mathematics~tpl_maths"); assert.ok(/data-act="bnopen"/.test(sec) && /Check my answer/.test(sec) && /Students currently see: <b>the Coming soon page/.test(sec));
});
test("a section that does not belong to the subject falls back to the subject page", async () => {
  const D = { user: { id: "a" }, prof: { is_admin: true }, set: {} };
  const out = await page({ D, rows: [] }, "Mathematics~tpl_biology"); assert.ok(/bundle/.test(out) && /bn-th-math/.test(out) && !/Check my answer/.test(out));
});
test("migration 19: repeatable, adds price, item purchases and the 499 complete bundle; access function covers all paths", () => {
  const s = read("supabase/19_bundles_pricing.sql");
  assert.ok(/begin;/i.test(s) && /commit;/i.test(s) && !/drop\s+table/i.test(s) && !/truncate/i.test(s));
  assert.ok(/add column if not exists price int not null default 0/.test(s) && /item_id bigint references public\.bundle_items\(id\) on delete cascade/.test(s));
  assert.ok(/values \('All',499/.test(s) && /p\.subject in \(p_subject,'All'\)/.test(s) && /i\.price=0 or i\.preview or public\.has_bundle\(i\.subject\)/.test(s));
  assert.ok(/new\.amount := v_price/.test(s) && /drop policy if exists ch_bundle_storage_read/.test(s));
});
test("the app menu starts the Bundles group with the overview page", () => { assert.ok(/g:"Bundles",i:"star",items:\[\["bundles","All bundles"/.test(read("app.js"))); });

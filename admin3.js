/* ConceptHub v9.3 admin AI assistant (v9.3: whole ZIP is always planned, Stop buttons, retry, duplicate guards).
   Admin-only chat: attach a ZIP of PDFs, say where things go, check the plan, press Run.
   Nothing is sent to the server except the chat text, a compact summary of the site and the ZIP's file names.
   The PDFs themselves are unzipped in this browser and uploaded with the admin's own login (the same database
   rules as the manual Upload file tab), so the AI can never do more than an admin can do by hand. */
(function () {
"use strict";
const { sb, $, $$, esc, S, D, A, I, tt, chap, matOf, TYPES, MATT } = CH;
const AX = CH.AX = CH.AX || {};
const PDF_TYPES = [...TYPES, ...MATT].filter(t => t !== "Mock test");
const LV_OK = { Easy: ["mcq"], Moderate: ["mcq", "numerical", "case"], Hard: ["mcq", "numerical", "case", "written"], Mix: ["mcq", "numerical", "case", "written"], Mock: ["mcq", "numerical", "case", "written"] };
const subCh = s => D.ch.filter(c => c.subject == s).sort((a, b) => (a.pos || 0) - (b.pos || 0));
const niceTitle = n => String(n || "").replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().replace(/^./, c => c.toUpperCase());
const baseName = p => String(p || "").split("/").pop();
const st = { msgs: [], files: [], src: "", busy: false, plans: {}, pid: 0, auto: false, cnt: null, cntAt: 0 };
let chatAC = null, saveChain = Promise.resolve();
const READ_PARALLEL = 3; /* PDFs read by the AI at the same time (saving stays one at a time) */
const sleepA = (ms, sig) => new Promise((ok, no) => { const t = setTimeout(ok, ms); if (sig) sig.addEventListener("abort", () => { clearTimeout(t); no(Object.assign(new Error("Stopped"), { name: "AbortError" })) }, { once: true }) });
const locked = fn => { const x = saveChain.then(fn); saveChain = x.catch(() => { }); return x };
const anyRunning = () => Object.values(st.plans).some(p => p.phase == "running");
/* a temporary busy/network error is retried (4 s, then 8 s) instead of failing the file */
async function withRetry(fn, sig) {
  for (let k = 0; ; k++) {
    try { return await fn() } catch (e) {
      if (e && e.name == "AbortError") throw e;
      const soft = e && (e.code == "busy" || e.code == "net" || e.status == 502 || e.status == 503 || e.status == 504);
      if (!soft || k >= 2) throw e;
      await sleepA(4000 * (k + 1), sig);
    }
  }
}
window.addEventListener("beforeunload", e => { if (anyRunning() || st.busy) { e.preventDefault(); e.returnValue = "" } });
const CHIPS = ["What is missing for Mathematics?", "How many files have I uploaded, by type?", "Which chapters have no quiz yet?", "Which chapters have no notes?", "Which quizzes or mocks have no questions?"];

/* ---------- small helpers ---------- */
function md(t) {
  const lines = esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").split("\n"); let out = "", ul = false;
  lines.forEach(l => { const m = l.match(/^\s*[-•*]\s+(.*)$/); if (m) { if (!ul) { out += "<ul>"; ul = true } out += "<li>" + m[1] + "</li>" } else { if (ul) { out += "</ul>"; ul = false } if (l.trim()) out += "<p>" + l + "</p>" } });
  return out + (ul ? "</ul>" : "");
}
function b64(blob) { return new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = () => bad(new Error("Could not read the file")); r.readAsDataURL(blob) }) }
async function pdfPages(f) { try { const t = await f.slice(0, Math.min(f.size, 3e6)).text(); const c = [...t.matchAll(/\/Type\s*\/Pages[\s\S]{0,300}?\/Count\s+(\d+)/g)].map(m => +m[1]); const n = Math.max(0, ...c); if (n > 0 && n < 2000) return n; const q = (t.match(/\/Type\s*\/Page[^s]/g) || []).length; return q || null } catch (e) { return null } }
let jszipP = null;
function loadZipLib() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  return jszipP || (jszipP = new Promise((ok, bad) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"; s.onload = () => window.JSZip ? ok(window.JSZip) : bad(new Error("ZIP reader did not load")); s.onerror = () => { jszipP = null; bad(new Error("Could not load the ZIP reader. Check your internet and try again.")) }; document.head.appendChild(s) }));
}

/* questions per quiz/mock set. Cached for a minute and refreshed after every run. If counting fails we stop:
   a wrong "0 questions" would make the AI say that everything is missing. */
async function qCounts() {
  if (st.cnt && Date.now() - st.cntAt < 60000) return st.cnt;
  const cnt = { quiz: {}, mock: {} };
  for (let a = 0; a < 300000; a += 1000) {
    const r = await sb.from("qbank").select("parent_id,kind").order("id").range(a, a + 999);
    if (r.error) throw new Error("Could not count the questions on the site (" + r.error.message + "). Please try again");
    (r.data || []).forEach(x => { const m = cnt[x.kind]; if (m) m[x.parent_id] = (m[x.parent_id] || 0) + 1 });
    if ((r.data || []).length < 1000) break;
  }
  st.cnt = cnt; st.cntAt = Date.now(); return cnt;
}
const setQ = (kind, id) => (st.cnt && st.cnt[kind] && st.cnt[kind][id]) || 0;

/* ---------- a compact, accurate picture of the site (counted here, never guessed by the AI) ---------- */
async function inventory() {
  await CH.load();
  const cnt = await qCounts();
  const qn = (kind, id) => cnt[kind][id] || 0, MT = ["Notes", "Handwritten", "Mind map", "NCERT solutions", "Question bank", "PYQ"];
  const subjects = S.map(name => {
    const files = D.pdfs.filter(p => p.subject == name && !p.hidden), chs = subCh(name), miss = { noNotes: [], noHandwritten: [], noMindMap: [], noNcertSolutions: [], noQuestionBank: [], noVideo: [], videoWithoutLength: [], noEasyQuiz: [], noModerateQuiz: [], noHardQuiz: [], noChapterMock: [], setsWithNoQuestions: [] };
    const wholeNcert = files.some(p => p.type == "NCERT solutions" && !p.chapter_id), wholeQb = files.some(p => p.type == "Question bank" && !p.chapter_id);
    const chapters = chs.map(c => {
      const f = t => files.filter(p => p.chapter_id == c.id && p.type == t).length, vs = D.vid.filter(v => v.chapter_id == c.id);
      const qz = l => { const s = D.quiz.filter(x => x.chapter_id == c.id && String(x.level) == l); s.forEach(x => { if (!qn("quiz", x.id)) miss.setsWithNoQuestions.push(x.title) }); return [s.length, s.reduce((a, x) => a + qn("quiz", x.id), 0)] };
      const ms = D.mock.filter(x => x.chapter_id == c.id && x.kind != "full"); ms.forEach(x => { if (!qn("mock", x.id)) miss.setsWithNoQuestions.push(x.title) });
      const o = { id: c.id, n: c.name, mat: {}, vid: { one: vs.filter(v => !v.is_playlist).length, pl: vs.filter(v => v.is_playlist).length }, quiz: { Easy: qz("Easy"), Moderate: qz("Moderate"), Hard: qz("Hard"), Mix: qz("Mix") }, mock: [ms.length, ms.reduce((a, x) => a + qn("mock", x.id), 0)] };
      MT.forEach(t => o.mat[t] = f(t));
      if (!o.mat.Notes) miss.noNotes.push(c.name); if (!o.mat.Handwritten) miss.noHandwritten.push(c.name); if (!o.mat["Mind map"]) miss.noMindMap.push(c.name);
      if (!o.mat["NCERT solutions"] && !wholeNcert) miss.noNcertSolutions.push(c.name); if (!o.mat["Question bank"] && !wholeQb) miss.noQuestionBank.push(c.name);
      if (!vs.length) miss.noVideo.push(c.name); else if (vs.some(v => !v.mins)) miss.videoWithoutLength.push(c.name);
      if (!o.quiz.Easy[0]) miss.noEasyQuiz.push(c.name); if (!o.quiz.Moderate[0]) miss.noModerateQuiz.push(c.name); if (!o.quiz.Hard[0]) miss.noHardQuiz.push(c.name); if (!ms.length) miss.noChapterMock.push(c.name);
      return o;
    });
    const pyqYears = [...new Set(files.filter(p => p.type == "PYQ" && p.year).map(p => +p.year))].sort(), fm = D.mock.filter(x => x.subject == name && x.kind == "full");
    miss.pyqYearsMissing2023to2026 = [2023, 2024, 2025, 2026].filter(y => !pyqYears.includes(y));
    return { name, chapterCount: chs.length, chapters, whole: { samplePapers: files.filter(p => p.type == "Sample papers").length, pyqYears, wholeSubjectNcert: wholeNcert, wholeSubjectQuestionBank: wholeQb, fullMocks: [fm.length, fm.reduce((a, x) => a + qn("mock", x.id), 0)] }, missing: miss };
  });
  const byType = {}; D.pdfs.forEach(p => byType[p.type] = (byType[p.type] || 0) + 1);
  const inv = { totals: { files: D.pdfs.length, hidden: D.pdfs.filter(p => p.hidden).length, quizzes: D.quiz.length, mocks: D.mock.length, questions: Object.values(cnt.quiz).concat(Object.values(cnt.mock)).reduce((a, b) => a + b, 0), videos: D.vid.length, filesByType: byType }, note: "quiz and mock values are [number of sets, number of questions]; mat values are file counts", subjects, files: [] };
  const fl = D.pdfs.map(p => [p.id, String(p.title || "").slice(0, 60), p.type, p.subject || null, p.chapter_id || null, p.year || null, p.hidden ? 1 : 0]);
  let cap = 500; do { inv.files = fl.slice(0, cap); cap -= 100 } while (JSON.stringify(inv).length > 62000 && cap > 0);
  if (fl.length > inv.files.length) inv.filesNote = "Only the newest " + inv.files.length + " files are listed. Counts above cover everything.";
  return inv;
}

/* ---------- reading the ZIP in the browser ---------- */
A.ai3file = async (a, el) => {
  const fl = [].slice.call(el.files || []); el.value = ""; if (!fl.length) return;
  const note = []; let added = 0, skipped = 0, dups = 0;
  const have = (nm, sz) => st.files.some(x => x.path == nm && (!sz || !x.size || x.size == sz));
  try {
    for (const f of fl) {
      if (/\.zip$/i.test(f.name) || f.type === "application/zip" || f.type === "application/x-zip-compressed") {
        tt("Opening " + f.name + "…");
        const Z = await loadZipLib(), z = await Z.loadAsync(f);
        Object.values(z.files).forEach(e => {
          if (e.dir) return; const nm = e.name;
          if (/(^|\/)(__MACOSX|\.)/.test(nm) || /(^|\/)(\.DS_Store|Thumbs\.db)$/i.test(nm)) return;
          if (!/\.pdf$/i.test(nm)) { skipped++; return }
          if (have(nm, (e._data && e._data.uncompressedSize) || 0)) { dups++; return }
          if (st.files.length >= 300) { skipped++; return }
          st.files.push({ path: nm, size: (e._data && e._data.uncompressedSize) || 0, get: () => e.async("blob").then(b => new Blob([b], { type: "application/pdf" })) }); added++;
        });
        st.src = (st.src ? st.src + ", " : "") + f.name;
      } else if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") {
        if (have(f.name, f.size)) { dups++; continue }
        if (st.files.length >= 300) { skipped++; continue }
        st.files.push({ path: f.name, size: f.size, get: () => Promise.resolve(f) }); added++; st.src = (st.src ? st.src + ", " : "") + f.name;
      } else skipped++;
    }
  } catch (e) { tt(e.message || "Could not open that file. Is it a valid ZIP?"); }
  if (dups) note.push(dups + " file" + (dups > 1 ? "s were" : " was") + " already added");
  if (skipped) note.push(skipped + " file" + (skipped > 1 ? "s were" : " was") + " skipped (only PDFs are used, 300 at most)");
  if (added) tt(added + " PDF" + (added > 1 ? "s" : "") + " ready" + (note.length ? ". " + note.join(". ") : "")); else if (note.length) tt(note.join(". "));
  drawZip();
};
A.ai3rmzip = () => { st.files = []; st.src = ""; drawZip() };
function drawZip() {
  const e = $("#ai3zip"); if (!e) return;
  if (!st.files.length) { e.innerHTML = ""; return }
  const mb = st.files.reduce((a, f) => a + (f.size || 0), 0) / 1048576;
  e.innerHTML = `<div class="ai3-zipbar"><span>${I("file", 16)}<b>${st.files.length} PDF${st.files.length > 1 ? "s" : ""}</b> ready${mb ? " · " + mb.toFixed(1) + " MB" : ""} <small class="mut">${esc(st.src.length > 90 ? st.src.slice(0, 90) + "\u2026" : st.src)}</small></span><span class="row gap"><details class="ai3-det"><summary class="mut sm">See list</summary><div class="ai3-list">${st.files.map((f, i) => `<div><small class="mut">${i}</small> ${esc(f.path)}</div>`).join("")}</div></details><button class="btn sec sm" data-act="ai3rmzip">Remove</button></span></div>`;
}

/* ---------- validation shared by all plan rows (same rules as the manual Upload file tab) ---------- */
function norm(r) {
  const cfg = matOf(r.ty);
  if (cfg.subject == "no") r.s = null; if (cfg.chapter == "no" || !r.s) r.c = null; if (cfg.year == "no") r.y = null;
  if (r.c) { const c = chap(r.c); if (!c || c.subject != r.s) { r.c = null; r.u = true } }
  r.issues = []; if (cfg.subject == "req" && !r.s) r.issues.push("choose the subject"); if (cfg.year == "req" && !r.y) r.issues.push("add the year"); if (cfg.chapter == "req" && !r.c) r.issues.push("choose the chapter");
  r.warn = cfg.chapter == "rec" && r.s && !r.c ? "no chapter" : "";
  r.dup = !!r.title && D.pdfs.some(p => p.id != r.id && p.type == r.ty && (p.subject || null) == r.s && (p.chapter_id || null) == r.c && (p.year || null) == r.y && String(p.title).trim().toLowerCase() == r.title.trim().toLowerCase());
  return r;
}
const okToRun = r => r.inc && !(r.issues && r.issues.length) && r.st != "ok" && r.st != "read";
const qIssues = r => (!r.full && !r.c) ? ["choose the chapter"] : [];

/* does the file name clearly name a different chapter than the one the AI picked? (flag it, never silently change it) */
const NOISE = new Set("the of in and a an to for on at by with pdf pdfs easy moderate hard mix quiz quizzes mock mocks test paper papers class cbse pyq set part notes social science mathematics maths math hindi english".split(" "));
const toks = t => String(t || "").toLowerCase().replace(/\.pdf$/, "").split(/[^a-z0-9]+/).map(w => w.length > 3 ? w.replace(/s$/, "") : w).filter(w => w && !NOISE.has(w) && !/^\d+$/.test(w));
function guardName(r) {
  if (!r.s || r.full || r.nochap) return;
  const parts = String(r.path || "").split("/"), ft = new Set(toks(parts.slice(-2).join(" ")));
  if (!ft.size) return;
  const score = c => { const ct = toks(c.name); return ct.length ? ct.filter(w => ft.has(w)).length / ct.length : 0 };
  let best = null, bs = 0; subCh(r.s).forEach(c => { const v = score(c); if (v > bs) { bs = v; best = c } });
  if (!best || bs < .75) return;
  if (!r.c) { r.c = best.id; r.u = true; r.hint = "chapter taken from the file name, please check"; return }
  const cur = chap(r.c);
  if (best.id != r.c && (cur ? score(cur) : 0) < bs - .3) { r.u = true; r.hint = "the file name looks like \u201c" + best.name + "\u201d" }
}
/* quizzes: one set per chapter and level is the normal layout, so a chapter that already has questions at that level is not ticked */
function qCheck(r) {
  r.have = 0; if (r.k != "quiz" || !r.c) return r;
  D.quiz.filter(x => x.subject == r.s && x.chapter_id == r.c && String(x.level) == r.lv).forEach(x => { r.have += setQ("quiz", x.id) });
  return r;
}

/* a row that changes one existing file; null when nothing would change */
function editRowFor(f, o, tt) {
  let title = o.t || f.title; tt = tt || {};
  if (!o.t) { if (tt.find) title = String(title).split(tt.find).join(tt.rep || ""); if (tt.pre) title = tt.pre + title; if (tt.suf) title = title + tt.suf; title = title.replace(/\s+/g, " ").trim().slice(0, 160) || f.title }
  const r = norm({ id: f.id, old: f, title, ty: o.ty || f.type, s: "s" in o ? o.s : f.subject || null, c: "c" in o ? o.c : f.chapter_id || null, y: "y" in o ? o.y : f.year || null, pr: "pr" in o ? o.pr : f.price || 0, u: false, st: "ready", err: "" });
  if (r.title == f.title && r.ty == f.type && (r.s || null) == (f.subject || null) && (r.c || null) == (f.chapter_id || null) && (r.y || null) == (f.year || null) && (r.pr || 0) == (f.price || 0)) return null;
  r.inc = !r.issues.length; return r;
}
const isEdit = t => String(t).startsWith("edit_");
const isDel = t => String(t).startsWith("delete_");
function matchWhere(w) {
  w = w || {};
  const inList = (val, rule) => Array.isArray(rule) ? rule.includes(val) : val == rule;
  return f => (!w.ty || inList(f.type, w.ty)) && (!w.s || inList(f.subject, w.s)) && (!("c" in w) || (f.chapter_id || null) == w.c) && (!("y" in w) || (f.year || null) == w.y) && (!("pr" in w) || (f.price || 0) == w.pr) && (!("hidden" in w) || !!f.hidden == w.hidden) && (!w.q || String(f.title || "").toLowerCase().includes(String(w.q).toLowerCase()));
}
function delRowFor(f) {
  return { id: f.id, old: f, title: f.title, ty: f.type, s: f.subject || null, c: f.chapter_id || null, y: f.year || null, pr: f.price || 0, file_path: f.file_path || null, inc: true, st: "ready", err: "", issues: [] };
}
function mkPlan(a, ask, used) {
  used = used || new Set();
  const id = ++st.pid, p = { id, type: a.type, rows: [], phase: "ready", msg: "", ask: String(ask || "").slice(0, 1200), stop: false, ac: null };
  const take = x => { const f = st.files[x.i]; if (!f || used.has(f)) return null; used.add(f); return f }; /* a file is in one row only */
  if (a.type == "upload") p.rows = a.items.map(x => { const f = take(x); if (!f) return null; const r = norm({ file: f, path: f.path, title: x.t || niceTitle(baseName(f.path)), ty: x.ty, s: x.s, c: x.c, y: x.y, pr: x.pr || 0, u: !!x.u, st: "ready", err: "" }); r.nochap = matOf(r.ty).chapter == "no"; guardName(r); norm(r); r.done = !!f.done; r.inc = !r.u && !r.issues.length && !r.dup && !r.warn && !r.done; return r }).filter(Boolean);
  else if (a.type == "import_questions") p.rows = a.items.map(x => { const f = take(x); if (!f) return null; const c = x.c && chap(x.c) && chap(x.c).subject == x.s ? x.c : null; const needCh = x.k == "quiz" || !x.full; const r = { file: f, path: f.path, k: x.k, lv: x.k == "quiz" ? x.lv : "Mock", full: !!x.full, s: x.s, c: x.full ? null : c, m: x.m || null, title: x.t || "", u: !!x.u || (needCh && !c), st: "ready", err: "", qs: null, held: [], info: "", hint: "", done: !!f.done }; guardName(r); r.issues = qIssues(r); qCheck(r); r.inc = !r.u && !r.issues.length && !r.have && !r.done; return r }).filter(Boolean);
  else if (a.type == "edit_file") { const f = D.pdfs.find(x => x.id == a.id); const r = f && editRowFor(f, a.set); if (r) p.rows = [r] }
  else if (a.type == "edit_many") { /* one rule, many files: the files are picked here from the full list, so any number works */
    const tt = a.title || {};
    p.rows = D.pdfs.filter(matchWhere(a.where)).map(f => editRowFor(f, a.set || {}, tt)).filter(Boolean) }
  else if (a.type == "edit_files") p.rows = a.items.map(x => { const f = D.pdfs.find(y => y.id == x.id); return f ? editRowFor(f, x.set) : null }).filter(Boolean);
  else if (a.type == "delete_file") { const f = D.pdfs.find(x => x.id == a.id); if (f) p.rows = [delRowFor(f)] }
  else if (a.type == "delete_many") { if (a.all || Object.keys(a.where || {}).length) p.rows = D.pdfs.filter(matchWhere(a.where)).map(delRowFor) }
  else if (a.type == "delete_files") { const seen = new Set(); p.rows = (a.ids || []).map(id => { if (seen.has(id)) return null; seen.add(id); const f = D.pdfs.find(y => y.id == id); return f ? delRowFor(f) : null }).filter(Boolean) }
  if (!p.rows.length) return null; st.plans[id] = p; return id;
}
/* which ZIP files are in no plan yet and not done: the honest answer to "did it take all of my files?" */
const plannedSet = () => { const s2 = new Set(); Object.values(st.plans).forEach(q => q.rows.forEach(r => r.file && s2.add(r.file))); return s2 };
const leftFiles = () => { const pl = plannedSet(); return st.files.filter(f => !pl.has(f) && !f.done) };
const lastBulk = () => Object.values(st.plans).filter(q => !isEdit(q.type) && !isDel(q.type)).reduce((m, q) => Math.max(m, q.id), 0);
const zipInfo = () => { const pl = plannedSet(); return st.files.map(f => ({ p: f.path, kb: Math.round((f.size || 0) / 1024), d: (f.done || pl.has(f)) ? 1 : 0 })) };

/* ---------- chat ---------- */
const hist = () => st.msgs.slice(-8).map(m => ({ r: m.r, t: (m.t || "").slice(0, 1500) }));
async function send(text, o) {
  o = o || {}; text = String(text || "").trim(); if (!text || st.busy) return;
  const um = { r: "u", t: text }; st.msgs.push(um); st.busy = true; chatAC = new AbortController(); draw(true);
  const ac = chatAC;
  try {
    const inv = await inventory();
    const body = { kind: "adminchat", message: o.ask || text, history: hist().slice(0, -1), inventory: inv, zip: zipInfo(), onlyNew: !!o.onlyNew };
    const j = await CH.WR.markless(body, ac.signal), d = j.data, used = new Set();
    let ids = (d.actions || []).map(a => mkPlan(a, o.ask ? (st.plans[o.merge] || {}).ask : text, used)).filter(Boolean), warn = "";
    if (!ids.length && (d.actions || []).some(a => isDel(a.type))) warn += "No existing files matched that delete filter.\n";
    const sx = d.stats || {};
    if (sx.asked > sx.kept) warn += "The AI listed " + sx.asked + " files but only " + sx.kept + " were usable (the rest had a wrong number or type). Check the plan.\n";
    if (sx.actionsDropped) warn += sx.actionsDropped + " extra plan" + (sx.actionsDropped > 1 ? "s were" : " was") + " left out (3 plans per reply at most). Ask for the rest in a new message.\n";
    if (o.merge && st.plans[o.merge]) {
      const t = st.plans[o.merge]; let added = 0;
      ids = ids.filter(q => { const x = st.plans[q]; if (x.type != t.type) return true; const fresh = x.rows.filter(r => !t.rows.some(y => y.file === r.file)); t.rows.push(...fresh); added += fresh.length; delete st.plans[q]; return false });
      if (added) { st.msgs.forEach(m => { if (m.plans) m.plans = m.plans.filter(i => i != t.id) }); ids.unshift(t.id) }
      else warn += "Nothing new was added to the plan.\n";
    }
    st.msgs.push({ r: "a", t: d.reply, plans: ids, warn: warn.trim() });
  } catch (e) {
    if (e && e.name == "AbortError") { const k = st.msgs.indexOf(um); if (k >= 0) st.msgs.splice(k, 1); const tb = $("#ai3t"); if (tb && !tb.value && !o.ask) tb.value = text; tt("Stopped. Nothing was changed.") }
    else st.msgs.push({ r: "a", t: "Sorry, that did not work: " + String(e && e.message === "login" ? "please log in again" : (e && e.message) || "unknown error").replace(/[.!\s]+$/, "") + ". Nothing was changed.", err: true });
  }
  st.busy = false; chatAC = null; draw(true);
}
A.ai3send = () => { const t = $("#ai3t"); if (!t) return; const v = t.value; t.value = ""; send(v) };
A.ai3chip = a => send(CHIPS[+a]);
A.ai3stop = () => { if (chatAC) chatAC.abort() };
A.ai3clear = () => { if (st.busy) return tt("Press Stop first"); if (anyRunning()) return tt("A run is in progress. Press Stop on the plan first."); st.msgs = []; st.plans = {}; draw() };
/* the plan did not include every PDF of the ZIP: ask for the rest with the SAME instruction and put them in the same plan */
A.ai3more = a => {
  const p = st.plans[a]; if (!p || st.busy || p.phase == "running") return; const n = leftFiles().length; if (!n) return tt("Every PDF is already in a plan");
  send("Add the remaining " + n + " PDF" + (n > 1 ? "s" : "") + " to the plan, with the same instructions as before.", { ask: (p.ask || "Put these PDFs where they belong.") + "\n(Now plan ONLY the ZIP files that have d:0. Use exactly the same instruction as above for them.)", merge: p.id, onlyNew: true });
};
document.addEventListener("keydown", e => {
  if (!e.target || e.target.id != "ai3t") return;
  if (e.key == "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); A.ai3send() }
  else if (e.key == "Escape" && st.busy) { e.preventDefault(); A.ai3stop() }
});

/* ---------- plan cards ---------- */
const chOpts = (s, v) => `<option value="">${s ? "No chapter" : "-"}</option>` + (s ? subCh(s).map(c => `<option value="${c.id}"${c.id == v ? " selected" : ""}>${esc(c.name)}</option>`).join("") : "");
const subOpts = (cfg, v) => ((cfg.subject == "opt" ? ["None", ...S] : S)).map(x => `<option${x == (v || "None") ? " selected" : ""}>${esc(x)}</option>`).join("");
function rowTag(r) { return (r.issues || []).map(x => `<span class="tag c3">${esc(x)}</span>`).join(" ") + (r.warn ? ` <span class="tag p">${esc(r.warn)}</span>` : "") + (r.dup ? ' <span class="tag p">already uploaded</span>' : "") + (r.done ? ' <span class="tag p">done earlier</span>' : "") + (r.u ? ' <span class="tag p">please check</span>' : "") + (r.hint ? ` <small class="mut">${esc(r.hint)}</small>` : "") }
function qTag(r) { return (r.info ? `<small class="mut">${esc(r.info)}</small> ` : "") + (r.issues || []).map(x => `<span class="tag c3">${esc(x)}</span>`).join(" ") + (r.have ? ` <span class="tag p">chapter already has ${r.have} questions here, tick to add another set</span>` : "") + (r.done ? ' <span class="tag p">done earlier</span>' : "") + (r.u ? ' <span class="tag p">please check</span>' : "") + (r.hint ? ` <small class="mut">${esc(r.hint)}</small>` : "") }
function statusHtml(r) { return r.st == "ok" ? '<span class="tag f">Done</span>' : r.st == "up" ? "Working…" : r.st == "bad" ? `<span class="tag c3">Failed</span><small class="upe"> ${esc(r.err)}</small>` : r.st == "read" ? '<span class="tag p">Read, waiting</span>' : "" }
function uploadRow(p, r, i) {
  const cfg = matOf(r.ty), lock = r.st == "up" || r.st == "ok" || p.phase == "running";
  return `<tr class="${r.st}"><td><input type="checkbox" data-ai3="${p.id}:${i}:inc"${r.inc ? " checked" : ""}${lock ? " disabled" : ""}></td><td class="ai3-f"><input class="in" data-ai3i="${p.id}:${i}:title" value="${esc(r.title)}"${lock ? " disabled" : ""}><small class="mut">${esc(r.path)}</small></td><td><select class="in xs2" data-ai3="${p.id}:${i}:ty"${lock ? " disabled" : ""}>${PDF_TYPES.map(t => `<option${t == r.ty ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></td><td>${cfg.subject == "no" ? '<span class="mut sm">-</span>' : `<select class="in xs2" data-ai3="${p.id}:${i}:s"${lock ? " disabled" : ""}>${subOpts(cfg, r.s)}</select>`}</td><td>${cfg.chapter == "no" || !r.s ? '<span class="mut sm">-</span>' : `<select class="in xs2" data-ai3="${p.id}:${i}:c"${lock ? " disabled" : ""}>${chOpts(r.s, r.c)}</select>`}</td><td>${cfg.year == "no" ? '<span class="mut sm">-</span>' : `<input class="in xs" type="number" min="2000" max="2100" data-ai3i="${p.id}:${i}:y" value="${r.y || ""}"${lock ? " disabled" : ""}>`}</td><td class="ai3-s" id="ai3s-${p.id}-${i}">${statusHtml(r)} ${rowTag(r)}</td></tr>`;
}
function qRow(p, r, i) {
  const lock = r.st == "up" || r.st == "ok" || p.phase == "running";
  return `<tr class="${r.st}"><td><input type="checkbox" data-ai3="${p.id}:${i}:inc"${r.inc ? " checked" : ""}${lock ? " disabled" : ""}></td><td class="ai3-f"><b>${esc(baseName(r.path))}</b><small class="mut">${esc(r.path)}</small></td><td>${r.k == "quiz" ? "Quiz · " + esc(r.lv) : r.full ? "Full mock" : "Chapter mock"}</td><td>${esc(r.s)}</td><td>${r.full ? '<span class="mut sm">Whole subject</span>' : `<select class="in xs2" data-ai3="${p.id}:${i}:c"${lock ? " disabled" : ""}>${chOpts(r.s, r.c).replace("No chapter", "Choose a chapter")}</select>`}</td><td class="ai3-s" id="ai3s-${p.id}-${i}">${statusHtml(r)} ${qTag(r)}</td></tr>`;
}
function editRow(p, r, i) {
  const o = r.old, ch = x => x ? (chap(x) || {}).name || "?" : "-", was = [o.type, o.subject || "-", ch(o.chapter_id), o.year || "-", "₹" + (o.price || 0)].join(" · "), now = [r.ty, r.s || "-", ch(r.c), r.y || "-", "₹" + (r.pr || 0)].join(" · ");
  return `<tr class="${r.st}"><td><input type="checkbox" data-ai3="${p.id}:${i}:inc"${r.inc ? " checked" : ""}${r.st == "ok" || p.phase == "running" ? " disabled" : ""}></td><td colspan="5"><b>${esc(o.title)}</b>${r.title != o.title ? ` → <b>${esc(r.title)}</b>` : ""}<br><small class="mut">Now: ${esc(was)}</small><br><small>After: ${esc(now)}</small></td><td class="ai3-s" id="ai3s-${p.id}-${i}">${statusHtml(r)} ${rowTag(r)}</td></tr>`;
}
function delRow(p, r, i) {
  const o = r.old, ch = x => x ? (chap(x) || {}).name || "?" : "-";
  const meta = [o.type, o.subject || "-", ch(o.chapter_id), o.year || "-", o.price ? "₹" + o.price : "Free", o.hidden ? "Hidden" : null].filter(Boolean).join(" · ");
  return `<tr class="${r.st}"><td><input type="checkbox" data-ai3="${p.id}:${i}:inc"${r.inc ? " checked" : ""}${r.st == "ok" || p.phase == "running" ? " disabled" : ""}></td><td colspan="5"><b>${esc(o.title)}</b><br><small class="mut">${esc(meta)}</small></td><td class="ai3-s" id="ai3s-${p.id}-${i}">${statusHtml(r)}</td></tr>`;
}
function coverHtml(p) {
  if (isEdit(p.type) || isDel(p.type) || p.id != lastBulk() || !st.files.length) return "";
  const left = leftFiles(), n = st.files.length, ok = n - left.length;
  return `<div class="ai3-cover${left.length ? " warn" : ""}">${left.length ? `<b>${ok} of ${n}</b> PDFs in your ZIP are in a plan or already done. <b>${left.length}</b> ${left.length > 1 ? "are" : "is"} in no plan yet: <small>${esc(left.slice(0, 3).map(f => baseName(f.path)).join(", "))}${left.length > 3 ? ", \u2026" : ""}</small> <button class="btn sm" data-act="ai3more" data-a="${p.id}"${st.busy || p.phase == "running" ? " disabled" : ""}>Add the remaining ${left.length} to this plan</button>` : `All <b>${n}</b> PDFs in your ZIP are in a plan or already done.`}</div>`;
}
function planHtml(p) {
  const n = p.rows.filter(okToRun).length, done = p.rows.filter(r => r.st == "ok").length, run = p.phase == "running";
  const head = p.type == "upload" ? `<tr><th></th><th>File and title</th><th>Type</th><th>Subject</th><th>Chapter</th><th>Year</th><th></th></tr>` : p.type == "import_questions" ? `<tr><th></th><th>File</th><th>Becomes</th><th>Subject</th><th>Chapter</th><th></th></tr>` : "";
  const body = p.rows.map((r, i) => p.type == "upload" ? uploadRow(p, r, i) : p.type == "import_questions" ? qRow(p, r, i) : isDel(p.type) ? delRow(p, r, i) : editRow(p, r, i)).join("");
  const label = p.type == "upload" ? "Upload plan" : p.type == "import_questions" ? "Quiz and mock import" : isDel(p.type) ? (p.rows.length > 1 ? "Delete " + p.rows.length + " existing files" : "Delete an existing file") : p.rows.length > 1 ? "Change to " + p.rows.length + " existing files" : "Change to an existing file";
  const held = p.type == "import_questions" ? p.rows.filter(r => r.st == "read" || (r.held && r.held.length)) : [];
  let btns;
  if (p.type == "import_questions") {
    const readN = p.rows.filter(r => r.st == "read").length;
    btns = `<button class="btn" data-act="ai3run" data-a="${p.id}"${run || !n ? " disabled" : ""}>${n ? `Read ${n} file${n > 1 ? "s" : ""} with AI` : "Nothing to read"}</button>` + (readN ? ` <button class="btn" data-act="ai3save" data-a="${p.id}"${run ? " disabled" : ""}>Save the clean questions</button>` : "") + (held.length ? ` <button class="btn sec" data-act="ai3review" data-a="${p.id}">Review held-back questions</button>` : "") + `<label class="chkl mut sm"><input type="checkbox" data-ai3c="auto"${st.auto ? " checked" : ""}> Save clean questions straight after reading</label>`;
  } else if (isDel(p.type)) {
    btns = `<button class="btn danger-btn" data-act="ai3run" data-a="${p.id}"${run || !n ? " disabled" : ""}>${n ? (n > 1 ? "Delete all " + n + " files" : "Delete file") : "Nothing selected"}</button>`;
  } else btns = `<button class="btn" data-act="ai3run" data-a="${p.id}"${run || !n ? " disabled" : ""}>${p.type == "upload" ? (n ? `Upload ${n} file${n > 1 ? "s" : ""}` : "Nothing selected") : (n ? (n > 1 ? "Apply to all " + n + " files" : "Apply change") : "Nothing to apply")}</button>`;
  return `<div class="ai3-plan card inner"><div class="row between"><b>${label}</b><span class="row gap"><span class="mut sm" id="ai3p-${p.id}">${done ? done + " done · " : ""}${p.rows.length} item${p.rows.length > 1 ? "s" : ""}${p.msg ? " · " + esc(p.msg) : ""}</span>${run ? `<button class="btn sec sm" data-act="ai3pstop" data-a="${p.id}">Stop</button>` : ""}</span></div>${coverHtml(p)}<div class="scx"><table class="tb ai3-tb">${head}${body}</table></div><div class="row gap mt">${btns}</div></div>`;
}
function draw(keep) {
  const log = $("#ai3log"); if (!log) return;
  log.innerHTML = (st.msgs.length ? st.msgs.map(m => `<div class="ai3-m ${m.r == "u" ? "me" : "bot"}${m.err ? " err" : ""}"><div class="ai3-b">${m.r == "u" ? esc(m.t).replace(/\n/g, "<br>") : md(m.t)}${m.warn ? `<p class="ai3-warn">${esc(m.warn).replace(/\n/g, "<br>")}</p>` : ""}${(m.plans || []).map(id => st.plans[id] ? planHtml(st.plans[id]) : "").join("")}</div></div>`).join("")
    : `<div class="ai3-empty"><h4>What can I do?</h4><ul><li><b>Upload a ZIP</b> of PDFs and tell me where they go, for example: "These are Maths chapter-wise notes, folder names are the chapters."</li><li><b>Quizzes and mocks:</b> attach question-paper PDFs and say "make these Easy quizzes for Science chapters" or "import as Maths full mock".</li><li><b>Ask me</b> what is uploaded, what is missing, which chapters have no quiz, and so on.</li><li><b>Fix or delete files:</b> "Change the year of Sample Paper 2 to 2025" or "Delete all Maths PYQ PDFs".</li></ul><p class="mut sm">I always show a plan first. Nothing is saved until you press the button on the plan.</p></div>`)
    + (st.busy ? '<div class="ai3-m bot"><div class="ai3-b mut">Thinking… <button class="btn sec sm" data-act="ai3stop">Stop</button></div></div>' : "");
  const sendBtn = $('[data-act="ai3send"]'); if (sendBtn) sendBtn.disabled = st.busy;
  if (keep) log.scrollTop = log.scrollHeight;
}
function liveRow(pid, i) { const p = st.plans[pid], r = p && p.rows[i], c = $("#ai3s-" + pid + "-" + i); if (c && r) c.innerHTML = statusHtml(r) + (isDel(p.type) ? "" : " " + (p.type == "import_questions" ? qTag(r) : rowTag(r))) }
function liveHead(pid, t) { const e = $("#ai3p-" + pid); if (e) e.textContent = t }

/* editing a plan row */
function onEdit(e) {
  const t = e.target, d = t.dataset || {}; const key = d.ai3 || d.ai3i; if (!key) return;
  const x = key.split(":"), p = st.plans[x[0]], r = p && p.rows[+x[1]]; if (!r) return; const f = x[2];
  if (f == "inc") r.inc = t.checked; else if (f == "title") r.title = t.value; else if (f == "ty") { r.ty = t.value; r.u = false } else if (f == "s") { r.s = t.value == "None" ? null : t.value; r.c = null; r.u = false } else if (f == "c") { r.c = +t.value || null; r.u = false } else if (f == "y") r.y = +t.value || null;
  if (f == "c" || f == "s" || f == "ty") r.hint = "";
  if (p.type == "import_questions") { if (f == "c") { r.u = false; r.issues = qIssues(r); qCheck(r); r.inc = !r.issues.length && !r.have } else if (f == "inc") r.issues = qIssues(r) }
  else if (!isDel(p.type)) { norm(r); if (f != "inc" && f != "title" && f != "y") r.inc = !r.issues.length && !r.dup && !r.warn }
  if (d.ai3i && e.type == "input") { if (f == "y") liveRow(p.id, +x[1]); return }
  if (e.type == "change") draw();
}
document.addEventListener("change", e => { if (e.target.dataset && e.target.dataset.ai3c == "auto") { st.auto = e.target.checked; return } if (e.target.dataset && e.target.dataset.ai3) onEdit(e) });
document.addEventListener("input", e => { if (e.target.dataset && e.target.dataset.ai3i) onEdit(e) });

/* ---------- running a plan ---------- */
const stamp = () => Date.now() + "-" + Math.random().toString(36).slice(2, 6) + "-";
async function upOne(r) {
  const blob = await r.file.get(), path = stamp() + baseName(r.path).replace(/[^a-zA-Z0-9._-]/g, "_");
  const u = await sb.storage.from("pdfs").upload(path, blob, { contentType: "application/pdf" }); if (u.error) return u.error.message;
  const pages = await pdfPages(blob);
  const ins = await sb.from("pdfs").insert({ title: r.title.trim(), description: "", subject: r.s, type: r.ty, chapter_id: r.c, year: r.y, price: r.pr || 0, pages, size_kb: Math.round(blob.size / 1024), file_path: path, pinned: false });
  if (ins.error) { await sb.storage.from("pdfs").remove([path]); return ins.error.message }
  return null;
}
async function editOne(r) {
  const res = await sb.from("pdfs").update({ title: r.title.trim(), type: r.ty, subject: r.s, chapter_id: r.c, year: r.y, price: r.pr || 0 }).eq("id", r.id); return res.error ? res.error.message : null;
}
async function delOne(r) {
  const res = await sb.from("pdfs").delete().eq("id", r.id);
  if (res.error) return res.error.message;
  if (r.file_path) await sb.storage.from("pdfs").remove([r.file_path]).catch(() => { });
  return null;
}
const qbankRow = (kind, pid, pos, q) => ({ kind, parent_id: pid, pos, q: q.q, options: q.options, answer: q.options ? q.answer : null, why: q.why, topic: q.topic, qtype: q.qtype, marks: q.marks, case_text: q.case_text, model_answer: q.model_answer, steps: q.steps });
const isClean = q => !q.review && (!q.options || q.answer != null);
async function extractOne(r, sig) {
  const blob = await r.file.get();
  if (blob.size > 3.1e6) return "This PDF is over 3 MB. Split it into parts (2 to 4 pages of questions at a time works best) and try again.";
  const data = await b64(blob), cn = r.c ? (chap(r.c) || {}).name || "" : "";
  const j = await withRetry(() => CH.WR.markless({ kind: "importqs", text: "", files: [{ mime: "application/pdf", data }], level: r.lv, subject: r.s, chapter: cn, solve: true }, sig), sig);
  const ok = LV_OK[r.lv] || LV_OK.Mix, all = j.data.questions || [], keep = all.filter(q => ok.includes(q.qtype));
  r.qs = keep.filter(isClean); r.held = keep.filter(q => !isClean(q)); r.dropped = all.length - keep.length;
  r.info = all.length + " questions: " + r.qs.length + " clean" + (r.held.length ? ", " + r.held.length + " need a check" : "") + (r.dropped ? ", " + r.dropped + " not allowed in " + r.lv : "");
  return all.length ? null : "No questions were found in this PDF.";
}
/* the set the questions go into: an empty set of the same chapter and level if one exists, else a new one */
const sameSet = r => x => x.subject == r.s && (r.full ? x.kind == "full" : x.chapter_id == r.c && x.kind != "full") && (r.k == "quiz" ? String(x.level) == r.lv : true);
/* the same questions are already saved in a set of this chapter and level (a second run, or the ZIP added twice) */
async function alreadyIn(r) {
  const first = r.qs && r.qs[0] && r.qs[0].q; if (!first) return null;
  const list = r.k == "quiz" ? D.quiz : D.mock, ids = list.filter(sameSet(r)).map(x => x.id); if (!ids.length) return null;
  const x = await sb.from("qbank").select("parent_id").eq("kind", r.k).in("parent_id", ids).eq("q", first).limit(1);
  if (x.error || !x.data || !x.data.length) return null;
  const hit = list.find(y => y.id == x.data[0].parent_id); return hit ? hit.title : "an existing set";
}
async function targetSet(r, qCount) {
  const T = r.k == "quiz" ? "quizzes" : "mocks", list = r.k == "quiz" ? D.quiz : D.mock;
  const same = sameSet(r);
  const cands = list.filter(same);
  for (const x of cands) { const c = await sb.from("qbank").select("id", { count: "exact", head: true }).eq("kind", r.k).eq("parent_id", x.id); if (!c.error && !c.count) return { id: x.id, created: false } }
  const c = r.c ? chap(r.c) : null, n = cands.length + 1, nm = baseName(r.path).replace(/\.pdf$/i, "");
  const title = (r.title || (r.k == "quiz" ? (c ? c.name + " " + r.lv.toLowerCase() + " quiz " + n : niceTitle(nm)) : r.full ? niceTitle(nm) : (c ? c.name + " chapter mock " + n : niceTitle(nm)))).slice(0, 160);
  const mins = r.m || ({ Easy: 30, Moderate: 40, Hard: 50, Mix: 40, Mock: r.full ? 180 : 60 }[r.lv] || 30), row = { subject: r.s, chapter_id: r.full ? null : r.c, title, mins, counts: true };
  if (r.k == "quiz") row.level = r.lv; else { row.kind = r.full ? "full" : "chapter"; row.pos = n }
  const ins = await sb.from(T).insert(row).select("id").single(); if (ins.error) throw new Error(ins.error.message);
  list.push(Object.assign({ id: ins.data.id }, row));
  return { id: ins.data.id, created: true };
}
async function saveOne(r) {
  if (!r.qs || !r.qs.length) return r.held && r.held.length ? "Only questions that need a check were found. Use Review held-back questions." : "No clean questions to save.";
  const dupIn = await alreadyIn(r);
  if (dupIn) { r.skipDup = true; r.info = "Skipped: the same questions are already in \u201c" + dupIn + "\u201d"; r.qs = []; return null }
  const t = await targetSet(r, r.qs.length), last = await sb.from("qbank").select("pos").eq("kind", r.k).eq("parent_id", t.id).order("pos", { ascending: false }).limit(1), base = last.data && last.data[0] ? last.data[0].pos + 1 : 0;
  const rows = r.qs.map((q, i) => qbankRow(r.k, t.id, base + i, q));
  for (let i = 0; i < rows.length; i += 100) { const x = await sb.from("qbank").insert(rows.slice(i, i + 100)); if (x.error) return /marks|case_text|model_answer|steps/.test(x.error.message) ? "Run supabase/06_written_answers_and_import.sql in Supabase first" : x.error.message }
  r.setId = t.id; r.saved = rows.length; r.info = rows.length + " questions saved" + (t.created ? " in a new set" : " in the empty set") + (r.held.length ? ", " + r.held.length + " held back" : ""); r.qs = []; return null;
}
async function runPlan(p, mode) {
  const todo = p.rows.filter(r => mode == "save" ? r.st == "read" : okToRun(r)); if (!todo.length) { p.phase = "ready"; return draw() }
  p.phase = "running"; p.stop = false; p.ac = new AbortController(); draw();
  const verb = mode == "save" ? "Saving " : p.type == "import_questions" ? "Reading " : isEdit(p.type) ? "Applying " : isDel(p.type) ? "Deleting " : "Uploading ";
  const conc = p.type == "import_questions" && mode != "save" ? READ_PARALLEL : (isEdit(p.type) || isDel(p.type)) ? 6 : 1;
  let ok = 0, bad = 0, fin = 0, skipN = 0, nxt = 0;
  const one = async r => {
    const i = p.rows.indexOf(r); r.st = "up"; r.err = ""; liveRow(p.id, i);
    let err = null, stopped = false;
    try {
      if (p.type == "upload") err = await upOne(r); else if (isEdit(p.type)) err = await editOne(r); else if (isDel(p.type)) err = await delOne(r);
      else if (mode == "save") err = await locked(() => saveOne(r));
      else { err = await extractOne(r, p.ac.signal); if (!err && st.auto) { const e2 = await locked(() => saveOne(r)); if (e2) err = e2 } }
    } catch (ex) { if (ex && ex.name == "AbortError") stopped = true; else err = (ex && ex.message) || "Failed" }
    if (stopped) r.st = "ready";
    else if (err) { r.st = "bad"; r.err = err; bad++ }
    else { r.st = p.type == "import_questions" && mode != "save" && !(st.auto && (r.saved || r.skipDup)) ? "read" : "ok"; ok++; if (r.skipDup) skipN++; if (r.st == "ok" && r.file) r.file.done = true }
    fin++; liveHead(p.id, p.stop ? "Stopping…" : verb + Math.min(fin + 1, todo.length) + " of " + todo.length + "…"); liveRow(p.id, i);
  };
  liveHead(p.id, verb + "1 of " + todo.length + "…");
  await Promise.all(Array.from({ length: Math.min(conc, todo.length) }, async () => { while (!p.stop) { const r = todo[nxt++]; if (!r) return; await one(r) } }));
  const stoppedN = todo.filter(r => r.st == "ready").length, wasStopped = p.stop;
  p.phase = "ready"; p.msg = ""; p.ac = null; p.stop = false; st.cnt = null; await CH.load();
  const what = p.type == "upload" ? "uploaded" : isEdit(p.type) ? "updated" : isDel(p.type) ? "deleted" : mode == "save" ? "saved" : "read";
  const failed = p.rows.filter(r => r.st == "bad").map(r => baseName(r.path || (r.old && r.old.title) || "file") + ": " + r.err).slice(0, 8);
  const left = (isEdit(p.type) || isDel(p.type)) ? 0 : st.files.filter(f => !f.done).length;
  st.msgs.push({ r: "a", t: "Run result: " + ok + " file" + (ok == 1 ? "" : "s") + " " + what + (bad ? ", " + bad + " failed" : "") + (skipN ? ", " + skipN + " skipped because the same questions were already saved" : "") + "." + (wasStopped ? "\nYou stopped the run" + (stoppedN ? ": " + stoppedN + " file" + (stoppedN == 1 ? " was" : "s were") + " not processed. Press the button on the plan to continue." : ".") : "") + (failed.length ? "\n" + failed.map(x => "- " + x).join("\n") + (bad ? "\nPress the button on the plan again to retry the failed ones." : "") : "") + (p.type == "import_questions" && mode != "save" && p.rows.some(r => r.st == "read") ? "\nThe questions are read but not saved yet. Press **Save the clean questions**, or review the held-back ones first." : "") + (st.files.length && left ? "\n**" + (st.files.length - left) + " of " + st.files.length + " PDFs in the ZIP are done, " + left + " still to do.**" : st.files.length && !isEdit(p.type) && !isDel(p.type) ? "\n**All " + st.files.length + " PDFs in the ZIP are done.**" : ""), sys: true });
  draw(true);
}
A.ai3run = a => { const p = st.plans[a]; if (!p || p.phase == "running") return; if (p.type == "upload") { const n = p.rows.filter(okToRun).length; if (!n) return tt("Nothing selected, or some rows still need fixing"); } if (isDel(p.type)) { const n = p.rows.filter(okToRun).length; if (!n) return tt("Nothing selected to delete"); if (!confirm("Permanently delete " + n + " file" + (n > 1 ? "s" : "") + " for good? This cannot be undone.")) return; } runPlan(p) };
A.ai3save = a => { const p = st.plans[a]; if (p && p.phase != "running") runPlan(p, "save") };
A.ai3pstop = a => { const p = st.plans[a]; if (!p || p.phase != "running") return; p.stop = true; if (p.ac) p.ac.abort(); liveHead(p.id, "Stopping…") };
/* held-back (unclear) questions open in the normal question editor, where each one can be fixed before saving */
A.ai3review = async a => {
  const p = st.plans[a]; if (!p) return; const r = p.rows.find(x => x.held && x.held.length); if (!r) return tt("Nothing to review");
  try { const t = r.setId ? { id: r.setId } : await targetSet(r, r.held.length); r.setId = t.id; await CH.load(); if (!CH.QMH) return tt("Question editor not ready. Refresh the page."); CH.QMH.review(r.k, t.id, r.held); r.info = r.held.length + " opened for review"; liveRow(p.id, p.rows.indexOf(r)) } catch (e) { tt(e.message || "Could not open the editor") }
};

/* ---------- the tab ---------- */
(function css() {
  if (document.getElementById("ai3css")) return; const s = document.createElement("style"); s.id = "ai3css";
  s.textContent = `.ai3{padding:0;overflow:hidden}.ai3-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;padding:18px 20px 8px}.ai3-head h3{margin:0}.ai3-chips{display:flex;gap:8px;flex-wrap:wrap;padding:6px 20px 10px}.ai3-log{height:min(62vh,640px);min-height:320px;overflow:auto;padding:10px 20px;background:var(--bg);border-top:1px solid var(--ln);border-bottom:1px solid var(--ln)}.ai3-m{display:flex;margin:10px 0}.ai3-m.me{justify-content:flex-end}.ai3-b{max-width:min(100%,920px);padding:10px 14px;border-radius:16px;background:var(--sf);border:1px solid var(--ln);font-size:15px;line-height:1.55;min-width:0}.ai3-m.me .ai3-b{background:var(--bl);color:#fff;border-color:var(--bl);max-width:80%}.ai3-m.err .ai3-b{background:var(--badbg)}.ai3-b p{margin:0 0 6px}.ai3-b ul{margin:4px 0 6px 18px;padding:0}.ai3-b li{margin:2px 0}.ai3-empty{max-width:640px;margin:18px auto;color:var(--ink)}.ai3-empty ul{padding-left:18px}.ai3-empty li{margin:8px 0}.ai3-zip{padding:0 20px}.ai3-zipbar{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px;padding:8px 12px;border-radius:12px;background:var(--sf2)}.ai3-list{max-height:180px;overflow:auto;font-size:13px;padding:6px 0}.ai3-in{display:flex;gap:10px;align-items:flex-end;padding:12px 20px 16px}.ai3-in textarea{flex:1;min-height:46px;resize:vertical}.ai3-in label.ib{cursor:pointer}.ai3-plan{margin:10px 0 2px;padding:12px}.ai3-tb td,.ai3-tb th{vertical-align:top;padding:6px 8px}.ai3-f{min-width:200px}.ai3-f small{display:block;word-break:break-all}.ai3-s{min-width:120px}.ai3-tb tr.ok{opacity:.65}.ai3-tb tr.bad td{background:var(--badbg)}.ai3-plan .chkl{margin-left:6px}.ai3-cover{margin:8px 0;padding:8px 12px;border-radius:12px;background:var(--sf2);font-size:14px}.ai3-cover.warn{border:1px solid #d9a441}.ai3-cover .btn{margin-left:6px}.ai3-warn{color:#b45309;font-size:14px}@media(max-width:700px){.ai3-head,.ai3-chips,.ai3-log,.ai3-zip,.ai3-in{padding-left:12px;padding-right:12px}.ai3-m.me .ai3-b{max-width:92%}.ai3-log{height:58vh}}`;
  document.head.appendChild(s);
})();
CH.AI3 = { st, norm, mkPlan, runPlan, inventory, isClean, draw, md, guardName, leftFiles, toks }; /* exposed for the tests */
AX["AI Assistant"] = async e => {
  e.innerHTML = `<div class="card ai3"><div class="ai3-head"><div><h3>${I("spark", 18)} AI assistant</h3><p class="mut sm">Only admins see this. Attach a ZIP of PDFs and tell me where they go, or ask what is uploaded and what is missing.</p></div><button class="btn sec sm" data-act="ai3clear">New chat</button></div><div class="ai3-chips">${CHIPS.map((c, i) => `<button class="pill" data-act="ai3chip" data-a="${i}">${esc(c)}</button>`).join("")}</div><div class="ai3-log" id="ai3log"></div><div class="ai3-zip" id="ai3zip"></div><div class="ai3-in"><label class="ib" for="ai3f" title="Attach a ZIP or PDFs" aria-label="Attach">${I("file", 18)}</label><input id="ai3f" type="file" accept=".zip,.pdf,application/zip,application/pdf" multiple hidden data-act="ai3file"><textarea class="in" id="ai3t" rows="2" placeholder="Example: these are Maths notes, one PDF per chapter. Or ask: what is missing for Science?"></textarea><button class="btn" data-act="ai3send">${I("send", 16)} Send</button></div></div>`;
  draw(true); drawZip();
};
})();

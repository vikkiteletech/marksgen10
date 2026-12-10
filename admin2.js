/* ConceptHub v4 admin: quizzes, mocks, unlock requests, student roadmaps */
(function () {
"use strict";
const { sb, $, $$, esc, S, D, A, I, tt, chap, modal, closeModal, date } = CH;
const AX = CH.AX = {}, sub = s => D.ch.filter(c => c.subject == s).sort((a, b) => a.pos - b.pos);
let AS = { sub: "Mathematics", ch: "", tab: "Quizzes" };
const fg = (l, i) => `<div class="fg"><label>${l}</label>${i}</div>`, sel = (id, arr, v, ex) => `<select class="in" id="${id}"${ex || ""}>${arr.map(x => `<option${x == v ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
const chSel = (id, s, v, whole) => `<select class="in" id="${id}">${whole ? '<option value="">Whole subject (no chapter)</option>' : '<option value="">Choose a chapter</option>'}${sub(s).map(c => `<option value="${c.id}"${c.id == v ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select>`;
const redraw = () => A.atab(AS.tab);
const LV = ["Easy", "Moderate", "Hard", "Mix"];

/* ---------- question import: instant text format, CSV, JSON, or AI reading of PDFs and photos ---------- */
const LEVEL_OK = { Easy: ["mcq"], Moderate: ["mcq", "numerical", "case"], Hard: ["mcq", "numerical", "case", "written"], Mix: ["mcq", "numerical", "case", "written"], Mock: ["mcq", "numerical", "case", "written"] };
const TYPE_NAME = { mcq: "MCQ", numerical: "Numerical", case: "Case-based", written: "Written (upload answer)" };
const LEVEL_NOTE = { Easy: "Easy sets take MCQs only.", Moderate: "Moderate sets take MCQs, numericals and case-based questions, all with options.", Hard: "Hard sets take MCQs, numericals, case-based and a few written questions (students upload their answer).", Mix: "Mix sets take every question type.", Mock: "Mocks take every question type: MCQ, numerical, case-based and written (2, 3 and 5 mark answers)." };
const HELP = `Q: What is the sum of the first 10 natural numbers?
A) 45   B) 55   C) 50   D) 100
Ans: B
Why: n(n+1)/2 with n = 10 gives 55.
Topic: Arithmetic progression
Marks: 1
Type: numerical        (mcq, numerical, case or written)

Case-based: add  Case: <passage>  (use  Case: same  on the next question to reuse it)

Written (no options, students upload their answer):
Q: Find the HCF of 96 and 404 by prime factorisation.
Type: written
Marks: 3
Model: 96 = 2^5 x 3 and 404 = 2^2 x 101, so HCF = 2^2 = 4.
Steps: Prime factors of 96 | 1 ; Prime factors of 404 | 1 ; HCF with answer | 1

(leave one blank line, then the next question)`;
const normType = (t, hasOpts) => { t = String(t || "").toLowerCase(); if (/written|long|short|vsa|subjective|upload/.test(t)) return "written"; if (/case/.test(t)) return "case"; if (/num/.test(t)) return "numerical"; if (/mcq|assert|choice|obj/.test(t)) return "mcq"; return hasOpts ? "mcq" : "written" };
function parseSteps(txt) {
  return String(txt || "").split(/\s*;\s*|\s*\n\s*/).map(x => { const m = x.match(/^(.*?)\s*[|:]\s*([0-9]+(?:\.5)?)\s*$/) || x.match(/^(.*?)\s+([0-9]+(?:\.5)?)\s*$/); return m ? { s: m[1].trim(), m: +m[2] } : null }).filter(x => x && x.s && x.m > 0);
}
/* one record from loose fields; returns {rec} or {err} */
function mkRec(f, prevCase) {
  const q = String(f.q || "").replace(/\s+/g, " ").trim(); if (!q) return { err: "no question text" };
  const o = ["a", "b", "c", "d"].map(k => String(f[k] || "").trim()), has = o.some(Boolean);
  if (has && o.some(x => !x)) return { err: "needs four options A to D" };
  let type = normType(f.type, has);
  if (type !== "written" && !has) type = "written";
  if (type === "written" && has) type = "mcq";
  let marks = Math.max(1, Math.min(6, Math.round(+f.marks) || 0)), steps = null, ans = null;
  let cs = String(f.case || "").replace(/\s+/g, " ").trim(); if (/^same$/i.test(cs)) cs = prevCase || "";
  if (type === "written") {
    const st = parseSteps(f.steps), sm = st.reduce((a, x) => a + x.m, 0);
    if (st.length) { if (!marks) marks = Math.max(1, Math.min(6, Math.round(sm))); if (Math.abs(sm - marks) < .01) steps = st; else return { err: "steps add up to " + sm + " but marks are " + marks } }
    return { rec: { q, options: null, answer: null, marks: marks || 3, case_text: cs || null, model_answer: String(f.model || f.ansRaw || "").trim() || null, steps, topic: String(f.topic || "").trim() || null, why: String(f.why || "").trim() || null, qtype: "written" } };
  }
  const a = String(f.ans || f.ansRaw || "").trim().match(/^\(?([A-Da-d1-4])\)?(?![A-Za-z0-9])/);
  if (a) { const c = a[1].toUpperCase(); ans = /\d/.test(c) ? +c - 1 : "ABCD".indexOf(c) }
  return { rec: { q, options: o, answer: ans, marks: marks || 1, case_text: cs || (type === "case" ? null : null), model_answer: null, steps: null, topic: String(f.topic || "").trim() || null, why: String(f.why || "").trim() || null, qtype: type } };
}
function parseQs(txt) {
  const blocks = String(txt).replace(/\r/g, "").split(/\n\s*\n/).map(b => b.trim()).filter(Boolean), out = [], errs = []; let prevCase = "";
  blocks.forEach((b, bi) => {
    const f = { q: "" }; let mode = "q", m;
    const put = (k, v) => { f[k] = (f[k] ? f[k] + " " : "") + v };
    b.split("\n").forEach(l => {
      if ((m = l.match(/^\s*(?:why|explanation|reason)\s*[:=-]\s*(.*)$/i))) { f.why = m[1]; mode = "why" }
      else if ((m = l.match(/^\s*topic\s*[:=-]\s*(.*)$/i))) { f.topic = m[1]; mode = "t" }
      else if ((m = l.match(/^\s*(?:type|qtype)\s*[:=-]\s*(.*)$/i))) { f.type = m[1]; mode = "t" }
      else if ((m = l.match(/^\s*marks?\s*[:=-]\s*(\d+)/i))) { f.marks = m[1]; mode = "t" }
      else if ((m = l.match(/^\s*(?:model(?:\s*answer)?|solution)\s*[:=-]\s*(.*)$/i))) { f.model = m[1]; mode = "model" }
      else if ((m = l.match(/^\s*(?:steps|scheme|marking(?:\s*scheme)?)\s*[:=-]\s*(.*)$/i))) { f.steps = m[1]; mode = "steps" }
      else if ((m = l.match(/^\s*case\s*[:=-]\s*(.*)$/i))) { f.case = m[1]; mode = "case" }
      else if ((m = l.match(/^\s*(?:ans(?:wer)?|correct)\s*[:=-]\s*(.*)$/i))) { f.ansRaw = m[1]; f.ans = m[1]; mode = "ans" }
      else if (/^\s*\(?[Aa][).:]\s/.test(l) && !/^\s*\(?[Aa][).:]\s*$/.test(l)) {
        l.split(/\s+(?=\(?[A-Da-d][).:]\s)/).forEach(pc => { const mm = pc.match(/^\s*\(?([A-Da-d])[).:]\s*(.*)$/); if (mm) f[mm[1].toLowerCase()] = mm[2].trim() }); mode = "o";
      }
      else if ((m = l.match(/^\s*\(?([B-Db-d])[).:]\s*(.*)$/)) && (f.a != null || mode == "o")) { f[m[1].toLowerCase()] = m[2].trim(); mode = "o" }
      else if ((m = l.match(/^\s*(?:Q\d*\s*[:.)]|\d+\s*[.)])\s*(.*)$/i)) && (!f.q || /^\s*Q/i.test(l))) { f.q += (f.q ? " " : "") + m[1]; mode = "q" }
      else if (mode == "q") f.q += " " + l.trim();
      else if (mode == "why") f.why += " " + l.trim();
      else if (mode == "model") f.model += " " + l.trim();
      else if (mode == "steps") f.steps += "\n" + l.trim();
      else if (mode == "case") f.case += " " + l.trim();
      else if (mode == "ans") { f.ansRaw += " " + l.trim() }
    });
    const r = mkRec(f, prevCase);
    if (r.err) return errs.push("Block " + (bi + 1) + ": " + r.err);
    if (r.rec.case_text) prevCase = r.rec.case_text;
    out.push(r.rec);
  });
  return { out, errs };
}
function csvRows(t) {
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c == '"') { if (t[i + 1] == '"') { cur += '"'; i++ } else q = false } else cur += c }
    else if (c == '"') q = true; else if (c == ",") { row.push(cur); cur = "" } else if (c == "\n") { row.push(cur); rows.push(row); row = []; cur = "" } else if (c != "\r") cur += c;
  }
  row.push(cur); rows.push(row); return rows.filter(r => r.some(x => x.trim()));
}
function fromCsv(t) {
  const R = csvRows(t), out = [], errs = []; if (R.length < 2) return { out, errs: ["The CSV needs a header row and at least one question"] };
  const H = R[0].map(h => h.trim().toLowerCase().replace(/[^a-z]/g, "")), at = (...n) => H.findIndex(h => n.includes(h)); let prevCase = "";
  const ix = { type: at("type", "qtype"), q: at("question", "q", "questiontext"), a: at("a", "optiona", "option1"), b: at("b", "optionb", "option2"), c: at("c", "optionc", "option3"), d: at("d", "optiond", "option4"), ans: at("answer", "ans", "correct", "correctanswer"), marks: at("marks", "mark"), topic: at("topic"), why: at("why", "explanation", "reason"), model: at("model", "modelanswer", "solution"), steps: at("steps", "scheme", "markingscheme"), case: at("case", "casetext", "passage") };
  if (ix.q < 0) return { out, errs: ["The CSV needs a column named question"] };
  R.slice(1).forEach((r, i) => { const f = {}; Object.keys(ix).forEach(k => { f[k] = ix[k] >= 0 ? r[ix[k]] || "" : "" }); const x = mkRec(f, prevCase); if (x.err) errs.push("Row " + (i + 2) + ": " + x.err); else { if (x.rec.case_text) prevCase = x.rec.case_text; out.push(x.rec) } });
  return { out, errs };
}
function fromJson(t) {
  let d; try { d = JSON.parse(t) } catch (e) { return { out: [], errs: ["That is not valid JSON"] } }
  const l = Array.isArray(d) ? d : Array.isArray(d.questions) ? d.questions : []; const out = [], errs = []; let prevCase = "";
  l.forEach((x, i) => { const o = Array.isArray(x.options) ? x.options : []; const f = { type: x.type || x.qtype, q: x.q || x.question, a: o[0], b: o[1], c: o[2], d: o[3], ans: x.answer != null ? (typeof x.answer == "number" ? "ABCD"[x.answer] : x.answer) : "", marks: x.marks, topic: x.topic, why: x.why, model: x.model_answer || x.model, steps: Array.isArray(x.steps) ? x.steps.map(s => s.s + " | " + s.m).join(" ; ") : x.steps, case: x.case_text || x.case }; const r = mkRec(f, prevCase); if (r.err) errs.push("Item " + (i + 1) + ": " + r.err); else { if (r.rec.case_text) prevCase = r.rec.case_text; out.push(r.rec) } });
  return { out, errs };
}
/* rule for what a set may contain */
const levelIssue = (r, level) => { const ok = LEVEL_OK[level] || LEVEL_OK.Mix, t = r.qtype; return ok.includes(t) ? "" : (TYPE_NAME[t] || t) + " questions are not allowed in " + level + " sets" };

/* ---------- quizzes and mocks (one editor, two kinds) ---------- */
async function qmTab(e, kind) {
  AS.tab = kind == "quiz" ? "Quizzes" : "Mocks"; const T = kind == "quiz" ? "quizzes" : "mocks";
  const list = (await sb.from(T).select("*").eq("subject", AS.sub).order("pos")).data || [], ids = list.map(x => x.id);
  const cnt = {}; if (ids.length) { const r = await sb.from("qbank").select("parent_id").eq("kind", kind).in("parent_id", ids).limit(5000); (r.data || []).forEach(x => cnt[x.parent_id] = (cnt[x.parent_id] || 0) + 1) }
  const rows = list.filter(x => !AS.ch || x.chapter_id == AS.ch).map(x => { const c = x.chapter_id ? chap(x.chapter_id) : null; return `<tr><td><b>${esc(x.title)}</b><br><small class="mut">${c ? esc(c.name) : "Whole subject"}</small></td><td>${kind == "quiz" ? x.level : (x.kind == "full" ? "Full" : "Chapter") + " #" + x.pos}</td><td>${x.mins} min</td><td>${cnt[x.id] || 0}</td><td><label class="chkl"><input type="checkbox" data-act="qmcount" data-a="${kind}:${x.id}"${x.counts ? " checked" : ""}> counts</label></td><td class="nw"><button class="btn sec sm" data-act="qmq" data-a="${kind}:${x.id}">Questions</button> <button class="btn sec sm" data-act="qmdel" data-a="${kind}:${x.id}">Delete</button></td></tr>` }).join("");
  e.innerHTML = `<div class="row gap mb">${sel("qs", S, AS.sub, ' data-act="qmsub"')}<select class="in" id="qch" data-act="qmch"><option value="">All chapters</option>${sub(AS.sub).map(c => `<option value="${c.id}"${c.id == AS.ch ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
${coverage(kind, list, cnt)}
<div class="card form"><h3>Add a ${kind == "quiz" ? "quiz" : "mock test"} for ${esc(AS.sub)}</h3>
${kind == "quiz" ? `<div class="row gap">${fg("Level", sel("qm-lv", LV, "Easy"))}${fg("Chapter", chSel("qm-ch", AS.sub, AS.ch, true))}</div>` : `<div class="row gap">${fg("Kind", sel("qm-kind", ["Chapter mock", "Full mock"], "Chapter mock"))}${fg("Chapter (for chapter mocks)", chSel("qm-ch", AS.sub, AS.ch, true))}</div>`}
<div class="row gap">${fg("Title", `<input class="in" id="qm-t" placeholder="${kind == "quiz" ? "e.g. Triangles easy quiz 1" : "e.g. Triangles chapter mock 1"}">`)}${fg("Time in minutes", `<input class="in" id="qm-m" type="number" min="1" placeholder="${kind == "quiz" ? "Easy 30, Moderate 40, Hard 50" : "Chapter mock 60, Full mock 180"}">`)}${kind == "mock" ? fg("Order number (1 to 3 per chapter)", '<input class="in" id="qm-p" type="number" min="1" value="1">') : ""}</div>
<label class="mut sm chkl"><input type="checkbox" id="qm-c" checked> Counts for evaluation (badges and analytics). Untick for practice-only.</label><button class="btn" data-act="qmadd" data-a="${kind}">Add ${kind == "quiz" ? "quiz" : "mock"}</button></div>
<div class="card scx mt"><table class="tb"><tr><th>${kind == "quiz" ? "Quiz" : "Mock"}</th><th>${kind == "quiz" ? "Level" : "Type"}</th><th>Time</th><th>Questions</th><th>Evaluation</th><th></th></tr>${rows || '<tr><td colspan="6" class="mut">Nothing added yet.</td></tr>'}</table></div>`;
}
/* one glance: which chapters have every Easy / Moderate / Hard quiz and a chapter mock, and how many questions each holds */
function coverage(kind, list, cnt) {
  const cs = sub(AS.sub), cols = kind == "quiz" ? ["Easy", "Moderate", "Hard"] : ["Mock"];
  const cell = (c, col) => {
    const l = list.filter(x => x.chapter_id == c.id && (kind == "quiz" ? String(x.level) == col : x.kind != "full"));
    if (!l.length) return `<td><button class="btn sec sm cvm" data-act="qmquick" data-a="${kind}:${c.id}:${col}">+ Create</button></td>`;
    const q = l.reduce((a, x) => a + (cnt[x.id] || 0), 0), empty = l.some(x => !(cnt[x.id] || 0));
    return `<td><button class="btn sec sm cvk${empty ? " warn" : ""}" data-act="qmq" data-a="${kind}:${l[0].id}">${l.length} set${l.length > 1 ? "s" : ""} · ${q} Q${empty ? " ⚠" : " ✓"}</button></td>`;
  };
  const missing = cs.reduce((a, c) => a + cols.filter(col => !list.some(x => x.chapter_id == c.id && (kind == "quiz" ? String(x.level) == col : x.kind != "full"))).length, 0);
  return `<div class="card scx cov"><div class="row between"><div><h3>Coverage for ${esc(AS.sub)}</h3><p class="mut sm">Students need ${kind == "quiz" ? "an Easy, a Moderate and a Hard quiz" : "a chapter mock"} in every chapter to earn badges. ${missing ? `<b>${missing}</b> still missing.` : "Everything is covered."} ⚠ means a set has no questions yet.</p></div>${kind == "quiz" ? `<button class="btn sm" data-act="qmsetall">Create all missing sets</button>` : `<button class="btn sm" data-act="qmsetall">Create all missing mocks</button>`}</div><table class="tb"><tr><th>Chapter</th>${cols.map(c => `<th>${c}</th>`).join("")}</tr>${cs.map(c => `<tr><td>${esc(c.name)}</td>${cols.map(col => cell(c, col)).join("")}</tr>`).join("")}</table></div>`;
}
const DEFAULT_MINS = { Easy: 30, Moderate: 40, Hard: 50, Mix: 40, Mock: 60, Full: 180 };
async function createShell(kind, c, col, pos) {
  const row = { subject: AS.sub, chapter_id: c.id, title: c.name + (kind == "quiz" ? " " + col.toLowerCase() + " quiz 1" : " chapter mock " + (pos || 1)), mins: DEFAULT_MINS[col] || 15, counts: true };
  if (kind == "quiz") row.level = col; else { row.kind = "chapter"; row.pos = pos || 1 }
  return sb.from(kind == "quiz" ? "quizzes" : "mocks").insert(row).select("id").single();
}
A.qmquick = async a => { const x = a.split(":"), c = chap(+x[1]); if (!c) return; const r = await createShell(x[0], c, x[2]); if (r.error) return tt(r.error.message); await CH.load(); redraw(); A.qmq(x[0] + ":" + r.data.id) };
A.qmsetall = async (a, el) => {
  const kind = AS.tab == "Quizzes" ? "quiz" : "mock", T = kind == "quiz" ? "quizzes" : "mocks"; if (el) el.disabled = true;
  const list = (await sb.from(T).select("*").eq("subject", AS.sub)).data || [], cols = kind == "quiz" ? ["Easy", "Moderate", "Hard"] : ["Mock"]; let n = 0;
  for (const c of sub(AS.sub)) for (const col of cols) { if (list.some(x => x.chapter_id == c.id && (kind == "quiz" ? String(x.level) == col : x.kind != "full"))) continue; const r = await createShell(kind, c, col); if (r.error) { tt(r.error.message); await CH.load(); return redraw() } n++ }
  tt(n ? n + " empty sets created. Open each one and add its questions." : "Nothing was missing."); await CH.load(); redraw();
};
AX.Quizzes = e => qmTab(e, "quiz"); AX.Mocks = e => qmTab(e, "mock");
A.qmsub = (a, el) => { AS.sub = el.value; AS.ch = ""; redraw() }; A.qmch = (a, el) => { AS.ch = el.value; redraw() };
A.qmadd = async kind => {
  const t = $("#qm-t").value.trim(); if (!t) return tt("Give it a title"); const ch = +$("#qm-ch").value || null;
  const row = { subject: AS.sub, chapter_id: ch, title: t, mins: +$("#qm-m").value || DEFAULT_MINS[kind == "quiz" ? $("#qm-lv").value : ($("#qm-kind").value == "Full mock" ? "Full" : "Mock")] || 30, counts: $("#qm-c").checked };
  if (kind == "quiz") row.level = $("#qm-lv").value; else { row.kind = $("#qm-kind").value == "Full mock" ? "full" : "chapter"; row.pos = +$("#qm-p").value || 1; if (row.kind == "chapter" && !ch) return tt("Choose the chapter for a chapter mock"); if (row.kind == "full") row.chapter_id = null }
  const r = await sb.from(kind == "quiz" ? "quizzes" : "mocks").insert(row).select("id").single(); if (r.error) return tt(r.error.message); tt("Added. Upload or paste its questions"); await CH.load(); redraw(); if (r.data) A.qmq(kind + ":" + r.data.id);
};
A.qmcount = async (a, el) => { const x = a.split(":"); const r = await sb.from(x[0] == "quiz" ? "quizzes" : "mocks").update({ counts: el.checked }).eq("id", x[1]); tt(r.error ? r.error.message : el.checked ? "Counts for evaluation" : "Practice only"); await CH.load() };
A.qmdel = async a => { const x = a.split(":"); if (!confirm("Delete this and all its questions?")) return; await sb.from("qbank").delete().eq("kind", x[0]).eq("parent_id", x[1]); const r = await sb.from(x[0] == "quiz" ? "quizzes" : "mocks").delete().eq("id", x[1]); tt(r.error ? r.error.message : "Deleted"); await CH.load(); redraw() };
/* ---------- the questions window: upload a paper, paste, or use the instant format ---------- */
const pvTag = r => `<span class="tag lv-${r.qtype == "written" ? "Hard" : r.qtype == "mcq" ? "Easy" : "Moderate"}">${TYPE_NAME[r.qtype] || r.qtype}</span>`;
A.qmq = async a => {
  const x = a.split(":"), T = x[0] == "quiz" ? "quizzes" : "mocks";
  const [r, mr] = await Promise.all([sb.from("qbank").select("*").eq("kind", x[0]).eq("parent_id", x[1]).order("pos").order("id"), sb.from(T).select("*").eq("id", x[1]).single()]);
  const qs = r.data || [], meta = mr.data || {}, level = x[0] == "quiz" ? (meta.level || "Easy") : "Mock";
  AS.qm = { key: a, level, meta }; if (!AS.files || AS.qmKey != a) { AS.files = []; AS.pv = null; AS.edit = null; AS.manualOpen = false } AS.qmKey = a;
  const tot = qs.reduce((s, q) => s + (+q.marks || 1), 0);
  const ed = AS.edit && qs.find(q => q.id == AS.edit) || null; if (!ed) AS.edit = null;
  modal(`<h2 class="mh">${esc(meta.title || "Questions")} <small class="mut">(${qs.length} questions, ${tot} marks)</small></h2>
  <div class="card inner qmeta"><div class="row gap"><input class="in" id="qmt-t" value="${esc(meta.title || "")}" aria-label="Title"><input class="in xs" id="qmt-m" type="number" min="1" value="${meta.mins || 15}" aria-label="Minutes"><span class="mut sm">min</span>${x[0] == "quiz" ? sel("qmt-l", LV, meta.level || "Easy") : ""}<button class="btn sec sm" data-act="qmmeta">Save details</button></div></div>
  ${manualForm(ed, level)}
  <div class="card inner imp"><h4>Add questions</h4><p class="mut sm"><b>${esc(level)} set.</b> ${esc(LEVEL_NOTE[level])}</p>
  <label class="drop" for="qmf">${I("file", 22)}<span id="qmfn">Upload a question paper: PDF, photos, .txt, .csv or .json</span></label><input id="qmf" type="file" hidden multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.json,image/*,application/pdf" data-act="qmfile">
  <textarea class="in big" id="qbt" placeholder="Or paste your questions here. AI reads any format. The instant format below needs no AI."></textarea>
  <label class="mut sm chkl"><input type="checkbox" id="qm-solve" checked> If a question has no answer key, let AI solve it (you check everything before saving)</label>
  <div class="row gap mt"><button class="btn" data-act="qmai">${I("star", 15)} Read with AI</button><button class="btn sec" data-act="qmlocal">Use instant format</button><span class="mut sm" id="qbm"></span></div>
  <div class="row gap mt"><button class="btn sec sm" data-act="qmtemplate">${I("download", 14)}Download CSV template</button></div>
  <details class="mt"><summary class="mut sm">Instant format guide (.txt, .csv and .json files use it too)</summary><pre class="fmt">${esc(HELP)}</pre></details>
  <p class="mut sm">Tip: for long papers, upload 2 to 4 pages at a time. Past-year papers can be imported here as full mocks.</p></div>
  <div id="qpv"></div>
  <div class="qml">${qs.map((q, i) => `<div class="qmr"><b>${i + 1}.</b> ${pvTag(q)} <span class="tag">${+q.marks || 1}m</span> ${q.case_text ? '<small class="mut">[case] </small>' : ""}${esc(q.q)}<small class="mut"> ${q.options ? q.options.map((o, j) => "ABCD"[j] + ") " + esc(o)).join("  ") + " · Ans " + "ABCD"[q.answer] : "Written · " + (q.steps ? q.steps.length + " marking steps" : "AI derives the steps") + (q.model_answer ? "" : " · no model answer")}${q.topic ? " · " + esc(q.topic) : ""}</small><button class="btn sec sm" data-act="qmqedit" data-a="${a}:${q.id}">Edit</button> <button class="btn sec sm" data-act="qmqdel" data-a="${a}:${q.id}">Delete</button></div>`).join("") || '<p class="mut">No questions yet.</p>'}</div>`);
  if (AS.pv) drawPv();
};
/* write one question by hand: fast keyboard entry, stays open for the next one */
function manualForm(q, level) {
  q = q || {}; const types = LEVEL_OK[level] || LEVEL_OK.Mix, t = q.qtype || types[0], o = q.options || ["", "", "", ""];
  return `<details class="card inner manq"${AS.edit || AS.manualOpen ? " open" : ""}><summary><b>${AS.edit ? "Editing question" : "Add one question by hand"}</b> <span class="mut sm">(type it in, no file needed)</span></summary>
  <div class="row gap mt">${fg("Type", `<select class="in" id="mq-t" data-act="mqtype">${types.map(x => `<option value="${x}"${x == t ? " selected" : ""}>${TYPE_NAME[x]}</option>`).join("")}</select>`)}${fg("Marks", `<input class="in xs" id="mq-m" type="number" min="1" max="6" value="${q.marks || (t == "written" ? 3 : 1)}">`)}${fg("Topic", `<input class="in" id="mq-tp" value="${esc(q.topic || "")}" placeholder="e.g. Arithmetic progression">`)}</div>
  <div class="fg" id="mq-case"${t == "case" ? "" : " hidden"}><label>Case passage</label><textarea class="in" id="mq-c" rows="3">${esc(q.case_text || "")}</textarea></div>
  <div class="fg"><label>Question</label><textarea class="in" id="mq-q" rows="2">${esc(q.q || "")}</textarea></div>
  <div id="mq-mcq"${t == "written" ? " hidden" : ""}>${["A", "B", "C", "D"].map((L, j) => `<label class="pv-o${q.answer === j ? " on" : ""}"><input type="radio" name="mq-a" value="${j}"${q.answer === j ? " checked" : ""}><b>${L}</b><input class="in" id="mq-o${j}" value="${esc(o[j] || "")}" placeholder="Option ${L}"></label>`).join("")}<p class="mut sm">Tap the circle next to the correct option.</p></div>
  <div id="mq-wr"${t == "written" ? "" : " hidden"}><div class="fg"><label>Model answer</label><textarea class="in" id="mq-mo" rows="3">${esc(q.model_answer || "")}</textarea></div><div class="fg"><label>Marking steps (one per line: step | marks)</label><textarea class="in" id="mq-st" rows="3" placeholder="Prime factors of 96 | 1">${esc((q.steps || []).map(x => x.s + " | " + x.m).join("\n"))}</textarea></div></div>
  <div class="fg"><label>Why this is the answer (shown in review)</label><textarea class="in" id="mq-w" rows="2">${esc(q.why || "")}</textarea></div>
  <div class="row gap"><button class="btn" data-act="mqsave">${AS.edit ? "Update question" : "Save and add next"}</button>${AS.edit ? '<button class="btn sec" data-act="mqcancel">Cancel edit</button>' : ""}<span class="mut sm" id="mq-msg"></span></div></details>`;
}
A.mqtype = (a, el) => { const w = el.value == "written"; $("#mq-mcq").hidden = w; $("#mq-wr").hidden = !w; $("#mq-case").hidden = el.value != "case"; if (w && +$("#mq-m").value < 2) $("#mq-m").value = 3 };
A.mqcancel = () => { AS.edit = null; A.qmq(AS.qm.key) };
A.qmqedit = a => { AS.edit = +a.split(":")[2]; A.qmq(a.split(":").slice(0, 2).join(":")); setTimeout(() => { const d = $(".manq"); if (d) d.scrollIntoView({ block: "center", behavior: "smooth" }) }, 80) };
A.mqsave = async () => {
  const x = AS.qm.key.split(":"), msg = $("#mq-msg"), type = $("#mq-t").value, written = type == "written";
  const f = { q: $("#mq-q").value, type, marks: $("#mq-m").value, topic: $("#mq-tp").value, why: $("#mq-w").value, case: $("#mq-c").value, a: $("#mq-o0").value, b: $("#mq-o1").value, c: $("#mq-o2").value, d: $("#mq-o3").value, model: $("#mq-mo").value, steps: $("#mq-st").value.replace(/\n/g, " ; ") };
  const pick = document.querySelector('input[name="mq-a"]:checked'); if (!written) { if (!pick) { msg.textContent = "Tap the correct option first"; return } f.ans = "ABCD"[+pick.value] }
  const r = mkRec(f, ""); if (r.err) { msg.textContent = "Cannot save: " + r.err; return }
  const bad = levelIssue(r.rec, AS.qm.level); if (bad) { msg.textContent = bad; return }
  const rec = r.rec, row = { q: rec.q, options: rec.options, answer: rec.options ? rec.answer : null, why: rec.why, topic: rec.topic, qtype: rec.qtype, marks: rec.marks, case_text: rec.case_text, model_answer: rec.model_answer, steps: rec.steps };
  let res;
  if (AS.edit) res = await sb.from("qbank").update(row).eq("id", AS.edit);
  else { const last = await sb.from("qbank").select("pos").eq("kind", x[0]).eq("parent_id", x[1]).order("pos", { ascending: false }).limit(1), base = last.data && last.data[0] ? last.data[0].pos + 1 : 0; res = await sb.from("qbank").insert(Object.assign({ kind: x[0], parent_id: +x[1], pos: base }, row)) }
  if (res.error) { msg.textContent = /marks|case_text|model_answer|steps/.test(res.error.message) ? "Run supabase/06_written_answers_and_import.sql in Supabase first" : res.error.message; return }
  const editing = !!AS.edit; AS.edit = null; AS.manualOpen = !editing; tt(editing ? "Question updated" : "Question saved. Add the next one"); await A.qmq(AS.qm.key); redraw();
  if (!editing) setTimeout(() => { const q = $("#mq-q"); if (q) q.focus() }, 60);
};
A.qmmeta = async () => {
  const x = AS.qm.key.split(":"), row = { title: $("#qmt-t").value.trim(), mins: +$("#qmt-m").value || 15 }; if (!row.title) return tt("Give it a title"); if (x[0] == "quiz" && $("#qmt-l")) row.level = $("#qmt-l").value;
  const r = await sb.from(x[0] == "quiz" ? "quizzes" : "mocks").update(row).eq("id", x[1]); if (r.error) return tt(r.error.message); tt("Details saved"); await CH.load(); await A.qmq(AS.qm.key); redraw();
};
A.qmtemplate = () => {
  const csv = 'type,question,a,b,c,d,answer,marks,topic,why,case,model,steps\nmcq,"What is the sum of the first 10 natural numbers?",45,55,50,100,B,1,Arithmetic progression,"n(n+1)/2 with n = 10 gives 55.",,,\nwritten,"Find the HCF of 96 and 404 by prime factorisation.",,,,,,3,Real numbers,,,"96 = 2^5 x 3, 404 = 2^2 x 101, HCF = 4","Prime factors of 96 | 1 ; Prime factors of 404 | 1 ; HCF | 1"\n';
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "question-template.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
A.qmfile = (a, el) => {
  const fl = [].slice.call(el.files || []); el.value = ""; AS.files = []; AS.txtFiles = [];
  const names = [];
  (async () => {
    for (const f of fl) {
      names.push(f.name);
      if (/\.(txt|csv|json)$/i.test(f.name)) { AS.txtFiles.push({ name: f.name, text: await f.text() }); continue }
      try { AS.files.push(await CH.WR.shrink(f, 3e6)) } catch (e) { tt(f.name + ": " + e.message) }
    }
    const n = $("#qmfn"); if (n) n.textContent = names.length ? names.join(", ") : "Upload a question paper: PDF, photos, .txt, .csv or .json";
  })();
};
const qmMsg = (t, bad) => { const m = $("#qbm"); if (m) m.innerHTML = bad ? `<span style="color:var(--bad)">${t}</span>` : esc(t) };
function startPreview(out, errs, note) {
  if (!out.length) return qmMsg((errs || []).map(esc).join("<br>") || "No questions found", true);
  const lv = AS.qm.level;
  AS.pv = out.map(r => { const bad = levelIssue(r, lv); return Object.assign({}, r, { inc: !bad, bad }) });
  qmMsg((note || "") + out.length + " question" + (out.length > 1 ? "s" : "") + " ready to check" + (errs && errs.length ? ". Skipped: " + errs.length : ""));
  drawPv(errs);
}
A.qmlocal = () => {
  const out = [], errs = [];
  (AS.txtFiles || []).forEach(f => { const r = /\.csv$/i.test(f.name) ? fromCsv(f.text) : /\.json$/i.test(f.name) ? fromJson(f.text) : parseQs(f.text); r.out.forEach(x => out.push(x)); r.errs.forEach(e => errs.push(f.name + " · " + e)) });
  const t = ($("#qbt") || {}).value || ""; if (t.trim()) { const r = parseQs(t); r.out.forEach(x => out.push(x)); r.errs.forEach(e => errs.push(e)) }
  if (!out.length && !errs.length) return qmMsg("Paste questions or choose a .txt, .csv or .json file first", true);
  startPreview(out, errs);
};
A.qmai = async () => {
  const t = (($("#qbt") || {}).value || "") + (AS.txtFiles || []).map(f => "\n" + f.text).join(""), files = (AS.files || []).slice(0, 4);
  if (!t.trim() && !files.length) return qmMsg("Choose a PDF or photos, or paste some text first", true);
  if (t.length > 15000) return qmMsg("That is a lot of text for one go. Paste about 15,000 characters at a time.", true);
  const btn = $('[data-act="qmai"]'); if (btn) btn.disabled = true; qmMsg("Reading your paper. This takes 20 to 50 seconds…");
  try {
    const j = await CH.WR.markless({ kind: "importqs", text: t.trim(), files: files.map(f => ({ mime: f.mime, data: f.data })), level: AS.qm.level, subject: AS.sub, chapter: AS.qm.meta.chapter_id ? (chap(AS.qm.meta.chapter_id) || {}).name || "" : "", solve: $("#qm-solve").checked });
    startPreview(j.data.questions, [], "AI read ");
  } catch (e) { qmMsg(esc(e.message || "The AI could not read that. Try fewer pages or paste the text."), true) }
  if (btn) btn.disabled = false;
};
function drawPv() {
  const box = $("#qpv"); if (!box || !AS.pv) { if (box) box.innerHTML = ""; return }
  const L = AS.pv, sel = L.filter(r => r.inc), need = sel.filter(r => r.options && r.answer == null).length, marks = sel.reduce((s, r) => s + r.marks, 0);
  box.innerHTML = `<div class="card inner pv"><div class="row between"><h4>Check before saving</h4><span class="mut sm">${sel.length} selected · ${marks} marks${need ? ` · <b style="color:var(--bad)">${need} need an answer</b>` : ""}</span></div>
  <p class="mut sm">Fix anything the AI got wrong. Questions marked "check" were unclear in the source.</p>
  ${L.map((r, i) => `<div class="pvr${r.review || (r.options && r.answer == null) ? " warn" : ""}${r.bad ? " off" : ""}"><label class="pv-inc"><input type="checkbox" data-act="pvinc" data-a="${i}"${r.inc ? " checked" : ""}></label><div class="pv-main">
   <div class="pv-top">${pvTag(r)}<label class="pv-mk">marks <input class="in" type="number" min="1" max="6" value="${r.marks}" data-act="pvmarks" data-a="${i}"></label>${r.review ? '<span class="tag p">check</span>' : ""}${r.topic ? `<small class="mut">${esc(r.topic)}</small>` : ""}</div>
   ${r.bad ? `<p class="mut sm" style="color:var(--bad)">${esc(r.bad)}. Untick it, or create a ${r.qtype == "written" ? "Hard, Mix or mock" : "Moderate, Hard, Mix or mock"} set for it.</p>` : ""}
   ${r.case_text ? `<details><summary class="mut sm">Case passage</summary><p class="sm">${esc(r.case_text)}</p></details>` : ""}
   <textarea class="in pv-q" rows="2" data-pvq="${i}">${esc(r.q)}</textarea>
   ${r.options ? `<div class="pv-opts">${r.options.map((o, j) => `<label class="pv-o${r.answer == j ? " on" : ""}"><input type="radio" name="pva${i}" data-act="pvans" data-a="${i}|${j}"${r.answer == j ? " checked" : ""}><b>${"ABCD"[j]}</b><span>${esc(o)}</span></label>`).join("")}</div>${r.answer == null ? '<p class="sm" style="color:var(--bad)">Choose the correct option.</p>' : ""}${r.why ? `<small class="mut">Why: ${esc(r.why)}</small>` : ""}`
    : `<details${r.model_answer ? "" : " open"}><summary class="mut sm">Model answer and marking steps</summary><textarea class="in" rows="3" placeholder="Model answer (the AI marks the student's answer against this)" data-pvm="${i}">${esc(r.model_answer || "")}</textarea>${r.steps ? `<ul class="sm">${r.steps.map(s => `<li>${esc(s.s)} <b>${s.m}</b></li>`).join("")}</ul>` : '<p class="mut sm">No marking steps given. The AI will build a CBSE-style scheme when it marks.</p>'}</details>`}
  </div></div>`).join("")}
  <div class="row gap mt"><button class="btn" data-act="pvsave">Save ${sel.length} question${sel.length == 1 ? "" : "s"}</button><button class="btn sec" data-act="pvclear">Discard</button><span class="mut sm" id="pvm"></span></div></div>`;
}
A.pvinc = (a, el) => { const r = AS.pv[+a]; if (!r) return; r.inc = el.checked; const b = el.closest(".pvr"); if (b) b.classList.toggle("off", !el.checked && !!r.bad) };
A.pvmarks = (a, el) => { const r = AS.pv[+a]; if (r) r.marks = Math.max(1, Math.min(6, +el.value || 1)) };
A.pvans = a => { const x = a.split("|"), r = AS.pv[+x[0]]; if (r) { r.answer = +x[1]; r.review = false; drawPv() } };
A.pvclear = () => { AS.pv = null; drawPv(); qmMsg("") };
document.addEventListener("input", e => { const d = e.target.dataset || {}; if (d.pvq != null && AS.pv && AS.pv[+d.pvq]) AS.pv[+d.pvq].q = e.target.value; if (d.pvm != null && AS.pv && AS.pv[+d.pvm]) AS.pv[+d.pvm].model_answer = e.target.value || null });
A.pvsave = async () => {
  const x = AS.qm.key.split(":"), sel = (AS.pv || []).filter(r => r.inc), m = $("#pvm");
  if (!sel.length) { m.textContent = "Nothing selected"; return }
  const bad = sel.find(r => levelIssue(r, AS.qm.level)); if (bad) { m.textContent = levelIssue(bad, AS.qm.level) + ". Untick it first."; return }
  const miss = sel.findIndex(r => r.options && r.answer == null); if (miss >= 0) { m.textContent = "Choose the correct option for every MCQ first"; return }
  const last = await sb.from("qbank").select("pos").eq("kind", x[0]).eq("parent_id", x[1]).order("pos", { ascending: false }).limit(1), base = last.data && last.data[0] ? last.data[0].pos + 1 : 0;
  const rows = sel.map((r, i) => ({ kind: x[0], parent_id: +x[1], pos: base + i, q: r.q, options: r.options, answer: r.options ? r.answer : null, why: r.why, topic: r.topic, qtype: r.qtype, marks: r.marks, case_text: r.case_text, model_answer: r.model_answer, steps: r.steps }));
  for (let i = 0; i < rows.length; i += 100) { const r = await sb.from("qbank").insert(rows.slice(i, i + 100)); if (r.error) { m.textContent = /marks|case_text|model_answer|steps/.test(r.error.message) ? "Run supabase/06_written_answers_and_import.sql in Supabase first" : r.error.message; return } }
  tt(rows.length + " questions saved"); AS.pv = null; AS.files = []; AS.txtFiles = []; await A.qmq(AS.qm.key); redraw();
};
A.qmqdel = async a => { const x = a.split(":"); await sb.from("qbank").delete().eq("id", x[2]); A.qmq(x[0] + ":" + x[1]); redraw() };

/* ---------- unlock requests ---------- */
AX.Unlocks = async e => {
  AS.tab = "Unlocks"; const r = await sb.from("unlocks").select("*,profiles!unlocks_user_id_fkey(username)").order("id", { ascending: false }).limit(80), l = r.data || [];
  const au = await sb.from("admin_audit").select("*").in("action", ["unlock_approved", "unlock_denied"]).order("id", { ascending: false }).limit(25), logs = au.data || [];
  e.innerHTML = `<div class="card scx"><p class="mut sm">Each student gets 2 free escapes ("I'll do it later" + "Emergency" combined) per planner day. The day resets at 8:00 AM IST. After that they ask here. Approving lets them leave the timer for that one task. Every decision is saved with your name, the time and your note.</p><div class="fg"><label for="ulnote">Note for the audit log (optional)</label><input class="in" id="ulnote" maxlength="300" placeholder="e.g. Verified with parent"></div><table class="tb"><tr><th>Student</th><th>Planner day</th><th>Type</th><th>Status</th><th>Decided by</th><th></th></tr>${l.map(x => `<tr><td>@${esc((x.profiles || {}).username || "")}</td><td>${x.day}</td><td>${esc(x.kind)}</td><td>${esc(x.status)}</td><td class="mut sm">${x.resolved_at ? esc(new Date(x.resolved_at).toLocaleString("en-IN")) + (x.reason ? " · " + esc(x.reason) : "") : ""}</td><td class="nw">${x.status == "pending" ? `<button class="btn sm" data-act="ulset" data-a="${x.id}:approved">Approve</button> <button class="btn sec sm" data-act="ulset" data-a="${x.id}:denied">Deny</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="6" class="mut">No requests.</td></tr>'}</table></div>
<div class="card scx"><h3>Audit log</h3><table class="tb"><tr><th>When</th><th>Action</th><th>Task</th><th>Note</th></tr>${logs.map(x => `<tr><td>${esc(new Date(x.created_at).toLocaleString("en-IN"))}</td><td>${esc(x.action.replace("unlock_", ""))}</td><td>${esc(x.ref || "")}</td><td>${esc((x.detail || {}).reason || "")}</td></tr>`).join("") || '<tr><td colspan="4" class="mut">Nothing yet.</td></tr>'}</table></div>`;
};
A.ulset = async a => { const x = a.split(":"), note = ($("#ulnote") || {}).value || "", r = await sb.rpc("admin_resolve_unlock", { p_id: +x[0], p_approve: x[1] == "approved", p_reason: note }); tt(r.error ? r.error.message : (r.data && r.data.ok ? "Saved to the audit log" : (r.data && r.data.error) || "Could not update")); redraw() };

/* ---------- a student's roadmap (only the admin can see all days) ---------- */
A.roadview = async id => {
  const r = await sb.from("planner_state").select("*").eq("user_id", id).maybeSingle(), p = r.data;
  if (!p || !p.roadmap || !p.roadmap.days) return tt("This student has not built a roadmap yet");
  const days = Object.keys(p.roadmap.days).sort(), su = p.setup || {};
  modal(`<h2 class="mh">Roadmap</h2><p class="mut sm">${esc((su.subjects || []).join(", "))} · ${su.hours || "?"}h a day · mode ${esc(p.roadmap.mode || "")} · ${days.length} days · built ${esc(p.roadmap.built || "")}</p><div class="rmv">${days.map(d => { const x = p.roadmap.days[d], t = (x.tasks || []).filter(k => k.type != "break"); return `<details><summary><b>${d}</b> ${esc(x.type || "")} · ${t.length} tasks · ${Math.round(t.reduce((a, k) => a + (k.mins || 0), 0) / 60 * 10) / 10}h</summary>${t.map(k => `<div class="mut sm">${esc(k.t || "")} · ${esc(k.title)}</div>`).join("")}</details>` }).join("")}</div>`);
};
/* v9.2: the AI assistant opens held-back questions in this same review editor */
CH.QMH = { review(kind, id, rows) {
  const level = kind == "quiz" ? ((D.quiz.find(x => x.id == id) || {}).level || "Easy") : "Mock";
  AS.qmKey = kind + ":" + id; AS.files = []; AS.txtFiles = []; AS.edit = null; AS.manualOpen = false;
  AS.pv = rows.map(r => { const bad = levelIssue(r, level); return Object.assign({}, r, { inc: !bad, bad }) });
  return A.qmq(kind + ":" + id);
} };
})();

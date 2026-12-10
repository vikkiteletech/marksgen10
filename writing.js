/* ConceptHub v7.2: written answers. Upload a photo or PDF of a handwritten answer (or type it), get CBSE step-wise
   marking from the AI, and see answer-writing mistakes and tips in Analytics. Shared by quizzes, mocks, AI quiz and AI mock. */
(function () {
"use strict";
const { sb, $, $$, esc, I, tt, modal, A, D } = CH;
const WR = CH.WR = { F: {}, rows: [], filter: "all", loaded: false };
const SRC = { all: "All", aiquiz: "AI quiz", aimock: "AI mock", quiz: "Quiz", mock: "Mock" };
const TAGL = { missing_step: "Skipped a step", missing_formula: "Formula not written", wrong_method: "Wrong method", calculation_error: "Calculation slip", units_missing: "Units missing", final_answer_missing: "Final answer not stated", incomplete_answer: "Answer incomplete", keyword_missing: "Key terms missing", no_diagram_or_label: "Diagram or labels missing", wrong_concept: "Concept mistake", no_working_shown: "No working shown", presentation: "Presentation", off_question: "Did not answer the question asked" };
const TAGTIP = { missing_step: "Write every step on its own line. CBSE gives a mark for each correct step, even if the final answer is wrong.", missing_formula: "Start with the formula you are using. The formula alone often earns a mark.", wrong_method: "Before writing, spend 10 seconds choosing the method. Check it against the chapter's standard method.", calculation_error: "Re-check the arithmetic once at the end of the question; one slip loses the accuracy mark only if the method was right.", units_missing: "Write units in every line with a quantity and in the final answer.", final_answer_missing: "Finish with a clear sentence such as \"Hence, the answer is ...\" and underline it.", incomplete_answer: "Check how many marks the question carries and give that many distinct points or steps.", keyword_missing: "Use the exact textbook terms. Examiners tick the key terms.", no_diagram_or_label: "Draw a neat labelled diagram where the question allows it. Labels carry marks.", wrong_concept: "Revise this concept from the chapter notes, then solve two similar questions.", no_working_shown: "Show working. A bare answer can lose most of the marks.", presentation: "Write in short lines, leave space between steps and underline the final answer.", off_question: "Underline what the question asks for before you start and answer exactly that." };
const KEEP = d => (d || "").toString();
const fmt1 = n => (Math.round(n * 10) / 10).toString();
WR.fmt = fmt1;
const dt = s => { try { return new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) } catch (e) { return "" } };
const keyMap = {};
const sid = k => String(k).replace(/[^a-zA-Z0-9_-]/g, "_");

/* ---------- picking and shrinking files ---------- */
function shrink(file, maxPdf) {
  return new Promise((ok, bad) => {
    if (file.type === "application/pdf") {
      if (file.size > (maxPdf || 1.6e6)) return bad(new Error("That PDF is too big. Upload photos of the pages instead, or a smaller PDF."));
      const r = new FileReader(); r.onload = () => ok({ mime: file.type, data: String(r.result).split(",")[1], url: "", name: file.name, pdf: true }); r.onerror = () => bad(new Error("Could not read that file")); r.readAsDataURL(file); return;
    }
    if (!/^image\//.test(file.type)) return bad(new Error("Please choose a JPG, PNG or PDF file"));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(1, 1500 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL("image/jpeg", .72); URL.revokeObjectURL(url); ok({ mime: "image/jpeg", data: out.split(",")[1], url: out, name: file.name });
    };
    img.onerror = () => { URL.revokeObjectURL(url); bad(new Error("Could not open that image. Try a JPG or PNG.")) };
    img.src = url;
  });
}
WR.shrink = shrink;
WR.slot = k => WR.F[k] || (WR.F[k] = { files: [], text: "" });
WR.has = k => { const f = WR.F[k]; return !!f && (f.files.length > 0 || f.text.trim().length > 0) };
WR.reset = keys => { (keys || Object.keys(WR.F)).forEach(k => delete WR.F[k]) };
WR.payload = k => { const f = WR.slot(k); return { files: f.files.map(x => ({ mime: x.mime, data: x.data })), text: f.text.trim() } };

/* ---------- the upload box ---------- */
WR.box = (key, note) => { keyMap[sid(key)] = key; return `<div class="wrbox" id="wr-${sid(key)}">${boxInner(key, note)}</div>` };
function boxInner(key, note) {
  const f = WR.slot(key), k = sid(key), full = f.files.length >= 3 || f.files.some(x => x.pdf);
  return `<div class="wrhead"><span class="wrico">${I("img", 20)}</span><div><b>Write it on paper, then upload a photo</b><small>${esc(note || "Up to 3 photos or one small PDF. Show every step, like the board exam. Good light, whole page in view.")}</small></div></div>
  ${f.files.length ? `<div class="wrthumbs">${f.files.map((x, i) => `<div class="wrth">${x.pdf ? `<span class="wrpdf">PDF</span>` : `<img src="${x.url}" alt="Page ${i + 1} of your answer">`}<button type="button" class="wrx" data-act="wrrm" data-a="${k}|${i}" aria-label="Remove">${I("x", 12)}</button></div>`).join("")}</div>` : ""}
  <div class="row gap wrbtns"><label class="btn sec sm wrpick${full ? " is-off" : ""}">${I("img", 15)} ${f.files.length ? "Add another page" : "Upload photo or PDF"}<input type="file" accept="image/*,application/pdf" multiple hidden data-act="wrfile" data-a="${k}"${full ? " disabled" : ""}></label><span class="mut sm wrmsg" id="wrm-${k}"></span></div>
  <details class="wrtype"${f.text ? " open" : ""}><summary>Or type your answer instead</summary><textarea class="in" rows="5" maxlength="2400" data-wrtext="${k}" placeholder="Type your answer with all steps">${esc(f.text)}</textarea></details>`;
}
WR.register = key => { keyMap[sid(key)] = key; return key };
function refresh(sk) { const key = keyMap[sk] || sk, el = $("#wr-" + sk); if (el) el.innerHTML = boxInner(key, el.dataset.note); if (WR.onchange) WR.onchange(key) }
A.wrfile = async (sk, el) => {
  const key = keyMap[sk] || sk, f = WR.slot(key), msg = $("#wrm-" + sk), files = [].slice.call(el.files || []); el.value = "";
  for (const file of files) {
    if (f.files.length >= 3 || f.files.some(x => x.pdf)) { if (msg) msg.textContent = "That is the limit: 3 photos or one PDF."; break }
    if (file.type === "application/pdf" && f.files.length) { if (msg) msg.textContent = "Use photos or one PDF, not both."; continue }
    try { if (msg) msg.textContent = "Preparing…"; f.files.push(await shrink(file)) } catch (e) { if (msg) msg.textContent = e.message; tt(e.message); }
    if (f.files.reduce((a, x) => a + x.data.length, 0) > 3900000) { f.files.pop(); tt("Those pages are too large together. Use fewer or smaller photos."); }
  }
  refresh(sk);
};
A.wrrm = a => { const x = a.split("|"), key = keyMap[x[0]] || x[0], f = WR.slot(key); f.files.splice(+x[1], 1); refresh(x[0]) };
document.addEventListener("input", e => { const k = e.target.dataset && e.target.dataset.wrtext; if (k) { WR.slot(keyMap[k] || k).text = e.target.value; if (WR.onchange) WR.onchange(keyMap[k] || k, true) } });

/* ---------- calling the marker ---------- */
WR.mark = async body => {
  const s = (await sb.auth.getSession()).data.session; if (!s) { if (CH.guestGate) CH.guestGate("ai-write"); throw new Error("Log in or sign up (free) to get written answers marked by AI."); }
  let r, j; try { r = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: JSON.stringify(Object.assign({ kind: "markwritten" }, body)) }); j = await r.json() } catch (e) { throw new Error("Could not reach the server. Check your internet and retry.") }
  if (!r.ok || !j || !j.ok) { const e = new Error((j && j.error) || "Could not mark this answer. Please retry."); e.code = j && j.code; throw e }
  return j;
};


/* ---------- skipped detection + step-wise model answer ---------- */
WR.isSkipped = it => { if (!it) return true; if (+it.got > 0) return false; if (it.skipped || it.unreadable) return true; const st = it.steps || []; return st.length > 0 && st.every(x => /^(not attempted|the photo could not be read)/i.test(String(x && x.note || ""))) };
WR.modelSteps = t => {
  t = String(t || "").replace(/\r/g, "").trim(); if (!t) return [];
  let p = t.split(/\n+/).map(x => x.trim()).filter(Boolean);
  if (p.length < 2) { try { p = t.split(/(?<=[.!?])\s+(?=[A-Z(\[\d\u221A])/).map(x => x.trim()).filter(Boolean) } catch (e) { p = [t] } }
  return p.map(x => x.replace(/^(?:step\s*\d+\s*[:.)\-\u2013]\s*|\d+\s*[.)]\s+|[-\u2022*]\s+)/i, "").trim()).filter(Boolean).slice(0, 14);
};
WR.modelHtml = (text, o) => {
  o = o || {}; const st = WR.modelSteps(text); if (!st.length) return "";
  const fin = i => st.length > 1 && i == st.length - 1 && /^(hence|therefore|thus|so,|the\s+(answer|hcf|lcm|value|required|result|sum|product|area|volume|probability)|answer|final)/i.test(st[i]);
  return `<details class="wri-model"${o.open ? " open" : ""}><summary><span class="wri-model-ic">${I("check", 14)}</span><span><b>Model answer</b><small>${st.length} step${st.length == 1 ? "" : "s"}, the way to write it for full marks</small></span></summary><ol class="wri-ms">${st.map((x, i) => `<li class="${fin(i) ? "fin" : ""}"><span class="n">${fin(i) ? I("check", 12) : i + 1}</span><p>${esc(x)}</p></li>`).join("")}</ol></details>`;
};

/* ---------- showing one marked answer ---------- */
const ico = st => st == "full" ? I("check", 14) : st == "partial" ? "½" : I("x", 14);
WR.itemHtml = (it, opts) => {
  const o = opts || {}, sk = WR.isSkipped(it), pct = it.marks ? it.got / it.marks * 100 : 0, cls = sk ? "skip" : pct >= 85 ? "ok" : pct >= 40 ? "mid" : "bad";
  const stepsHtml = (it.steps || []).map(s => sk
    ? `<div class="wri-st idle"><span class="wri-ic">${"\u2022"}</span><div><b>${esc(s.s)}</b></div><span class="wri-m">${fmt1(s.m)} mark${s.m == 1 ? "" : "s"}</span></div>`
    : `<div class="wri-st ${s.status}"><span class="wri-ic">${ico(s.status)}</span><div><b>${esc(s.s)}</b>${s.note ? `<small>${esc(s.note)}</small>` : ""}</div><span class="wri-m">${fmt1(s.got)}/${fmt1(s.m)}</span></div>`).join("");
  const skTip = (it.tips || []).filter(x => x)[0] || "Write the formula or first relevant statement; CBSE gives marks for each correct step.";
  return `<article class="wri ${cls}"><header class="wri-h"><div><span class="tag">${fmt1(it.marks)} mark${it.marks == 1 ? "" : "s"}</span>${it.topic ? `<span class="quiz-topic">${esc(it.topic)}</span>` : ""}${sk ? `<span class="wri-skip-tag">Skipped</span>` : ""}</div><b class="wri-sc">${sk ? "\u2013" : fmt1(it.got)}<small> / ${fmt1(it.marks)}</small></b></header>
  <p class="wri-q">${esc(it.q)}</p>${sk ? "" : `<div class="prog wri-bar"><i style="width:${pct}%"></i></div>`}
  ${sk ? `<div class="wri-skipbox"><b>${it.unreadable ? "We could not read this answer" : "You skipped this question"}</b><p>${it.unreadable ? "The photo was not clear enough to mark. Retake it in good light with the whole page in view." : "No answer was written, so no marks are counted against your method. Here is what the examiner looks for."}</p></div>` : (it.verdict ? `<p class="wri-verdict">${esc(it.verdict)}</p>` : "")}
  <div class="wri-steps"><div class="wri-st-h"><span>${sk ? "What the examiner looks for" : "Marking step"}</span><span>Marks</span></div>${stepsHtml}</div>
  ${it.model ? WR.modelHtml(it.model, { open: sk || it.got < it.marks }) : ""}
  ${!sk && (it.mistakes || []).length ? `<div class="wri-box bad"><b>What cost you marks</b><ul>${it.mistakes.map(m => `<li>${esc(m)}</li>`).join("")}</ul></div>` : ""}
  ${!sk && (it.tags || []).length ? `<div class="wri-tags">${it.tags.map(t => `<span class="wri-tag">${esc(TAGL[t] || t)}</span>`).join("")}</div>` : ""}
  ${sk ? `<div class="wri-box tip"><b>Next time</b><ul><li>${esc(skTip)}</li></ul></div>` : ((it.tips || []).length ? `<div class="wri-box tip"><b>How to write it for full marks</b><ul>${it.tips.map(m => `<li>${esc(m)}</li>`).join("")}</ul></div>` : "")}
  ${!sk && (it.presentation || []).length ? `<div class="wri-box"><b>Presentation</b><ul>${it.presentation.map(m => `<li>${esc(m)}</li>`).join("")}</ul></div>` : ""}
  ${!sk && it.read ? `<details class="wri-d"><summary>What the AI read from your answer</summary><p>${esc(it.read)}</p></details>` : ""}</article>`;
};
WR.skipItem = (o, note, unreadable) => ({ qid: String(o.qid), q: String(o.q || "").slice(0, 320), topic: o.topic || "General", marks: o.marks, got: 0, model: String(o.model || "").slice(0, 1400),
  steps: [{ s: "Attempt the question", m: o.marks, got: 0, status: "missed", note: unreadable ? "The photo could not be read." : "Not attempted." }],
  mistakes: [note || "Not attempted. Even a partial answer earns step marks in the board exam."], tags: ["incomplete_answer"],
  tips: [unreadable ? "Photograph the whole page in good light, flat, with no shadow, so every line can be read and marked." : "Write the formula or first relevant statement; CBSE gives marks for each correct step."], presentation: [], read: "", verdict: unreadable ? "The photo could not be read." : "Not attempted.", skipped: !unreadable, unreadable: !!unreadable });
const sum = items => items.reduce((a, x) => ({ got: a.got + (+x.got || 0), max: a.max + (+x.marks || 0) }), { got: 0, max: 0 });
function topTags(items) { const t = {}; items.forEach(it => (it.tags || []).forEach(g => t[g] = (t[g] || 0) + 1)); return Object.entries(t).sort((a, b) => b[1] - a[1]) }
function allTips(items, n) { const seen = new Set(), out = []; items.forEach(it => (it.tips || []).forEach(x => { const k = x.toLowerCase().slice(0, 40); if (!seen.has(k) && out.length < n) { seen.add(k); out.push(x) } })); return out }
/* panel inside a quiz/mock result */
WR.panel = (items, title) => {
  if (!items || !items.length) return "";
  const t = sum(items), tg = topTags(items);
  return `<section class="card inner wr-panel"><div class="assessment-panel-heading"><div><span class="assessment-kicker">YOUR WRITTEN ANSWERS</span><h3>${esc(title || "Step-wise marking")}</h3><p class="mut sm">Marked the way a CBSE examiner marks: step by step.</p></div><span class="wr-total"><b>${fmt1(t.got)}</b> / ${fmt1(t.max)}</span></div>
  ${tg.length ? `<div class="wri-tags big">${tg.slice(0, 5).map(x => `<span class="wri-tag">${esc(TAGL[x[0]] || x[0])} · ${x[1]}</span>`).join("")}</div>` : ""}
  <div class="wri-list">${items.map(it => WR.itemHtml(it)).join("")}</div>
  ${allTips(items, 4).length ? `<div class="wri-box tip mt"><b>Answer-writing tips from this attempt</b><ul>${allTips(items, 4).map(m => `<li>${esc(m)}</li>`).join("")}</ul></div>` : ""}</section>`;
};

/* AI quiz: written practice block shown under the quiz result */
WR.aiQuizPanel = (W, state) => {
  if (state && state.items) return WR.panel(state.items, "Your written practice");
  return `<section class="card inner wr-panel" id="aqwp"><div class="assessment-panel-heading"><div><span class="assessment-kicker">WRITTEN PRACTICE</span><h3>${W.length} board-style written question${W.length > 1 ? "s" : ""}</h3><p class="mut sm">Solve on paper like the exam, upload a photo of each, and get step-wise marks and tips.</p></div></div>
  ${W.map((q, i) => { const k = WR.register("aq" + i); return `<div class="wr-q"><div class="row between"><span class="tag">Written ${i + 1}</span><span class="mut sm">${q.marks || 3} marks</span></div><p class="wr-qt">${esc(q.q)}</p>${WR.box(k)}</div>` }).join("")}
  <div class="row gap mt"><button class="btn" data-act="aqmark"${state && state.busy ? " disabled" : ""}>${state && state.busy ? "Marking…" : "Mark my written answers"}</button><button class="btn sec" data-act="aqskip"${state && state.busy ? " disabled" : ""}>Skip written practice</button>${state && state.err ? `<span class="mut sm" style="color:var(--bad)">${esc(state.err)}</span>` : ""}</div></section>`;
};

/* ---------- saving AI quiz / AI mock reviews (these attempts are practice-only) ---------- */
WR.saveAi = async (source, meta, items, attemptId) => {
  try {
    if (!CH.D.user || !items || !items.length) return false;
    const t = sum(items);
    const r = await sb.from("answer_reviews").insert({ user_id: CH.D.user.id, attempt_id: attemptId || null, source, title: String(meta.title || "").slice(0, 120), subject: meta.subject || null, chapter_id: meta.chapterId || null, level: meta.level || null, marks_got: Math.round(t.got * 10) / 10, marks_max: Math.round(t.max * 10) / 10, items });
    WR.loaded = false; return !r.error;
  } catch (e) { return false }
};

/* ---------- popup for one attempt ---------- */
A.wropen = id => {
  const r = WR.rows.find(x => String(x.id) == String(id)); if (!r) return;
  const items = r.items || [], t = sum(items), pct = t.max ? t.got / t.max * 100 : 0, tg = topTags(items);
  modal(`<div class="wrpop"><span class="tag c0">${esc(SRC[r.source] || r.source)}</span><h2 class="mh">${esc(r.title || "Attempt")}</h2><p class="mut sm">${esc(r.subject || "")} · ${dt(r.created_at)}</p>
  <div class="wrpop-sc"><b>${fmt1(t.got)}<small> / ${fmt1(t.max)}</small></b><div class="prog"><i style="width:${pct}%"></i></div><span>${Math.round(pct)}% on written answers</span></div>
  ${tg.length ? `<div class="wri-box bad"><b>Mistakes in this attempt</b><div class="wri-tags">${tg.map(x => `<span class="wri-tag">${esc(TAGL[x[0]] || x[0])} · ${x[1]}</span>`).join("")}</div></div>` : `<div class="wri-box tip"><b>No answer-writing mistakes logged</b><p class="mut sm">Great writing. Keep the same habits.</p></div>`}
  ${allTips(items, 5).length ? `<div class="wri-box tip"><b>Tips for next time</b><ul>${allTips(items, 5).map(m => `<li>${esc(m)}</li>`).join("")}</ul></div>` : ""}
  <div class="wri-list">${items.map(it => WR.itemHtml(it)).join("")}</div></div>`);
};

/* ---------- Analytics: filter chips, overall analysis, floating cards ---------- */
const scopeRows = f => f == "all" ? WR.rows : WR.rows.filter(r => r.source == f);
function digest(rows) {
  const items = rows.flatMap(r => (r.items || []).map(it => Object.assign({ _src: r.source, _sub: r.subject }, it))), t = sum(items), tags = {}, lost = {}, mist = [];
  items.forEach(it => { (it.tags || []).forEach(g => tags[g] = (tags[g] || 0) + 1); (it.steps || []).forEach(s => { if (s.status != "full") { const k = (it._sub ? it._sub + ": " : "") + s.s; lost[k] = (lost[k] || 0) + (s.m - s.got) } }); (it.mistakes || []).forEach(m => mist.push(m)) });
  return { answers: items.length, marks_got: fmt1(t.got), marks_max: fmt1(t.max), mistake_types: Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => ({ type: TAGL[x[0]] || x[0], count: x[1] })), steps_lost: Object.entries(lost).sort((a, b) => b[1] - a[1]).slice(0, 10).map(x => ({ step: x[0].slice(0, 140), marks_lost: fmt1(x[1]) })), sample_mistakes: mist.slice(0, 14).map(m => m.slice(0, 160)) };
}
function overallStatic(rows) {
  const items = rows.flatMap(r => r.items || []), t = sum(items), tg = topTags(items), mx = tg.length ? tg[0][1] : 1;
  if (!items.length) return "";
  return `<div class="wr-ov-stats"><div class="wr-kpi"><b>${items.length}</b><span>written answers marked</span></div><div class="wr-kpi"><b>${t.max ? Math.round(t.got / t.max * 100) : 0}%</b><span>of written marks earned</span></div><div class="wr-kpi"><b>${fmt1(t.max - t.got)}</b><span>marks lost to writing mistakes</span></div></div>
  ${tg.length ? `<div class="wr-mbars"><b>Most common mistakes</b>${tg.slice(0, 5).map((x, i) => `<div class="wb wa" style="--i:${i}"><span>${esc(TAGL[x[0]] || x[0])}</span><div class="prog"><i style="--w:${x[1] / mx * 100}%;width:${x[1] / mx * 100}%"></i></div><b>${x[1]}</b></div>`).join("")}</div>` : ""}
  ${tg.length ? `<div class="wri-box tip"><b>Quick fixes</b><ul>${tg.slice(0, 3).map(x => `<li>${esc(TAGTIP[x[0]] || "")}</li>`).join("")}</ul></div>` : ""}`;
}
function aiBlock(d) {
  if (!d) return "";
  return `<div class="wr-ai"><div class="row between"><span class="tag c0">AI ANALYSIS</span></div><p class="wr-ai-sum">${esc(d.summary || "")}</p>
  ${(d.strengths || []).length ? `<div class="wri-box ok"><b>What you do well</b><ul>${d.strengths.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
  ${(d.patterns || []).length ? `<div class="wr-pats">${d.patterns.map(p => `<div class="wr-pat"><b>${esc(p.title)}</b><p class="mut sm">${esc(p.detail)}</p></div>`).join("")}</div>` : ""}
  ${(d.tips || []).length ? `<div class="wri-box tip"><b>Tips, in priority order</b><ol>${d.tips.map(x => `<li>${esc(x)}</li>`).join("")}</ol></div>` : ""}
  ${d.next ? `<p class="wr-next"><b>Next session:</b> ${esc(d.next)}</p>` : ""}</div>`;
}
const AIRUN = {};
async function loadAi(scope, rows) {
  const box = $("#wr-aibox"); if (!box || !rows.length) return;
  const n = rows.length;
  try {
    const cur = await sb.from("writing_overall").select("*").eq("user_id", D.user.id).eq("scope", scope).maybeSingle();
    if (cur.data && cur.data.based_on == n && cur.data.data && cur.data.data.summary) { if (WR.filter == scope) box.innerHTML = aiBlock(cur.data.data); return }
    if (cur.data && cur.data.data && cur.data.data.summary && WR.filter == scope) box.innerHTML = aiBlock(cur.data.data) + '<p class="mut sm">Updating your analysis…</p>';
    else if (WR.filter == scope) box.innerHTML = '<div class="wr-ai"><span class="tag c0">AI ANALYSIS</span><p class="mut">Reading your marked answers…</p><div class="skel"></div></div>';
    if (AIRUN[scope + n]) return; AIRUN[scope + n] = 1;
    const r = await WR.markless({ kind: "writingoverall", text: "analysis", payload: digest(rows) });
    if (!r || !r.data) throw 0;
    await sb.from("writing_overall").upsert({ user_id: D.user.id, scope, based_on: n, data: r.data, updated_at: new Date().toISOString() });
    if (WR.filter == scope && $("#wr-aibox")) $("#wr-aibox").innerHTML = aiBlock(r.data);
  } catch (e) { if (WR.filter == scope && $("#wr-aibox")) $("#wr-aibox").innerHTML = '<p class="mut sm">The AI analysis is not available right now. The summary above is still accurate.</p>' }
}
WR.markless = async (body, signal) => {
  const s = (await sb.auth.getSession()).data.session; if (!s) { if (CH.guestGate) CH.guestGate("ai-write"); throw new Error("login"); }
  let r, j;
  try { r = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: JSON.stringify(body), signal }) }
  catch (e) { if (e && e.name === "AbortError") throw e; const x = new Error("Could not reach the server. Check your internet and try again."); x.code = "net"; throw x }
  try { j = await r.json() } catch (e) { j = null } /* a server timeout page is not JSON */
  if (!r.ok || !j || !j.ok) { const x = new Error((j && j.error) || (r.status === 504 || r.status === 502 ? "The server took too long. Please try again." : r.status === 413 ? "That request was too large." : "The request failed (" + r.status + ").")); x.code = j && j.code; x.status = r.status; throw x }
  return j;
};
function cardHtml(r, i) {
  const items = r.items || [], t = sum(items), pct = t.max ? t.got / t.max * 100 : 0, tg = topTags(items).slice(0, 2), cls = pct >= 85 ? "ok" : pct >= 50 ? "mid" : "bad";
  return `<button type="button" class="wr-card ${cls}" style="--i:${i % 9}" data-act="wropen" data-a="${r.id}"><span class="wr-card-top"><span class="tag">${esc(SRC[r.source] || r.source)}</span><small>${dt(r.created_at)}</small></span><b class="wr-card-t">${esc(r.title || "Attempt")}</b><span class="wr-card-sc"><b>${fmt1(t.got)}</b>/${fmt1(t.max)}<em>${Math.round(pct)}%</em></span><span class="prog"><i style="width:${pct}%"></i></span><span class="wr-card-tags">${tg.length ? tg.map(x => `<span class="wri-tag">${esc(TAGL[x[0]] || x[0])}</span>`).join("") : '<span class="wri-tag ok">Clean writing</span>'}</span><span class="wr-card-go">Open ${I("arrow", 13)}</span></button>`;
}
function drawBody() {
  const box = $("#wrbody"); if (!box) return;
  const rows = scopeRows(WR.filter);
  const chips = Object.keys(SRC).map(k => { const n = scopeRows(k).length; return `<button type="button" class="wr-chip${WR.filter == k ? " on" : ""}" data-act="wrfilter" data-a="${k}">${SRC[k]}<i>${n}</i></button>` }).join("");
  box.innerHTML = `<div class="wr-chips" role="tablist">${chips}</div>${rows.length ? `<div class="wr-ov"><h4>Overall: ${esc(SRC[WR.filter])} answer writing</h4>${overallStatic(rows)}<div id="wr-aibox"></div></div><h4 class="wr-list-h">${esc(SRC[WR.filter])} attempts with written answers</h4><div class="wr-cards">${rows.map(cardHtml).join("")}</div>` : `<div class="wr-empty">${I("pen", 22)}<p>${WR.filter == "all" ? "No marked written answers yet." : "No " + esc(SRC[WR.filter]) + " attempts with written answers yet."}</p><small class="mut">Attempt a Hard quiz, a mock, or an AI mock and upload your handwritten answers to see your mistakes and tips here.</small></div>`}`;
  if (rows.length) loadAi(WR.filter, rows);
}
A.wrfilter = a => { WR.filter = a; drawBody() };
WR.draw = async () => {
  const el = $("#wrcard"); if (!el || !D.user) return;
  el.innerHTML = `<div class="card wr-card-wrap"><div class="row between"><div><span class="assessment-kicker">ANSWER WRITING</span><h3>${I("pen", 18)} Mistakes and tips from your written answers</h3><p class="mut sm">Every answer you upload is marked step by step. Open a card to see where the marks went.</p></div></div><div id="wrbody"><div class="skel"></div></div></div>`;
  const r = await sb.from("answer_reviews").select("*").order("created_at", { ascending: false }).limit(150);
  WR.rows = (r.error ? [] : r.data || []).filter(x => (x.items || []).length); WR.loaded = true;
  if (r.error) { const b = $("#wrbody"); if (b) b.innerHTML = '<p class="mut sm">Answer writing is not set up yet. Run supabase/06_written_answers_and_import.sql once.</p>'; return }
  drawBody();
};
})();

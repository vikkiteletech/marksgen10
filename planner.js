/* OnlyBoards v4: onboarding, roadmap planner, focus stopwatch, leaderboard hooks. The scheduling brain lives in engine.js */
(function () {
"use strict";
const { sb, $, $$, esc, S, D, V, AF, A, I, tt, st, vis, byId, chap, pgh, date, modal, closeModal, pad, tween } = CH;
const E = window.ENG, LN = CH.LN, PN = CH.PN = {};
/* The planner day is the 08:00-to-08:00 Asia/Kolkata operational day (opday.js, and public.planner_op_day() in the database).
   It never depends on the browser's own timezone or on whether a plan already exists. PN.skew keeps the browser clock aligned with the
   database clock. Between 04:00 and 08:00 the next day's plan can be prepared while the current day stays open. */
const OP = window.OPDAY;
PN.skew = 0;
const nowMs = () => Date.now() + (PN.skew || 0);
const shiftDay = (key, amount) => OP.addDays(key, amount);
function indiaClock() { const ms = nowMs(), d = OP.istDate(ms), m = OP.istMinutes(ms); return { year: d.slice(0, 4), month: d.slice(5, 7), day: d.slice(8, 10), hour: String(Math.floor(m / 60)).padStart(2, "0"), minute: String(m % 60).padStart(2, "0") }; }
function plannerDay() { return OP.dayKey(nowMs()); }
PN.phase = () => OP.phase(nowMs());
PN.syncClock = async () => { try { const t0 = Date.now(), r = await sb.rpc("planner_clock"); if (r.error || !r.data || !r.data.now) return; PN.skew = Date.parse(r.data.now) - Math.round((t0 + Date.now()) / 2); } catch (e) { } };
const today = () => plannerDay();
/* the calendar date key right now (can be one day after the planner day in the small hours) */
const calKey = () => OP.istDate(nowMs());
/* tomorrow's plan may be prepared from 04:00 to 08:00 IST */
function earlyWindow() { return OP.prepOpen(nowMs()); }
const nextDayKey = () => shiftDay(plannerDay(), 1);
CH.planNext = () => (earlyWindow() ? nextDayKey() : null);
CH.planDay = plannerDay;
const sub = s => (Array.isArray(D.ch) ? D.ch : []).filter(c => String(c.subject || "").trim().toLowerCase() === String(s || "").trim().toLowerCase()).sort((a, b) => (+a.pos || 0) - (+b.pos || 0));
const CORE4 = ["Mathematics", "Science", "Social Science"]; /* planner subjects (English and Hindi are not planned) */
const PLAN_SUBJECTS = CORE4;
const planSubs = () => { const l = ((ps().setup || {}).subjects || CORE4).filter(s => PLAN_SUBJECTS.includes(s)); return l.length ? l : CORE4.slice(); };
const ps = () => D.ps || (D.ps = { onboarded: false, onboarding: {}, setup: {}, roadmap: {} });
async function savePS() {
  if (!D.user || !D.user.id) { tt("Please sign in again before saving your roadmap."); return false; }
  const p = ps(); if (!p.setup) p.setup = {};
  /* a tab or device still holding a replaced plan must never write it back */
  const cur = await sb.from("planner_state").select("setup").eq("user_id", D.user.id).maybeSingle();
  const epoch = cur && cur.data && cur.data.setup && cur.data.setup.planEpoch;
  if (epoch && epoch !== p.setup.planEpoch) { tt("Your plan was replaced on another tab or device. Loading the new one."); await PN.refresh(true); return false; }
  const r = await sb.from("planner_state").upsert({ user_id: D.user.id, onboarded: !!p.onboarded, onboarding: p.onboarding || {}, setup: p.setup || {}, roadmap: p.roadmap || {}, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (r.error) { tt("Roadmap was not saved: " + r.error.message); return false; }
  D.psLoadError = "";
  PN.lastSaveAt = new Date().toISOString(); return true;
}
let PL = [];
async function loadPlans() {
  if (!D.user || !D.user.id) { PL = []; PN.loadError = "Please sign in again."; return PL; }
  const r = await sb.from("plans").select("day,tasks,meta,summary").eq("user_id", D.user.id).order("day", { ascending: true });
  if (r.error) { PN.loadError = r.error.message || "Could not load saved plans."; tt("Could not load your saved plans: " + PN.loadError); return PL; }
  PN.loadError = ""; PL = r.data || []; return PL;
}
async function savePlan(day, tasks, meta) {
  if (!D.user || !D.user.id) { tt("Please sign in again before saving this plan."); return false; }
  const row = { user_id: D.user.id, day, tasks, meta: meta || {}, updated_at: new Date().toISOString() };
  /* update only (plans are created by plan_create), and only the same generation of the plan */
  let q = sb.from("plans").update(row).eq("user_id", D.user.id).eq("day", day);
  if (meta && meta.generated) q = q.eq("meta->>generated", meta.generated);
  const r = await q.select("day");
  if (r.error) { tt("Plan was not saved: " + r.error.message); return false; }
  if (!r.data || !r.data.length) { tt("This plan was replaced. Loading the new one."); await PN.refresh(true); return false; }
  const ix = PL.findIndex(x => x.day === day), saved = { day, tasks, meta: meta || {}, summary: "" };
  if (ix >= 0) PL[ix] = { ...PL[ix], ...saved }; else PL.push(saved);
  PL.sort((a, b) => String(a.day).localeCompare(String(b.day)));
  return true;
}
PN.plans = () => PL; PN.load = loadPlans;
const planOf = d => PL.find(x => x.day == d);
const TARGETS = { boards: { label: "Board exams", start: "exam_start", pre: "exam_" }, pre: { label: "Pre-board exams", start: "pre_start", pre: "pre_" }, mdi: { label: "MDI test", start: "mdi_start", pre: "mdi_" } };
const DREG = /^\d{4}-\d{2}-\d{2}$/;
const target = () => { const t = (ps().setup || {}).target; return TARGETS[t] && (t == "boards" || st("targets_enabled", "no") == "yes") ? t : "boards" };
const exams = () => { const m = {}, T = TARGETS[target()]; S.forEach(s => { const v = st(T.pre + s, ""); if (DREG.test(v)) m[s] = v }); return m };
const examStart = () => { const T = TARGETS[target()], v = st(T.start, ""), b = st("exam_start", "2027-02-17"); return DREG.test(v) ? v : DREG.test(b) ? b : "2027-02-17" };
const confirmed = () => target() == "boards" ? st("exam_confirmed", "no") == "yes" : true;
PN.exams = exams; PN.examStart = examStart;
const fmtD = d => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const hrs = m => (m / 60).toFixed(m % 60 ? 1 : 0).replace(/\.0$/, "");

/* ================= onboarding (mandatory after signup) + progress check-in ================= */
let OB = null;
CH.gate = () => { if (!D.user || !D.prof) return; if (D.ps && D.ps.onboarded) return; if ($("#modal .onbw") || $("#modal .onb")) return; if (PN.dbDown) return; PN.onboard() };
PN.onboard = () => { OB = { step: 0, subs: CORE4.slice(), data: {}, mode: "first" }; OB.subs.forEach(s => OB.data[s] = { till: undefined, marks: {}, extra: [] }); drawOb() };
/* Check-in: the same screens, pre-filled from what the student has really ticked, used before a roadmap is regenerated. */
PN.checkin = () => {
  OB = { step: 0, subs: planSubs(), data: {}, mode: "update" }; LN.refresh();
  OB.subs.forEach(s => {
    const d = OB.data[s] = { till: 0, marks: {}, extra: [] }, cs = sub(s), mk = {};
    cs.forEach(c => { const st = LN.st(c.id), tk = D.tk[c.id] || {}; if (st.started || st.theoryDone || tk.pyq || tk.sample) mk[c.id] = { started: true, theory: !!st.theoryDone, pyq: !!tk.pyq, sample: !!tk.sample } });
    d.had = Object.keys(mk).map(Number);
    let run = -1; for (let i = 0; i < cs.length; i++) { if (mk[cs[i].id]) run = i; else break }
    d.till = run >= 0 ? cs[run].id : 0;
    cs.forEach((c, i) => { if (!mk[c.id]) return; d.marks[c.id] = mk[c.id]; if (i > run) d.extra.push(c.id) });
  });
  drawOb();
};
function obDefaults(d, s) { const cs = sub(s), idx = d.till > 0 ? cs.findIndex(c => c.id == d.till) : -1; cs.forEach((c, i) => { if (i <= idx) { if (!d.marks[c.id]) d.marks[c.id] = { started: true, theory: true } } else if (!d.extra.includes(c.id)) delete d.marks[c.id] }) }
function obBody(s) {
  const d = OB.data[s], cs = sub(s), idx = d.till > 0 ? cs.findIndex(c => c.id == d.till) : -1;
  const rowCh = c => { const m = d.marks[c.id] || {}; return `<div class="obr" data-cid="${c.id}"><span class="obn">${esc(c.name)}</span><div class="obt">${[["started", "Just started"], ["theory", "Theory"], ["pyq", "PYQs"]].map(k => `<button class="tkb${m[k[0]] ? " on" : ""}" aria-pressed="${!!m[k[0]]}" data-act="obm" data-a="${c.id}:${k[0]}"><span class="bxx">${I("check", 12)}</span><span>${k[1]}</span></button>`).join("")}</div></div>` };
  const listed = cs.filter((c, i) => i <= idx).concat(d.extra.map(chap).filter(Boolean)), pool = cs.filter((c, i) => i > idx && !d.extra.includes(c.id));
  return d.till > 0 ? `<div class="obl"><h4>What did you finish in these chapters?</h4><p class="mut sm">Tick on the side: just started, theory, PYQs. Quizzes and mocks are taken on the site, so they are not asked here.</p>${listed.map(rowCh).join("")}${pool.length ? `<div class="fg mt"><label>Did another chapter out of order? Add it</label><select class="in" data-act="obadd"><option value="">Choose a chapter</option>${pool.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></div>` : ""}</div>` : d.till === 0 ? `<div class="note">No problem. The planner will start you from the very first chapter.</div>` : "";
}
/* Redraw only the checklist area. The popup itself is not rebuilt, so it does not replay its entrance animation or jump back to the top. */
function obRefresh(s, animate) {
  const dyn = document.querySelector("#modal .obdyn"); if (!dyn) return false;
  dyn.innerHTML = obBody(s);
  if (animate) { const l = dyn.querySelector(".obl, .note"); if (l) l.classList.add("obin") }
  return true;
}
/* Glide the popup down to the checklist by itself, and ignore touches until it lands. */
function obGlide() {
  const dyn = document.querySelector("#modal .obdyn"), box = document.querySelector("#modal .mbox"), bg = document.querySelector("#modal .mbg"); if (!dyn || !box) return;
  const sc = box.scrollHeight > box.clientHeight + 2 ? box : bg || box;
  const target = Math.max(0, sc.scrollTop + dyn.getBoundingClientRect().top - sc.getBoundingClientRect().top - 12), from = sc.scrollTop, dist = target - from;
  if (Math.abs(dist) < 4) return;
  const reduce = matchMedia("(prefers-reduced-motion:reduce)").matches, dur = reduce ? 0 : Math.min(900, 380 + Math.abs(dist) * .6), t0 = performance.now();
  sc.style.pointerEvents = "none";
  (function f(t) { const p = dur ? Math.min(1, (t - t0) / dur) : 1, e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; sc.scrollTop = from + dist * e; if (p < 1) requestAnimationFrame(f); else sc.style.pointerEvents = ""; })(t0);
}
function drawOb() {
  const s = OB.subs[OB.step], d = OB.data[s], cs = sub(s), idx = d.till > 0 ? cs.findIndex(c => c.id == d.till) : -1, last = OB.step == OB.subs.length - 1, upd = OB.mode == "update";
  const chapterChoices = cs.length
    ? `<div class="obcards" role="group" aria-label="${esc(s)} chapters"><button type="button" class="ob-choice none${d.till === 0 ? " sel" : ""}" aria-pressed="${d.till === 0}" data-act="obtill" data-a="0"><b>${I("x", 14)}</b><span>Nothing done yet</span></button>${cs.map((c, i) => `<button type="button" class="ob-choice${i <= idx ? " in" : ""}${i == idx ? " end" : ""}" style="--i:${i}" aria-pressed="${i == idx}" data-act="obtill" data-a="${c.id}"><b>${i + 1}</b><span>${esc(c.name)}</span></button>`).join("")}</div>`
    : `<div class="ob-empty" role="status"><b>Chapter list unavailable</b><span>${esc(D.chLoadError || "We could not load the chapters for this subject.")} Please try again.</span><button type="button" class="btn sec sm" data-act="obreload">Reload chapters</button></div>`;
  modal(`<div class="onbw"><div class="obh"><span class="ico">${I("calendar", 22)}</span><div><h2>${upd ? "Update your progress" : "Set up your planner"}</h2><p class="mut sm">Step ${OB.step + 1} of ${OB.subs.length}. ${upd ? "Check that this matches what you have really finished. Saving starts a brand new plan: the old plan, its carried tasks and its history are cleared." : "This is required once so the AI can plan from where you really are."}</p></div></div>
<div class="obdots">${OB.subs.map((x, i) => `<i class="${i < OB.step ? "dn" : i == OB.step ? "cur" : ""}"></i>`).join("")}</div>
<h3 class="obq">${esc(s)}: finished till which chapter?</h3><p class="mut sm">Tap the last chapter you completed (NCERT order). Everything before it is counted as done.</p>
${chapterChoices}
<div class="obdyn">${obBody(s)}</div>
<div class="row between mt">${OB.step ? `<button class="btn sec" data-act="obback">Back</button>` : (upd ? `<button class="btn sec" data-act="mclose">Cancel</button>` : "<span></span>")}<div class="row gap"><button class="btn" data-act="obnext" ${cs.length ? "" : "disabled"}>${last ? (upd ? "Save and rebuild my roadmap" : "Finish setup") : "Next"}</button></div></div></div>`, !upd);
}
A.obtill = a => {
  const s = OB.subs[OB.step], d = OB.data[s], id = +a;
  if (id !== 0 && !sub(s).some(c => +c.id === id)) return tt("That chapter is no longer available. Reload the chapter list.");
  const had = d.till > 0; d.till = id; if (!d.till) { d.marks = {}; d.extra = [] } else obDefaults(d, s);
  const box = document.querySelector("#modal .obcards");
  if (!box || !obRefresh(s, !had)) { drawOb(); return }
  const cs = sub(s), idx = d.till > 0 ? cs.findIndex(c => c.id == d.till) : -1;
  box.querySelectorAll(".ob-choice").forEach(btn => {
    const cid = btn.dataset.a;
    if (cid === "0") { btn.classList.toggle("sel", d.till === 0); btn.setAttribute("aria-pressed", String(d.till === 0)); return }
    const i = cs.findIndex(c => String(c.id) === cid);
    btn.classList.toggle("in", i <= idx && idx >= 0); btn.classList.toggle("end", i === idx); btn.setAttribute("aria-pressed", String(i === idx));
  });
  requestAnimationFrame(obGlide);
};
A.obreload = async () => { const s = OB.subs[OB.step]; try { await CH.load() } catch (e) { D.chLoadError = e && e.message ? e.message : "Could not load the chapter list." } drawOb(); if (sub(s).length) tt("Chapter list loaded."); else tt("Could not load the chapter list. Check your connection and try again."); };
/* Practice needs theory first: ticking PYQs or sample papers also ticks theory, and un-ticking theory clears them. */
A.obm = a => {
  const x = String(a || "").split(":"), cid = +x[0], key = x[1];
  if (!Number.isFinite(cid) || !["started", "theory", "pyq", "sample"].includes(key) || !OB) return;
  const d = OB.data[OB.subs[OB.step]];
  const m = d.marks[cid] || (d.marks[cid] = {});
  m[key] = !m[key];
  if ((key == "pyq" || key == "sample") && m[key]) { m.theory = true; m.started = true }
  if (key == "theory" && m.theory) m.started = true;
  if (key == "theory" && !m.theory) { m.pyq = false; m.sample = false }
  if (key == "started" && !m.started) { m.theory = false; m.pyq = false; m.sample = false }
  const row = document.querySelector(`.obr[data-cid="${cid}"]`);
  if (row) row.querySelectorAll(".tkb[data-a]").forEach(btn => {
    const field = String(btn.dataset.a || "").split(":")[1];
    const active = !!m[field];
    btn.classList.toggle("on", active);
    btn.setAttribute("aria-pressed", String(active));
  });
};
A.obadd = (a, el) => { if (!el.value) return; const d = OB.data[OB.subs[OB.step]]; d.extra.push(+el.value); d.marks[+el.value] = { started: true }; if (!obRefresh(OB.subs[OB.step], false)) drawOb() };
A.obback = () => { OB.step--; drawOb() };
A.obnext = () => { const s = OB.subs[OB.step], d = OB.data[s]; if (!sub(s).length) return tt("The chapter list for " + s + " is unavailable. Reload it before continuing."); if (d.till === undefined) return tt("Choose a chapter, or Nothing done yet"); if (OB.step < OB.subs.length - 1) { OB.step++; drawOb() } else obSave() };
async function obSave() {
  if (!OB || OB.saving) return; OB.saving = true; /* a double tap must not start two new plans */
  const upd = OB.mode == "update", rows = [], onboarding = {}; OB.subs.forEach(s => {
    const d = OB.data[s]; onboarding[s] = { till: d.till || 0, extra: d.extra, marks: d.marks };
    (d.had || []).forEach(cid => { if (!d.marks[cid]) d.marks[cid] = {}; });
    Object.keys(d.marks).forEach(cid => {
      const m = d.marks[cid], t = {}, ct = LN.content(+cid);
      if (m.started || m.theory || m.pyq || m.sample) t.started = true;
      if (m.theory) {
        const hasTheory = !!ct.notes || !!ct.mindmap || !!ct.videos.length;
        if (ct.notes) t.notes = true;
        if (ct.videos.length) t.video = true;
        if (ct.mindmap) t.mindmap = true;
        if (!hasTheory) t.theory_external_done = true;
      }
      if (m.pyq) t.pyq = true; if (m.sample) t.sample = true;
      /* first setup only adds ticks; a later check-in is exact, so un-ticked items are cleared too */
      const cur = Object.assign({}, D.tk[cid] || {});
      if (upd) ["started", "notes", "video", "mindmap", "theory_external_done", "pyq", "sample"].forEach(k => delete cur[k]);
      D.tk[cid] = Object.assign(cur, t);
    })
  });
  LN.refresh(); Object.keys(OB.data).forEach(s => Object.keys(OB.data[s].marks).forEach(cid => rows.push({ user_id: D.user.id, chapter_id: +cid, status: LN.st(cid).status, ticks: D.tk[cid], updated_at: new Date().toISOString() })));
  if (rows.length) { const r = await sb.from("chapter_progress").upsert(rows, { onConflict: "user_id,chapter_id" }); if (r.error) { tt("Your chapter progress was not saved: " + r.error.message); OB.saving = false; return; } }
  const p = ps(), previous = { onboarded: p.onboarded, onboarding: p.onboarding, setup: JSON.parse(JSON.stringify(p.setup || {})) };
  p.onboarded = true; p.onboarding = onboarding; p.setup = Object.assign({ subjects: CORE4.slice() }, p.setup || {}); p.setup.subjects = planSubs(); delete p.setup.keepUntil;
  /* a chapter the student un-ticked completely starts over */
  OB.subs.forEach(s => (OB.data[s].had || []).forEach(cid => { if (!Object.values(OB.data[s].marks[cid] || {}).some(Boolean)) Object.keys(p.setup.doneParts || {}).forEach(k => { if (k.startsWith("c" + cid + ":")) delete p.setup.doneParts[k] }) }));
  const ok = await savePS(); if (!ok) { p.onboarded = previous.onboarded; p.onboarding = previous.onboarding; p.setup = previous.setup; if (OB) OB.saving = false; return; }
  if (upd) {
    try { await rebuild({ fresh: true }); closeModal(); OB = null; tt("Progress updated. A brand new plan starts today."); drawPlanner(); return }
    catch (e) { tt("Progress saved, but the roadmap could not be rebuilt: " + (e && e.message || e)); closeModal(); OB = null; return }
  }
  closeModal(); OB = null; tt("Planner is ready. Build your roadmap next"); await CH.who(); if (D.ps) D.ps.onboarded = true; location.hash = "#/planner"; CH.go();
}

/* ================= planner inputs ================= */
const groupMis = () => { const m = {}; D.mis.forEach(x => { if (!x.chapter_id) return; const k = x.chapter_id + "|" + (x.topic || ""); const g = m[k] || (m[k] = { chapter_id: x.chapter_id, topic: x.topic || "", count: 0, maxId: 0, due: null }); g.count++; g.maxId = Math.max(g.maxId, x.id); const nd = x.next_due ? String(x.next_due).slice(0, 10) : null; if (nd && (!g.due || nd < g.due)) g.due = nd }); return Object.keys(m).map(k => m[k]) };
/* Learn the student's real speed from finished tasks (needs the stopwatch's real time and the task's base estimate). */
function computePace() {
  const acc = {}, bump = (k, r) => { const a = acc[k] || (acc[k] = { r: 1, n: 0 }); a.r = a.n ? a.r + .3 * (r - a.r) : r; a.n++; };
  const tests = (D.at || []).filter(a => a.counted && ["quiz", "mock"].includes(a.kind)).slice(-6), weak = tests.length >= 3 && tests.reduce((x, a) => x + +a.score_pct, 0) / tests.length < 60;
  PL.slice().sort((a, b) => String(a.day).localeCompare(String(b.day))).forEach(p => (p.tasks || []).forEach(t => {
    if (!t.done || t.type == "break" || !t.real || !t.base) return;
    const g = E.PACE_GROUP[t.kind || t.type]; if (!g) return;
    let r = clamp01(t.real / (t.base * 60));
    if (r < 1) { if (weak || t.how != "early") r = 1; else r = 1 - .5 * (1 - r) } /* speed-ups count only when earned: half weight, and never while recent test scores are low */
    bump(g + "|" + t.subject, r); bump(g, r); bump("all", r);
  }));
  return acc;
}
const clamp01 = r => Math.max(.4, Math.min(2.5, r));
PN.pace = computePace;
function inputs(o) {
  o = o || {}; const su = ps().setup || {}, td = o.day || today(), subs = planSubs();
  const chapters = D.ch.filter(c => subs.includes(c.subject)).sort((a, b) => a.pos - b.pos); LN.refresh();
  const stt = {}, content = {}, ticks = {}; chapters.forEach(c => { stt[c.id] = LN.st(c.id); content[c.id] = LN.content(c.id); ticks[c.id] = D.tk[c.id] || {} });
  const done = {}, missed = {}, locked = {}, partMins = {}, partCount = {}; let usedToday = 0;
  /* hours already finished inside a long lesson survive a new plan, so they are never studied twice */
  Object.entries(su.doneParts || {}).forEach(([id, x]) => { partMins[id] = x.m; partCount[id] = x.n; });
  const hist = o.fresh ? [] : PL, tp = o.fresh ? null : planOf(td); /* a regenerated plan knows nothing about the old one */
  hist.forEach(p => (p.tasks || []).forEach(t => {
    if (t.type == "break") return;
    /* long sessions are cut into slices that share one baseId. Minutes already finished (or sitting in today's saved plan) are
       remembered here, so a rebuild plans only what is genuinely left and never repeats a finished hour. */
    if (t.baseId) {
      partCount[t.baseId] = (partCount[t.baseId] || 0) + 1;
      if (t.done || (p.day === td && !t.dropped && !o.unlockToday)) partMins[t.baseId] = (partMins[t.baseId] || 0) + (t.mins || 0);
    }
    const key = t.baseId || t.id;
    if (t.done) { if (!t.baseId || t.final) done[key] = true; if (t.baseId) done[t.id] = true }
    else if (p.day < td || t.dropped || (p.day === td && o.rescheduleToday)) missed[key] = true;
  }));
  /* work the student chose to carry forward from a Sunday plan (kept in that plan's meta) comes back first, with no missed-task penalty */
  hist.forEach(p => ((p.meta && p.meta.carry) || []).forEach(id => { if (id && !done[id]) missed[id] = true; }));
  if (tp) { if (!o.unlockToday) locked[td] = { type: (tp.meta && tp.meta.type) || "study", tasks: (tp.tasks || []).filter(t => !t.dropped) }; else usedToday = (tp.tasks || []).filter(t => t.done).reduce((a, t) => a + (t.mins || 0), 0) }
  const fullMocks = {}; subs.forEach(s => { fullMocks[s] = D.mock.filter(m => m.subject == s && m.kind == "full" && m.counts !== false).sort((a, b) => a.pos - b.pos).map(m => ({ id: m.id, mins: m.mins, title: m.title })) });
  const todaySubjects = o.todaySubjects || (tp && tp.meta && tp.meta.subjects) || null;
  return { today: td, examStart: examStart(), exam: exams(), subjects: subs, chapters, st: stt, content, ticks, attempts: D.at || [], hours: o.hours != null ? o.hours : su.hours, start: su.start || "16:00", feel: su.feel || {}, prio: su.prio || {}, vpref: su.vpref || {}, defaultPlaylist: su.vstyle !== "oneshot", done, missed, locked, usedToday, mistakes: groupMis(), fullMocks, todaySubjects, pace: o.fresh ? {} : computePace(), partMins, partCount };
}
async function rebuild(o) {
  o = o || {};
  if (o.fresh) { await loadPlans(); if (PN.loadError) throw new Error(PN.loadError); }
  const inp = inputs(o), res = E.build(inp), p = ps(); if (!p.setup) p.setup = {};
  const chapters = inp.chapters, stt = inp.st, before = JSON.parse(JSON.stringify({ setup: p.setup, roadmap: p.roadmap || {} }));
  p.roadmap = { version: ((p.roadmap || {}).version || 0) + 1, built: inp.today, mode: res.mode, hours: res.hours, total: res.total, unplaced: res.unplaced, order: res.order, days: res.days };
  if (!o.once && res.hours != p.setup.hours) p.setup.hours = res.hours;
  p.setup.built = o.fresh ? inp.today : p.setup.built || inp.today;
  p.setup.snap = {}; chapters.forEach(c => { p.setup.snap[c.id] = (stt[c.id] && stt[c.id].frac) || 0 }); delete p.setup.reset;
  if (!o.fresh) {
    if (!(await savePS())) throw new Error("Your roadmap could not be saved. Check your connection and try again.");
    announce(); return res;
  }
  delete p.setup.keepUntil; p.setup.doneParts = finishedParts(p.setup.doneParts); p.setup.planEpoch = new Date(nowMs()).toISOString();
  const r = await sb.rpc("plan_reset", { p_setup: p.setup, p_roadmap: p.roadmap });
  if (r.error || !r.data || r.data.error) {
    p.setup = before.setup; p.roadmap = before.roadmap;
    throw new Error((r.error && r.error.message) || "The new plan could not be saved.");
  }
  PL = []; TSUB = null; PN.sun = null; setF(null); PN.focusUI();
  announce(); return res;
}
function finishedParts(prev) {
  const out = JSON.parse(JSON.stringify(prev || {}));
  PL.forEach(pl => (pl.tasks || []).forEach(t => {
    if (!t.done || !t.baseId) return;
    if (t.final) { delete out[t.baseId]; return; }
    const x = out[t.baseId] || (out[t.baseId] = { m: 0, n: 0 }); x.m += t.mins || 0; x.n++;
  }));
  return out;
}
/* ---------- keep every open screen current when the plan changes ---------- */
let BC = null, lastLook = 0;
try { BC = new BroadcastChannel("ob_plan"); BC.onmessage = () => PN.refresh(); } catch (e) { }
function announce() { try { BC && BC.postMessage(1) } catch (e) { } }
const signature = () => JSON.stringify([(D.ps || {}).roadmap, ((D.ps || {}).setup || {}).planEpoch, PL]);
PN.refresh = async function (force) {
  if (!D.user || !D.user.id) return;
  const was = signature(), r = await sb.from("planner_state").select("*").eq("user_id", D.user.id).maybeSingle();
  if (r.error || !r.data) return;
  const replaced = ((D.ps || {}).setup || {}).planEpoch !== (r.data.setup || {}).planEpoch;
  D.ps = r.data; await loadPlans();
  if (replaced) { TSUB = null; PN.sun = null; setF(null); await PN.focusSync(); const c = $("#calfs"); if (c) c.remove(); document.body.classList.remove("noscroll"); closeModal(); }
  if ((force || signature() !== was) && /^(#\/?)?$|^#\/(planner|analytics|home)(\/|$)/.test(location.hash) && (replaced || $("#modal").hidden)) CH.go();
};
document.addEventListener("visibilitychange", () => { if (document.hidden || Date.now() - lastLook < 15000) return; lastLook = Date.now(); PN.refresh().catch(() => { }); });
PN.rebuild = rebuild;

/* ================= planner page ================= */
const PIC = { theory: "book", mindmap: "map", pyq: "calendar", sample: "file", quiz: "quiz", mock: "clock", revise: "cards", fix: "bell", break: "clock" };
const PLAB = { theory: "Learn", mindmap: "Mind map", pyq: "PYQ", sample: "Sample paper", quiz: "Quiz", mock: "Mock", revise: "Revision", fix: "Fix mistakes" };
let TSUB = null, SF = null;
const WHATSAPP_CHANNEL_URL = "https://chat.whatsapp.com/YOUR_GROUP_INVITE";
/* v9.5: the WhatsApp invite is a friendly, dismissible pop-up. It shows at most ONCE per planner day (a new day starts at 8:00 AM IST),
   and never again after the student taps Join. Nothing in the app is blocked by it any more. */
const waUid = () => (D.user && D.user.id) || "x";
const waDay = () => (window.OPDAY ? window.OPDAY.dayKey(Date.now()) : new Date().toLocaleDateString("en-CA"));
const waGet = k => { try { return localStorage.getItem(k + "_" + waUid()) } catch (e) { return null } };
const waSet = (k, v) => { try { localStorage.setItem(k + "_" + waUid(), v) } catch (e) { } };
let waTimer = null;
function showWhatsAppGate() {
  if (!D.user || !D.prof || D.prof.whatsapp_joined || waGet("ch_wa_joined") === "1") return;
  if ($("#modal .whatsapp-gate") || !$("#modal").hidden || document.body.classList.contains("focusing")) return; /* never stack on another dialog or interrupt a focus session */
  const day = waDay(); if (waGet("ch_wa_day") === day) return; /* already shown this morning */
  waSet("ch_wa_day", day);
  modal(`<div class="onb whatsapp-gate"><span class="whatsapp-gate-icon">${I("send",26)}</span><span class="tag c1">OnlyBoards student community</span><h2>Join our WhatsApp channel</h2><p class="mut">Get important CBSE updates, date-sheet alerts, study reminders and OnlyBoards announcements in one place.</p><div class="whatsapp-perks"><span>${I("bell",14)} Exam and CBSE updates</span><span>${I("calendar",14)} Important study reminders</span><span>${I("spark",14)} New OnlyBoards features</span></div><button class="btn wide" data-act="whjoin">${I("message-circle",17)}Join WhatsApp Channel</button><button class="btn ghost wide" data-act="whlater">Maybe later</button><p class="mut sm">Totally optional. Once you tap Join we will not show this again. Channel membership itself cannot be verified by the website.</p></div>`);
}
CH.wa = () => { clearTimeout(waTimer); waTimer = setTimeout(showWhatsAppGate, 1400); };
A.whlater = () => { closeModal(); };
A.whjoin = () => {
  /* Open the invite synchronously inside the click handler to avoid popup blocking. */
  window.open(WHATSAPP_CHANNEL_URL, "_blank", "noopener,noreferrer");
  waSet("ch_wa_joined", "1");
  D.prof = Object.assign({}, D.prof || {}, { whatsapp_joined: true, whatsapp_joined_at: new Date().toISOString() });
  closeModal(); tt("Thanks for joining!");
  if (D.user) Promise.resolve(sb.rpc("mark_whatsapp_joined")).catch(() => { }); /* saved to the profile when the 03 migration exists; the device remembers it either way */
};
A.plretry = async () => { await CH.who(); await loadPlans(); if (D.psLoadError || PN.loadError) return; drawPlanner(); };
V.planner = () => `<div class="pg" id="plr"><div class="skel"></div><div class="skel s2"></div></div>`;
AF.planner = async () => {
  const e = $("#plr");
  if (D.psLoadError) { if (e) e.innerHTML = `<div class="card"><h3>Your saved setup could not be loaded</h3><p class="mut">${esc(D.psLoadError)}</p><button class="btn" data-act="plretry">Try again</button></div>`; return; }
  await loadPlans();
  if (PN.loadError) { if (e) e.innerHTML = `<div class="card"><h3>Your saved plan could not be loaded</h3><p class="mut">${esc(PN.loadError)}</p><button class="btn" data-act="plretry">Try again</button></div>`; return; }
  drawPlanner();
};

/* ================= consistency coach =================
   The old behaviour silently deleted the roadmap after 3 idle days. Now the planner notices the pattern and ASKS:
   rebuild from the student's real progress, or carry on with the current plan (missed work simply carries forward). */
function recentRows() {
  const td = today(), out = [];
  for (let i = 3; i >= 1; i--) { const d = E.add(td, -i), pl = planOf(d), k = pl ? E.dayStats((pl.tasks || []).filter(t => !t.excused && t.type != "break")) : null; out.push({ d, plan: !!pl, n: k ? k.n : 0, done: k ? k.done : 0 }) }
  return out;
}
function inconsistency() {
  const p = ps(), su = p.setup || {}, rm = p.roadmap; if (!p.onboarded || !su.built || !rm || !rm.days) return null;
  const td = today(); if (su.keepUntil && su.keepUntil >= td) return null;
  if (E.diff(rm.built || su.built, td) < 3) return null; /* just (re)built: give the plan a fair 3-day run first */
  const rows = recentRows(), planned = rows.reduce((a, r) => a + r.n, 0), done = rows.reduce((a, r) => a + r.done, 0), noPlan = rows.filter(r => !r.plan).length;
  if (done === 0) return { kind: "idle", rows, planned, done, noPlan };
  if (planned >= 6 && done / planned < .3) return { kind: "slipping", rows, planned, done, noPlan };
  return null;
}
function coachMessage(x) {
  const nm = ((D.prof && (D.prof.full_name || D.prof.username)) || "").split(" ")[0], hi = nm ? nm + ", " : "";
  const miss = LN.refresh() || (D.mis || []).filter(m => m.status == "open").length;
  if (x.kind == "idle") return `${hi}no task was finished in the last 3 days${x.noPlan ? " (and " + x.noPlan + " of them had no plan at all)" : ""}. That happens to everyone, and it is fine. But your roadmap was built for where you were then, and I do not want to pile more on you. Tell me what you really finished since, and I will rebuild it from there. Or keep this plan and I will carry the unfinished work forward.`;
  return `${hi}you finished ${x.done} of the ${x.planned} tasks planned in the last 3 days. The roadmap is slipping a little. You can update what you have really finished and I will rebuild a plan that fits you, or stay with the current one and the missed tasks will be carried forward in order.`;
}
function consistencyCard(x) {
  return `<div class="card coachc2"><div class="row between"><span class="tag c3">Planner check-in</span><span class="mut sm">${x.done} of ${x.planned} tasks done in 3 days</span></div><h3 class="mt">${x.kind == "idle" ? "Welcome back. Shall we reset the pace?" : "Your plan is slipping. Want a fresh start?"}</h3><p class="mut">${esc(coachMessage(x))}</p>
<div class="row gap mt"><button class="btn" data-act="plcheckin">${I("refresh", 15)}Adjust my roadmap</button><button class="btn sec" data-act="plstick">Keep my current roadmap</button></div></div>`;
}
/* every choice is remembered (reason, choice, time, roadmap version); nothing is ever deleted automatically */
async function logRoadmapChoice(choice) { const su = ps().setup || (ps().setup = {}); su.rmHistory = (su.rmHistory || []).concat([{ at: new Date().toISOString(), reason: "consistency", choice, version: (ps().roadmap || {}).version || 0 }]).slice(-20); await savePS(); }
A.plcheckin = async () => { closeModal(); await logRoadmapChoice("adjust"); PN.checkin() };
A.plstick = async a => {
  const su = ps().setup || (ps().setup = {}); su.keepUntil = E.add(today(), 3);
  await logRoadmapChoice("keep"); if (!(await savePS())) return; closeModal(); tt("Okay. We stay on this plan. Anything unfinished is carried forward in order.");
  drawPlanner(); if (a == "go") A.gettoday();
};
function askConsistency() {
  const x = inconsistency(); if (!x) return false;
  modal(`<div class="cal-prompt"><span class="tag c3">Before today's plan</span><h2 class="mh mt">${x.kind == "idle" ? "You were away for a few days" : "The last 3 days slipped"}</h2><p class="mut">${esc(coachMessage(x))}</p><div class="stack mt"><button class="btn" data-act="plcheckin">${I("refresh", 15)}Adjust my roadmap</button><button class="btn sec" data-act="plstick" data-a="go">Keep my current roadmap</button></div></div>`);
  return true;
}
function modeLabel(m) { return m == "full" ? "Full roadmap: notes, videos, practice, tests and revision" : m == "compact" ? "Compact roadmap: one-shot lessons, PYQs, quizzes and mocks" : "Fast-track roadmap: one-shots, PYQs, then quizzes and mocks" }
function drawPlanner() {
  const e = $("#plr"); if (!e) return; const p = ps(), su = p.setup || {};
  const head = pgh("Planner", "A roadmap built from where you are now, planned one day at a time. Your planner day rolls over at 8:00 AM IST.", `<div class="row gap"><button class="btn sec sm" data-act="showdates">${I("calendar", 14)}Show exam dates</button>${su.built ? `<button class="btn sec sm" data-act="psettings">${I("sum", 14)}Plan settings</button><button class="btn sm calbtn" data-act="calopen">${I("calendar", 14)}Day planner</button>` : ""}</div>`);
  if (!p.onboarded) { e.innerHTML = head + `<div class="card"><h3>One more step</h3><p class="mut">Tell us how far you have studied so the planner starts in the right place.</p><button class="btn" data-act="obopen">Set up now</button></div>`; return }
  if (!su.built || !p.roadmap || !p.roadmap.days) { e.innerHTML = head + `<div class="card setupc">${setupForm(false)}</div>`; bindSetup(); return }
  const td = today(), rm = p.roadmap, tp = planOf(td), left = Math.max(0, E.diff(td, examStart()));
  const subs = planSubs(); if (!TSUB) TSUB = (tp && tp.meta && tp.meta.subjects) || subs.slice();
  const dn = E.diff(su.built || td, td) + 1, hasPlan = !!tp;
  const allDays = Object.keys(rm.days || {}), tot = allDays.reduce((a, d) => a + (rm.days[d].tasks || []).filter(t => t.type != "break").length, 0);
  const pastDone = PL.reduce((a, x) => a + (x.tasks || []).filter(t => t.done && t.type != "break").length, 0), pct = Math.round(pastDone / Math.max(1, pastDone + tot) * 100);
  const mix = { Learn: 0, Practice: 0, Test: 0, Revision: 0 }; allDays.forEach(d => (rm.days[d].tasks || []).forEach(t => { if (t.type == "theory" || t.type == "mindmap") mix.Learn += t.mins; else if (t.type == "pyq" || t.type == "sample") mix.Practice += t.mins; else if (t.type == "quiz" || t.type == "mock") mix.Test += t.mins; else if (t.type == "revise" || t.type == "fix") mix.Revision += t.mins }));
  const mxm = Math.max(1, ...Object.values(mix));
  const coachX = !hasPlanEarly() ? inconsistency() : null;
  e.innerHTML = head + (coachX ? consistencyCard(coachX) : "") + `<div class="g2 plt"><div class="card todayc"><div class="row between"><span class="tag c0">Day ${dn}</span><span class="tag ${left < 30 ? "c3" : "f"}">${left} days to boards${confirmed() ? "" : " (tentative)"}</span></div><h2 class="mt">${hasPlan ? "Today's plan is ready" : "Ready for today?"}</h2><p class="mut">${hasPlan ? "Only one plan per day. Finish it with the stopwatch. Whatever is left gets rescheduled." : "Pick today's subjects, then press the button. Your roadmap is re-checked against everything you did, missed and got wrong."}</p>
${hasPlan ? "" : `<div class="chips mb">${subs.map(s => `<label class="pill chk"><input type="checkbox" class="tsub" value="${s}"${TSUB.includes(s) ? " checked" : ""}>${s}</label>`).join("")}</div>`}
${hasPlan ? todayGlance(tp) : todayHint(rm, td)}<div class="tdcta"><button class="btn lg" id="gtd" data-act="${hasPlan ? "tnext" : "gettoday"}">${I(hasPlan ? "clock" : "spark", 16)}${hasPlan ? (getF() ? "Task in progress" : (E.dayStats(tp.tasks).done == E.dayStats(tp.tasks).n ? "All done. Great work" : "Start next task")) : "Get today's plan"}</button></div><p class="mut sm mt" id="pq"></p></div>
<div class="card"><h3>Your roadmap</h3><div class="rmrow"><div class="ringw"><svg viewBox="0 0 120 120"><circle class="rb" cx="60" cy="60" r="52"/><circle class="rf rfa" cx="60" cy="60" r="52" style="--c:326.7;--o:${326.7 * (1 - pct / 100)}"/></svg><div class="rn"><b>${pct}</b><span>% done</span></div></div><div class="grow"><p class="mut sm">${modeLabel(rm.mode)}</p><p class="sm"><b>${rm.hours}h</b> a day, ${allDays.length} days planned, ${hrs(rm.total)} hours of work left in total.</p>${rm.unplaced ? `<p class="note">Not everything fits before the exam at ${rm.hours}h a day. The most important work comes first. More hours would help.</p>` : ""}</div></div>
<div class="mixb">${Object.keys(mix).map((k, i) => `<div class="wb wa" style="--i:${i}"><span>${k}</span><div class="prog"><i style="--w:${mix[k] / mxm * 100}%"></i></div><b>${hrs(mix[k])}h</b></div>`).join("")}</div></div></div>
<div id="tdp">${hasPlan ? dayCard(tp, td, true) : todayPreview(rm, td)}</div>${tomorrowCard()}
<div class="sh2"><h2>Coming up this week</h2><span class="mut sm">${I("lock", 13)} Preview only. Each day unlocks on its own date.</span></div><div class="prev">${previews(rm, td)}</div><p class="mut sm mt">Days beyond a week are planned too, but only the AI and admin can see them.</p>`;
  $$(".tsub", e).forEach(c => c.onchange = () => { TSUB = $$(".tsub", e).filter(x => x.checked).map(x => x.value) });
  LN.animateBars(e); $$(".rfa", e).forEach(r => { r.getBoundingClientRect(); r.style.strokeDashoffset = r.style.getPropertyValue("--o") });
  quotaNote(); PN.focusUI(); if (!PN._synced) { PN._synced = true; PN.syncClock().then(() => PN.focusSync()); }
}
const hasPlanEarly = () => !!planOf(today());
function todayGlance(tp) {
  const k = E.dayStats(tp.tasks), subs = Array.from(new Set(tp.tasks.filter(t => t.type != "break" && t.subject).map(t => t.subject))), nxt = openTask(tp.tasks);
  return `<div class="tdg"><div class="tds"><b>${hrs(k.plannedMins)}h</b><small>planned</small></div><div class="tds"><b>${k.done}/${k.n}</b><small>tasks done</small></div><div class="tds"><b>${subs.length}</b><small>subject${subs.length == 1 ? "" : "s"}</small></div></div>
<div class="tdsubs">${subs.map(x => `<span class="sjc ${sjClass(x)}">${esc(x)}</span>`).join("")}</div>
${nxt ? `<div class="tdn"><span class="mut sm">Next up</span><b>${esc(nxt.title)}</b><small class="mut">Ideal time · ${nxt.mins} min</small></div>` : k.done < k.n ? `<div class="tdn"><b>Nothing else can start today.</b><small class="mut">The remaining steps wait for an earlier one.</small></div>` : `<div class="tdn done"><b>Every task is finished.</b><small class="mut">The roadmap will re-plan tomorrow around today.</small></div>`}`;
}
function todayHint(rm, td) {
  const d = rm.days[td], l = d && d.tasks ? d.tasks.filter(t => t.type != "break") : [];
  return `<div class="tdg"><div class="tds"><b>${l.length ? hrs(l.reduce((a, t) => a + t.mins, 0)) + "h" : "-"}</b><small>in the roadmap today</small></div><div class="tds"><b>${l.length || "-"}</b><small>tasks lined up</small></div><div class="tds"><b>1</b><small>plan per day</small></div></div>`;
}
const sjClass = s => ({ "Mathematics": "m", "Science": "s", "Social Science": "ss", "English": "e", "Hindi": "h" }[s] || "m");
A.tnext = () => {
  const f = getF(); if (f) { A.fexp(); return }
  const tp = planOf(today()); const t = tp && openTask(tp.tasks); if (!t) return tt("No task is open to start right now");
  A.tstart(t.id);
};
async function quotaNote() {
  const e = $("#pq"); if (!e) return;
  if (planOf(today())) { e.textContent = "Today's plan is locked in. A fresh one opens tomorrow, re-planned around what you finish today."; return }
  const r = await sb.rpc("quota");
  if (e && r.data && !r.data.error) e.textContent = r.data.planner_left > 0 ? "1 plan generation available today." : "You already generated today's plan."
}
A.obopen = () => PN.onboard();
function todayPreview(rm, td) { const d = rm.days[td]; if (!d || !d.tasks) return ""; const l = d.tasks.filter(t => t.type != "break"); return `<div class="card lockc"><div class="row between"><h3>Today's workload preview</h3><span class="tag">${l.length} tasks · ${hrs(l.reduce((a, t) => a + t.mins, 0))}h</span></div>${l.slice(0, 6).map(t => `<div class="pvt"><span class="mut sm">${t.mins} min</span><span>${esc(t.title)}</span></div>`).join("")}<p class="mut sm mt">This is a preview. Press Get today's plan to lock it in. You choose the clock time later in the day calendar.</p></div>` }
function previews(rm, td) { let h = ""; for (let i = 1; i <= 7; i++) { const d = E.add(td, i), x = rm.days[d]; if (!x || !x.tasks) continue; const l = x.tasks.filter(t => t.type != "break"); h += `<div class="card pvc" style="--i:${i}"><div class="pvh"><b>${fmtD(d)}</b><span class="tag ${x.type == "sunday" ? "c2" : x.type == "final" ? "c3" : ""}">${x.type == "sunday" ? "Buffer day" : x.type == "final" ? "Final revision" : "Day " + (E.diff(ps().setup.built || td, d) + 1)}</span>${I("lock", 15)}</div>${l.slice(0, 7).map(t => `<div class="pvt"><span class="mut sm">${t.mins} min</span><span>${esc(t.title)}</span><small class="tag">${PLAB[t.type] || ""}</small></div>`).join("")}${l.length > 7 ? `<p class="mut sm">+${l.length - 7} more</p>` : ""}<div class="pvs">${hrs(l.reduce((a, t) => a + t.mins, 0))}h planned</div></div>` } return h || '<p class="mut">The roadmap has no more days.</p>' }

/* ----- today's task cards ----- */
function resChips(t) {
  const r = t.res || {}, out = [];
  if (r.notes) out.push(`<a class="rchip" href="#/pdf/${r.notes.id}">${I("pen", 13)}Notes</a>`);
  if (r.video) out.push(`<button class="rchip" data-act="vplay" data-a="${r.video.id}">${I("play", 13)}${r.video.pl ? "Playlist" : "Video"}${r.video.est ? " (est.)" : ""}</button>`);
  if (r.pdf) out.push(`<a class="rchip" href="#/pdf/${r.pdf}">${I("file", 13)}Material</a>`);
  if (r.quiz_id) out.push(`<a class="rchip" href="#/quizzes/play~${r.quiz_id}">${I("quiz", 13)}Open quiz</a>`);
  if (r.mock_id) out.push(`<a class="rchip" href="#/mocks/play~${r.mock_id}">${I("clock", 13)}Open mock</a>`);
  if (r.smock) out.push(`<a class="rchip" href="#/mocks/play~${r.smock.id}">${I("clock", 13)}Open mock</a>`); else if (t.id.startsWith("smock:")) out.push(`<a class="rchip" href="#/t/mock~${encodeURIComponent(t.subject)}">${I("clock", 13)}AI mock</a>`);
  if (t.type == "fix") out.push(`<a class="rchip" href="#/analytics/fix">${I("bell", 13)}Open mistakes</a>`);
  if (t.chapter_id && t.type != "break") out.push(`<a class="rchip ai" href="#/t/notesgen~${t.chapter_id}">${I("spark", 13)}Study with AI</a>`);
  return out.join("");
}
const fmtH = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? h + "h" + (r ? " " + r + "m" : "") : r + "m" };
/* how long the playlist is (entered by the admin) and how many days it needs at this student's hours */
function playlistDays(mins) { const h = Math.max(1, +((ps().setup || {}).hours) || 3); return Math.max(1, Math.ceil(mins / (h * 60 * .55))) }
function playlistNote(t) {
  if (t.type != "theory" || t.done || !t.res || !t.res.video || !t.res.video.pl) return "";
  const v = D.vid.find(x => x.id == t.res.video.id), m = v && +v.mins;
  if (!m) return `<p class="mut sm plnote">${I("clock", 12)} Playlist length not set yet. The planner is using an estimate.</p>`;
  return `<p class="mut sm plnote">${I("clock", 12)} Playlist: ${fmtH(m)} in total. At your ${(ps().setup || {}).hours || 3}h a day that is about ${playlistDays(m)} day${playlistDays(m) > 1 ? "s" : ""}, shared with your other subjects.</p>`;
}
function vstyleToggle(t) {
  if (t.type != "theory" || t.done || !t.chapter_id) return ""; const ct = LN.content(t.chapter_id); if (!(ct.videos.some(v => v.pl) && ct.videos.some(v => !v.pl))) return "";
  const one = ct.videos.find(v => !v.pl), pl = ct.videos.find(v => v.pl), cur = (ps().setup.vpref || {})[t.chapter_id] || (t.res.video && t.res.video.pl ? "playlist" : "oneshot");
  const lab = (v, name) => name + (v && v.mins ? " · " + fmtH(v.mins) : "");
  return `<div class="seg vs"><button class="${cur == "oneshot" ? "on" : ""}" data-act="vpref" data-a="${t.chapter_id}:oneshot">${lab(one, "One shot")}</button><button class="${cur == "playlist" ? "on" : ""}" data-act="vpref" data-a="${t.chapter_id}:playlist">${lab(pl, "Playlist")}${pl && pl.mins ? " · ~" + playlistDays(pl.mins) + "d" : ""}</button></div>`;
}
/* clock position of a task in the day calendar: minutes since the planner day's midnight. 08:00 to 32:00 is the planner day,
   so a start before 08:00 means "after midnight, still part of this day" and is stored +24h. */
const DAY0 = 8 * 60, DAY1 = 32 * 60;
const normStart = m => { m = Math.round(Number(m)); if (!Number.isFinite(m)) return null; return m < DAY0 ? m + 1440 : m };
function calStartOf(t) {
  if (t.calendarStart != null && Number.isFinite(+t.calendarStart)) return normStart(t.calendarStart);
  const legacy = t.ostart != null && toMin(t.start) != null && toMin(t.start) !== toMin(t.ostart);
  return legacy ? normStart(toMin(t.start)) : null;
}
function taskHasCalendarTime(t) { return calStartOf(t) != null }
/* Order inside ONE chapter: lesson, mind map, PYQs, sample paper, quizzes (easy to hard), mock. A step opens only after the
   earlier steps of the same chapter in this plan are completed. Other chapters, revision and mistake fixing are never locked. */
const STEP = { theory: 1, mindmap: 2, pyq: 3, sample: 4, quiz: 5, mock: 8 };
const stepOf = t => t.type === "quiz" ? 5 + Math.max(0, ["easy", "moderate", "hard"].indexOf(t.level)) : STEP[t.type];
function waitingOn(t, tasks) {
  const mine = stepOf(t); if (!t.chapter_id || !mine) return null;
  return (tasks || []).find(k => k !== t && !k.done && k.chapter_id == t.chapter_id && stepOf(k) &&
    (stepOf(k) < mine || (t.baseId && k.baseId === t.baseId && k.part < t.part))) || null;
}
PN.waitingOn = waitingOn;
const openTask = tasks => tasks.find(k => k.type != "break" && !k.done && !k.dropped && !waitingOn(k, tasks));
function dayCard(p, d, live, tomorrow) {
  const visible = (p.tasks || []).filter(t => t.type !== "break");
  const s = E.dayStats(visible), act = getF(), dropLeft = Math.max(0, 2 - (PN.escUsed || 0));
  const waiting = live && visible.some(t => !t.done && !t.dropped && !taskHasCalendarTime(t));
  return `<div class="card dayc"><div class="row between"><h3>${d == today() ? "Today" : tomorrow ? "Tomorrow · " + fmtD(d) : fmtD(d)}</h3><div class="row gap"><span class="tag ${s.pct == 100 ? "f" : "p"}">${s.pct}% done · ${s.done}/${s.n}</span></div></div>${p.meta && p.meta.note ? `<p class="mut sm">${esc(p.meta.note)}</p>` : ""}<div class="prog"><i style="width:${s.pct}%"></i></div>
${waiting ? `<div class="cal-nudge"><div class="cal-nudge-copy"><b>Choose when you want to study</b><small>Your tasks have ideal durations, not fixed clock times. Add them to your calendar and place each one wherever it fits.</small></div><button class="btn sm" data-act="calopen">${I("calendar", 14)}Add to calendar</button></div>` : ""}
${visible.map((t, i) => `<div class="tsk ${sjClass(t.subject)}${t.done ? " d" : ""}${t.dropped ? " x" : ""}${act && act.id == t.id ? " act" : ""}" style="--i:${i}"><div class="tkt"><b>${t.mins}m</b><small>ideal time</small><span class="ico">${I(PIC[t.type] || "book", 16)}</span></div><div class="tkb2"><div class="tkh"><b>${esc(t.title)}</b><span class="tag">${PLAB[t.type] || ""}</span></div><div class="tkm"><span class="sjc ${sjClass(t.subject)}">${esc(t.subject || "")}</span><span class="mut sm">Ideal time · ${t.mins} min${t.orig && t.orig != t.mins ? " (planned " + t.orig + ")" : ""}</span>${t.deferred ? '<span class="tag c2">Carried over</span>' : ""}${taskHasCalendarTime(t) ? '<span class="tag f">In calendar</span>' : ""}</div>${t.why ? `<p class="mut sm">${esc(t.why)}</p>` : ""}${playlistNote(t)}${t.dropped ? `<p class="sm"><span class="tag c2">${t.excused ? "Emergency, no penalty" : "Moved for later"}</span></p>` : ""}<div class="rchips">${resChips(t)}</div>${vstyleToggle(t)}</div><div class="tka">${t.done ? `<span class="tag f">${I("check", 12)}Done</span>` : t.dropped ? "" : live && waitingOn(t, p.tasks) ? `<span class="tag">${I("lock", 12)}After ${PLAB[waitingOn(t, p.tasks).type]}</span>` : live ? `<button class="btn sec sm" data-act="calopen">${I("calendar", 13)}${taskHasCalendarTime(t) ? hm(calStartOf(t) % 1440) : "Calendar"}</button><button class="btn sm" data-act="tstart" data-a="${t.id}"${act ? " disabled" : ""}>${I("clock", 14)}Start</button>` : ""}</div></div>`).join("")}${live ? `<p class="mut sm mt">Ideal durations adapt to your recorded pace. Add a task to the calendar only when you want a clock slot. While the stopwatch runs, only that task's related materials are unlocked. You get ${dropLeft} free "later or emergency" unlock${dropLeft == 1 ? "" : "s"} left today.</p>` : ""}${tomorrow ? '<p class="mut sm mt">Tasks here are a preview. They unlock at 8:00 AM.</p>' : ""}</div>`;
}
function redrawToday() { if ($("#plr")) drawPlanner() }
/* between 04:00 and 08:00 the next day can be planned in advance (it opens at 08:00) */
function tomorrowCard() {
  if (!earlyWindow() || !ps().roadmap || !ps().roadmap.days) return "";
  const nd = nextDayKey(), np = planOf(nd);
  if (np) return `<div class="sh2"><h2>Tomorrow's plan</h2><span class="mut sm">${I("lock", 13)} It opens at 8:00 AM. Finish today's work first.</span></div>${dayCard(np, nd, false, true)}`;
  return `<div class="card nextc"><div class="row between"><span class="tag c1">Night-owl window</span><span class="mut sm">04:00 to 08:00</span></div><h3 class="mt">Plan tomorrow now</h3><p class="mut">Today's plan stays open until 8:00 AM, so you can keep working on it. Whatever is still unfinished at 8:00 AM is counted as missed and carried forward. You can already get tomorrow's plan.</p><button class="btn" data-act="gettomorrow">${I("spark", 16)}Get tomorrow's plan</button></div>`;
}
A.gettomorrow = () => { const p = planOf(today()); doGet((p && p.meta && p.meta.subjects) || TSUB || planSubs(), nextDayKey()) };

/* ----- setup form (first time and settings) ----- */
function formState() { const su = ps().setup || {}; return { target: target(), subjects: planSubs(), feel: su.feel || {}, prio: su.prio || {}, hours: su.hours, start: su.start || "16:00", vstyle: su.vstyle || (E.diff(today(), examStart()) > 60 ? "playlist" : "oneshot") } }
function setupForm(modalMode) {
  const f = formState(), subs = f.subjects; LN.refresh();
  const cov = s => { const cs = sub(s); return cs.length ? cs.reduce((a, c) => a + LN.st(c.id).frac, 0) / cs.length : 0 };
  const feel = s => f.feel[s] || E.suggestFeel(cov(s)), pri = s => f.prio[s] || "med";
  const inp = Object.assign(inputs({ hours: 0, fresh: !!(ps().setup || {}).built }), { subjects: subs, chapters: D.ch.filter(c => subs.includes(c.subject)) }); inp.chapters.forEach(c => { inp.st[c.id] = LN.st(c.id); inp.content[c.id] = LN.content(c.id); inp.ticks[c.id] = D.tk[c.id] || {} });
  const rec = E.recommend(inp), cur = Math.max(rec.min, f.hours || rec.rec), opts = []; for (let h = rec.min; h <= 12; h += .5) opts.push(h);
  PN._rec = rec;
  return `<h3>${modalMode ? "Plan settings" : "Build your roadmap"}</h3>
<div class="sfs"><div class="sfb"><h4>1. Hours per day</h4><p class="mut sm">Suggested from what you have already finished and how long is left.</p><div class="hrr"><div class="hrb rec"><b>${rec.rec}h</b><small>Suggested</small></div><div class="hrb"><b>${rec.min}h</b><small>Minimum</small></div></div><select class="in" id="sf-hours" data-act="sfhrs">${opts.map(h => `<option value="${h}"${h == cur ? " selected" : ""}>${h} hours${h == rec.rec ? " (suggested)" : ""}</option>`).join("")}</select><p class="note" id="sf-note"></p>${rec.tooClose ? '<p class="note">The exam is very close, so even the minimum is heavy. We will focus on what scores most.</p>' : ""}</div>
<div class="sfb wide"><h4>2. How do you feel about each subject?</h4><p class="mut sm">Suggested from your progress. Change it if you disagree. Priority decides which subject's work is never pushed to tomorrow.</p>${subs.map(s => `<div class="fsr" data-s="${s}"><div class="fsn"><b>${s}</b><div class="prog"><i style="width:${Math.round(cov(s) * 100)}%"></i></div><small class="mut">${Math.round(cov(s) * 100)}% done</small></div><div class="seg">${["weak", "okay", "strong"].map(k => `<button class="${feel(s) == k ? "on" : ""}" data-act="sfpick" data-a="feel:${s}:${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div><div class="seg">${[["high", "High"], ["med", "Medium"], ["low", "Low"]].map(k => `<button class="${pri(s) == k[0] ? "on" : ""}" data-act="sfpick" data-a="prio:${s}:${k[0]}">${k[1]}</button>`).join("")}</div></div>`).join("")}</div>
<div class="sfb"><h4>3. Subjects to plan</h4><div class="chips">${PLAN_SUBJECTS.map(s => `<label class="pill chk"><input type="checkbox" class="sfsub" value="${s}"${subs.includes(s) ? " checked" : ""}>${s}</label>`).join("")}</div></div>
<div class="sfb"><h4>4. Video style</h4><p class="mut sm">Playlists are deeper but take many hours. One shots save time. You can switch any lesson later and the roadmap re-plans.</p><div class="seg"><button class="${f.vstyle == "playlist" ? "on" : ""}" data-act="sfpick" data-a="vstyle::playlist">Playlist</button><button class="${f.vstyle == "oneshot" ? "on" : ""}" data-act="sfpick" data-a="vstyle::oneshot">One shot</button></div></div></div>
<button class="btn lg mt" data-act="sfbuild">${I("spark", 16)}${modalMode ? "Save and start a new plan" : "Build my roadmap"}</button>`;
}
let SFS = null;
function bindSetup() { SFS = formState(); A.sfhrs(); }
A.sfhrs = () => { const el = $("#sf-hours"), n = $("#sf-note"); if (!el || !n || !PN._rec) return; const h = +el.value, r = PN._rec; n.textContent = h < r.rec ? "This is a slow pace to start. But if you are comfortable with this many hours, something is better than nothing." : "Good pace. The roadmap fits comfortably." ; n.hidden = false };
A.sfpick = (a, el) => { const x = a.split(":"); SFS = SFS || formState(); if (x[0] == "vstyle") SFS.vstyle = x[2]; else if (x[0] == "target") SFS.target = x[2]; else SFS[x[0]][x[1]] = x[2]; $$("button", el.parentElement).forEach(b => b.classList.toggle("on", b === el)) };
A.psettings = () => { SFS = formState(); modal(`<div class="card setupc nb">${setupForm(true)}</div>`); A.sfhrs() };
A.sfbuild = async () => {
  SFS = SFS || formState();
  const again = !!(ps().setup || {}).built, btn = $('[data-act="sfbuild"]');
  if (again && btn && !btn.dataset.sure) { btn.dataset.sure = "1"; btn.textContent = "Tap again to start a new plan"; return tt("Your old plan, carried tasks and plan history will be cleared."); }
  const subs = $$(".sfsub").filter(x => x.checked).map(x => x.value); if (!subs.length) return tt("Pick at least one subject");
  const su = ps().setup || (ps().setup = {}); LN.refresh();
  const feel = {}, prio = {}; subs.forEach(s => { const cs = sub(s), cov = cs.length ? cs.reduce((a, c) => a + LN.st(c.id).frac, 0) / cs.length : 0; feel[s] = SFS.feel[s] || E.suggestFeel(cov); prio[s] = SFS.prio[s] || "med" });
  const previous = JSON.parse(JSON.stringify(su));
  Object.assign(su, { target: SFS.target || "boards", subjects: subs, feel, prio, hours: +$("#sf-hours").value, vstyle: SFS.vstyle || "playlist" });
  const b = $('[data-act="sfbuild"]'); if (b) { b.disabled = true; b.textContent = "Planning..."; }
  try {
    const first = !again; TSUB = null;
    const res = await rebuild({ fresh: !first });
    closeModal(); tt(first ? "Roadmap ready and saved" : "New plan ready. Get today's plan to start."); drawPlanner(); if (first) setTimeout(() => A.showdates(), 600);
    if (res.unplaced) tt("Some work will not fit. More hours would help.");
  } catch (err) {
    ps().setup = previous;
    tt("Your roadmap was not saved: " + (err && err.message ? err.message : String(err)));
    if (b) { b.disabled = false; delete b.dataset.sure; b.textContent = again ? "Save and start a new plan" : "Build my roadmap"; }
  }
};
A.showdates = () => { const ex = exams(), subs = planSubs(); modal(`<h2 class="mh">Your exam dates</h2><p class="mut sm">${confirmed() ? "Official CBSE date sheet." : "Tentative until CBSE publishes the date sheet. They update automatically."}</p>${subs.map(s => `<div class="exr"><span>${s}</span><b>${fmtD(ex[s] || examStart())}</b><small class="mut">${E.diff(today(), ex[s] || examStart())} days left</small></div>`).join("")}`) };

/* ----- get today's plan ----- */
A.gettoday = async () => {
  if (askConsistency()) return;
  const su = ps().setup, subs = $$(".tsub").length ? $$(".tsub").filter(x => x.checked).map(x => x.value) : (TSUB || planSubs()); if (!subs.length) return tt("Pick at least one subject for today");
  TSUB = subs; const need = subs.length * 40; /* the scheduler gives every chosen subject a fair ~40 minute slice */
  if ((su.hours || 3) * 60 < need) { const h = Math.ceil(need / 30) / 2; return modal(`<h2 class="mh">Hours are too low for ${subs.length} subjects</h2><p class="mut">${subs.length} subjects need at least ${h} hours for a fair slice each. You chose ${su.hours}. What should we do?</p><div class="stack"><button class="btn" data-act="hrsup" data-a="${h}">Increase to ${h} hours today</button><button class="btn sec" data-act="hrsshift">Keep ${su.hours} hours and shift the rest to tomorrow or Sunday</button></div><p class="mut sm">Higher priority subjects always stay today. Lower ones move.</p>`) }
  doGet(subs);
};
A.hrsup = a => { closeModal(); doGet(TSUB, undefined, +a) }; A.hrsshift = () => { closeModal(); doGet(TSUB) };
const PLAN_ERR = { day_not_open: "That planner day is not open yet. The next plan can be prepared between 4:00 and 8:00 AM.", bad_tasks: "The plan looked invalid, so it was not saved. Please try again.", bad_task: "The plan looked invalid, so it was not saved. Please try again.", login: "Please sign in again." };
/* One canonical plan per planner day. plan_create is insert-only on the server (primary key user+day) and records the daily use in the
   same transaction, so refreshes, retries, double clicks and a second tab can never create a second plan or duplicate tasks. */
async function doGet(subs, day, hours) {
  day = day || today(); const early = day !== today();
  if (PN._getting) return; PN._getting = true;
  const b = $(early ? "[data-act=gettomorrow]" : "#gtd"), oldLabel = b ? b.innerHTML : "";
  if (b) { b.disabled = true; b.textContent = "Re-checking your roadmap..."; }
  try {
    await loadPlans(); if (PN.loadError) throw new Error(PN.loadError);
    if (planOf(day)) { drawPlanner(); tt(early ? "Tomorrow's plan is already made" : "You already have today's plan"); return; }
    /* the planner reschedules by itself here: missed tasks, new quiz mistakes, pace changes and finished work are all re-read */
    const res = await rebuild({ todaySubjects: subs, day, hours, once: hours != null }), d = res.days[day];
    if (!d || !d.tasks || !d.tasks.some(t => t.type != "break")) throw new Error("Nothing is planned for that day. Check your roadmap or exam date.");
    const meta = { type: d.type, subjects: subs, hours: res.hours, generated: new Date().toISOString(), roadmapVersion: (ps().roadmap || {}).version || 1, note: d.type == "sunday" ? "Sunday: carried work first, then mocks, then revision. You chose what to do today." : d.type == "final" ? "Final days: revision and mocks only." : "" };
    if (d.type == "sunday") { sundayPick(day, d, meta, early); return; }
    const made = await sb.rpc("plan_create", { p_day: day, p_tasks: d.tasks, p_meta: meta });
    if (made.error) throw new Error(made.error.message);
    if (made.data && made.data.error) throw new Error(PLAN_ERR[made.data.error] || "The plan could not be saved.");
    await loadPlans(); if (PN.loadError) throw new Error(PN.loadError);
    await CH.who(); drawPlanner();
    tt(made.data && made.data.created === false ? "This plan was already saved (another tab or device)" : early ? "Tomorrow's plan is saved. It opens at 8:00 AM" : "Today's plan is saved");
    if (!early && made.data && made.data.created !== false) setTimeout(() => { if (planOf(today())) calendarPrompt(); }, 250);
  } catch (err) { tt("Could not prepare the plan: " + (err && err.message ? err.message : String(err))); await loadPlans(); drawPlanner(); }
  finally { PN._getting = false; const fresh = $(early ? "[data-act=gettomorrow]" : "#gtd"); if (fresh && !planOf(day)) { fresh.disabled = false; fresh.innerHTML = oldLabel || `${I("spark", 16)}Get plan`; } }
}
/* ---------- Sunday: the student ticks what they will do today; the rest moves to the next days ---------- */
function sundayKind(t) { return String(t.id || "").startsWith("smock:") ? "Full mock" : t.type == "mock" ? "Chapter mock" : t.type == "fix" ? "Fix mistakes" : t.type == "revise" ? "Revision" : (PLAB[t.type] || "Task"); }
function sundayPick(day, d, meta, early) {
  const list = (d.tasks || []).filter(t => t.type != "break");
  PN.sun = { day, early, meta, list, saving: false };
  const rows = list.map((t, i) => `<label style="display:flex;gap:10px;align-items:flex-start;padding:10px 12px;margin:6px 0;border:1px solid rgba(128,128,128,.3);border-radius:12px;cursor:pointer"><input type="checkbox" class="suntk" data-act="suntick" data-i="${i}" checked style="margin-top:4px"><span><b>${esc(t.title)}</b><br><small class="mut">${esc(t.subject || "")} · ${t.mins} min · ${sundayKind(t)}${t.deferred ? " · carried from earlier" : ""}</small></span></label>`).join("");
  modal(`<h2 class="mh">Your Sunday plan</h2><p class="mut sm">Sunday is your long day, so there is more here than on a weekday: carried work first, then mocks (a chapter mock only after you finish that chapter's theory and practice, a full mock only after the whole subject), then revision. Tick what you will do today. Anything you untick moves to your next days, and you lose no points for it.</p><div class="row gap mb"><button class="btn sec sm" data-act="sunall" data-a="1">Tick all</button><button class="btn sec sm" data-act="sunall" data-a="0">Untick all</button></div><div style="max-height:52vh;overflow:auto">${rows}</div><div class="row between mt"><span class="mut sm" id="sunsum"></span><button class="btn" id="sunsave" data-act="sunsave">Save my Sunday plan</button></div>`);
  sunSum();
}
function sunSum() {
  const S = PN.sun, e = $("#sunsum"); if (!S || !e) return;
  const on = [...document.querySelectorAll("#modal .suntk")].filter(b => b.checked), mins = on.reduce((a, b) => a + ((S.list[+b.dataset.i] || {}).mins || 0), 0);
  e.textContent = on.length + " of " + S.list.length + " ticked · " + Math.floor(mins / 60) + "h " + (mins % 60) + "m";
}
A.suntick = () => sunSum();
A.sunall = a => { document.querySelectorAll("#modal .suntk").forEach(b => { b.checked = a == "1" }); sunSum(); };
A.sunsave = async () => {
  const S = PN.sun; if (!S || S.saving) return;
  const keep = new Set([...document.querySelectorAll("#modal .suntk")].filter(b => b.checked).map(b => +b.dataset.i));
  if (!keep.size) return tt("Tick at least one task for Sunday, or close this and come back later.");
  S.saving = true; const btn = $("#sunsave"); if (btn) { btn.disabled = true; btn.textContent = "Saving..."; }
  const chosen = S.list.filter((t, i) => keep.has(i)), carried = S.list.filter((t, i) => !keep.has(i));
  const meta = Object.assign({}, S.meta, { carry: carried.map(t => t.baseId || t.id), offered: S.list.length, picked: chosen.length });
  try {
    await loadPlans(); if (PN.loadError) throw new Error(PN.loadError);
    if (planOf(S.day)) { closeModal(); drawPlanner(); tt("You already have this plan"); return; }
    const made = await sb.rpc("plan_create", { p_day: S.day, p_tasks: chosen, p_meta: meta });
    if (made.error) throw new Error(made.error.message);
    if (made.data && made.data.error) throw new Error(PLAN_ERR[made.data.error] || "The plan could not be saved.");
    await loadPlans(); if (PN.loadError) throw new Error(PN.loadError);
    if (!S.early) { try { await rebuild({}); } catch (e2) { /* the roadmap preview refreshes on the next plan */ } }
    await CH.who(); closeModal(); drawPlanner();
    tt(carried.length ? "Sunday plan saved. " + carried.length + " task" + (carried.length == 1 ? "" : "s") + " moved to your next days." : "Sunday plan saved.");
    if (!S.early && made.data && made.data.created !== false) setTimeout(() => { if (planOf(today())) calendarPrompt(); }, 250);
  } catch (err) { S.saving = false; if (btn) { btn.disabled = false; btn.textContent = "Save my Sunday plan"; } tt("Could not save the plan: " + (err && err.message ? err.message : String(err))); }
};
A.vpref = async a => { const x = a.split(":"); const su = ps().setup, old = JSON.parse(JSON.stringify(su.vpref || {})); su.vpref = Object.assign({}, old, { [x[0]]: x[1] }); try { await rebuild({ unlockToday: true }); const tp = planOf(today()), nd = ps().roadmap.days[today()]; if (tp && nd) { const keep = tp.tasks.filter(t => t.done || t.dropped); const fresh = nd.tasks.map(n => { const o = tp.tasks.find(k => k.id == n.id); return o && o.calendarStart != null ? Object.assign({}, n, { calendarStart: o.calendarStart }) : n }); const merged = keep.concat(fresh.filter(t => !keep.some(k => k.id == t.id))); merged.sort((a, b) => (a.at || 0) - (b.at || 0)); if (!(await savePlan(today(), merged, tp.meta))) throw new Error("Today's updated plan could not be saved."); } drawPlanner(); tt(x[1] == "oneshot" ? "One shot chosen. Your roadmap is saved again." : "Playlist chosen. Your roadmap is saved again."); } catch (err) { su.vpref = old; tt("Could not update the roadmap: " + err.message); } };

function calendarPrompt() {
  modal(`<div class="cal-prompt"><span class="tag c0">Today's plan is ready</span><h2 class="mh mt">Add your tasks and to-dos to the calendar</h2><p class="mut">Give each task a start time. The end time is filled in from its ideal duration, and you get a reminder when it is time. Add your own to-dos too.</p><div class="row gap mt"><button class="btn" data-act="calpromptgo">${I("calendar", 16)}Open calendar</button><button class="btn sec" data-act="mclose">Maybe later</button></div></div>`);
}
A.calpromptgo = () => { closeModal(); A.calopen(); };
/* ================= focus stopwatch ================= */
/* Focus state lives in the database (focus_sessions). The browser keeps only a small hint so the route lock works instantly after a reload;
   the server's start time is the only clock that counts, so refreshing, closing the tab or editing local storage changes nothing. */
const FK = "ch_focus_hint";
let FS = null;
const getF = () => FS;
const hint = () => { try { return JSON.parse(localStorage.getItem(FK)) } catch (e) { return null } };
const setF = f => { FS = f; try { f ? localStorage.setItem(FK, JSON.stringify({ day: f.day, id: f.id, cid: f.cid, subject: f.subject, res: f.res, type: f.type })) : localStorage.removeItem(FK) } catch (e) { } };
const fromSession = (se, prev) => ({ id: se.task_id, day: se.day, title: se.title || "Study task", mins: se.mins, start: Date.parse(se.started_at), ext: se.ext || 0, res: se.res || {}, cid: se.chapter_id, subject: se.subject, type: se.task_type, mini: !!(prev && prev.id == se.task_id && prev.mini) });
const FERR = { locked: "Finish this chapter's theory first: tick the Notes or the video as done. Then practice and tests unlock.", not_today: "Only today's plan can be started. Future days are a read-only preview.", other_running: "Another task is already running.", already_done: "That task is already finished.", dropped: "That task was moved to later.", no_task: "That task is not in today's plan.", login: "Please sign in again." };
PN.focusSync = async function () {
  try {
    const r = await sb.rpc("focus_state"); if (r.error || !r.data || r.data.error) return;
    if (r.data.server_now) PN.skew = Date.parse(r.data.server_now) - Date.now();
    PN.escUsed = r.data.escapes_used || 0;
    setF(r.data.session ? fromSession(r.data.session, getF()) : null); PN.focusUI();
  } catch (e) { }
};
function allowedRoutes(f) {
  const a = ["planner"], r = f.res || {}; if (r.pdf) a.push("pdf/" + r.pdf); if (r.notes) a.push("pdf/" + r.notes.id); if (r.quiz_id) a.push("quizzes/play~" + r.quiz_id); if (r.mock_id) a.push("mocks/play~" + r.mock_id); if (r.smock) a.push("mocks/play~" + r.smock.id);
  if (f.cid) { vis().filter(p => p.chapter_id == f.cid).forEach(p => a.push("pdf/" + p.id)); ["notesgen", "flashcards", "mindmap", "explain", "summary", "doubt", "quiz", "mathsheet", "scisheet"].forEach(k => a.push("t/" + k + "~" + f.cid)) }
  if (f.subject) { a.push("t/mock~" + f.subject); ["notesgen", "flashcards", "mindmap", "explain", "summary", "doubt", "quiz", "mathsheet", "scisheet"].forEach(k => a.push("t/" + k + "~" + f.subject)); ["notesgen", "flashcards", "mindmap", "explain", "summary", "doubt", "quiz", "mock", "mathsheet", "scisheet"].forEach(k => a.push("t/" + k)) }
  return a;
}
CH.lock = h => {
  const f = getF() || hint(); if (!f) return false; if (f.day != today()) { setF(null); return false }
  const r = decodeURIComponent((h || "").replace(/^#\//, "")); if (allowedRoutes(f).includes(r)) return false;
  tt("Focus mode is on. Finish the timer, or use I'll do it later / Emergency."); if (location.hash != "#/planner") location.replace("#/planner"); else return false; return true;
};
const elapsed = f => Math.max(0, Math.floor((nowMs() - f.start) / 1000));
A.tstart = async id => {
  if (getF()) return tt("Another task is running");
  const list = (planOf(today()) || {}).tasks || [], want = list.find(k => k.id == id), first = want && waitingOn(want, list);
  if (first) return tt("Finish this first: " + first.title);
  const r = await sb.rpc("focus_start", { p_day: today(), p_task: id }), d = r.data;
  if (r.error || !d) return tt("Could not start the task. Check your connection and try again.");
  if (d.error) { if (d.error == "other_running") await PN.focusSync(); return tt(FERR[d.error] || "Could not start this task."); }
  if (d.server_now) PN.skew = Date.parse(d.server_now) - Date.now();
  setF(fromSession(d.session)); PN.focusUI(); tt("Stopwatch started. Related materials only until it ends.");
};
let FT = null;
PN.focusUI = function () {
  let el = $("#focus"); const f = getF();
  if (!f || f.day != today()) { if (el) el.remove(); document.body.classList.remove("focusing"); clearInterval(FT); return }
  document.body.classList.add("focusing");
  if (!el) { el = document.createElement("div"); el.id = "focus"; document.body.appendChild(el) }
  el.className = "focus" + (f.mini ? " mini" : ""); drawFocus(el, f);
  clearInterval(FT); FT = setInterval(() => tickFocus(), 1000); tickFocus();
};
function drawFocus(el, f) {
  const r = f.res || {}, links = [];
  if (r.notes) links.push(`<a class="rchip lg" href="#/pdf/${r.notes.id}" data-act="fmini">${I("pen", 15)}Notes</a>`);
  if (r.video) links.push(`<button class="rchip lg" data-act="vplay" data-a="${r.video.id}">${I("play", 15)}Video</button>`);
  if (r.pdf) links.push(`<a class="rchip lg" href="#/pdf/${r.pdf}" data-act="fmini">${I("file", 15)}Material</a>`);
  if (r.quiz_id) links.push(`<a class="rchip lg" href="#/quizzes/play~${r.quiz_id}" data-act="fmini">${I("quiz", 15)}Quiz</a>`);
  if (r.mock_id) links.push(`<a class="rchip lg" href="#/mocks/play~${r.mock_id}" data-act="fmini">${I("clock", 15)}Mock</a>`);
  if (r.smock) links.push(`<a class="rchip lg" href="#/mocks/play~${r.smock.id}" data-act="fmini">${I("clock", 15)}Mock</a>`); else if (f.id.startsWith("smock:")) links.push(`<a class="rchip lg" href="#/t/mock~${encodeURIComponent(f.subject)}" data-act="fmini">${I("clock", 15)}AI mock</a>`);
  if (f.cid) { links.push(`<a class="rchip lg ai" href="#/t/notesgen~${f.cid}" data-act="fmini">${I("spark", 15)}Notes AI</a>`, `<a class="rchip lg ai" href="#/t/flashcards~${f.cid}" data-act="fmini">Flashcards</a>`, `<a class="rchip lg ai" href="#/t/explain~${f.cid}" data-act="fmini">Explain</a>`) }
  const dropLeft = Math.max(0, 2 - (PN.escUsed || 0));
  el.innerHTML = f.mini ? `<div class="fpill"><span>${I("clock", 15)}<b id="fmt">--:--</b></span><span class="fpt">${esc(f.title)}</span><button class="btn sm" data-act="fexp">Timer</button></div>` :
    `<div class="fbox"><span class="tag c0">Focus mode</span><h2>${esc(f.title)}</h2><div class="fring"><svg viewBox="0 0 200 200"><circle class="rb" cx="100" cy="100" r="88"/><circle class="rf" id="fr" cx="100" cy="100" r="88" style="stroke-dasharray:553;stroke-dashoffset:0"/></svg><div class="frn"><b id="fmt">--:--</b><span id="fsub">remaining</span></div></div>
<p class="mut">Only this task's materials are open. Everything else is locked until the timer ends.</p><div class="rchips c">${links.join("") || '<span class="mut sm">Just study. No materials are linked to this task.</span>'}</div>
<div class="fbtn fbtn2"><button class="btn" id="ffin" data-act="ffin" disabled>${I("check", 14)}I finished early</button><button class="btn sec" data-act="fext">${I("clock", 14)}Need 15 more minutes</button></div><p class="mut sm" id="ffm"></p>
<div class="fbtn"><button class="btn sec" data-act="funlock" data-a="later">I'll do it later</button><button class="btn sec" data-act="funlock" data-a="emergency">${I("bell", 14)}Emergency</button></div><p class="mut sm" id="fmsg">${dropLeft > 0 ? dropLeft + " free unlock" + (dropLeft > 1 ? "s" : "") + " left today." : "No free unlocks left today. The timer must finish, or ask admin to approve."}</p></div>`;
}
function tickFocus() {
  const f = getF(); if (!f) return; const total = f.mins * 60, left = Math.max(0, total - elapsed(f)), t = $("#fmt");
  if (t) t.textContent = pad(Math.floor(left / 60)) + ":" + pad(left % 60);
  const r = $("#fr"); if (r) r.style.strokeDashoffset = 553 * (1 - left / total);
  const fb = $("#ffin"), fm = $("#ffm");
  if (fb) { const need = E.minEarlySecs(f.mins), wait = Math.max(0, need - elapsed(f)); fb.disabled = wait > 0; if (fm) fm.textContent = wait > 0 ? "Finish-early unlocks after " + pad(Math.floor(wait / 60)) + ":" + pad(wait % 60) + " of real study. " + ((f.ext | 0) < 2 ? "Need longer? Add 15 minutes." : "") : "You can finish early now. Your real time is saved and used to tune your plan." + (f.ext ? " (+" + f.ext * 15 + " min added)" : "") }
  if (left <= 0 && !f.fin && !(f.retryAt > Date.now())) { f.fin = true; finishTask(f) }
}
A.fmini = (a, el) => { const f = getF(); if (f) { f.mini = true; setF(f); PN.focusUI() } const h = el && el.getAttribute("href"); if (h) location.hash = h };
A.ffin = () => { const f = getF(); if (!f) return; if (elapsed(f) < E.minEarlySecs(f.mins)) return tt("Study a little longer. Finish-early unlocks after at least 60% of the task time."); f.fin = true; finishTask(f, "early") };
A.fext = async () => {
  const f = getF(); if (!f) return; if ((f.ext | 0) >= 2) return tt("You already added 30 extra minutes. Finish this task, or use the later / emergency buttons.");
  const r = await sb.rpc("focus_extend"), d = r.data; if (r.error || !d || d.error) return tt(d && d.error == "max_extensions" ? "You already added 30 extra minutes." : "Could not add time. Try again.");
  const cur = getF(); if (cur) { cur.mins = d.session.mins; cur.ext = d.session.ext; cur.fin = false; setF(cur); } PN.focusUI(); tt("15 minutes added. Your calendar block grows too, and the planner will remember it.");
  /* the calendar block follows the real time */
  loadPlans().then(() => { const p = planOf(f.day), t = p && p.tasks.find(k => k.id == f.id); if (t) { if (t.orig == null) t.orig = t.mins; t.mins = d.session.mins; savePlan(f.day, p.tasks, p.meta) } });
};
A.fexp = () => { const f = getF(); if (f) { f.mini = false; setF(f); location.hash = "#/planner"; PN.focusUI() } };
async function finishTask(f, how) {
  /* the server checks its own clock (and the 60% rule for early finishes) and writes the verified completion that points and snapshots use */
  const v = await sb.rpc("task_complete", { p_day: f.day, p_task: f.id, p_how: how || (f.ext ? "ext" : "timer") }), vd = v.data, cur0 = getF();
  if (v.error || !vd || (vd.error && vd.error !== "too_early")) {
    if (cur0) { cur0.fin = false; cur0.retryAt = Date.now() + 8000; setF(cur0); }
    if (vd && vd.error == "no_session") { tt("This timer was already closed. Refreshing your task..."); PN.focusSync(); } else tt("Could not save your completion yet. Retrying shortly.");
    return;
  }
  if (vd.error === "too_early") { if (cur0) { cur0.fin = false; cur0.retryAt = Date.now() + 2000; setF(cur0); } return; }
  const real = vd.real_secs;
  await loadPlans(); const p = planOf(f.day), t = p && p.tasks.find(k => k.id == f.id); setF(null); PN.focusUI();
  if (t) {
    const wasDone = t.done; t.done = true; t.spent = real; t.real = real; t.how = how || (f.ext ? "ext" : "timer"); t.ext = f.ext || 0;
    if (t.orig == null) t.orig = t.mins;
    if (how == "early") t.mins = Math.max(1, Math.round(real / 60)); else if (f.mins) t.mins = f.mins; /* calendar block shrinks or grows to what really happened */
    if (!(await savePlan(f.day, p.tasks, p.meta))) { t.done = wasDone; return; }
    await syncTicks(t);
    /* if tomorrow's plan was made early and carries this same task, remove the duplicate */
    const np = planOf(E.add(f.day, 1)); if (np && (np.tasks || []).some(k => !k.done && k.id === t.id)) await savePlan(np.day, np.tasks.filter(k => k.done || k.id !== t.id), np.meta);
    const base = (t.base || t.mins) * 60, ratio = real / base;
    tt(how == "early" ? "Finished early. Nice, your pace is noted." : f.ext ? "Done. The extra time is noted, and your next plans will allow for it." : "Time is up. Task complete!");
    await dayCheck();
    /* a clearly different pace re-shapes the rest of the roadmap right away (today's saved plan stays locked) */
    if (ratio > 1.25 || ratio < .8) { try { await rebuild({}) } catch (e) { } }
  }
  if ($("#plr")) redrawToday();
}
async function syncTicks(t) {
  if (!t.chapter_id) return; const k = [], r = t.res || {};
  if (t.type == "theory" && (t.baseId ? t.final !== false : (!t.parts || t.part == t.parts))) {
    if (r.notes) k.push("notes");
    if (r.video) k.push("video");
    if (!r.notes && !r.video) k.push("theory_external_done");
  } else if (t.type == "mindmap") k.push("mindmap");
  else if (t.type == "pyq") k.push("pyq");
  else if (t.type == "sample" && (t.baseId ? t.final !== false : (!t.parts || t.part == t.parts))) k.push("sample");
  if (k.length) await LN.setTicks(t.chapter_id, k, true);
}
async function dayCheck() {
  const p = planOf(today()); if (!p) return; const s = E.dayStats(p.tasks);
  if (s.n && s.done == s.n) { const r = await sb.rpc("lb_plan_done"); if (r.data && r.data.pts > 0) { tt("Whole plan finished! +" + r.data.pts + " points"); CH.confetti && CH.confetti() } }
  await CH.who();
}
A.funlock = async kind => {
  const f = getF(); if (!f) return; const m = $("#fmsg"), r = await sb.rpc("request_unlock", { p_task: f.id, p_kind: kind }), d = r.data;
  if (r.error || !d || d.error) { if (d && d.error == "no_session") { await PN.focusSync(); return tt("This timer is no longer running.") } return tt("Could not unlock right now. Try again"); }
  if (d.left != null) PN.escUsed = 2 - d.left;
  if (d.status == "approved" || d.status == "auto") return dropTask(f, kind);
  if (m) m.innerHTML = "Both free unlocks are used up for today. <b>Waiting for admin approval.</b> The timer keeps running."; pollUnlock(f, kind);
};
let UP = null;
function pollUnlock(f, kind) {
  clearInterval(UP);
  UP = setInterval(async () => {
    const cur = getF(); if (!cur || cur.id != f.id) { clearInterval(UP); return }
    const r = await sb.from("unlocks").select("status").eq("user_id", D.user.id).eq("day", f.day).eq("task_id", f.id).order("id", { ascending: false }).limit(1), s0 = r.data && r.data[0] && r.data[0].status;
    if (s0 == "approved") { clearInterval(UP); const c = await sb.rpc("unlock_consume", { p_task: f.id }); if (c.data && c.data.ok) dropTask(cur, kind); }
    else if (s0 == "denied") { clearInterval(UP); const m = $("#fmsg"); if (m) m.textContent = "Admin did not approve. Please finish the timer." }
  }, 15000);
}
async function dropTask(f, kind) {
  await loadPlans(); const p = planOf(f.day), t = p && p.tasks.find(k => k.id == f.id); const spentSecs = Math.min(f.mins * 60, elapsed(f)); setF(null); PN.focusUI();
  if (t) { const prev = { dropped: t.dropped, excused: t.excused, spent: t.spent }; t.dropped = true; t.excused = kind == "emergency"; t.spent = spentSecs; if (!(await savePlan(f.day, p.tasks, p.meta))) { Object.assign(t, prev); return; } try { await rebuild({}) } catch (e) { } }
  tt(kind == "emergency" ? "Unlocked. No penalty, and the task is rescheduled." : "Unlocked. The task is moved and your roadmap re-planned."); if (location.hash != "#/planner") location.hash = "#/planner"; else if ($("#plr")) { drawPlanner() }
}
/* quiz and mock attempts complete the matching task by themselves */
CH.afterAttempt = async function (r, kind, meta) {
  await loadPlans(); const p = planOf(today()); if (!p) return; const lv = String(r.level || "").toLowerCase();
  const task = p.tasks.find(t => {
    if (t.done || t.dropped) return false;
    if (kind == "quiz" && t.type == "quiz") return t.res && t.res.quiz_id != null ? t.res.quiz_id == meta.id : (t.chapter_id == r.chapter_id && t.level == lv);
    if (kind == "mock" && t.type == "mock") {
      if (t.res && t.res.mock_id != null) return t.res.mock_id == meta.id;
      if (t.res && t.res.smock && t.res.smock.id != null) return t.res.smock.id == meta.id;
      return t.chapter_id && t.chapter_id == r.chapter_id;
    }
    return false;
  });
  if (task) {
    const v = await sb.rpc("task_complete", { p_day: today(), p_task: task.id, p_how: "attempt", p_attempt: r.attempt_id || null }); /* the server checks the real attempt */
    if (v.error || !v.data || v.data.error) return;
    const prev = { done: task.done, spent: task.spent }; task.done = true; task.spent = (v.data.real_secs || task.mins * 60); if (!(await savePlan(today(), p.tasks, p.meta))) { Object.assign(task, prev); return; } tt("Planner task completed"); const f = getF(); if (f && f.id == task.id) { setF(null); PN.focusUI() } await dayCheck() }
};
CH.afterAi = async function (slug, cid) { if (!cid) return; const r = await sb.rpc("lb_ai_tool", { p_tool: slug, p_chapter: +cid }); if (r.data && r.data.pts > 0) { tt("+" + r.data.pts + " points for using " + slug + " on today's chapter"); CH.who() } };

/* ================= daily check-in and settlement ================= */
CH.daily = async function (force = false) {
  try {
    await PN.syncClock(); await PN.focusSync(); scheduleDailyRollover();
    const k = "ch_daily_" + today(); if (!force && localStorage.getItem(k)) return;
    const s = await sb.rpc("lb_settle"), c = await sb.rpc("lb_checkin"); /* lb_settle also freezes every finished planner day */
    if (!s.error && !c.error) localStorage.setItem(k, "1");
    await CH.who();
    if (c.data && c.data.pts > 0) tt("+" + c.data.pts + " point for today's check-in");
    if (s.data && s.data.pts < 0) setTimeout(() => tt(s.data.pts + " points for tasks missed earlier"), 3000);
  } catch (e) { }
};
let DAILY_ROLLOVER = null, PREP_TIMER = null;
/* The day changes at 08:00 IST and the 04:00 prep window opens the "plan tomorrow" card. Both timers run on the server-aligned clock, and the
   database re-checks every write, so a stale tab can never act on a closed day. */
function scheduleDailyRollover() {
  clearTimeout(DAILY_ROLLOVER); clearTimeout(PREP_TIMER);
  const ph = PN.phase();
  DAILY_ROLLOVER = setTimeout(async () => { DAILY_ROLLOVER = null; await PN.syncClock(); TSUB = null; await CH.daily(true); await loadPlans(); if ($("#plr")) drawPlanner(); }, Math.max(1000, ph.msToRollover + 1500));
  if (!ph.prepOpen && ph.prepOpensAt > nowMs()) PREP_TIMER = setTimeout(() => { if ($("#plr")) drawPlanner(); }, ph.prepOpensAt - nowMs() + 500);
}

/* ================= day calendar (full screen): ideal durations, student-chosen clock times =================
   The planner day runs 08:00 to 08:00 (08:00 next morning). A start before 08:00 means "after midnight, still this day". */
const CAL = { day: null, scrolled: false, tab: "tasks" }, RH = 44, SNAP = 5;
const hm = m => pad(Math.floor(m / 60) % 24) + ":" + pad(m % 60);
const toMin = x => { const m = /^(\d{1,2}):(\d{2})/.exec(x || ""); return m ? +m[1] * 60 + +m[2] : null };
const hmx = m => hm(m) + (m >= 1440 ? " +1" : "");
const calOf = d => { const su = ps().setup || (ps().setup = {}); su.cal = su.cal || {}; return su.cal[d] || (su.cal[d] = []) };
const safeDuration = (v, fallback) => Math.max(1, Math.min(720, Math.round(Number(v) || fallback || 30)));
const nowAbs = () => { const c = indiaClock(), m = (+c.hour) * 60 + (+c.minute); return m + (calKey() !== plannerDay() ? 1440 : 0) };
const clampStart = (m, dur) => Math.max(DAY0, Math.min(DAY1 - dur, Math.round(m)));
const timeToAbs = v => { const m = toMin(v); return m == null ? null : normStart(m) };
function calItems(d) {
  const pl = planOf(d), out = [];
  (pl ? pl.tasks : []).forEach(t => {
    if (t.type === "break" || t.dropped) return;
    out.push({ k: "p", id: t.id, title: t.title, mins: safeDuration(t.mins, 30), start: calStartOf(t), done: !!t.done, cls: sjClass(t.subject), sub: t.subject });
  });
  calOf(d).forEach(x => out.push({ k: "t", id: x.id, title: x.text, mins: safeDuration(x.mins, 30), start: x.start ? normStart(toMin(x.start)) : null, done: !!x.done, cls: "td" }));
  return out;
}
const calFind = key => calItems(CAL.day).find(x => x.k + ":" + x.id === key);
A.calopen = () => {
  CAL.day = today(); CAL.scrolled = false; CAL.tab = "tasks"; closeModal();
  let o = $("#calfs"); if (o) o.remove();
  o = document.createElement("div"); o.id = "calfs"; o.className = "calfs"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true");
  document.body.appendChild(o); document.body.classList.add("noscroll"); drawCal();
};
A.calclose = () => { const o = $("#calfs"); if (o) o.remove(); const e = $("#calsheet"); if (e) e.remove(); document.body.classList.remove("noscroll"); if ($("#plr")) drawPlanner() };
A.calnav = a => { CAL.day = a == "0" ? today() : E.add(CAL.day, +a); CAL.scrolled = false; drawCal() };
A.caltab = a => { CAL.tab = a; drawCal() };
function drawCal() {
  const w = $("#calfs"); if (!w) return;
  const d = CAL.day, all = calItems(d), isToday = d === today();
  const planTray = all.filter(x => x.k === "p" && x.start == null && !x.done), todoTray = all.filter(x => x.k === "t" && x.start == null && !x.done);
  const planned = all.filter(x => x.start != null).sort((a, b) => a.start - b.start);
  const placed = planned.filter(x => x.start >= DAY0 && x.start < DAY1);
  /* overlapping blocks are shown side by side and never moved without asking */
  const groups = []; let cur = [], gEnd = 0;
  placed.forEach(it => { if (!cur.length || it.start >= gEnd) { if (cur.length) groups.push(cur); cur = []; gEnd = 0 } cur.push(it); gEnd = Math.max(gEnd, it.start + it.mins) });
  if (cur.length) groups.push(cur);
  groups.forEach(g => { const cols = []; g.forEach(it => { let c = cols.findIndex(v => v <= it.start); if (c < 0) { c = cols.length; cols.push(0) } cols[c] = it.start + it.mins; it.col = c }); g.forEach(it => it.n = cols.length) });
  const rows = (DAY1 - DAY0) / 30, H = rows * RH, nowM = isToday ? nowAbs() : null;
  const left = all.filter(x => !x.done).length, pend = planTray.length + todoTray.length;
  const sched = it => `<div class="cal-srow ${it.cls}${it.done ? " d" : ""}" data-cal="${it.k}:${it.id}"><span class="cal-dot"></span><div class="cal-sm"><b>${esc(it.title)}</b><small>${hmx(it.start)} → ${hmx(it.start + it.mins)} · ${it.mins} min${it.sub ? " · " + esc(it.sub) : ""}</small></div>${it.done ? '<span class="tag f">Done</span>' : `<button class="btn sec sm" data-act="caledit" data-a="${it.k}:${it.id}">Edit</button>`}</div>`;
  const body = `<aside class="cal-tray" id="caltray">
    <section class="cal-tray-sec"><div class="row between"><h4>${I("book", 14)} To place <b>${planTray.length}</b></h4><button class="btn sm" data-act="calauto"${planTray.length || todoTray.length ? "" : " disabled"}>${I("spark", 13)}Auto-fit all</button></div><p class="mut sm">Pick a start time. The end time follows from the ideal duration. Or drag a task onto the timeline.</p><div class="cal-list">${planTray.map(calChip).join("") || '<p class="mut sm cal-empty">Every study task has a time. 🎉</p>'}</div></section>
    <section class="cal-tray-sec"><div class="row between"><h4>${I("pen", 14)} My own to-dos</h4></div><div class="cal-add"><input class="in" id="cal-new" maxlength="80" placeholder="Write a to-do"><label class="cal-duration-wrap"><span>min</span><input class="in cal-duration" id="cal-mins" type="number" min="1" max="720" step="1" value="30" aria-label="Ideal duration in minutes"></label><button class="btn sm" data-act="caladd">Add</button></div><div class="cal-list">${todoTray.map(calChip).join("") || '<p class="mut sm cal-empty">No unscheduled personal to-dos.</p>'}</div></section>
    ${planned.length ? `<section class="cal-tray-sec"><h4>${I("clock", 14)} Scheduled <b>${planned.length}</b></h4><div class="cal-list">${planned.map(sched).join("")}</div></section>` : ""}
  </aside>
  <section class="cal-tl" id="caltl"><div class="cal-grid" id="calgrid" style="height:${H}px">${Array.from({ length: rows }, (_, i) => `<div class="cal-r${i % 2 ? " h" : ""}" style="top:${i * RH}px;height:${RH}px"><span>${i % 2 ? "" : hmx(DAY0 + i * 30)}</span></div>`).join("")}<div class="cal-mid" style="top:${(1440 - DAY0) / 30 * RH}px"><span>Midnight · still the same planner day</span></div>${nowM != null && nowM >= DAY0 && nowM < DAY1 ? `<div class="cal-now" style="top:${(nowM - DAY0) / 30 * RH}px"><i></i></div>` : ""}<div class="cal-ph" id="calph" hidden></div>
  ${placed.map((it, i) => `<div class="cal-it ${it.cls}${it.k === "p" ? " cal-plan" : " cal-personal"}${it.done ? " d" : ""}" data-cal="${it.k}:${it.id}"${it.done && it.k === "p" ? ' data-lock="1"' : ""} style="top:${(it.start - DAY0) / 30 * RH}px;height:${Math.max(34, it.mins / 30 * RH - 3)}px;left:calc(54px + (100% - 60px) * ${it.col / it.n});width:calc((100% - 60px) / ${it.n} - 4px);--i:${i % 8}"><span class="cal-it-grip" aria-hidden="true">⋮⋮</span><b>${esc(it.title)}</b><small>${hmx(it.start)} – ${hmx(it.start + it.mins)}${it.sub ? " · " + esc(it.sub) : ""}</small>${it.done ? '<span class="cal-ck">✓</span>' : ""}</div>`).join("")}</div></section>`;
  w.className = "calfs tab-" + CAL.tab;
  w.innerHTML = `<header class="calfs-top"><button class="ib" data-act="calclose" aria-label="Close calendar">${I("x", 20)}</button><div class="calfs-title"><h2>${isToday ? "Today" : fmtD(d)} <small>${fmtD(d)}</small></h2><small class="mut">Planner day: 8:00 AM to 8:00 AM · ${left} open item${left == 1 ? "" : "s"}</small></div><div class="calfs-nav"><button class="ib" data-act="calnav" data-a="-1" aria-label="Previous day">&larr;</button><button class="btn sec sm" data-act="calnav" data-a="0">Today</button><button class="ib" data-act="calnav" data-a="1" aria-label="Next day">&rarr;</button></div><button class="btn sec sm calfs-bell" data-act="calnotify">${I("bell", 14)}<span>Reminders</span></button></header>
  <div class="calfs-tabs"><button class="${CAL.tab == "tasks" ? "on" : ""}" data-act="caltab" data-a="tasks">Tasks${pend ? ` <b>${pend}</b>` : ""}</button><button class="${CAL.tab == "line" ? "on" : ""}" data-act="caltab" data-a="line">Timeline</button></div>
  <div class="calfs-body">${body}</div>`;
  const tl = $("#caltl");
  if (tl && !CAL.scrolled) { const focus = placed.length ? placed[0].start : (nowM != null && nowM >= DAY0 ? nowM : 16 * 60); tl.scrollTop = Math.max(0, (focus - DAY0) / 30 * RH - 70); CAL.scrolled = true }
}
const calChip = it => `<div class="cal-chip ${it.cls} ${it.k === "p" ? "cal-plan-chip" : "cal-personal-chip"}" data-cal="${it.k}:${it.id}"><span class="cal-gr" aria-hidden="true">⋮⋮</span><div class="cal-cm"><b>${esc(it.title)}</b><small class="mut">${it.k === "p" ? "Ideal " : ""}${it.mins} min${it.sub ? " · " + esc(it.sub) : ""}</small></div><label class="cal-tw"><span>Start</span><input class="cal-time" type="time" step="60" aria-label="Choose exact start time" data-act="calset" data-a="${it.k}:${it.id}" value=""></label><button class="ib sm" data-act="calnext" data-a="${it.k}:${it.id}" title="Put it in the next free slot" aria-label="Next free slot">${I("arrow", 14)}</button>${it.k === "t" ? `<button class="ib sm" data-act="caldel" data-a="${it.id}" aria-label="Delete">&times;</button>` : ""}</div>`;
/* next free slot at or after `from`, never overlapping an existing block */
function freeSlot(day, dur, from, ignoreKey) {
  const blocks = calItems(day).filter(x => x.start != null && x.k + ":" + x.id !== ignoreKey).map(x => [x.start, x.start + x.mins]).sort((a, b) => a[0] - b[0]);
  let t = Math.max(DAY0, from);
  for (let g = 0; g < 200; g++) { const hit = blocks.find(b => t < b[1] + 5 && t + dur + 5 > b[0]); if (!hit) break; t = hit[1] + 5 }
  t = Math.ceil(t / 5) * 5; return t + dur <= DAY1 ? t : null;
}
const startCursor = day => day === today() ? Math.max(DAY0, Math.ceil((nowAbs() + 5) / 5) * 5) : 16 * 60;
A.calnext = async a => { const it = calFind(a); if (!it) return; const t = freeSlot(CAL.day, it.mins, startCursor(CAL.day), a); if (t == null) return tt("No free slot is left in this planner day."); await calPlace(a.slice(0, 1), a.slice(2), t, false); tt("Placed " + hmx(t) + " to " + hmx(t + it.mins)) };
A.calauto = async () => {
  const day = CAL.day, items = calItems(day).filter(x => x.start == null && !x.done); let cursor = startCursor(day), n = 0;
  for (const it of items) {
    const t = freeSlot(day, it.mins, cursor, it.k + ":" + it.id); if (t == null) { tt("Not everything fits before 8:00 AM. " + n + " placed."); break }
    await calPlace(it.k, it.id, t, false, true); cursor = t + it.mins + 10; n++;
  }
  if (n) tt(n + " item" + (n > 1 ? "s" : "") + " placed with short breaks between them"); drawCal();
};
A.caladd = async () => {
  const text = ($("#cal-new").value || "").trim(); if (!text) return tt("Write your to-do first");
  const mins = safeDuration($("#cal-mins").value, 30);
  calOf(CAL.day).push({ id: "c" + Date.now().toString(36), text: text.slice(0, 80), mins, start: null, done: false });
  if (!(await savePS())) return; CAL.scrolled = true; drawCal();
};
A.calset = async (a, el) => {
  const kind = a.slice(0, 1), id = a.slice(2), min = timeToAbs(el.value);
  if (min == null) return calPlace(kind, id, null, true);
  await calPlace(kind, id, min, false);
  const it = calFind(a); if (it) tt("Scheduled " + hmx(it.start) + " to " + hmx(it.start + it.mins));
};
A.calnotify = async () => {
  if (!("Notification" in window)) return tt("This browser does not support notifications. In-app reminders still work while OnlyBoards is open.");
  if (Notification.permission === "granted") return tt("Reminders are on. Keep OnlyBoards open to receive them.");
  if (Notification.permission === "denied") return tt("Notifications are blocked in browser settings. In-app reminders still work while OnlyBoards is open.");
  const permission = await Notification.requestPermission();
  tt(permission === "granted" ? "Reminders enabled. Keep OnlyBoards open for alerts." : "In-app reminders will work while OnlyBoards is open.");
};
A.caltog = async (a, el) => { const x = calOf(CAL.day).find(z => z.id == a); if (!x || x.done == el.checked) return; x.done = el.checked; if (!(await savePS())) return; drawCal() };
A.caldel = async a => { const l = calOf(CAL.day), i = l.findIndex(z => z.id == a); if (i < 0) return; l.splice(i, 1); if (!(await savePS())) return; closeSheet(); drawCal() };
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "cal-new") A.caladd(); if (e.key === "Escape" && $("#calfs")) { if ($("#calsheet")) closeSheet(); else A.calclose() } });
async function calPlace(kind, id, min, back, quiet) {
  const day = CAL.day;
  if (kind === "p") {
    const pl = planOf(day), task = pl && pl.tasks.find(x => String(x.id) === id); if (!task || task.done || task.dropped) return;
    if (back) task.calendarStart = null; else task.calendarStart = clampStart(min, safeDuration(task.mins, 30));
    if (!(await savePlan(day, pl.tasks, pl.meta))) return;
  } else {
    const item = calOf(day).find(x => x.id === id); if (!item) return;
    if (back) item.start = null; else { const c = clampStart(min, safeDuration(item.mins, 30)); item.start = hm(c % 1440) }
    if (!(await savePS())) return;
  }
  if (!quiet) drawCal();
}
/* ----- edit sheet for one block: exact time, nudges, remove ----- */
function closeSheet() { const e = $("#calsheet"); if (e) e.remove() }
A.caledit = key => {
  const it = calFind(key); if (!it) return; closeSheet();
  const e = document.createElement("div"); e.id = "calsheet"; e.className = "calsheet";
  e.innerHTML = `<div class="calsheet-box ${it.cls}"><div class="row between"><b>${esc(it.title)}</b><button class="ib" data-act="calsheetx" aria-label="Close">${I("x", 16)}</button></div><p class="mut sm">${it.start != null ? hmx(it.start) + " → " + hmx(it.start + it.mins) : "Not scheduled"} · ${it.mins} min${it.k === "p" ? " (ideal)" : ""}</p><label class="fg"><span class="mut sm">Start time</span><input class="in" type="time" step="60" value="${it.start != null ? hm(it.start % 1440) : ""}" data-act="calsheettime" data-a="${key}"></label><div class="row gap mt"><button class="btn sec sm" data-act="calshift" data-a="${key}:-15">−15 min</button><button class="btn sec sm" data-act="calshift" data-a="${key}:15">+15 min</button><button class="btn sec sm" data-act="calshift" data-a="${key}:60">+1 hour</button></div><div class="row gap mt"><button class="btn sec sm" data-act="calunsched" data-a="${key}">Remove from calendar</button>${it.k === "t" ? `<button class="btn sec sm" data-act="caldel" data-a="${it.id}">Delete to-do</button><button class="btn sm" data-act="caltogsheet" data-a="${it.id}">${it.done ? "Mark open" : "Mark done"}</button>` : ""}</div></div>`;
  $("#calfs").appendChild(e);
};
A.calsheetx = closeSheet;
A.calsheettime = async (a, el) => { const m = timeToAbs(el.value); if (m == null) return; await calPlace(a.slice(0, 1), a.slice(2), m, false); closeSheet() };
A.calshift = async a => { const i = a.lastIndexOf(":"), key = a.slice(0, i), d = +a.slice(i + 1), it = calFind(key); if (!it || it.start == null) return; const n = it.start + d; if (n < DAY0 || n + it.mins > DAY1) return tt("That would leave this planner day. Shifts stay inside the same day."); await calPlace(key.slice(0, 1), key.slice(2), n, false); closeSheet() };
A.calunsched = async a => { await calPlace(a.slice(0, 1), a.slice(2), null, true); closeSheet() };
A.caltogsheet = async a => { const x = calOf(CAL.day).find(z => z.id == a); if (!x) return; x.done = !x.done; if (!(await savePS())) return; closeSheet(); drawCal() };

/* ----- reminders: an action card, not just a toast. A task can only be shifted inside the same planner day. ----- */
function checkCalendarReminders() {
  if (!D.user || !D.user.id) return;
  const day = today(), minute = nowAbs();
  calItems(day).forEach(item => {
    if (item.start == null || item.done || minute < item.start || minute >= item.start + 5) return;
    const key = `ch_cal_alert_${day}_${item.k}_${item.id}_${item.start}`;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, "1"); } catch (e) { }
    showCalAlert(item);
    if ("Notification" in window && Notification.permission === "granted") { try { new Notification("Time for your task", { body: item.title + " · Ideal time: " + item.mins + " minutes", tag: key }); } catch (e) { } }
  });
}
function showCalAlert(item) {
  const old = $("#calalert"); if (old) old.remove();
  const e = document.createElement("div"); e.id = "calalert"; e.className = "calalert " + item.cls; const key = item.k + ":" + item.id;
  e.innerHTML = `<div class="calalert-top"><span class="tag c0">${I("bell", 12)} Time to start</span><button class="ib sm" data-act="calalertx" aria-label="Dismiss">&times;</button></div><b>${esc(item.title)}</b><small class="mut">${item.mins} min · ${hmx(item.start)} to ${hmx(item.start + item.mins)}</small><div class="calalert-btns">${item.k === "p" ? `<button class="btn sm" data-act="calalertgo" data-a="${item.id}">${I("clock", 13)}Start now</button>` : ""}<button class="btn sec sm" data-act="calalertlater" data-a="${key}:15">In 15 min</button><button class="btn sec sm" data-act="calalertlater" data-a="${key}:30">In 30 min</button><button class="btn sec sm" data-act="calalertlater" data-a="${key}:60">In 1 hour</button></div>`;
  document.body.appendChild(e); tt("Time to start: " + item.title);
}
A.calalertx = () => { const e = $("#calalert"); if (e) e.remove() };
A.calalertgo = id => { A.calalertx(); if (location.hash != "#/planner") location.hash = "#/planner"; setTimeout(() => A.tstart(id), 150) };
A.calalertlater = async a => {
  const i = a.lastIndexOf(":"), key = a.slice(0, i), delta = +a.slice(i + 1); CAL.day = today();
  const it = calFind(key); A.calalertx(); if (!it) return;
  const n = Math.ceil((nowAbs() + delta) / 5) * 5;
  if (n + it.mins > DAY1) return tt("Too late to push it further. Planner day ends at 8:00 AM, so it stays where it is.");
  await calPlace(key.slice(0, 1), key.slice(2), n, false, true); tt("Moved to " + hmx(n) + ". Same day only.");
  if ($("#calfs")) drawCal(); else if ($("#plr")) drawPlanner();
};
setInterval(checkCalendarReminders, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkCalendarReminders(); });

/* pointer drag: from the chip grip on touch (so lists still scroll), from anywhere on a mouse */
let DR = null;
document.addEventListener("pointerdown", e => {
  const el = e.target.closest && e.target.closest("[data-cal]"); if (!el || !$("#calfs") || el.dataset.lock || el.classList.contains("cal-srow")) return;
  if (e.target.closest("input,button,label,select")) return; if (e.pointerType === "mouse" && e.button) return;
  if (e.pointerType !== "mouse" && !e.target.closest(".cal-gr,.cal-it-grip")) return;
  const r = el.getBoundingClientRect(); DR = { el, key: el.dataset.cal, sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, on: false, ghost: null, min: null, w: r.width };
});
document.addEventListener("pointermove", e => {
  if (!DR) return;
  if (!DR.on) { if (Math.hypot(e.clientX - DR.sx, e.clientY - DR.sy) < 7) return; DR.on = true; const ghost = DR.el.cloneNode(true); ghost.className += " cal-ghost"; ghost.removeAttribute("style"); ghost.style.width = Math.min(DR.w, 280) + "px"; document.body.appendChild(ghost); DR.ghost = ghost; DR.el.classList.add("lift"); document.body.classList.add("cal-dragging"); if (innerWidth <= 860 && CAL.tab !== "line" && DR.el.classList.contains("cal-chip")) { CAL.tab = "line"; $("#calfs").className = "calfs tab-line" } }
  e.preventDefault(); DR.ghost.style.transform = `translate(${e.clientX - Math.min(DR.dx, 40)}px,${e.clientY - Math.min(DR.dy, 16)}px) rotate(-2deg) scale(1.03)`;
  const tl = $("#caltl"), ph = $("#calph"); if (!tl) return;
  const rect = tl.getBoundingClientRect(), over = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
  if (!over) { DR.min = null; ph.hidden = true; return }
  if (e.clientY < rect.top + 50) tl.scrollTop -= 12; else if (e.clientY > rect.bottom - 50) tl.scrollTop += 12;
  const obj = calFind(DR.key), dur = obj ? obj.mins : 30, y = e.clientY - rect.top + tl.scrollTop - Math.min(DR.dy, 16);
  DR.min = clampStart(DAY0 + Math.round(y / RH * 30 / SNAP) * SNAP, dur);
  ph.hidden = false; ph.style.top = (DR.min - DAY0) / 30 * RH + "px"; ph.style.height = Math.max(34, dur / 30 * RH - 3) + "px"; ph.innerHTML = `<span>${hmx(DR.min)} – ${hmx(DR.min + dur)}</span>`;
}, { passive: false });
const endDrag = async e => {
  if (!DR) return; const drag = DR; DR = null;
  if (!drag.on) return;
  drag.ghost && drag.ghost.remove(); drag.el.classList.remove("lift"); document.body.classList.remove("cal-dragging");
  const ph = $("#calph"); if (ph) ph.hidden = true; if (e.type === "pointercancel") return;
  const tray = $("#caltray"), rect = tray && tray.getBoundingClientRect(), kind = drag.key.slice(0, 1), id = drag.key.slice(2);
  if (drag.min != null) { await calPlace(kind, id, drag.min, false); const it = calFind(drag.key); if (it) tt("Scheduled " + hmx(it.start) + " to " + hmx(it.start + it.mins)) }
  else if (rect && innerWidth > 860 && e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) await calPlace(kind, id, null, true);
};
document.addEventListener("pointerup", endDrag); document.addEventListener("pointercancel", endDrag);
/* a plain tap on a block (no drag) opens its edit sheet */
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest(".cal-it"); if (b && $("#calfs") && !b.dataset.lock && !document.body.classList.contains("cal-dragging") && !e.target.closest("button,input")) A.caledit(b.dataset.cal) });
PN.dayStats = E.dayStats; PN.dayCheck = dayCheck;
})();

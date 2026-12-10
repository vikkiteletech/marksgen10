/* ConceptHub Human Engine v6.0 — merged planner core
   Pure logic: no DOM, network, storage or UI dependencies.
   Compatible with the existing ConceptHub browser API (window.ENG) and Node tests.

   Design principles:
   - Build a connected chapter path: Theory -> PYQs -> Sample (when uploaded)
     -> counted Easy/Moderate/Hard quizzes -> counted chapter mock -> spaced recall.
   - Respect realistic gaps between stages, but compress them intelligently near exams.
   - Keep each subject's active chapter moving in NCERT order; the next chapter opens
     after the current chapter's theory, practice and counted first-attempt tests have been reached.
   - Plan 2–3 subjects per day, rotate subjects fairly, prioritise Maths/Science/SST,
     and factor in coverage, self-rated strength, priority and each subject's exam date.
   - Sundays are longer (1.5x weekday hours): carried work, mocks, then revision. Mocks are Sunday-only: a chapter mock needs that chapter's theory and practice done; a full mock needs the subject's whole syllabus done. No fabricated AI mocks.
   - Missed work is carried forward only when dependencies permit it.
   - Keep stable task IDs and the exact output shape consumed by planner.js.
*/
(function (root) {
"use strict";

const E = {};
E.VERSION = "8.0-coach-split-sessions";
E.TH = { easy: 85, moderate: 70, hard: 60, mock: 70, master: 90 };
E.THEORY = ["notes", "video", "mindmap"];
E.PRACTICE = ["pyq", "sample"];
E.CORE = ["Mathematics", "Science", "Social Science"];
E.LEVELS = ["easy", "moderate", "hard"];

/* Sunday is the long study day: a student who studies 3 hours on a weekday can give more on a Sunday.
   Default: 1.5x the weekday hours, at most 3 extra hours. inp.sundayHours (if set) overrides it. */
E.sundayCap = function (cap, sundayHours) {
  const c = Math.max(30, Number(cap) || 0), o = Number(sundayHours) || 0;
  if (o > 0) return Math.max(c, Math.min(720, Math.round(o * 60)));
  return Math.max(c, Math.min(Math.round(c * 1.5 / 30) * 30, c + 180));
};

const DAY_MS = 86400000;
const pd = s => Date.parse(String(s || "") + "T00:00:00Z");
const fm = ms => new Date(ms).toISOString().slice(0, 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nval = (v, fallback) => Number.isFinite(+v) ? +v : fallback;
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && Number.isFinite(pd(s));
const pad = n => (n < 10 ? "0" : "") + n;
const tm = x => pad(Math.floor(x / 60) % 24) + ":" + pad(x % 60);
const hm = t => {
  const a = String(t || "16:00").split(":");
  const h = clamp(parseInt(a[0], 10) || 0, 0, 23), m = clamp(parseInt(a[1], 10) || 0, 0, 59);
  return h * 60 + m;
};
E.add = (s, n) => fm(pd(s) + n * DAY_MS);
E.diff = (a, b) => Math.round((pd(b) - pd(a)) / DAY_MS);
E.dow = s => new Date(pd(s)).getUTCDay();
E.tm = tm;
E.hm = hm;

function safeSubjects(inp) { return Array.isArray(inp && inp.subjects) ? inp.subjects.filter(Boolean) : []; }
function safeChapters(inp) { return Array.isArray(inp && inp.chapters) ? inp.chapters : []; }
function safeMap(v) { return v && typeof v === "object" ? v : {}; }
function safeArr(v) { return Array.isArray(v) ? v : []; }
function slug(s) { return String(s || "x").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 18); }

/* ---------------- badges and chapter state ---------------- */
E.BADGES = {
  explorer: { name: "Explorer", sub: "Learning phase", col: "#0891B2", tip: "Finish the available theory resources to move into practice." },
  practitioner: { name: "Practitioner", sub: "Practice phase", col: "#D97706", tip: "Finish PYQs and uploaded sample papers to reach the test phase." },
  below: { name: "Below minimum", sub: "Test phase", col: "#DB2777", tip: "Review mistakes and reach the minimum score in each counted test." },
  qualified: { name: "Qualified", sub: "Test phase", col: "#2547D0", tip: "Minimum scores met. Reach 90% in every counted quiz and mock to master it." },
  mastered: { name: "Mastered", sub: "Test phase", col: "#0E9F6E", tip: "90% or more in every counted quiz and chapter mock." }
};

/* x = { ticks:(id)=>obj, content:(id)=>{notes,video,mindmap,pyq,sample booleans}, quizzes:[], mocks:[], attempts:[], th } */
E.chapterState = function (x, c) {
  x = x || {}; c = c || {};
  const th = Object.assign({}, E.TH, safeMap(x.th));
  const tickFn = typeof x.ticks === "function" ? x.ticks : () => (safeMap(x.ticks)[c.id] || {});
  const contentFn = typeof x.content === "function" ? x.content : () => (safeMap(x.content)[c.id] || {});
  const tk = safeMap(tickFn(c.id)), ct = safeMap(contentFn(c.id));
  const hasTheoryResources = E.THEORY.some(k => !!ct[k]);
  const tr = hasTheoryResources ? E.THEORY.filter(k => !!ct[k]) : E.THEORY;
  const pr = (() => { const have = E.PRACTICE.filter(k => !!ct[k]); return have.length ? have : E.PRACTICE; })();
  const td = tr.filter(k => !!tk[k]).length, pdn = pr.filter(k => !!tk[k]).length;
  // When no theory file/video/mind map is uploaded, the student can still mark
  // that they studied the chapter from NCERT or another source.
  const legacyTheoryDone = !hasTheoryResources && tr.every(k => !!tk[k]);
  /* Theory gate. "core" (default, same rule as SQL chapter_theory_ok): Notes OR a video/playlist ticked completes theory; with neither
     uploaded the student ticks "I studied this chapter". "all": every uploaded theory resource must be ticked. */
  const coreRes = ["notes", "video"].filter(k => !!ct[k]);
  const theoryDone = x.gate === "all"
    ? (hasTheoryResources ? td === tr.length : (!!tk.theory_external_done || legacyTheoryDone))
    : (coreRes.length ? (coreRes.some(k => !!tk[k]) || !!tk.theory_external_done) : (!!tk.theory_external_done || legacyTheoryDone));
  const practiceDone = pdn === pr.length;
  const att = safeArr(x.attempts), tests = {};
  const scoreEverySelected = (items, kind, pass) => {
    const results = items.map(item => {
      const scores = att.filter(a => a.kind === kind && a.ref_id == item.id && !a.late).map(a => nval(a.score_pct, 0));
      return scores.length ? Math.max.apply(null, scores) : null;
    });
    const has = items.length > 0, attempted = has && results.every(v => v != null);
    // Each counted item selected by the admin contributes to the badge decision.
    // The level's displayed score is its weakest best-attempt score.
    const best = has ? Math.min.apply(null, results.map(v => v == null ? 0 : v)) : null;
    return {
      has, attempted, best,
      n: items.reduce((n, item) => n + att.filter(a => a.kind === kind && a.ref_id == item.id).length, 0),
      pass, ok: attempted && results.every(v => v >= pass),
      mastered: attempted && results.every(v => v >= th.master)
    };
  };
  E.LEVELS.forEach(L => {
    const items = safeArr(x.quizzes).filter(q => q.chapter_id == c.id && q.counts && String(q.level).toLowerCase() === L);
    tests[L] = scoreEverySelected(items, "quiz", nval(th[L], E.TH[L]));
  });
  const chapterMocks = safeArr(x.mocks).filter(m => m.chapter_id == c.id && m.kind === "chapter" && m.counts);
  tests.mock = scoreEverySelected(chapterMocks, "mock", nval(th.mock, E.TH.mock));
  const rq = [tests.easy, tests.moderate, tests.hard, tests.mock];
  const testsHas = rq.every(t => t.has), testsPass = testsHas && rq.every(t => t.ok);
  const mastered = testsPass && rq.every(t => t.mastered);
  const phase = !theoryDone ? "learning" : !practiceDone ? "practice" : "test";
  const badge = phase === "learning" ? "explorer" : phase === "practice" ? "practitioner" : (mastered ? "mastered" : testsPass ? "qualified" : "below");
  const complete = theoryDone && practiceDone && testsPass;
  const testFrac = rq.reduce((a, t) => a + (t.best == null ? 0 : clamp(t.best / Math.max(1, t.pass), 0, 1)), 0) / rq.length;
  const theoryFrac = theoryDone ? 1 : td / Math.max(1, tr.length);
  const frac = .35 * theoryFrac + .25 * (pdn / Math.max(1, pr.length)) + .4 * testFrac;
  return {
    theoryReq: tr, practiceReq: pr, theoryDone, practiceDone, tests, testsHas, testsPass,
    mastered, phase, badge, complete, frac,
    status: theoryDone ? (practiceDone ? 2 : 1) : 0,
    started: !!(tk.started || tk.theory_external_done || td || pdn)
  };
};

/* ---------------- subject order and priority ---------------- */
E.subjectRank = function (inp) {
  inp = inp || {};
  const subjects = safeSubjects(inp), chapters = safeChapters(inp), states = safeMap(inp.st);
  const priority = { high: 3.4, med: 2, low: .7 }, feeling = { weak: 1.15, okay: .4, strong: 0 };
  const out = {};
  subjects.forEach(s => {
    const cs = chapters.filter(c => c.subject === s);
    const cov = cs.length ? cs.reduce((a, c) => a + (states[c.id] ? nval(states[c.id].frac, 0) : 0), 0) / cs.length : 0;
    const ex = safeMap(inp.exam)[s] || inp.examStart;
    const daysLeft = validDate(ex) && validDate(inp.today) ? Math.max(0, E.diff(inp.today, ex)) : 999;
    const urgency = clamp((45 - daysLeft) / 45, 0, 1) * 1.35;
    const p = priority[safeMap(inp.prio)[s]] || 2;
    const f = feeling[safeMap(inp.feel)[s]] || .4;
    const core = E.CORE.includes(s);
    out[s] = {
      cov, daysLeft, urgency, core,
      eff: p + 2.7 * (1 - cov) + f + urgency + (core ? 1.45 : 0)
    };
  });
  const order = subjects.slice().sort((a, b) => out[b].eff - out[a].eff);
  order.forEach((s, i) => { out[s].rank = i; });
  return { info: out, order };
};
E.suggestFeel = cov => cov < .34 ? "weak" : cov < .7 ? "okay" : "strong";

/* ---------------- exam dates ---------------- */
E.examMap = function (inp) {
  inp = inp || {};
  const m = {}, fallback = validDate(inp.examStart) ? inp.examStart : inp.today;
  safeSubjects(inp).forEach(s => { const v = safeMap(inp.exam)[s]; m[s] = validDate(v) ? v : fallback; });
  return m;
};

/* ---------------- personal pace ----------------
   pace = { "<group>|<subject>": {r, n}, "<group>": {r, n}, all: {r, n} } where r is the student's smoothed
   (actual time / base estimate) ratio. Subject-level evidence is trusted first, then the task group, then
   everything. Few data points => stay close to the base estimate (w = n / (n + 4)). Clamped to 0.7x-1.6x so
   one odd day, or someone tapping "finished early", can never collapse or explode the plan. */
E.PACE_GROUP = { theory: "learn", mindmap: "learn", pyq: "practice", sample: "practice", quiz: "test", mock: "test", revise: "revise", fix: "revise" };
E.paceFactor = function (pace, kind, subject) {
  const g = E.PACE_GROUP[kind]; if (!g || !pace) return 1;
  const pick = [pace[g + "|" + subject], pace[g], pace.all].find(x => x && x.n > 0);
  if (!pick) return 1;
  const w = pick.n / (pick.n + 4);
  return clamp(1 + w * (nval(pick.r, 1) - 1), .7, 1.6);
};
/* A student must stay on a task at least this long before "finished early" unlocks. */
E.minEarlySecs = mins => Math.max(Math.min(nval(mins, 0), 10), Math.round(nval(mins, 0) * .6)) * 60;

/* ---------------- connected chapter work items ---------------- */
E.makeItems = function (inp, mode) {
  inp = inp || {};
  const items = [], ex = E.examMap(inp), done = safeMap(inp.done), placed = safeMap(inp.placed);
  const today = validDate(inp.today) ? inp.today : fm(Date.now());
  const stages = { theory: 10, mindmap: 20, pyq: 30, sample: 35, easy: 40, moderate: 50, hard: 60, mock: 70, revise: 80 };
  safeChapters(inp).forEach(c => {
    const st = safeMap(safeMap(inp.st)[c.id]);
    const ct = safeMap(safeMap(inp.content)[c.id]);
    const tk = safeMap(safeMap(inp.ticks)[c.id]);
    const subjectExam = ex[c.subject] || inp.examStart || today;
    const daysToSubjectExam = validDate(subjectExam) ? Math.max(0, E.diff(today, subjectExam)) : 999;
    const compact = mode === "compact" || mode === "crisis";
    const crisis = mode === "crisis";
    const chain = [];
    /* chapter size/difficulty/strength factors, shared by every estimate below */
    const r5 = v => Math.max(10, Math.round(v / 5) * 5);
    const lvF = /hard/i.test(c.level || "") ? 1.15 : /easy/i.test(c.level || "") ? .88 : 1;
    const feelF = { weak: 1.15, okay: 1, strong: .88 }[safeMap(inp.feel)[c.subject]] || 1;
    const sizeF = clamp(.7 + (nval(c.marks, 3) || 3) * .1, .8, 1.5) * lvF * feelF;
    const modeF = crisis ? .6 : compact ? .75 : 1;

    const stageGap = (prev, next) => {
      if (!prev) return 0;
      if (daysToSubjectExam <= 7) return 0;
      if (prev.kind === "theory" && next.kind === "theory") return 0;
      if ((prev.kind === "theory" || prev.kind === "mindmap") && next.kind === "mindmap") return 0;
      if ((prev.kind === "theory" || prev.kind === "mindmap") && next.kind === "pyq") return 1;
      if (prev.kind === "pyq" && next.kind === "sample") return daysToSubjectExam <= 14 ? 0 : 1;
      if ((prev.kind === "pyq" || prev.kind === "sample") && next.kind === "quiz") return daysToSubjectExam <= 10 ? 0 : 1;
      if (prev.kind === "quiz" && next.kind === "quiz") return prev.level === next.level ? 0 : (daysToSubjectExam <= 10 ? 0 : 1);
      if (prev.kind === "quiz" && next.kind === "mock") return daysToSubjectExam <= 7 ? 0 : 1;
      if ((prev.kind === "mock" || prev.kind === "quiz" || prev.kind === "sample" || prev.kind === "pyq") && next.kind === "revise") return daysToSubjectExam <= 10 ? 1 : 2;
      if (prev.kind === "revise" && next.kind === "revise") return next.revIndex === 2 ? (daysToSubjectExam <= 14 ? 3 : 5) : 1;
      if (prev.kind === "revise" && next.kind === "quiz") return 0; // targeted retry after a short correction session
      return 0;
    };

    const push = it => {
      it.chapter_id = c.id;
      it.subject = c.subject;
      it.cname = c.name;
      it.marks = nval(c.marks, 3) || 3;
      it.pos = nval(c.pos, 0);
      const prev = chain.length ? chain[chain.length - 1] : null;
      if (prev && !it.dep) it.dep = { id: prev.id, gap: stageGap(prev, it) };
      if (done[it.id]) return;
      // A long session whose minutes are already finished or sitting in today's saved plan needs nothing more.
      if (it.fullyCovered) { chain.push(it); return; }
      // An externally pre-placed task remains an anchor for the next stage.
      if (placed[it.id]) { chain.push(it); return; }
      items.push(it);
      chain.push(it);
    };

    /* THEORY — full uses the chosen playlist/one-shot; compact/crisis prefers one-shot.
       Long videos are split into manageable sessions, never one overwhelming block. */
    if (!st.theoryDone) {
      const notes = ct.notes;
      const vids = safeArr(ct.videos);
      const one = vids.find(v => !v.pl), playlist = vids.find(v => v.pl);
      const pref = safeMap(inp.vpref)[c.id];
      let v = null;
      // An explicit per-chapter choice always wins, including compact/crisis mode.
      // Without an explicit choice, faster modes naturally prefer the one-shot.
      if (pref === "oneshot") v = one || playlist;
      else if (pref === "playlist") v = playlist || one;
      else if (compact) v = one || playlist;
      else v = inp.defaultPlaylist ? (playlist || one) : (one || playlist);
      const needN = !tk.notes, needV = !tk.video && !!v;
      if (needN || needV) {
        const vm = v ? (nval(v.mins, v.pl ? 240 : 45) || (v.pl ? 240 : 45)) : 0;
        const nm = notes ? clamp((nval(notes.pages, 10) || 10) * 3, 20, 60) : 0;
        // Notes are studied alongside a video; avoid double-counting the same reading time.
        let total = needV ? (needN && notes ? Math.max(vm, nm) + 10 : vm) : nm;
        if (!needV && !notes) total = r5((crisis ? 25 : 40) * sizeF);
        // One natural-length session: a 45-minute one-shot stays 45 minutes and a playlist keeps its full length.
        // The scheduler only cuts it when it cannot fit into the day, so "half today, half tomorrow" happens by itself.
        const roundedTotal = Math.max(15, Math.ceil(total / 5) * 5);
        const doneMins = nval(safeMap(inp.partMins)["c" + c.id + ":th:1"], 0);
        push({
          id: "c" + c.id + ":th:1", kind: "theory", stage: stages.theory,
          mins: roundedTotal, split: true, minChunk: 30, doneMins, fullyCovered: doneMins > 0 && roundedTotal - doneMins < 10,
          video: needV ? { id: v.id, title: v.title, pl: !!v.pl, est: !v.mins } : null,
          notes: needN && notes ? { id: notes.id, title: notes.title } : null,
          why: needV && needN && notes ? "Study the notes alongside the lesson. Pause after each concept and explain it in your own words."
            : needV ? (v.pl ? "Continue this playlist section. Stop after one concept block and write a short recall summary." : "Watch the one-shot carefully, pause at worked examples and note the key ideas.")
            : notes ? "Read the notes actively. Underline key ideas, then close the notes and recall them." : "Use the NCERT chapter for a focused first reading and write a short concept summary."
        });
      }
      // Mind maps are kept in every pace mode because they are part of the theory checklist.
      if (ct.mindmap && !tk.mindmap) {
        push({ id: "c" + c.id + ":mm", kind: "mindmap", stage: stages.mindmap,
          mins: clamp(r5(15 * (.8 + (sizeF - .8) * .6) * (crisis ? .65 : compact ? .8 : 1)), 10, 30), pdf: ct.mindmap.id,
          why: "Rebuild this chapter's mind map from memory, then compare it with the uploaded version." });
      }
    }

    /* PRACTICE — always retain uploaded PYQ/sample work, including in fast-track mode.
       Length is not one fixed number: it grows with the chapter's marks, its difficulty, how weak the
       student feels in the subject and (for sample papers) the uploaded paper's page count. Anything
       over 60 minutes is split into sittings so a day can still hold it. */
    if (!tk.pyq && ct.pyq) push({ id: "c" + c.id + ":pyq", kind: "pyq", stage: stages.pyq,
      mins: clamp(r5(45 * sizeF * modeF), 15, 75), pdf: ct.pyq.id,
      why: "Solve the uploaded board-style PYQs for this chapter. Mark questions you cannot answer and revisit their topics." });
    if (!tk.sample && ct.sample) {
      const pg = nval(ct.sample.pages, 0), base = pg > 0 ? clamp(pg * 6, 45, 150) : 80;
      const total = clamp(r5(base * sizeF * modeF), 25, 150);
      push({ id: "c" + c.id + ":sp", kind: "sample", stage: stages.sample, mins: total, split: true, minChunk: 30,
        doneMins: nval(safeMap(inp.partMins)["c" + c.id + ":sp"], 0), fullyCovered: nval(safeMap(inp.partMins)["c" + c.id + ":sp"], 0) > 0 && total - nval(safeMap(inp.partMins)["c" + c.id + ":sp"], 0) < 10, pdf: ct.sample.id,
        why: crisis ? "Do a targeted sample-paper set: prioritise high-value question types and timing." : "Attempt the uploaded sample-paper questions in exam conditions, then check the marking scheme." });
    }

    /* COUNTED QUIZZES — every selected assessment must be attempted and meet its threshold.
       A failed attempt creates a short mistake-led revision before a stable-ID retry. */
    E.LEVELS.forEach(L => {
      const qs = safeArr(ct.quizzes).filter(q => String(q.level).toLowerCase() === L && q.counts !== false);
      const t = safeMap(safeMap(st.tests)[L]);
      if (!qs.length || t.ok) return;
      qs.forEach(q => {
        const attempts = safeArr(inp.attempts).filter(a => a.kind === "quiz" && a.ref_id == q.id);
        const best = attempts.length ? Math.max.apply(null, attempts.map(a => nval(a.score_pct, 0))) : null;
        if (best != null && best >= nval(t.pass, E.TH[L])) return;
        const n = attempts.length;
        if (n > 0) push({ id: "c" + c.id + ":rv_" + L + ":" + q.id + ":" + n,
          kind: "revise", rev: true, stage: stages.revise, mins: 15,
          why: "You scored " + Math.round(best) + "% on this " + L + " quiz; the required score is " + nval(t.pass, E.TH[L]) + "%. Review the topics you missed before retrying." });
        push({ id: "c" + c.id + ":q_" + L + ":" + q.id + ":" + n,
          kind: "quiz", stage: stages[L], level: L,
          mins: nval(q.mins, 0) || r5((L === "easy" ? 15 : L === "moderate" ? 20 : 25) * clamp(sizeF, .9, 1.3)), quiz_id: q.id,
          attemptCount: n, firstAttemptDone: n > 0,
          why: (n ? "Retry after reviewing your mistakes. " : "") + L[0].toUpperCase() + L.slice(1) + " quiz. Aim for " + nval(t.pass, E.TH[L]) + "% or above." });
      });
    });

    /* CHAPTER MOCKS — only admin-uploaded, counted mocks. Never synthesize an assessment. */
    const mocks = safeArr(ct.mocks).length ? safeArr(ct.mocks) : (ct.mock ? [ct.mock] : []);
    const mt = safeMap(safeMap(st.tests).mock);
    if (mocks.length && !mt.ok) mocks.forEach(m => {
      if (m.counts === false) return;
      const attempts = safeArr(inp.attempts).filter(a => a.kind === "mock" && a.ref_id == m.id);
      const best = attempts.length ? Math.max.apply(null, attempts.map(a => nval(a.score_pct, 0))) : null;
      if (best != null && best >= nval(mt.pass, E.TH.mock)) return;
      const n = attempts.length;
      if (n > 0) push({ id: "c" + c.id + ":rv_mock:" + m.id + ":" + n,
        kind: "revise", rev: true, stage: stages.revise, mins: 20,
        why: "The chapter mock score was " + Math.round(best) + "%; the target is " + nval(mt.pass, E.TH.mock) + "%. Repair the weak topics before another attempt." });
      push({ id: "c" + c.id + ":m:" + m.id + ":" + n,
        kind: "mock", stage: stages.mock, mins: nval(m.mins, 30) || 30, mock_id: m.id,
        attemptCount: n, firstAttemptDone: n > 0,
        why: "Chapter mock. Sit it like a mini-exam, then review every error. Minimum target: " + nval(mt.pass, E.TH.mock) + "% ." });
    });

    /* SPACED RETRIEVAL — keeps the chapter alive after its main work is finished. */
    if (daysToSubjectExam > 3) {
      const last = chain.length ? chain[chain.length - 1] : null;
      const r1id = "c" + c.id + ":rev1";
      if (!done[r1id] && !placed[r1id]) {
        const r1 = { id: r1id, kind: "revise", rev: true, revIndex: 1, stage: stages.revise,
          mins: r5(14 + (nval(c.marks, 3) || 3) * 2.5), chapter_id: c.id, subject: c.subject, cname: c.name, marks: nval(c.marks, 3) || 3, pos: nval(c.pos, 0),
          why: "Spaced recall (24–48 hours): close the book, explain the chapter from memory, then check formulas, definitions and diagrams." };
        if (last) r1.dep = { id: last.id, gap: daysToSubjectExam <= 14 ? 1 : 2 };
        else r1.notBefore = E.add(today, 1);
        push(r1);
      }
      const r2id = "c" + c.id + ":rev2";
      if (!done[r2id] && !placed[r2id]) {
        const r2 = { id: r2id, kind: "revise", rev: true, revIndex: 2, stage: stages.revise,
          mins: r5(14 + (nval(c.marks, 3) || 3) * 2.5), chapter_id: c.id, subject: c.subject, cname: c.name, marks: nval(c.marks, 3) || 3, pos: nval(c.pos, 0),
          why: "Spaced recall #2: redo key questions without looking, then summarise the chapter in five bullet points." };
        const r1Pending = items.some(i => i.id === r1id);
        if (r1Pending) r2.dep = { id: r1id, gap: daysToSubjectExam <= 14 ? 3 : 5 };
        else r2.notBefore = E.add(today, daysToSubjectExam <= 14 ? 3 : 5);
        // Do not make revision #2 depend on itself or an already-completed chapter task.
        items.push(r2);
      }
    }

    /* FINAL SUBJECT REVISION — becomes eligible in the last ten days before that subject's paper. */
    const finId = "c" + c.id + ":fin";
    if (!done[finId] && !placed[finId] && validDate(subjectExam)) {
      items.push({ id: finId, kind: "revise", rev: true, fin: true, revIndex: 3,
        stage: stages.revise, mins: clamp(r5(10 + (nval(c.marks, 3) || 3) * 2.5), 15, 30), chapter_id: c.id, subject: c.subject, cname: c.name,
        marks: nval(c.marks, 3) || 3, pos: nval(c.pos, 0), notBefore: E.add(subjectExam, -10),
        why: "Final board revision: recall formulas, definitions, diagrams and the questions you previously missed." });
    }
  });

  /* MISTAKE REPAIR — errors are converted into small, chapter-linked actions. */
  safeArr(inp.mistakes).forEach(m => {
    const c = safeChapters(inp).find(k => k.id == m.chapter_id);
    if (!c) return;
    const id = "fix:" + c.id + ":" + slug(m.topic) + ":" + m.maxId;
    if (done[id] || placed[id]) return;
    if (nval(m.count, 1) >= 2 || nval(c.marks, 3) >= 5) {
      let sd = E.add(today, 1);
      while (E.dow(sd) !== 0) sd = E.add(sd, 1);
      const sid = "fixs:" + c.id + ":" + slug(m.topic) + ":" + m.maxId;
      if (!done[sid] && !placed[sid]) items.push({
        id: sid, kind: "revise", rev: true, revIndex: 1, mins: 20,
        chapter_id: c.id, subject: c.subject, cname: c.name, marks: nval(c.marks, 3) || 3,
        pos: nval(c.pos, 0), topic: m.topic,
        notBefore: m.due && m.due > sd ? m.due : sd,
        why: "Sunday deep-revision of “" + (m.topic || "this topic") + "”. Explain it aloud, then answer a fresh question without notes."
      });
    }
    items.push({
      id, kind: "fix", mins: clamp(15 + nval(m.count, 1) * 3, 15, 30),
      chapter_id: c.id, subject: c.subject, cname: c.name, marks: nval(c.marks, 3) || 3,
      pos: nval(c.pos, 0), topic: m.topic, count: nval(m.count, 1),
      notBefore: m.due && validDate(m.due) && m.due > today ? m.due : undefined,
      why: "Repair “" + (m.topic || "this topic") + "”: revisit the exact concept, redo the missed question, then try one similar question without help."
    });
  });
  /* Personal pace: every estimate keeps its human-style base, then is scaled by how fast THIS student really works. */
  items.forEach(it => {
    if (it.base == null) it.base = nval(it.mins, 0);
    // Quizzes and mocks are timed by their own timer; a slower pace must not stretch their slot.
    if (it.kind === "quiz" || it.kind === "mock") return;
    const f = E.paceFactor(inp.pace, it.kind, it.subject);
    if (f !== 1) it.mins = Math.max(10, Math.round(it.base * f / 5) * 5);
    // A long session that was already partly done (earlier days) only plans what is still left.
    if (it.split && it.doneMins > 0) { it.mins = Math.max(10, it.mins - it.doneMins); it.base = Math.max(10, it.base - it.doneMins); }
  });
  return items;
};

/* ---------------- capacity and recommended pace ---------------- */
E.capacityDays = function (inp, from) {
  inp = inp || {};
  const ex = E.examMap(inp), dates = Object.keys(ex).map(k => ex[k]).filter(validDate);
  const last = dates.sort().pop() || inp.examStart || from;
  let study = 0, sun = 0;
  if (!validDate(from) || !validDate(last) || last <= from) return { study: 0, sun: 0, eff: 1, last };
  for (let d = from; d < last; d = E.add(d, 1)) { if (E.dow(d) === 0) sun++; else study++; }
  return { study, sun, eff: study + .6 * sun, last };
};
E.needMins = (inp, mode) => E.makeItems(inp, mode).reduce((a, i) => a + Math.max(0, nval(i.mins, 0)), 0);
E.recommend = function (inp) {
  inp = inp || {};
  const cap = E.capacityDays(inp, inp.today), eff = Math.max(1, cap.eff);
  const full = E.needMins(inp, "full"), compact = E.needMins(inp, "compact"), crisis = E.needMins(inp, "crisis");
  const up = v => Math.ceil(v * 2) / 2;
  const rec = clamp(up(full * 1.08 / (eff * 60)), 1.5, 8);
  const min = clamp(up(crisis * 1.04 / (eff * 60)), 1, 10);
  return { rec: Math.max(rec, min), min, need: { full, compact, crisis }, days: cap,
    tooClose: crisis * 1.04 / (eff * 60) > 10 };
};
E.pickMode = function (inp, hours) {
  inp = inp || {};
  const ex = E.examMap(inp), next = safeSubjects(inp).map(s => ex[s]).filter(validDate).sort()[0];
  const nearestDays = next && validDate(inp.today) ? E.diff(inp.today, next) : E.diff(inp.today, inp.examStart);
  if (nearestDays <= 7) return "crisis";
  if (nearestDays <= 21) return "compact";
  const cap = E.capacityDays(inp, inp.today), available = Math.max(0, nval(hours, 0)) * 60 * cap.eff * .92;
  if (E.needMins(inp, "full") <= available) return "full";
  if (E.needMins(inp, "compact") <= available) return "compact";
  return "crisis";
};
E.revFrac = d => d > 45 ? .10 : d > 21 ? .15 : d > 10 ? .25 : d > 3 ? .40 : .60;

/* ---------------- scheduler ---------------- */
const TYPEMAP = { theory: "theory", mindmap: "mindmap", pyq: "pyq", sample: "sample", quiz: "quiz", mock: "mock", revise: "revise", fix: "fix", smock: "mock", catchup: "revise" };
function taskOf(it) {
  const res = {};
  if (it.video) res.video = it.video;
  if (it.notes) res.notes = it.notes;
  if (it.pdf) res.pdf = it.pdf;
  if (it.quiz_id) res.quiz_id = it.quiz_id;
  if (it.mock_id) res.mock_id = it.mock_id;
  if (it.smock) res.smock = it.smock;
  const nm = it.cname || "";
  const sliceNote = it.baseId ? (it.final ? (it.part > 1 ? " (final part)" : "") : " (part " + it.part + ", continues next)") : "";
  const title = it.kind === "theory" ? "Learn " + nm + sliceNote
    : it.kind === "mindmap" ? "Mind map — " + nm
    : it.kind === "pyq" ? "Board PYQs: " + nm
    : it.kind === "sample" ? "Sample paper: " + nm + sliceNote
    : it.kind === "quiz" ? (it.level[0].toUpperCase() + it.level.slice(1)) + " quiz: " + nm
    : it.kind === "mock" ? "Chapter mock: " + nm
    : it.kind === "fix" ? "Fix mistakes: " + (it.topic || nm)
    : it.kind === "smock" ? "Full mock: " + it.subject
    : (it.fin ? "Final revision — " : it.revIndex === 2 ? "Revision #2 — " : it.rev ? "Spaced revision — " : "") + nm;
  return {
    id: it.id, type: TYPEMAP[it.kind] || "revise", level: it.level || null,
    subject: it.subject, chapter_id: it.chapter_id || null, title: it.title || title,
    mins: it.mins, base: nval(it.base, it.mins), done: false, spent: 0, res, why: it.why || "",
    deferred: !!it.deferred, topic: it.topic || null, part: it.part || null,
    parts: null, kind: it.kind,
    // split sessions: baseId groups the slices; final=true on the slice that completes the whole session
    baseId: it.baseId || null, final: it.baseId ? !!it.final : null
  };
}

E.schedule = function (inp, items, hours, mode) {
  inp = inp || {}; items = safeArr(items);
  const subjects = safeSubjects(inp), chapters = safeChapters(inp), ex = E.examMap(inp), rank = E.subjectRank(inp);
  const days = {}, placedDay = {}, byId = {}, queue = items.filter(i => !i.skip);
  const locked = safeMap(inp.locked), done = safeMap(inp.done), doneAt = safeMap(inp.doneAt), externalPlaced = safeMap(inp.placed);
  const cap = Math.max(30, nval(hours, 2) * 60), start = hm(inp.start), usedToday = Math.max(0, nval(inp.usedToday, 0));
  queue.forEach(i => { byId[i.id] = i; if (safeMap(inp.missed)[i.id]) i.deferred = true; });
  Object.keys(locked).forEach(d => safeArr(locked[d] && locked[d].tasks).forEach(t => { placedDay[t.id] = d; if (t.baseId && t.final) placedDay[t.baseId] = d; }));
  Object.keys(externalPlaced).forEach(id => {
    const v = externalPlaced[id];
    const d = typeof v === "string" ? v : (v && (v.day || v.date));
    if (validDate(d)) placedDay[id] = d;
  });
  const lastDate = Object.keys(ex).map(k => ex[k]).filter(validDate).sort().pop() || inp.examStart || inp.today;
  const prioOf = it => rank.info[it.subject] ? rank.info[it.subject].rank : 99;
  const daysToSub = (s, d) => validDate(ex[s]) ? Math.max(0, E.diff(d, ex[s])) : 999;
  const nearest = d => subjects.map(s => ex[s]).filter(x => validDate(x) && x >= d).sort()[0] || lastDate;
  const fullMocksFor = s => safeArr(safeMap(inp.fullMocks)[s]);
  const lastServed = {};
  let sundayCursor = 0;
  const revCycle = {};
  const partNo = {};
  const nextPart = base => { partNo[base] = (partNo[base] || nval(safeMap(inp.partCount)[base], 0)) + 1; return partNo[base]; };
  /* A chapter's theory is "pending" until it has been completed, or its last session sits on an earlier day.
     Practice, tests and every kind of revision must wait for it: no PYQ, quiz, mock or revision of unread theory. */
  const theoryPending = (cid, d) => queue.some(i => i.chapter_id == cid && (i.kind === "theory" || i.kind === "mindmap") && !(placedDay[i.id] && placedDay[i.id] < d));

  /* Practice (PYQs and sample papers) is "pending" until it is done or its last session sits on an earlier day. */
  const practicePending = (cid, d) => queue.some(i => i.chapter_id == cid && (i.kind === "pyq" || i.kind === "sample") && !(placedDay[i.id] && placedDay[i.id] < d));
  /* A subject's whole syllabus is done when every chapter has finished theory AND practice. Only then may a full mock be planned. */
  const syllabusDone = (s, d) => chapters.filter(c => c.subject === s).every(c => !theoryPending(c.id, d) && !practicePending(c.id, d));

  const depOk = (it, d) => {
    if (it.notBefore && validDate(it.notBefore) && it.notBefore > d) return false;
    if (it.chapter_id && it.kind === "revise" && !/^fixs?:/.test(it.id) && theoryPending(it.chapter_id, d)) return false;
    if (it.chapter_id && (it.kind === "pyq" || it.kind === "sample" || it.kind === "quiz" || it.kind === "mock") && theoryPending(it.chapter_id, d)) return false;
    /* a chapter mock needs the chapter's theory AND practice finished first */
    if (it.chapter_id && it.kind === "mock" && practicePending(it.chapter_id, d)) return false;
    if (!it.dep || !it.dep.id) return true;
    const depId = it.dep.id, gap = Math.max(0, nval(it.dep.gap, 0));
    if (done[depId]) {
      const completedOn = doneAt[depId];
      return !gap || !validDate(completedOn) || E.diff(completedOn, d) >= gap;
    }
    const placedOn = placedDay[depId];
    if (placedOn) return placedOn <= d && (!gap || E.diff(placedOn, d) >= gap);
    if (byId[depId]) return false;
    // A missing dependency is either already completed outside the queue or
    // an optional stage that has no resource. It must not deadlock the chain.
    return true;
  };

  /* Chapter-order gate: within one subject, don't start a later chapter's
     learning path until earlier chapter theory + practice + first easy-test
     checkpoint has at least been reached. Later-stage retries/revisions of
     earlier chapters can still run alongside the next chapter. */
  const chapterOrder = {};
  subjects.forEach(s => {
    const cs = chapters.filter(c => c.subject === s).slice();
    const daysLeft = daysToSub(s, inp.today);
    cs.sort((a, b) => {
      const sa = !!(safeMap(inp.st)[a.id] && safeMap(inp.st)[a.id].started);
      const sb = !!(safeMap(inp.st)[b.id] && safeMap(inp.st)[b.id].started);
      if (sa !== sb) return sa ? -1 : 1;
      if (daysLeft <= 14) return nval(b.marks, 0) - nval(a.marks, 0) || nval(a.pos, 0) - nval(b.pos, 0);
      return nval(a.pos, 0) - nval(b.pos, 0);
    });
    chapterOrder[s] = cs;
  });
  const gateItems = cid => {
    const main = queue.filter(i => i.chapter_id == cid && !i.rev && i.kind !== "fix");
    const core = main.filter(i => ["theory", "mindmap", "pyq", "sample"].includes(i.kind));
    // All selected quiz levels must at least be attempted before the next chapter's learning path opens.
    // A failed first attempt still unlocks forward progress; its targeted retry remains queued.
    // Chapter mocks are Sunday-only, so they never hold the next chapter back.
    const firstQuizAttempts = main.filter(i => i.kind === "quiz" && !i.firstAttemptDone);
    return core.concat(firstQuizAttempts);
  };
  const gatePassed = (cid, d) => gateItems(cid).every(i => {
    if (done[i.id]) return true;
    if (i.firstAttemptDone) return true;
    const on = placedDay[i.id];
    return !!on && on < d;
  });
  const chapterAllowed = (it, d) => {
    if (!it.chapter_id || !chapterOrder[it.subject]) return true;
    const cs = chapterOrder[it.subject];
    const ix = cs.findIndex(c => c.id == it.chapter_id);
    if (ix < 0) return true;
    for (let i = 0; i < ix; i++) if (!gatePassed(cs[i].id, d)) return false;
    return true;
  };

  /* Pipelined gate: used only to FILL spare capacity. The next chapter's learning path may open once every
     core step (theory, mind map, PYQs) of the earlier chapters is done or already scheduled.
     Quizzes and the chapter mock of the earlier chapter keep their own gaps and are still taken in order,
     so a day is never left half-empty just because a quiz is waiting for its gap day. */
  const coreSettled = (cid) => queue.filter(i => i.chapter_id == cid && !i.rev && i.kind !== "fix" && ["theory", "mindmap", "pyq"].includes(i.kind))
    .every(i => done[i.id] || !!placedDay[i.id]);
  const chapterAllowedLoose = (it, d) => {
    if (!it.chapter_id || !chapterOrder[it.subject]) return true;
    const cs = chapterOrder[it.subject], ix = cs.findIndex(c => c.id == it.chapter_id);
    if (ix < 0) return true;
    for (let i = 0; i < ix; i++) if (!coreSettled(cs[i].id)) return false;
    return true;
  };

  const sorter = (a, b, d) => {
    const urgency = i => daysToSub(i.subject, d) <= 14 ? nval(i.marks, 3) * 2 : 0;
    return (b.deferred ? 1 : 0) - (a.deferred ? 1 : 0)
      || prioOf(a) - prioOf(b)
      || urgency(b) - urgency(a)
      || nval(a.pos, 0) - nval(b.pos, 0)
      || (nval(a.stage, 0) - nval(b.stage, 0));
  };

  const chooseSubjects = (d, active, dayCap) => {
    let candidates = active.slice();
    if (d === inp.today && Array.isArray(inp.todaySubjects) && inp.todaySubjects.length) {
      const chosen = inp.todaySubjects.filter(s => active.includes(s));
      if (chosen.length) candidates = chosen;
    }
    const maxSubjects = dayCap < 165 ? 2 : dayCap < 270 ? 3 : 4;
    const idleDays = s => {
      const last = lastServed[s];
      // A subject not yet touched in this generated roadmap starts accumulating
      // waiting days too; it must not sit behind core-subject weighting forever.
      return last ? Math.max(0, E.diff(last, d)) : Math.max(1, E.diff(inp.today, d) + 1);
    };
    const score = s => {
      const idle = idleDays(s);
      const starvation = clamp(idle - 1, 0, 5) * 2.0;
      const near = daysToSub(s, d);
      const examBoost = near <= 7 ? 2.4 : near <= 14 ? 1.5 : near <= 30 ? .45 : 0;
      const info = rank.info[s] || { eff: 1, core: E.CORE.includes(s) };
      return info.eff + starvation + examBoost + (info.core ? .25 : 0);
    };
    // Don't waste a subject slot on a subject with no work that can be done today.
    const withReadyWork = candidates.filter(s => queue.some(i => !placedDay[i.id] && i.subject === s && depOk(i, d) && (i.rev || i.kind === "fix" || chapterAllowed(i, d))));
    const ready = withReadyWork.length ? withReadyWork : candidates;
    /* The student picked today's subjects themselves: honour the pick as far as the hours allow.
       Maths, Science and Social Science always come before languages; inside each group the
       personalised ranking (priority, weak/okay/strong, syllabus left) decides. A subject that
       cannot get a fair ~40 minute slice is the one that shifts to a later day or Sunday. */
    if (d === inp.today && Array.isArray(inp.todaySubjects) && inp.todaySubjects.some(s => active.includes(s))) {
      const fit = clamp(Math.floor(Math.max(0, dayCap) / 40), 1, ready.length);
      return ready.slice().sort((a, b) => (E.CORE.includes(a) ? 0 : 1) - (E.CORE.includes(b) ? 0 : 1)
        || ((rank.info[a] || { rank: 99 }).rank - (rank.info[b] || { rank: 99 }).rank)).slice(0, fit);
    }
    const overdueAfter = maxSubjects === 2 ? 2 : 1;
    const overdue = ready.filter(s => idleDays(s) > overdueAfter).sort((a, b) => idleDays(b) - idleDays(a) || score(b) - score(a));
    const rest = ready.filter(s => !overdue.includes(s)).sort((a, b) => score(b) - score(a));
    // Serve overdue subjects first so every available subject is revisited at
    // least once within a 2–3 day rotation; priority breaks ties, not starvation.
    return overdue.slice(0, maxSubjects).concat(rest.slice(0, Math.max(0, maxSubjects - overdue.length))).slice(0, maxSubjects);
  };

  for (let d = inp.today; validDate(d) && d < lastDate; d = E.add(d, 1)) {
    if (locked[d]) { days[d] = { type: locked[d].type || "study", tasks: locked[d].tasks, cap, locked: true }; continue; }
    const active = subjects.filter(s => validDate(ex[s]) && d < ex[s]);
    if (!active.length) break;
    const dl = E.diff(d, nearest(d));
    const isSunday = E.dow(d) === 0;
    const kind = isSunday ? "sunday" : dl <= 3 ? "final" : "study";
    const dayHours = isSunday ? E.sundayCap(cap, inp.sundayHours) : cap;
    const dayCap = d === inp.today ? Math.max(0, dayHours - usedToday) : dayHours;
    const subs = chooseSubjects(d, active, dayCap);
    const pick = [];
    let used = 0;
    const maxTasks = clamp(Math.floor(Math.max(30, dayCap) / 26), 3, 12);
    const chapterUsed = {};
    const chapterLimit = Math.min(150, Math.max(60, Math.round(dayCap * .62)));
    const chapterCanFit = it => {
      if (!it.chapter_id) return true;
      const already = chapterUsed[it.chapter_id] || 0;
      return already === 0 || already + nval(it.mins, 0) <= chapterLimit;
    };
    const chapterRoom = it => { if (!it.chapter_id) return Infinity; const already = chapterUsed[it.chapter_id] || 0; return already === 0 ? Infinity : Math.max(0, chapterLimit - already); };
    const canTake = x => {
      if (pick.length >= maxTasks) return false;
      const room = dayCap - used;
      if (x.split && sliceOfDay[x.id]) return Math.min(room, chapterRoom(x)) >= 10;
      if (x.mins <= room && chapterCanFit(x)) return true;
      if (!x.split) return false;
      return Math.min(room, chapterRoom(x)) >= nval(x.minChunk, 30);
    };
    const record = (task, it, mins) => {
      pick.push(task); used += mins;
      if (it.chapter_id) chapterUsed[it.chapter_id] = (chapterUsed[it.chapter_id] || 0) + mins;
    };
    const sliceOfDay = {};
    /* A second visit to the same long session on one day extends that day's block instead of adding another card. */
    const extendToday = (it, cap) => {
      const ex = sliceOfDay[it.id]; if (!ex) return null;
      const room = Math.floor(Math.min(dayCap - used, chapterRoom(it), cap == null ? Infinity : cap) / 5) * 5, total = nval(it.mins, 0);
      if (room < 10 || total <= 0) return false;
      const ratio = nval(it.base, total) / Math.max(1, total);
      let take = total <= room ? total : (total - room < 15 ? total - 15 : room);
      take = Math.floor(take / 5) * 5; if (total <= room) take = total;
      if (take < 10) return false;
      const sliceBase = total <= room ? nval(it.base, total) : Math.max(5, Math.round(take * ratio));
      ex.mins += take; ex.base = nval(ex.base, 0) + sliceBase; it.mins = total - take; it.base = Math.max(0, nval(it.base, total) - sliceBase);
      used += take; if (it.chapter_id) chapterUsed[it.chapter_id] = (chapterUsed[it.chapter_id] || 0) + take;
      if (it.mins <= 0) { ex.final = true; placedDay[it.id] = d; }
      return true;
    };
    /* Cut the front of a long session so it fits what is left of today; the rest stays queued for tomorrow. */
    const putSlice = (it, room) => {
      if (sliceOfDay[it.id]) { const r = extendToday(it, room); return r === true; }
      if (!it || !it.split || placedDay[it.id] || pick.length >= maxTasks) return false;
      room = Math.floor(Math.min(room, dayCap - used, chapterRoom(it)) / 5) * 5;
      const total = nval(it.mins, 0);
      let take = total - room < 15 ? total - 15 : room;
      take = Math.floor(take / 5) * 5;
      if (take < nval(it.minChunk, 30) || take >= total) return false;
      const ratio = nval(it.base, total) / Math.max(1, total), n = nextPart(it.id), sliceBase = Math.max(5, Math.round(take * ratio));
      const slice = Object.assign({}, it, { id: it.id + "~" + n, baseId: it.id, part: n, mins: take, base: sliceBase, final: false, split: false });
      it.mins = total - take; it.base = Math.max(5, nval(it.base, total) - sliceBase);
      placedDay[slice.id] = d; sliceOfDay[it.id] = slice;
      record(slice, it, take);
      return true;
    };
    const put = (it, cap) => {
      if (!it || placedDay[it.id] || pick.length >= maxTasks) return false;
      if (it.split && sliceOfDay[it.id]) return extendToday(it, cap) === true;
      const room = dayCap - used;
      // cap = the share of the day this subject should get; a long session is cut to that share so every chosen subject moves forward
      if (cap != null && it.split && nval(it.mins, 0) > cap && cap >= nval(it.minChunk, 30)) return putSlice(it, Math.min(room, cap));
      if (nval(it.mins, 0) > room) return it.split ? putSlice(it, room) : false;
      if (it.chapter_id && !chapterCanFit(it)) return it.split ? putSlice(it, chapterRoom(it)) : false;
      placedDay[it.id] = d;
      let out = it;
      // The last slice of a session that was already started on earlier days: unique id, flagged final.
      if (it.split && (it.doneMins > 0 || partNo[it.id] || nval(safeMap(inp.partCount)[it.id], 0) > 0)) {
        const n = nextPart(it.id);
        out = Object.assign({}, it, { id: it.id + "~" + n, baseId: it.id, part: n, final: true, split: false });
        placedDay[out.id] = d;
      }
      record(out, it, nval(it.mins, 0));
      return true;
    };
    /* try the whole task within a budget, else its front slice; returns the minutes actually placed */
    const putWithin = (it, left) => {
      if (left <= 0) return 0;
      const before = used;
      if (nval(it.mins, 0) <= left) return put(it) ? used - before : 0;
      return it.split && putSlice(it, left) ? used - before : 0;
    };
    const eligible = f => queue.filter(i => !placedDay[i.id] && subs.includes(i.subject) && f(i) && depOk(i, d));
    const eligibleMain = s => queue.filter(i => !placedDay[i.id] && i.subject === s && !i.rev && i.kind !== "fix" && i.kind !== "mock" && depOk(i, d) && chapterAllowed(i, d))
      .sort((a, b) => sorter(a, b, d));
    const eligibleRevisions = () => eligible(i => i.rev || i.kind === "fix").sort((a, b) => sorter(a, b, d));

    if (kind === "study") {
      /* Mistake repair: bounded so it helps without taking over the day. */
      let fixUsed = 0;
      const fixBudget = Math.min(Math.round(dayCap * .18), 60);
      eligible(i => i.kind === "fix").sort((a, b) => sorter(a, b, d)).forEach(i => {
        if (fixUsed + i.mins <= fixBudget && put(i)) fixUsed += i.mins;
      });

      /* Spaced revision: reserve a realistic share, increasing as exams approach. */
      let revUsed = 0;
      const revBudget = Math.min(Math.round(dayCap * E.revFrac(dl)), Math.round(dayCap * .32));
      eligible(i => i.rev).sort((a, b) => sorter(a, b, d)).forEach(i => {
        if (revUsed + i.mins <= revBudget && put(i)) revUsed += i.mins;
      });

      /* Main learning/practice/test tasks, distributed across at most 2–3 subjects. */
      const remaining = Math.max(0, dayCap - used);
      const weightSum = subs.reduce((sum, s) => sum + Math.max(.5, (rank.info[s] || {}).eff || 1), 0) || 1;
      const quota = {};
      subs.forEach(s => { quota[s] = Math.max(25, remaining * Math.max(.5, (rank.info[s] || {}).eff || 1) / weightSum); });
      const subjectUsed = {};
      subs.forEach(s => {
        for (let g = 0; g < 6 && (subjectUsed[s] || 0) < quota[s] && pick.length < maxTasks; g++) {
          const it = eligibleMain(s).find(x => canTake(x));
          const before = used, share = subs.length > 1 ? Math.max(30, Math.floor((quota[s] - (subjectUsed[s] || 0)) / 5) * 5) : null;
          if (!it || !put(it, share)) break;
          subjectUsed[s] = (subjectUsed[s] || 0) + (used - before);
        }
      });
      // Round-robin fill avoids giving the whole day to one subject.
      for (let g = 0; g < 60 && pick.length < maxTasks; g++) {
        let any = false;
        for (const s of subs) {
          const it = eligibleMain(s).find(x => canTake(x));
          if (it && put(it)) any = true;
        }
        if (!any) break;
      }
      /* Fill pass: if the day is still clearly under the chosen hours, keep going with the pipelined gate
         (same subjects first, then any other subject the student has not restricted for today). */
      if (used < dayCap * .92 && pick.length < maxTasks) {
        const restricted = d === inp.today && Array.isArray(inp.todaySubjects) && inp.todaySubjects.length;
        const pool = subs.concat(restricted ? [] : active.filter(s => !subs.includes(s)).sort((x, y) => (rank.info[x] || {}).rank - (rank.info[y] || {}).rank));
        const looseMain = s => queue.filter(i => !placedDay[i.id] && i.subject === s && !i.rev && i.kind !== "fix" && i.kind !== "mock" && depOk(i, d) && chapterAllowedLoose(i, d))
          .sort((a, b) => sorter(a, b, d));
        for (let g = 0; g < 80 && pick.length < maxTasks && used < dayCap * .97; g++) {
          let any = false;
          for (const s of pool) {
            const it = looseMain(s).find(x => canTake(x));
            if (it && put(it)) any = true;
            if (used >= dayCap * .97 || pick.length >= maxTasks) break;
          }
          if (!any) break;
        }
      }
    } else if (kind === "sunday") {
      /* SUNDAY = the long day. Order of the day:
         1) work the student carried forward, 2) mocks (the uploaded full mock ONLY if the whole syllabus of that subject is done, then chapter mocks whose theory AND practice are done),
         3) revision that is due and mistake repair, 4) calm revision rounds (the block after this one).
         Nothing here is new theory. The student sees the list and ticks what they will really do; the rest moves on. */
      let fullMock = null;
      const mockSubjects = active.filter(s => fullMocksFor(s).length && syllabusDone(s, d)).sort((a, b) => {
        return daysToSub(a, d) - daysToSub(b, d) || prioOf({ subject: a }) - prioOf({ subject: b });
      });
      if (mockSubjects.length) {
        const s = mockSubjects[sundayCursor++ % mockSubjects.length];
        const arr = fullMocksFor(s);
        const idx = Math.floor(Math.max(0, E.diff(inp.today, d)) / 7) % arr.length;
        const mock = arr[idx];
        const mins = nval(mock.mins, 180) || 180;
        if (mins >= 25 && mins <= dayCap) fullMock = { s, mock, mins };
      }
      /* 1) carried work, but never so much that the full mock no longer fits */
      const catchBudget = fullMock ? Math.min(Math.round(dayCap * .25), Math.max(0, dayCap - fullMock.mins)) : Math.round(dayCap * .35);
      let catchUsed = 0;
      eligible(i => i.deferred).sort((a, b) => sorter(a, b, d)).forEach(i => {
        if (!(i.rev || i.kind === "fix" || chapterAllowed(i, d))) return;
        catchUsed += putWithin(i, catchBudget - catchUsed);
      });
      /* 2) mocks */
      if (fullMock && used + fullMock.mins <= dayCap) {
        put({ id: "smock:" + fullMock.s + ":" + d, kind: "smock", subject: fullMock.s, mins: fullMock.mins,
          smock: { id: fullMock.mock.id, title: fullMock.mock.title }, cname: fullMock.s,
          why: "Uploaded full mock. Attempt it in exam conditions, then review every mistake." });
      }
      const mockCeil = Math.round(dayCap * .55), keepForRevision = Math.round(dayCap * .85);
      let chapterMockUsed = 0;
      queue.filter(i => !placedDay[i.id] && i.kind === "mock" && active.includes(i.subject) && depOk(i, d)).sort((a, b) => sorter(a, b, d)).forEach(i => {
        if (pick.length >= maxTasks) return;
        if (chapterMockUsed + i.mins > mockCeil || used + i.mins > keepForRevision) return;
        const before = used;
        if (put(i)) chapterMockUsed += used - before;
      });
      /* 3) revision that is due and mistake repair */
      let revUsed = 0;
      const revBudget = Math.round(dayCap * .30);
      eligible(i => i.rev || i.kind === "fix").sort((a, b) => sorter(a, b, d)).forEach(i => {
        if (revUsed + i.mins <= revBudget && put(i)) revUsed += i.mins;
      });
    } else {
      /* Last three days before the nearest paper: calm revision and score-bearing work.
         No new long theory/playlist blocks are introduced this close to the exam. */
      let revUsed = 0;
      const revBudget = Math.round(dayCap * .50);
      eligible(i => i.rev || i.kind === "fix").sort((a, b) => sorter(a, b, d)).forEach(i => {
        if (revUsed + i.mins <= revBudget && put(i)) revUsed += i.mins;
      });
      const finalTasks = eligible(i => i.deferred || i.kind === "quiz" || i.kind === "mock" || i.kind === "pyq" || i.kind === "mindmap" || (i.kind === "theory" && i.mins <= 45) || (i.kind === "sample" && i.mins <= 25))
        .sort((a, b) => sorter(a, b, d));
      finalTasks.forEach(i => { if (used + i.mins <= dayCap && pick.length < maxTasks && (i.rev || (chapterAllowed(i, d) && chapterCanFit(i)))) put(i); });
      // Only a real admin-uploaded mock may be added; no synthetic test fallback.
      const nearSubject = subs.slice().sort((a, b) => daysToSub(a, d) - daysToSub(b, d))[0];
      const arr = nearSubject && syllabusDone(nearSubject, d) ? fullMocksFor(nearSubject) : [];
      if (arr.length && pick.length < maxTasks) {
        const mock = arr[arr.length - 1], mins = nval(mock.mins, 90) || 90;
        if (mins >= 25 && used + mins <= dayCap) put({ id: "smock:" + nearSubject + ":" + d, kind: "smock", subject: nearSubject,
          mins, smock: { id: mock.id, title: mock.title }, cname: nearSubject,
          why: "Final uploaded mock. Use exam timing, then review mistakes calmly." });
      }
    }

    /* REVISION ROUNDS: when the syllabus work for these subjects is already scheduled, the spare hours become
       calm, rotating revision of the weakest / highest-marks chapters instead of an empty day. Ids are stable
       ("rc:<chapter>:<n>") and skip rounds already completed, so a rebuild never repeats or loses one. */
    {
      const target = Math.round(dayCap * (kind === "sunday" ? .8 : kind === "final" ? .85 : .9));
      const revisionPrompt = (c, n, mistake) => {
        const ticks = safeMap(inp.ticks)[c.id] || {};
        const content = safeMap(inp.content)[c.id] || {};
        const pyqCompleted = !!ticks.pyq || !!done["c" + c.id + ":pyq"];
        const sampleCompleted = !!ticks.sample || !!done["c" + c.id + ":sample"] || Object.keys(done).some(id => id.startsWith("c" + c.id + ":sp"));
        if (mistake && mistake.topic) return "Revision round: revisit “" + mistake.topic + "”, explain the idea without notes, then practise one fresh question on it.";
        if (pyqCompleted) return "Revision round: review the PYQs you have already solved for this chapter. Rework any answer you were unsure about and check the method.";
        if (content.pyq) return "Revision round: choose a small fresh set from the uploaded PYQ material, attempt it without notes, then check the solutions.";
        if (sampleCompleted || content.sample) return "Revision round: revisit the chapter's sample-paper practice or uploaded examples, then explain the steps you found difficult.";
        const prompts = [
          "Revision round: close the book and explain the chapter's key ideas from memory, then check the NCERT headings for anything missed.",
          "Revision round: write the important definitions, examples and diagrams you remember, then compare them with your study material.",
          "Revision round: teach the chapter aloud in five minutes, then note the ideas you could not explain clearly.",
          "Revision round: make a short recall list from the chapter headings, then reopen the NCERT and fill only the gaps."
        ];
        return prompts[(Math.max(1, n) - 1) % prompts.length];
      };
      // Open mistakes per chapter: weak chapters are revised sooner and get a prompt that names the weak topic.
      const misByCh = {};
      safeArr(inp.mistakes).forEach(m => {
        const o = misByCh[m.chapter_id] || (misByCh[m.chapter_id] = { n: 0, topic: null, top: 0 });
        const k = nval(m.count, 1); o.n += k;
        if (m.topic && k > o.top) { o.top = k; o.topic = m.topic; }
      });
      const settledStrict = cid => queue.filter(i => i.chapter_id == cid && !i.rev && i.kind !== "fix").every(i => done[i.id] || !!placedDay[i.id]);
      const settled = kind === "sunday"
        ? (cid => settledStrict(cid) || !!(safeMap(inp.st)[cid] && safeMap(inp.st)[cid].started) || queue.some(i => i.chapter_id == cid && placedDay[i.id] && placedDay[i.id] < d))
        : settledStrict;
      const pool = subs.length ? subs.slice() : [];
      for (let g = 0; g < 40 && used + 20 <= target && pick.length < maxTasks && pool.length; g++) {
        let any = false;
        for (const sj of pool) {
          if (used + 20 > target || pick.length >= maxTasks) break;
          const cs = chapters.filter(c => c.subject === sj && settled(c.id) && !theoryPending(c.id, d) && !(chapterUsed[c.id] > 0))
            .sort((a, b) => (revCycle[a.id] || 0) - (revCycle[b.id] || 0)
              || ((misByCh[b.id] || {}).n || 0) - ((misByCh[a.id] || {}).n || 0)
              || nval((safeMap(inp.st)[a.id] || {}).frac, 0) - nval((safeMap(inp.st)[b.id] || {}).frac, 0)
              || nval(b.marks, 3) - nval(a.marks, 3) || nval(a.pos, 0) - nval(b.pos, 0));
          const c = cs[0]; if (!c) continue;
          let n = (revCycle[c.id] || 0) + 1, rid = "rc:" + c.id + ":" + n;
          while (done[rid] || placedDay[rid] || externalPlaced[rid]) { n++; rid = "rc:" + c.id + ":" + n; }
          revCycle[c.id] = n;
          const cm = nval(c.marks, 3) || 3, baseMins = cm >= 6 ? 30 : cm >= 4 ? 25 : 20;
          const mins = Math.min(baseMins, Math.max(20, Math.floor((target - used) / 5) * 5));
          const mi = misByCh[c.id];
          const why = revisionPrompt(c, n, mi);
          if (put({ id: rid, kind: "revise", rev: true, revIndex: 9, mins, chapter_id: c.id, subject: c.subject, cname: c.name,
            marks: cm, pos: nval(c.pos, 0), title: "Revision round — " + c.name, why })) any = true;
        }
        if (!any) break;
      }
    }

    const qpos = x => { const i = queue.indexOf(x); return i >= 0 ? i : queue.indexOf(byId[x.baseId || x.id]); };
    /* Core subjects appear first; within each subject preserve priority and task sequence. */
    const orderKind = i => i.kind === "fix" ? 0 : i.rev ? 2 : i.kind === "smock" || i.kind === "mock" ? 3 : 1;
    pick.sort((a, b) => {
      const ac = E.CORE.includes(a.subject) ? 0 : 1, bc = E.CORE.includes(b.subject) ? 0 : 1;
      return ac - bc || prioOf(a) - prioOf(b) || orderKind(a) - orderKind(b)
        || (a.chapter_id === b.chapter_id ? (qpos(a) - qpos(b)) : 0);
    });

    /* Keep subject order based on the existing personalized ranking, but
       alternate the selected subjects after their first task so a day does
       not become one exhausting block of the same subject. Each subject's
       own dependency/priority sequence stays intact. */
    const subjectQueues = [], subjectMap = new Map();
    pick.forEach(it => {
      const key = it.subject || "Other";
      let queue = subjectMap.get(key);
      if (!queue) { queue = []; subjectMap.set(key, queue); subjectQueues.push(queue); }
      queue.push(it);
    });
    const balanced = [];
    while (subjectQueues.some(queue => queue.length)) {
      subjectQueues.forEach(queue => { if (queue.length) balanced.push(queue.shift()); });
    }
    pick.splice(0, pick.length, ...balanced);

    // A roadmap task carries an ideal duration, not a mandatory clock slot.
    // Students can place it anywhere in the optional day calendar.
    const tasks = pick.map(it => taskOf(it));
    if (pick.length) pick.forEach(it => { if (it.subject) lastServed[it.subject] = d; });
    days[d] = { type: kind, tasks, cap: dayCap, used, subjects: subs.slice(), subjectLimit: subs.length };
  }

  const unplaced = queue.filter(i => !placedDay[i.id] && !i.fin && !i.rev);
  return { days, unplaced };
};

/* ---------------- full roadmap ---------------- */
E.build = function (inp) {
  inp = inp || {};
  const rk = E.subjectRank(inp), rec = E.recommend(inp);
  const hours = clamp(nval(inp.hours, rec.rec) || rec.rec, rec.min, 12);
  const mode = E.pickMode(inp, hours);
  const items = E.makeItems(inp, mode);
  const result = E.schedule(inp, items, hours, mode);
  const total = items.reduce((a, i) => a + nval(i.mins, 0), 0);
  return { days: result.days, unplaced: result.unplaced.length, mode, hours, rec, total, order: rk.order, built: inp.today };
};

/* ---------------- daily stats and human coach ---------------- */
E.dayStats = function (tasks) {
  const list = safeArr(tasks).filter(k => k.type !== "break");
  const planned = list.reduce((a, k) => a + nval(k.orig != null ? k.orig : k.mins, 0), 0);
  const completed = list.filter(k => k.done);
  const doneMins = completed.reduce((a, k) => a + nval(k.mins, 0), 0);
  // Real stopwatch time wins. For legacy completed tasks without timer data,
  // planned minutes are used only as a per-task fallback.
  const actualSeconds = list.reduce((a, k) => a + (nval(k.spent, 0) > 0 ? nval(k.spent, 0) : (k.done ? nval(k.mins, 0) * 60 : 0)), 0);
  const actualMins = Math.round(actualSeconds / 60);
  return {
    n: list.length, done: completed.length, plannedMins: planned, doneMins,
    spentMins: actualMins, actualMins,
    pct: list.length ? Math.round(completed.length / list.length * 100) : 0,
    missed: list.filter(k => !k.done)
  };
};
E.coach = function (stats, ctx) {
  stats = stats || { n: 0, done: 0, doneMins: 0, pct: 0, missed: [] };
  ctx = ctx || {};
  const name = ctx.name ? ctx.name + ", " : "";
  if (!stats.n) return "You had no study task today. That is okay, a rest day is fine. Tomorrow, start with one small task.";
  const missed = safeArr(stats.missed).slice(0, 3).map(k => k.title).join("; ");
  if (stats.pct === 100) return "Brilliant" + (ctx.name ? ", " + ctx.name : "") + "! You finished every task today. Take a good break now. Studying a little every day is better than studying too much one day.";
  if (stats.pct >= 70) return name + "good work! You finished " + stats.done + " of " + stats.n + " tasks. The rest can move to a free slot, so nothing is lost.";
  if (stats.pct >= 30) return name + "some tasks are still left (" + missed + "). That is okay, it is not a failure. Your next plan will make time for them.";
  if (stats.done === 0) return name + "today did not go as planned. Do not try to finish everything at once. Start tomorrow with the most important task.";
  return name + "you finished " + stats.done + " of " + stats.n + " tasks. Your plan can adjust for the rest. Try a lighter plan or a little more time tomorrow.";
};

/* ---------------- mistake explanations and patterns ---------------- */
E.reason = function (m) {
  m = m || {};
  const type = String(m.qtype || "").toLowerCase();
  if (m.picked == null || m.picked < 0) return "You left this blank. Maybe you ran short of time or were not sure. Write down what is given in the question, then pick a method.";
  if (/num|calc/.test(type)) return "Maybe a small slip in calculation or formula. Write the formula, solve step by step and check the units and signs.";
  if (/app|case|data/.test(type)) return "This is an application question. You may know the concept, but you need practice in using it step by step.";
  if (/diag|fig/.test(type)) return "This is a diagram question. Draw it again from memory and label every part.";
  if (/fact|recall|def/.test(type)) return "You forgot this fact. Write it as a short question-answer note and revise it tomorrow.";
  return "You may not have understood this topic well. Read it again, explain it aloud without notes, then try a similar question.";
};
E.patterns = function (list) {
  list = safeArr(list);
  const out = [], n = list.length;
  if (n < 2) return out;
  const count = f => {
    const m = {};
    list.forEach(x => { const k = f(x); if (k) m[k] = (m[k] || 0) + 1; });
    return Object.keys(m).map(k => [k, m[k]]).sort((a, b) => b[1] - a[1]);
  };
  const topics = count(x => x.topic), types = count(x => String(x.qtype || "").toLowerCase());
  const chapters = count(x => x.chapter_name), unanswered = list.filter(x => x.picked == null || x.picked < 0).length;
  if (topics[0] && topics[0][1] >= 2) out.push({ k: "topic", t: "Weak topic: " + topics[0][0], d: topics[0][1] + " of your " + n + " mistakes are from this topic.", fix: "Read this topic again, redo the missed questions, and try one similar question later." });
  if (types[0] && types[0][0] && types[0][1] / n >= .5 && types[0][1] >= 2) out.push({ k: "type", t: "You get these questions wrong: " + types[0][0], d: Math.round(types[0][1] / n * 100) + "% of your mistakes are " + types[0][0] + " questions.", fix: "Practise this type of question in short timed sets and write your steps." });
  if (chapters[0] && chapters[0][1] >= 3) out.push({ k: "chapter", t: "Chapter that needs help: " + chapters[0][0], d: chapters[0][1] + " mistakes are from this chapter.", fix: "Revise this chapter properly, then retake its quiz or mock." });
  if (unanswered >= 2) out.push({ k: "time", t: "Questions left blank", d: unanswered + " questions were left blank.", fix: "Practise with a timer. Write what is given first, and try every question." });
  return out;
};

/* ---------------- topic-wise analysis ---------------- */
E.topicStats = function (items, subject, year) {
  items = safeArr(items);
  const rows = items.filter(i => i.subject === subject && i.topic && (!year || i.year == year));
  const map = {};
  rows.forEach(r => {
    const t = map[r.topic] || (map[r.topic] = { topic: r.topic, n: 0, marks: 0, years: {} });
    t.n++;
    t.marks += nval(r.marks, 0);
    if (r.year != null) t.years[r.year] = (t.years[r.year] || 0) + 1;
  });
  const topics = Object.keys(map).map(k => map[k]).sort((a, b) => b.n - a.n || b.marks - a.marks);
  const years = Array.from(new Set(items.filter(i => i.subject === subject && i.year).map(i => i.year))).sort((a, b) => b - a);
  return { topics, years, total: rows.length };
};

if (typeof module !== "undefined" && module.exports) module.exports = E;
else root.ENG = E;
})(typeof window !== "undefined" ? window : globalThis);

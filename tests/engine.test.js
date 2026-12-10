"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { E, SUBJECTS, makeChapters, fullContent, makeInput, kindOf, allTasks } = require("./helpers.js");

const PRACTICE_OR_TEST = ["pyq", "sample", "quiz", "mock"];
const chapterTasks = (res, cid) => allTasks(res).filter(t => t.chapter_id == cid);

test("planner subjects: only Maths, Science and SST appear in a roadmap", () => {
  const res = E.build(makeInput({ n: 3 }));
  const subs = new Set(allTasks(res).map(t => t.subject).filter(Boolean));
  assert.deepEqual([...subs].sort(), [...SUBJECTS].sort());
  assert.ok(![...subs].some(s => /english|hindi/i.test(s)));
});

test("S1 fresh student: theory comes first; no PYQ/sample/quiz/mock before that chapter's theory", () => {
  const res = E.build(makeInput({ n: 4 })), tasks = allTasks(res);
  assert.equal(tasks.length > 0, true);
  const firstDay = Object.keys(res.days).sort()[0];
  assert.ok(res.days[firstDay].tasks.filter(t => t.type !== "break").every(t => ["theory", "mindmap"].includes(kindOf(t))), "day 1 contains only theory-type work");
  for (const cid of new Set(tasks.map(t => t.chapter_id))) {
    const ct = chapterTasks(res, cid), theoryDays = ct.filter(t => kindOf(t) === "theory").map(t => t.day);
    if (!theoryDays.length) continue;
    const lastTheory = theoryDays.sort().pop();
    ct.filter(t => PRACTICE_OR_TEST.includes(kindOf(t))).forEach(t => assert.ok(t.day > lastTheory, `chapter ${cid}: ${kindOf(t)} on ${t.day} must be after theory ${lastTheory}`));
  }
});

test("revision is never planned before the chapter has any theory/practice earlier", () => {
  const res = E.build(makeInput({ n: 4 }));
  for (const cid of new Set(allTasks(res).map(t => t.chapter_id))) {
    const ct = chapterTasks(res, cid), rev = ct.filter(t => kindOf(t) === "revise"), learn = ct.filter(t => ["theory", "pyq", "sample"].includes(kindOf(t)));
    if (!rev.length || !learn.length) continue;
    const firstRev = rev.map(t => t.day).sort()[0], firstLearn = learn.map(t => t.day).sort()[0];
    assert.ok(firstRev > firstLearn, `chapter ${cid}: revision ${firstRev} must follow learning ${firstLearn}`);
  }
});

test("Sundays hold only revision / mock / mistake-fix / carried work, never new theory", () => {
  const res = E.build(makeInput({ n: 4 }));
  const sundays = Object.keys(res.days).filter(d => E.dow(d) === 0);
  assert.ok(sundays.length > 3);
  sundays.forEach(d => (res.days[d].tasks || []).filter(t => t.type !== "break").forEach(t => {
    assert.ok(["revise", "mock", "fix", "catchup"].includes(kindOf(t)) || t.deferred, `Sunday ${d} has ${kindOf(t)} ${t.id}`);
  }));
});

test("task ids are unique across the whole roadmap and no day exceeds capacity", () => {
  const inp = makeInput({ n: 4, inp: { hours: 3 } }), res = E.build(inp), ids = allTasks(res).map(t => t.id);
  assert.equal(new Set(ids).size, ids.length, "duplicate task ids");
  Object.keys(res.days).forEach(d => { const mins = (res.days[d].tasks || []).filter(t => t.type !== "break").reduce((a, t) => a + t.mins, 0); const limit = E.dow(d) === 0 ? E.sundayCap(res.hours * 60) : res.hours * 60; assert.ok(mins <= limit + 60, `${d} has ${mins} min for ${res.hours}h`); });
});

test("S6 non-linear progress: ticked chapters get no theory, untouched ones do", () => {
  const chapters = makeChapters(4), ticks = { 1: { started: true, notes: true, video: true, mindmap: true }, 3: { started: true, notes: true, video: true, mindmap: true }, 6: { started: true, notes: true } };
  const res = E.build(makeInput({ chapters, ticks }));
  [1, 3].forEach(cid => assert.equal(chapterTasks(res, cid).filter(t => kindOf(t) === "theory").length, 0, `chapter ${cid} theory already done`));
  assert.ok(chapterTasks(res, 2).some(t => kindOf(t) === "theory"), "chapter 2 (skipped) still needs theory");
  assert.ok(chapterTasks(res, 1).some(t => kindOf(t) === "pyq"), "chapter 1 moves on to practice");
});

test("theory gate: core mode = Notes OR video; all mode = every uploaded resource", () => {
  const c = makeChapters(1)[0], content = { notes: true, video: true, mindmap: true };
  const st = (ticks, gate) => E.chapterState({ ticks: () => ticks, content: () => content, quizzes: [], mocks: [], attempts: [], gate }, c);
  assert.equal(st({ notes: true }, "core").theoryDone, true);
  assert.equal(st({ video: true }, "core").theoryDone, true);
  assert.equal(st({ mindmap: true }, "core").theoryDone, false, "mind map alone is not core theory");
  assert.equal(st({ started: true }, "core").theoryDone, false, "just opening/starting is not completion");
  assert.equal(st({ notes: true }, "all").theoryDone, false);
  assert.equal(st({ notes: true, video: true, mindmap: true }, "all").theoryDone, true);
  assert.equal(E.chapterState({ ticks: () => ({}), content: () => ({}), quizzes: [], mocks: [], attempts: [], gate: "core" }, c).theoryDone, false, "no uploads: needs the self-study tick");
  assert.equal(E.chapterState({ ticks: () => ({ theory_external_done: true }), content: () => ({}), quizzes: [], mocks: [], attempts: [], gate: "core" }, c).theoryDone, true);
});

test("playlist: a 3h playlist is cut across several days and every minute is planned (never one short 'whole playlist' task)", () => {
  const chapters = makeChapters(1), content = fullContent(chapters, { 1: { notes: false, mindmap: false, videos: [{ id: 77, mins: 180, pl: true, title: "PL" }] } });
  const res = E.build(makeInput({ chapters, content, inp: { defaultPlaylist: true } })), th = allTasks(res).filter(t => t.chapter_id == 1 && kindOf(t) === "theory");
  assert.ok(new Set(th.map(t => t.day)).size >= 2, "spread over " + new Set(th.map(t => t.day)).size + " day(s)");
  assert.equal(th.reduce((a, t) => a + t.mins, 0), 180, "all 180 playlist minutes are planned");
  const lastTheory = th.map(t => t.day).sort().pop();
  allTasks(res).filter(t => t.chapter_id == 1 && PRACTICE_OR_TEST.includes(kindOf(t))).forEach(t => assert.ok(t.day > lastTheory, "practice waits for the final playlist session"));
});

test("switching playlist -> one-shot shrinks the plan and keeps ticked progress", () => {
  const chapters = makeChapters(1), content = fullContent(chapters, { 1: { notes: false, mindmap: false, videos: [{ id: 1, mins: 180, pl: true }, { id: 2, mins: 60, pl: false }] } });
  const total = vpref => E.makeItems(makeInput({ chapters, content, inp: { vpref, defaultPlaylist: true } }), "full").filter(i => i.kind === "theory" && i.chapter_id == 1).reduce((a, i) => a + i.mins, 0);
  assert.ok(total({ 1: "oneshot" }) < total({ 1: "playlist" }));
  const done = E.makeItems(makeInput({ chapters, content, ticks: { 1: { video: true } } }), "full").filter(i => i.kind === "theory" && i.chapter_id == 1);
  assert.equal(done.length, 0, "video already ticked: nothing re-planned");
});

test("unknown playlist duration is flagged as an estimate, not invented as exact", () => {
  const chapters = makeChapters(1), content = fullContent(chapters, { 1: { notes: false, mindmap: false, videos: [{ id: 5, mins: null, pl: true }] } });
  const it = E.makeItems(makeInput({ chapters, content, inp: { defaultPlaylist: true } }), "full").find(i => i.kind === "theory");
  assert.equal(it.video.est, true);
});

test("hours below the recommended pace never silently make an impossible plan: build clamps to the safe minimum", () => {
  const inp = makeInput({ n: 6, inp: { examStart: "2026-12-20", hours: 1 } }), rec = E.recommend(inp), res = E.build(inp);
  assert.ok(res.hours >= rec.min, "hours " + res.hours + " >= minimum " + rec.min);
  assert.ok(res.unplaced >= 0);
});

test("over-capacity: unplaced work is reported, not silently dropped", () => {
  const res = E.build(makeInput({ n: 8, inp: { examStart: "2026-12-12", hours: 2 } }));
  assert.equal(typeof res.unplaced, "number");
  assert.ok(res.total > 0);
});

test("S4 missed theory stays unfinished and its dependents stay behind it", () => {
  const inp = makeInput({ n: 2 }), first = E.build(inp), th = allTasks(first).filter(t => t.chapter_id == 1 && kindOf(t) === "theory"), missedId = th[0].id;
  const again = E.build(makeInput({ n: 2, inp: { missed: { [missedId]: true } } })), ct = chapterTasks(again, 1);
  assert.ok(ct.some(t => t.id === missedId), "missed task is carried forward (not discarded)");
  const lastTheory = ct.filter(t => kindOf(t) === "theory").map(t => t.day).sort().pop();
  ct.filter(t => PRACTICE_OR_TEST.includes(kindOf(t))).forEach(t => assert.ok(t.day > lastTheory, "dependents stay after the carried theory"));
});

test("S5 theory finished early: practice for that chapter appears", () => {
  const ticks = { 1: { started: true, notes: true, video: true, mindmap: true } }, res = E.build(makeInput({ n: 2, ticks }));
  assert.ok(chapterTasks(res, 1).some(t => kindOf(t) === "pyq"));
});

test("exam within a week: compressed strategy (no slow full cycle)", () => {
  const inp = makeInput({ n: 3, inp: { examStart: "2026-12-06" } });
  assert.equal(E.pickMode(inp, 4), "crisis");
});

/* ---------- badges ---------- */
const quizzes = [{ id: 11, chapter_id: 1, level: "Easy", counts: true }, { id: 12, chapter_id: 1, level: "Moderate", counts: true }, { id: 13, chapter_id: 1, level: "Hard", counts: true }, { id: 99, chapter_id: 1, level: "Easy", counts: false }];
const mocks = [{ id: 21, chapter_id: 1, kind: "chapter", counts: true }];
const done = { notes: true, video: true, mindmap: true, pyq: true, sample: true };
const badge = (attempts, over) => E.chapterState({ ticks: () => done, content: () => ({ notes: true, video: true, mindmap: true, pyq: true, sample: true }), quizzes, mocks, attempts, ...over }, { id: 1 });
const at = (kind, id, pct, extra) => Object.assign({ kind, ref_id: id, score_pct: pct }, extra);

test("default thresholds are Easy 85, Moderate 70, Hard 60, Mock 70, Mastery 90", () => { assert.deepEqual(E.TH, { easy: 85, moderate: 70, hard: 60, mock: 70, master: 90 }); });
test("learning and practice phase badges", () => {
  const c = { id: 1 }, mk = (ticks) => E.chapterState({ ticks: () => ticks, content: () => ({ notes: true, video: true, mindmap: true, pyq: true, sample: true }), quizzes, mocks, attempts: [] }, c);
  assert.equal(mk({}).badge, "explorer"); assert.equal(mk({ notes: true }).badge, "practitioner");
});
test("below minimum when one required assessment misses its threshold", () => {
  assert.equal(badge([at("quiz", 11, 90), at("quiz", 12, 90), at("quiz", 13, 59), at("mock", 21, 95)]).badge, "below");
  assert.equal(badge([at("quiz", 11, 90), at("quiz", 12, 90), at("quiz", 13, 90)]).badge, "below", "missing mock attempt is not passing");
});
test("qualified when all minimums met but not 90 everywhere", () => {
  assert.equal(badge([at("quiz", 11, 85), at("quiz", 12, 70), at("quiz", 13, 60), at("mock", 21, 70)]).badge, "qualified");
});
test("mastered needs >=90 in EVERY category, an average of 90 is not enough", () => {
  assert.equal(badge([at("quiz", 11, 100), at("quiz", 12, 100), at("quiz", 13, 100), at("mock", 21, 100)]).badge, "mastered");
  const avg90 = badge([at("quiz", 11, 100), at("quiz", 12, 100), at("quiz", 13, 100), at("mock", 21, 60)]);
  assert.equal(avg90.badge, "below"); assert.notEqual(avg90.badge, "mastered");
  assert.equal(badge([at("quiz", 11, 100), at("quiz", 12, 100), at("quiz", 13, 89.9), at("mock", 21, 100)]).badge, "qualified");
});
test("only admin-designated (counts=true) assessments count; an extra practice quiz cannot replace a required one", () => {
  assert.equal(badge([at("quiz", 99, 100), at("quiz", 12, 90), at("quiz", 13, 90), at("mock", 21, 90)]).badge, "below", "undesignated Easy quiz 99 does not satisfy Easy");
});
test("retake policy: best score counts, earlier attempts are never erased", () => {
  const attempts = [at("quiz", 11, 40), at("quiz", 11, 95), at("quiz", 12, 90), at("quiz", 13, 90), at("mock", 21, 90)];
  assert.equal(badge(attempts).badge, "mastered"); assert.equal(attempts.length, 5);
});
test("late attempts (submitted after the time limit) do not count towards badges", () => {
  assert.equal(badge([at("quiz", 11, 100, { late: true }), at("quiz", 12, 90), at("quiz", 13, 90), at("mock", 21, 90)]).badge, "below");
});


test("v8.3: a mistake that is not due yet is not scheduled before its repeat date", () => {
  const inp = makeInput({ n: 3 });
  const ch = inp.chapters[0];
  const due = E.add(inp.today, 3);
  inp.mistakes = [{ chapter_id: ch.id, topic: "Triangles", count: 2, maxId: 77, due }];
  const res = E.build(inp);
  const fixes = Object.keys(res.days).flatMap(d => (res.days[d].tasks || []).filter(t => String(t.id).startsWith("fix:")).map(t => ({ d, t })));
  assert.ok(fixes.length >= 1, "the repeat is still planned");
  fixes.forEach(f => assert.ok(f.d >= due, "fix task " + f.t.id + " on " + f.d + " is before its due date " + due));
  inp.mistakes = [{ chapter_id: ch.id, topic: "Triangles", count: 2, maxId: 77, due: inp.today }];
  const res2 = E.build(inp);
  const early = Object.keys(res2.days).flatMap(d => (res2.days[d].tasks || []).filter(t => String(t.id).startsWith("fix:")).map(() => d)).sort()[0];
  assert.ok(early && early < due, "a mistake due today is planned before the later date: " + early);
});

test("Sunday is a longer day: 1.5x the weekday hours, at most 3 extra hours, never below a weekday", () => {
  assert.equal(E.sundayCap(120), 180);
  assert.equal(E.sundayCap(180), 270);
  assert.equal(E.sundayCap(360), 540);
  assert.equal(E.sundayCap(480), 660);
  assert.equal(E.sundayCap(120, 5), 300);
  assert.equal(E.sundayCap(240, 2), 240);
  const res = E.build(makeInput({ n: 4, inp: { hours: 3 } }));
  Object.keys(res.days).forEach(d => assert.equal(res.days[d].cap, E.dow(d) === 0 ? 270 : 180, d));
  const sun = Object.keys(res.days).find(d => E.dow(d) === 0);
  assert.equal(res.days[sun].cap, 270);
});

test("Sunday order: the full mock and chapter mocks come before revision, and a 3 hour full mock fits", () => {
  const chapters = makeChapters(4), content = fullContent(chapters);
  chapters.forEach(c => { content[c.id].quizzes = ["easy", "moderate", "hard"].map((l, i) => ({ id: c.id * 10 + i, level: l, mins: [30, 40, 50][i], counts: true })); content[c.id].mocks = [{ id: c.id * 100, mins: 60, counts: true, kind: "chapter" }]; });
  const res = E.build(makeInput({ n: 4, chapters, content, inp: { hours: 3, fullMocks: { Mathematics: [{ id: 9001, mins: 180, title: "Maths full mock 1" }], Science: [{ id: 9002, mins: 180, title: "Science full mock 1" }] } } }));
  const suns = Object.keys(res.days).filter(d => E.dow(d) === 0), withFull = suns.filter(d => res.days[d].tasks.some(t => String(t.id).startsWith("smock:")));
  assert.ok(withFull.length >= 3, "full mocks reach Sundays");
  withFull.forEach(d => {
    const t = res.days[d].tasks, used = t.reduce((a, x) => a + x.mins, 0);
    assert.ok(used <= res.days[d].cap, `${d} uses ${used} of ${res.days[d].cap}`);
    assert.equal(t.find(x => String(x.id).startsWith("smock:")).mins, 180);
  });
});

test("Sunday never plans a chapter mock before that chapter's theory is finished", () => {
  const chapters = makeChapters(4), content = fullContent(chapters);
  chapters.forEach(c => { content[c.id].mocks = [{ id: c.id * 100, mins: 60, counts: true, kind: "chapter" }]; });
  const res = E.build(makeInput({ n: 4, chapters, content, inp: { hours: 2 } })), tasks = allTasks(res);
  tasks.filter(t => kindOf(t) === "mock").forEach(m => {
    const theory = tasks.filter(t => t.chapter_id == m.chapter_id && (kindOf(t) === "theory" || kindOf(t) === "mindmap")).map(t => t.day);
    assert.ok(theory.every(day => day < m.day), `mock ${m.id} on ${m.day} before theory ${theory}`);
  });
});

test("Mocks are Sunday-only: no mock of any kind on a normal weekday", () => {
  const chapters = makeChapters(4), content = fullContent(chapters);
  chapters.forEach(c => { content[c.id].mocks = [{ id: c.id * 100, mins: 60, counts: true, kind: "chapter" }]; });
  const res = E.build(makeInput({ n: 4, chapters, content, inp: { hours: 3, fullMocks: { Mathematics: [{ id: 9001, mins: 180, title: "Maths full mock 1" }] } } }));
  const mocks = allTasks(res).filter(t => kindOf(t) === "mock");
  assert.ok(mocks.length > 0, "mocks are planned at all");
  mocks.forEach(m => assert.ok(E.dow(m.day) === 0 || res.days[m.day].type === "final", `mock ${m.id} on ${m.day} (${res.days[m.day].type})`));
});

test("A chapter mock comes only after that chapter's theory AND practice (PYQ, sample) are finished", () => {
  const chapters = makeChapters(4), content = fullContent(chapters);
  chapters.forEach(c => { content[c.id].mocks = [{ id: c.id * 100, mins: 60, counts: true, kind: "chapter" }]; });
  const res = E.build(makeInput({ n: 4, chapters, content, inp: { hours: 2 } })), tasks = allTasks(res);
  tasks.filter(t => kindOf(t) === "mock").forEach(m => {
    const before = tasks.filter(t => t.chapter_id == m.chapter_id && ["theory", "mindmap", "pyq", "sample"].includes(kindOf(t))).map(t => t.day);
    assert.ok(before.length > 0 && before.every(day => day < m.day), `mock ${m.id} on ${m.day} needs theory and practice first: ${before}`);
  });
});

test("A full mock is planned only once the subject's whole syllabus (theory + practice, every chapter) is done", () => {
  const chapters = makeChapters(4), content = fullContent(chapters);
  const res = E.build(makeInput({ n: 4, chapters, content, inp: { hours: 3, fullMocks: { Mathematics: [{ id: 9001, mins: 180, title: "Maths full mock 1" }] } } })), tasks = allTasks(res);
  const fulls = tasks.filter(t => String(t.id).startsWith("smock:"));
  fulls.forEach(f => {
    const syllabus = tasks.filter(t => t.subject === f.subject && ["theory", "mindmap", "pyq", "sample"].includes(kindOf(t))).map(t => t.day);
    assert.ok(syllabus.every(day => day < f.day), `full mock ${f.id} on ${f.day} before syllabus end ${syllabus.sort().pop()}`);
  });
  assert.ok(!tasks.some(t => String(t.id).startsWith("smock:") && t.subject !== "Mathematics"), "only the subject that has a full mock uploaded gets one");
});

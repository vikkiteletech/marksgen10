"use strict";
/* Loads insight.js in a stub browser and checks the snapshot modal, coach note and weekly numbers against a known server payload. */
const test = require("node:test"), assert = require("node:assert/strict"), vm = require("vm"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const O = require("../opday.js");
const TODAY = O.dayKey(Date.now()), D1 = O.addDays(TODAY, -1), D2 = O.addDays(TODAY, -2), D3 = O.addDays(TODAY, -3);
const day = (d, over) => Object.assign({ v: 2, day: d, frozen: true, planned_tasks: 4, planned_mins: 200, done_tasks: 2, done_planned_mins: 90, actual_secs_completed: 5400, actual_secs_partial: 600, chapter_secs: { 1: 3600, 2: 2400 },
  by_type: { learn: { planned_mins: 120, actual_secs: 4800 }, practice: { planned_mins: 80, actual_secs: 1200 } }, counts: { done: 2, partial: 1, deferred: 0, emergency: 0, missed: 1, pending: 0 },
  tasks: [{ id: "a", title: "Learn Real Numbers", type: "theory", mins: 60, state: "done", secs: 3600 }, { id: "b", title: "Learn Polynomials", type: "theory", mins: 60, state: "done", secs: 1800 },
          { id: "c", title: "PYQ Real Numbers", type: "pyq", mins: 40, state: "partial", secs: 600 }, { id: "d", title: "Sample paper 1", type: "sample", mins: 40, state: "missed", secs: 0 }] }, over || {});
function load(payload) {
  const noop = () => { }, shown = [];
  const sb = { rpc: async n => ({ data: n === "analytics_days" ? payload : {}, error: null }), from: () => ({ select: () => ({ gte: async () => ({ data: [] }), eq: () => ({ order: async () => ({ data: [] }) }) }) }) };
  const E = require("../engine.js");
  const CH = { sb, $: () => null, $$: () => [], esc: s => String(s), S: ["Mathematics", "Science", "Social Science"], D: { ch: [], quiz: [], mock: [], at: [], mis: [], tk: {}, prof: { full_name: "Asha Verma" } }, V: {}, AF: {}, A: {}, I: () => "", tt: noop, st: (k, d) => d, modal: h => shown.push(h), closeModal: noop, pgh: () => "", tween: noop, who: async () => { }, WR: null,
    chap: id => ({ id, name: "Chapter " + id, pos: id, subject: "Mathematics" }), LN: { badge: () => "", animateBars: noop, st: () => ({}) }, PN: { plans: () => [], load: async () => { } }, planDay: () => TODAY, date: noop };
  const ctx = vm.createContext({ window: { OPDAY: O, ENG: E, CH, addEventListener: noop, innerWidth: 1200 }, CH, document: { addEventListener: noop, querySelector: () => null }, localStorage: { getItem: () => null, setItem: noop }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: noop, console, Date, JSON, Math, Promise, Intl, performance });
  vm.runInContext(fs.readFileSync(path.join(root, "insight.js"), "utf8"), ctx, { filename: "insight.js" });
  return { CH, shown };
}
const payload = { days: [day(D3), day(D2, { done_tasks: 0, counts: { done: 0, partial: 0, deferred: 0, emergency: 0, missed: 4, pending: 0 }, actual_secs_completed: 0, actual_secs_partial: 0, chapter_secs: {}, by_type: {}, tasks: [{ id: "x", title: "Missed one", type: "theory", mins: 30, state: "missed", secs: 0 }] }),
  day(D1, { done_tasks: 0, counts: { done: 0, partial: 0, deferred: 0, emergency: 0, missed: 4, pending: 0 }, actual_secs_completed: 0, actual_secs_partial: 0, chapter_secs: {}, by_type: {}, tasks: [] }),
  day(TODAY, { frozen: false, done_tasks: 1, counts: { done: 1, partial: 0, deferred: 1, emergency: 0, missed: 0, pending: 2 }, actual_secs_completed: 1800, actual_secs_partial: 0, tasks: [{ id: "t1", title: "Learn Today", type: "theory", mins: 30, state: "done", secs: 1800 }, { id: "t2", title: "Moved task", type: "pyq", mins: 30, state: "deferred", secs: 0 }] })], attempts: [] };

test("insight.js loads and exposes the analytics helpers", () => { const { CH } = load(payload); assert.equal(typeof CH.ANX.snapBody, "function"); });
test("server numbers: logged time is timer time only (never planned time)", async () => {
  const { CH } = load(payload); assert.equal(await CH.ANX.loadAN(), true);
  const k = CH.ANX.stShape(payload.days[0]); assert.equal(k.actualMins, 100, "5400s completed + 600s partial = 100 min"); assert.equal(k.plannedMins, 200); assert.equal(k.done, 2); assert.equal(k.pct, 50);
  const none = CH.ANX.stShape(payload.days[2]); assert.equal(none.actualMins, 0, "a day with no timer has 0 logged minutes even though 200 were planned");
});
test("snapshot modal shows the four required blocks with honest wording", async () => {
  const { CH } = load(payload); await CH.ANX.loadAN(); const html = CH.ANX.snapBody(D3);
  assert.match(html, /Planned vs what you did/); assert.match(html, /Where your time went/); assert.match(html, /Your coach says/); assert.match(html, /Time you gave each chapter/);
  assert.match(html, /Sample paper 1/, "the missed task is named"); assert.match(html, /missed/); assert.match(html, /not measured/, "untracked time is explained, not invented");
  assert.match(html, /Chapter 1/); assert.match(html, /60m/, "chapter 1 has 60 minutes");
});
test("coach note is specific, accurate and not fabricated", async () => {
  const { CH } = load(payload); await CH.ANX.loadAN();
  const t3 = CH.ANX.snapCoach(D3, CH.ANX.stShape(payload.days[0])); assert.match(t3, /2 of 4 tasks/); assert.match(t3, /100m|1h 40m/); assert.match(t3, /Sample paper 1/); assert.match(t3, /carried forward/);
  const t2 = CH.ANX.snapCoach(D2, CH.ANX.stShape(payload.days[1])); assert.match(t2, /no task was finished/i); assert.match(t2, /nothing was deleted/);
  assert.ok(!/great job|amazing|fantastic/i.test(t3 + t2), "no generic praise");
});
test("coach mentions the roadmap question only after repeated low days, and says the student chooses", async () => {
  const { CH } = load(payload); await CH.ANX.loadAN();
  const t1 = CH.ANX.snapCoach(D1, CH.ANX.stShape(payload.days[2])); assert.match(t1, /keep or adjust/); assert.match(t1, /nothing changes by itself/);
  const t3 = CH.ANX.snapCoach(D3, CH.ANX.stShape(payload.days[0])); assert.ok(!/keep or adjust/.test(t3), "one ordinary day does not trigger it");
});
test("live day wording differs from a finished day and lists what is still ahead", async () => {
  const { CH } = load(payload); await CH.ANX.loadAN(); const t = CH.ANX.snapCoach(TODAY, CH.ANX.stShape(payload.days[3]));
  assert.match(t, /so far today/); assert.match(t, /2 still ahead/); assert.match(t, /later button/);
  assert.match(CH.ANX.snapBody(TODAY), /Still to do/);
});
test("if the server call fails the page says so instead of showing guessed numbers", async () => {
  const { CH } = load({ error: "login" }); assert.equal(await CH.ANX.loadAN(), false); assert.deepEqual([...CH.ANX.planDays()], []);
});

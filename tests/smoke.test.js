"use strict";
/* Loads planner.js in a stub browser environment to catch ReferenceErrors/TypeErrors at load time and exercises the pure parts. */
const test = require("node:test"), assert = require("node:assert/strict"), vm = require("vm"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
function load() {
  const calls = [], store = {};
  const noop = () => { };
  const sb = { rpc: async (n, a) => { calls.push([n, a]); return { data: n === "planner_clock" ? { now: new Date(Date.now() + 5000).toISOString() } : { }, error: null }; }, from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: [] }), gte: () => ({ order: async () => ({ data: [] }) }) }) }) }) };
  const CH = { sb, $: noop, $$: () => [], esc: s => String(s), S: ["Mathematics", "Science", "Social Science", "English", "Hindi"], D: { ch: [], vid: [], quiz: [], mock: [], at: [], mis: [], tk: {}, user: { id: "u" }, prof: {} }, V: noop, AF: {}, A: {}, I: () => "", tt: noop, st: (k, d) => d, vis: () => [], byId: noop, chap: noop, pgh: () => "", date: noop, modal: noop, closeModal: noop, pad: n => String(n).padStart(2, "0"), tween: noop, LN: { refresh: noop, st: () => ({}), content: () => ({ videos: [] }), animateBars: noop }, who: async () => { } };
  const LOC = { hash: "#/home", replace: function (h) { this.hash = h } }; CH.__loc = LOC;
  const win = { OPDAY: require("../opday.js"), ENG: require("../engine.js"), CH, addEventListener: noop, matchMedia: () => ({ matches: false }) };
  const ctx = vm.createContext({ window: win, CH, document: { addEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({}), body: { classList: { add: noop, remove: noop } } }, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v }, removeItem: k => { delete store[k] } }, location: LOC, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: noop, requestAnimationFrame: noop, performance, Intl, console, Date, JSON, Math, Promise, navigator: {}, Notification: undefined });
  vm.runInContext(fs.readFileSync(path.join(root, "planner.js"), "utf8"), ctx, { filename: "planner.js" });
  return { CH, calls, store };
}
test("planner.js loads without errors in a stub browser and exposes the planner API", () => {
  const { CH } = load(); assert.equal(typeof CH.PN.phase, "function"); assert.equal(typeof CH.PN.focusSync, "function"); assert.equal(typeof CH.daily, "function"); assert.equal(typeof CH.afterAttempt, "function"); assert.equal(typeof CH.lock, "function");
});
test("planner clock uses the 08:00 IST day and aligns to the server clock", async () => {
  const { CH } = load(), O = require("../opday.js");
  await CH.PN.syncClock(); assert.ok(Math.abs(CH.PN.skew - 5000) < 1500, "skew " + CH.PN.skew);
  assert.equal(CH.planDay(), O.dayKey(Date.now() + CH.PN.skew));
});
test("route lock uses the focus hint after a reload (server state replaces it once synced)", () => {
  const { CH, store } = load(); store.ch_focus_hint = JSON.stringify({ day: CH.planDay(), id: "t1", cid: 5, subject: "Science", res: {}, type: "theory" });
  CH.D.tk = {}; let msg = ""; CH.tt = m => { msg = m };
  assert.equal(CH.lock("#/home"), true, "unrelated page is locked while a task is running");
  assert.equal(CH.lock("#/planner"), false, "the planner itself stays open");
  assert.equal(CH.lock("#/t/notesgen~5"), false, "AI tools for the task's chapter stay open");
  CH.__loc.hash = "#/home"; assert.equal(CH.lock("#/t/notesgen~9"), true, "AI tools for another chapter are locked");
});

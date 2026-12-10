"use strict";
/* v9.3: the admin AI assistant must never silently drop PDFs from a plan. Pure Node, no network. */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const W = require("../api/_writing.js"), { normChat, chatPrompt, BULK_MAX } = W._test;
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const quiz = n => Array.from({ length: n }, (_, i) => ({ i, k: "quiz", lv: ["Easy", "Moderate", "Hard"][i % 3], s: "Social Science", c: 1 + (i % 22), u: false }));
const up = n => Array.from({ length: n }, (_, i) => ({ i, ty: "Notes", s: "Science", c: 2, y: null }));

test("66 quiz PDFs in the AI's plan are all kept (this was cut to 40 before)", () => {
  const o = normChat({ reply: "ok", actions: [{ type: "import_questions", items: quiz(66) }] }, 66);
  assert.equal(o.actions[0].items.length, 66);
  assert.deepEqual([o.stats.asked, o.stats.kept], [66, 66]);
});
test("uploads and quiz imports share the same cap, and the cap is reported, never silent", () => {
  assert.equal(BULK_MAX, 150);
  const a = normChat({ reply: "ok", actions: [{ type: "import_questions", items: quiz(200) }] }, 200);
  const b = normChat({ reply: "ok", actions: [{ type: "upload", items: up(200) }] }, 200);
  assert.equal(a.actions[0].items.length, 150); assert.equal(b.actions[0].items.length, 150);
  assert.ok(a.stats.asked > a.stats.kept && b.stats.asked > b.stats.kept, "stats show that items were left out");
});
test("items that are invalid are counted as lost, not hidden", () => {
  const items = quiz(10); items[3].s = "Klingon"; items[5].k = "essay"; items[7].i = 999;
  const o = normChat({ reply: "ok", actions: [{ type: "import_questions", items }] }, 10);
  assert.equal(o.actions[0].items.length, 7); assert.equal(o.stats.asked - o.stats.kept, 3);
});
test("a file listed twice is planned once", () => {
  const items = quiz(5).concat(quiz(5));
  assert.equal(normChat({ reply: "ok", actions: [{ type: "import_questions", items }] }, 5).actions[0].items.length, 5);
});
test("'add the remaining files' can never bring back files that are already planned or done", () => {
  const skip = new Set(Array.from({ length: 40 }, (_, i) => i));
  const o = normChat({ reply: "ok", actions: [{ type: "import_questions", items: quiz(66) }] }, 66, { skip });
  assert.equal(o.actions[0].items.length, 26); assert.ok(o.actions[0].items.every(x => x.i >= 40));
  assert.deepEqual([o.stats.asked, o.stats.kept], [26, 26], "skipped files are not reported as lost");
  const none = normChat({ reply: "ok", actions: [{ type: "import_questions", items: quiz(40) }] }, 66, { skip });
  assert.equal(none.actions.length, 0);
});
test("a fourth plan in one reply is reported", () => {
  const act = { type: "upload", items: up(2) };
  const o = normChat({ reply: "ok", actions: [act, act, act, act] }, 2);
  assert.equal(o.actions.length, 3); assert.equal(o.stats.actionsDropped, 1);
});
test("edit_file and plain answers still work", () => {
  const o = normChat({ reply: "Done", actions: [{ type: "edit_file", id: 5, set: { y: 2025, ty: "PYQ" } }] }, 0);
  assert.deepEqual(o.actions[0], { type: "edit_file", id: 5, set: { ty: "PYQ", y: 2025 } });
  assert.equal(normChat({ reply: "- 3 chapters have no quiz", actions: [] }, 0).actions.length, 0);
  assert.equal(normChat({ reply: "", actions: [] }, 0), null);
});
test("the prompt tells the AI to cover every file and no longer invents a lower limit", () => {
  const p = chatPrompt("msg", {}, [{ i: 0, p: "a.pdf", kb: 1, d: 0 }], []);
  assert.match(p, /COVERAGE: list EVERY ZIP file/); assert.match(p, /up to 150 items/); assert.match(p, /d:1 are already planned/);
  assert.doesNotMatch(p, /At most 150 upload items/);
  assert.match(p, /Easy, Moderate, Hard or Mix/);
});
test("client: both Stop buttons, retry, duplicate guards and the coverage banner exist", () => {
  const a = read("admin3.js");
  for (const k of ["ai3stop", "ai3pstop", "AbortController", "withRetry", "alreadyIn", "ai3more", "leftFiles", "READ_PARALLEL", "beforeunload"]) assert.ok(a.includes(k), k + " missing");
  assert.match(read("writing.js"), /WR\.markless = async \(body, signal\)/);
});
test("app.html loads the new script versions (otherwise browsers keep the old cached files)", () => {
  const h = read("app.html");
  assert.match(h, /admin3\.js\?v=v9\.3/); assert.match(h, /writing\.js\?v=v9\.3/);
});

test("edit_many is one plan for any number of files, edit_files carries many ids", () => {
  const o = normChat({ reply: "ok", actions: [
    { type: "edit_many", where: { ty: "Notes", s: "Science", c: null, bad: 1 }, set: { pr: 0, ty: "Nope" }, title: { find: "old", rep: "new", pre: "A " } },
    { type: "edit_files", items: [{ id: 1, set: { c: 5 } }, { id: 1, set: { c: 6 } }, { id: 2, set: { y: 2024 } }, { id: 3, set: {} }] }] }, 0);
  assert.equal(o.actions.length, 2);
  assert.deepEqual(o.actions[0], { type: "edit_many", where: { ty: "Notes", s: "Science", c: null }, set: { pr: 0 }, title: { find: "old", rep: "new", pre: "A " } });
  assert.deepEqual(o.actions[1].items, [{ id: 1, set: { c: 5 } }, { id: 2, set: { y: 2024 } }]);
  assert.equal(normChat({ reply: "x", actions: [{ type: "edit_many", where: {}, set: {} }] }, 0).actions.length, 0);
  const big = normChat({ reply: "x", actions: [{ type: "edit_files", items: Array.from({ length: 494 }, (_, i) => ({ id: i + 1, set: { pr: 0 } })) }] }, 0);
  assert.equal(big.actions[0].items.length, 494);
});

test("delete_file, delete_files and delete_many (including multi-subject filters) are validated safely", () => {
  const o = normChat({
    reply: "Previewing files to delete.",
    actions: [
      { type: "delete_file", id: 42 },
      { type: "delete_many", where: { ty: "PYQ", s: ["Mathematics", "Science", "Social Science", "English", "Klingon"] } },
      { type: "delete_files", ids: [10, 10, 20, "bad", -1] }
    ]
  }, 0);
  assert.equal(o.actions.length, 3);
  assert.deepEqual(o.actions[0], { type: "delete_file", id: 42 });
  assert.deepEqual(o.actions[1], { type: "delete_many", where: { ty: "PYQ", s: ["Mathematics", "Science", "Social Science", "English"] } });
  assert.deepEqual(o.actions[2], { type: "delete_files", ids: [10, 20] });
  assert.equal(normChat({ reply: "x", actions: [{ type: "delete_many", where: {} }] }, 0).actions.length, 0, "empty delete_many without all:true is blocked");
  assert.equal(normChat({ reply: "x", actions: [{ type: "delete_many", where: {}, all: true }] }, 0).actions.length, 1);
  const p = chatPrompt("delete all PYQs", {}, [], []);
  assert.doesNotMatch(p, /You cannot delete anything/);
  assert.match(p, /delete_many/);
  const a = read("admin3.js");
  for (const k of ["isDel", "delRow", "delOne", "matchWhere", "Permanently delete"]) assert.ok(a.includes(k), k + " missing in admin3.js");
});

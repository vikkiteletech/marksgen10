"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), cp = require("child_process");
const root = path.join(__dirname, ".."), read = f => fs.readFileSync(path.join(root, f), "utf8");
const html = read("index.html");

test("home: Topper Kit section sits right after the 'Start from zero' section and before Features", () => {
  const how = html.indexOf('id="how"'), kit = html.indexOf('id="bundles"'), feat = html.indexOf('id="features"');
  assert.ok(how > 0 && kit > how && feat > kit, "order: how < bundles < features");
});
test("home: the Topper Kit files are linked and exist; the script parses", () => {
  assert.ok(/home-bundles\.css/.test(html) && /home-bundles\.js/.test(html));
  ["home-bundles.css", "home-bundles.js"].forEach(f => assert.ok(fs.existsSync(path.join(root, f)), f));
  assert.equal(cp.spawnSync(process.execPath, ["--check", path.join(root, "home-bundles.js")]).status, 0);
});
test("home: all four pillars, three subject links and the checker are present", () => {
  ["theory", "practice", "strategy", "tests"].forEach(k => assert.ok(html.includes('data-k="' + k + '"'), k));
  ["Mathematics", "Science", "Social%20Science"].forEach(s => assert.ok(html.includes("/app#/bundles/" + s), s));
  assert.ok(html.includes("hb-phone"));
});
test("home: the section never shows a made-up price (prices only come from the database, and only when live)", () => {
  const sec = html.slice(html.indexOf('id="bundles"'), html.indexOf("<!-- FEATURES"));
  assert.ok(!/\u20B9\s?\d/.test(sec), "no hard-coded rupee amount in the markup");
  const js = read("home-bundles.js");
  assert.ok(js.includes('mode !== "live"') && js.includes('mode === "hidden"'));
});
test("home: motion is paused off screen, reduced-motion is honoured and phones have their own layout", () => {
  const css = read("home-bundles.css");
  assert.ok(css.includes(".hb:not(.hb-live)") && css.includes("prefers-reduced-motion") && css.includes("max-width:680px"));
});

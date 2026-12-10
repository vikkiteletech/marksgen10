"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), cp = require("child_process");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const jsFiles = [...fs.readdirSync(root).filter(f => f.endsWith(".js")), ...fs.readdirSync(path.join(root, "api")).map(f => "api/" + f)];

test("every JavaScript file parses (node --check)", () => { jsFiles.forEach(f => { const r = cp.spawnSync(process.execPath, ["--check", path.join(root, f)]); assert.equal(r.status, 0, f + ": " + r.stderr); }); });
test("JSON files and package.json are valid", () => { ["package.json", "vercel.json", "data/pyq-analysis-2023-2026-preliminary.json"].forEach(f => JSON.parse(read(f))); });
test("every script and stylesheet referenced by app.html and index.html exists", () => {
  ["app.html", "index.html"].forEach(h => [...read(h).matchAll(/(?:src|href)="([^"#:]+?\.(?:js|css))(?:\?[^"]*)?"/g)].forEach(m => assert.ok(fs.existsSync(path.join(root, m[1])), h + " -> " + m[1])));
});
test("opday.js loads before engine.js and planner.js", () => { const h = read("app.html"); assert.ok(h.indexOf("opday.js") > -1 && h.indexOf("opday.js") < h.indexOf("engine.js") && h.indexOf("opday.js") < h.indexOf("planner.js")); });
test("removed behaviours are really gone from the planner", () => {
  const p = read("planner.js");
  ["staleRoadmap", "autoReset", "resetCard", "plrebuild", "replanprompt", "Study start time", "sf-start", "Skip Hindi", "use_planner", "planner_quota"].forEach(x => assert.ok(!p.includes(x), "planner.js still contains " + x));
  assert.ok(!/localStorage\.setItem\(FK, JSON\.stringify\(f\)\)/.test(p), "focus state must not live only in localStorage");
  assert.equal((p.match(/Show exam dates/gi) || []).length, 1, "exactly one Show exam dates control");
  assert.ok(!/data-act="gettoday"[^>]*>[^<]*Re-?schedule/i.test(p));
});
test("planner onboarding and settings are limited to Maths, Science and SST", () => {
  const p = read("planner.js"); assert.ok(p.includes('const CORE4 = ["Mathematics", "Science", "Social Science"]'));
  assert.ok(/planSubs = \(\) => .*filter\(s => PLAN_SUBJECTS\.includes\(s\)\)/.test(p), "planSubs filters to the three subjects");
  assert.ok(!/OB = \{[^}]*Hindi/.test(p));
});
test("the client never holds a service-role key", () => {
  [...jsFiles.filter(f => !f.startsWith("api/")), "config.js", "app.html", "index.html"].forEach(f => assert.ok(!/service_role|SERVICE_ROLE/i.test(read(f).split("\n").filter(l => !l.trim().startsWith("//")).join("\n")), f));
});
for (const mig of ["08_v8_1_operational_day_and_security", "09_v8_2_analytics", "10_v8_3_weakness_and_leaderboard"]) test("migration " + mig.slice(0, 2) + " is idempotent in form and never drops user tables", () => {
  const s = read("supabase/" + mig + ".sql");
  assert.ok(!/drop\s+table/i.test(s) && !/truncate/i.test(s) && !/delete\s+from\s+public\.(plans|profiles|lb_events|chapter_progress)/i.test(s));
  assert.ok(/begin;/i.test(s) && /commit;/i.test(s));
  const policies = [...s.matchAll(/create policy (\w+) on (public\.\w+|storage\.objects)/g)].map(m => m[1] + "@" + m[2]);
  assert.equal(new Set(policies).size, policies.length, "duplicate policy names");
  policies.forEach(p => assert.ok(new RegExp("drop policy if exists " + p.split("@")[0] + " on").test(s), "policy " + p + " is not guarded by drop-if-exists"));
});
test("exactly one signature per function in migration 08", () => {
  const s = read("supabase/08_v8_1_operational_day_and_security.sql"), sigs = [...s.matchAll(/create or replace function public\.(\w+)\(([^)]*)\)/g)].map(m => m[1] + "(" + m[2].split(",").map(x => x.trim().split(/\s+/)[1] || "").join(",") + ")");
  assert.equal(new Set(sigs).size, sigs.length, "duplicate function signatures");
});

test("v8.3: ytparse.js loads before admin.js and the weakness/leaderboard screens use the server rules", () => {
  const h = read("app.html"); assert.ok(h.indexOf("ytparse.js") > -1 && h.indexOf("ytparse.js") < h.indexOf("admin.js"));
  const i = read("insight.js");
  ["weakness_retry", "weakness_rules", "leaderboard_v2", "point_history", 'id="bfc"'].forEach(x => assert.ok(i.includes(x), "insight.js is missing " + x));
  assert.ok(!/class="pp">/.test(i), "podium must not use the landing page's .pp class");
});
test("v8.3: a student can no longer clear a weakness directly from the page (the server decides)", () => {
  const i = read("insight.js"), uses = [...i.matchAll(/from\("mistakes"\)\.update\(\{ status: "cleared"/g)].length;
  assert.equal(uses, 1, "only the migration-not-run fallback may update mistakes directly");
});

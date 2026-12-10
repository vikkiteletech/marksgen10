// Real-browser check of the v8.3 screens with a stubbed database. Needs Playwright + Chromium:  node tests/browser/run.js
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const here = __dirname, root = path.join(here, "..", "..");
const srv = http.createServer((q, r) => { const u = q.url.split("?")[0]; const f = u === "/harness.html" ? path.join(here, "harness.html") : path.join(root, u); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end() } r.setHeader("content-type", u.endsWith(".css") ? "text/css" : u.endsWith(".js") ? "text/javascript" : "text/html"); r.end(d) }) });
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1 };
(async () => {
  await new Promise(r => srv.listen(8765, r));
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 1 });
  await pg.goto("http://localhost:8765/harness.html");
  ok((await pg.evaluate(() => __errors.length)) === 0, "insight.js loads without errors: " + (await pg.evaluate(() => __errors.join("|"))));

  /* ---- leaderboard ---- */
  await pg.evaluate(() => {
    const top = [["asha", 120, 9], ["ravi", 99.5, 4], ["me", 80, 3], ["tina", 60, 2], ["kabir", 40, 1]].map((x, i) => ({ rank: i + 1, username: x[0], points: x[1], streak: x[2], you: x[0] === "me" }));
    __rpc.leaderboard_v2 = async a => ({ data: { scope: a.p_scope, me: { username: "me", points: 80, streak: 3, rank: 3, behind_by: 19.5, behind_user: "ravi", lead_over_next: 20 }, top, week: [{ d: "Mon", p: 3 }, { d: "Tue", p: -2 }, { d: "Wed", p: 11 }, { d: "Thu", p: 0 }, { d: "Fri", p: 1 }, { d: "Sat", p: 4 }, { d: "Sun", p: 1.5 }], today: 1.5, rules: { plan: 10, checkin: 1, ai: .5, miss: -2 }, tiebreak: "points, then streak" }, error: null });
    __rpc.point_history = async a => ({ data: a.p_before ? { events: [{ id: 1, day: "2026-11-29", kind: "checkin", pts: 1, label: "Daily check-in", detail: "You opened OnlyBoards." }], more: false, balance: 80, totals: {}, by_kind: {} } : { events: [{ id: 9, day: "2026-12-01", kind: "plan", pts: 10, label: "Finished the whole day plan", detail: "Every task done." }, { id: 8, day: "2026-12-01", kind: "miss", pts: -2, label: "Missed a planned task", detail: "Triangles notes (charged once)" }], more: true, balance: 80, totals: { earned: 90, lost: 10 }, by_kind: { plan: { pts: 60, n: 6 }, miss: { pts: -10, n: 5 } }, note: "Points never go below 0." }, error: null });
    document.getElementById("view").innerHTML = CH.V.board(); CH.AF.board();
  });
  await pg.waitForSelector(".podium"); await pg.waitForTimeout(1800);
  ok(await pg.locator(".lbr.you, .pod.you").count() === 1, "my place is highlighted once");
  ok((await pg.locator(".lbgap").innerText()).includes("19.5 pts"), "gap to next rank shown: " + (await pg.locator(".lbgap").innerText()).trim());
  await pg.screenshot({ path: path.join(require("os").tmpdir(), "lb-rank.png"), fullPage: true });
  await pg.click('[data-act="lbscope"][data-a="week"]'); await pg.waitForTimeout(300);
  ok((await pg.evaluate(() => __calls.filter(c => c[0] === "leaderboard_v2").map(c => c[1].p_scope).join(","))) === "all,week", "switching to This week asks the server for week");
  ok((await pg.locator("#lb2 .mut.sm", { hasText: "last 7 days" }).count()) >= 1, "week note shown");
  await pg.click('[data-act="lbtab"][data-a="pts"]'); await pg.waitForSelector(".lbev"); await pg.waitForTimeout(200);
  ok(await pg.locator(".lbev").count() === 2, "two history rows");
  ok((await pg.locator(".lbhist").innerText()).includes("Triangles notes"), "a miss names its task");
  await pg.click('[data-act="lbmore"]'); await pg.waitForTimeout(300);
  ok(await pg.locator(".lbev").count() === 3, "Show older appends a row");
  await pg.screenshot({ path: path.join(require("os").tmpdir(), "lb-pts.png"), fullPage: true });
  await pg.setViewportSize({ width: 390, height: 800 }); await pg.waitForTimeout(150);
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "no sideways scroll on a phone (history)");
  await pg.click('[data-act="lbtab"][data-a="rank"]'); await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "no sideways scroll on a phone (rankings)");
  await pg.screenshot({ path: path.join(require("os").tmpdir(), "lb-phone.png"), fullPage: true });
  await pg.setViewportSize({ width: 1100, height: 900 });
  /* migration not run: falls back */
  await pg.evaluate(() => { delete __rpc.leaderboard_v2; delete __rpc.point_history; __rpc.leaderboard = async () => ({ data: { me: { username: "me", points: 5, streak: 1, rank: 2 }, top: [{ username: "a", points: 9, streak: 1 }, { username: "me", points: 5, streak: 1 }], week: [], today: 0 }, error: null }); CH.AF.board() });
  await pg.waitForTimeout(400);
  ok(await pg.locator(".lbr.you, .pod.you").count() >= 0 && (await pg.locator("#lb2").innerText()).includes("Rankings"), "old database: board still renders");
  await pg.click('[data-act="lbtab"][data-a="pts"]').catch(() => { }); await pg.waitForTimeout(300);
  ok((await pg.locator("#lb2").innerText()).includes("migration 10"), "old database: history explains migration 10");

  /* ---- weakness ---- */
  await pg.evaluate(() => {
    CH.D.at = [{ id: 5, kind: "quiz", subject: "Mathematics", chapter_id: 1, title: "RN Easy quiz", counted: true, score_pct: 40, created_at: "2026-11-30T10:00:00Z" }];
    CH.D.mis = [
      { id: 11, attempt_id: 5, chapter_id: 1, subject: "Mathematics", topic: "HCF", q: "HCF of 12 and 18?", options: ["3", "6", "9", "12"], answer: 1, why: "6", next_due: "2026-12-01", repeat_step: 1, status: "open", created_at: "2026-11-30T10:00:00Z" },
      { id: 12, attempt_id: 5, chapter_id: 1, subject: "Mathematics", topic: "HCF", q: "LCM of 4 and 6?", options: ["6", "12", "24", "2"], answer: 1, why: "12", next_due: "2026-12-04", repeat_step: 0, status: "open", created_at: "2026-11-30T10:00:00Z" }];
    __rpc.weakness_rules = async () => ({ data: { gaps: [1, 3], needed: 2, similar_needed: 1, today: "2026-12-01" }, error: null });
    window.fetch = async () => ({ json: async () => ({ ok: true, data: { questions: [
      { q: "HCF of 8 and 12?", options: ["2", "4", "6", "8"], answer: 1, why: "4", topic: "HCF" }, { q: "HCF of 15 and 25?", options: ["5", "10", "15", "25"], answer: 0, why: "5", topic: "HCF" }, { q: "HCF of 9 and 6?", options: ["1", "2", "3", "9"], answer: 2, why: "3", topic: "HCF" }] } }) });
    __rpc.weakness_retry = async a => ({ data: { counted: true, cleared: false, step: 2, needed: 2, next_due: "2026-12-04", reason: "progress" }, error: null });
    document.getElementById("view").innerHTML = '<div id="wkn"></div>'; CH.A.__w = 1;
  });
  await pg.evaluate(() => { CH.ANX.drawWeak() });
  await pg.waitForSelector(".wkc"); await pg.waitForTimeout(500);
  ok((await pg.locator(".wkrules").innerText()).includes("2 correct repeats"), "rules card reads the server rules");
  ok(await pg.locator(".wkdots").count() === 2, "each mistake shows its repeat dots");
  ok((await pg.locator('[data-act="fixstart"]').innerText()).includes("Practise now (1 due)"), "button says 1 due: " + (await pg.locator('[data-act="fixstart"]').innerText()));
  ok((await pg.locator(".wkc").innerText()).includes("Next repeat Fri, 4 Dec") || (await pg.locator(".wkc").innerText()).includes("4 Dec"), "the not-due mistake shows its date");
  await pg.screenshot({ path: path.join(require("os").tmpdir(), "wk-card.png"), fullPage: true });
  await pg.click('[data-act="fixstart"]'); await pg.waitForSelector(".opts");
  ok((await pg.locator(".mbox").innerText()).includes("Earlier mistake 1 of 4"), "session = 2 originals + 2 similar for the topic (3 offered, capped at 2): " + (await pg.locator(".mbox .tag").first().innerText()));
  /* answer: original 1 right (index 1), original 2 right, similar right, similar wrong */
  const answers = [1, 1, 1, 3];
  for (const a of answers) { await pg.click('.opt:nth-child(' + (a + 1) + ')'); await pg.click('[data-act="rtnext"]'); }
  await pg.waitForSelector(".rtsum"); await pg.waitForTimeout(200);
  const sum = await pg.locator(".rtsum").innerText();
  const rc = await pg.evaluate(() => __calls.filter(c => c[0] === "weakness_retry").map(c => JSON.stringify(c[1])));
  ok(rc.length === 1, "only the DUE mistake is sent to the server (the other is practice): " + rc.join(" "));
  ok(rc[0].includes('"p_id":11') && rc[0].includes('"p_correct":true') && rc[0].includes('"p_sim_right":1') && rc[0].includes('"p_sim_total":2'), "server receives original result + 1 of 2 similar: " + rc[0]);
  ok(/moved forward/.test(sum) && /practice only/.test(sum), "summary explains what happened: " + sum.replace(/\n/g, " | "));
  await pg.screenshot({ path: path.join(require("os").tmpdir(), "wk-done.png"), fullPage: true });
  await pg.click('[data-act="rtfinish"]'); await pg.waitForTimeout(300);
  ok((await pg.evaluate(() => __who)) >= 1, "mistakes reloaded after saving");
  /* migration not run: simple fallback */
  await pg.evaluate(() => { delete __rpc.weakness_retry; CH.D.mis = [CH.D.mis[0] || { id: 11 }]; CH.D.mis[0] = { id: 11, attempt_id: 5, chapter_id: 1, subject: "Mathematics", topic: "HCF", q: "HCF of 12 and 18?", options: ["3", "6", "9", "12"], answer: 1, why: "6", status: "open", created_at: "2026-11-30T10:00:00Z" }; CH.ANX.drawWeak() });
  await pg.click('[data-act="fixstart"]'); await pg.waitForSelector(".opts");
  for (const a of [1, 1, 0]) { await pg.click('.opt:nth-child(' + (a + 1) + ')'); await pg.click('[data-act="rtnext"]'); }
  await pg.waitForSelector(".rtsum").catch(() => { }); await pg.waitForTimeout(300);
  ok((await pg.locator(".mbox").innerText()).includes("migration 10"), "old database: simple rule + note");
  ok((await pg.evaluate(() => __calls.some(c => c[0] === "update:mistakes" && c[1].status === "cleared"))), "old database: correct answer clears directly");
  await pg.evaluate(() => { CH.A.mclose && CH.A.mclose(); CH.closeModal() });

  /* ---- chapter filter in results list ---- */
  await pg.evaluate(() => { document.getElementById("view").innerHTML = '<div id="bdb"></div>'; CH.ANX.drawBadges() });
  await pg.waitForSelector("#bfc");
  const opts = await pg.locator("#bfc option").allInnerTexts();
  ok(opts.length === 5 && opts[0] === "All chapters" && opts[1].includes("Real Numbers") && opts[opts.length - 1].includes("Whole subject"), "chapter options: " + opts.join(" / "));
  ok(await pg.locator(".bdr").count() === 4, "all 4 results show");
  await pg.selectOption("#bfc", "2"); await pg.waitForTimeout(100);
  ok(await pg.locator(".bdr").count() === 1 && (await pg.locator(".bdr").innerText()).includes("Poly Easy"), "chapter filter keeps only Polynomials");
  await pg.selectOption("#bfc", "0"); await pg.waitForTimeout(100);
  ok(await pg.locator(".bdr").count() === 1 && (await pg.locator(".bdr").innerText()).includes("Whole maths"), "whole-subject filter");
  await pg.click('[data-act="bfs"][data-a="Science"]'); await pg.waitForTimeout(100);
  ok((await pg.locator("#bfc option").allInnerTexts()).length === 2 && await pg.locator(".bdr").count() === 1, "changing subject resets and narrows the chapter list: " + (await pg.locator("#bfc option").allInnerTexts()).join("/"));
  await pg.screenshot({ path: path.join(require("os").tmpdir(), "chapter-filter.png"), fullPage: true });
  ok((await pg.evaluate(() => __errors.length)) === 0, "no script errors during the whole run: " + (await pg.evaluate(() => __errors.join("|"))));
  await b.close(); srv.close();
})().catch(e => { console.error("HARNESS ERROR", e); process.exit(1) });

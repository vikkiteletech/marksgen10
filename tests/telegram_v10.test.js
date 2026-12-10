"use strict";
/* v10: daily quiz, nudges, revisions, weekly report, doubts, inline, payment notices, pdf alerts, subjects, downloads library,
   Mini App guest downloads, Telegram-id guest counting in api/ai.js. Same fake Telegram + Supabase style as telegram.test.js. */
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");

Object.assign(process.env, { TG_BOT_TOKEN: "123456:TESTTOKEN", TG_WEBHOOK_SECRET: "whsecret", CRON_SECRET: "cronsecret", SITE_URL: "https://site.test", SUPABASE_URL: "https://supa.test",
  SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service", TG_BOT_USERNAME: "testbot", TG_ADMIN_IDS: "900", GEMINI_API_KEY: "g" });

const T = require("../api/_tg");
const B = require("../api/_tgbot");
const webhook = require("../api/tg-webhook");
const auth = require("../api/tg-auth");
const ai = require("../api/ai");

function makeInitData(user, authDate = Math.floor(Date.now() / 1000)) {
  const f = { auth_date: String(authDate), query_id: "AAH", user: JSON.stringify(user) };
  const dcs = Object.keys(f).sort().map(k => k + "=" + f[k]).join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(process.env.TG_BOT_TOKEN).digest();
  f.hash = crypto.createHmac("sha256", secret).update(dcs).digest("hex");
  return new URLSearchParams(f).toString();
}

/* ---------------------------------------------------------------- fakes */
let db, calls, rpcs, rpcLog, rejectEffects, pollN;
const NEW_COLS = { subjects: [], remind_quiz: null, remind_revision: true, night_nudge: true, weekly_report: true, last_quiz: null, last_revision: null, last_nudge: null, last_weekly: null, quiz_streak: 0, quiz_best: 0, quiz_day: null, save_downloads: true, dl_window: null, dl_count: 0, doubt_busy: null, last_cheer: null };
const tgu = o => Object.assign({ blocked: false, ref_code: "r" + o.tg_id, ref_by: null, ref_rewarded: false, premium_waitlist: false, remind_morning: null, remind_evening: null, last_morning: null, last_evening: null, last_seen: new Date().toISOString() }, NEW_COLS, o);
const today = () => T.istDate();
function resetDb() {
  calls = []; rpcLog = []; rejectEffects = false; pollN = 0; T.resetSettingsCache();
  rpcs = { tg_due_counts: () => ({}), tg_rival: () => ({}), tg_week_report: () => ({ study_secs: 0, tasks_done: 0, weakest: null }), tg_leaderboard: b => ({ scope: b.p_scope, participants: 1, top: [], me: { username: "alice", points: 40, streak: 3, rank: 2 } }) };
  db = {
    tg_users: [tgu({ tg_id: 100, user_id: "u-alice", first_name: "Alice", username: "alice_tg" })],
    profiles: [{ id: "u-alice", username: "alice", full_name: "Alice K", points: 40, streak: 3, exam_date: null, is_admin: false }, { id: "u-bob", username: "bob", full_name: "Bob", points: 10, streak: 1, is_admin: false }, { id: "u-admin", username: "owner", full_name: "Owner", points: 0, streak: 0, is_admin: true }],
    plans: [], task_completions: [], study_time: [],
    pdfs: [
      { id: 1, title: "Free Notes", subject: "Mathematics", type: "Notes", price: 0, file_path: "m/free.pdf", hidden: false, chapter_id: 1, created_at: "2026-01-01" },
      { id: 2, title: "Paid Sample Paper", subject: "Mathematics", type: "Sample papers", price: 99, file_path: "m/paid.pdf", hidden: false, chapter_id: null, created_at: "2026-01-02" },
      { id: 3, title: "Late Chapter Notes", subject: "Mathematics", type: "Notes", price: 0, file_path: "m/late.pdf", hidden: false, chapter_id: 3, created_at: "2026-01-03" },
      { id: 4, title: "Date sheet 2027", subject: null, type: "Date sheet", price: 0, file_path: "c/ds.pdf", hidden: false, chapter_id: null, created_at: "2026-01-04" },
      { id: 5, title: "Chapter PYQ", subject: "Mathematics", type: "PYQ", price: 0, file_path: "m/pyq.pdf", hidden: false, chapter_id: 1, created_at: "2026-01-05" }
    ],
    chapters: [{ id: 1, subject: "Mathematics", pos: 1 }, { id: 2, subject: "Mathematics", pos: 2 }, { id: 3, subject: "Mathematics", pos: 3 }],
    payments: [], settings: [{ key: "bot_username", value: "" }, { key: "exam_start", value: "2027-02-17" }, { key: "telegram_url", value: "https://t.me/example_bot" }],
    tg_broadcasts: [], alerts: [], posts: [], tg_quiz_polls: [], tg_downloads: [],
    quizzes: [{ id: 10, subject: "Mathematics", chapter_id: 1 }],
    qbank: [
      { id: 1, kind: "quiz", parent_id: 10, q: "2+2?", options: ["3", "4", "5", "6"], answer: 1, why: "Because 2+2=4", topic: "Add" },
      { id: 2, kind: "quiz", parent_id: 10, q: "x".repeat(301), options: ["a", "b", "c", "d"], answer: 0 },        // question too long for a poll
      { id: 3, kind: "quiz", parent_id: 10, q: "Long option?", options: ["a", "b".repeat(101), "c", "d"], answer: 0 }, // option too long
    ],
    mistakes: []
  };
}
const num = v => v !== "" && !isNaN(+v);
function matchRow(r, f) {
  const i = f.indexOf("="), k = f.slice(0, i), v = decodeURIComponent(f.slice(i + 1));
  if (["select", "order", "limit", "offset", "on_conflict"].includes(k)) return true;
  if (k === "or") {
    return v.slice(1, -1).split(",").some(c => {
      const m = /^(\w+)\.(is\.null|neq\.(.+)|eq\.(.+)|ilike\.(.+))$/.exec(c); if (!m) return true; const val = r[m[1]];
      if (m[2] === "is.null") return val == null; if (m[2].startsWith("neq.")) return val == null || String(val) !== m[3];
      if (m[2].startsWith("eq.")) return String(val) === m[4]; return String(val || "").toLowerCase().includes(m[5].replace(/\*/g, "").toLowerCase());
    });
  }
  if (v.startsWith("eq.")) return String(r[k]) === v.slice(3);
  if (v.startsWith("neq.")) return String(r[k]) !== v.slice(4);
  for (const [op, fn] of [["gt.", (a, b) => a > b], ["gte.", (a, b) => a >= b], ["lt.", (a, b) => a < b], ["lte.", (a, b) => a <= b]]) if (v.startsWith(op)) { const x = v.slice(op.length); return r[k] != null && (num(x) ? fn(+r[k], +x) : fn(String(r[k]), x)); }
  if (v === "not.is.null") return r[k] != null;
  if (v === "is.null") return r[k] == null;
  if (v.startsWith("in.(")) return v.slice(4, -1).split(",").includes(String(r[k]));
  if (v.startsWith("cs.")) { const want = v.slice(3).replace(/^\{"?|"?\}$/g, ""); return Array.isArray(r[k]) && r[k].includes(want); }
  return true;
}
function select(t, q) {
  const f = q.split("&").filter(x => x.includes("="));
  let rows = db[t].filter(r => f.every(x => matchRow(r, x)));
  const ord = (f.find(x => x.startsWith("order=")) || "").slice(6).split(",").filter(Boolean).map(o => o.split("."));
  if (ord.length) rows = rows.slice().sort((a, b) => { for (const [k, d] of ord) { const x = a[k], y = b[k]; if (x === y || (x == null && y == null)) continue; const c = x > y ? 1 : -1; return d === "desc" ? -c : c; } return 0; });
  const off = +((f.find(x => x.startsWith("offset=")) || "=0").split("=")[1]), lim = +((f.find(x => x.startsWith("limit=")) || "=9999").split("=")[1]);
  return rows.slice(off, off + lim);
}
const json = (b, status = 200, headers = {}) => ({ ok: status < 400, status, headers: { get: k => headers[k.toLowerCase()] || null }, json: async () => b, text: async () => JSON.stringify(b), arrayBuffer: async () => new TextEncoder().encode("PDFDATA").buffer });
global.fetch = async (url, opts = {}) => {
  url = String(url); let m;
  if ((m = /^https:\/\/api\.telegram\.org\/file\/bot[^/]+\/(.+)$/.exec(url))) return json({});
  if ((m = /^https:\/\/api\.telegram\.org\/bot[^/]+\/(\w+)/.exec(url))) {
    const body = opts.body && typeof opts.body === "string" ? JSON.parse(opts.body) : opts.body;
    calls.push({ method: m[1], body });
    if (rejectEffects && body && body.message_effect_id) return json({ ok: false, error_code: 400, description: "Bad Request: message effect not found" }, 400);
    if (m[1] === "sendPoll") return json({ ok: true, result: { message_id: 1, poll: { id: "poll" + (++pollN) } } });
    if (m[1] === "getFile") return json({ ok: true, result: { file_path: "photos/a.png" } });
    return json({ ok: true, result: { message_id: 1 } });
  }
  if ((m = /^https:\/\/supa\.test\/rest\/v1\/rpc\/(\w+)/.exec(url))) {
    const b = JSON.parse(opts.body || "{}"); rpcLog.push({ name: m[1], body: b });
    if (rpcs[m[1]]) return json(rpcs[m[1]](b));
    if (m[1] === "tg_reward_referral") return json({ rewarded: false });
    return json(null, 204);
  }
  if ((m = /^https:\/\/supa\.test\/rest\/v1\/([a-z_]+)(?:\?(.*))?$/.exec(url))) {
    const t = m[1], q = m[2] || "", method = opts.method || "GET";
    if (!db[t]) return json([]);
    if (method === "POST") {
      const b = JSON.parse(opts.body);
      if (t === "tg_downloads") { const ex = db[t].find(r => r.tg_id === b.tg_id && r.pdf_id === b.pdf_id); if (ex) { Object.assign(ex, b); return json([ex], 201); } }
      const r = Object.assign({ id: db[t].length + 1, blocked: false, status: "draft", cursor: 0, sent: 0, failed: 0 }, t === "tg_users" ? tgu({ tg_id: b.tg_id }) : {}, b); db[t].push(r); return json([r], 201);
    }
    if (method === "PATCH") { select(t, q).forEach(r => Object.assign(r, JSON.parse(opts.body))); return json(null, 204); }
    const rows = select(t, q);
    if (opts.headers && opts.headers.Prefer === "count=exact") return json(rows, 206, { "content-range": "0-0/" + rows.length });
    return json(rows);
  }
  if (/\/storage\/v1\/object\/sign\/pdfs\//.test(url)) return json({ signedURL: "/object/sign/pdfs/x?token=abc" });
  if (/\/auth\/v1\/admin\/users\//.test(url)) return json({ id: "u-alice", email: "alice@x.com" });
  if (/\/auth\/v1\/admin\/generate_link/.test(url)) return json({ hashed_token: "HASH" });
  if (/\/auth\/v1\/verify/.test(url)) return json({ access_token: "ACC", refresh_token: "REF", expires_in: 3600, expires_at: 9999999999, token_type: "bearer" });
  if (/\/auth\/v1\/user$/.test(url)) return json((opts.headers.Authorization || "").includes("TOKBOB") ? { id: "u-bob" } : (opts.headers.Authorization || "").includes("TOKALICE") ? { id: "u-alice" } : {}, (opts.headers.Authorization || "").includes("TOK") ? 200 : 401);
  throw new Error("unexpected fetch " + url);
};
const res = () => { const r = { code: 0, body: null, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; }, send(b) { r.body = b; return r; } }; return r; };
const hook = async update => { const r = res(); await webhook({ method: "POST", headers: { "x-telegram-bot-api-secret-token": "whsecret" }, body: update }, r); return r; };
const msg = (id, text, extra) => ({ message: Object.assign({ message_id: 5, from: { id, first_name: "T" + id }, chat: { id, type: "private" }, text }, extra) });
const cb = (id, data) => ({ callback_query: { id: "cbq1", from: { id, first_name: "T" }, message: { message_id: 7, chat: { id, type: "private" } }, data } });
const sent = method => calls.filter(c => c.method === method);
const texts = () => sent("sendMessage").map(c => c.body.text);
const IST = (hhmm, day = "2026-12-04") => new Date(Date.parse(day + "T" + hhmm + ":00+05:30"));
const dl = () => Date.now() + 8000;
const post = async body => { const r = res(); await auth({ method: "POST", body }, r); return r; };

/* ---------------------------------------------------------------- menu and look */
test("/start: plain text without a banner, photo with one; menu has 4 main buttons plus More", async () => {
  resetDb();
  await hook(msg(100, "/start"));
  assert.equal(sent("sendPhoto").length, 0);
  const kb = sent("sendMessage")[0].body.reply_markup.inline_keyboard;
  assert.equal(kb.flat().length, 5); assert.ok(kb.flat().some(b => b.text.includes("More")));
  assert.equal(kb[0][0].web_app.url, "https://site.test/app");
  db.settings.push({ key: "tg_banner_url", value: "https://img.test/banner.png" }); T.resetSettingsCache();
  calls.length = 0; await hook(msg(100, "/start"));
  assert.equal(sent("sendPhoto").length, 1); assert.equal(sent("sendPhoto")[0].body.photo, "https://img.test/banner.png"); assert.match(sent("sendPhoto")[0].body.caption, /Welcome to OnlyBoards/);
});
test("More lists the rest; every old command still routes", async () => {
  resetDb();
  await hook(cb(100, "m:more"));
  const flat = sent("editMessageText")[0].body.reply_markup.inline_keyboard.flat().map(b => b.callback_data);
  for (const k of ["m:rank", "m:me", "m:news", "m:subjects", "m:downloads", "m:reminders", "m:refer", "m:shop", "m:premium", "m:community", "m:exam", "m:help"]) assert.ok(flat.includes(k), k);
  for (const c of ["/today", "/pdfs", "/rank", "/me", "/exam", "/news", "/refer", "/shop", "/premium", "/reminders", "/community", "/help", "/revise", "/downloads", "/subjects", "/more", "/practice"]) { calls.length = 0; await hook(msg(100, c)); assert.ok(sent("sendMessage").length >= 1, c); }
  for (const cbd of Object.values(flat)) for (const d of flat) assert.ok(Buffer.byteLength(d) <= 64);
});
test("/today wraps a long plan in an expandable quote", async () => {
  resetDb();
  db.plans.push({ user_id: "u-alice", day: T.plannerDay(), tasks: Array.from({ length: 8 }, (_, i) => ({ id: "t" + i, title: "Task " + i, mins: 10 })) });
  await hook(msg(100, "/today"));
  assert.match(sent("sendMessage")[0].body.text, /<blockquote expandable>/);
});

/* ---------------------------------------------------------------- morning card and effects */
test("morning card: streak, boards countdown, progress, buttons; photo when a banner is set; effect on streak milestone, retried without effect if rejected", async () => {
  resetDb();
  const eight = IST("08:00"), pd = T.plannerDay(eight);
  db.tg_users[0].remind_morning = 8; db.profiles[0].streak = 7;
  db.plans.push({ user_id: "u-alice", day: pd, tasks: [{ id: "a", title: "Real numbers", subject: "Mathematics", mins: 30 }, { id: "b", title: "Acids", mins: 20 }] });
  assert.equal(await B.runReminders(dl(), eight), 1);
  const m = sent("sendMessage")[0].body;
  assert.match(m.text, /Good morning, Alice/); assert.match(m.text, /7-day streak/); assert.match(m.text, /days? to boards/); assert.match(m.text, /0<\/b>\/<b>2|0\/2|<b>0\/2<\/b>/);
  assert.equal(m.message_effect_id, T.FX.fire);
  const labels = m.reply_markup.inline_keyboard.flat().map(b => b.text).join("|"); assert.match(labels, /Start today/); assert.match(labels, /1 quick question/);
  // effect rejected -> same message without the effect
  resetDb(); rejectEffects = true; db.tg_users[0].remind_morning = 8; db.profiles[0].streak = 7;
  assert.equal(await B.runReminders(dl(), eight), 1);
  assert.equal(sent("sendMessage").length, 2); assert.equal(sent("sendMessage")[1].body.message_effect_id, undefined);
  // banner -> photo
  resetDb(); db.tg_users[0].remind_morning = 8; db.settings.push({ key: "tg_banner_url", value: "https://img.test/b.png" }); T.resetSettingsCache();
  assert.equal(await B.runReminders(dl(), eight), 1); assert.equal(sent("sendPhoto").length, 1); assert.match(sent("sendPhoto")[0].body.caption, /Good morning/);
});

/* ---------------------------------------------------------------- daily quiz */
test("quiz: only valid questions become polls; one a day; streak counts days; milestone gets the fire effect", async () => {
  resetDb();
  await hook(msg(100, "/quiz"));
  const poll = sent("sendPoll")[0].body;
  assert.equal(poll.type, "quiz"); assert.equal(poll.is_anonymous, false); assert.equal(poll.question, "2+2?"); assert.equal(poll.correct_option_id, 1); assert.deepEqual(poll.options, ["3", "4", "5", "6"]);
  assert.equal(db.tg_quiz_polls.length, 1); assert.equal(db.tg_quiz_polls[0].poll_id, "poll1");
  calls.length = 0; await hook(msg(100, "/quiz")); assert.equal(sent("sendPoll").length, 0); assert.match(texts()[0], /already waiting/);
  // answer correctly
  calls.length = 0; await hook({ poll_answer: { poll_id: "poll1", user: { id: 100 }, option_ids: [1] } });
  assert.equal(db.tg_quiz_polls[0].answered, true); assert.equal(db.tg_quiz_polls[0].is_right, true);
  assert.equal(db.tg_users[0].quiz_streak, 1); assert.match(texts()[0], /Correct/);
  // answering twice does nothing
  calls.length = 0; await hook({ poll_answer: { poll_id: "poll1", user: { id: 100 }, option_ids: [0] } }); assert.equal(calls.length, 0);
  // someone else's answer is ignored
  db.tg_quiz_polls.push({ poll_id: "pX", tg_id: 100, correct: 0, day: today(), answered: false });
  await hook({ poll_answer: { poll_id: "pX", user: { id: 555 }, option_ids: [0] } }); assert.equal(db.tg_quiz_polls[1].answered, false);
  // the same question is not asked again, and no other question is usable -> nothing available
  db.tg_quiz_polls.length = 1; db.tg_quiz_polls[0].day = "2000-01-01";
  calls.length = 0; await hook(msg(100, "/quiz")); assert.equal(sent("sendPoll").length, 0); assert.match(texts()[0], /No quiz question/);
});
test("quiz streak continues from yesterday, restarts after a gap, milestone sends the fire effect, wrong answer is kind", async () => {
  resetDb();
  const yest = T.addDays(today(), -1);
  Object.assign(db.tg_users[0], { quiz_streak: 2, quiz_day: yest });
  db.tg_quiz_polls.push({ poll_id: "p1", tg_id: 100, correct: 1, day: today(), answered: false });
  await hook({ poll_answer: { poll_id: "p1", user: { id: 100 }, option_ids: [0] } });
  assert.equal(db.tg_users[0].quiz_streak, 3); assert.equal(db.tg_users[0].quiz_best, 3);
  const m = sent("sendMessage")[0].body; assert.equal(m.message_effect_id, T.FX.fire); assert.match(m.text, /Not this time/); assert.match(m.text, /3-day streak/);
  resetDb(); Object.assign(db.tg_users[0], { quiz_streak: 9, quiz_day: T.addDays(today(), -3) });
  db.tg_quiz_polls.push({ poll_id: "p2", tg_id: 100, correct: 1, day: today(), answered: false });
  await hook({ poll_answer: { poll_id: "p2", user: { id: 100 }, option_ids: [1] } });
  assert.equal(db.tg_users[0].quiz_streak, 1); assert.equal(db.tg_users[0].quiz_best, 0 + 1);
});
test("quiz reminder runs at the chosen hour once, marks first, weak subject is picked first", async () => {
  resetDb();
  db.tg_users[0].remind_quiz = 17;
  db.quizzes.push({ id: 11, subject: "Science", chapter_id: null });
  db.qbank.push({ id: 20, kind: "quiz", parent_id: 11, q: "Science q?", options: ["a", "b", "c", "d"], answer: 2, why: "w" });
  db.mistakes.push({ user_id: "u-alice", status: "open", subject: "Science" });
  assert.equal(await B.runQuizReminders(dl(), IST("17:00")), 1);
  assert.equal(sent("sendPoll")[0].body.question, "Science q?"); assert.equal(db.tg_users[0].last_quiz, T.istDate(IST("17:00")));
  assert.equal(await B.runQuizReminders(dl(), IST("17:01")), 0);
  assert.equal(await B.runQuizReminders(dl(), IST("18:00")), 0);
});
test("pollable guards Telegram limits", () => {
  const p = B.X.pollable;
  assert.ok(p({ q: "ok", options: ["a", "b"], answer: 0 }));
  assert.equal(p({ q: "ok", options: ["a"], answer: 0 }), null); assert.equal(p({ q: "ok", options: ["a", "b"], answer: 5 }), null);
  assert.equal(p({ q: "<svg></svg>", options: ["a", "b"], answer: 0 }), null);
  assert.ok(p({ q: "ok", options: [{ text: "a" }, { text: "b" }], answer: 1 }));
});

/* ---------------------------------------------------------------- revisions, nudge, weekly */
test("revisions: /revise shows the count; 4 PM reminder only for students with something due, once a day", async () => {
  resetDb();
  db.tg_users.push(tgu({ tg_id: 101, user_id: "u-bob", first_name: "Bob" }));
  rpcs.tg_due_counts = b => ({ "u-alice": 3 });
  await hook(msg(100, "/revise")); assert.match(texts()[0], /3 revisions due/); assert.equal(sent("sendMessage")[0].body.reply_markup.inline_keyboard[0][0].web_app.url, "https://site.test/app?p=analytics");
  calls.length = 0;
  assert.equal(await B.runRevisionReminders(dl(), IST("15:00")), 0);
  assert.equal(await B.runRevisionReminders(dl(), IST("16:00")), 1);
  assert.equal(sent("sendMessage")[0].body.chat_id, 100); assert.equal(db.tg_users[1].last_revision, T.istDate(IST("16:00")));
  assert.equal(await B.runRevisionReminders(dl(), IST("16:01")), 0);
  db.tg_users[0].last_revision = null; db.tg_users[0].remind_revision = false; assert.equal(await B.runRevisionReminders(dl(), IST("16:02")), 0);
});
test("9 PM nudge: one message with streak risk + rank gap, rival hidden after the evening reminder, cheer once when the plan is done", async () => {
  resetDb();
  const nine = IST("21:00"), pd = T.plannerDay(nine);
  db.plans.push({ user_id: "u-alice", day: pd, tasks: [{ id: "a", title: "A", mins: 10 }] });
  rpcs.tg_rival = () => ({ rank: 4, above: "rina", gap: 6 });
  assert.equal(await B.runNightNudges(dl(), IST("20:59")), 0);
  assert.equal(await B.runNightNudges(dl(), nine), 1);
  assert.equal(sent("sendMessage").length, 1); assert.match(texts()[0], /3 days<\/b> streak is at risk/); assert.match(texts()[0], /6 pts<\/b> behind @rina/);
  assert.equal(await B.runNightNudges(dl(), IST("21:01")), 0);
  // evening reminder already sent today: rival line suppressed, streak risk stays
  resetDb(); db.plans.push({ user_id: "u-alice", day: pd, tasks: [{ id: "a", title: "A", mins: 10 }] }); db.tg_users[0].last_evening = T.istDate(nine); rpcs.tg_rival = () => ({ rank: 4, above: "rina", gap: 6 });
  await B.runNightNudges(dl(), nine); assert.doesNotMatch(texts()[0], /behind/); assert.match(texts()[0], /streak is at risk/);
  // already studied: no streak line; rival far away: nothing sent
  resetDb(); db.plans.push({ user_id: "u-alice", day: pd, tasks: [{ id: "a", title: "A", mins: 10 }] }); db.study_time.push({ user_id: "u-alice", day: pd, seconds: 600 }); rpcs.tg_rival = () => ({ rank: 4, above: "rina", gap: 500 });
  assert.equal(await B.runNightNudges(dl(), nine), 0);
  // everything done: cheer with the party effect, once
  resetDb(); db.plans.push({ user_id: "u-alice", day: pd, tasks: [{ id: "a", title: "A", mins: 10 }] }); db.task_completions.push({ user_id: "u-alice", day: pd, task_id: "a" });
  assert.equal(await B.runNightNudges(dl(), nine), 1); assert.equal(sent("sendMessage")[0].body.message_effect_id, T.FX.party); assert.match(texts()[0], /Whole plan done/);
});
test("weekly report: Sunday 7 PM IST only, once", async () => {
  resetDb();
  rpcs.tg_week_report = () => ({ study_secs: 7500, tasks_done: 12, weakest: { chapter: "Quadratic Equations", subject: "Mathematics", n: 3 } });
  assert.equal(await B.runWeekly(dl(), IST("19:00", "2026-12-04")), 0);          // Friday
  assert.equal(await B.runWeekly(dl(), IST("18:00", "2026-12-06")), 0);          // Sunday, wrong hour
  assert.equal(await B.runWeekly(dl(), IST("19:00", "2026-12-06")), 1);
  const t = texts()[0]; assert.match(t, /2h 5m/); assert.match(t, /Tasks done: <b>12/); assert.match(t, /#2/); assert.match(t, /Quadratic Equations/);
  assert.equal(await B.runWeekly(dl(), IST("19:01", "2026-12-06")), 0);
});

/* ---------------------------------------------------------------- doubts in chat */
test("doubt: linked student calls the AI with their own session; answer is formatted; short text shows the menu; long text refused", async () => {
  resetDb(); const seen = [];
  B.setAiHandler(async (req, res) => { seen.push(req); res.status(200).json({ answer: "**Step 1** add <x>\n- point" }); });
  await hook(msg(100, "Why is the sky blue in the daytime?"));
  assert.equal(seen[0].headers.authorization, "Bearer ACC"); assert.equal(seen[0].body.kind, "doubt"); assert.equal(seen[0].__tgBot, "100");
  assert.match(texts()[0], /<b>Step 1<\/b> add &lt;x&gt;/); assert.match(texts()[0], /• point/); assert.equal(sent("sendChatAction").length, 1);
  calls.length = 0; await hook(msg(100, "hi")); assert.equal(seen.length, 1); assert.match(texts()[0], /Hi <b>/);
  calls.length = 0; await hook(msg(100, "y".repeat(601))); assert.equal(seen.length, 1); assert.match(texts()[0], /600 characters/);
});
test("doubt: unlinked user is a guest keyed by Telegram id; limit shows log in or sign up only; student limit message; photo is passed", async () => {
  resetDb(); const seen = []; let mode = "ok";
  B.setAiHandler(async (req, res) => { seen.push(req); if (mode === "guest") return res.status(429).json({ code: "guest_limit" }); if (mode === "limit") return res.status(429).json({ code: "limit" }); if (mode === "off") return res.status(200).json({ code: "offtopic" }); res.status(200).json({ answer: "ok" }); });
  await hook(msg(777, "Explain photosynthesis please"));
  assert.match(seen[0].headers["x-guest-id"], /^[A-Za-z0-9_-]{16,64}$/); assert.equal(seen[0].headers.authorization, undefined); assert.equal(seen[0].__tgBot, "777");
  mode = "guest"; calls.length = 0; await hook(msg(777, "Explain photosynthesis again"));
  const m = sent("sendMessage")[0].body; assert.match(m.text, /Log in or sign up/);
  assert.equal(m.reply_markup.inline_keyboard.flat().filter(b => b.web_app && /login\/signup/.test(decodeURIComponent(b.web_app.url))).length, 1);
  assert.ok(!JSON.stringify(m).includes("t.me"), "no way around the login");
  mode = "limit"; calls.length = 0; await hook(msg(100, "Another question for the day")); assert.match(texts()[0], /used all of today's doubts/);
  mode = "off"; calls.length = 0; await hook(msg(100, "Who will win the match tonight")); assert.match(texts()[0], /Class 10 CBSE/);
  mode = "ok"; calls.length = 0; await hook(msg(100, "", { text: undefined, caption: "solve this", photo: [{ file_id: "small", file_size: 1000 }, { file_id: "big", file_size: 5000 }] }));
  const last = seen[seen.length - 1]; assert.equal(last.body.text, "solve this"); assert.equal(last.body.file.mime, "image/png"); assert.ok(last.body.file.data.length > 4);
});
test("doubt: a second message while one is running is held back", async () => {
  resetDb(); let n = 0;
  B.setAiHandler(async (req, res) => { n++; res.status(200).json({ answer: "ok" }); });
  db.tg_users[0].doubt_busy = new Date().toISOString();
  await hook(msg(100, "A real question about trigonometry")); assert.equal(n, 0); assert.match(texts()[0], /Still working/);
  db.tg_users[0].doubt_busy = new Date(Date.now() - 200000).toISOString();
  calls.length = 0; await hook(msg(100, "A real question about trigonometry")); assert.equal(n, 1); assert.equal(db.tg_users[0].doubt_busy, null);
});

/* ---------------------------------------------------------------- inline, payments, alerts, subjects */
test("inline search returns free files only with a deep link into the bot", async () => {
  resetDb();
  await hook({ inline_query: { id: "iq1", from: { id: 5 }, query: "notes" } });
  const a = sent("answerInlineQuery")[0].body;
  assert.ok(a.results.length >= 1); assert.ok(!a.results.some(r => r.id === "p2"), "paid file never listed");
  assert.equal(a.results[0].reply_markup.inline_keyboard[0][0].url.startsWith("https://t.me/testbot?start=pdf_"), true);
});
test("payment approved notice: sent once, with a download button; unlinked student just gets marked", async () => {
  resetDb();
  db.payments.push({ id: 1, user_id: "u-alice", pdf_id: 2, status: "approved", tg_notified: false }, { id: 2, user_id: "u-bob", pdf_id: 2, status: "approved", tg_notified: false }, { id: 3, user_id: "u-alice", pdf_id: 1, status: "approved", tg_notified: true }, { id: 4, user_id: "u-alice", pdf_id: 1, status: "pending", tg_notified: false });
  assert.equal(await B.runPaymentNotices(dl()), 1);
  const m = sent("sendMessage")[0].body; assert.equal(m.chat_id, 100); assert.match(m.text, /Payment approved/); assert.equal(m.message_effect_id, T.FX.party);
  assert.equal(m.reply_markup.inline_keyboard[0][0].callback_data, "pd:g:2");
  assert.equal(db.payments[0].tg_notified, true); assert.equal(db.payments[1].tg_notified, true); assert.equal(db.payments[3].tg_notified, false);
  assert.equal(await B.runPaymentNotices(dl()), 0);
});
test("new PDF alerts: off by default; first run only sets the baseline; then one broadcast per file for the right audience", async () => {
  resetDb();
  assert.equal(await B.forwardPdfAlerts(), 0);
  db.settings.push({ key: "tg_auto_pdf_alerts", value: "yes" }); T.resetSettingsCache();
  assert.equal(await B.forwardPdfAlerts(), 0); assert.equal(db.settings.find(s => s.key === "tg_last_pdf_id").value, "5"); assert.equal(db.tg_broadcasts.length, 0);
  db.pdfs.push({ id: 6, title: "Sci Notes", subject: "Science", type: "Notes", price: 0, hidden: false }, { id: 7, title: "Secret", subject: "Science", type: "Notes", price: 0, hidden: true }, { id: 8, title: "Circular X", subject: null, type: "Circular", price: 0, hidden: false }, { id: 9, title: "Paid Sci", subject: "Science", type: "Notes", price: 50, hidden: false }, { id: 10, title: "No subject", subject: null, type: "Notes", price: 0, hidden: false });
  T.resetSettingsCache(); assert.equal(await B.forwardPdfAlerts(), 2);        // 6 and 8 (3 per run: 6,7,8)
  assert.equal(db.tg_broadcasts[0].subject, "Science"); assert.equal(db.tg_broadcasts[1].subject, null);
  assert.match(db.tg_broadcasts[0].btn_url, /^https:\/\/t\.me\/testbot\?start=pdf_6$/);
  T.resetSettingsCache(); assert.equal(await B.forwardPdfAlerts(), 1);        // 9 (paid is announced as paid), 10 skipped
  assert.match(db.tg_broadcasts[2].body, /Paid file/);
});
test("subjects: toggling saves to the student; broadcast -subject targets them only", async () => {
  resetDb();
  db.tg_users.push(tgu({ tg_id: 900, first_name: "Admin" }), tgu({ tg_id: 102, first_name: "Z", subjects: ["Mathematics"] }));
  await hook(cb(100, "sb:0")); await hook(cb(100, "sb:2")); await hook(cb(100, "sb:0"));
  assert.deepEqual(db.tg_users[0].subjects, ["Social Science"]);
  assert.deepEqual(B.parseBroadcast("-linked -subject sst Hello | Go | https://x.test"), { audience: "linked", subject: "Social Science", body: "Hello", btn_label: "Go", btn_url: "https://x.test" });
  assert.equal(B.parseBroadcast("-subject nonsense Hi").badSubject, true);
  calls.length = 0; await hook(msg(900, "/broadcast -subject maths New PYQ"));
  assert.match(texts()[1], /Send to <b>1<\/b> people \(all, Mathematics\)/); assert.equal(db.tg_broadcasts[0].subject, "Mathematics");
  calls.length = 0; await hook(cb(900, "bc:go:" + db.tg_broadcasts[0].id));
  assert.deepEqual(sent("sendMessage").filter(c => /New PYQ/.test(c.body.text)).map(c => c.body.chat_id), [102]);
  calls.length = 0; await hook(msg(900, "/broadcast -subject cooking hi")); assert.match(texts()[0], /Unknown subject/);
});
test("reminders menu toggles the new settings", async () => {
  resetDb();
  await hook(cb(100, "rm:qt")); assert.equal(db.tg_users[0].remind_quiz, 17);
  await hook(cb(100, "rm:qh:19")); assert.equal(db.tg_users[0].remind_quiz, 19);
  await hook(cb(100, "rm:qh:5")); assert.equal(db.tg_users[0].remind_quiz, 19);
  await hook(cb(100, "rm:vt")); assert.equal(db.tg_users[0].remind_revision, false);
  await hook(cb(100, "rm:nt")); assert.equal(db.tg_users[0].night_nudge, false);
  await hook(cb(100, "rm:wt")); assert.equal(db.tg_users[0].weekly_report, false);
  await hook(cb(100, "rm:qt")); assert.equal(db.tg_users[0].remind_quiz, null);
});

/* ---------------------------------------------------------------- downloads library + copies from website / Mini App */
const guestInit = id => makeInitData({ id, first_name: "G" + id });
test("Mini App guest: a free open file is copied into the chat and logged; paid, chapter practice and late chapters are not", async () => {
  resetDb();
  const g = guestInit(300);
  let r = await post({ action: "deliver", initData: g, pdf_id: 1 });
  assert.equal(r.body.sent, true); assert.equal(sent("sendDocument").length, 1); assert.equal(sent("sendDocument")[0].body.chat_id, 300);
  assert.deepEqual(db.tg_downloads.map(d => [d.tg_id, d.pdf_id]), [[300, 1]]);
  assert.ok(db.tg_users.find(u => u.tg_id === 300).user_id == null);
  for (const [id, why] of [[2, "paid"], [3, "locked"], [5, "locked"]]) { calls.length = 0; r = await post({ action: "deliver", initData: g, pdf_id: id }); assert.equal(r.body.sent, false, "pdf " + id); assert.equal(r.body.reason, why); assert.equal(sent("sendDocument").length, 0); }
  calls.length = 0; r = await post({ action: "deliver", initData: g, pdf_id: 4 }); assert.equal(r.body.sent, true, "CBSE material is free for everyone");
  assert.equal(rpcLog.filter(x => x.name === "bump_download").length, 0, "client copies are not counted twice");
});
test("website path: needs a logged-in, linked account; paid files need an approved payment; admins bypass", async () => {
  resetDb();
  let r = await post({ action: "deliver", pdf_id: 1 }); assert.equal(r.code, 401);
  r = await post({ action: "deliver", pdf_id: 1, access_token: "x".repeat(25) }); assert.equal(r.code, 401);
  r = await post({ action: "deliver", pdf_id: 1, access_token: "TOKBOB" + "x".repeat(20) }); assert.equal(r.body.sent, false); assert.equal(r.body.reason, "no_chat");   // Bob has no linked Telegram
  r = await post({ action: "deliver", pdf_id: 2, access_token: "TOKALICE" + "x".repeat(20) }); assert.equal(r.body.reason, "paid");
  db.payments.push({ user_id: "u-alice", pdf_id: 2, status: "approved" });
  r = await post({ action: "deliver", pdf_id: 2, access_token: "TOKALICE" + "x".repeat(20) }); assert.equal(r.body.sent, true); assert.equal(sent("sendDocument")[0].body.chat_id, 100);
  // the Mini App with a mismatching session never mixes accounts
  r = await post({ action: "deliver", pdf_id: 1, initData: makeInitData({ id: 100, first_name: "Alice" }), access_token: "TOKBOB" + "x".repeat(20) }); assert.equal(r.body.reason, "mismatch");
});
test("deliver: setting off, 2-minute duplicate, hourly cap, missing or hidden file", async () => {
  resetDb();
  const a = makeInitData({ id: 100, first_name: "Alice" });
  db.tg_users[0].save_downloads = false; let r = await post({ action: "deliver", initData: a, pdf_id: 1 }); assert.equal(r.body.reason, "off");
  db.tg_users[0].save_downloads = true; r = await post({ action: "deliver", initData: a, pdf_id: 1 }); assert.equal(r.body.sent, true);
  r = await post({ action: "deliver", initData: a, pdf_id: 1 }); assert.equal(r.body.reason, "recent");
  db.tg_users[0].dl_window = new Date().toISOString(); db.tg_users[0].dl_count = 20; r = await post({ action: "deliver", initData: a, pdf_id: 3 }); assert.equal(r.body.reason, "rate");
  db.tg_users[0].dl_count = 0; db.pdfs[2].hidden = true; r = await post({ action: "deliver", initData: a, pdf_id: 3 }); assert.equal(r.body.reason, "missing");
  r = await post({ action: "deliver", initData: a, pdf_id: "abc" }); assert.equal(r.body.reason, "bad_pdf");
});
test("downloads view: list, tap to get again (guests too, same rules), toggle, deep link", async () => {
  resetDb();
  db.tg_users.push(tgu({ tg_id: 300, first_name: "G" }));
  db.tg_downloads.push({ tg_id: 300, pdf_id: 1, created_at: "2026-12-01T00:00:00Z" }, { tg_id: 300, pdf_id: 2, created_at: "2026-12-02T00:00:00Z" });
  await hook(msg(300, "/downloads"));
  let kb = sent("sendMessage")[0].body.reply_markup.inline_keyboard.flat();
  assert.deepEqual(kb.filter(b => /^dl:g:/.test(b.callback_data)).map(b => b.callback_data), ["dl:g:2", "dl:g:1"]);
  calls.length = 0; await hook(cb(300, "dl:g:1")); assert.equal(sent("sendDocument").length, 1);
  calls.length = 0; await hook(cb(300, "dl:g:2")); assert.equal(sent("sendDocument").length, 0); assert.match(texts()[0], /paid PDF/);
  calls.length = 0; await hook(cb(300, "dl:t")); assert.equal(db.tg_users.find(u => u.tg_id === 300).save_downloads, false); assert.match(sent("editMessageText")[0].body.text, /OFF/);
  calls.length = 0; await hook(msg(300, "/start pdf_4")); assert.equal(sent("sendDocument").length, 1);
  calls.length = 0; await hook(msg(300, "/start pdf_3")); assert.equal(sent("sendDocument").length, 0); assert.match(texts()[0], /Log in or sign up/);
  // pagination: 9 downloads -> second page exists
  resetDb(); for (let i = 0; i < 9; i++) { db.pdfs.push({ id: 100 + i, title: "F" + i, type: "Notes", price: 0, hidden: false, file_path: "f", chapter_id: null }); db.tg_downloads.push({ tg_id: 100, pdf_id: 100 + i, created_at: "2026-12-0" + (i + 1) + "T00:00:00Z" }); }
  await hook(msg(100, "/downloads")); kb = sent("sendMessage")[0].body.reply_markup.inline_keyboard.flat();
  assert.equal(kb.filter(b => /^dl:g:/.test(b.callback_data)).length, 8); assert.ok(kb.some(b => b.callback_data === "dl:l:1"));
  for (const b of kb) assert.ok(Buffer.byteLength(b.callback_data || "x") <= 64);
});
test("bot downloads also land in the library and are counted once", async () => {
  resetDb(); await hook(cb(100, "pd:g:1"));
  assert.deepEqual(db.tg_downloads.map(d => d.pdf_id), [1]);
  assert.equal(rpcLog.filter(x => x.name === "bump_download").length, 1);
});

/* ---------------------------------------------------------------- guests in api/ai.js */
const aiCall = async (headers, body = { kind: "doubt", text: "why is the sky blue" }, extra = {}) => { const r = res(); r.setHeader = () => {}; await ai(Object.assign({ method: "POST", headers, body }, extra), r); return r; };
test("ai.js: Mini App guest is also counted by the verified Telegram id; forged ids are ignored; bot calls carry no network address", async () => {
  resetDb(); const gid = "g".repeat(20);
  rpcs.guest_ai_check = () => ({ ok: false, why: "tg" });
  let r = await aiCall({ "x-guest-id": gid, "x-tg-init": makeInitData({ id: 4242, first_name: "A" }), "x-forwarded-for": "1.2.3.4" });
  assert.equal(r.code, 429); assert.equal(r.body.code, "guest_limit");
  let c = rpcLog.find(x => x.name === "guest_ai_check").body; assert.equal(c.p_tg, "4242"); assert.ok(c.p_ip && c.p_ip.length > 8);
  rpcLog.length = 0; await aiCall({ "x-guest-id": gid, "x-tg-init": "user=%7B%22id%22%3A1%7D&hash=bad", "x-forwarded-for": "1.2.3.4" });
  c = rpcLog.find(x => x.name === "guest_ai_check").body; assert.equal(c.p_tg, undefined);
  rpcLog.length = 0; await aiCall({ "x-guest-id": ("tgbot9").padEnd(16, "0") }, undefined, { __tgBot: "9" });
  c = rpcLog.find(x => x.name === "guest_ai_check").body; assert.equal(c.p_tg, "9"); assert.equal(c.p_ip, "");
  // a browser cannot fake the in-process flag through a header
  rpcLog.length = 0; await aiCall({ "x-guest-id": gid, "x-tg-id": "9", "x-forwarded-for": "1.2.3.4" });
  c = rpcLog.find(x => x.name === "guest_ai_check").body; assert.equal(c.p_tg, undefined); assert.ok(c.p_ip);
});
test("ai.js: before migration 15 the guest check falls back to the old counting instead of failing", async () => {
  resetDb(); let n = 0;
  rpcs.guest_ai_check = b => { n++; return "p_tg" in b ? { code: "PGRST202", message: "no function" } : { ok: false, why: "gid" }; };
  const r = await aiCall({ "x-guest-id": "g".repeat(20), "x-tg-init": makeInitData({ id: 5, first_name: "A" }) });
  assert.equal(n, 2); assert.equal(r.code, 429);
});
test("ai.js: doubts accept a photo now; other file rules unchanged", async () => {
  resetDb();
  rpcs.guest_ai_check = () => ({ ok: false });
  let r = await aiCall({ "x-guest-id": "g".repeat(20) }, { kind: "doubt", text: "", file: { mime: "image/png", data: "AAAA" } }); assert.equal(r.code, 429);          // accepted, stopped only by the limit
  r = await aiCall({ "x-guest-id": "g".repeat(20) }, { kind: "doubt", text: "x", file: { mime: "text/html", data: "AAAA" } }); assert.equal(r.code, 400);
});

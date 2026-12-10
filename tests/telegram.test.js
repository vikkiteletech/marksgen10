"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");

process.env.TG_BOT_TOKEN = "123456:TESTTOKEN";
process.env.TG_WEBHOOK_SECRET = "whsecret";
process.env.CRON_SECRET = "cronsecret";
process.env.SITE_URL = "https://site.test";
process.env.SUPABASE_URL = "https://supa.test";
process.env.SUPABASE_ANON_KEY = "anon";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
process.env.TG_BOT_USERNAME = "testbot";
process.env.TG_ADMIN_IDS = "900";

const T = require("../api/_tg");
const B = require("../api/_tgbot");
const webhook = require("../api/tg-webhook");
const cron = require("../api/tg-cron");
const auth = require("../api/tg-auth");

/* ---------------------------------------------------------------- independent initData builder (Telegram's documented algorithm) */
function makeInitData(user, authDate = Math.floor(Date.now() / 1000), token = process.env.TG_BOT_TOKEN) {
  const f = { auth_date: String(authDate), query_id: "AAH", user: JSON.stringify(user) };
  const dcs = Object.keys(f).sort().map(k => k + "=" + f[k]).join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(token).digest();
  f.hash = crypto.createHmac("sha256", secret).update(dcs).digest("hex");
  return new URLSearchParams(f).toString();
}

/* ---------------------------------------------------------------- tiny fake Telegram + Supabase */
let db, calls;
function resetDb() {
  calls = [];
  db = {
    tg_users: [
      { tg_id: 100, user_id: "u-alice", first_name: "Alice", username: "alice_tg", ref_code: "alice123", ref_by: null, ref_rewarded: false, premium_waitlist: false, blocked: false, remind_morning: 8, remind_evening: 20, last_morning: null, last_evening: null, last_seen: new Date().toISOString() }
    ],
    profiles: [
      { id: "u-alice", username: "alice", full_name: "Alice K", points: 40, streak: 3, exam_date: null, is_admin: false },
      { id: "u-bob", username: "bob", full_name: "Bob", points: 10, streak: 1, exam_date: null, is_admin: false },
      { id: "u-admin", username: "owner", full_name: "Owner", points: 0, streak: 0, exam_date: null, is_admin: true }
    ],
    plans: [{ user_id: "u-alice", day: T.plannerDay(), tasks: [{ id: "t1", title: "Real Numbers theory", subject: "Mathematics", mins: 45 }, { id: "t2", title: "Quadratic practice", subject: "Mathematics", mins: 30 }, { id: "t3", title: "dropped one", mins: 10, dropped: true }] }],
    task_completions: [{ user_id: "u-alice", day: T.plannerDay(), task_id: "t1" }],
    pdfs: [
      { id: 1, title: "Free Notes", subject: "Mathematics", type: "Notes", price: 0, file_path: "m/free.pdf", hidden: false },
      { id: 2, title: "Paid Sample Paper", subject: "Mathematics", type: "Sample papers", price: 99, file_path: "m/paid.pdf", hidden: false }
    ],
    payments: [], settings: [{ key: "bot_username", value: "" }, { key: "exam_start", value: "2027-02-17" }, { key: "exam_confirmed", value: "no" }, { key: "telegram_url", value: "https://t.me/example_bot" }, { key: "tg_ref_points", value: "5" }],
    tg_broadcasts: [], alerts: [], posts: [], study_time: []
  };
}
const row = (t, q) => {
  const filters = q.split("&").filter(x => x.includes("="));
  return db[t].filter(r => filters.every(f => {
    const i = f.indexOf("="), k = f.slice(0, i), v = decodeURIComponent(f.slice(i + 1));
    if (["select", "order", "limit", "offset"].includes(k)) return true;
    if (k === "or") { const m = /^\((\w+)\.is\.null,\w+\.neq\.(.+)\)$/.exec(v); return m ? (r[m[1]] == null || String(r[m[1]]) !== m[2]) : true; }
    if (v.startsWith("eq.")) return String(r[k]) === v.slice(3);
    if (v.startsWith("gt.")) return +r[k] > +v.slice(3);
    if (v === "not.is.null") return r[k] != null;
    if (v === "is.null") return r[k] == null;
    if (v.startsWith("in.(")) return v.slice(4, -1).split(",").includes(String(r[k]));
    return true;
  }));
};
const json = (b, status = 200, headers = {}) => ({ ok: status < 400, status, headers: { get: k => headers[k.toLowerCase()] || null }, json: async () => b, text: async () => JSON.stringify(b), arrayBuffer: async () => new TextEncoder().encode("PDFBYTES").buffer });

global.fetch = async (url, opts = {}) => {
  url = String(url);
  let m;
  if ((m = /^https:\/\/api\.telegram\.org\/bot[^/]+\/(\w+)/.exec(url))) {
    const body = opts.body && typeof opts.body === "string" ? JSON.parse(opts.body) : opts.body;
    calls.push({ method: m[1], body });
    return json({ ok: true, result: { message_id: 1 } });
  }
  if ((m = /^https:\/\/supa\.test\/rest\/v1\/rpc\/(\w+)/.exec(url))) {
    const b = JSON.parse(opts.body || "{}");
    if (m[1] === "tg_leaderboard") return json({ scope: b.p_scope, participants: 2, top: [{ rank: 1, username: "alice", points: 40, streak: 3, you: b.p_user === "u-alice" }, { rank: 2, username: "bob", points: 10, streak: 1, you: false }], me: b.p_user === "u-alice" ? { rank: 1, points: 40, streak: 3, username: "alice" } : null });
    if (m[1] === "tg_reward_referral") { const me = db.tg_users.find(u => u.tg_id === b.p_tg); if (me && me.ref_by && me.user_id && !me.ref_rewarded) { me.ref_rewarded = true; return json({ rewarded: true, pts: 5, referrer_tg: me.ref_by }); } return json({ rewarded: false }); }
    return json(null, 204);
  }
  if ((m = /^https:\/\/supa\.test\/rest\/v1\/([a-z_]+)\?(.*)$/.exec(url)) || (m = /^https:\/\/supa\.test\/rest\/v1\/([a-z_]+)$/.exec(url))) {
    const t = m[1], q = m[2] || "", method = opts.method || "GET";
    if (!db[t]) return json([]);
    if (method === "POST") { const b = JSON.parse(opts.body); const r = Object.assign({ id: db[t].length + 1, ref_code: "gen" + db[t].length, blocked: false, premium_waitlist: false, ref_rewarded: false, status: "draft", cursor: 0, sent: 0, failed: 0 }, b); db[t].push(r); return json([r], 201); }
    if (method === "PATCH") { row(t, q).forEach(r => Object.assign(r, JSON.parse(opts.body))); return json(null, 204); }
    const rows = row(t, q);
    if (opts.headers && opts.headers.Prefer === "count=exact") return json(rows, 206, { "content-range": "0-0/" + rows.length });
    return json(rows);
  }
  if (/\/storage\/v1\/object\/sign\/pdfs\//.test(url)) return json({ signedURL: "/object/sign/pdfs/x?token=abc" });
  if (/\/auth\/v1\/admin\/users\//.test(url)) return json({ id: "u-alice", email: "alice@x.com" });
  if (/\/auth\/v1\/admin\/generate_link/.test(url)) return json({ hashed_token: "HASH" });
  if (/\/auth\/v1\/verify/.test(url)) return json({ access_token: "ACC", refresh_token: "REF", expires_in: 3600, expires_at: 9999999999, token_type: "bearer" });
  if (/\/auth\/v1\/user$/.test(url)) return json((opts.headers.Authorization || "").includes("TOKBOB") ? { id: "u-bob" } : { id: "u-alice" });
  throw new Error("unexpected fetch " + url);
};

const res = () => { const r = { code: 0, body: null, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; }, send(b) { r.body = b; return r; } }; return r; };
const hook = async (update, secret = "whsecret") => { const r = res(); await webhook({ method: "POST", headers: { "x-telegram-bot-api-secret-token": secret }, body: update }, r); return r; };
const msg = (id, text, extra) => ({ message: Object.assign({ message_id: 5, from: { id, first_name: "Tester" + id }, chat: { id, type: "private" }, text }, extra) });
const cb = (id, data) => ({ callback_query: { id: "cbq1", from: { id, first_name: "T" }, message: { message_id: 7, chat: { id, type: "private" } }, data } });
const sent = (method) => calls.filter(c => c.method === method);

/* ---------------------------------------------------------------- pure helpers */
test("initData: valid, tampered, expired, wrong token", () => {
  const u = { id: 42, first_name: "A" };
  assert.equal(T.verifyInitData(makeInitData(u), process.env.TG_BOT_TOKEN).user.id, 42);
  assert.equal(T.verifyInitData(makeInitData(u).replace("%22A%22", "%22B%22"), process.env.TG_BOT_TOKEN), null);
  assert.equal(T.verifyInitData(makeInitData(u, Math.floor(Date.now() / 1000) - 90000), process.env.TG_BOT_TOKEN), null);
  assert.equal(T.verifyInitData(makeInitData(u, undefined, "999:OTHER"), process.env.TG_BOT_TOKEN), null);
  assert.equal(T.verifyInitData("", process.env.TG_BOT_TOKEN), null);
});
test("planner day rolls over at 08:00 IST exactly like the database", () => {
  assert.equal(T.plannerDay(new Date("2026-12-04T02:29:59Z")), "2026-12-03");   // 07:59:59 IST
  assert.equal(T.plannerDay(new Date("2026-12-04T02:30:00Z")), "2026-12-04");   // 08:00:00 IST
  assert.equal(T.plannerDay(new Date("2026-12-04T18:29:00Z")), "2026-12-04");   // 23:59 IST
  assert.equal(T.plannerDay(new Date("2026-12-04T18:30:00Z")), "2026-12-04");   // 00:00 IST next calendar day, still same planner day
  assert.equal(T.istHour(new Date("2026-12-04T02:30:00Z")), 8);
  assert.equal(T.istDate(new Date("2026-12-04T18:30:00Z")), "2026-12-05");
});
test("broadcast parser", () => {
  assert.deepEqual(B.parseBroadcast("hello world"), { audience: "all", body: "hello world", btn_label: null, btn_url: null });
  const b = B.parseBroadcast("-linked New PDF! | Open app | https://x.com/app");
  assert.equal(b.audience, "linked"); assert.equal(b.body, "New PDF!"); assert.equal(b.btn_url, "https://x.com/app");
  assert.equal(B.parseBroadcast("hi | Click | javascript:alert(1)").btn_url, null);
});

/* ---------------------------------------------------------------- webhook flows */
test("webhook rejects a wrong secret", async () => { resetDb(); assert.equal((await hook(msg(1, "/start"), "nope")).code, 401); assert.equal(calls.length, 0); });

test("/start with a referral link creates the user with ref_by, shows the app button", async () => {
  resetDb();
  const r = await hook(msg(555, "/start ref_alice123"));
  assert.equal(r.code, 200);
  const u = db.tg_users.find(x => x.tg_id === 555);
  assert.equal(u.ref_by, 100);
  const m = sent("sendMessage")[0].body;
  assert.match(m.text, /Welcome to OnlyBoards/);
  assert.equal(m.reply_markup.inline_keyboard[0][0].web_app.url, "https://site.test/app");
});
test("self-referral is ignored", async () => {
  resetDb(); await hook(msg(100, "/start ref_alice123"));
  assert.equal(db.tg_users.find(x => x.tg_id === 100).ref_by, null);
});

test("/today shows ticks, hides dropped tasks, and uses a ?p= deep link (not a #hash)", async () => {
  resetDb(); await hook(msg(100, "/today"));
  const m = sent("sendMessage")[0].body;
  assert.match(m.text, /✅ Real Numbers theory/); assert.match(m.text, /⬜ Quadratic practice/); assert.doesNotMatch(m.text, /dropped one/); assert.match(m.text, /1\/2 done/);
  assert.equal(m.reply_markup.inline_keyboard[0][0].web_app.url, "https://site.test/app?p=planner");
});
test("/today for an unlinked user asks to link", async () => {
  resetDb(); await hook(msg(777, "/today"));
  assert.match(sent("sendMessage")[0].body.text, /Link your OnlyBoards account/);
});

test("paid PDF is locked until payment approved; free PDF is sent; unlinked cannot download", async () => {
  resetDb();
  await hook(cb(100, "pd:g:2"));
  assert.equal(sent("sendDocument").length, 0); assert.match(sent("sendMessage")[0].body.text, /paid PDF/);
  db.payments.push({ user_id: "u-alice", pdf_id: 2, status: "approved" });
  calls.length = 0; await hook(cb(100, "pd:g:2"));
  assert.equal(sent("sendDocument").length, 1); assert.match(sent("sendDocument")[0].body.document, /storage\/v1\/object\/sign\/pdfs\/x\?token=abc/);
  calls.length = 0; await hook(cb(100, "pd:g:1")); assert.equal(sent("sendDocument").length, 1);
  calls.length = 0; await hook(cb(888, "pd:g:1")); assert.equal(sent("sendDocument").length, 0); assert.match(sent("sendMessage")[0].body.text, /Link your/);
});

test("rank, exam, community, refer, premium waitlist", async () => {
  resetDb();
  await hook(cb(100, "m:rank")); assert.match(sent("editMessageText")[0].body.text, /1\.? ?|🥇 alice/);
  calls.length = 0; await hook(msg(100, "/exam")); assert.match(sent("sendMessage")[0].body.text, /day/);
  calls.length = 0; await hook(msg(100, "/community")); assert.equal(sent("sendMessage")[0].body.reply_markup.inline_keyboard[0][0].url, "https://t.me/example_bot");
  calls.length = 0; await hook(msg(100, "/refer")); assert.match(sent("sendMessage")[0].body.text, /t\.me\/testbot\?start=ref_alice123/);
  calls.length = 0; await hook(cb(100, "pr:join")); assert.equal(db.tg_users[0].premium_waitlist, true);
});

test("reminders toggle and change hour", async () => {
  resetDb();
  await hook(cb(100, "rm:mt")); assert.equal(db.tg_users[0].remind_morning, null);
  await hook(cb(100, "rm:mh:10")); assert.equal(db.tg_users[0].remind_morning, 10);
  await hook(cb(100, "rm:eh:3")); assert.equal(db.tg_users[0].remind_evening, 20);   // out-of-range hour ignored
});

/* ---------------------------------------------------------------- cron */
test("cron: morning reminder sends once per day, evening only when tasks are pending", async () => {
  resetDb();
  const eight = new Date("2026-12-04T02:30:00Z");           // 08:00 IST
  db.plans[0].day = T.plannerDay(eight); db.task_completions[0].day = T.plannerDay(eight);
  assert.equal(await B.runReminders(Date.now() + 5000, eight), 1);
  assert.match(sent("sendMessage")[0].body.text, /Good morning, Alice/);
  assert.equal(await B.runReminders(Date.now() + 5000, new Date(eight.getTime() + 60000)), 0);   // same day: no repeat
  calls.length = 0;
  const evening = new Date("2026-12-04T14:30:00Z");         // 20:00 IST
  assert.equal(await B.runReminders(Date.now() + 5000, evening), 1);
  assert.match(sent("sendMessage")[0].body.text, /1 task still pending/);
});
test("cron endpoint needs the secret", async () => {
  resetDb(); let r = res(); await cron({ headers: {}, query: {} }, r); assert.equal(r.code, 401);
  r = res(); await cron({ headers: { "x-cron-secret": "cronsecret" }, query: {} }, r); assert.equal(r.code, 200);
});

/* ---------------------------------------------------------------- broadcast */
test("broadcast: non-admin ignored; admin gets preview, confirm sends to everyone", async () => {
  resetDb();
  db.tg_users.push({ tg_id: 900, user_id: null, first_name: "Admin", blocked: false, ref_code: "adm", last_seen: new Date().toISOString() });
  db.tg_users.push({ tg_id: 901, user_id: null, first_name: "Z", blocked: false, ref_code: "z", last_seen: new Date().toISOString() });
  await hook(msg(901, "/broadcast hi all")); assert.equal(calls.length, 0);
  await hook(msg(900, "/broadcast <b>Big news</b> | Open | https://site.test/app"));
  assert.equal(sent("sendMessage").length, 2); assert.match(sent("sendMessage")[1].body.text, /Send to <b>3<\/b> people/);
  const b = db.tg_broadcasts[0]; assert.equal(b.status, "draft");
  calls.length = 0; await hook(cb(900, "bc:go:" + b.id));
  assert.equal(db.tg_broadcasts[0].status, "done");
  assert.equal(db.tg_broadcasts[0].sent, 3);
  assert.equal(sent("sendMessage").filter(c => /Big news/.test(c.body.text)).length, 3);
});

/* ---------------------------------------------------------------- Mini App auth bridge */
const post = async body => { const r = res(); await auth({ method: "POST", body }, r); return r; };
test("tg-auth: rejects bad initData; login returns a session only for linked users", async () => {
  resetDb();
  assert.equal((await post({ action: "login", initData: "junk" })).code, 401);
  const alice = await post({ action: "login", initData: makeInitData({ id: 100, first_name: "Alice" }) });
  assert.equal(alice.body.linked, true); assert.equal(alice.body.session.access_token, "ACC");
  const stranger = await post({ action: "login", initData: makeInitData({ id: 4242, first_name: "New" }) });
  assert.equal(stranger.body.linked, false); assert.equal(stranger.body.session, undefined);
});
test("tg-auth: link verifies the website token, rewards the referrer once, refuses double-linking", async () => {
  resetDb();
  db.tg_users.push({ tg_id: 200, user_id: null, first_name: "Bob", ref_by: 100, ref_rewarded: false, blocked: false, ref_code: "bob", last_seen: new Date().toISOString() });
  const init = makeInitData({ id: 200, first_name: "Bob" });
  const ok = await post({ action: "link", initData: init, access_token: "x".repeat(10) + "TOKBOB" + "y".repeat(10) });
  assert.equal(ok.code, 200); assert.equal(db.tg_users.find(u => u.tg_id === 200).user_id, "u-bob");
  assert.ok(sent("sendMessage").some(c => c.body.chat_id === 100 && /\+5 points/.test(c.body.text)), "referrer notified");
  assert.ok(sent("sendMessage").some(c => c.body.chat_id === 200 && /Linked!/.test(c.body.text)), "student notified");
  assert.equal(db.tg_users.find(u => u.tg_id === 200).remind_morning, 8);
  const again = await post({ action: "link", initData: init, access_token: "x".repeat(10) + "TOKBOB" + "y".repeat(10) });
  assert.equal(again.body.already, true);
  const other = await post({ action: "link", initData: init, access_token: "z".repeat(30) });
  assert.equal(other.code, 409); assert.equal(other.body.error, "tg_already_linked");
});

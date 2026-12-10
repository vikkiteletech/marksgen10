"use strict";
/* OnlyBoards Telegram bot: views, commands, reminders, broadcasts. Private module (underscore = not a Vercel function). */
const T = require("./_tg");
const { env, esc, enc, sb, rpc, sbCount, settings, resetSettingsCache, tg, send, sendFx, sendPhoto, typing, btn, urlBtn, appBtn, plannerDay, istDate, istHour, addDays, clip, isHttps, siteUrl, adminIds, sleep, SUBJECTS, subjectFromWord } = T;

const BACK = [btn("⬅️ Menu", "m:menu")];
const fmtMin = m => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? h + "h " + r + "m" : h + "h") : r + " min"; };
const fmtHour = h => (h % 12 || 12) + (h < 12 ? " AM" : " PM");
const bar = (a, b, n = 10) => { const f = b ? Math.round((a / b) * n) : 0; return "▓".repeat(f) + "░".repeat(n - f); };
const medal = r => (r === 1 ? "🥇" : r === 2 ? "🥈" : r === 3 ? "🥉" : r + ".");
const botName = async () => (env("TG_BOT_USERNAME") || (await settings()).bot_username || "").replace(/^@/, "");
const isDropped = t => t && (t.dropped === true || t.dropped === "true");

/* ------------------------------------------------------------------ users */
async function loadRow(from, refCode) {
  let row = (await sb("tg_users?tg_id=eq." + from.id + "&select=*"))[0];
  if (!row) {
    let ref_by = null;
    if (refCode && /^[a-z0-9]{4,16}$/i.test(refCode)) {
      const r = (await sb("tg_users?ref_code=eq." + enc(refCode.toLowerCase()) + "&select=tg_id"))[0];
      if (r && r.tg_id !== from.id) ref_by = r.tg_id;
    }
    try {
      row = (await sb("tg_users", { method: "POST", headers: { Prefer: "return=representation" }, body: { tg_id: from.id, first_name: from.first_name || null, username: from.username || null, ref_by } }))[0];
      row._new = true;
    } catch (e) {
      if (e.status !== 409) throw e;
      row = (await sb("tg_users?tg_id=eq." + from.id + "&select=*"))[0];
    }
  } else {
    const stale = Date.now() - Date.parse(row.last_seen || 0) > 600000;
    const patch = {};
    if (stale) patch.last_seen = new Date().toISOString();
    if (row.blocked) patch.blocked = false;
    if ((from.first_name || null) !== row.first_name) patch.first_name = from.first_name || null;
    if ((from.username || null) !== row.username) patch.username = from.username || null;
    if (Object.keys(patch).length) { await sb("tg_users?tg_id=eq." + from.id, { method: "PATCH", body: patch }); Object.assign(row, patch); }
  }
  return row;
}
async function loadProfile(row) {
  if (!row || !row.user_id) return null;
  return (await sb("profiles?id=eq." + row.user_id + "&select=id,username,full_name,points,streak,exam_date,is_admin,class_level"))[0] || null;
}
const nameOf = ctx => (ctx.prof && (ctx.prof.full_name || ctx.prof.username)) || ctx.from.first_name || "there";
const isAdmin = ctx => adminIds().includes(String(ctx.from.id)) || !!(ctx.prof && ctx.prof.is_admin);

/* ------------------------------------------------------------------ today's planner */
async function loadToday(userIds, day) {
  const out = new Map();
  for (let i = 0; i < userIds.length; i += 100) {
    const ids = userIds.slice(i, i + 100).join(",");
    const [plans, comps] = await Promise.all([
      sb("plans?day=eq." + day + "&user_id=in.(" + ids + ")&select=user_id,tasks,summary"),
      sb("task_completions?day=eq." + day + "&user_id=in.(" + ids + ")&select=user_id,task_id&limit=1000")
    ]);
    (plans || []).forEach(p => out.set(p.user_id, { tasks: Array.isArray(p.tasks) ? p.tasks : [], summary: p.summary, done: new Set() }));
    (comps || []).forEach(c => { const e = out.get(c.user_id); if (e) e.done.add(String(c.task_id)); });
  }
  return out;
}
function todayStats(entry) {
  const list = entry ? entry.tasks.filter(t => t && !isDropped(t)) : [];
  let done = 0, left = 0;
  list.forEach(t => { if (entry.done.has(String(t.id))) done++; else left += +t.mins || 0; });
  return { list, done, left, total: list.length };
}
function renderToday(day, entry) {
  const d = new Date(day + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const st = todayStats(entry);
  if (!st.total) return "📅 <b>Today · " + d + "</b>\n\nNo plan for today yet.";
  const lines = st.list.slice(0, 25).map(t => (entry.done.has(String(t.id)) ? "✅" : "⬜") + " " + esc(t.title || "Study task") + (t.subject ? " · <i>" + esc(t.subject) + "</i>" : "") + (t.mins ? " · " + Math.round(t.mins) + " min" : ""));
  if (st.total > 25) lines.push("…and " + (st.total - 25) + " more");
  const head = "📅 <b>Today · " + d + "</b>\n" + bar(st.done, st.total) + " " + st.done + "/" + st.total + " done" + (st.left ? " · " + fmtMin(st.left) + " left" : " · all done 🎉") + "\n\n";
  return head + (lines.length > 6 ? "<blockquote expandable>" + lines.join("\n") + "</blockquote>" : lines.join("\n"));
}

/* ------------------------------------------------------------------ views (each returns {text, kb}) */
const linkPrompt = () => ({
  text: "🔗 <b>Link your OnlyBoards account</b>\n\nOpen the app and log in with your email (tap \"Email me a login code\" if you signed up with Google). It links to this Telegram automatically, and then your planner, PDFs, rank and reminders work right here in chat.",
  kb: [[appBtn("📱 Open OnlyBoards")], BACK]
});

/* four main buttons + More. Every older command keeps working. */
function menuKb() {
  return [
    [appBtn("📱 Open OnlyBoards App")],
    [btn("📅 Today", "m:today"), btn("📚 Study material", "m:pdfs")],
    [btn("🧠 Practice", "m:practice"), btn("➕ More", "m:more")]
  ];
}
async function vMenu(ctx) {
  const linked = !!ctx.prof;
  return { text: "Hi <b>" + esc(nameOf(ctx)) + "</b> 👋\nWhat would you like to do?" + (linked ? "" : "\n\n<i>Open the app once to link your account. Then your plan, rank and reminders work here too.</i>"), kb: menuKb() };
}
async function vStart(ctx) {
  const m = await vMenu(ctx);
  m.text = "👋 <b>Welcome to OnlyBoards, " + esc(nameOf(ctx)) + "!</b>\nEverything you need for CBSE Class 10 boards, with every step to master it: daily plan, PDFs, quizzes and AI help, right here in Telegram.\n\n" + (ctx.prof ? "You're linked. Pick something 👇" : "Open the app once to link your account, then everything works here too.");
  m.banner = true;
  return m;
}
async function vMore() {
  return {
    text: "➕ <b>More</b>",
    kb: [
      [btn("🏆 Rank", "m:rank"), btn("👤 My stats", "m:me")],
      [btn("📢 Updates", "m:news"), btn("🔔 Subject alerts", "m:subjects")],
      [btn("📥 My downloads", "m:downloads"), btn("⏰ Reminders", "m:reminders")],
      [btn("🎁 Refer & earn", "m:refer"), btn("🛍 Shop", "m:shop")],
      [btn("💎 Premium", "m:premium"), btn("🔗 Community", "m:community")],
      [btn("⏳ Exam countdown", "m:exam"), btn("❓ Help", "m:help")],
      BACK
    ]
  };
}
async function vPractice() {
  return {
    text: "🧠 <b>Practice</b>\nA quick question a day builds marks. Or just type any doubt here, or send a photo of it.",
    kb: [[btn("🎯 Quick question", "qz:go"), btn("📌 Revisions due", "m:rev")], [btn("❓ Ask a doubt", "m:doubt")], [appBtn("📘 Quizzes in the app", "quizzes"), appBtn("⏱ Mock tests", "mocks")], BACK]
  };
}
async function vDoubtHelp() {
  return { text: "❓ <b>Ask a doubt</b>\nJust type your question in this chat, or send a clear photo of it. I'll explain step by step.\n\n<i>Free tries are limited every day.</i>", kb: [[appBtn("📱 Open DoubtAI", "t/doubt")], BACK] };
}
async function vHelp() {
  return {
    text: "❓ <b>Commands</b>\n/today · today's task checklist\n/quiz · one quick question a day\n/pdfs · study material (or /search words)\n/downloads · files you've downloaded\n/revise · revisions due today\n/rank · leaderboard\n/me · points, streak, progress\n/exam · days left for boards\n/news · alerts and blog posts\n/subjects · pick subject alerts\n/refer · invite friends, earn points\n/shop · paid PDFs and your orders\n/reminders · reminders and the daily quiz time\n/community · our links\n/app · open the full app\n/unlink · disconnect your account\n\n💬 Or type any doubt, or send a photo of it.\n🔎 In any chat, type @" + (env("TG_BOT_USERNAME") || "the bot") + " and a topic to share a PDF.",
    kb: [[appBtn("📱 Open OnlyBoards App")], BACK]
  };
}
async function vToday(ctx) {
  if (!ctx.prof) return linkPrompt();
  const day = plannerDay();
  const e = (await loadToday([ctx.prof.id], day)).get(ctx.prof.id);
  const kb = [[appBtn("📱 Open planner", "planner")], [btn("🔄 Refresh", "m:today"), btn("⬅️ Menu", "m:menu")]];
  if (!e || !e.tasks.length) return { text: renderToday(day, null) + "\nOpen the planner and tap <b>Get Today's Plan</b>.", kb };
  const st = todayStats(e);
  if (X) await X.cheerIfDone(ctx, st);
  return { text: renderToday(day, e) + "\n\n<i>Tasks are ticked inside the app (the focus timer verifies them).</i>", kb };
}
function daysLeft(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr || ""); if (!m) return null;
  const t = istDate().split("-").map(Number);
  return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(t[0], t[1] - 1, t[2])) / 864e5);
}
async function vExam(ctx) {
  const s = await settings();
  const date = (ctx.prof && ctx.prof.exam_date) || s.exam_start || "";
  const n = daysLeft(date);
  let text;
  if (n === null) text = "⏳ No exam date is set yet. Set yours in the planner.";
  else if (n > 0) text = "⏳ <b>" + n + " day" + (n === 1 ? "" : "s") + "</b> to go\n" + new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) + (!(ctx.prof && ctx.prof.exam_date) && s.exam_confirmed !== "yes" ? "\n<i>Tentative date until CBSE confirms.</i>" : "");
  else if (n === 0) text = "⏳ <b>Exams start today.</b> All the best! 💪";
  else text = "⏳ The exam date has passed. Update it in the planner.";
  return { text, kb: [[appBtn("📱 Open planner", "planner")], BACK] };
}
async function vRank(ctx, scope) {
  scope = ["all", "week", "today"].includes(scope) ? scope : "all";
  const r = await rpc("tg_leaderboard", { p_scope: scope, p_user: ctx.prof ? ctx.prof.id : null, p_limit: 10 });
  const title = { all: "All time", week: "This week", today: "Today" }[scope];
  const top = (r.top || []).map(x => medal(x.rank) + " " + esc(x.username) + (x.you ? " 👈" : "") + " · " + x.points + " pts" + (x.streak ? " · 🔥" + x.streak : ""));
  let text = "🏆 <b>Leaderboard · " + title + "</b>\n\n" + (top.length ? top.join("\n") : "Nobody has points yet. Be the first!");
  if (r.me) text += "\n\nYou: <b>#" + r.me.rank + "</b> · " + r.me.points + " pts";
  else if (!ctx.prof) text += "\n\n<i>Link your account to see your own rank.</i>";
  const kb = [[btn(scope === "all" ? "• All time" : "All time", "rk:all"), btn(scope === "week" ? "• Week" : "Week", "rk:week"), btn(scope === "today" ? "• Today" : "Today", "rk:today")], [appBtn("📱 Full leaderboard", "board")], BACK];
  return { text, kb };
}
async function vMe(ctx) {
  if (!ctx.prof) return linkPrompt();
  const p = ctx.prof, day = plannerDay();
  const [lb, tod, st] = await Promise.all([
    rpc("tg_leaderboard", { p_scope: "all", p_user: p.id, p_limit: 1 }),
    loadToday([p.id], day),
    sb("study_time?user_id=eq." + p.id + "&day=eq." + day + "&select=seconds").catch(() => [])
  ]);
  const ts = todayStats(tod.get(p.id));
  const s = await settings(), n = daysLeft(p.exam_date || s.exam_start);
  const secs = st && st[0] ? st[0].seconds : 0;
  const text = "👤 <b>" + esc(p.full_name || p.username) + "</b> (@" + esc(p.username) + ")\n\n" +
    "🏆 " + (lb.me ? "Rank <b>#" + lb.me.rank + "</b> · " : "") + p.points + " points\n" +
    "🔥 Streak: <b>" + (p.streak || 0) + "</b> day" + (p.streak === 1 ? "" : "s") + "\n" +
    "📅 Today: " + (ts.total ? ts.done + "/" + ts.total + " tasks" : "no plan yet") + (secs ? " · ⏱ " + fmtMin(secs / 60) + " focused" : "") + "\n" +
    (n !== null && n > 0 ? "⏳ Boards in <b>" + n + "</b> days" : "");
  return { text: text.trim(), kb: [[appBtn("📊 Open analytics", "analytics")], [btn("📅 Today's tasks", "m:today"), btn("⬅️ Menu", "m:menu")]] };
}
async function vNews() {
  const [alerts, posts] = await Promise.all([
    sb("alerts?select=id,title,body,link,created_at&order=id.desc&limit=5"),
    sb("posts?published=eq.true&select=id,title&order=created_at.desc&limit=4")
  ]);
  let text = "📢 <b>Updates</b>\n\n";
  text += (alerts || []).length ? alerts.map(a => "• <b>" + esc(a.title) + "</b>" + (a.body ? "\n  " + esc(clip(a.body, 140)) : "") + (isHttps(a.link) ? "\n  <a href=\"" + esc(a.link) + "\">Open link</a>" : "")).join("\n\n") : "No alerts right now.";
  const kb = (posts || []).map(p => [appBtn("📝 " + clip(p.title, 48), "post/" + p.id)]);
  kb.push([appBtn("📖 CBSE blog", "blog")]); kb.push(BACK);
  return { text, kb };
}
async function vCommunity() {
  const s = await settings();
  const items = [["telegram_url", "💬 Telegram"], ["whatsapp_url", "🟢 WhatsApp"], ["instagram_url", "📸 Instagram"], ["youtube_url", "▶️ YouTube"]].filter(x => isHttps(s[x[0]]));
  const kb = items.map(x => [urlBtn(x[1], s[x[0]])]);
  if (siteUrl()) kb.push([urlBtn("🌐 Website", siteUrl())]);
  kb.push(BACK);
  return { text: "🔗 <b>Our community</b>\nJoin the channels below for updates, doubts and announcements.", kb };
}
async function vRefer(ctx) {
  const s = await settings(), bot = await botName();
  const link = "https://t.me/" + bot + "?start=ref_" + ctx.row.ref_code;
  const [total, paid] = await Promise.all([sbCount("tg_users?ref_by=eq." + ctx.from.id + "&select=tg_id"), sbCount("tg_users?ref_by=eq." + ctx.from.id + "&ref_rewarded=eq.true&select=tg_id")]);
  const pts = s.tg_ref_points || "5";
  const text = "🎁 <b>Refer & earn</b>\n\nShare your link. When a friend joins and links their OnlyBoards account, you get <b>+" + esc(pts) + " points</b> on the leaderboard.\n\n🔗 <code>" + esc(link) + "</code>\n\nJoined with your link: <b>" + total + "</b>\nRewarded: <b>" + paid + "</b>" + (ctx.prof ? "" : "\n\n<i>Link your own account to receive points.</i>");
  const share = "https://t.me/share/url?url=" + enc(link) + "&text=" + enc("Everything for CBSE Class 10 boards, step by step, on OnlyBoards: planner, PDFs, quizzes and AI tools 📚");
  return { text, kb: [[urlBtn("📤 Share with friends", share)], BACK] };
}
async function vShop(ctx, mode) {
  if (mode === "my") {
    if (!ctx.prof) return linkPrompt();
    const pays = await sb("payments?user_id=eq." + ctx.prof.id + "&select=status,amount,pdf_id,pdfs(title)&order=created_at.desc&limit=8");
    const em = { pending: "⏳", approved: "✅", rejected: "❌" };
    const text = "📦 <b>My purchases</b>\n\n" + ((pays || []).length ? pays.map(p => (em[p.status] || "•") + " " + esc((p.pdfs && p.pdfs.title) || "PDF") + " · ₹" + (p.amount || 0) + " · " + p.status).join("\n") : "No purchases yet.");
    const kb = (pays || []).filter(p => p.status === "approved").map(p => [btn("📥 " + clip((p.pdfs && p.pdfs.title) || "PDF", 40), "pd:g:" + p.pdf_id)]);
    kb.push([btn("🛍 Shop", "m:shop"), btn("⬅️ Menu", "m:menu")]);
    return { text, kb };
  }
  const items = await sb("pdfs?hidden=eq.false&price=gt.0&select=id,title,price,subject&order=created_at.desc&limit=8");
  const text = "🛍 <b>Shop</b>\nPremium PDFs. Pay inside the app, the admin approves, then download here or in the app.\n\n" + ((items || []).length ? items.map(p => "• " + esc(p.title) + " — <b>₹" + p.price + "</b>").join("\n") : "No paid PDFs right now.");
  const kb = (items || []).map(p => [appBtn("🛒 " + clip(p.title, 36) + " · ₹" + p.price, "pdf/" + p.id)]);
  kb.push([btn("📦 My purchases", "sh:my")]); kb.push([appBtn("🛍 Open full shop", "shop"), btn("⬅️ Menu", "m:menu")]);
  return { text, kb };
}
async function vPremium(ctx) {
  const on = !!ctx.row.premium_waitlist;
  return {
    text: "💎 <b>OnlyBoards Premium</b>\n\nComing soon.\nJoin the waitlist and you'll be the first to know when it opens." + (on ? "\n\n✅ You're on the waitlist." : ""),
    kb: [[btn(on ? "🚫 Leave waitlist" : "🔔 Notify me", on ? "pr:leave" : "pr:join")], BACK]
  };
}
async function vReminders(ctx, act, val) {
  if (!ctx.prof) return linkPrompt();
  const patch = {}, r = ctx.row;
  if (act === "mt") patch.remind_morning = r.remind_morning == null ? 8 : null;
  if (act === "et") patch.remind_evening = r.remind_evening == null ? 20 : null;
  if (act === "mh" && +val >= 8 && +val <= 11) patch.remind_morning = +val;
  if (act === "eh" && +val >= 17 && +val <= 23) patch.remind_evening = +val;
  if (act === "qt") patch.remind_quiz = r.remind_quiz == null ? 17 : null;
  if (act === "qh" && +val >= 12 && +val <= 21) patch.remind_quiz = +val;
  if (act === "vt") patch.remind_revision = r.remind_revision === false;
  if (act === "nt") patch.night_nudge = r.night_nudge === false;
  if (act === "wt") patch.weekly_report = r.weekly_report === false;
  if (Object.keys(patch).length) { await sb("tg_users?tg_id=eq." + ctx.from.id, { method: "PATCH", body: patch }); Object.assign(r, patch); }
  const m = r.remind_morning, e = r.remind_evening, q = r.remind_quiz;
  const on = v => (v === false ? "<b>off</b>" : "<b>on</b>");
  const text = "⏰ <b>Reminders</b> (India time)\n\n🌅 Morning plan: " + (m == null ? "<b>off</b>" : "<b>" + fmtHour(m) + "</b>") + "\n🌙 Evening nudge: " + (e == null ? "<b>off</b>" : "<b>" + fmtHour(e) + "</b>") +
    "\n🎯 Daily quiz: " + (q == null ? "<b>off</b>" : "<b>" + fmtHour(q) + "</b>") + "\n📌 Revisions due (4 PM): " + on(r.remind_revision) + "\n🔥 Streak and rank nudge (9 PM): " + on(r.night_nudge) + "\n📊 Sunday report (7 PM): " + on(r.weekly_report) +
    "\n\nMorning sends today's plan. Evening reminds you of what's left.";
  const kb = [
    [btn(m == null ? "🌅 Morning: turn on" : "🌅 Morning: turn off", "rm:mt")],
    [8, 9, 10, 11].map(h => btn((m === h ? "✓ " : "") + fmtHour(h), "rm:mh:" + h)),
    [btn(e == null ? "🌙 Evening: turn on" : "🌙 Evening: turn off", "rm:et")],
    [17, 18, 19, 20, 21, 22].map(h => btn((e === h ? "✓ " : "") + (h % 12), "rm:eh:" + h)),
    [btn(q == null ? "🎯 Daily quiz: turn on" : "🎯 Daily quiz: turn off", "rm:qt")],
    [16, 17, 18, 19].map(h => btn((q === h ? "✓ " : "") + fmtHour(h), "rm:qh:" + h)),
    [btn(r.remind_revision === false ? "📌 Revisions: on" : "📌 Revisions: off", "rm:vt"), btn(r.night_nudge === false ? "🔥 Nudge: on" : "🔥 Nudge: off", "rm:nt")],
    [btn(r.weekly_report === false ? "📊 Report: on" : "📊 Report: off", "rm:wt")],
    BACK
  ];
  return { text, kb };
}

/* ------------------------------------------------------------------ PDFs */
async function subjectList() {
  const rows = await sb("pdfs?hidden=eq.false&select=subject&limit=1000");
  return [...new Set((rows || []).map(r => r.subject).filter(Boolean))].sort();
}
async function typeList(subject) {
  const rows = await sb("pdfs?hidden=eq.false&subject=eq." + enc(subject) + "&select=type&limit=1000");
  return [...new Set((rows || []).map(r => r.type).filter(Boolean))].sort();
}
async function vPdfRoot() {
  const subs = await subjectList();
  const kb = [[btn("🆕 Latest uploads", "pd:l:x:x:0")]];
  for (let i = 0; i < subs.length; i += 2) kb.push(subs.slice(i, i + 2).map((s, j) => btn("📘 " + clip(s, 22), "pd:s:" + (i + j))));
  kb.push([appBtn("📱 Browse everything in the app", "pdfs")]); kb.push(BACK);
  return { text: "📚 <b>Study material</b>\nPick a subject, or see the latest uploads.\n<i>Tip: /search real numbers</i>", kb };
}
async function vPdfSubject(si) {
  const subs = await subjectList(), s = subs[+si];
  if (!s) return vPdfRoot();
  const types = await typeList(s);
  const kb = [[btn("All types", "pd:l:" + si + ":x:0")]];
  for (let i = 0; i < types.length; i += 2) kb.push(types.slice(i, i + 2).map((t, j) => btn(clip(t, 22), "pd:l:" + si + ":" + (i + j) + ":0")));
  kb.push([btn("⬅️ Subjects", "m:pdfs")]);
  return { text: "📘 <b>" + esc(s) + "</b>\nWhich type?", kb };
}
function pdfButtons(items) { return items.map(p => [btn((p.price ? "🔒 ₹" + p.price + " · " : "📄 ") + clip(p.title, 46), "pd:g:" + p.id)]); }
async function vPdfList(si, ti, pg) {
  pg = Math.max(0, +pg || 0);
  let subject = null, type = null;
  if (si !== "x") { const subs = await subjectList(); subject = subs[+si]; if (subject && ti !== "x") type = (await typeList(subject))[+ti] || null; }
  let q = "pdfs?hidden=eq.false&select=id,title,price,subject,type&order=pinned.desc,created_at.desc&limit=9&offset=" + pg * 8;
  if (subject) q += "&subject=eq." + enc(subject);
  if (type) q += "&type=eq." + enc(type);
  const rows = await sb(q), items = (rows || []).slice(0, 8), more = (rows || []).length > 8;
  const kb = pdfButtons(items);
  const nav = [];
  if (pg > 0) nav.push(btn("◀️ Prev", "pd:l:" + si + ":" + ti + ":" + (pg - 1)));
  if (more) nav.push(btn("Next ▶️", "pd:l:" + si + ":" + ti + ":" + (pg + 1)));
  if (nav.length) kb.push(nav);
  kb.push([btn("⬅️ Back", si === "x" ? "m:pdfs" : "pd:s:" + si)]);
  const title = subject ? esc(subject) + (type ? " · " + esc(type) : "") : "Latest uploads";
  return { text: "📚 <b>" + title + "</b>\n" + (items.length ? "Tap a file to get it here in chat." : "Nothing here yet."), kb };
}
async function vSearch(term) {
  const t = String(term || "").replace(/[*,()%"'\\]/g, " ").trim().slice(0, 40);
  if (t.length < 2) return { text: "🔍 Type what you need, for example:\n<code>/search quadratic equations</code>", kb: [BACK] };
  const rows = await sb("pdfs?hidden=eq.false&or=(title.ilike.*" + enc(t) + "*,description.ilike.*" + enc(t) + "*,subject.ilike.*" + enc(t) + "*)&select=id,title,price&order=pinned.desc,created_at.desc&limit=8");
  const kb = pdfButtons(rows || []); kb.push(BACK);
  return { text: "🔍 <b>" + esc(t) + "</b>\n" + ((rows || []).length ? "Tap a file to get it." : "No match. Try another word, or browse /pdfs."), kb };
}
async function signedUrl(path) {
  const r = await fetch(T.sbBase() + "/storage/v1/object/sign/pdfs/" + path.split("/").map(enc).join("/"), { method: "POST", headers: T.sbHeaders(), body: JSON.stringify({ expiresIn: 300 }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.signedURL) throw new Error("sign failed " + r.status);
  return T.sbBase() + "/storage/v1" + j.signedURL;
}
/* hands one file to a chat: by signed link first, by upload if Telegram refuses the link. Returns { ok, msg }. No permission checks here. */
async function sendPdfFile(chat, p, opts = {}) {
  if (!p.file_path) return { ok: false, msg: "No file uploaded for this PDF yet." };
  const url = await signedUrl(p.file_path);
  const cap = "📄 <b>" + esc(p.title) + "</b>" + (p.subject || p.type ? "\n" + esc([p.subject, p.type].filter(Boolean).join(" · ")) : "") + "\n<i>Saved in /downloads</i>";
  try { await tg("sendDocument", { chat_id: chat, document: url, caption: cap, parse_mode: "HTML" }); }
  catch (e) {
    if (e.code === 403) throw e;
    const f = await fetch(url); const buf = Buffer.from(await f.arrayBuffer());
    if (buf.length > 49 * 1024 * 1024) { await send(chat, "📎 <b>" + esc(p.title) + "</b> is too big for Telegram. Open it in the app.", [[appBtn("📱 Open in app", "pdf/" + p.id)]]); return { ok: false, msg: "Too big for Telegram" }; }
    const ext = (/\.([a-z0-9]{2,5})$/i.exec(p.file_path) || [0, "pdf"])[1];
    const fd = new FormData();
    fd.append("chat_id", String(chat)); fd.append("caption", cap); fd.append("parse_mode", "HTML");
    fd.append("document", new Blob([buf]), (String(p.title).replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "file") + "." + ext);
    const r = await fetch("https://api.telegram.org/bot" + env("TG_BOT_TOKEN") + "/sendDocument", { method: "POST", body: fd });
    if (!r.ok) throw new Error("sendDocument upload " + r.status);
  }
  if (opts.count !== false) rpc("bump_download", { p_id: p.id }).catch(() => {});   // copies of downloads the website already counted pass count:false
  return { ok: true, msg: "Sent ✅" };
}
async function deliverPdf(ctx, id) {
  const p = (await sb("pdfs?id=eq." + (+id || 0) + "&select=*"))[0];
  if (!p || p.hidden) return "That file is not available.";
  if (!ctx.prof) { await send(ctx.chat, linkPrompt().text, linkPrompt().kb); return "Link your account first"; }
  if ((p.price || 0) > 0 && !ctx.prof.is_admin) {
    const ok = await sb("payments?user_id=eq." + ctx.prof.id + "&pdf_id=eq." + p.id + "&status=eq.approved&select=id&limit=1");
    if (!ok.length) { await send(ctx.chat, "🔒 <b>" + esc(p.title) + "</b>\nThis is a paid PDF (₹" + p.price + "). Buy it in the app; once the admin approves, it unlocks here too.", [[appBtn("🛒 Buy in app", "pdf/" + p.id)], BACK]); return "Locked until payment is approved"; }
  }
  const r = await sendPdfFile(ctx.chat, p);
  if (r.ok && X) await X.logDownload(ctx.from.id, p.id);
  return r.msg;
}

/* ------------------------------------------------------------------ admin: stats + broadcast */
const audQ = (a, subject) => (a === "linked" ? "&user_id=not.is.null" : a === "waitlist" ? "&premium_waitlist=eq.true" : "") + (subject ? "&subjects=cs." + enc("{\"" + subject + "\"}") : "");
function parseBroadcast(args) {
  let s = String(args || "").trim(), audience = "all", subject = null, badSubject = false;
  for (;;) {
    const m = /^-(all|linked|waitlist)\b\s*/i.exec(s);
    if (m) { audience = m[1].toLowerCase(); s = s.slice(m[0].length); continue; }
    const ms = /^-subject\s+(\S+)\s*/i.exec(s);
    if (ms) { subject = subjectFromWord(ms[1]); if (!subject) badSubject = true; s = s.slice(ms[0].length); continue; }
    break;
  }
  const parts = s.split("|").map(x => x.trim());
  const body = parts[0] || "";
  const label = parts[1] || "", url = parts[2] || "";
  const out = { audience, body, btn_label: label && isHttps(url) ? label.slice(0, 40) : null, btn_url: label && isHttps(url) ? url : null };
  if (subject) out.subject = subject;
  if (badSubject) out.badSubject = true;
  return out;
}
async function vStats() {
  const [all, linked, blocked, wait, refs] = await Promise.all([
    sbCount("tg_users?select=tg_id"), sbCount("tg_users?user_id=not.is.null&select=tg_id"), sbCount("tg_users?blocked=eq.true&select=tg_id"),
    sbCount("tg_users?premium_waitlist=eq.true&select=tg_id"), sbCount("tg_users?ref_rewarded=eq.true&select=tg_id")
  ]);
  return { text: "📊 <b>Bot stats</b>\n\nStarted the bot: <b>" + all + "</b>\nLinked accounts: <b>" + linked + "</b>\nBlocked the bot: <b>" + blocked + "</b>\nPremium waitlist: <b>" + wait + "</b>\nReferrals rewarded: <b>" + refs + "</b>", kb: [BACK] };
}
async function cmdBroadcast(ctx, args) {
  const b = parseBroadcast(args);
  if (!b.body) {
    await send(ctx.chat, "📣 <b>Broadcast</b>\n\n<code>/broadcast Your message</code>\n<code>/broadcast -linked Only linked students</code>\n<code>/broadcast -subject maths New PYQ is up!</code>\n<code>/broadcast -waitlist Premium is live!</code>\n<code>/broadcast New PDF is up! | Open app | https://yoursite.com/app</code>\n\nHTML like &lt;b&gt;bold&lt;/b&gt; works. You'll see a preview and confirm before anything is sent.");
    return;
  }
  if (b.badSubject) { await send(ctx.chat, "Unknown subject. Use <code>maths</code>, <code>science</code>, <code>sst</code>, <code>english</code> or <code>hindi</code>."); return; }
  const row = (await sb("tg_broadcasts", { method: "POST", headers: { Prefer: "return=representation" }, body: { body: b.body, btn_label: b.btn_label, btn_url: b.btn_url, audience: b.audience, subject: b.subject || null, status: "draft", created_by: ctx.from.id } }))[0];
  const n = await sbCount("tg_users?blocked=eq.false" + audQ(b.audience, b.subject) + "&select=tg_id");
  await send(ctx.chat, b.body, b.btn_url ? [[urlBtn(b.btn_label, b.btn_url)]] : null);
  await send(ctx.chat, "☝️ This is the preview.\nSend to <b>" + n + "</b> people (" + b.audience + (b.subject ? ", " + b.subject : "") + ")?", [[btn("✅ Send now", "bc:go:" + row.id), btn("❌ Cancel", "bc:no:" + row.id)]]);
}
async function sendBroadcastTo(chat, b) {
  const kb = b.btn_url ? [[urlBtn(b.btn_label || "Open", b.btn_url)]] : null;
  try { await send(chat, b.body, kb); return "ok"; }
  catch (e) {
    if (e.code === 429) { await sleep(((e.retry || 1) + 1) * 1000); try { await send(chat, b.body, kb); return "ok"; } catch (e2) { e = e2; } }
    if (e.code === 403 || (e.code === 400 && /chat not found|user is deactivated/i.test(e.description || ""))) return "blocked";
    return "fail";
  }
}
async function processBroadcasts(deadline) {
  let sent = 0, failed = 0;
  while (Date.now() < deadline) {
    const b = (await sb("tg_broadcasts?status=eq.sending&order=id.asc&limit=1"))[0];
    if (!b) break;
    const users = await sb("tg_users?blocked=eq.false&tg_id=gt." + b.cursor + audQ(b.audience, b.subject) + "&select=tg_id&order=tg_id.asc&limit=100");
    if (!users.length) { await sb("tg_broadcasts?id=eq." + b.id, { method: "PATCH", body: { status: "done", finished_at: new Date().toISOString() } }); continue; }
    let cursor = b.cursor, s = 0, f = 0;
    for (const u of users) {
      if (Date.now() > deadline) break;
      const r = await sendBroadcastTo(u.tg_id, b);
      if (r === "ok") s++; else { f++; if (r === "blocked") await sb("tg_users?tg_id=eq." + u.tg_id, { method: "PATCH", body: { blocked: true } }).catch(() => {}); }
      cursor = u.tg_id;
      await sleep(45);
    }
    sent += s; failed += f;
    await sb("tg_broadcasts?id=eq." + b.id, { method: "PATCH", body: { cursor, sent: b.sent + s, failed: b.failed + f } });
  }
  return { sent, failed };
}
async function setSetting(key, value) {
  await sb("settings?on_conflict=key", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: { key, value: String(value) } });
  resetSettingsCache();
}
async function forwardAlerts() {
  const s = await settings(true);
  if (s.tg_auto_alerts !== "yes") return 0;
  let last = parseInt(s.tg_last_alert_id, 10);
  if (!Number.isFinite(last)) {                                   // first run: start from "now", never blast old alerts
    const m = (await sb("alerts?select=id&order=id.desc&limit=1"))[0];
    await setSetting("tg_last_alert_id", m ? m.id : 0);
    return 0;
  }
  const rows = await sb("alerts?id=gt." + last + "&order=id.asc&limit=5&select=id,title,body,link");
  for (const a of rows) {
    const url = isHttps(a.link) ? a.link : (a.link && a.link[0] === "/" && siteUrl() ? siteUrl() + a.link : null);
    await sb("tg_broadcasts", { method: "POST", body: { body: "📢 <b>" + esc(a.title) + "</b>" + (a.body ? "\n\n" + esc(clip(a.body, 600)) : ""), btn_label: url ? "Open" : null, btn_url: url, audience: "all", status: "sending" } });
    last = a.id;
  }
  if (rows.length) await setSetting("tg_last_alert_id", last);
  return rows.length;
}

/* ------------------------------------------------------------------ reminders (called by cron) */
const MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365];
/* compact morning card: streak, boards countdown, progress, top tasks. Short enough to be a photo caption (limit 1024). */
function renderMorning(name, streak, n, pd, e) {
  const st = todayStats(e);
  const facts = [];
  if (streak > 0) facts.push("🔥 " + streak + "-day streak");
  if (n !== null && n > 0) facts.push("⏳ " + n + " day" + (n === 1 ? "" : "s") + " to boards");
  let text = "🌅 <b>Good morning, " + esc(name || "there") + "!</b>" + (facts.length ? "\n" + facts.join(" · ") : "") + (MILESTONES.includes(streak) ? "\n🎉 <b>" + streak + " days in a row. Keep it going!</b>" : "") + "\n\n";
  if (!st.total) return text + "Your plan for today isn't ready yet. Open the planner and tap <b>Get Today's Plan</b>.";
  text += bar(st.done, st.total) + " <b>" + st.done + "/" + st.total + "</b> tasks" + (st.left ? " · ~" + fmtMin(st.left) : "") + "\n";
  const top = st.list.filter(t => !e.done.has(String(t.id))).slice(0, 5).map(t => "⬜ " + esc(clip(t.title || "Study task", 44)) + (t.subject ? " · <i>" + esc(t.subject) + "</i>" : ""));
  const rest = st.total - st.done - top.length;
  return text + "\n" + top.join("\n") + (rest > 0 ? "\n…and " + rest + " more" : "");
}
async function runReminders(deadline, now = new Date()) {
  const hr = istHour(now), today = istDate(now), pd = plannerDay(now);
  let sent = 0;
  for (const kind of ["morning", "evening"]) {
    const col = "remind_" + kind, last = "last_" + kind;
    if (kind === "morning" && hr < 8) continue;                    // planner day only starts at 08:00 IST
    while (Date.now() < deadline) {
      const rows = await sb("tg_users?blocked=eq.false&user_id=not.is.null&" + col + "=eq." + hr + "&or=(" + last + ".is.null," + last + ".neq." + today + ")&select=tg_id,user_id,first_name&order=tg_id.asc&limit=100");
      if (!rows.length) break;
      const data = await loadToday(rows.map(r => r.user_id), pd);
      let profs = new Map(), banner = "", examStart = "";
      if (kind === "morning") {
        const ids = rows.map(r => r.user_id).join(",");
        profs = new Map(((await sb("profiles?id=in.(" + ids + ")&select=id,streak,exam_date").catch(() => [])) || []).map(p => [p.id, p]));
        const s = await settings().catch(() => ({})); banner = s.tg_banner_url || ""; examStart = s.exam_start || "";
      }
      for (const r of rows) {
        if (Date.now() > deadline) break;
        await sb("tg_users?tg_id=eq." + r.tg_id, { method: "PATCH", body: { [last]: today } });   // mark first: overlapping runs can never double-send
        const e = data.get(r.user_id), st = todayStats(e);
        let text = null, kb = [[appBtn("📱 Open planner", "planner")], [btn("⏰ Change reminders", "m:reminders")]], extra;
        if (kind === "morning") {
          const pr = profs.get(r.user_id) || {};
          text = renderMorning(r.first_name, pr.streak || 0, daysLeft(pr.exam_date || examStart), pd, e);
          kb = [[appBtn("▶️ Start today", "planner"), btn("🎯 1 quick question", "qz:go")], [btn("⏰ Change reminders", "m:reminders")]];
          if (MILESTONES.includes(pr.streak || 0)) extra = { message_effect_id: T.FX.fire };
        }
        else if (!st.total) text = "🌙 You haven't planned today yet. Even a short plan keeps your streak alive.";
        else if (st.done < st.total) text = "🌙 <b>" + (st.total - st.done) + " task" + (st.total - st.done === 1 ? "" : "s") + " still pending</b> (~" + fmtMin(st.left) + ").\nYou can still finish today!\n\n" + renderToday(pd, e);
        if (!text) continue;
        try { await (kind === "morning" && banner ? sendPhoto(r.tg_id, banner, text, kb, extra) : send(r.tg_id, text, kb, extra)); sent++; }
        catch (err) { if (err.code === 403) await sb("tg_users?tg_id=eq." + r.tg_id, { method: "PATCH", body: { blocked: true } }).catch(() => {}); }
        await sleep(45);
      }
    }
  }
  return sent;
}

/* ------------------------------------------------------------------ routing */
const ALIAS = { plan: "today", tasks: "today", materials: "pdfs", notes: "pdfs", leaderboard: "rank", profile: "me", stats_me: "me", updates: "news", links: "community", invite: "refer", store: "shop", remind: "reminders", countdown: "exam", menu: "menu", start: "start", revise: "rev", revision: "rev", revisions: "rev", library: "downloads", mydownloads: "downloads", subject: "subjects", alerts: "subjects", more: "more", practice: "practice", ask: "doubt" };
async function view(ctx, name, a, b, c) {
  switch (name) {
    case "start": return vStart(ctx);
    case "menu": return vMenu(ctx);
    case "help": return vHelp(ctx);
    case "today": return vToday(ctx);
    case "pdfs": return vPdfRoot(ctx);
    case "rank": return vRank(ctx, a);
    case "me": return vMe(ctx);
    case "exam": return vExam(ctx);
    case "news": return vNews(ctx);
    case "community": return vCommunity(ctx);
    case "refer": return vRefer(ctx);
    case "shop": return vShop(ctx, a);
    case "premium": return vPremium(ctx);
    case "more": return vMore(ctx);
    case "practice": return vPractice(ctx);
    case "doubt": return vDoubtHelp(ctx);
    case "rev": return X.vRevisions(ctx);
    case "subjects": return X.vSubjects(ctx, a);
    case "downloads": return X.vDownloads(ctx, a, b);
    case "reminders": return vReminders(ctx, a, b);
    default: return null;
  }
}
async function showNew(ctx, v) {
  if (v.banner) { const b = (await settings().catch(() => ({}))).tg_banner_url; if (b) { await sendPhoto(ctx.chat, b, v.text, v.kb); return; } }
  await send(ctx.chat, v.text, v.kb);
}
async function showEdit(ctx, v) {
  try { await tg("editMessageText", { chat_id: ctx.chat, message_id: ctx.msgId, text: clip(v.text, 4000), parse_mode: "HTML", disable_web_page_preview: true, reply_markup: { inline_keyboard: v.kb || [] } }); }
  catch (e) { if (/not modified/i.test(e.description || "")) return; await send(ctx.chat, v.text, v.kb); }
}

async function onMessage(msg) {
  if (!msg.from || msg.from.is_bot || msg.chat.type !== "private") return;
  const text = String(msg.text || "").trim();
  const m = /^\/(\w+)(?:@\w+)?(?:\s+([\s\S]*))?$/.exec(text);
  const cmd = m ? m[1].toLowerCase() : "", args = m ? (m[2] || "").trim() : "";
  const refCode = cmd === "start" && /^ref_/.test(args) ? args.slice(4) : "";
  const row = await loadRow(msg.from, refCode);
  const ctx = { chat: msg.chat.id, from: msg.from, row, prof: await loadProfile(row) };
  if (!m) {                                                          // a plain message: a photo or a real sentence is a doubt, "hi" shows the menu
    const caption = String(msg.caption || "").trim();
    if (msg.photo && msg.photo.length) return X.doubt(ctx, caption, msg.photo);
    if (text.length >= 8) return X.doubt(ctx, text, null);
    await showNew(ctx, await vMenu(ctx)); return;
  }
  if (cmd === "start" && /^pdf_\d+$/.test(args)) { const t = await X.deliverLibrary(ctx, +args.slice(4)); if (t && /not available|No file/i.test(t)) await send(ctx.chat, esc(t), [BACK]); return; }
  if (cmd === "app") return showNew(ctx, { text: "📱 Open the full OnlyBoards app:", kb: [[appBtn("Open OnlyBoards")]] });
  if (cmd === "search") return showNew(ctx, await vSearch(args));
  if (cmd === "quiz") { typing(ctx.chat); await X.cmdQuiz(ctx); return; }
  if (cmd === "unlink") return showNew(ctx, ctx.prof ? { text: "Disconnect your OnlyBoards account from this Telegram? Reminders will stop. Your data on the site is untouched.", kb: [[btn("Yes, unlink", "ul:yes"), btn("Cancel", "m:menu")]] } : { text: "No account is linked.", kb: [BACK] });
  if (cmd === "broadcast" || cmd === "stats") {
    if (!isAdmin(ctx)) return;
    return cmd === "stats" ? showNew(ctx, await vStats()) : cmdBroadcast(ctx, args);
  }
  const v = await view(ctx, ALIAS[cmd] || cmd);
  if (v) await showNew(ctx, v); else await showNew(ctx, await vMenu(ctx));
}

async function onCallback(cq) {
  const data = String(cq.data || ""), msg = cq.message;
  if (!msg || !cq.from) return tg("answerCallbackQuery", { callback_query_id: cq.id }).catch(() => {});
  const row = await loadRow(cq.from, "");
  const ctx = { chat: msg.chat.id, msgId: msg.message_id, from: cq.from, row, prof: await loadProfile(row) };
  const p = data.split(":");
  let toast;
  try {
    if (p[0] === "m") { const v = await view(ctx, p[1]); if (v) await showEdit(ctx, v); }
    else if (p[0] === "rk") await showEdit(ctx, await vRank(ctx, p[1]));
    else if (p[0] === "sh") await showEdit(ctx, await vShop(ctx, p[1]));
    else if (p[0] === "rm") await showEdit(ctx, await vReminders(ctx, p[1], p[2]));
    else if (p[0] === "qz") toast = await X.cmdQuiz(ctx);
    else if (p[0] === "sb") await showEdit(ctx, await X.vSubjects(ctx, p[1]));
    else if (p[0] === "dl") {
      if (p[1] === "g") toast = await X.deliverLibrary(ctx, p[2]);
      else await showEdit(ctx, await X.vDownloads(ctx, p[1], p[2]));
    }
    else if (p[0] === "pd") {
      if (p[1] === "s") await showEdit(ctx, await vPdfSubject(p[2]));
      else if (p[1] === "l") await showEdit(ctx, await vPdfList(p[2], p[3], p[4]));
      else if (p[1] === "g") toast = await deliverPdf(ctx, p[2]);
    }
    else if (p[0] === "pr") {
      await sb("tg_users?tg_id=eq." + ctx.from.id, { method: "PATCH", body: { premium_waitlist: p[1] === "join" } });
      ctx.row.premium_waitlist = p[1] === "join"; toast = p[1] === "join" ? "You're on the list 🔔" : "Removed from the list";
      await showEdit(ctx, await vPremium(ctx));
    }
    else if (p[0] === "ul" && p[1] === "yes") {
      await sb("tg_users?tg_id=eq." + ctx.from.id, { method: "PATCH", body: { user_id: null, remind_morning: null, remind_evening: null } });
      await showEdit(ctx, { text: "✅ Unlinked. You can link again any time by opening the app.", kb: [[appBtn("📱 Open OnlyBoards")], BACK] });
    }
    else if (p[0] === "bc" && isAdmin(ctx)) {
      const id = +p[2] || 0;
      if (p[1] === "no") { await sb("tg_broadcasts?id=eq." + id + "&status=eq.draft", { method: "PATCH", body: { status: "cancelled" } }); await showEdit(ctx, { text: "❌ Broadcast cancelled.", kb: [] }); }
      else if (p[1] === "go") {
        const b = (await sb("tg_broadcasts?id=eq." + id + "&status=eq.draft&select=id"))[0];
        if (!b) toast = "Already sent or cancelled";
        else {
          await sb("tg_broadcasts?id=eq." + id, { method: "PATCH", body: { status: "sending" } });
          await showEdit(ctx, { text: "📣 Sending… you can close this chat. It finishes by itself.", kb: [] });
          const r = await processBroadcasts(Date.now() + 40000);
          const done = (await sb("tg_broadcasts?id=eq." + id + "&select=status,sent,failed"))[0];
          await send(ctx.chat, done && done.status === "done" ? "✅ Broadcast finished. Delivered: " + done.sent + ", failed: " + done.failed : "📣 Still sending in the background. So far delivered: " + (done ? done.sent : r.sent));
        }
      }
    }
  } catch (e) { console.error("callback", data, e && e.message); toast = "Something went wrong, try again"; }
  await tg("answerCallbackQuery", { callback_query_id: cq.id, text: toast }).catch(() => {});
}

async function handleUpdate(u) {
  if (u.message) return onMessage(u.message);
  if (u.callback_query) return onCallback(u.callback_query);
  if (u.poll_answer) return X.onPollAnswer(u.poll_answer);
  if (u.inline_query) return X.onInline(u.inline_query);
  if (u.my_chat_member && u.my_chat_member.chat.type === "private") {
    const st = u.my_chat_member.new_chat_member && u.my_chat_member.new_chat_member.status;
    await sb("tg_users?tg_id=eq." + u.my_chat_member.from.id, { method: "PATCH", body: { blocked: st === "kicked" } }).catch(() => {});
  }
}

/* called right after a student links their account (from the Mini App) */
async function afterLink(tgId) {
  const row = (await sb("tg_users?tg_id=eq." + tgId + "&select=*"))[0];
  if (!row) return;
  const patch = {};
  if (row.remind_morning == null && row.remind_evening == null && !row.linked_at) { patch.remind_morning = 8; patch.remind_evening = 20; if (row.remind_quiz == null) patch.remind_quiz = 17; }
  patch.linked_at = new Date().toISOString();
  await sb("tg_users?tg_id=eq." + tgId, { method: "PATCH", body: patch });
  const prof = await loadProfile({ user_id: row.user_id });
  await send(tgId, "✅ <b>Linked!</b> You're connected as <b>@" + esc(prof ? prof.username : "student") + "</b>.\n\nI'll send your plan at 8 AM, a quick quiz question at 5 PM and an evening nudge at 8 PM. Change any of it with /reminders.", [[btn("📅 Today", "m:today"), btn("⏰ Reminders", "m:reminders")], BACK]).catch(() => {});
  const r = await rpc("tg_reward_referral", { p_tg: tgId }).catch(() => null);
  if (r && r.rewarded) sendFx(r.referrer_tg, "🎉 A friend you invited just joined OnlyBoards. <b>+" + r.pts + " points</b> added to your score!", null, "party").catch(() => {});
}

/* v10 features live in _tgx.js; the core helpers are handed over here so the two files never require each other */
const X = require("./_tgx")({ loadToday, todayStats, renderToday, loadProfile, fmtMin, linkPrompt, botName, setSetting, sendPdfFile });

module.exports = { handleUpdate, runReminders, processBroadcasts, forwardAlerts, afterLink, renderToday, todayStats, parseBroadcast, daysLeft, loadToday, fmtMin, sendPdfFile,
  renderMorning, runQuizReminders: X.runQuizReminders, runRevisionReminders: X.runRevisionReminders, runNightNudges: X.runNightNudges, runWeekly: X.runWeekly,
  runPaymentNotices: X.runPaymentNotices, forwardPdfAlerts: X.forwardPdfAlerts, deliverFromClient: X.deliverFromClient, pdfAccess: X.pdfAccess, setAiHandler: X.setAiHandler, sendQuiz: X.sendQuiz, X };

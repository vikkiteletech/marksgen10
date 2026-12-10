"use strict";
/* OnlyBoards Telegram bot v10 features: daily quiz poll, revisions, night nudge, weekly report, doubts in chat,
   inline search, payment notices, new-PDF alerts and the downloads library.
   Private module (underscore = not a Vercel function). `core` is injected by _tgbot.js so there is no circular require. */
const T = require("./_tg");
const { env, esc, enc, sb, rpc, sbCount, settings, tg, send, sendFx, typing, btn, urlBtn, appBtn, istDate, istHour, istWeekday, addDays, plannerDay, clip, isHttps, siteUrl, sleep, SUBJECTS, MATT } = T;

module.exports = function make(core) {
  const { loadToday, todayStats, fmtMin, linkPrompt, botName, setSetting } = core;
  const BACK = [btn("⬅️ Menu", "m:menu")];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365];
  const dayWord = n => n + " day" + (n === 1 ? "" : "s");

  /* ================================================================== daily quiz (native Telegram quiz poll) */
  const optText = o => String(typeof o === "string" ? o : (o && (o.text || o.t || o.label)) || "").trim();
  function pollable(q) {
    const opts = Array.isArray(q.options) ? q.options.map(optText) : [];
    if (opts.length < 2 || opts.length > 10 || opts.some(o => !o || o.length > 100)) return null;
    if (!q.q || String(q.q).length > 300 || /<svg/i.test(q.q)) return null;
    if (!(q.answer >= 0 && q.answer < opts.length)) return null;
    return opts;
  }
  async function pickSubject(row) {
    const mine = (row.subjects || []).filter(s => SUBJECTS.includes(s));
    const pool = mine.length ? mine : SUBJECTS;
    if (row.user_id) {                                                        // the subject with the most open mistakes comes first
      const ms = await sb("mistakes?user_id=eq." + row.user_id + "&status=eq.open&select=subject&limit=300").catch(() => []);
      const cnt = {}; (ms || []).forEach(m => { if (pool.includes(m.subject)) cnt[m.subject] = (cnt[m.subject] || 0) + 1; });
      const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      if (top) return top;
    }
    return pool[Math.floor(Date.parse(istDate() + "T00:00:00Z") / 864e5) % pool.length];   // otherwise rotate by day
  }
  async function buildQuestion(row) {
    const first = await pickSubject(row);
    const order = [first].concat(SUBJECTS.filter(s => s !== first));
    const sent = new Set(((await sb("tg_quiz_polls?tg_id=eq." + row.tg_id + "&select=qbank_id&order=created_at.desc&limit=300")) || []).map(r => String(r.qbank_id)));
    for (const subject of order) {
      const quizzes = (await sb("quizzes?subject=eq." + enc(subject) + "&select=id,chapter_id&limit=300")) || [];
      if (!quizzes.length) continue;
      const pick = shuffle(quizzes).slice(0, 10);
      const qs = (await sb("qbank?kind=eq.quiz&parent_id=in.(" + pick.map(x => x.id).join(",") + ")&select=id,parent_id,q,options,answer,why,topic&limit=150")) || [];
      const ok = shuffle(qs).filter(q => !sent.has(String(q.id)) && pollable(q));
      if (ok.length) { const q = ok[0], quiz = pick.find(x => x.id == q.parent_id); return { q, opts: pollable(q), subject, chapter_id: quiz ? quiz.chapter_id : null }; }
    }
    return null;
  }
  /* one question per student per day. returns { status: sent | waiting | done | empty } */
  async function sendQuiz(row) {
    const today = istDate();
    const prev = (await sb("tg_quiz_polls?tg_id=eq." + row.tg_id + "&day=eq." + today + "&select=poll_id,answered&limit=1"))[0];
    if (prev) return { status: prev.answered ? "done" : "waiting" };
    const b = await buildQuestion(row);
    if (!b) return { status: "empty" };
    const body = { chat_id: row.tg_id, question: b.q.q, options: b.opts, type: "quiz", is_anonymous: false, correct_option_id: b.q.answer };
    const why = String(b.q.why || "").replace(/\s+/g, " ").trim();
    if (why) body.explanation = clip(why, 195);
    const res = await tg("sendPoll", body);
    const pid = res && res.poll && res.poll.id;
    if (pid) await sb("tg_quiz_polls", { method: "POST", body: { poll_id: String(pid), tg_id: row.tg_id, qbank_id: b.q.id, chapter_id: b.chapter_id || null, subject: b.subject, correct: b.q.answer, day: today } });
    return { status: "sent" };
  }
  async function cmdQuiz(ctx) {
    const r = await sendQuiz(ctx.row);
    if (r.status === "waiting") { await send(ctx.chat, "🎯 Today's question is already waiting for you above. Tap an option 👆", [BACK]); return "Already sent"; }
    if (r.status === "done") { await send(ctx.chat, "✅ <b>Done for today!</b>\n🔥 Quiz streak: <b>" + dayWord(ctx.row.quiz_streak || 0) + "</b>\nYour next question arrives tomorrow.", [[appBtn("📘 Practise more", "quizzes")], BACK]); return "Done for today"; }
    if (r.status === "empty") { await send(ctx.chat, "No quiz question is ready right now. Try again later, or practise in the app.", [[appBtn("📘 Open quizzes", "quizzes")], BACK]); return "None available"; }
    return "Question sent 🎯";
  }
  async function onPollAnswer(pa) {
    if (!pa || !pa.user || !Array.isArray(pa.option_ids) || !pa.option_ids.length) return;
    const p = (await sb("tg_quiz_polls?poll_id=eq." + enc(String(pa.poll_id)) + "&select=*"))[0];
    if (!p || p.answered || String(p.tg_id) !== String(pa.user.id)) return;
    const picked = pa.option_ids[0], right = picked === p.correct;
    await sb("tg_quiz_polls?poll_id=eq." + enc(String(pa.poll_id)), { method: "PATCH", body: { answered: true, picked, is_right: right } });
    const u = (await sb("tg_users?tg_id=eq." + p.tg_id + "&select=quiz_streak,quiz_best,quiz_day"))[0] || {};
    const today = istDate();
    const streak = u.quiz_day === today ? (u.quiz_streak || 1) : (u.quiz_day === addDays(today, -1) ? (u.quiz_streak || 0) + 1 : 1);
    await sb("tg_users?tg_id=eq." + p.tg_id, { method: "PATCH", body: { quiz_streak: streak, quiz_best: Math.max(u.quiz_best || 0, streak), quiz_day: today } });
    const text = (right ? "✅ <b>Correct!</b>" : "❌ <b>Not this time.</b> The right answer is highlighted above.") + "\n🔥 Quiz streak: <b>" + dayWord(streak) + "</b>" + (MILESTONES.includes(streak) ? "\n\n🎉 <b>" + streak + "-day streak!</b> Keep it going." : "");
    const kb = [[appBtn(right ? "📘 Practise more" : "📘 Revise this topic", "quizzes")], BACK];
    await (MILESTONES.includes(streak) ? sendFx(p.tg_id, text, kb, "fire") : send(p.tg_id, text, kb)).catch(() => {});
  }
  async function runQuizReminders(deadline, now = new Date()) {
    const hr = istHour(now), today = istDate(now);
    let sent = 0;
    while (Date.now() < deadline) {
      const rows = await sb("tg_users?blocked=eq.false&remind_quiz=eq." + hr + "&or=(last_quiz.is.null,last_quiz.neq." + today + ")&select=*&order=tg_id.asc&limit=50");
      if (!rows.length) break;
      for (const r of rows) {
        if (Date.now() > deadline) return sent;
        await sb("tg_users?tg_id=eq." + r.tg_id, { method: "PATCH", body: { last_quiz: today } });   // mark first: overlapping runs can never double-send
        try { const x = await sendQuiz(r); if (x.status === "sent") sent++; }
        catch (e) { if (e.code === 403) await sb("tg_users?tg_id=eq." + r.tg_id, { method: "PATCH", body: { blocked: true } }).catch(() => {}); }
        await sleep(45);
      }
    }
    return sent;
  }

  /* ================================================================== revisions due (read-only: the website decides, the bot only reminds) */
  async function dueCounts(userIds, day) {
    const r = await rpc("tg_due_counts", { p_day: day, p_ids: userIds }).catch(() => null);
    return r && typeof r === "object" ? r : {};
  }
  async function vRevisions(ctx) {
    if (!ctx.prof) return linkPrompt();
    const n = (await dueCounts([ctx.prof.id], plannerDay()))[ctx.prof.id] || 0;
    const text = n ? "📌 <b>" + n + " revision" + (n === 1 ? "" : "s") + " due today</b>\nRepeating a mistake on the right day is what clears it for good." : "📌 <b>No revisions due right now.</b>\nNice. Check again tomorrow.";
    return { text, kb: [[appBtn(n ? "📌 Revise now" : "📊 Open analytics", "analytics")], BACK] };
  }
  async function runRevisionReminders(deadline, now = new Date()) {
    if (istHour(now) !== 16) return 0;
    const today = istDate(now), pd = plannerDay(now);
    let sent = 0;
    while (Date.now() < deadline) {
      const rows = await sb("tg_users?blocked=eq.false&user_id=not.is.null&remind_revision=eq.true&or=(last_revision.is.null,last_revision.neq." + today + ")&select=tg_id,user_id&order=tg_id.asc&limit=100");
      if (!rows.length) break;
      for (const r of rows) await sb("tg_users?tg_id=eq." + r.tg_id, { method: "PATCH", body: { last_revision: today } });   // mark the whole batch first
      const due = await dueCounts(rows.map(r => r.user_id), pd);
      for (const r of rows) {
        const n = due[r.user_id] || 0;
        if (!n || Date.now() > deadline) continue;
        try { await send(r.tg_id, "📌 <b>" + n + " revision" + (n === 1 ? "" : "s") + " due today</b>\nA quick repeat now keeps those mistakes from coming back.", [[appBtn("📌 Revise now", "analytics")], [btn("⏰ Change reminders", "m:reminders")]]); sent++; }
        catch (e) { if (e.code === 403) await sb("tg_users?tg_id=eq." + r.tg_id, { method: "PATCH", body: { blocked: true } }).catch(() => {}); }
        await sleep(45);
      }
    }
    return sent;
  }

  /* ================================================================== 9 PM nudge: streak at risk + rank gap, in ONE message at most; "whole plan done" cheer */
  async function runNightNudges(deadline, now = new Date()) {
    if (istHour(now) !== 21) return 0;
    const today = istDate(now), pd = plannerDay(now);
    let sent = 0;
    while (Date.now() < deadline) {
      const rows = await sb("tg_users?blocked=eq.false&user_id=not.is.null&night_nudge=eq.true&or=(last_nudge.is.null,last_nudge.neq." + today + ")&select=tg_id,user_id,first_name,last_evening,last_cheer&order=tg_id.asc&limit=100");
      if (!rows.length) break;
      for (const r of rows) await sb("tg_users?tg_id=eq." + r.tg_id, { method: "PATCH", body: { last_nudge: today } });
      const ids = rows.map(r => r.user_id).join(",");
      const [profs, tod, studied] = await Promise.all([
        sb("profiles?id=in.(" + ids + ")&select=id,streak"), loadToday(rows.map(r => r.user_id), pd),
        sb("study_time?day=eq." + pd + "&user_id=in.(" + ids + ")&select=user_id,seconds").catch(() => [])
      ]);
      const streakOf = new Map((profs || []).map(p => [p.id, p.streak || 0])), secs = new Map((studied || []).map(s => [s.user_id, s.seconds || 0]));
      for (const r of rows) {
        if (Date.now() > deadline) break;
        const e = tod.get(r.user_id), st = todayStats(e), streak = streakOf.get(r.user_id) || 0;
        const didAny = (e && e.done.size > 0) || (secs.get(r.user_id) || 0) > 0;
        try {
          if (st.total && st.done === st.total) {                                   // whole plan done: cheer once a day
            if (r.last_cheer !== today) { await sb("tg_users?tg_id=eq." + r.tg_id, { method: "PATCH", body: { last_cheer: today } }); await sendFx(r.tg_id, "🎉 <b>Whole plan done today!</b>\nThat's how streaks are built. See you tomorrow.", [BACK], "party"); sent++; }
            continue;
          }
          const lines = [];
          if (streak > 0 && !didAny) lines.push("🔥 Your <b>" + dayWord(streak) + "</b> streak is at risk. Even one task today keeps it alive.");
          if (r.last_evening !== today) {                                           // not on top of the 8 PM reminder
            const rv = await rpc("tg_rival", { p_user: r.user_id }).catch(() => null);
            if (rv && rv.above && rv.gap > 0 && rv.gap <= 20) lines.push("🏆 You're <b>" + Math.round(rv.gap * 10) / 10 + " pts</b> behind @" + esc(rv.above) + " (rank #" + rv.rank + ").");
          }
          if (!lines.length) continue;
          await send(r.tg_id, "🌙 <b>Quick one, " + esc(r.first_name || "there") + "</b>\n\n" + lines.join("\n\n"), [[appBtn("📱 Open planner", "planner")], [btn("⏰ Change reminders", "m:reminders")]]); sent++;
        } catch (err) { if (err.code === 403) await sb("tg_users?tg_id=eq." + r.tg_id, { method: "PATCH", body: { blocked: true } }).catch(() => {}); }
        await sleep(45);
      }
    }
    return sent;
  }
  /* shown when a student taps Refresh on /today after finishing everything (the same message the 9 PM job sends, once per day) */
  async function cheerIfDone(ctx, st) {
    const today = istDate();
    if (!st.total || st.done !== st.total || ctx.row.last_cheer === today) return;
    ctx.row.last_cheer = today;
    await sb("tg_users?tg_id=eq." + ctx.from.id, { method: "PATCH", body: { last_cheer: today } });
    await sendFx(ctx.chat, "🎉 <b>Whole plan done today!</b>\nThat's how streaks are built.", null, "party").catch(() => {});
  }

  /* ================================================================== Sunday report card (7 PM IST) */
  async function runWeekly(deadline, now = new Date()) {
    if (istHour(now) !== 19 || istWeekday(now) !== 0) return 0;
    const today = istDate(now);
    let sent = 0;
    while (Date.now() < deadline) {
      const rows = await sb("tg_users?blocked=eq.false&user_id=not.is.null&weekly_report=eq.true&or=(last_weekly.is.null,last_weekly.neq." + today + ")&select=tg_id,user_id,first_name&order=tg_id.asc&limit=50");
      if (!rows.length) break;
      for (const r of rows) {
        if (Date.now() > deadline) return sent;
        await sb("tg_users?tg_id=eq." + r.tg_id, { method: "PATCH", body: { last_weekly: today } });
        try {
          const [rep, lb, prof] = await Promise.all([rpc("tg_week_report", { p_user: r.user_id }).catch(() => ({})), rpc("tg_leaderboard", { p_scope: "week", p_user: r.user_id, p_limit: 1 }).catch(() => ({})), sb("profiles?id=eq." + r.user_id + "&select=streak")]);
          const wk = rep && rep.weakest;
          const text = "📊 <b>Your week, " + esc(r.first_name || "there") + "</b>\n\n⏱ Study time: <b>" + fmtMin(((rep && rep.study_secs) || 0) / 60) + "</b>\n✅ Tasks done: <b>" + ((rep && rep.tasks_done) || 0) + "</b>\n" +
            (lb && lb.me ? "🏆 This week: <b>#" + lb.me.rank + "</b> · " + lb.me.points + " pts\n" : "") + "🔥 Streak: <b>" + dayWord((prof[0] && prof[0].streak) || 0) + "</b>" +
            (wk && wk.chapter ? "\n\n🎯 Work on next: <b>" + esc(wk.chapter) + "</b> (" + esc(wk.subject || "") + "), " + wk.n + " open mistake" + (wk.n === 1 ? "" : "s") : "\n\nNo open mistakes. Great week!");
          await send(r.tg_id, text, [[appBtn("📊 Open analytics", "analytics")], BACK]); sent++;
        } catch (e) { if (e.code === 403) await sb("tg_users?tg_id=eq." + r.tg_id, { method: "PATCH", body: { blocked: true } }).catch(() => {}); }
        await sleep(45);
      }
    }
    return sent;
  }

  /* ================================================================== doubts in chat (reuses api/ai.js: same limits, same prompt, same cache) */
  let aiHandler = null;
  const getAi = () => aiHandler || (aiHandler = require("./ai.js"));
  const setAiHandler = f => { aiHandler = f; };
  const tokCache = new Map();
  async function userToken(userId) {
    const c = tokCache.get(userId);
    if (c && c.exp > Date.now() + 60000) return c.tok;
    const s = await T.sessionFor(userId);
    tokCache.set(userId, { tok: s.access_token, exp: Date.now() + (s.expires_in || 3600) * 1000 });
    return s.access_token;
  }
  function callAi(headers, body, tgId) {
    return new Promise(resolve => {
      const out = { code: 200, body: null };
      const timer = setTimeout(() => resolve({ code: 504, body: { error: "timeout" } }), 57000);
      const res = { setHeader() {}, status(c) { out.code = c; return res; }, json(b) { out.body = b; clearTimeout(timer); resolve(out); return res; } };
      Promise.resolve().then(() => getAi()({ method: "POST", headers, body, __tgBot: String(tgId) }, res)).catch(e => { clearTimeout(timer); resolve({ code: 500, body: { error: String(e && e.message) } }); });
    });
  }
  async function fetchPhoto(photos) {
    const list = (photos || []).slice().sort((a, b) => (a.file_size || 0) - (b.file_size || 0));
    let pick = null; for (const p of list) if (!p.file_size || p.file_size <= 3000000) pick = p;
    if (!pick) return null;
    const f = await tg("getFile", { file_id: pick.file_id });
    const r = await fetch("https://api.telegram.org/file/bot" + env("TG_BOT_TOKEN") + "/" + f.file_path);
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > 3000000) return null;
    const ext = ((/\.(\w+)$/.exec(f.file_path) || [0, "jpg"])[1]).toLowerCase();
    return { mime: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg", data: buf.toString("base64") };
  }
  const mdToHtml = s => esc(s).replace(/^#{1,6}\s*(.+)$/gm, "<b>$1</b>").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/^\s*[-*]\s+/gm, "• ");
  function chunks(s, n = 3800) {
    const out = []; let cur = "";
    for (const line of String(s).split("\n")) {
      if ((cur + "\n" + line).length > n && cur) { out.push(cur); cur = ""; }
      cur = cur ? cur + "\n" + line : line;
      while (cur.length > n) { out.push(cur.slice(0, n)); cur = cur.slice(n); }
    }
    if (cur) out.push(cur);
    return out;
  }
  const DOUBT_KB = [[appBtn("📱 Open DoubtAI", "t/doubt")], BACK];
  async function doubt(ctx, text, photos) {
    text = String(text || "").trim();
    if (text.length > 600) { await send(ctx.chat, "That's a long one. Please keep a doubt under <b>600 characters</b>, or send a photo of the question instead.", [BACK]); return; }
    const busy = ctx.row.doubt_busy && Date.now() - Date.parse(ctx.row.doubt_busy) < 90000;
    if (busy) { await send(ctx.chat, "⏳ Still working on your last question. One moment."); return; }
    await sb("tg_users?tg_id=eq." + ctx.from.id, { method: "PATCH", body: { doubt_busy: new Date().toISOString() } }).catch(() => {});
    try {
      typing(ctx.chat);
      let file = null;
      if (photos && photos.length) {
        file = await fetchPhoto(photos).catch(() => null);
        if (!file) { await send(ctx.chat, "I couldn't read that photo. Try a clearer one under 3 MB, or type the question.", [BACK]); return; }
      }
      const body = { kind: "doubt", text: text || "Solve the question shown in the attached image, step by step." };
      if (file) body.file = file;
      const headers = ctx.prof ? { authorization: "Bearer " + await userToken(ctx.prof.id) } : { "x-guest-id": ("tgbot" + ctx.from.id).padEnd(16, "0") };
      const r = await callAi(headers, body, ctx.from.id);
      const b = r.body || {};
      if (r.code === 200 && b.answer) {
        const parts = chunks(mdToHtml(b.answer));
        for (let i = 0; i < parts.length; i++) await send(ctx.chat, parts[i], i === parts.length - 1 ? DOUBT_KB : null);
      } else if (r.code === 200 && b.code === "offtopic") await send(ctx.chat, "I can only help with Class 10 CBSE study questions 🙂 Try one from your syllabus.", [BACK]);
      else if (r.code === 429 && b.code === "guest_limit") await send(ctx.chat, "🔒 <b>Today's free doubt is used.</b>\nLog in or sign up (it's free) to keep asking.", [[appBtn("🔐 Log in or sign up", "login/signup")], BACK]);
      else if (r.code === 429) await send(ctx.chat, "⏳ You've used all of today's doubts. They refresh tomorrow.", [[appBtn("📱 Open the app", "home")], BACK]);
      else if (r.code === 401 && ctx.prof) { tokCache.delete(ctx.prof.id); await send(ctx.chat, "Please try again in a moment.", [BACK]); }
      else await send(ctx.chat, "I couldn't answer that right now. Please try again in a minute.", [BACK]);
    } finally { await sb("tg_users?tg_id=eq." + ctx.from.id, { method: "PATCH", body: { doubt_busy: null } }).catch(() => {}); }
  }

  /* ================================================================== inline search: @bot words */
  async function onInline(q) {
    if (!q || !q.id) return;
    const term = String(q.query || "").replace(/[*,()%"'\\]/g, " ").trim().slice(0, 40);
    const bot = await botName();
    let sel = "pdfs?hidden=eq.false&price=eq.0&select=id,title,subject,type&order=pinned.desc,created_at.desc&limit=";
    const rows = term.length >= 2
      ? await sb(sel + "15&or=(title.ilike.*" + enc(term) + "*,subject.ilike.*" + enc(term) + "*,description.ilike.*" + enc(term) + "*)")
      : await sb(sel + "8");
    const results = (rows || []).filter(p => !(p.price > 0)).slice(0, 15).map(p => ({
      type: "article", id: "p" + p.id, title: clip(p.title, 60), description: [p.subject, p.type].filter(Boolean).join(" · ") || "Study material",
      input_message_content: { message_text: "📄 <b>" + esc(p.title) + "</b>\n" + esc([p.subject, p.type].filter(Boolean).join(" · ")), parse_mode: "HTML" },
      reply_markup: { inline_keyboard: [[urlBtn("📥 Get this file", "https://t.me/" + bot + "?start=pdf_" + p.id)]] }
    }));
    await tg("answerInlineQuery", { inline_query_id: q.id, results, cache_time: 60, is_personal: false }).catch(() => {});
  }

  /* ================================================================== payment approved notices (polls the payments table; the website's admin flow is untouched) */
  async function runPaymentNotices(deadline) {
    let sent = 0;
    const rows = (await sb("payments?status=eq.approved&tg_notified=eq.false&order=id.asc&limit=20&select=id,user_id,pdf_id")) || [];
    for (const r of rows) {
      if (Date.now() > deadline) break;
      await sb("payments?id=eq." + r.id, { method: "PATCH", body: { tg_notified: true } });      // mark first
      const u = (await sb("tg_users?user_id=eq." + r.user_id + "&blocked=eq.false&select=tg_id"))[0];
      const p = u && (await sb("pdfs?id=eq." + r.pdf_id + "&select=id,title,hidden"))[0];
      if (!u || !p || p.hidden) continue;
      try { await sendFx(u.tg_id, "🎉 <b>Payment approved!</b>\n\n<b>" + esc(p.title) + "</b> is unlocked.", [[btn("📥 Download now", "pd:g:" + p.id)], [appBtn("📱 Open in app", "pdf/" + p.id)]], "party"); sent++; }
      catch (e) { if (e.code === 403) await sb("tg_users?tg_id=eq." + u.tg_id, { method: "PATCH", body: { blocked: true } }).catch(() => {}); }
      await sleep(45);
    }
    return sent;
  }

  /* ================================================================== new-PDF alerts (setting tg_auto_pdf_alerts = yes), sent to students who picked that subject */
  async function forwardPdfAlerts() {
    const s = await settings(true);
    if (s.tg_auto_pdf_alerts !== "yes") return 0;
    let last = parseInt(s.tg_last_pdf_id, 10);
    if (!Number.isFinite(last)) {                                                // first run: start from "now", never announce old files
      const m = (await sb("pdfs?select=id&order=id.desc&limit=1"))[0];
      await setSetting("tg_last_pdf_id", m ? m.id : 0);
      return 0;
    }
    const rows = (await sb("pdfs?id=gt." + last + "&order=id.asc&limit=3&select=id,title,subject,type,price,hidden")) || [];
    const bot = await botName();
    let n = 0;
    for (const p of rows) {
      last = p.id;
      if (p.hidden) continue;
      const material = MATT.includes(p.type), subject = material ? null : p.subject;
      if (!material && !SUBJECTS.includes(subject)) continue;
      const link = bot ? "https://t.me/" + bot + "?start=pdf_" + p.id : (siteUrl() ? siteUrl() + "/app?p=" + enc("pdf/" + p.id) : null);
      const body = "🆕 <b>" + esc(p.title) + "</b>\n" + esc([p.subject, p.type].filter(Boolean).join(" · ")) + (p.price > 0 ? "\n🔒 Paid file · ₹" + p.price : "\nFree to download");
      await sb("tg_broadcasts", { method: "POST", body: { body, btn_label: link ? (p.price > 0 ? "View" : "📥 Get it") : null, btn_url: link, audience: "all", subject, status: "sending" } });
      n++;
    }
    if (rows.length) await setSetting("tg_last_pdf_id", last);
    return n;
  }

  /* ================================================================== subjects the student wants alerts for */
  async function vSubjects(ctx, idx) {
    const cur = new Set((ctx.row.subjects || []).filter(s => SUBJECTS.includes(s)));
    if (idx !== undefined && SUBJECTS[+idx]) {
      const s = SUBJECTS[+idx]; if (cur.has(s)) cur.delete(s); else cur.add(s);
      const list = SUBJECTS.filter(x => cur.has(x));
      await sb("tg_users?tg_id=eq." + ctx.from.id, { method: "PATCH", body: { subjects: list } });
      ctx.row.subjects = list;
    }
    const kb = SUBJECTS.map((s, i) => [btn((cur.has(s) ? "✅ " : "⬜ ") + s, "sb:" + i)]);
    kb.push(BACK);
    return { text: "🔔 <b>Subject alerts</b>\nPick your subjects. New study material and announcements for them reach you here.\n\n" + (cur.size ? "Following: <b>" + [...cur].map(esc).join(", ") + "</b>" : "<i>No subject picked yet.</i>"), kb };
  }

  /* ================================================================== downloads library + who may get which file */
  async function guestPdfOpen(p) {                     // mirrors pdfOpen() in guest.js (first 2 chapters / 2 newest per subject are open)
    if (MATT.includes(p.type)) return true;
    if (+p.price > 0) return false;
    if (p.chapter_id && (p.type === "PYQ" || p.type === "Sample papers")) return false;
    if (p.chapter_id) {
      const c = (await sb("chapters?id=eq." + p.chapter_id + "&select=id,subject"))[0];
      if (!c) return false;
      const list = ((await sb("chapters?subject=eq." + enc(c.subject) + "&select=id,pos&limit=500")) || []).sort((a, b) => (a.pos || 0) - (b.pos || 0) || a.id - b.id);
      const i = list.findIndex(x => x.id == c.id);
      return i >= 0 && i < 2;
    }
    const same = ((await sb("pdfs?hidden=eq.false&chapter_id=is.null&type=eq." + enc(p.type || "") + "&select=id,subject,price,year,created_at&limit=500")) || [])
      .filter(x => (x.subject || "") == (p.subject || "") && !(+x.price > 0))
      .sort((a, b) => (b.year || 0) - (a.year || 0) || new Date(b.created_at) - new Date(a.created_at) || b.id - a.id);
    const i = same.findIndex(x => x.id == p.id);
    return i >= 0 && i < 2;
  }
  /* the one place that decides whether a file may be handed over. userId = the linked student, or null for a guest */
  async function pdfAccess(userId, p) {
    if (!p || p.hidden) return { ok: false, why: "missing" };
    if (userId) {
      const prof = (await sb("profiles?id=eq." + userId + "&select=is_admin"))[0];
      if (prof && prof.is_admin) return { ok: true };
      if ((p.price || 0) > 0) {
        const ok = await sb("payments?user_id=eq." + userId + "&pdf_id=eq." + p.id + "&status=eq.approved&select=id&limit=1");
        return ok.length ? { ok: true } : { ok: false, why: "paid" };
      }
      return { ok: true };
    }
    return (await guestPdfOpen(p)) ? { ok: true } : { ok: false, why: (p.price || 0) > 0 ? "paid" : "locked" };
  }
  async function logDownload(tgId, pdfId) {
    await sb("tg_downloads?on_conflict=tg_id,pdf_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: { tg_id: tgId, pdf_id: pdfId, created_at: new Date().toISOString() } }).catch(() => {});
  }
  /* tap in the library, or a deep link (?start=pdf_ID): works for guests too, for files a guest may open */
  async function deliverLibrary(ctx, id) {
    const p = (await sb("pdfs?id=eq." + (+id || 0) + "&select=*"))[0];
    if (!p || p.hidden) return "That file is not available.";
    const a = await pdfAccess(ctx.prof ? ctx.prof.id : null, p);
    if (!a.ok) {
      if (a.why === "paid") { await send(ctx.chat, "🔒 <b>" + esc(p.title) + "</b>\nThis is a paid PDF (₹" + p.price + "). Buy it in the app; once the admin approves, it unlocks here too.", [[appBtn("🛒 Buy in app", "pdf/" + p.id)], BACK]); return "Locked until payment is approved"; }
      await send(ctx.chat, "🔒 <b>" + esc(p.title) + "</b>\nLog in or sign up (free) to open this file.", [[appBtn("🔐 Log in or sign up", "login/signup")], BACK]); return "Log in to open this";
    }
    const r = await core.sendPdfFile(ctx.chat, p);
    if (r.ok) await logDownload(ctx.from.id, p.id);
    return r.msg;
  }
  async function vDownloads(ctx, act, val) {
    const pg = Math.max(0, +val || 0);
    if (act === "t") {
      const on = !(ctx.row.save_downloads !== false);
      await sb("tg_users?tg_id=eq." + ctx.from.id, { method: "PATCH", body: { save_downloads: on } });
      ctx.row.save_downloads = on;
    }
    const on = ctx.row.save_downloads !== false;
    const links = (await sb("tg_downloads?tg_id=eq." + ctx.from.id + "&select=pdf_id,created_at&order=created_at.desc&limit=9&offset=" + (act === "l" ? pg * 8 : 0))) || [];
    const more = links.length > 8, page = links.slice(0, 8);
    const pdfs = page.length ? (await sb("pdfs?id=in.(" + page.map(l => l.pdf_id).join(",") + ")&select=id,title,hidden,price")) || [] : [];
    const byId = new Map(pdfs.map(p => [p.id, p]));
    const items = page.map(l => byId.get(l.pdf_id)).filter(p => p && !p.hidden);
    const cur = act === "l" ? pg : 0;
    const kb = items.map(p => [btn((p.price ? "🔒 " : "📄 ") + clip(p.title, 46), "dl:g:" + p.id)]);
    const nav = [];
    if (cur > 0) nav.push(btn("◀️ Newer", "dl:l:" + (cur - 1)));
    if (more) nav.push(btn("Older ▶️", "dl:l:" + (cur + 1)));
    if (nav.length) kb.push(nav);
    kb.push([btn(on ? "🔕 Stop saving here" : "🔔 Save my downloads here", "dl:t")]);
    kb.push(BACK);
    return { text: "📥 <b>My downloads</b>\nFiles you download from the website or the app are also sent to this chat. Tap one to get it again.\n\nSaving to chat: <b>" + (on ? "ON" : "OFF") + "</b>" + (items.length ? "" : "\n\n<i>Nothing here yet.</i>"), kb };
  }
  /* called by /api/tg-auth when the website or the Mini App starts a download. userId is decided by the server, never by the browser. */
  async function deliverFromClient({ row, userId, pdfId }) {
    if (!row) return { sent: false, reason: "no_chat" };
    if (row.blocked) return { sent: false, reason: "blocked" };
    if (row.save_downloads === false) return { sent: false, reason: "off" };
    const pid = +pdfId; if (!pid || pid < 1) return { sent: false, reason: "bad_pdf" };
    const now = Date.now();
    let win = row.dl_window ? Date.parse(row.dl_window) : 0, cnt = row.dl_count || 0;
    if (!win || now - win > 3600e3) { win = now; cnt = 0; }
    if (cnt >= 20) return { sent: false, reason: "rate" };
    const last = (await sb("tg_downloads?tg_id=eq." + row.tg_id + "&pdf_id=eq." + pid + "&select=created_at"))[0];
    if (last && now - Date.parse(last.created_at) < 120000) return { sent: false, reason: "recent" };
    const p = (await sb("pdfs?id=eq." + pid + "&select=*"))[0];
    const a = await pdfAccess(userId || null, p);
    if (!a.ok) return { sent: false, reason: a.why };
    if (!p.file_path) return { sent: false, reason: "no_file" };
    await sb("tg_users?tg_id=eq." + row.tg_id, { method: "PATCH", body: { dl_window: new Date(win).toISOString(), dl_count: cnt + 1 } });
    const r = await core.sendPdfFile(row.tg_id, p, { count: false });   // the website / Mini App already counted this download
    if (!r.ok) return { sent: false, reason: "send_failed" };
    await logDownload(row.tg_id, p.id);
    return { sent: true };
  }

  return { cmdQuiz, sendQuiz, onPollAnswer, runQuizReminders, vRevisions, runRevisionReminders, runNightNudges, cheerIfDone, runWeekly, doubt, setAiHandler, onInline, runPaymentNotices, forwardPdfAlerts, vSubjects, vDownloads, deliverLibrary, deliverFromClient, logDownload, pdfAccess, guestPdfOpen, mdToHtml, chunks, pollable };
};

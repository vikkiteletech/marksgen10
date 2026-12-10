/* OnlyBoards v9.5: the Telegram bot page (animated, explains what the bot does and how it differs from the website). */
(function () {
"use strict";
const { esc, I, V, tgurl, tgbot, pgh } = CH;
const FEATURES = [
  ["bell", "Morning and evening nudges", "A plan reminder at 8 AM and a pending-tasks reminder at 8 PM, sent to you. The website can only show things when you open it."],
  ["file", "PDFs land in your chat", "Ask for notes, PYQs or sample papers and the file arrives in the chat. Save it, forward it, open it offline."],
  ["spark", "Today's plan in one tap", "/today shows your checklist so you know what is left without opening anything. (Tasks are read-only in chat; tick them in the app.)"],
  ["trophy", "Rank, streak and exam countdown", "/me, /rank and /exam give your points, class rank, streak and days left for boards."],
  ["send", "News the moment it drops", "When we publish a date sheet, circular or exam alert, it can reach you in Telegram too, so you do not have to keep checking."],
  ["user", "Invite friends, earn points", "/refer gives you a personal link. Friends who join through it earn you points."]
];
const COMPARE = [
  ["Where it lives", "A browser tab or the installed app", "Inside Telegram, where you already chat"],
  ["Reminders", "Only visible when you open the site", "Sent to you at 8 AM and 8 PM once linked"],
  ["Study PDFs", "Browse and download in the app", "Sent straight to your chat as files"],
  ["Exam news and alerts", "Seen when you visit", "Sent to you when we publish them"],
  ["Planner, AI tools, quizzes, mocks, analytics", "Full experience", "Opens the same app inside Telegram, already logged in"],
  ["Checking your rank or plan", "Open site, go to the page", "One short command"]
];
const CMDS = ["/today", "/pdfs", "/search", "/me", "/rank", "/exam", "/news", "/community", "/refer", "/reminders", "/shop", "/premium"];
V.telegram = () => {
  const b = esc(tgbot()), u = esc(tgurl());
  return `<div class="pg tgp">
${pgh("Telegram bot", "Your study helper inside Telegram")}
<section class="card tgp-hero"><div class="tgp-glow" aria-hidden="true"></div>
<div class="tgp-copy"><span class="tag f tgp-pop" style="--i:0">@${b}</span>
<h2 class="tgp-pop" style="--i:1">Study updates that come <em>to you</em></h2>
<p class="mut tgp-pop" style="--i:2">The website is where you study. The bot is where OnlyBoards finds you: reminders, PDFs, your rank and exam news, right inside Telegram.</p>
<div class="row gap tgp-pop" style="--i:3"><a class="btn tgp-cta" href="${u}" target="_blank" rel="noopener">${I("send", 17)}Open @${b}</a><a class="btn sec" href="#/home">Back to app</a></div>
<p class="mut sm tgp-pop" style="--i:4">Free. Press Start in Telegram to begin.</p></div>
<div class="tgp-phone" aria-hidden="true"><div class="tgp-bar"><span class="tgp-av">${I("send", 14)}</span><b>${b}</b><small>bot</small></div>
<div class="tgp-chat">
<div class="tgp-m me" style="--i:0">/today</div>
<div class="tgp-m bot" style="--i:1"><b>Today's plan</b><br>Maths: Quadratic equations<br>Science: Acids and bases<br><small>Example message</small></div>
<div class="tgp-m me" style="--i:3">/search sample paper</div>
<div class="tgp-m bot file" style="--i:4">${I("file", 16)}<span>Sample paper (PDF)<small>sent to your chat</small></span></div>
<div class="tgp-m bot" style="--i:6">It is 8 PM. 2 tasks are still pending.<br><small>Reminder</small></div>
<div class="tgp-m typing" style="--i:7"><i></i><i></i><i></i></div>
</div></div></section>

<div class="sh2 tgp-pop" style="--i:0"><h2>Bot or website: what is different?</h2></div>
<div class="card tgp-cmp"><div class="tgp-row head"><span></span><b>Website / app</b><b class="hl">Telegram bot</b></div>
${COMPARE.map((r, i) => `<div class="tgp-row" style="--i:${i}"><span>${esc(r[0])}</span><span>${esc(r[1])}</span><span class="hl">${I("check", 14)}${esc(r[2])}</span></div>`).join("")}</div>
<p class="mut sm">The bot does not replace the app. It keeps you on track and, whenever you want the full tools, opens the app inside Telegram.</p>

<div class="sh2"><h2>What the bot does for you</h2></div>
<div class="g3 tgp-grid">${FEATURES.map((f, i) => `<div class="card tgp-feat" style="--i:${i}"><span class="tgp-ico">${I(f[0], 22)}</span><h3>${esc(f[1])}</h3><p class="mut sm">${esc(f[2])}</p></div>`).join("")}</div>

<div class="sh2"><h2>Commands to try</h2></div>
<div class="tgp-cmds">${CMDS.map((c, i) => `<code style="--i:${i}">${c}</code>`).join("")}</div>

<div class="sh2"><h2>Start in 3 steps</h2></div>
<ol class="tgp-steps"><li style="--i:0"><b>1</b><span>Tap <em>Open @${b}</em> and press <em>Start</em>.</span></li><li style="--i:1"><b>2</b><span>Open the app from the bot and log in once. Your Telegram gets linked, and next time you are logged in automatically.</span></li><li style="--i:2"><b>3</b><span>Reminders then arrive at 8 AM and 8 PM. Change or stop them any time with /reminders.</span></li></ol>
<div class="card tgp-end"><h3>Ready?</h3><p class="mut">Your plan, PDFs and rank are one tap away.</p><a class="btn tgp-cta" href="${u}" target="_blank" rel="noopener">${I("send", 17)}Open @${b} in Telegram</a></div></div>`;
};
})();

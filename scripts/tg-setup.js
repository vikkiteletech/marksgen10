#!/usr/bin/env node
"use strict";
/* One-time Telegram setup for OnlyBoards. Run it on your own computer (needs Node 18+):

     node scripts/tg-setup.js <BOT_TOKEN> <WEBHOOK_SECRET> <https://your-site.com>

   Run it again any time you change the command list or your domain. */
const [token, secret, site0] = process.argv.slice(2).length >= 3 ? process.argv.slice(2) : [process.env.TG_BOT_TOKEN, process.env.TG_WEBHOOK_SECRET, process.env.SITE_URL];
if (!token || !secret || !site0) { console.error("Usage: node scripts/tg-setup.js <BOT_TOKEN> <WEBHOOK_SECRET> <https://your-site.com>"); process.exit(1); }
const site = site0.replace(/\/+$/, "");
if (!/^https:\/\//.test(site)) { console.error("Site URL must start with https://"); process.exit(1); }
if (!/^[A-Za-z0-9_-]{16,256}$/.test(secret)) { console.error("WEBHOOK_SECRET must be 16+ characters using only letters, numbers, _ or -"); process.exit(1); }

const call = async (method, body) => {
  const r = await fetch("https://api.telegram.org/bot" + token + "/" + method, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  const j = await r.json();
  console.log((j.ok ? "OK    " : "FAIL  ") + method + (j.ok ? "" : "  -> " + j.description));
  if (!j.ok) process.exitCode = 1;
  return j;
};

(async () => {
  const me = await call("getMe");
  if (!me.ok) { console.error("\nThe bot token looks wrong. Copy it again from @BotFather."); process.exit(1); }
  console.log("Bot: @" + me.result.username + "\n");

  await call("setWebhook", { url: site + "/api/tg-webhook", secret_token: secret, allowed_updates: ["message", "callback_query", "my_chat_member", "poll_answer", "inline_query"], drop_pending_updates: true, max_connections: 20 });

  await call("setMyCommands", { commands: [
    ["today", "Today's plan and tasks"], ["quiz", "One quick question a day"], ["pdfs", "Study material (notes, sample papers...)"], ["search", "Find a PDF: /search real numbers"],
    ["downloads", "Files you downloaded"], ["revise", "Revisions due today"], ["rank", "Leaderboard"], ["me", "My points, streak and progress"],
    ["exam", "Days left for boards"], ["news", "Alerts and latest blog posts"], ["subjects", "Pick subject alerts"], ["refer", "Invite friends, earn points"],
    ["shop", "Paid PDFs and my orders"], ["reminders", "Reminders and daily quiz time"], ["community", "Our community links"],
    ["app", "Open the full OnlyBoards app"], ["menu", "Main menu"], ["help", "All commands"]
  ].map(([command, description]) => ({ command, description })) });

  await call("setChatMenuButton", { menu_button: { type: "web_app", text: "OnlyBoards", web_app: { url: site + "/app" } } });
  await call("setMyShortDescription", { short_description: "Everything you need for CBSE Class 10 boards, and every step to master it." });
  await call("setMyDescription", { description: "OnlyBoards: everything you need for CBSE Class 10 boards, and every step to master it. Your daily plan, a quick quiz every day, study PDFs, doubts answered in chat, rank and reminders. Tap Start." });

  const info = await call("getWebhookInfo");
  if (info.ok) console.log("\nWebhook:", info.result.url, info.result.last_error_message ? "\nLast error: " + info.result.last_error_message : "");
  console.log("\nDone. Open Telegram, find @" + me.result.username + " and send /start");
})();

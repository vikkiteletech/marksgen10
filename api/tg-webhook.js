"use strict";
/* Telegram sends every chat update here. Set up once with: node scripts/tg-setup.js */
const crypto = require("crypto");
const { env } = require("./_tg");
const { handleUpdate } = require("./_tgbot");

const same = (a, b) => { a = Buffer.from(String(a || "")); b = Buffer.from(String(b || "")); return a.length === b.length && crypto.timingSafeEqual(a, b); };

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("OnlyBoards bot is running");
  const secret = env("TG_WEBHOOK_SECRET");
  if (!secret || !same(req.headers["x-telegram-bot-api-secret-token"], secret)) return res.status(401).json({ error: "bad secret" });
  try { await handleUpdate(req.body || {}); }
  catch (e) { console.error("webhook", e && e.stack || e); }      // always answer 200, otherwise Telegram keeps retrying the same update
  res.status(200).json({ ok: true });
};

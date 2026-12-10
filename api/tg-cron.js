"use strict";
/* Scheduler tick: reminders, broadcast queue, website alerts -> Telegram. Call it every minute (see TELEGRAM-SETUP.md). */
const crypto = require("crypto");
const { env } = require("./_tg");
const B = require("./_tgbot");
const { runReminders, processBroadcasts, forwardAlerts } = B;

const same = (a, b) => { a = Buffer.from(String(a || "")); b = Buffer.from(String(b || "")); return a.length === b.length && crypto.timingSafeEqual(a, b); };

module.exports = async (req, res) => {
  const secret = env("CRON_SECRET");
  const given = req.headers["x-cron-secret"] || String(req.headers.authorization || "").replace(/^Bearer\s+/i, "") || (req.query && req.query.key);
  if (!secret || !same(given, secret)) return res.status(401).json({ error: "bad secret" });
  const deadline = Date.now() + 50000, out = {};
  try { out.alerts = await forwardAlerts(); } catch (e) { out.alerts_error = String(e.message || e); }
  try { out.pdf_alerts = await B.forwardPdfAlerts(); } catch (e) { out.pdf_alerts_error = String(e.message || e); }
  try { Object.assign(out, { broadcast: await processBroadcasts(deadline - 15000) }); } catch (e) { out.broadcast_error = String(e.message || e); }
  try { out.payments = await B.runPaymentNotices(deadline); } catch (e) { out.payments_error = String(e.message || e); }
  try { out.reminders = await runReminders(deadline); } catch (e) { out.reminders_error = String(e.message || e); }
  try { out.quiz = await B.runQuizReminders(deadline); } catch (e) { out.quiz_error = String(e.message || e); }
  try { out.revisions = await B.runRevisionReminders(deadline); } catch (e) { out.revisions_error = String(e.message || e); }
  try { out.nudges = await B.runNightNudges(deadline); } catch (e) { out.nudges_error = String(e.message || e); }
  try { out.weekly = await B.runWeekly(deadline); } catch (e) { out.weekly_error = String(e.message || e); }
  res.status(200).json(out);
};

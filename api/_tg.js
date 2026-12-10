"use strict";
/* OnlyBoards × Telegram: shared helpers (not a Vercel function: the leading underscore keeps it private). */
const crypto = require("crypto");

const env = (k, d = "") => process.env[k] || d;
const H = 3600e3;

/* ---------- time: identical rule to public.planner_op_day(): date(IST - 8h) ---------- */
const istDate = (d = new Date()) => new Date(d.getTime() + 5.5 * H).toISOString().slice(0, 10);
const istHour = (d = new Date()) => new Date(d.getTime() + 5.5 * H).getUTCHours();
const plannerDay = (d = new Date()) => new Date(d.getTime() - 2.5 * H).toISOString().slice(0, 10);

const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const enc = encodeURIComponent;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const siteUrl = () => env("SITE_URL").replace(/\/+$/, "");
const clip = (s, n) => { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

/* ---------- Telegram Mini App initData check (HMAC with the bot token) ---------- */
function verifyInitData(initData, token, maxAgeSec = 86400) {
  if (!initData || !token || typeof initData !== "string") return null;
  const p = new URLSearchParams(initData);
  const hash = p.get("hash");
  if (!hash) return null;
  p.delete("hash");
  const dcs = [...p.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([k, v]) => k + "=" + v).join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(token).digest();
  const calc = crypto.createHmac("sha256", secret).update(dcs).digest("hex");
  const a = Buffer.from(calc), b = Buffer.from(String(hash));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const ad = +p.get("auth_date");
  if (!ad || Date.now() / 1000 - ad > maxAgeSec) return null;
  let user = null;
  try { user = JSON.parse(p.get("user") || "null"); } catch (e) { user = null; }
  if (!user || !user.id) return null;
  return { user, auth_date: ad, start_param: p.get("start_param") || "" };
}

/* ---------- Supabase (service role, server only) ---------- */
const sbBase = () => env("SUPABASE_URL").replace(/\/+$/, "");
const sbHeaders = (extra = {}) => { const k = env("SUPABASE_SERVICE_ROLE_KEY"); return Object.assign({ apikey: k, Authorization: "Bearer " + k, "Content-Type": "application/json" }, extra); };

async function sb(path, { method = "GET", body, headers = {} } = {}) {
  const r = await fetch(sbBase() + "/rest/v1/" + path, { method, headers: sbHeaders(headers), body: body === undefined ? undefined : JSON.stringify(body) });
  const txt = await r.text();
  let data = null;
  try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
  if (!r.ok) {
    const e = new Error("sb " + r.status + " " + path.split("?")[0] + ": " + String((data && data.message) || txt).slice(0, 200));
    e.status = r.status; e.data = data; throw e;
  }
  return data;
}
const rpc = (name, body) => sb("rpc/" + name, { method: "POST", body: body || {} });
async function sbCount(path) {
  const r = await fetch(sbBase() + "/rest/v1/" + path, { headers: sbHeaders({ Prefer: "count=exact", Range: "0-0" }) });
  if (!r.ok) return 0;
  return +((r.headers.get("content-range") || "").split("/")[1]) || 0;
}

/* settings table is small and public: cache for 60 s per warm instance */
let _set = null, _setAt = 0;
async function settings(force) {
  if (!force && _set && Date.now() - _setAt < 60000) return _set;
  const rows = await sb("settings?select=key,value");
  _set = {}; (rows || []).forEach(r => { _set[r.key] = r.value; }); _setAt = Date.now();
  return _set;
}
const resetSettingsCache = () => { _set = null; };

/* ---------- Telegram Bot API ---------- */
async function tg(method, payload) {
  const r = await fetch("https://api.telegram.org/bot" + env("TG_BOT_TOKEN") + "/" + method, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload || {}) });
  const j = await r.json().catch(() => ({ ok: false, description: "bad response" }));
  if (!j.ok) {
    const e = new Error("tg " + method + ": " + j.description);
    e.code = j.error_code; e.description = j.description || ""; e.retry = j.parameters && j.parameters.retry_after;
    throw e;
  }
  return j.result;
}

async function send(chat_id, text, kb, extra) {
  const body = Object.assign({ chat_id, text: clip(text, 4000), parse_mode: "HTML", disable_web_page_preview: true }, extra || {});
  if (kb && kb.length) body.reply_markup = { inline_keyboard: kb };
  for (let i = 0; i < 3; i++) {
    try { return await tg("sendMessage", body); }
    catch (e) {
      if (e.code === 400 && body.message_effect_id) { delete body.message_effect_id; continue; }          // a rejected effect never fails the message
      if (e.code === 400 && body.parse_mode && /parse entities/i.test(e.description)) { delete body.parse_mode; continue; }
      throw e;
    }
  }
}

const btn = (text, data) => ({ text, callback_data: data });
const urlBtn = (text, url) => ({ text, url });
/* Deep link inside the Mini App. Route goes in ?p= (NOT in #hash: Telegram uses the hash for its own launch data). */
const appBtn = (text, route) => ({ text, web_app: { url: siteUrl() + "/app" + (route ? "?p=" + enc(route) : "") } });

const isHttps = u => /^https:\/\/[^\s]+$/i.test(String(u || ""));
const adminIds = () => env("TG_ADMIN_IDS").split(",").map(s => s.trim()).filter(Boolean);


/* ---------- v10: shared constants ---------- */
const SUBJECTS = ["Mathematics", "Science", "Social Science", "English", "Hindi"];
const MATT = ["Circular", "Date sheet", "Syllabus", "Announcement", "CBSE sample paper", "CBSE question bank", "Marking scheme", "Document"];   // same list as the website: free for everyone
const subjectFromWord = w => {
  w = String(w || "").toLowerCase().trim();
  if (/^math/.test(w)) return "Mathematics"; if (/^sci/.test(w)) return "Science"; if (/^(sst|social|sst)/.test(w)) return "Social Science";
  if (/^eng/.test(w)) return "English"; if (/^hin/.test(w)) return "Hindi"; return null;
};

/* ---------- v10: richer messages ---------- */
// Message effects work in private chats only. Ids as documented for Bot API 7.4+. A rejected effect never fails the message.
const FX = { fire: "5104841245755180586", party: "5046509860389126442", heart: "5044134455711629726", like: "5107584321108051014" };
async function sendFx(chat_id, text, kb, fx) { return send(chat_id, text, kb, FX[fx] ? { message_effect_id: FX[fx] } : undefined); }
/* photo with caption (caption limit is 1024). Falls back to a plain text message if the photo cannot be sent. */
async function sendPhoto(chat_id, photo, caption, kb, extra) {
  if (!isHttps(photo) || String(caption || "").length > 1000) return send(chat_id, caption, kb, extra);
  const body = Object.assign({ chat_id, photo, caption, parse_mode: "HTML" }, extra || {});
  if (kb && kb.length) body.reply_markup = { inline_keyboard: kb };
  try { return await tg("sendPhoto", body); }
  catch (e) {
    if (e.code === 403 || e.code === 429) throw e;
    if (e.code === 400 && body.message_effect_id) { delete body.message_effect_id; try { return await tg("sendPhoto", body); } catch (e2) { e = e2; } }
    if (e.code === 403 || e.code === 429) throw e;
    return send(chat_id, caption, kb, extra && extra.message_effect_id ? { message_effect_id: extra.message_effect_id } : undefined);
  }
}
const typing = chat_id => tg("sendChatAction", { chat_id, action: "typing" }).catch(() => {});
const istWeekday = (d = new Date()) => new Date(d.getTime() + 5.5 * H).getUTCDay();   // 0 = Sunday
const addDays = (ymd, n) => new Date(Date.parse(ymd + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/* ---------- v10: a Supabase session for a linked student (used by the Mini App login and by the bot's doubt feature) ---------- */
async function sessionFor(userId) {
  const adm = await fetch(sbBase() + "/auth/v1/admin/users/" + userId, { headers: sbHeaders() });
  const au = await adm.json().catch(() => ({}));
  if (!adm.ok || !au.email) throw new Error("no email for user");
  const gl = await fetch(sbBase() + "/auth/v1/admin/generate_link", { method: "POST", headers: sbHeaders(), body: JSON.stringify({ type: "magiclink", email: au.email }) });
  const g = await gl.json().catch(() => ({}));
  const hashed = g.hashed_token || (g.properties && g.properties.hashed_token);
  if (!gl.ok || !hashed) throw new Error("generate_link failed " + gl.status);
  const vr = await fetch(sbBase() + "/auth/v1/verify", { method: "POST", headers: { apikey: env("SUPABASE_ANON_KEY"), "Content-Type": "application/json" }, body: JSON.stringify({ type: "magiclink", token_hash: hashed }) });
  const s = await vr.json().catch(() => ({}));
  if (!vr.ok || !s.access_token) throw new Error("verify failed " + vr.status);
  return { access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in, expires_at: s.expires_at, token_type: s.token_type || "bearer" };
}

module.exports = { env, istDate, istHour, plannerDay, esc, enc, sleep, siteUrl, clip, verifyInitData, sb, rpc, sbCount, settings, resetSettingsCache, tg, send, btn, urlBtn, appBtn, isHttps, adminIds, sbBase, sbHeaders, FX, SUBJECTS, MATT, subjectFromWord, sendFx, sendPhoto, typing, istWeekday, addDays, sessionFor };

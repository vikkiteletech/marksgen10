"use strict";
/* Mini App <-> website account bridge.
   POST { action: "login",    initData }                 -> if this Telegram is linked, returns a Supabase session
   POST { action: "link",     initData, access_token }   -> links the logged-in website account to this Telegram
   POST { action: "waitlist", initData, on }             -> Premium waitlist from inside the app
   POST { action: "deliver",  pdf_id, initData?, access_token? } -> also puts a file the student just downloaded into their Telegram chat (v10).
        Identity comes from a verified Mini App signature (guests included) or from a logged-in website session whose account is linked. */
const { env, verifyInitData, sb, sbBase, sbHeaders, sessionFor } = require("./_tg");
const { afterLink, deliverFromClient } = require("./_tgbot");

const j = (res, code, body) => res.status(code).json(body);

async function upsertTgUser(u) {
  let row = (await sb("tg_users?tg_id=eq." + u.id + "&select=*"))[0];
  if (!row) {
    try { row = (await sb("tg_users", { method: "POST", headers: { Prefer: "return=representation" }, body: { tg_id: u.id, first_name: u.first_name || null, username: u.username || null } }))[0]; }
    catch (e) { if (e.status !== 409) throw e; row = (await sb("tg_users?tg_id=eq." + u.id + "&select=*"))[0]; }
  }
  return row;
}

async function userFromToken(tok) {
  tok = String(tok || "");
  if (tok.length < 20) return null;
  const ur = await fetch(sbBase() + "/auth/v1/user", { headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: "Bearer " + tok } });
  const au = await ur.json().catch(() => ({}));
  return ur.ok && au.id ? au.id : null;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return j(res, 405, { error: "POST only" });
  if (!env("TG_BOT_TOKEN") || !env("SUPABASE_URL") || !env("SUPABASE_SERVICE_ROLE_KEY")) return j(res, 500, { error: "Server is not configured yet" });
  const b = req.body || {};
  const v = verifyInitData(b.initData, env("TG_BOT_TOKEN"));

  /* v10: a download from the website (no Mini App signature) or from the Mini App (guests too). The server decides who the student is. */
  if (b.action === "deliver") {
    try {
      let row = null, userId = null;
      if (v) {
        row = await upsertTgUser(v.user);
        userId = row.user_id || null;
        if (b.access_token && userId) { const t = await userFromToken(b.access_token); if (t && t !== userId) return j(res, 200, { sent: false, reason: "mismatch" }); }
      } else {
        const t = await userFromToken(b.access_token);
        if (!t) return j(res, 401, { error: "bad_token" });
        row = (await sb("tg_users?user_id=eq." + t + "&select=*"))[0];
        userId = t;
      }
      return j(res, 200, await deliverFromClient({ row, userId, pdfId: b.pdf_id }));
    } catch (e) { console.error("tg-auth deliver", e && e.stack || e); return j(res, 200, { sent: false, reason: "error" }); }
  }

  if (!v) return j(res, 401, { error: "bad_init_data" });
  try {
    const row = await upsertTgUser(v.user);

    if (b.action === "login") {
      if (!row.user_id) return j(res, 200, { linked: false });
      try { return j(res, 200, { linked: true, session: await sessionFor(row.user_id) }); }
      catch (e) { console.error("tg-auth login", e.message); return j(res, 200, { linked: true, session: null }); }
    }

    if (b.action === "link") {
      const tok = String(b.access_token || "");
      if (tok.length < 20) return j(res, 400, { error: "no_token" });
      const uid = await userFromToken(tok);
      if (!uid) return j(res, 401, { error: "bad_token" });
      if (row.user_id && row.user_id !== uid) return j(res, 409, { error: "tg_already_linked" });
      if (row.user_id === uid) return j(res, 200, { ok: true, already: true });
      try { await sb("tg_users?tg_id=eq." + v.user.id, { method: "PATCH", body: { user_id: uid } }); }
      catch (e) { if (e.status === 409) return j(res, 409, { error: "account_already_linked" }); throw e; }
      await afterLink(v.user.id);
      return j(res, 200, { ok: true });
    }

    if (b.action === "waitlist") {
      await sb("tg_users?tg_id=eq." + v.user.id, { method: "PATCH", body: { premium_waitlist: !!b.on } });
      return j(res, 200, { ok: true, on: !!b.on });
    }

    return j(res, 400, { error: "bad_action" });
  } catch (e) {
    console.error("tg-auth", e && e.stack || e);
    return j(res, 500, { error: "server_error" });
  }
};

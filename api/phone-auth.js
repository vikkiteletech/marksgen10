"use strict";
/* Phone login without SMS: the code is shown on the site. It does NOT prove who owns the number,
   so it only ever opens accounts created by phone login, never email, Google or admin accounts. */
const crypto = require("crypto");
const { env, sb, sbBase, sbHeaders, sessionFor } = require("./_tg");
const DOMAIN = "@phone.example.invalid";

module.exports = async (req, res) => {
  const out = (b, c = 200) => res.status(c).json(b);
  if (req.method !== "POST") return out({ error: "method" }, 405);
  if (!env("SUPABASE_URL") || !env("SUPABASE_SERVICE_ROLE_KEY") || !env("SUPABASE_ANON_KEY")) return out({ error: "config" }, 500);
  const { action, phone, code } = req.body || {};
  if (!/^[6-9][0-9]{9}$/.test(String(phone || ""))) return out({ error: "phone" });
  const key = "phone_login_otps?phone=eq." + phone;
  try {
    const owner = (await sb("profiles?verified_phone=eq." + phone + "&select=id,email,is_admin"))[0];
    if (owner && (owner.is_admin || !String(owner.email || "").endsWith(DOMAIN))) return out({ error: "linked" });
    const row = (await sb(key + "&select=*"))[0];
    const age = row ? Date.now() - new Date(row.sent_at).getTime() : Infinity;

    if (action === "send") {
      if (age < 30000) return out({ error: "wait" });
      const c = String(crypto.randomInt(1000000)).padStart(6, "0");
      await sb("phone_login_otps?on_conflict=phone", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: { phone, code: c, tries: 0, sent_at: new Date().toISOString() } });
      return out({ code: c });
    }
    if (action !== "verify") return out({ error: "action" }, 400);
    if (!row || age > 300000 || row.tries >= 5) return out({ error: "expired" });
    if (row.code !== String(code || "")) {
      await sb(key, { method: "PATCH", body: { tries: row.tries + 1 } });
      return out({ error: "wrong" });
    }
    await sb(key, { method: "DELETE" });

    let id = owner && owner.id;
    if (!id) {
      const email = "p91" + phone + DOMAIN;
      const r = await fetch(sbBase() + "/auth/v1/admin/users", { method: "POST", headers: sbHeaders(),
        body: JSON.stringify({ email, email_confirm: true, user_metadata: { username: "student_" + crypto.randomBytes(3).toString("hex") } }) });
      const u = await r.json().catch(() => ({}));
      id = r.ok ? u.id : ((await sb("profiles?email=eq." + encodeURIComponent(email) + "&select=id"))[0] || {}).id;
      if (!id) throw new Error("create user failed " + r.status);
      await sb("profiles?id=eq." + id, { method: "PATCH", body: { verified_phone: phone, phone_verified_at: new Date().toISOString() } });
    }
    return out({ session: await sessionFor(id) });
  } catch (e) {
    console.error("phone-auth", (e && e.stack) || e);
    return out({ error: "server" }, 500);
  }
};

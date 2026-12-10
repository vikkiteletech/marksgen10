const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("guest mode files are loaded by app.html", () => {
  const h = read("app.html");
  for (const f of ["guest.js", "tgpage.js", "guest.css", "tgpage.css"]) assert.ok(h.includes(f), f);
  assert.ok(h.indexOf("guest.js") > h.indexOf("planner.js"), "guest.js must load after the files it wraps");
});
test("WhatsApp pop-up is optional, daily, and no longer blocks the planner", () => {
  const p = read("planner.js");
  assert.ok(!/showWhatsAppGate\(\);\s*return/.test(p));
  assert.ok(p.includes('modal(`<div class="onb whatsapp-gate"'));
  assert.ok(!/modal\(`<div class="onb whatsapp-gate"[\s\S]{0,2000}?, true\)/.test(p));
  assert.ok(p.includes("ch_wa_day") && p.includes("whlater"));
});
test("guest AI: server counts 1 try per tool per day and fails closed", () => {
  const a = read("api/ai.js"), q = read("supabase/14_guest_access.sql");
  assert.ok(a.includes("guest_ai_check") && a.includes("guest_ai_use") && a.includes('code: "guest_limit"'));
  assert.ok(q.includes("revoke all on table public.guest_ai_usage") && q.includes("to service_role"));
  assert.ok(/begin;[\s\S]*commit;/.test(q));
});
test("new Telegram bot link replaces the old one", () => {
  for (const f of ["app.js", "home.js", "supabase/16_onlyboards_rebrand.sql"]) assert.ok(read(f).includes("YOUR_BOT_USERNAME"), f);
});

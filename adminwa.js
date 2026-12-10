/* OnlyBoards admin: "WhatsApp" tab. Shows who tapped Join, who is phone-verified, with search, filters, copy and CSV.
   Admin only: the profiles table lets an admin read every row, a normal student can only read their own. No SQL needed. */
(function () {
"use strict";
const { sb, $, $$, esc, A, tt } = CH;
const AX = CH.AX = CH.AX || {};
const ST = { rows: null, f: "all", q: "" };
const dt = s => s ? new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";
const digits = s => String(s || "").replace(/\D/g, "");

async function fetchAll() {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const r = await sb.from("profiles").select("id,username,full_name,class_level,whatsapp_joined,whatsapp_joined_at,verified_phone,phone_verified_at")
      .or("whatsapp_joined.eq.true,verified_phone.not.is.null").range(from, from + 999);
    if (r.error) throw r.error;
    out.push(...(r.data || []));
    if (!r.data || r.data.length < 1000) break;
  }
  return out.sort((a, b) => String(b.phone_verified_at || b.whatsapp_joined_at || "").localeCompare(String(a.phone_verified_at || a.whatsapp_joined_at || "")));
}
const shown = () => {
  const q = ST.q.trim().toLowerCase().replace(/^@/, "");
  return (ST.rows || []).filter(x =>
    (ST.f == "all" || (ST.f == "verified" && x.verified_phone) || (ST.f == "joined" && x.whatsapp_joined && !x.verified_phone)) &&
    (!q || [x.username, x.full_name, x.verified_phone].some(v => String(v || "").toLowerCase().includes(q))));
};
function table() {
  const l = shown();
  return `<div class="card scx"><table class="tb"><tr><th>Student</th><th>Class</th><th>Phone</th><th>Verified on</th><th>Joined channel</th></tr>${
    l.map(x => `<tr><td><b>@${esc(x.username || "")}</b>${x.full_name ? `<br><small class="mut">${esc(x.full_name)}</small>` : ""}</td><td>${esc(x.class_level || "")}</td><td class="nw">${
      x.verified_phone ? `${esc(x.verified_phone)} <a class="mut sm" href="https://wa.me/91${esc(digits(x.verified_phone))}" target="_blank" rel="noopener noreferrer">chat</a>` : '<span class="mut">not verified</span>'
    }</td><td>${esc(dt(x.phone_verified_at))}</td><td>${x.whatsapp_joined ? esc(dt(x.whatsapp_joined_at) || "Yes") : '<span class="mut">no</span>'}</td></tr>`).join("") || '<tr><td colspan="5" class="mut">Nobody matches yet.</td></tr>'
  }</table></div><p class="mut sm mt">Showing ${l.length} of ${(ST.rows || []).length}. "Joined channel" means the student tapped Join or "I already joined". The website cannot check real WhatsApp membership.</p>`;
}
function draw(e) {
  const rows = ST.rows || [], nv = rows.filter(x => x.verified_phone).length, nj = rows.filter(x => x.whatsapp_joined).length;
  const pill = (k, n) => `<button class="pill${ST.f == k ? " on" : ""}" data-act="wafilter" data-a="${k}">${n}</button>`;
  e.innerHTML = `<div class="g3"><div class="stat"><b>${nj}</b><span>Tapped join</span></div><div class="stat"><b>${nv}</b><span>Phone verified</span></div><div class="stat"><b>${rows.filter(x => x.whatsapp_joined && !x.verified_phone).length}</b><span>Joined, not verified</span></div></div>
  <div class="row gap mt" style="flex-wrap:wrap;align-items:center">${pill("all", "All")}${pill("verified", "Verified")}${pill("joined", "Joined only")}
  <input class="in" id="waq" placeholder="Search username, name or number" value="${esc(ST.q)}" style="max-width:280px">
  <button class="btn sec sm" data-act="wacopy">Copy numbers</button><button class="btn sm" data-act="wacsv">Download CSV</button><button class="btn sm" data-act="allcsv">Download all users</button></div>
  <div id="watb" class="mt">${table()}</div>`;
  const q = $("#waq");
  if (q) q.addEventListener("input", () => { ST.q = q.value; const t = $("#watb"); if (t) t.innerHTML = table(); });
}
AX.WhatsApp = async e => {
  e.innerHTML = '<p class="mut">Loading...</p>';
  try { ST.rows = await fetchAll(); } catch (err) { e.innerHTML = `<div class="card"><h3>Could not load</h3><p class="mut">${esc(err.message || "Try again")}. Make sure you are logged in as admin.</p></div>`; return; }
  draw(e);
};
A.wafilter = a => { ST.f = a; const e = $("#adm"); if (e && ST.rows) draw(e); };
A.wacopy = async () => {
  const n = shown().map(x => x.verified_phone).filter(Boolean);
  if (!n.length) return tt("No verified numbers in this view");
  try { await navigator.clipboard.writeText(n.join("\n")); tt(n.length + " number" + (n.length == 1 ? "" : "s") + " copied"); } catch (e) { tt("Could not copy. Use Download CSV"); }
};
A.wacsv = () => {
  const l = shown(); if (!l.length) return tt("Nothing to download");
  const cell = v => { v = String(v == null ? "" : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }; /* stops spreadsheet formula tricks in names */
  const csv = ["username,full_name,class,phone,verified_on,joined_channel,joined_on"].concat(l.map(x => [x.username, x.full_name, x.class_level, x.verified_phone, x.phone_verified_at, x.whatsapp_joined ? "yes" : "no", x.whatsapp_joined_at].map(cell).join(","))).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = "onlyboards-whatsapp-" + new Date().toISOString().slice(0, 10) + ".csv";
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
A.allcsv = async () => {
  const cols = "username,full_name,email,class_level,verified_phone,phone_verified_at,whatsapp_joined,created_at", all = [];
  for (let from = 0; ; from += 1000) {
    const r = await sb.from("profiles").select(cols).order("created_at").order("id").range(from, from + 999);
    if (r.error) return tt("Could not load users");
    all.push(...r.data);
    if (r.data.length < 1000) break;
  }
  const cell = v => { v = String(v == null ? "" : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const csv = [cols].concat(all.map(x => cols.split(",").map(k => cell(k == "email" && String(x[k]).endsWith(".invalid") ? "" : x[k])).join(","))).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = "onlyboards-users-" + new Date().toISOString().slice(0, 10) + ".csv";
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
})();

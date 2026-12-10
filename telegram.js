/* OnlyBoards × Telegram Mini App bridge (v9.4)
   - Registers the Shop and Premium pages (work on the website too).
   - Inside Telegram only: auto-login for linked students, automatic account linking, deep links, back button, file downloads.
   - v10: guests can use the Mini App (no forced login screen); every download is also copied into the student's Telegram chat. */
(function () {
  "use strict";
  var W = window, tgw = W.Telegram && W.Telegram.WebApp;
  var inTG = !!(tgw && tgw.initData);
  var TG = W.TG = { inTG: inTG, boot: function () { return Promise.resolve(); } };
  var CH = W.CH;

  function api(body) {
    var b = Object.assign({ initData: tgw ? tgw.initData : "" }, body);
    return fetch("/api/tg-auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, body: j }; }); });
  }

  /* ---------- pages that also exist on the normal website ---------- */
  if (CH && CH.V) {
    CH.V.shop = function () {
      var ps = (CH.vis ? CH.vis() : []).filter(function (p) { return +p.price > 0; });
      return '<div class="pg">' + CH.pgh("Shop", "Premium PDFs. Pay once in the app, the admin approves, then download any time.") +
        (ps.length ? '<div class="g3">' + ps.map(function (p) { return CH.pcard(p); }).join("") + "</div>" : '<div class="card"><p class="mut">No paid PDFs right now. Check back soon.</p></div>') + "</div>";
    };
    CH.V.premium = function () {
      return '<div class="pg narrow">' + CH.pgh("Premium", "Coming soon") +
        '<div class="card welcome"><div><h2>💎 OnlyBoards Premium is coming soon</h2><p class="mut">Join the waitlist and we will tell you the moment it opens.</p>' +
        '<button class="btn" data-act="premjoin">🔔 Notify me</button></div></div></div>';
    };
    CH.A.premjoin = function () {
      if (inTG) api({ action: "waitlist", on: true }).then(function (r) { CH.tt(r.status === 200 ? "You are on the waitlist 🔔" : "Could not join, try again"); });
      else { CH.tt("Open our Telegram bot and tap Premium → Notify me"); W.open(CH.tgurl(), "_blank", "noopener"); }
    };
  }
  var tokenKey = function () { try { return Object.keys(localStorage).filter(function (k) { return /^sb-.*-auth-token$/.test(k); })[0] || ""; } catch (e) { return ""; } };
  var readToken = function () { var k = tokenKey(); if (!k) return ""; try { return JSON.parse(localStorage.getItem(k) || "{}").access_token || ""; } catch (e) { return ""; } };
  var subOf = function (t) { try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub || ""; } catch (e) { return ""; } };

  /* ---------- v10: every download is also copied into the student's Telegram chat ----------
     Works on the website (needs a logged-in, linked student) and inside the Mini App (guests too: Telegram's signature identifies them).
     The browser only says "this file was just downloaded"; the server re-checks who the student is and whether they may have the file. */
  function copyToChat(pdfId) {
    var body = { action: "deliver", pdf_id: +pdfId }, t = readToken();
    if (inTG) body.initData = tgw.initData;
    if (t) body.access_token = t;
    if (!inTG && !t) return;
    fetch("/api/tg-auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (j) { if (j && j.sent && CH.tt) CH.tt("Also saved in your Telegram chat 📥"); })
      .catch(function () { });
  }
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest && e.target.closest('[data-act="dl"]');
    var id = el && el.getAttribute("data-a");
    if (id && /^\d+$/.test(id)) copyToChat(id);
  }, true);

  if (!inTG) return;

  /* ---------- Telegram-only behaviour ---------- */
  document.documentElement.classList.add("in-tg");
  var css = document.createElement("style");
  css.textContent = '.in-tg [data-act="google"]{display:none!important}' +
    '.in-tg body{padding-top:var(--tg-content-safe-area-inset-top,0px);overscroll-behavior-y:none}';
  document.head.appendChild(css);


  /* the route comes as ?p=planner (Telegram keeps its own launch data in the #hash, so we never put routes there) */
  function applyRoute() {
    var p = new URLSearchParams(location.search).get("p");
    var sp = tgw.initDataUnsafe && tgw.initDataUnsafe.start_param;
    if (!p && sp) p = String(sp).replace(/_/g, "/");
    p = String(p || "").replace(/^\/+/, "");
    if (!/^[a-z0-9\/_ .%@-]*$/i.test(p)) p = "";
    history.replaceState(null, "", location.pathname + (p ? "#/" + p : ""));
    return p;
  }

  var linkedFor = "";
  async function autoLogin() {
    if (tokenKey()) return;
    var r = await Promise.race([api({ action: "login" }), new Promise(function (res) { setTimeout(function () { res(null); }, 9000); })]);
    if (r && r.body && r.body.session && W.supabase && W.CFG) {
      var c = W.supabase.createClient(W.CFG.SUPABASE_URL, W.CFG.SUPABASE_ANON_KEY, { auth: { flowType: "pkce" } });
      var s = r.body.session;
      await c.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
      linkedFor = subOf(s.access_token);
    }
  }

  function startLinker() {
    var retryAt = 0, busy = false;
    setInterval(async function () {
      if (busy || Date.now() < retryAt) return;
      var t = readToken(); if (!t) return;
      var sub = subOf(t); if (!sub || sub === linkedFor) return;
      busy = true;
      try {
        var r = await api({ action: "link", access_token: t });
        if (r.status === 200) { linkedFor = sub; if (!r.body.already && CH.tt) CH.tt("Telegram linked ✅ Reminders and PDFs now work in chat"); }
        else if (r.body.error === "tg_already_linked") { linkedFor = sub; CH.tt("This Telegram is linked to a different OnlyBoards account. Send /unlink to the bot first."); }
        else if (r.body.error === "account_already_linked") { linkedFor = sub; CH.tt("This account is already linked to another Telegram."); }
        else retryAt = Date.now() + 30000;
      } catch (e) { retryAt = Date.now() + 30000; }
      busy = false;
    }, 3000);
  }

  function backButton() {
    var bb = tgw.BackButton; if (!bb) return;
    var isHome = function () { return /^(#\/?(home)?\/?)?$/.test(location.hash); };
    var upd = function () { if (isHome()) bb.hide(); else bb.show(); };
    bb.onClick(function () { if (history.length > 1) history.back(); else location.hash = "#/home"; });
    addEventListener("hashchange", upd); upd();
  }

  /* downloads: a plain <a>.click() on a file URL does nothing in many Telegram WebViews */
  var oc = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var h = this.href || "";
    if (/\/storage\/v1\/object\/sign\//.test(h)) {
      var name = "file.pdf"; try { name = decodeURIComponent(h.split("?")[0].split("/").pop()) || name; } catch (e) {}
      try { if (tgw.isVersionAtLeast && tgw.isVersionAtLeast("8.0") && tgw.downloadFile) { tgw.downloadFile({ url: h, file_name: name }); return; } } catch (e) {}
      try { tgw.openLink(h); return; } catch (e) {}
    }
    return oc.apply(this, arguments);
  };

  if (CH && CH.A) CH.A.google = function () { CH.tt("Google sign-in doesn't work inside Telegram. Use \"Email me a login code\" instead."); };

  TG.boot = async function () {
    try { tgw.ready(); tgw.expand(); if (tgw.disableVerticalSwipes) tgw.disableVerticalSwipes(); } catch (e) {}
    var route = applyRoute();
    try { await autoLogin(); } catch (e) { console.warn("tg autologin", e); }
    if (!tokenKey() && !route) history.replaceState(null, "", location.pathname + "#/home");   // not logged in: open the app as a guest (the router would send an empty route to the landing page)
    startLinker(); backButton();
  };
})();

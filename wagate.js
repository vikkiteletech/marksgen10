/* OnlyBoards: WhatsApp pop-up before every download + phone "blue tick".
   Load after all other scripts. Needs supabase/03_whatsapp_channel_gate.sql and supabase/20_wa_verify.sql.
   v2 fix: the first version used app helpers (D, A, modal, tt, waGet ...) as if they were global. They are private to the
   other files, so the click was blocked and then the pop-up crashed. Everything is now taken from window.CH. */
(() => {
  "use strict";
  const CH = window.CH;
  if (!CH) return;
  const { sb, $, esc, D, A, tt, modal, closeModal } = CH;

  const WA_URL = "https://chat.whatsapp.com/YOUR_GROUP_INVITE";
  const ACTS = '[data-act="dl"],[data-act="bndl"],[data-act="dlres"],[data-act="dlplan"]';
  let pending = null, pass = false, names = new Set(), loadedFor = null;

  const uid = () => (D.user && D.user.id) || "x";
  const lsGet = k => { try { return localStorage.getItem(k + "_" + uid()); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k + "_" + uid(), v); } catch (e) { } };
  const joined = () => !!(D.prof && D.prof.whatsapp_joined) || lsGet("ch_wa_joined") === "1";
  const verified = () => !!(D.user && D.prof && D.prof.phone_verified_at);

  const TICK = '<svg class="vtick" viewBox="0 0 24 24" role="img" aria-label="Verified"><path fill="#1d9bf0" d="M12 1l2.7 2.3 3.5-.1 1 3.4 3 2-1.2 3.4 1.2 3.4-3 2-1 3.4-3.5-.1L12 23l-2.7-2.3-3.5.1-1-3.4-3-2L3 12 1.8 8.6l3-2 1-3.4 3.5.1z"/><path d="M7.5 12.3l3 3 6-6.3" fill="none" stroke="#fff" stroke-width="2.4"/></svg>';

  const css = document.createElement("style");
  css.textContent = `
.vtick{width:1.05em;height:1.05em;vertical-align:-.15em;margin-left:4px;flex:none}
.mbox:has(.wag){width:min(430px,100%);padding:0;overflow:hidden;border-radius:26px;box-shadow:0 30px 80px rgba(5,10,30,.45)}
.wag{--g1:#25d366;--g2:#128c7e;display:grid;gap:0;text-align:center;position:relative}
.wag-top{position:relative;padding:34px 24px 22px;background:linear-gradient(160deg,var(--g1) 0%,var(--g2) 100%);color:#fff;overflow:hidden}
.wag-top::before,.wag-top::after{content:"";position:absolute;border-radius:50%;background:rgba(255,255,255,.12);animation:wagfloat 7s ease-in-out infinite}
.wag-top::before{width:170px;height:170px;top:-70px;right:-50px}
.wag-top::after{width:120px;height:120px;bottom:-60px;left:-30px;animation-delay:-3s}
.wag-ic{position:relative;width:76px;height:76px;margin:0 auto 14px;border-radius:50%;background:#fff;display:grid;place-items:center;animation:wagpop .7s cubic-bezier(.2,1.8,.4,1) both;z-index:1}
.wag-ic svg{width:44px;height:44px}
.wag-ic::before,.wag-ic::after{content:"";position:absolute;inset:0;border-radius:50%;border:2px solid rgba(255,255,255,.7);animation:wagring 2.4s ease-out infinite}
.wag-ic::after{animation-delay:1.2s}
.wag-top h2{margin:0;font-size:22px;line-height:1.25;color:#fff;position:relative;z-index:1;animation:wagup .5s .15s both}
.wag-top p{margin:6px 0 0;font-size:14.5px;opacity:.95;position:relative;z-index:1;animation:wagup .5s .25s both}
.wag-body{padding:20px 22px 22px;display:grid;gap:12px;background:var(--sf)}
.wag-perks{list-style:none;margin:0;padding:0;display:grid;gap:9px;text-align:left}
.wag-perks li{display:flex;gap:11px;align-items:center;padding:10px 12px;border-radius:14px;background:var(--sf2);color:var(--ink);font-size:14.5px;font-weight:500;animation:wagslide .5s both}
.wag-perks li:nth-child(1){animation-delay:.3s}.wag-perks li:nth-child(2){animation-delay:.42s}.wag-perks li:nth-child(3){animation-delay:.54s}
.wag-perks i{font-style:normal;width:32px;height:32px;border-radius:10px;background:var(--okbg);display:grid;place-items:center;font-size:16px;flex:none}
.wag .wag-cta{position:relative;overflow:hidden;width:100%;justify-content:center;padding:14px 18px;font-size:16px;font-weight:700;border-radius:14px;background:linear-gradient(135deg,#25d366,#128c7e);color:#fff;border:0;box-shadow:0 10px 24px rgba(18,140,126,.38);animation:wagup .5s .65s both,wagbeat 2.4s 1.4s ease-in-out infinite}
.wag .wag-cta::after{content:"";position:absolute;top:0;bottom:0;width:60px;left:-80px;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-20deg);animation:wagshine 3s 1.6s ease-in-out infinite}
.wag .wag-cta:hover{transform:translateY(-2px);box-shadow:0 14px 30px rgba(18,140,126,.5)}
.wag .btn{width:100%;justify-content:center}
.wag .wag-ghost{background:transparent;color:var(--ink);border:1.5px solid var(--ln);box-shadow:none}
.wag .wag-ghost:hover{border-color:var(--g1);background:var(--okbg);box-shadow:none}
.wag .wag-link{background:none;border:0;color:var(--lk);font-weight:600;font-size:13.5px;cursor:pointer;padding:4px;display:inline-flex;align-items:center;justify-content:center;gap:4px;box-shadow:none}
.wag .wag-link:hover{text-decoration:underline;transform:none;box-shadow:none;background:none}
.wag-note{margin:0;font-size:12.5px;color:var(--mut)}
.wag-h{margin:0;font-size:21px;color:var(--ink)}
.wag-ph{display:flex;align-items:center;border:1.5px solid var(--ln);border-radius:14px;background:var(--sf);overflow:hidden;transition:border-color .2s,box-shadow .2s}
.wag-ph:focus-within{border-color:#1d9bf0;box-shadow:0 0 0 3px rgba(29,155,240,.2)}
.wag-ph span{padding:0 12px;font-weight:700;color:var(--mut);border-right:1.5px solid var(--ln);align-self:stretch;display:grid;place-items:center;background:var(--sf2)}
.wag-ph .in{border:0;box-shadow:none;border-radius:0;font-size:18px;letter-spacing:1px}
.otp{display:flex;gap:7px;justify-content:center}
.otp b{width:42px;padding:11px 0;border:2px solid #1d9bf0;border-radius:12px;font-size:23px;color:var(--ink);background:var(--sf2);animation:wagflip .55s both}
.wag-otpin{text-align:center;letter-spacing:8px;font-size:22px;font-weight:700}.wag-otpin::placeholder{letter-spacing:0;font-size:15px;font-weight:500}
.wag .wag-blue{background:linear-gradient(135deg,#1d9bf0,#1565c0);box-shadow:0 10px 24px rgba(21,101,192,.38)}.wag .wag-blue:hover{box-shadow:0 14px 30px rgba(21,101,192,.5)}
.vbig{position:relative;display:grid;place-items:center;height:140px}
.vbig .vtick{width:92px;height:92px;margin:0;animation:wagpop .7s cubic-bezier(.2,1.8,.4,1) both;position:relative;z-index:1}
.vbig::before,.vbig::after{content:"";position:absolute;width:92px;height:92px;border-radius:50%;border:3px solid #1d9bf0;animation:wagburst 1.4s .3s ease-out both}
.vbig::after{animation-delay:.55s}
.vbig s{position:absolute;width:8px;height:8px;border-radius:50%;background:#ffd23f;left:50%;top:50%;animation:wagspark 1.1s .35s ease-out both;text-decoration:none}
.vbig s:nth-of-type(2){background:#25d366;--x:-70px;--y:-40px}.vbig s:nth-of-type(1){--x:70px;--y:-46px}.vbig s:nth-of-type(3){background:#ff5c8a;--x:-56px;--y:48px}.vbig s:nth-of-type(4){background:#1d9bf0;--x:62px;--y:42px}
@keyframes wagpop{from{transform:scale(.2);opacity:0}}
@keyframes wagup{from{transform:translateY(14px);opacity:0}}
@keyframes wagslide{from{transform:translateX(-18px);opacity:0}}
@keyframes wagring{from{transform:scale(1);opacity:.9}to{transform:scale(1.8);opacity:0}}
@keyframes wagfloat{50%{transform:translate(10px,12px)}}
@keyframes wagshine{0%,55%{left:-80px}100%{left:120%}}
@keyframes wagbeat{50%{transform:scale(1.025)}}
@keyframes wagflip{from{transform:rotateX(90deg) scale(.7);opacity:0}}
@keyframes wagburst{from{transform:scale(.6);opacity:1}to{transform:scale(1.55);opacity:0}}
@keyframes wagspark{from{transform:translate(0,0) scale(1);opacity:1}to{transform:translate(var(--x),var(--y)) scale(.2);opacity:0}}
@media(prefers-reduced-motion:reduce){.wag *,.wag *::before,.wag *::after{animation:none!important}}
`;
  document.head.appendChild(css);

  /* let the original click go through, once, after the pop-up is done */
  const finish = () => {
    const p = pending; pending = null; closeModal();
    if (!p) return;
    pass = true;
    try {
      if (p.el.isConnected) p.el.click();
      else if (A[p.act]) A[p.act](p.id, p.el);
    } finally { pass = false; }
  };

  const WAICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#25d366" d="M16 3.5C9.1 3.5 3.5 9 3.5 15.8c0 2.4.7 4.7 2 6.600L4 28.500l6.300-1.600c1.700.9 3.600 1.400 5.700 1.400 6.900 0 12.500-5.500 12.500-12.300S22.900 3.500 16 3.500z"/><path fill="#fff" d="M12 9.800c.4-.4 1-.4 1.300.1l1.300 2.500c.2.400.1.800-.2 1.100l-1 1c.9 1.800 2.300 3.200 4.200 4.200l1-1c.3-.3.8-.4 1.100-.2l2.500 1.300c.5.300.6.900.2 1.300-.9 1-2.200 1.500-3.600 1.200-4.500-1-8-4.500-9-9-.3-1.400.2-2.700 1.200-3.600z"/></svg>';

  function popup() {
    const j = joined();
    modal(`<div class="wag onb">
      <div class="wag-top"><div class="wag-ic">${WAICON}</div>
        <h2>${j ? "Still with us? 👋" : "Join our WhatsApp channel"}</h2>
        <p>${j ? "Open the channel again, or tell us you are already in." : "Join it and you won’t regret it 💚"}</p></div>
      <div class="wag-body">
        ${j ? "" : `<ul class="wag-perks"><li><i>🎯</i>We will guide you step by step for your boards</li><li><i>📚</i>Important questions and fresh notes first</li><li><i>🔔</i>CBSE updates, date sheet and exam alerts</li></ul>`}
        <button class="btn wag-cta" data-act="wagjoin">${j ? "Open WhatsApp channel" : "Join now and download"}</button>
        ${j ? `<button class="btn wag-ghost" data-act="waghave">I already joined</button>
        <button class="wag-link" data-act="wagphone">Stop this pop-up for good: get a ${TICK} blue tick</button>` : `<p class="wag-note">Your download starts right after you join.</p>`}
      </div></div>`, true);
  }

  /* Capture on window = runs before every other click handler (app.js, Telegram copy, bundles ...) */
  window.addEventListener("click", e => {
    const el = e.target && e.target.closest && e.target.closest(ACTS);
    if (!el || pass || verified()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    pending = { el, act: el.dataset.act, id: el.dataset.a };
    try { popup(); } catch (err) { console.error("wagate", err); finish(); } /* never leave a download dead */
  }, true);

  const markJoined = () => {
    lsSet("ch_wa_joined", "1");
    if (D.prof) { D.prof.whatsapp_joined = true; D.prof.whatsapp_joined_at = D.prof.whatsapp_joined_at || new Date().toISOString(); }
    if (D.user) Promise.resolve(sb.rpc("mark_whatsapp_joined")).catch(() => { });
  };
  A.wagjoin = () => {
    window.open(WA_URL, "_blank", "noopener,noreferrer"); /* must stay synchronous inside the click */
    markJoined();
    finish();
  };
  A.waghave = () => { markJoined(); finish(); };
  A.wagback = () => popup();
  A.wagphone = () => {
    if (!D.user) { closeModal(); pending = null; return tt("Log in first to get verified"); }
    modal(`<div class="wag onb" id="wagv">
      <div class="wag-top" style="background:linear-gradient(160deg,#1d9bf0,#1565c0)"><div class="wag-ic">${TICK.replace('class="vtick"', 'class="vtick" style="width:44px;height:44px;margin:0"')}</div>
        <h2>Get your blue tick</h2><p>Verify once. No more pop-ups, and a tick next to your name.</p></div>
      <div class="wag-body">
        <div class="wag-ph"><span>+91</span><input class="in" id="wagnum" inputmode="numeric" maxlength="10" placeholder="10-digit mobile number" autocomplete="tel-national"></div>
        <button class="btn wag-cta wag-blue" data-act="wagsend">Generate OTP</button>
        <div id="wagotp" style="display:grid;gap:10px"></div>
        <p class="wag-note">Your number is saved with your account. Under 18? Ask a parent first.</p>
        <button class="wag-link" data-act="wagback">← Back</button>
      </div></div>`, true);
  };

  const ERR = { phone: "Enter a valid 10-digit mobile number", taken: "This number is already used", wait: "Wait 30 seconds, then try again", wrong: "Wrong OTP", expired: "OTP expired. Generate a new one", login: "Log in first" };
  const call = async (fn, args) => {
    let r;
    try { r = await sb.rpc(fn, args); } catch (e) { tt("Could not reach the server. Try again"); return null; }
    const d = r && r.data;
    if (!r || r.error || !d || d.error) {
      if (r && r.error) console.error("wagate rpc", fn, r.error.message || r.error);
      tt((d && ERR[d.error]) || "Something went wrong. Try again");
      return null;
    }
    return d;
  };
  A.wagsend = async () => {
    const d = await call("request_phone_otp", { p_phone: ($("#wagnum").value || "").trim() }), box = $("#wagotp");
    if (!d || !box) return;
    box.innerHTML = `<p class="wag-note">Your OTP is</p><div class="otp">${[...String(d.code)].map((n, i) => `<b style="animation-delay:${i * .12}s">${esc(n)}</b>`).join("")}</div>
      <input class="in wag-otpin" id="wagcode" inputmode="numeric" maxlength="6" placeholder="Type it here" autocomplete="one-time-code"><button class="btn wag-cta wag-blue" data-act="wagok">Verify</button>`;
  };
  A.wagok = async () => {
    if (!await call("confirm_phone_otp", { p_code: ($("#wagcode").value || "").trim() })) return;
    if (D.prof) { D.prof.phone_verified_at = new Date().toISOString(); names.add(D.prof.username); }
    decorate();
    const v = $("#wagv");
    if (v) v.innerHTML = `<div class="wag-body" style="padding-top:28px"><div class="vbig">${TICK}<s></s><s></s><s></s><s></s></div><h2 class="wag-h">You are verified!</h2><p class="wag-note">No more pop-ups. Your blue tick now shows on the leaderboard.</p><button class="btn wag-cta wag-blue" data-act="wagdone">Continue</button></div>`;
    else finish();
  };
  A.wagdone = finish;

  /* blue tick next to verified usernames (leaderboard) and on the Account page */
  function decorate() {
    document.querySelectorAll("#lb2 b, #lb2 h3, #lb2 span, #lb2 strong").forEach(n => {
      if (n.children.length) return;
      if (names.has(n.textContent.trim().replace(/^@/, ""))) n.insertAdjacentHTML("beforeend", TICK);
    });
    const nu = document.querySelector("#nu");
    if (nu && verified()) { const l = nu.parentNode.querySelector("label"); if (l && !l.querySelector(".vtick")) l.insertAdjacentHTML("beforeend", TICK); }
  }
  let t = 0;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(async () => {
      if (D.user && loadedFor !== D.user.id && document.querySelector("#lb2, #nu")) {
        loadedFor = D.user.id;
        try { const r = await sb.rpc("verified_usernames"); if (r.data) names = new Set(r.data); } catch (e) { loadedFor = null; }
      }
      decorate();
    }, 60);
  }).observe(document.body, { childList: true, subtree: true });
})();

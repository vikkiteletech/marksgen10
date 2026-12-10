/* OnlyBoards v9.5: guest mode.
   Students who are not logged in can open the app and explore:
   - Study material, subjects, quizzes, mocks, videos, PYQs, NCERT solutions, chapter / topic analysis:
     only the first 2 chapters of every subject are open. Everything else is grey and opens a login / sign-up pop-up.
   - CBSE material and the CBSE blog are completely free.
   - Planner, Analytics, Leaderboard: a grey preview with a floating login card.
   - AI tools: 1 free try per tool per day (the server counts it too, see api/ai.js).
   Nothing here runs for logged-in students. */
(function () {
"use strict";
const { sb, $, $$, esc, I, tt, modal, closeModal, A, D, V, ST, MATT, chap, vis, byId, GOOGLE, TOOLS, toolCard, pcard, bcard, pgh } = CH;
const OPEN_CHAPTERS = 2;

/* ---------- guest id and the free AI tries (the server is the real counter; this just saves a wasted request) ---------- */
function gid() {
  try {
    let g = localStorage.getItem("ch_gid");
    if (!g || !/^[A-Za-z0-9_-]{16,64}$/.test(g)) {
      g = (window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^A-Za-z0-9_-]/g, "");
      while (g.length < 16) g += "x";
      localStorage.setItem("ch_gid", g);
    }
    return g;
  } catch (e) { return "guest" + Date.now() + "abcdefgh"; }
}
/* inside the Telegram Mini App the signed launch data is sent too, so the server can also count the guest's free tries by Telegram id */
const tgInit = () => { try { return window.TG && TG.inTG && window.Telegram && Telegram.WebApp ? Telegram.WebApp.initData || "" : ""; } catch (e) { return ""; } };
CH.aiAuth = s => { if (s) return { Authorization: "Bearer " + s.access_token }; const h = { "x-guest-id": gid() }, i = tgInit(); if (i) h["x-tg-init"] = i; return h; };
const istDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const usedKey = () => "ch_gai_" + istDay();
const usedList = () => { try { return JSON.parse(localStorage.getItem(usedKey()) || "[]") } catch (e) { return [] } };
CH.guestAiBlocked = kind => usedList().includes(kind);
CH.guestMarkUsed = kind => { try { const l = usedList(); if (!l.includes(kind)) { l.push(kind); localStorage.setItem(usedKey(), JSON.stringify(l)); } Object.keys(localStorage).filter(k => /^ch_gai_/.test(k) && k !== usedKey()).forEach(k => localStorage.removeItem(k)); } catch (e) { } };
CH.guestQuotaText = kind => CH.guestAiBlocked(kind) ? "Today's free try is used. Log in to keep going." : "1 free try per day as a guest. Log in for more.";

/* ---------- the login / sign-up pop-up (always has a cross) ---------- */
const WHY = {
  material: ["Log in to open this", "This file is part of the full library. Create a free account to unlock every chapter and file."],
  chapter: ["Log in to open this chapter", "Guests can open the first 2 chapters of every subject. A free account opens all of them."],
  quiz: ["Log in to attempt quizzes and mocks", "Quizzes and mocks are scored for you and every result is saved, so you need an account. It is free."],
  ai: ["Log in for more AI tries", "Guests get 1 free try per AI tool each day. Log in or sign up to keep using it."],
  "ai-write": ["Log in to get answers marked", "Written answers are marked by AI and saved to your account. Log in or sign up (free) to use it."],
  planner: ["Log in to use this", "Your plan, progress and points are saved to your account."],
  tick: ["Log in to track progress", "Ticking chapters and saving progress needs a free account."],
  buy: ["Log in to buy", "Paid PDFs are linked to your account so you can download them any time."],
  generic: ["Log in to continue", "Create a free account to unlock everything."]
};
/* Google sign-in is blocked inside Telegram, so the pop-up there offers "email me a login code" (same markup and actions as the login page) */
const tgOtpBlock = () => !(window.TG && TG.inTG) ? "" : `<div class="tgotp"><div id="otst1"><div class="fg"><label>Email of your OnlyBoards account</label><input class="in" id="otem" type="email" autocomplete="email" placeholder="you@gmail.com"></div><button class="btn wide" data-act="otpsend">Email me a login code</button><p class="mut sm ctr">Signed up with Google? Use this. No password needed.</p></div><div id="otst2" hidden><p class="mut sm">We sent a code to <b id="otem2"></b></p><div class="fg"><label>Code from your email</label><input class="in" id="otc" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="123456"></div><button class="btn wide" data-act="otpverify">Verify and log in</button><button class="btn sec wide mt" data-act="otpback">Use a different email</button></div></div><div class="or"><span>or use a password</span></div>`;
function authBody(mode) {
  const s = mode === "signup";
  return `<div class="gm-tabs"><button class="${s ? "" : "on"}" data-act="gtab" data-a="login">Log in</button><button class="${s ? "on" : ""}" data-act="gtab" data-a="signup">Sign up</button></div>
<button class="btn sec gbtn wide" data-act="google">${GOOGLE}Continue with Google</button><div class="or"><span>or use email</span></div>
${s ? "" : tgOtpBlock()}${s ? `<div class="fg"><label>Username (shown on the leaderboard)</label><input class="in" id="un" autocomplete="username" placeholder="e.g. riya_10"></div>` : ""}
<div class="fg"><label>Email</label><input class="in" id="em" type="email" autocomplete="email"></div>
<div class="fg"><label>Password</label><input class="in" id="pw" type="password" autocomplete="${s ? "new" : "current"}-password"></div>
<button class="btn wide" data-act="auth" data-a="${s ? "signup" : "login"}">${s ? "Create free account" : "Log in"}</button>`;
}
CH.guestGate = function (why, mode) {
  if (D.user) return;
  const w = WHY[why] || WHY.generic;
  $("#auth").innerHTML = ""; /* so the pop-up's fields are the only #em / #pw on the page */
  modal(`<div class="gm-auth"><span class="gm-ico">${I("lock", 22)}</span><h2>${esc(w[0])}</h2><p class="mut">${esc(w[1])}</p><div id="gmb">${authBody(mode || "login")}</div><p class="mut sm ctr">Not now? Press the cross and keep exploring.</p></div>`);
};
A.glogin = () => CH.guestGate("generic", "login");
A.gsignup = () => CH.guestGate("generic", "signup");
A.gtab = a => { const e = $("#gmb"); if (e) e.innerHTML = authBody(a === "signup" ? "signup" : "login"); };
A.gclose = () => { location.hash = "#/home"; };
/* after a login from the pop-up the student stays on the page they were on */
const authOrig = A.auth;
A.auth = async function (m) {
  const inPop = !!$("#modal .gm-auth");
  if (inPop) ST.next = location.hash || "#/home";
  await authOrig(m);
  if (inPop && D.user) closeModal();
};

const otpOrig = A.otpverify;
if (otpOrig) A.otpverify = async function () {
  const inPop = !!$("#modal .gm-auth");
  if (inPop) ST.next = location.hash || "#/home";
  await otpOrig.apply(this, arguments);
  if (inPop && D.user) closeModal();
};

/* ---------- which things are open for a guest ---------- */
const chapRank = c => {
  const l = D.ch.filter(x => x.subject == c.subject).sort((a, b) => (a.pos || 0) - (b.pos || 0) || a.id - b.id);
  return l.findIndex(x => x.id == c.id);
};
const chapOpen = c => !c || chapRank(c) < OPEN_CHAPTERS;
function pdfOpen(p) {
  if (!p) return true;
  if (MATT.includes(p.type)) return true;                                 /* CBSE material is free for everyone */
  if (+p.price > 0) return false;                                         /* paid files need an account */
  if (p.chapter_id && (p.type == "PYQ" || p.type == "Sample papers")) return false; /* chapter practice stays behind the chapter's theory, as for students */
  const c = p.chapter_id && chap(p.chapter_id);
  if (c) return chapOpen(c);
  const same = D.pdfs.filter(x => !x.hidden && !x.chapter_id && x.type == p.type && (x.subject || "") == (p.subject || "") && !(+x.price > 0))
    .sort((a, b) => (b.year || 0) - (a.year || 0) || new Date(b.created_at) - new Date(a.created_at) || b.id - a.id);
  return same.findIndex(x => x.id == p.id) < OPEN_CHAPTERS;
}

/* ---------- grey cards ---------- */
function lock(el, why) {
  if (!el) return;
  if (!el.dataset.glock) { el.dataset.glock = why; el.classList.add("gl"); el.setAttribute("aria-label", (el.getAttribute("aria-label") || "") + " (log in to open)"); }
  if (!el.querySelector(":scope > .gl-pill")) { const s = document.createElement("span"); s.className = "gl-pill"; s.innerHTML = I("lock", 11) + "Log in"; el.appendChild(s); }
}
function decorate() {
  if (D.user) return;
  const root = $("#view"); if (!root) return;
  $$('a[href^="#/pdf/"]', root).forEach(a => { const p = byId(a.getAttribute("href").split("/").pop()); if (p && !pdfOpen(p)) lock(a, "material"); });
  $$(".vch", root).forEach((el, i) => { if (i >= OPEN_CHAPTERS) lock(el, "chapter"); });
  $$(".assessment-chapters > details.qch", root).forEach((el, i) => { if (i >= OPEN_CHAPTERS) lock(el, "chapter"); });
  $$(".crow[data-c]", root).forEach(el => { const c = chap(el.dataset.c); if (c && !chapOpen(c)) lock(el, "chapter"); });
  $$(".simple-chapter-list", root).forEach(list => $$(".simple-chapter-row", list).forEach((el, i) => { if (i >= OPEN_CHAPTERS) lock(el, "chapter"); }));
  $$("[data-glock]", root).forEach(el => lock(el, el.dataset.glock));
}
let raf = 0;
const later = () => { if (D.user || raf) return; raf = requestAnimationFrame(() => { raf = 0; decorate(); }); };
CH.afterGo = later;
new MutationObserver(later).observe($("#view"), { childList: true, subtree: true });

/* every click on a grey card (or on something that needs an account) opens the pop-up instead */
const GATED = { ctick: "tick", qopen: "quiz", qgo: "quiz", attview: "quiz", pay: "buy", subscribe: "generic", setun: "generic", tstart: "planner", gettoday: "planner" };
document.addEventListener("click", e => {
  if (D.user || !e.target.closest) return;
  const lk = e.target.closest("[data-glock]");
  const ac = lk ? null : e.target.closest("[data-act]");
  const why = lk ? lk.dataset.glock : ac && GATED[ac.dataset.act];
  if (!why) return;
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  CH.guestGate(why);
}, true);

/* ---------- locked pages (Planner, Analytics, Leaderboard) ---------- */
const LOCKED = {
  planner: ["Planner", "calendar", "Your AI day plan, focus timer and exam countdown", ["A plan built around your exam dates", "Focus timer that proves the work is done", "Streaks and points for every finished day"]],
  analytics: ["Analytics", "chart", "Readiness score, weak topics and study graph", ["Your readiness score and class rank", "Weak chapters and topics to fix", "Every quiz and mock result in one place"]],
  board: ["Leaderboard", "trophy", "See where you stand among Class 10 students", ["Top students by points", "Your own rank, updated daily", "Earn points from plans, quizzes and AI tools"]],
  account: ["Account", "user", "Your profile and settings", ["Choose your username", "Switch between light and dark", "Manage alerts"]],
  admin: ["Admin panel", "shield", "For site admins only", ["Log in with an admin account to continue"]]
};
const sk = (w, h, c) => `<i class="gl-sk ${c || ""}" style="width:${w};height:${h}"></i>`;
const PREVIEW = {
  planner: () => `<div class="gl-row">${sk("38%", "26px")}${sk("90px", "26px")}</div><div class="gl-grid3">${[0, 1, 2].map(() => `<div class="gl-box">${sk("50%", "14px")}${sk("90%", "10px")}${sk("70%", "10px")}${sk("100%", "34px")}</div>`).join("")}</div><div class="gl-box">${[0, 1, 2, 3].map(() => `<div class="gl-row">${sk("26px", "26px")}${sk("55%", "12px")}${sk("60px", "12px")}</div>`).join("")}</div>`,
  analytics: () => `<div class="gl-grid4">${[0, 1, 2, 3].map(() => `<div class="gl-box">${sk("50%", "10px")}${sk("40%", "26px")}</div>`).join("")}</div><div class="gl-box gl-bars">${[40, 65, 50, 80, 55, 90, 70, 85].map(h => `<i class="gl-sk" style="height:${h}%"></i>`).join("")}</div><div class="gl-grid3">${[0, 1, 2].map(() => `<div class="gl-box">${sk("60%", "12px")}${sk("100%", "60px")}</div>`).join("")}</div>`,
  board: () => `<div class="gl-box">${[0, 1, 2, 3, 4, 5, 6, 7].map(() => `<div class="gl-row">${sk("24px", "24px")}${sk("40%", "12px")}${sk("70px", "12px")}</div>`).join("")}</div>`,
  account: () => `<div class="gl-box">${sk("40%", "14px")}${sk("100%", "38px")}${sk("30%", "34px")}</div><div class="gl-box">${sk("30%", "14px")}${sk("40%", "34px")}</div>`,
  admin: () => `<div class="gl-box">${sk("50%", "16px")}${sk("100%", "120px")}</div>`
};
function lockedPage(v) {
  const L = LOCKED[v];
  return `<div class="pg gl-page"><div class="gl-preview" aria-hidden="true">${PREVIEW[v]()}</div>
<div class="gl-float card" role="dialog" aria-label="Log in required"><button class="ib gl-x" data-act="gclose" aria-label="Close">${I("x", 18)}</button><span class="gm-ico">${I(L[1], 22)}</span><h2>Log in to use ${esc(L[0])}</h2><p class="mut">${esc(L[2])}</p><ul class="gl-list">${L[3].map(x => `<li>${I("check", 14)}${esc(x)}</li>`).join("")}</ul><div class="row gap gl-btns"><button class="btn" data-act="gsignup">Sign up free</button><button class="btn sec" data-act="glogin">Log in</button></div></div></div>`;
}

/* ---------- guest home ---------- */
function guestHome() {
  const v = vis().filter(x => !MATT.includes(x.type)), pin = v.find(x => x.pinned) || v[0];
  return `<div class="pg"><div class="card welcome hero4"><div class="wl"><span class="tag f">Class 10 · CBSE</span><h1>Welcome to OnlyBoards</h1><p class="mut">Everything you need for CBSE Class 10 boards, with every step to master it. Explore free notes, previous year papers, videos and AI tools. Sign up free to unlock the planner, analytics, leaderboard and every chapter.</p><div class="row gap"><a class="btn" href="#/pdfs">Explore study material</a><button class="btn sec" data-act="gsignup">Sign up free</button></div></div></div>
<div class="sh2"><h2>Subjects</h2><a class="lk" href="#/analysis">Chapter analysis ${I("arrow", 14)}</a></div><div class="g5">${CH.S.map((s, i) => `<a class="card subc" style="--i:${i}" href="#/subject/${encodeURIComponent(s)}"><span class="ico">${I("book", 22)}</span><h3>${s}</h3><p class="mut sm">${D.ch.filter(c => c.subject == s).length} chapters</p><span class="mut sm">First ${OPEN_CHAPTERS} chapters free to open</span></a>`).join("")}</div>
<div class="g2 mt"><div class="card gl" data-glock="planner"><h3>Today's plan</h3><p class="mut">Your AI day plan, focus timer and streak live here after you log in.</p></div><div class="card">${pin ? `<span class="mut sm">${pin.pinned ? "Pinned by admin" : "Latest upload"}</span><h3>${esc(pin.title)}</h3><p class="mut sm">${esc(pin.subject || "")} · ${esc(pin.type)}</p><a class="btn sm" href="#/pdf/${pin.id}">Open</a>` : `<h3>Study material</h3><p class="mut">New material will appear here.</p>`}</div></div>
<div class="sh2"><h2>AI tools</h2><a class="lk" href="#/tools">See all</a></div><p class="mut sm">1 free try per tool every day without an account.</p><div class="g4">${TOOLS.slice(0, 4).map(toolCard).join("")}</div>
<div class="sh2"><h2>Recently uploaded</h2><a class="lk" href="#/pdfs">View all</a></div><div class="g4">${v.slice(0, 4).map(pcard).join("") || '<p class="mut">No material yet.</p>'}</div>
${D.posts.length ? `<div class="sh2"><h2>From the blog</h2><a class="lk" href="#/blog">All posts</a></div><div class="g3">${D.posts.slice(0, 3).map(bcard).join("")}</div>` : ""}</div>`;
}

/* ---------- routing hook used by app.js go() ---------- */
CH.guestView = function (v, a) {
  if (LOCKED[v]) return lockedPage(v);
  if (v == "home") return guestHome();
  const bounce = (to, why) => { location.replace(to); setTimeout(() => CH.guestGate(why), 60); return true; };
  if (v == "pdf") { const p = byId(a); if (p && !pdfOpen(p)) return bounce("#/pdfs", +p.price > 0 ? "buy" : "material"); }
  if ((v == "quizzes" || v == "mocks") && /(^|~)(play|view)~/.test(a || "")) return bounce("#/" + v, "quiz");
  return null;
};

/* AI "points for using a tool on today's chapter" is for students only */
const afterAi = CH.afterAi;
CH.afterAi = function () { if (!D.user) return; return afterAi && afterAi.apply(this, arguments); };
})();

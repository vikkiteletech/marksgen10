/* ConceptHub landing page. Standalone: it does not load the study app. Buttons open the app at /app. */
(function () {
"use strict";
var CH = window.CH = { set: {}, S: { pdfs: [], subjects: [] }, act: {}, mode: "site" };
CH.$ = function (s, r) { return (r || document).querySelector(s); }; CH.$$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
CH.esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
CH.st = function (k, d) { var v = CH.set[k]; return v != null && v !== "" ? v : d; };
CH.reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
CH.debounce = function (f, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { f.apply(null, a); }, ms || 250); }; };
CH.scrollTo = function (id) { var e = document.getElementById(id); if (e) e.scrollIntoView({ behavior: CH.reduced ? "auto" : "smooth" }); };
function applyTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem("ch-theme", t); localStorage.setItem("ch_theme", t); } catch (e) {} CH.$$('[data-act="theme"] use').forEach(function (u) { u.setAttribute("href", t === "dark" ? "#i-sun" : "#i-moon"); }); }
CH.act.theme = function () { applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"); };
document.addEventListener("click", function (e) {
  var a = e.target.closest("[data-act]"); if (a && CH.act[a.dataset.act]) { e.preventDefault(); CH.act[a.dataset.act](a, e); return; }
  var s = e.target.closest("[data-scroll]"); if (s) { e.preventDefault(); CH.scrollTo(s.dataset.scroll); }
});
CH.boot = function () { applyTheme(document.documentElement.dataset.theme || "light"); var y = CH.$("#yr"); if (y) y.textContent = new Date().getFullYear(); CH.landingInit(); CH.landingData(); };
})();

/* LANDING: living background, hero gauge, "start from zero" simulation, flip deck, graph, slideshow, chat + static pages */
(function () {
"use strict";
var CH = window.CH, $ = CH.$, $$ = CH.$$, esc = CH.esc;
function visible(el, cb, once) { var io = new IntersectionObserver(function (en) { en.forEach(function (x) { cb(x.isIntersecting, x); if (x.isIntersecting && once) io.unobserve(el); }); }, { threshold: .25 }); io.observe(el); return io; }
function countTo(el, n) { if (!el) return; var t0 = performance.now(), d = CH.reduced ? 1 : 1400; (function f(t) { var p = Math.min(1, (t - t0) / d); el.textContent = Math.round(n * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0); }

/* 1. living background: faint school glyphs drifting upward */
function glyphs() {
  var c = $("#glyphs"), x = c.getContext("2d"), G = ["\u03C0", "\u2211", "\u221A", "\u222B", "%", "H\u2082O", "CO\u2082", "\u0394", "\u03B8", "x\u00B2", "F=ma", "\u221E", "a\u00B2+b\u00B2", "\u2220", "DNA", "1789", "\u2248"], P = [], W, H, dpr = Math.min(2, devicePixelRatio || 1);
  function size() { W = innerWidth; H = innerHeight; c.width = W * dpr; c.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0); }
  function mk(i) { return { g: G[i % G.length], x: Math.random() * W, y: Math.random() * H, s: 16 + Math.random() * 30, v: .12 + Math.random() * .25, r: (Math.random() - .5) * .6, a: .05 + Math.random() * .06 }; }
  function draw() { x.clearRect(0, 0, W, H); x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--pri").trim() || "#6D4AFF"; P.forEach(function (p) { x.globalAlpha = p.a; x.font = "700 " + p.s + "px 'Bricolage Grotesque',sans-serif"; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillText(p.g, 0, 0); x.restore(); }); }
  function step() { if (CH.mode !== "app" && document.visibilityState === "visible") { P.forEach(function (p) { p.y -= p.v; p.x += Math.sin(p.y / 90) * .15; if (p.y < -40) { p.y = H + 40; p.x = Math.random() * W; } }); draw(); } requestAnimationFrame(step); }
  size(); for (var i = 0; i < Math.round(Math.min(34, W / 38)); i++) P.push(mk(i)); addEventListener("resize", CH.debounce(size, 200));
  if (CH.reduced) draw(); else step();
}

/* 2. hero gauge */
function gauge() {
  var v = $("#gv"), n = $("#gnum"); if (!v) return;
  function run() { v.style.transition = "none"; v.style.strokeDashoffset = 252; n.textContent = 0; void v.getBoundingClientRect(); v.style.transition = "stroke-dashoffset 2.4s cubic-bezier(.2,.8,.2,1)"; v.style.strokeDashoffset = 252 * .02; var t0 = performance.now(); (function f(t) { var p = Math.min(1, (t - t0) / 2400); n.textContent = Math.round(98 * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0); }
  setTimeout(run, 400); if (!CH.reduced) setInterval(function () { if (CH.mode === "site" && scrollY < 700) run(); }, 12000);
}

/* SCROLL ENGINE: a section is a tall "track" holding a sticky "pin". The scroll position inside the track
   decides which step/card is showing, so nothing can be skipped by scrolling past it. */
var pins = [], HDR = -1, ticking = false;
/* PHONE MODE: on screens up to 760px wide, card groups become vertical scroll stacks.
   Cards reveal upward one at a time as the student scrolls. Desktop and tablets keep the pinned scroll story untouched. */
var MQ = matchMedia("(max-width:760px)"), MOB = MQ.matches;
function applyMob() { MOB = MQ.matches; document.documentElement.classList.toggle("mob", MOB); pins.forEach(function (o) { o.last = -1; }); req(); }
function hint(el, txt) { if (el && !el.nextElementSibling?.classList.contains("swipehint")) el.insertAdjacentHTML("afterend", '<p class="swipehint" aria-hidden="true">' + txt + '</p>'); }
function slotIdx(box, n, gap) { var c = box.firstElementChild; return Math.max(0, Math.min(n - 1, Math.round(box.scrollLeft / (c.offsetWidth + gap)))); }
function slotTo(box, i, gap) { var c = box.firstElementChild; box.scrollTo({ left: i * (c.offsetWidth + gap), behavior: CH.reduced ? "auto" : "smooth" }); }
function onSlide(box, n, gap, fn) { var raf = 0; box.addEventListener("scroll", function () { if (!MOB || raf) return; raf = requestAnimationFrame(function () { raf = 0; fn(slotIdx(box, n, gap)); }); }, { passive: true }); }
function watchVerticalCards(items, cls, fn) {
  if (!items.length) return null;
  if (!window.IntersectionObserver) { items.forEach(function (el, i) { el.dataset.mobRevealed = "1"; el.classList.add(cls); if (MOB && fn) fn(i); }); return null; }
  var io = new IntersectionObserver(function (entries) {
    var active = entries.filter(function (x) { return x.isIntersecting; }).sort(function (a, b) { return b.intersectionRatio - a.intersectionRatio; })[0];
    entries.forEach(function (x) { if (x.isIntersecting) { x.target.dataset.mobRevealed = "1"; x.target.classList.add(cls); } });
    if (MOB && active && fn) fn(items.indexOf(active.target));
  }, { root: null, rootMargin: "-16% 0px -20% 0px", threshold: [0.12, 0.28, 0.48, 0.68] });
  items.forEach(function (el) { io.observe(el); }); return io;
}
function hdrH() { var h = $("#topbar"); return h && !h.hidden ? h.offsetHeight : 66; }
function pinTrack(id, n, onP, free) {
  var tr = document.getElementById(id); if (!tr) return null;
  var pin = $(".pin", tr); tr.style.setProperty("--n", +tr.dataset.len || n);
  var o = { tr: tr, pin: pin, n: n, last: -1, onP: onP, free: free };
  pins.push(o); return o;
}
function toP(o, p) { /* scroll so this track sits at progress p (0..1) */
  if (!o) return;
  var range = o.tr.offsetHeight - o.pin.offsetHeight, top = o.tr.getBoundingClientRect().top + scrollY;
  scrollTo({ top: top - hdrH() + p * range, behavior: CH.reduced ? "auto" : "smooth" });
}
function tick() {
  ticking = false; if (CH.mode !== "site") return;
  var H = hdrH(); if (H !== HDR) { HDR = H; document.documentElement.style.setProperty("--hdr", H + "px"); pins.forEach(function (o) { o.last = -1; }); }
  pins.forEach(function (o) {
    if (MOB) {
      /* Phones: the card stories flow normally. Only the growth graph is pinned, so its line draws slowly with scroll. */
      if (!o.free) return;
      var mr = o.tr.offsetHeight - o.pin.offsetHeight; if (mr <= 0) return;
      var mp = Math.max(0, Math.min(1, (H - o.tr.getBoundingClientRect().top) / mr));
      if (Math.abs(mp - o.last) < .0003) return; o.last = mp;
      o.pin.style.setProperty("--p", mp.toFixed(4)); o.onP(mp, 0, mp); return;
    }
    var range = o.tr.offsetHeight - o.pin.offsetHeight; if (range <= 0) return;
    var p = Math.max(0, Math.min(1, (H - o.tr.getBoundingClientRect().top) / range));
    if (Math.abs(p - o.last) < .0003) return; o.last = p;
    var x = p * o.n, i = Math.min(o.n - 1, Math.floor(x)), t = o.n === 1 ? p : x - i;
    o.pin.style.setProperty("--p", p.toFixed(4)); o.pin.style.setProperty("--pg", t.toFixed(4));
    o.onP(p, i, t);
  });
}
function req() { if (!ticking) { ticking = true; requestAnimationFrame(tick); } }
function pinsStart() { addEventListener("scroll", req, { passive: true }); addEventListener("resize", CH.debounce(function () { pins.forEach(function (o) { o.last = -1; }); req(); }, 150)); addEventListener("hashchange", function () { setTimeout(req, 120); }); setTimeout(req, 60); setTimeout(req, 600); }

/* 3. simulation: start from 0 (each step = about a screen of scroll) */
function sim() {
  var tk = $$("#ticks .tk2"), pn = $$(".pn"), SC = [8, 30, 48, 62, 88, 98, 98], LB = ["Prep score if you start from 0", "With a plan built for your exam date", "With chapter analysis", "With the right videos", "With study material: near 90", "With AI study tools", "Exam-ready"], cur = -1, shown = 0;
  var T = ["Give your class and exam date", "AI planner builds your day", "Subject and chapter analysis", "Top videos for your prep time", "Study material to learn and solve", "AI tools to revise and boost", "Time-bound mocks"];
  var D = ["Tell us your class and when your board exam is. That is all we ask to begin.", "Every day gets a short list of tasks that fit the hours you have.", "See which chapters carry the most marks and what to study first.", "Long on time? Pick a playlist. Short on time? Pick a one shot.", "Notes, mind maps, PYQs, sample papers, quizzes and mocks for every chapter.", "Quiz yourself, flip flashcards and summarise what you just studied.", "Finish with a timed paper built from past board questions."];
  var num = $("#mnum"), bar = $("#mbar"), lab = $("#mlab"), boost = $("#boost"), lede = $("#lede"), bign = $("#bign"), stt = $("#stt"), std = $("#std");
  var units = pn.map(function (p) { var u = []; Array.prototype.forEach.call(p.children, function (c) { if (c.matches(".an,.six,.vg,.fi,.chips,.fl2,.mk")) u.push.apply(u, c.children); else u.push(c); }); u.forEach(function (e, j) { e.setAttribute("data-u", ""); e.style.setProperty("--k", j); }); return u; });
  function setScore(t) { var from = shown, t0 = performance.now(), d = CH.reduced ? 1 : 1100; shown = t; bar.style.width = t + "%"; (function f(x) { var p = Math.min(1, (x - t0) / d); num.textContent = Math.round(from + (t - from) * p); if (p < 1) requestAnimationFrame(f); })(t0); }
  function go(i) {
    cur = i;
    tk.forEach(function (s, k) { s.classList.toggle("on", k === i); s.classList.toggle("past", k < i); s.setAttribute("aria-current", k === i ? "step" : "false"); });
    pn.forEach(function (p, k) { p.classList.toggle("on", k === i); });
    bign.textContent = i + 1; stt.textContent = T[i]; std.textContent = D[i]; lede.classList.remove("sw"); void lede.offsetWidth; lede.classList.add("sw");
    setScore(SC[i]); lab.textContent = LB[i]; boost.classList.toggle("s", i >= 5);
  }
  var o = pinTrack("t-how", tk.length, function (p, i, t) {
    if (MOB) return;
    if (i !== cur) go(i);
    { var u = units[i], k = u.length; u.forEach(function (e, j) { e.classList.toggle("v", t >= (j / k) * .7 + .04); }); }
  });
  tk.forEach(function (s, i) { s.addEventListener("click", function () { toP(o, (i + .5) / tk.length); }); });
  go(0);
  pn.forEach(function (p, i) { if (!p.querySelector(".mstep")) p.insertAdjacentHTML("afterbegin", '<div class="mstep"><span class="mnum">' + (i + 1) + '</span><div><small>Step ' + (i + 1) + ' of ' + pn.length + '</small><h4>' + esc(T[i]) + '</h4><p>' + esc(D[i]) + '</p></div></div>'); });
  if (window.IntersectionObserver) { var sio = new IntersectionObserver(function (en) { en.forEach(function (x) { if (MOB && x.isIntersecting) { var i = pn.indexOf(x.target); if (i !== cur) go(i); } }); }, { rootMargin: "-30% 0px -50% 0px" }); pn.forEach(function (p) { sio.observe(p); }); }
}

/* 4. features: page-flip deck, one card per slice of scroll */
function deck() {
  var d = $("#deck"), cs = $$(".fcard", d), dots = $("#dots"), cur = -1, dc = $("#dcount"), names = cs.map(function (c) { return $("h3", c).textContent; }), n = cs.length;
  var o = pinTrack("t-feat", n, function (p, i, t) { if (MOB) return; if (i !== cur) set(i); });
  cs.forEach(function (c, i) { var e = document.createElement("i"); e.tabIndex = 0; e.setAttribute("aria-label", "Tool " + (i + 1) + ": " + names[i]); e.onclick = function () { goTo(i); }; e.onkeydown = function (ev) { if (ev.key === "Enter") e.onclick(); }; dots.appendChild(e); });
  function set(i) { cur = i; cs.forEach(function (c, k) { var r = k - cur, revealed = c.dataset.mobRevealed === "1"; c.className = "fcard " + (r < 0 ? "past" : r === 0 ? "cur" : r === 1 ? "nxt" : r === 2 ? "far" : "gone"); if (revealed) c.classList.add("mob-reveal"); c.style.zIndex = r < 0 ? 100 : 50 - r; }); $$("i", dots).forEach(function (e, k) { e.classList.toggle("on", k === cur); }); dc.innerHTML = "<b>" + String(i + 1).padStart(2, "0") + "</b> / " + String(n).padStart(2, "0") + " <span>" + esc(names[i]) + "</span>"; }
  function goTo(i) { i = Math.max(0, Math.min(n - 1, i)); set(i); if (MOB) { d.scrollTo({ left: Math.max(0, cs[i].offsetLeft - 16), behavior: CH.reduced ? "auto" : "smooth" }); return; } toP(o, (i + .5) / n); }
  var draf = 0; d.addEventListener("scroll", function () { if (!MOB || draf) return; draf = requestAnimationFrame(function () { draf = 0; var st = cs[1].offsetLeft - cs[0].offsetLeft, k = Math.max(0, Math.min(n - 1, Math.round(d.scrollLeft / st))); if (k !== cur) set(k); }); }, { passive: true });
  function step(dir) { goTo(Math.max(0, Math.min(n - 1, cur + dir))); }
  hint(d, "Scroll down to flip through the stack");
  CH.act.deck = function (el) { step(+el.dataset.d); };
  d.tabIndex = 0; d.setAttribute("aria-label", "Features. Scroll down, or use the left and right arrow keys."); d.addEventListener("keydown", function (e) { if (e.key === "ArrowRight") { e.preventDefault(); step(1); } if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); } });
  set(0);
}

/* 5. graph (drawn by scrolling), study material slides (one per slice of scroll), chat */
function graph() {
  var g = $("#gr"), ln = $(".ln", g), ar = $(".ar", g), L = ln.getTotalLength(), svg = $("svg", g);
  var gps = $$(".gp", g), gls = $$(".gl", g), gxs = $$(".gx span", g), gd = $("#gday"), gsc = $("#gscore"), gt = $("#gtools");
  ln.style.strokeDasharray = L; ln.style.strokeDashoffset = L; ln.style.animation = "none";
  function lenAt(x) { var lo = 0, hi = L; for (var k = 0; k < 22; k++) { var m = (lo + hi) / 2; if (ln.getPointAtLength(m).x < x) lo = m; else hi = m; } return lo / L; }
  var fr = gps.map(function (e) { return lenAt(+$("circle", e).getAttribute("cx")); });
  var head = document.createElementNS("http://www.w3.org/2000/svg", "circle"); head.setAttribute("r", "9"); head.setAttribute("class", "head"); svg.appendChild(head);
  pinTrack("t-grow", 1, function (p) {
    var q = Math.min(1, p / .9), pt = ln.getPointAtLength(q * L);
    ln.style.strokeDashoffset = L * (1 - q); ar.style.opacity = q; head.setAttribute("cx", pt.x); head.setAttribute("cy", pt.y); head.style.opacity = q > .995 ? 0 : 1;
    gps.forEach(function (e, k) { e.classList.toggle("on", q >= fr[k] - .002); }); gls.forEach(function (e, k) { e.classList.toggle("on", q >= fr[k] - .002); });
    gxs.forEach(function (e, k) { e.classList.toggle("on", q >= k / (gxs.length - 1) - .001); });
    gd.textContent = q >= .995 ? "Exam day" : "Day " + Math.round(1 + 19 * q); gsc.textContent = Math.round(8 + 90 * (250 - pt.y) / 220);
    gt.textContent = Math.min(5, fr.filter(function (f, k) { return k < 5 && q >= f - .002; }).length) + " / 5";
  }, "#gr");
}
function show() {
  var sl = $$("#show .slide"), li = $$("#msteps li"), cur = -1;
  var box = $("#show");
  function setS(i) { if (i === cur) return; cur = i; arm(); var ol = $("#msteps"), cl = li[i]; if (MOB && ol && cl) ol.scrollTo({ left: Math.max(0, cl.offsetLeft - ol.offsetLeft - 10), behavior: "smooth" }); sl.forEach(function (s, k) { s.classList.toggle("on", k === i); }); li.forEach(function (l, k) { l.classList.toggle("on", k === i); l.classList.toggle("done", k < i); }); }
  var o = pinTrack("t-mat", sl.length, function (p, i, t) { if (MOB) return; setS(i); });
  hint(box, "Scroll down to flip through the stack");
  var inView = false, auto = false, timer = 0;
  function arm() { clearTimeout(timer); sl.forEach(function (s) { var b = $(".sbar", s); if (b) b.classList.remove("run"); }); if (!MOB || !auto || !inView || cur < 0) return; var b = $(".sbar", sl[cur]); if (!b) return; void b.offsetWidth; b.classList.add("run"); timer = setTimeout(function () { setS((cur + 1) % sl.length); }, 6000); }
  visible(box, function (v) { inView = v; arm(); });
  li.forEach(function (l, i) { l.tabIndex = 0; l.onclick = function () { if (MOB) { var y = sl[i].getBoundingClientRect().top + scrollY - 160; scrollTo({ top: y, behavior: CH.reduced ? "auto" : "smooth" }); return; } setS(i); toP(o, (i + .5) / sl.length); }; l.onkeydown = function (e) { if (e.key === "Enter") l.onclick(); }; });
  var DD = ["Chapter-wise revision notes, free and paid.", "Latest-pattern papers with marking schemes.", "Board papers, year-wise and chapter-wise.", "Important questions turned into quick quizzes.", "Timed mocks built from past board questions."];
  sl.forEach(function (s, i) {
    if (!s.querySelector(".mstep")) s.insertAdjacentHTML("afterbegin", '<div class="mstep"><span class="mnum">' + (i + 1) + '</span><div><small>Part ' + (i + 1) + ' of ' + sl.length + '</small><h4>' + esc(li[i] ? li[i].textContent.trim() : "") + '</h4><p>' + esc(DD[i] || "") + '</p></div></div>');
    var k = 0; Array.prototype.forEach.call(s.children, function (c) { if (c.matches("h3,.mstep,.sbar")) return; c.style.setProperty("--k", k++); });
  });
  if (window.IntersectionObserver) { var rio = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("in"); rio.unobserve(x.target); } }); }, { threshold: .35, rootMargin: "0px 0px -10% 0px" }); sl.forEach(function (s) { s.classList.add("rv"); rio.observe(s); }); }
  sl[0].classList.add("on"); li[0].classList.add("on");
  if (window.IntersectionObserver) { var mio = new IntersectionObserver(function (en) { en.forEach(function (x) { if (MOB && x.isIntersecting) setS(sl.indexOf(x.target)); }); }, { rootMargin: "-32% 0px -50% 0px" }); sl.forEach(function (s) { mio.observe(s); }); }
}
function chat() {
  var bs = $$("#chat .b"), tm;
  function play() { bs.forEach(function (b) { b.classList.remove("s"); }); bs.forEach(function (b, k) { setTimeout(function () { b.classList.add("s"); }, 600 + k * 900); }); }
  visible($("#chat"), function (v) { clearInterval(tm); if (v) { play(); if (!CH.reduced) tm = setInterval(play, 600 + bs.length * 900 + 3500); } });
}
function reveal() {
  if (!window.IntersectionObserver) return;
  var els = $$("#t-how .howtop, #t-how .lede, #t-how .pn, #t-feat .sh, #t-feat .deck, #t-feat .dcount, #t-feat .deckbar, .growhead, #gr, #telegram .tgw > *, .endc");
  var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }); }, { threshold: .08, rootMargin: "0px 0px -6% 0px" });
  els.forEach(function (e) { e.classList.add("rv"); io.observe(e); });
  requestAnimationFrame(function () { document.documentElement.classList.add("rvon"); });
}
CH.landingInit = function () { MQ.addEventListener ? MQ.addEventListener("change", applyMob) : MQ.addListener(applyMob); document.documentElement.classList.toggle("mob", MOB); glyphs(); gauge(); sim(); deck(); graph(); show(); chat(); pinsStart(); reveal();
  var hdr = $$("#topbar nav a"); addEventListener("scroll", CH.debounce(function () { if (CH.mode !== "site") return; var cur = "hero"; ["hero", "features", "material", "telegram"].forEach(function (id) { var e = document.getElementById(id); if (e && e.getBoundingClientRect().top < 140) cur = id; }); hdr.forEach(function (a) { a.classList.toggle("on", a.dataset.scroll === cur); }); }, 60), { passive: true }); };
CH.landingData = function () {
  var m = $("#n-mat"), s = $("#n-sub"), t = $("#n-tool"), C = window.CFG || {}, MATT = ["Circular", "Date sheet", "Syllabus", "Announcement", "CBSE sample paper", "CBSE question bank", "Marking scheme", "Document"];
  function rest(path) { if (!C.SUPABASE_URL) return Promise.resolve(null); return fetch(C.SUPABASE_URL + "/rest/v1/" + path, { headers: { apikey: C.SUPABASE_ANON_KEY } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  $$("[data-tg]").forEach(function (a) { a.href = (CH.st("telegram_url", "") || "https://t.me/YOUR_BOT_USERNAME"); });
  Promise.all([rest("pdfs?select=type&hidden=eq.false&limit=1000"), rest("settings?select=key,value")]).then(function (r) {
    var pdfs = r[0], set = r[1];
    if (set) set.forEach(function (x) { CH.set[x.key] = x.value; });
    $$("[data-tg]").forEach(function (a) { a.href = (CH.st("telegram_url", "") || "https://t.me/YOUR_BOT_USERNAME"); });
    var so = [["youtube_url", "YouTube"], ["instagram_url", "Instagram"], ["whatsapp_url", "WhatsApp"], ["telegram_url", "Telegram"]].filter(function (x) { return CH.st(x[0], ""); });
    $("#socials").innerHTML = so.map(function (x) { return '<a target="_blank" rel="noopener" style="color:var(--mut);font-weight:600" href="' + esc(CH.st(x[0], "")) + '">' + x[1] + "</a>"; }).join("");
    var em = CH.st("contact_email", ""); $("#femail").innerHTML = em ? '<a href="mailto:' + esc(em) + '">' + esc(em) + "</a>" : "";
    var nums = $(".nums"); if (!pdfs) { nums.style.display = "none"; return; }
    var n = pdfs.filter(function (p) { return MATT.indexOf(p.type) < 0; }).length;
    visible(nums, function (v) { if (v) { countTo(m, n); countTo(s, 5); countTo(t, 8); } }, true);
  });
};

})();

CH.boot();

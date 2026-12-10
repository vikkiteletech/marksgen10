/* OnlyBoards home: Topper Kit section behaviour.
   Self-contained (does not touch home.js). Handles: floating symbols, reveal on scroll, count-up numbers,
   hub-to-card connector wires (desktop), the filling spine (phones), card tilt (mouse only),
   pausing every animation while the section is off screen, and live prices from Supabase.
   Before prices load (or if bundles are still "soon") it shows the teaser, never an invented price. */
(function () {
"use strict";
var sec = document.getElementById("bundles"); if (!sec) return;
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
var reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
var DESK = matchMedia("(min-width:981px)"), PHONE = matchMedia("(max-width:680px)"), FINE = matchMedia("(hover:hover) and (pointer:fine)");
var stage = $("#hbStage"), grid = $("#hbGrid"), svg = $("#hbWires"), hub = $(".hb-hub"), cards = $$(".hb-c", sec), spine = $(".hb-spine", sec);
var live = false;

/* ---------- floating symbols (fewer on phones) ---------- */
var G = ["\u03C0", "\u269B", "\u2691", "\u2211", "H\u2082O", "\u2605", "\u221A", "1947", "\u03BB", "\u2260", "DNA", "\u00A7"];
function floaters() {
  var box = $("#hbFl"); if (!box) return;
  var n = PHONE.matches ? 7 : DESK.matches ? 18 : 12, h = "";
  for (var i = 0; i < n; i++) h += '<span style="left:' + ((i * 53 + 7) % 96) + "%;--d:" + ((i % 7) * 1.3) + "s;--t:" + (9 + (i * 5) % 9) + "s;--s:" + (14 + ((i * 37 + 11) % 24)) + 'px">' + G[i % G.length] + "</span>";
  box.innerHTML = h;
}

/* ---------- numbers ---------- */
function tween(el, to, pre, ms) {
  if (reduced || !to) { el.textContent = pre + to; return; }
  var t0 = performance.now(); (function f(t) { var p = Math.min(1, (t - t0) / ms); el.textContent = pre + Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0);
}
function countStats() { $$("[data-hbn]", sec).forEach(function (el) { tween(el, +el.dataset.hbn || 0, "", 1300); }); }

/* ---------- reveal on scroll ---------- */
function reveal() {
  var els = $$(".hb-rv", sec).concat($("#hbVs") ? [$("#hbVs")] : []);
  if (!("IntersectionObserver" in window)) { els.forEach(function (e) { e.classList.add("hb-in"); }); countStats(); return; }
  var io = new IntersectionObserver(function (en) {
    en.forEach(function (x) {
      if (!x.isIntersecting) return;
      x.target.classList.add("hb-in"); io.unobserve(x.target);
      if (x.target === stage) countStats();
    });
  }, { threshold: .14, rootMargin: "0px 0px -5% 0px" });
  els.forEach(function (e) { io.observe(e); });
}

/* ---------- run animations only while the section is on screen ---------- */
function liveWatch() {
  if (!("IntersectionObserver" in window)) { sec.classList.add("hb-live"); live = true; return; }
  new IntersectionObserver(function (en) {
    live = en[0].isIntersecting; sec.classList.toggle("hb-live", live);
    if (svg && svg.pauseAnimations) { live && !reduced ? svg.unpauseAnimations() : svg.pauseAnimations(); }
    if (live) onScroll();
  }, { rootMargin: "120px 0px 120px 0px" }).observe(sec);
}

/* ---------- desktop: connector wires from the hub to each pillar card ---------- */
function wires() {
  if (!svg || !stage) return;
  if (!DESK.matches) { svg.innerHTML = ""; return; }
  var sr = stage.getBoundingClientRect(), hr = $(".hb-core", hub).getBoundingClientRect();
  var hx = hr.left + hr.width / 2 - sr.left, hy = hr.top + hr.height / 2 - sr.top, out = "";
  svg.setAttribute("viewBox", "0 0 " + sr.width + " " + sr.height);
  cards.forEach(function (c, i) {
    var r = c.getBoundingClientRect(), left = r.left + r.width / 2 < sr.left + sr.width / 2;
    var px = (left ? r.right : r.left) - sr.left, py = r.top + r.height / 2 - sr.top, dx = px - hx;
    var col = getComputedStyle(c).getPropertyValue("--c").trim() || "#fff";
    var d = "M" + hx.toFixed(1) + " " + hy.toFixed(1) + " C" + (hx + dx * .55).toFixed(1) + " " + hy.toFixed(1) + " " + (px - dx * .4).toFixed(1) + " " + py.toFixed(1) + " " + px.toFixed(1) + " " + py.toFixed(1);
    out += '<g style="--wc:' + col + ';--i:' + i + '" data-i="' + i + '"><path id="hbp' + i + '" class="hb-w" pathLength="1" d="' + d + '"/><path class="hb-wf" d="' + d + '"/>' +
      (reduced ? "" : '<circle class="hb-dot" r="4.5"><animateMotion dur="' + (3 + i * .35).toFixed(2) + 's" begin="' + (i * .7) + 's" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines=".4 0 .2 1"><mpath href="#hbp' + i + '"/></animateMotion></circle>') + "</g>";
  });
  svg.innerHTML = out;
  if (svg.pauseAnimations && !live) svg.pauseAnimations();
  cards.forEach(function (c, i) {
    c.onmouseenter = function () { var w = $('.hb-w', svg.children[i]); if (w) w.classList.add("hot"); };
    c.onmouseleave = function () { var w = $('.hb-w', svg.children[i]); if (w) w.classList.remove("hot"); };
  });
}

/* ---------- phones: the spine fills as you scroll past the pillars ---------- */
var raf = 0;
function onScroll() {
  if (raf || !live || !PHONE.matches || !spine || !hub || !grid) return;
  raf = requestAnimationFrame(function () {
    raf = 0;
    var sp = hub.offsetTop + hub.offsetHeight + 6;
    grid.style.setProperty("--sp", sp + "px");
    var r = spine.getBoundingClientRect(); if (r.height < 10) return;
    var p = Math.max(0, Math.min(1, (innerHeight * .72 - r.top) / r.height));
    spine.style.setProperty("--p", p.toFixed(3));
  });
}

/* ---------- mouse tilt and glow (not on touch screens) ---------- */
function tilt() {
  if (reduced) return;
  var pend = null, last = null;
  function apply() {
    var e = pend; pend = null; if (!e || !FINE.matches) return;
    var c = e.target.closest && e.target.closest(".hb-c,.hb-sj"); if (!c || !sec.contains(c)) return;
    var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5, k = c.classList.contains("hb-sj") ? 1 : .7;
    c.style.setProperty("--rx", (-y * 7 * k).toFixed(2) + "deg"); c.style.setProperty("--ry", (x * 9 * k).toFixed(2) + "deg");
    c.style.setProperty("--mx", (x * 100 + 50).toFixed(0) + "%"); c.style.setProperty("--my", (y * 100 + 50).toFixed(0) + "%");
    last = c;
  }
  sec.addEventListener("mousemove", function (e) { if (!FINE.matches) return; pend = e; requestAnimationFrame(apply); }, { passive: true });
  sec.addEventListener("mouseout", function (e) {
    var c = e.target.closest && e.target.closest(".hb-c,.hb-sj");
    if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); }
  });
}

/* ---------- live prices. Teaser stays unless bundles are live. ---------- */
var rs = function (n) { return "\u20B9" + n; };
function rest(path) {
  var C = window.CFG; if (!C || !C.SUPABASE_URL) return Promise.resolve(null);
  return fetch(C.SUPABASE_URL + "/rest/v1/" + path, { headers: { apikey: C.SUPABASE_ANON_KEY } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
}
function prices() {
  Promise.all([rest("settings?select=value&key=eq.bundles_mode"), rest("bundles?select=subject,price")]).then(function (r) {
    var mode = r[0] && r[0][0] ? String(r[0][0].value) : "soon";
    if (mode === "hidden") { sec.hidden = true; return; }
    var P = {}; (r[1] || []).forEach(function (x) { P[x.subject] = +x.price || 0; });
    if (mode !== "live" || !P.All) return;
    sec.dataset.hb = "live";
    var st = $("#hb-state"); if (st) st.textContent = "New for Class 10 \u00B7 live now";
    $$("[data-hb-price]", sec).forEach(function (el) { el.hidden = false; tween(el, P[el.dataset.hbPrice] || P.All, "\u20B9", 1100); });
    $$(".hb-price .t", sec).forEach(function (el) { el.hidden = false; });
    $$(".hb-sj", sec).forEach(function (a) {
      var p = P[a.dataset.s], pill = $("[data-hb-sp]", a), go = $(".hb-go", a);
      if (pill) pill.textContent = p > 0 ? "From " + rs(p) : "Explore";
      if (go) go.firstChild.textContent = "Open bundle ";
    });
    var sum = (P.Mathematics || 0) + (P.Science || 0) + (P["Social Science"] || 0), sv = sum > P.All ? sum - P.All : 0;
    var s = $("[data-hb-strike]", sec), note = $("[data-hb-note]", sec);
    if (s && sv) { s.textContent = rs(sum); s.hidden = false; }
    if (note) note.textContent = "all three subjects, once. No subscription." + (sv ? " Save " + rs(sv) + "." : "");
    var m = $("#hbMain span", sec); if (m) m.textContent = m.dataset.live;
    var t = $(".hb-tease", sec); if (t) t.lastChild.textContent = "Pay with UPI. Everything unlocks once your payment is approved.";
  });
}

/* ---------- boot ---------- */
function layout() { floaters(); wires(); onScroll(); }
var deb = (window.CH && CH.debounce) ? CH.debounce : function (f, ms) { var t; return function () { clearTimeout(t); t = setTimeout(f, ms || 200); }; };
floaters(); reveal(); liveWatch(); tilt(); prices();
addEventListener("scroll", onScroll, { passive: true });
addEventListener("resize", deb(layout, 150));
[DESK, PHONE].forEach(function (m) { m.addEventListener ? m.addEventListener("change", layout) : m.addListener(layout); });
if (window.ResizeObserver && stage) new ResizeObserver(deb(wires, 120)).observe(stage);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { wires(); onScroll(); });
addEventListener("load", function () { wires(); onScroll(); });
wires();
})();

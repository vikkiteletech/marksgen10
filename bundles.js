/* OnlyBoards Bundles v2. Sidebar group (All bundles, Maths, Science, SST), "Coming soon" for students until the admin sets it live,
   paid UPI unlock per file, per subject or for the complete bundle, bundle files, and the AI answer checker under each answer template.
   Admin: Admin panel > Bundles. Database: supabase/18_bundles.sql and 19_bundles_pricing.sql. */
(function () {
"use strict";
const { sb, $, $$, esc, V, AF, A, I, tt, st, pgh, D, money, date, modal, closeModal } = CH;
const CAT = window.BCAT, BK = "bundles";
const BN = CH.BUN = { bundles: {}, items: [], pays: [], at: 0, err: "" };
const mode = () => st("bundles_mode", "soon");
const isAdm = () => !!(D.prof && D.prof.is_admin);
const open = () => isAdm() || mode() === "live";
const short = s => CAT.SHORT[s] || s;
const fmtKb = k => !k ? "" : k > 1024 ? (k / 1024).toFixed(1) + " MB" : k + " KB";
const nl = t => esc(t).replace(/\n/g, "<br>");
const rs = n => "\u20B9" + n;
const chName = id => { const c = id && CH.chap(id); return c ? c.name : ""; };
const subjCh = s => D.ch.filter(c => c.subject === s).sort((a, b) => a.pos - b.pos);

/* look of each subject */
const TH = {
  Mathematics: { c: "math", tag: "Formulas, proofs and speed", g: ["\u03C0", "\u2211", "\u221A", "\u222B", "\u2260", "\u221E", "\u0394", "\u03B8", "x\u00B2", "\u2220"], big: "\u03C0" },
  Science: { c: "sci", tag: "Reactions, diagrams and numericals", g: ["\u269B", "H\u2082O", "E=mc\u00B2", "\u03BB", "\u03A9", "DNA", "\u0394", "pH", "CO\u2082", "\u2300"], big: "\u269B" },
  "Social Science": { c: "sst", tag: "Dates, maps and keywords", g: ["\u2691", "1857", "\u00A7", "\u2116", "1947", "\u2605", "\u265C", "\u2630", "1919", "\u2641"], big: "\u2691" }
};
const GALL = ["\u03C0", "\u269B", "\u2691", "\u2211", "H\u2082O", "\u2605", "\u221A", "1947", "\u03BB", "\u2260", "DNA", "\u00A7"];
const SIC = { short_notes: "pen", topper_notes: "pen", formula_sheet: "sum", theorems: "cap", diagram_sheet: "img", reactions: "bulb", dates_terms: "calendar", mapwork: "map", unskippable: "star", top_questions: "quiz", top_competency: "cards", sample_papers: "file", pyq: "calendar", common_mistakes: "bulb", approach: "chart", mocks: "clock" };
const secIc = x => x.tpl ? "spark" : SIC[x.k] || "file";

/* ---------- data ---------- */
async function loadB(force) {
  if (!force && BN.at && Date.now() - BN.at < 20000) return;
  const q = [sb.from("bundles").select("*"), sb.from("bundle_items").select("*").order("pos").order("id")];
  if (D.user) q.push(sb.from("bundle_payments").select(isAdm() ? "*,profiles(username),bundle_items(title)" : "*").order("created_at", { ascending: false }).limit(300));
  const r = await Promise.all(q);
  BN.err = r[0].error || r[1].error ? "Bundles are not set up yet. Run supabase/18_bundles.sql and 19_bundles_pricing.sql in Supabase." : "";
  BN.bundles = {}; (r[0].data || []).forEach(x => BN.bundles[x.subject] = x);
  BN.items = r[1].data || [];
  BN.pays = r[2] && !r[2].error ? (r[2].data || []) : [];
  BN.at = Date.now();
}
const itemsOf = (s, k) => BN.items.filter(x => x.subject === s && (!k || x.section === k));
const myPays = s => BN.pays.filter(x => x.subject === s && (!D.user || x.user_id === D.user.id));
const subPrice = s => +((BN.bundles[s] || {}).price) || 0;
const allPrice = () => subPrice("All");
/* "approved" | "pending" | "rejected" | "" for one purchase target (item id, or the subject / complete bundle) */
const stat = (subject, itemId) => { const l = myPays(subject).filter(x => itemId ? x.item_id == itemId : !x.item_id); return l.some(x => x.status === "approved") ? "approved" : l.some(x => x.status === "pending") ? "pending" : l.length ? "rejected" : ""; };
const hasAll = () => isAdm() || (mode() === "live" && stat("All") === "approved");
const hasAccess = s => isAdm() || (mode() === "live" && (stat("All") === "approved" || stat(s) === "approved"));
const itemOpen = it => !!D.user && (isAdm() || (mode() === "live" && (it.price == 0 || it.preview || hasAccess(it.subject) || stat(it.subject, it.id) === "approved")));

/* ---------- little builders ---------- */
const floaters = (g, n) => `<div class="bn-fl" aria-hidden="true">${Array.from({ length: n || 14 }, (_, i) => `<span style="left:${(i * 53 + 7) % 96}%;--d:${(i % 7) * 1.3}s;--t:${9 + (i * 5) % 9}s;--s:${14 + ((i * 37 + 11) % 26)}px">${g[i % g.length]}</span>`).join("")}</div>`;
const mesh = () => `<div class="bn-mesh" aria-hidden="true"><i></i><i></i><i></i><i></i></div>`;
/* a buy button, or the state of that purchase */
function cta(target, subject, itemId, price, label, cls) {
  const s = stat(subject, itemId);
  if (s === "approved") return `<span class="bn-done">${I("check", 15)} Unlocked</span>`;
  if (s === "pending") return `<span class="bn-pend">${I("clock", 15)} Awaiting approval</span>`;
  if (!(price > 0)) return "";
  return `<button class="btn ${cls || ""} bn-buy" data-act="bnbuy" data-a="${esc(target)}">${esc(label)}${s === "rejected" ? " (pay again)" : ""}</button>`;
}
const ctaAll = (label, cls) => hasAll() ? `<span class="bn-done">${I("check", 15)} ${isAdm() ? "Admin: all open" : "Everything unlocked"}</span>` : cta("all", "All", 0, allPrice(), label || "Get the complete bundle " + rs(allPrice()), cls);
const ctaSub = (s, label, cls) => hasAccess(s) ? `<span class="bn-done">${I("check", 15)} ${isAdm() ? "Admin: all open" : "Unlocked"}</span>` : cta("s:" + s, s, 0, subPrice(s), label || "Unlock " + short(s) + " " + rs(subPrice(s)), cls);

/* effects after a page is drawn: reveal on scroll and count-up numbers */
function fx(root) {
  if (!root) return;
  const els = $$(".bn-rv", root);
  if (typeof IntersectionObserver === "undefined") els.forEach(e => e.classList.add("bn-in"));
  else { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("bn-in"); io.unobserve(e.target) } }), { threshold: .12 }); els.forEach(e => io.observe(e)); }
  $$("[data-n]", root).forEach(el => CH.tween && CH.tween(el, +el.dataset.n || 0, 1300));
}
document.addEventListener("mousemove", e => {
  const c = e.target && e.target.closest ? e.target.closest(".bn-tilt") : null; if (!c) return;
  const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
  c.style.setProperty("--rx", (-y * 7).toFixed(2) + "deg"); c.style.setProperty("--ry", (x * 9).toFixed(2) + "deg"); c.style.setProperty("--mx", (x * 100 + 50).toFixed(0) + "%"); c.style.setProperty("--my", (y * 100 + 50).toFixed(0) + "%");
});
document.addEventListener("mouseout", e => { const c = e.target && e.target.closest ? e.target.closest(".bn-tilt") : null; if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); } });

/* ---------- sidebar hooks ---------- */
const prevAfter = CH.afterGo;
CH.afterGo = function () {
  const h = decodeURIComponent(location.hash.slice(2)), m = h.match(/^bundles\/([^~]+)/);
  $$('.si[data-r^="bundles/"]').forEach(a => a.classList.toggle("on", !!m && a.dataset.r === "bundles/" + m[1]));
  $$('.si[data-r="bundles"]').forEach(a => a.classList.toggle("on", h === "bundles"));
  return prevAfter && prevAfter.apply(this, arguments);
};

/* ---------- coming soon (what students see until the admin goes live) ---------- */
function soon() {
  const cards = CAT.SUBJECTS.map((s, i) => `<div class="bn-mys" style="--i:${i}"><span class="bn-mys-ic">${I("lock", 22)}</span><h3>${esc(short(s))}</h3><div class="bn-bar"><i></i></div><div class="bn-bar s2"><i></i></div><small>Revealing soon</small></div>`).join("");
  return `<div class="pg"><section class="bn-hero">${mesh()}${floaters(GALL, 16)}
  <span class="tag p">Coming soon</span><h1>Bundles are coming</h1><p class="bn-lead">Something big is on its way for your boards. We are putting the finishing touches on it. The surprises are worth the wait.</p>
  <div class="bn-mysg">${cards}</div>
  <div class="row gap bn-cta">${D.user ? `<button class="btn" data-act="subscribe">${I("bell", 16)}Tell me when it opens</button>` : `<button class="btn" data-act="gsignup">Sign up free to get notified</button>`}<a class="btn sec" href="#/pdfs">Explore free material</a></div></section></div>`;
}
const adminBar = () => !isAdm() ? "" : `<div class="bn-adm">${I("shield", 16)}<span><b>Admin view.</b> Students currently see: <b>${mode() === "live" ? "the live bundles" : mode() === "hidden" ? "nothing (menu item hidden)" : "the Coming soon page"}</b>. Change it in Admin panel, Bundles.</span><a class="btn sec sm" href="#/admin">Open settings</a></div>`;

/* ---------- views ---------- */
V.bundles = () => open() ? `<div class="pg bn" id="bnv"><p class="mut">Loading...</p></div>` : soon();
AF.bundles = async a => {
  if (!open()) return;
  if (!$("#bnv")) return;
  await loadB(); if (!$("#bnv")) return;
  if (BN.err) { $("#bnv").innerHTML = `${adminBar()}<div class="card"><h3>Bundles are not set up</h3><p class="mut">${esc(BN.err)}</p></div>`; return; }
  const p = String(a || "").split("~"), s = p[0], k = p[1];
  const h = !CAT.SUBJECTS.includes(s) ? overview() : k ? section(s, k) : subject(s);
  $("#bnv").innerHTML = adminBar() + h;
  fx($("#bnv"));
  if (k && CAT.section(k) && CAT.section(k).tpl) toolInit(s, CAT.section(k));
};

/* the main page: hero, subjects, what is inside, AI checker, steps */
function overview() {
  const P = allPrice(), sum = CAT.SUBJECTS.reduce((a, s) => a + subPrice(s), 0), save = P > 0 && sum > P ? sum - P : 0, nF = BN.items.length;
  const feats = [["pen", "Topper handwritten notes", "Notes the way a board topper writes them", ""], ["sum", "1-2 page chapter notes", "Whole chapters on a page or two", ""], ["cards", "Formula, theorem and diagram sheets", "Every formula, proof and labelled diagram", ""], ["star", "Unskippable topics", "Weightage and priority for every subject", ""], ["file", "Sample papers, strict CBSE marking", "Solved the way CBSE marks, step by step", ""], ["calendar", "Previous year papers", "Practise on real board papers", ""], ["clock", "5 mocks per subject", "Full papers, exam-day style", ""], ["bulb", "Common mistakes and approach", "Where marks leak and how to think", ""], ["spark", "AI answer checker", "Snap your answer. Get marked by an AI examiner, with what to fix.", "wide"]];
  return `<section class="bn-mega">${mesh()}${floaters(GALL, 22)}<div class="bn-ring r1"></div><div class="bn-ring r2"></div>
    <div class="bn-mega-in"><span class="bn-pill">${I("spark", 14)} New for Class 10 CBSE boards</span>
    <h1 class="bn-mh">Score <span class="bn-grad">full marks.</span><br>Own the boards.</h1>
    <p class="bn-lead">Topper notes, formula sheets, sample papers with strict CBSE marking, mocks and an AI examiner that checks your handwritten answers. Maths, Science and SST in one bundle.</p>
    <div class="bn-priceline">${save ? `<s>${rs(sum)}</s>` : ""}<b class="bn-big">${P > 0 ? rs(P) : "Price soon"}</b><span>everything, all three subjects${save ? ` · save ${rs(save)}` : ""}</span></div>
    <div class="row gap bn-cta">${ctaAll("Get the complete bundle " + rs(P), "bn-gold")}<a class="btn sec bn-ghost" href="#/bundles/Mathematics">Explore subjects</a></div>
    <div class="bn-stats"><div><b data-n="${nF}">0</b><span>files</span></div><div><b data-n="3">0</b><span>subjects</span></div><div><b data-n="${CAT.SECTIONS.length}">0</b><span>sections</span></div><div><b data-n="5">0</b><span>AI answer checkers</span></div></div></div></section>
  <div class="bn-marq" aria-hidden="true"><div class="bn-marq-t">${[0, 1].map(() => CAT.SECTIONS.map(x => `<span>${esc(x.n.replace("Answer template: ", ""))}</span>`).join("")).join("")}</div></div>
  <div class="bn-sec-h bn-rv"><span class="bn-pill sm">Pick your subject</span><h2>Three bundles. One goal.</h2></div>
  <div class="bn-sjs">${CAT.SUBJECTS.map((s, i) => { const t = TH[s], n = itemsOf(s).length, nSec = CAT.sectionsFor(s).length, price = subPrice(s); return `<a class="bn-sj bn-th-${t.c} bn-tilt bn-rv" style="--i:${i}" href="#/bundles/${encodeURIComponent(s)}"><div class="bn-sj-bg"></div>${floaters(t.g, 8)}<div class="bn-sj-in"><span class="bn-sj-ic">${t.big}</span><h3>${esc(s)}</h3><p>${esc(t.tag)}</p><div class="bn-chips"><span><b data-n="${n}">0</b> files</span><span>${nSec} sections</span></div><div class="bn-sj-f"><span class="bn-sj-price">${hasAccess(s) ? "Unlocked" : price > 0 ? rs(price) : "Explore"}</span><span class="bn-go">Open ${I("arrow", 15)}</span></div></div></a>`; }).join("")}</div>
  <div class="bn-sec-h bn-rv"><span class="bn-pill sm">What is inside</span><h2>Everything a topper uses</h2></div>
  <div class="bn-bento">${feats.map((f, i) => `<div class="bn-bt bn-rv bn-tilt ${f[3]}" style="--i:${i}"><span class="bn-bt-ic">${I(f[0], 22)}</span><h3>${f[1]}</h3><p>${f[2]}</p></div>`).join("")}</div>
  <section class="bn-demo bn-rv"><div class="bn-demo-l"><span class="bn-pill sm">${I("spark", 13)} AI answer checker</span><h2>Write. Snap. Get marked like a board examiner.</h2>
    <ul><li>${I("check", 16)} Full-marks answer written in the exact template</li><li>${I("check", 16)} Step-wise marking, the CBSE way</li><li>${I("check", 16)} What to fix, and what not to miss</li></ul>
    <div class="row gap">${ctaAll("Unlock it " + rs(P), "bn-gold")}</div></div>
    <div class="bn-phone" aria-hidden="true"><div class="bn-ph-q"><i></i><i class="s2"></i></div><div class="bn-ph-photo"><span class="bn-scan"></span><i></i><i class="s2"></i><i class="s3"></i><i></i></div>
    <div class="bn-ph-res"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="18"/><circle cx="22" cy="22" r="18" class="f"/></svg><b>2.5<small>/3</small></b></div>
    <ul class="bn-ph-list"><li class="ok">Formula written</li><li class="ok">Substitution correct</li><li class="no">Unit missing</li></ul></div></section>
  <div class="bn-sec-h bn-rv"><span class="bn-pill sm">How it works</span><h2>Three steps to full marks</h2></div>
  <div class="bn-steps">${[["1", "Unlock", "Get a file, a subject or the complete bundle with UPI."], ["2", "Study", "Notes, formulas, papers and mocks, chapter by chapter."], ["3", "Check", "Photograph your answer. The AI shows exactly what to fix."]].map((x, i) => `<div class="bn-stp bn-rv" style="--i:${i}"><b>${x[0]}</b><h3>${x[1]}</h3><p>${x[2]}</p></div>`).join("")}</div>
  <section class="bn-final bn-rv">${mesh()}<h2>Ready for full marks?</h2><p>${P > 0 ? "The complete bundle is " + rs(P) + ", once. No subscription." : "The price will be announced soon."}</p><div class="row gap bn-cta">${ctaAll("Get the complete bundle " + rs(P), "bn-gold")}</div></section>`;
}

/* a subject: themed, animated hero and a grid of section tiles */
function subject(s) {
  const t = TH[s], secs = CAT.sectionsFor(s), tot = itemsOf(s).length, price = subPrice(s), P = allPrice();
  return `<div class="bn-th-${t.c}"><a class="mut" href="#/bundles">&larr; All bundles</a>
  <section class="bn-sh mt">${mesh()}${floaters(t.g, 18)}<div class="bn-sh-orb" aria-hidden="true"><span>${t.big}</span><i></i><i></i></div>
    <div class="bn-sh-in"><span class="bn-pill">${esc(t.tag)}</span><h1 class="bn-mh">${esc(s)} <span class="bn-grad">bundle</span></h1><p class="bn-lead">${esc((BN.bundles[s] || {}).blurb || "Everything you need to score full marks in " + short(s) + ".")}</p>
    <div class="bn-chips lg"><span><b data-n="${tot}">0</b> files</span><span><b data-n="${secs.length}">0</b> sections</span><span>${I("spark", 14)} AI answer checker</span></div>
    <div class="row gap bn-cta">${ctaSub(s, "Unlock " + short(s) + " " + rs(price), "bn-gold")}${hasAll() ? "" : (P > 0 ? cta("all", "All", 0, P, "Get everything " + rs(P), "bn-ghost sec") : "")}</div></div></section>
  <div class="bn-secgrid">${secs.map((x, i) => { const n = itemsOf(s, x.k).length, free = itemsOf(s, x.k).filter(q => q.price == 0).length; return `<a class="bn-st bn-rv bn-tilt${x.tpl ? " ai" : ""}" style="--i:${i % 6}" href="#/bundles/${encodeURIComponent(s)}~${x.k}"><span class="bn-st-n">${String(i + 1).padStart(2, "0")}</span><span class="bn-st-ic">${I(secIc(x), 22)}</span>${x.tpl ? `<span class="bn-ai">AI</span>` : ""}<h3>${esc(x.n.replace("Answer template: ", "Template: "))}</h3><p>${esc(x.d)}</p><div class="bn-st-f"><span>${n ? n + " file" + (n == 1 ? "" : "s") + (free ? " · " + free + " free" : "") : x.tpl ? "AI checker" : "Soon"}</span><span class="bn-go">${hasAccess(s) ? "Open" : "See"} ${I("arrow", 14)}</span></div></a>`; }).join("")}</div></div>`;
}

function fileRow(it) {
  const ok = itemOpen(it), paid = it.price > 0 && !it.preview;
  const right = ok ? `<button class="btn sec sm" data-act="bnopen" data-a="${it.id}">Open</button><button class="btn sm" data-act="bndl" data-a="${it.id}" aria-label="Download">${I("download", 15)}</button>`
    : !D.user ? `<button class="btn sec sm" data-act="glogin">Log in</button>` : paid ? cta("i:" + it.id, it.subject, it.id, it.price, "Buy " + rs(it.price), "sm") + `<span class="bn-lk">${I("lock", 15)}</span>` : `<span class="bn-lk">${I("lock", 15)}</span>`;
  return `<div class="bn-file${ok ? "" : " off"}"><span class="bn-fic">${I(/pdf/.test(it.mime || "") ? "file" : "img", 18)}</span><div class="grow"><b>${esc(it.title)}</b>${it.description ? `<small>${esc(it.description)}</small>` : ""}<small class="mut">${[it.pages ? it.pages + " pages" : "", fmtKb(it.size_kb)].filter(Boolean).join(" · ")}</small></div><span class="bn-pr ${paid ? "paid" : "free"}">${it.preview ? "Preview" : paid ? rs(it.price) : "Free"}</span><div class="row gap nw">${right}</div></div>`;
}
function section(s, k) {
  const x = CAT.section(k); if (!x || !x.s.includes(s)) return subject(s);
  const t = TH[s], its = itemsOf(s, k), groups = [];
  const none = its.filter(i => !i.chapter_id); if (none.length) groups.push(["", none]);
  subjCh(s).forEach(c => { const g = its.filter(i => i.chapter_id === c.id); if (g.length) groups.push([c.name, g]); });
  const acc = hasAccess(s);
  return `<div class="bn-th-${t.c}"><a class="mut" href="#/bundles/${encodeURIComponent(s)}">&larr; ${esc(s)} bundle</a>
  <header class="bn-sx mt">${mesh()}<span class="bn-sx-ic">${I(secIc(x), 30)}</span><div><h1>${esc(x.n)}</h1><p>${esc(x.d)}</p></div><div class="bn-sx-c">${acc ? "" : ctaSub(s, "Unlock all " + rs(subPrice(s)), "bn-gold")}</div></header>
  <div class="card scx bn-files">${groups.length ? groups.map(g => `${g[0] ? `<h4 class="bn-ch">${esc(g[0])}</h4>` : ""}${g[1].map(fileRow).join("")}`).join("") : `<p class="mut pad">${isAdm() ? "No files here yet. Upload them in Admin panel, Bundles, Upload." : "Files are being added. Check back soon."}</p>`}</div>
  ${x.tpl ? toolShell(s, x, acc) : ""}</div>`;
}

/* ---------- paying ---------- */
function target(t) {
  if (t === "all") return { subject: "All", title: "Complete bundle", price: allPrice(), note: "Maths, Science and SST: every file and the AI answer checker." };
  if (t.indexOf("s:") === 0) { const s = t.slice(2); return { subject: s, title: s + " bundle", price: subPrice(s), note: "Every file in " + s + " and its AI answer checkers." }; }
  const it = BN.items.find(x => x.id == t.slice(2)); return it ? { subject: it.subject, item: it, title: it.title, price: it.price, note: "This file only. Buy the subject bundle to get everything." } : null;
}
A.bnbuy = t => {
  if (!D.user) return CH.guestGate ? CH.guestGate("buy") : tt("Log in to buy");
  const x = target(t); if (!x || !(x.price > 0)) return tt("This is not for sale yet");
  modal(`<div class="bn-pay"><span class="tag p">Pay with UPI</span><h2>${esc(x.title)}</h2><div class="bn-amt">${rs(x.price)}</div><p class="mut">${esc(x.note)}</p>
  <div class="row gap top">${st("qr_url", "") ? (window.XL ? XL.qr(st("qr_url", ""), st("xmas_lights", "auto")) : `<img class="qr" src="${esc(st("qr_url", ""))}" alt="UPI QR" width="170" height="170">`) : `<p class="mut">The admin has not added a QR yet.</p>`}<div class="grow"><p class="mut">Scan the QR${st("upi_id", "") ? ` or pay <b>${rs(x.price)}</b> to <b>${esc(st("upi_id", ""))}</b>` : ""}, then enter the transaction ID.</p><div class="fg"><input class="in" id="bntxn" placeholder="UPI transaction ID"></div><button class="btn" data-act="bnpay" data-a="${esc(t)}">I have paid</button></div></div></div>`);
};
A.bnpay = async (t, el) => {
  const x = target(t), v = ($("#bntxn") || {}).value || ""; if (!x) return;
  if (v.trim().length < 6) return tt("Enter the transaction ID from your UPI app");
  el.disabled = true;
  const row = { user_id: D.user.id, subject: x.subject, txn_id: v.trim() }; if (x.item) row.item_id = x.item.id;
  const r = await sb.from("bundle_payments").insert(row);
  el.disabled = false;
  if (r.error) return tt(/duplicate|unique/i.test(r.error.message) ? "You already have a payment for this" : /price|free/i.test(r.error.message) ? "This is not for sale yet" : "Could not send. Try again");
  closeModal(); await loadB(true); CH.go(); tt("Sent. The admin will approve it soon");
};

/* ---------- files ---------- */
async function signed(id, dl) {
  const it = BN.items.find(x => x.id == id); if (!it) return null;
  const r = await sb.storage.from(BK).createSignedUrl(it.file_path, 300, dl ? { download: true } : undefined);
  if (r.error || !r.data) { tt("Locked until your payment is approved"); return null; }
  return r.data.signedUrl;
}
const go2 = u => { const a = document.createElement("a"); a.href = u; a.target = "_blank"; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); };
A.bnopen = async id => { const u = await signed(id, false); if (u) go2(u); };
A.bndl = async id => { const u = await signed(id, true); if (u) { go2(u); tt("Download started"); } };

/* ---------- AI answer checker ---------- */
const TS = { q: null, busy: false };
const key = k => "bn-" + k;
function toolShell(s, x, acc) {
  const T = CAT.TEMPLATES[x.tpl];
  if (!acc) return `<div class="card bn-tool locked mt"><span class="tag p">AI answer checker</span><h3>Check your ${esc(T.title.toLowerCase())} with AI</h3><p class="mut">Upload a question and a photo of your answer. The AI writes the full-marks answer in this template, marks yours the CBSE way, and tells you what to fix. Unlocks with the ${esc(short(s))} bundle.</p></div>`;
  const chs = subjCh(s);
  return `<div class="card bn-tool mt" id="bntool"><span class="tag p">AI answer checker</span><h3>Check your ${esc(T.title.toLowerCase())}</h3>
  <p class="mut sm">Template: ${esc(T.layout.join(" , "))}. The AI uses this template and the CBSE marking approach.</p>
  <div class="bn-step"><b>1. The question</b><textarea class="in" id="bnq" rows="3" maxlength="1500" placeholder="Type the question here, or upload a photo below"></textarea>
  <div class="row gap wrbtns"><label class="btn sec sm">${I("img", 15)} Upload question photo<input type="file" accept="image/*" hidden data-act="bnqfile"></label><span class="mut sm" id="bnqm"></span></div><div id="bnqth"></div></div>
  <div class="bn-step"><b>2. Your answer</b>${CH.WR.box(key(x.k), "Up to 3 photos or one small PDF of your handwritten answer. Optional: leave it empty to only get the full-marks answer.")}</div>
  <div class="bn-step row gap"><div class="fg"><label>Marks of the question</label><select class="in" id="bnm"><option value="0">Not sure (AI decides)</option><option>1</option><option>2</option><option>3</option><option>5</option></select></div><div class="fg grow"><label>Chapter (optional)</label><select class="in" id="bnc"><option value="">Any chapter</option>${chs.map(c => `<option>${esc(c.name)}</option>`).join("")}</select></div></div>
  <button class="btn" data-act="bnrun" data-a="${esc(s)}|${x.k}">Check my answer</button><div id="bnres" class="mt" aria-live="polite"></div></div>`;
}
function toolInit(s, x) { TS.q = null; TS.busy = false; CH.WR.reset([key(x.k)]); }
A.bnqfile = async (a, el) => {
  const f = el.files && el.files[0], m = $("#bnqm"); el.value = ""; if (!f) return;
  if (!/^image\//.test(f.type)) { if (m) m.textContent = "Please choose a JPG or PNG photo."; return; }
  try { if (m) m.textContent = "Preparing..."; TS.q = await CH.WR.shrink(f); if (m) m.textContent = ""; $("#bnqth").innerHTML = `<div class="wrthumbs"><div class="wrth"><img src="${TS.q.url}" alt="Question photo"><button type="button" class="wrx" data-act="bnqrm" aria-label="Remove">${I("x", 12)}</button></div></div>`; }
  catch (e) { if (m) m.textContent = e.message; }
};
A.bnqrm = () => { TS.q = null; const e = $("#bnqth"); if (e) e.innerHTML = ""; };
A.bnrun = async (a, btn) => {
  if (TS.busy) return; const p = a.split("|"), s = p[0], k = p[1], x = CAT.section(k), res = $("#bnres");
  const qtext = $("#bnq").value.trim(); if (!qtext && !TS.q) return tt("Add the question as text or a photo");
  const pay = CH.WR.payload(key(k)), sess = (await sb.auth.getSession()).data.session; if (!sess) return CH.guestGate && CH.guestGate("ai-write");
  TS.busy = true; btn.disabled = true; res.innerHTML = `<div class="bn-load"><span class="spin"></span><p>${pay.files.length || pay.text ? "Reading your answer, writing the full-marks answer and marking it..." : "Writing the full-marks answer..."}</p><small class="mut">This takes up to a minute.</small></div>`;
  const body = { kind: "bundletool", template: x.tpl, subject: s, marks: +$("#bnm").value || 0, chapter: $("#bnc").value, qtext, qfile: TS.q ? { mime: TS.q.mime, data: TS.q.data } : null, afiles: pay.files, atext: pay.text };
  try {
    const r = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + sess.access_token }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.ok) res.innerHTML = `<div class="wri-box bad"><b>${esc((j && j.error) || "Could not check this. Please try again.")}</b></div>`;
    else res.innerHTML = result(j.item, j.left);
  } catch (e) { res.innerHTML = `<div class="wri-box bad"><b>Could not reach the server. Check your internet and retry.</b></div>`; }
  TS.busy = false; btn.disabled = false;
  const rr = $("#bnres"); if (rr) rr.scrollIntoView({ behavior: "smooth", block: "start" });
};
const f1 = n => (Math.round(n * 10) / 10).toString();
function result(it, left) {
  const T = CAT.TEMPLATES[it.template] || { title: "" }, has = Array.isArray(it.steps), pct = has && it.marks ? it.got / it.marks * 100 : 0, cls = pct >= 85 ? "ok" : pct >= 40 ? "mid" : "bad";
  const ico = s => s == "full" ? I("check", 14) : s == "partial" ? "½" : I("x", 14);
  return `<article class="wri ${has ? cls : "ok"} bn-res">
  <header class="wri-h"><div><span class="tag">${f1(it.marks)} mark${it.marks == 1 ? "" : "s"}</span><span class="quiz-topic">${esc(T.title)}</span></div>${has ? `<b class="wri-sc">${f1(it.got)}<small> / ${f1(it.marks)}</small></b>` : ""}</header>
  <p class="wri-q">${esc(it.question)}</p>${has ? `<div class="prog wri-bar"><i style="width:${pct}%"></i></div>${it.verdict ? `<p class="wri-verdict">${esc(it.verdict)}</p>` : ""}` : ""}
  <div class="bn-model"><h4>${I("check", 16)} Full-marks answer in the ${esc(T.title.toLowerCase())} template</h4><ol>${it.model.map(m => `<li>${m.h ? `<b>${esc(m.h)}</b>` : ""}<p>${nl(m.t)}</p></li>`).join("")}</ol></div>
  ${has ? `${it.fix && it.fix.length ? `<div class="wri-box bad"><b>What to fix in your answer</b><ul>${it.fix.map(m => `<li>${esc(m)}</li>`).join("")}</ul></div>` : `<div class="wri-box ok"><b>Nothing to fix. Full marks.</b></div>`}
  ${it.template_gaps && it.template_gaps.length ? `<div class="wri-tags">${it.template_gaps.map(t => `<span class="wri-tag">${esc(t)}</span>`).join("")}</div>` : ""}
  <div class="wri-steps"><div class="wri-st-h"><span>Marking scheme</span><span>Marks</span></div>${it.steps.map(s => `<div class="wri-st ${s.status}"><span class="wri-ic">${ico(s.status)}</span><div><b>${esc(s.s)}</b>${s.note ? `<small>${esc(s.note)}</small>` : ""}</div><span class="wri-m">${f1(s.got)}/${f1(s.m)}</span></div>`).join("")}</div>` : `<div class="wri-steps"><div class="wri-st-h"><span>CBSE marking scheme</span><span>Marks</span></div>${it.scheme.map(s => `<div class="wri-st idle"><span class="wri-ic">•</span><div><b>${esc(s.s)}</b></div><span class="wri-m">${f1(s.m)}</span></div>`).join("")}</div>`}
  <div class="wri-box tip"><b>Do not miss these to get full marks</b><ul>${it.dont_miss.map(m => `<li>${esc(m)}</li>`).join("")}</ul></div>
  ${it.keywords && it.keywords.length ? `<div class="bn-kw"><b>Keywords examiners look for</b><div class="wri-tags">${it.keywords.map(t => `<span class="wri-tag ok">${esc(t)}</span>`).join("")}</div></div>` : ""}
  ${it.presentation && it.presentation.length ? `<div class="wri-box"><b>Presentation</b><ul>${it.presentation.map(m => `<li>${esc(m)}</li>`).join("")}</ul></div>` : ""}
  ${it.read ? `<details class="wri-d"><summary>What the AI read from your answer</summary><p>${esc(it.read)}</p></details>` : ""}
  ${left != null ? `<p class="mut sm">${left} check${left == 1 ? "" : "s"} left today.</p>` : ""}</article>`;
}

/* ---------- admin: Admin panel > Bundles ---------- */
const AD = { sub: "Visibility", subj: "Mathematics", sec: "", up: false };
const SUBS = ["Visibility", "Upload", "Files", "Payments", "Templates"];
const fg = (l, i) => `<div class="fg"><label>${l}</label>${i}</div>`;
const slug = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const safeName = n => String(n).replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80);
CH.AX = CH.AX || {};
CH.AX.Bundles = async e => {
  await loadB(true);
  const nav = `<div class="row gap mb bn-subs">${SUBS.map(t => `<button class="pill${t == AD.sub ? " on" : ""}" data-act="bnsub" data-a="${t}">${t}${t == "Payments" && BN.pays.some(x => x.status == "pending") ? ` <b class="bn-dot">${BN.pays.filter(x => x.status == "pending").length}</b>` : ""}</button>`).join("")}</div>`;
  const err = BN.err ? `<div class="card"><h3>Run the database setup first</h3><p class="mut">${esc(BN.err)}</p></div>` : "";
  e.innerHTML = nav + (err || ({ Visibility: admVis, Upload: admUp, Files: admFiles, Payments: admPay, Templates: admTpl }[AD.sub])());
  if (AD.sub == "Upload" && !err) upFill();
};
A.bnsub = t => { AD.sub = t; CH.AX.Bundles($("#adm")); };
const refreshAdm = async () => { await CH.AX.Bundles($("#adm")); };

function admVis() {
  const m = mode(), opt = (v, t, d) => `<label class="cl bn-opt"><input type="radio" name="bnmode" value="${v}"${m == v ? " checked" : ""}><span><b>${t}</b><small class="mut">${d}</small></span></label>`;
  return `<div class="card form"><h3>Who sees what</h3><p class="mut sm">You always see everything, whichever you choose.</p>
  ${opt("soon", "Coming soon", "Students see a Coming soon page with big surprises. Nothing is shown or sold yet.")}${opt("live", "Live", "Students see the bundles, can pay by UPI and open files after you approve.")}${opt("hidden", "Hidden", "The Bundles menu item disappears for students.")}
  <button class="btn mt" data-act="bnmode">Save</button></div>
  <div class="card form mt"><h3>Bundle prices</h3><p class="mut sm"><b>Complete</b> unlocks all three subjects (default ₹499). A subject price unlocks that subject only. A bundle with price 0 cannot be bought. Single files are priced in the Files tab. Payments use your UPI QR from Settings.</p>
  ${CAT.SUBJECTS.concat(["All"]).map(s => { const b = BN.bundles[s] || {}; return `<div class="row gap bn-prow"><b class="bn-pn">${s == "All" ? "Complete" : esc(short(s))}</b>${fg("Price (₹)", `<input class="in xs" type="number" min="0" id="bnp-${slug(s)}" value="${b.price || 0}">`)}${fg("Short description", `<input class="in" id="bnb-${slug(s)}" maxlength="160" value="${esc(b.blurb || "")}">`)}</div>`; }).join("")}
  <button class="btn" data-act="bnprices">Save prices</button></div>
  <div class="card form mt"><h3>AI answer checker limit</h3>${fg("Checks per student per day", `<input class="in xs" type="number" min="1" max="50" id="bncap" value="${esc(st("bundle_tool_per_day", "10"))}">`)}<button class="btn" data-act="bncap">Save limit</button></div>`;
}
async function setKey(k, v) { return sb.from("settings").upsert({ key: k, value: String(v) }, { onConflict: "key" }); }
A.bnmode = async () => {
  const v = ($('input[name="bnmode"]:checked') || {}).value; if (!v) return;
  const r = await setKey("bundles_mode", v); if (r.error) return tt(r.error.message);
  await CH.load(); CH.buildShell(); BN.at = 0; tt("Saved. Students now see: " + (v == "live" ? "live bundles" : v == "hidden" ? "no Bundles menu" : "Coming soon")); refreshAdm();
};
A.bnprices = async () => {
  for (const s of CAT.SUBJECTS.concat(["All"])) { const r = await sb.from("bundles").upsert({ subject: s, price: Math.max(0, parseInt($("#bnp-" + slug(s)).value, 10) || 0), blurb: $("#bnb-" + slug(s)).value.trim().slice(0, 160), updated_at: new Date().toISOString() }, { onConflict: "subject" }); if (r.error) return tt(r.error.message); }
  tt("Prices saved"); BN.at = 0;
};
A.bncap = async () => { const n = Math.min(50, Math.max(1, parseInt($("#bncap").value, 10) || 10)); const r = await setKey("bundle_tool_per_day", n); if (r.error) return tt(r.error.message); await CH.load(); tt("Saved"); };

function admUp() {
  return `<div class="card form"><h3>Upload bundle files</h3><p class="mut sm">PDF, JPG, PNG or WebP, up to 50 MB each. You can choose many files at once; each takes its file name as the title unless you type one for a single file.</p>
  <div class="row gap">${fg("Subject", `<select class="in" id="bus" data-act="bnusub">${CAT.SUBJECTS.map(s => `<option${s == AD.subj ? " selected" : ""}>${esc(s)}</option>`).join("")}</select>`)}${fg("Section", `<select class="in" id="bun"></select>`)}${fg("Chapter (optional)", `<select class="in" id="buc"></select>`)}</div>
  ${fg("Title (only for one file)", `<input class="in" id="but" placeholder="e.g. Real Numbers: 2 page notes">`)}${fg("Short note (optional)", `<input class="in" id="bud" maxlength="200">`)}
  <div class="row gap">${fg("Price per file in ₹ (0 = free)", `<input class="in xs" type="number" min="0" id="bupr" value="0">`)}</div>
  <label class="mut sm chkl"><input type="checkbox" id="bupv"> Free preview: any logged-in student can open these before buying</label>
  ${fg("Files", `<input class="in" type="file" id="buf" multiple accept="application/pdf,image/jpeg,image/png,image/webp">`)}
  <button class="btn" data-act="bnupload">Upload</button><div id="bups" class="mut sm mt"></div></div>`;
}
function upFill() {
  AD.subj = ($("#bus") || {}).value || AD.subj;
  const secs = CAT.sectionsFor(AD.subj), cur = AD.sec && secs.some(x => x.k == AD.sec) ? AD.sec : secs[0].k;
  $("#bun").innerHTML = secs.map(x => `<option value="${x.k}"${x.k == cur ? " selected" : ""}>${esc(x.n)}</option>`).join("");
  $("#buc").innerHTML = `<option value="">Whole subject</option>` + subjCh(AD.subj).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
}
A.bnusub = () => { AD.subj = $("#bus").value; AD.sec = ""; upFill(); };
async function pageCount(f) { if (f.type !== "application/pdf" || f.size > 30e6) return null; try { const t = new TextDecoder("latin1").decode(await f.arrayBuffer()), m = t.match(/\/Type\s*\/Page[^s]/g); return m ? m.length : null } catch (e) { return null } }
const pretty = n => n.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
A.bnupload = async () => {
  if (AD.up) return; const files = [].slice.call($("#buf").files || []); if (!files.length) return tt("Choose at least one file");
  const subj = $("#bus").value, sec = $("#bun").value, ch = $("#buc").value, one = $("#but").value.trim(), desc = $("#bud").value.trim(), pv = $("#bupv").checked, price = Math.max(0, parseInt($("#bupr").value, 10) || 0), out = $("#bups");
  const bad = files.find(f => !/^(application\/pdf|image\/(jpeg|png|webp))$/.test(f.type) || f.size > 50 * 1048576); if (bad) return tt(bad.name + ": use a PDF, JPG, PNG or WebP under 50 MB");
  AD.up = true; AD.sec = sec; let n = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i]; out.textContent = "Uploading " + (i + 1) + " of " + files.length + ": " + f.name + "...";
    const path = slug(subj) + "/" + sec + "/" + Date.now() + "-" + i + "-" + safeName(f.name);
    const u = await sb.storage.from(BK).upload(path, f, { contentType: f.type, upsert: false });
    if (u.error) { out.textContent = "Failed on " + f.name + ": " + u.error.message; break; }
    const r = await sb.from("bundle_items").insert({ subject: subj, section: sec, chapter_id: ch ? +ch : null, title: (files.length == 1 && one) ? one : pretty(f.name), description: desc || null, file_path: path, mime: f.type, pages: await pageCount(f), size_kb: Math.ceil(f.size / 1024), preview: pv, price, pos: Date.now() % 1e9 });
    if (r.error) { await sb.storage.from(BK).remove([path]); out.textContent = "Saved the file but not its record for " + f.name + ": " + r.error.message; break; }
    n++;
  }
  AD.up = false; BN.at = 0; if (n) { tt(n + " file" + (n == 1 ? "" : "s") + " uploaded"); $("#buf").value = ""; $("#but").value = ""; out.textContent = n + " uploaded." } 
};

function admFiles() {
  const its = BN.items.filter(x => x.subject == AD.subj);
  const rows = CAT.sectionsFor(AD.subj).map(sc => { const l = its.filter(x => x.section == sc.k); return l.length ? `<h4 class="bn-ch">${esc(sc.n)} <span class="mut sm">(${l.length})</span> <button class="btn sec sm" data-act="bnbulk" data-a="${esc(AD.subj)}|${sc.k}">Set price for section</button></h4>${l.map(i => `<div class="bn-file"><span class="bn-fic">${I(/pdf/.test(i.mime || "") ? "file" : "img", 18)}</span><div class="grow"><b>${esc(i.title)}</b><small class="mut">${[chName(i.chapter_id), i.pages ? i.pages + " pages" : "", fmtKb(i.size_kb)].filter(Boolean).join(" · ")}</small></div>${i.preview ? `<span class="tag f">Preview</span>` : ""}${i.hidden ? `<span class="tag c3">Hidden</span>` : ""}<label class="bn-pin" title="Price in ₹. 0 means free">₹<input class="in xs" type="number" min="0" value="${i.price || 0}" data-act="bnprice" data-a="${i.id}"></label><div class="row gap nw"><button class="btn sec sm" data-act="bnopen" data-a="${i.id}">Open</button><button class="btn sec sm" data-act="bnren" data-a="${i.id}">Rename</button><button class="btn sec sm" data-act="bnflag" data-a="${i.id}:preview">${i.preview ? "Unpreview" : "Preview"}</button><button class="btn sec sm" data-act="bnflag" data-a="${i.id}:hidden">${i.hidden ? "Show" : "Hide"}</button><button class="btn sec sm danger-outline" data-act="bndel" data-a="${i.id}">Delete</button></div></div>`).join("")}` : ""; }).join("");
  return `<div class="row gap mb"><select class="in" id="bfs" data-act="bnfsub">${CAT.SUBJECTS.map(s => `<option${s == AD.subj ? " selected" : ""}>${esc(s)}</option>`).join("")}</select><button class="btn sec" data-act="bnbulk" data-a="${esc(AD.subj)}|">Set price for every file in ${esc(short(AD.subj))}</button></div><p class="mut sm">Files are <b>free</b> (₹0) until you give them a price. Priced files unlock with that file, the subject bundle or the complete bundle.</p><div class="card scx">${rows || `<p class="mut pad">No files for ${esc(AD.subj)} yet.</p>`}</div>`;
}
A.bnfsub = () => { AD.subj = $("#bfs").value; refreshAdm(); };
A.bnprice = async (id, el) => { const v = Math.max(0, parseInt(el.value, 10) || 0), r = await sb.from("bundle_items").update({ price: v }).eq("id", id); if (r.error) return tt(r.error.message); const it = BN.items.find(x => x.id == id); if (it) it.price = v; tt(v ? "Price set to ₹" + v : "Now free"); };
A.bnbulk = async a => {
  const p = a.split("|"), sec = p[1] ? CAT.section(p[1]) : null, label = sec ? sec.n : "every file in " + p[0];
  const v = prompt("Price in ₹ for " + label + " (0 = free). This changes all of them.", "0"); if (v == null) return;
  const n = Math.max(0, parseInt(v, 10)); if (!isFinite(n)) return tt("Enter a number");
  let q = sb.from("bundle_items").update({ price: n }).eq("subject", p[0]); if (p[1]) q = q.eq("section", p[1]);
  const r = await q; tt(r.error ? r.error.message : "Updated"); refreshAdm();
};
A.bnren = async id => { const it = BN.items.find(x => x.id == id), t = prompt("New title", it.title); if (t == null || !t.trim()) return; const r = await sb.from("bundle_items").update({ title: t.trim().slice(0, 140) }).eq("id", id); tt(r.error ? r.error.message : "Renamed"); refreshAdm(); };
A.bnflag = async a => { const p = a.split(":"), it = BN.items.find(x => x.id == p[0]), r = await sb.from("bundle_items").update({ [p[1]]: !it[p[1]] }).eq("id", p[0]); tt(r.error ? r.error.message : "Saved"); refreshAdm(); };
A.bndel = async id => { const it = BN.items.find(x => x.id == id); if (!it || !confirm("Delete \"" + it.title + "\" for good? Students lose access to it.")) return; await sb.storage.from(BK).remove([it.file_path]); const r = await sb.from("bundle_items").delete().eq("id", id); tt(r.error ? r.error.message : "Deleted"); refreshAdm(); };

function admPay() {
  return `<div class="card scx"><table class="tb"><tr><th>Student</th><th>Bought</th><th>Amount</th><th>Txn ID</th><th>Status</th><th></th></tr>${BN.pays.map(x => `<tr><td>@${esc(x.profiles ? x.profiles.username : "")}</td><td>${x.item_id ? esc((x.bundle_items && x.bundle_items.title) || "File") + ` <small class="mut">(${esc(short(x.subject))} file)</small>` : x.subject == "All" ? "<b>Complete bundle</b>" : esc(short(x.subject)) + " bundle"}</td><td>${money(x.amount)}</td><td>${esc(x.txn_id)}</td><td><span class="tag ${x.status == "approved" ? "f" : x.status == "rejected" ? "c3" : "p"}">${x.status}</span></td><td class="nw">${x.status == "pending" ? `<button class="btn sm" data-act="bnpset" data-a="${x.id}:approved">Approve</button> <button class="btn sec sm" data-act="bnpset" data-a="${x.id}:rejected">Reject</button>` : x.status == "approved" ? `<button class="btn sec sm" data-act="bnpset" data-a="${x.id}:rejected">Revoke</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="6" class="mut">No bundle payments yet.</td></tr>`}</table></div>`;
}
A.bnpset = async a => { const p = a.split(":"), r = await sb.from("bundle_payments").update({ status: p[1] }).eq("id", p[0]); tt(r.error ? r.error.message : "Updated"); refreshAdm(); };

let TPL = {};
function admTpl() {
  setTimeout(async () => { const r = await sb.from("bundle_templates").select("*"); TPL = {}; (r.data || []).forEach(x => TPL[x.key] = x.body); Object.keys(CAT.TEMPLATES).forEach(k => { const t = $("#bt-" + k); if (t) t.value = TPL[k] || ""; }); }, 0);
  return `<p class="mut sm">Each answer template has built-in rules. To use your own template, paste its rules here (what the answer must contain and in what order). The AI checker then follows your text instead. Leave empty to use the built-in one.</p>
  ${Object.keys(CAT.TEMPLATES).map(k => { const T = CAT.TEMPLATES[k]; return `<div class="card form mt"><h3>${esc(T.title)}</h3><details><summary class="mut sm">Built-in rules</summary><p class="mut sm">${esc(T.layout.join(" > "))}</p><p class="mut sm">${esc(T.rules)}</p></details><textarea class="in big" id="bt-${k}" rows="6" maxlength="4000" placeholder="Your own template rules (optional)"></textarea><div class="row gap"><button class="btn" data-act="bntsave" data-a="${k}">Save</button><button class="btn sec" data-act="bntreset" data-a="${k}">Use built-in</button></div></div>`; }).join("")}`;
}
A.bntsave = async k => { const v = $("#bt-" + k).value.trim(); if (!v) return A.bntreset(k); const r = await sb.from("bundle_templates").upsert({ key: k, body: v.slice(0, 4000), updated_at: new Date().toISOString() }, { onConflict: "key" }); tt(r.error ? r.error.message : "Saved"); };
A.bntreset = async k => { const r = await sb.from("bundle_templates").delete().eq("key", k); if (!r.error) $("#bt-" + k).value = ""; tt(r.error ? r.error.message : "Using the built-in template"); };
})();

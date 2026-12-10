/* ConceptHub v4: learning side. Chapter ticks, badges, subject page, admin-uploaded quizzes and mocks, topic analysis. */
(function () {
"use strict";
const { sb, $, $$, esc, S, MATT, D, ST, V, AF, A, I, tt, st, vis, byId, chap, pgh, money, date, today, modal, closeModal, pad, tween } = CH;
const E = window.ENG, LN = CH.LN = {};
const sub = s => D.ch.filter(c => c.subject == s);
const num = k => +st(k, E.TH[k.replace("pass_", "").replace("master_pct", "master")]) || 0;
const th = () => ({ easy: +st("pass_easy", 85), moderate: +st("pass_moderate", 70), hard: +st("pass_hard", 60), mock: +st("pass_mock", 70), master: +st("master_pct", 90) });
const lvc = l => l == "High" ? "c3" : l == "Low" ? "f" : "p";
const LV = ["Easy", "Moderate", "Hard", "Mix"];

/* ---------- content and state ---------- */
LN.content = function (id) {
  const f = (types) => vis().find(p => p.chapter_id == id && types.includes(p.type));
  const n = f(["Notes", "Handwritten"]), mm = f(["Mind map"]), py = f(["PYQ"]), sp = null; /* sample papers are whole-subject files, so a chapter never has one */
  const videos = D.vid.filter(v => v.chapter_id == id).map(v => ({ id: v.id, title: v.title, mins: v.mins || null, pl: !!v.is_playlist }));
  const quizzes = D.quiz.filter(q => q.chapter_id == id && q.counts).map(q => ({ id: q.id, level: q.level, mins: q.mins, title: q.title }));
  const mocks = D.mock.filter(m => m.chapter_id == id && m.kind == "chapter" && m.counts).sort((a, b) => a.pos - b.pos).map(m => ({ id: m.id, mins: m.mins, title: m.title, pos: m.pos }));
  return { notes: n ? { id: n.id, pages: n.pages, title: n.title } : null, mindmap: mm ? { id: mm.id, title: mm.title } : null, pyq: py ? { id: py.id, title: py.title, pages: py.pages } : null, sample: sp ? { id: sp.id, title: sp.title, pages: sp.pages } : null, videos, quizzes, mocks, mock: mocks[0] || null };
};
const has = id => { const c = LN.content(id); return { notes: !!c.notes, video: c.videos.length > 0, mindmap: !!c.mindmap, pyq: !!c.pyq, sample: !!c.sample }; };
LN.ctx = () => ({ ticks: id => D.tk[id] || {}, content: has, quizzes: D.quiz, mocks: D.mock, attempts: D.at, th: th(), gate: st("theory_gate", "core") });
LN.refresh = function () {
  LN.S = {}; const x = LN.ctx();
  D.ch.forEach(c => { const s = E.chapterState(x, c); LN.S[c.id] = s; D.cp[c.id] = s.status; });
};
LN.st = id => { if (!LN.S) LN.refresh(); return LN.S[id] || E.chapterState(LN.ctx(), chap(id)); };
CH.cstate = LN.st;
const subPct = s => { const cs = sub(s); if (!cs.length) return 0; return Math.round(cs.reduce((a, c) => a + LN.st(c.id).frac, 0) / cs.length * 100) };
const subDone = s => sub(s).filter(c => LN.st(c.id).complete).length;
CH.subPct = subPct;

/* ---------- badges ---------- */
const BD = {
  explorer: '<path d="M16 5l3 7 7 .6-5.3 4.7 1.7 7.2L16 20.8 9.6 24.5l1.7-7.2L6 12.6 13 12z"/>',
  practitioner: '<path d="M10 22l12-12M20 10h4v4M12 10H8v4"/><circle cx="16" cy="16" r="3"/>',
  below: '<path d="M16 9v8M16 22v.5"/>',
  qualified: '<path d="M9 16.5l4.5 4.5L23 11"/>',
  mastered: '<path d="M16 7l2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z"/>'
};
let badgeSeq = 0;
const badge = (k, sm) => {
  const key = E.BADGES[k] ? k : "explorer", b = E.BADGES[key];
  const id = "ch-badge-" + (++badgeSeq);
  const light = { explorer: "#22D3EE", practitioner: "#FBBF24", below: "#F472B6", qualified: "#6F8BFF", mastered: "#34D399" }[key];
  return `<span class="badge-chip badge-${key}${sm ? " sm" : ""}" title="${esc(b.name + ": " + b.tip)}"><svg class="badge-shield" viewBox="0 0 24 26" role="img" aria-label="${esc(b.name)}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${b.col}"/></linearGradient></defs><path d="M12 1.3 21 4.5v7.1c0 6-3.8 10.5-9 12.8-5.2-2.3-9-6.8-9-12.8V4.5z" fill="url(#${id})"/><path d="M12 1.3 21 4.5v7.1c0 6-3.8 10.5-9 12.8" fill="#fff" opacity=".15"/><g transform="translate(-4 -3) scale(.75)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${BD[key] || BD.explorer}</g></svg><i>${esc(b.name)}</i></span>`;
};
LN.badge = badge;

/* ---------- ticks ---------- */
const TK = [["notes", "Notes", "pen"], ["video", "Videos", "play"], ["mindmap", "Mind maps", "map"], ["pyq", "PYQs", "calendar"], ["sample", "Sample papers", "file"]];
LN.setTick = async function (cid, key, val, quiet) {
  const t = Object.assign({}, D.tk[cid] || {});
  if (val) t[key] = true; else delete t[key];
  if (key === "theory_external_done" && !val) { delete t.notes; delete t.video; delete t.mindmap; }
  if (["notes", "video", "mindmap"].includes(key) && !val) delete t.theory_external_done;
  D.tk[cid] = t;
  LN.refresh(); const s = LN.st(cid);
  const r = await sb.from("chapter_progress").upsert({ user_id: D.user.id, chapter_id: +cid, status: s.status, ticks: t, updated_at: new Date().toISOString() });
  if (r.error && !quiet) tt(r.error.message);
};
LN.setTicks = async function (cid, keys, val) {
  const t = Object.assign({}, D.tk[cid] || {});
  keys.forEach(k => { if (val) t[k] = true; else delete t[k]; });
  if (!val && keys.some(k => ["notes", "video", "mindmap"].includes(k))) delete t.theory_external_done;
  D.tk[cid] = t; LN.refresh();
  const r = await sb.from("chapter_progress").upsert({ user_id: D.user.id, chapter_id: +cid, status: LN.st(cid).status, ticks: t, updated_at: new Date().toISOString() });
  if (r.error) tt(r.error.message);
};
const tickBtn = (cid, k, label, ic, ct) => { const on = k === "theory_external_done" ? LN.st(cid).theoryDone : !!(D.tk[cid] || {})[k]; return `<button class="tkb${on ? " on" : ""}" data-act="ctick" data-a="${cid}:${k}" aria-pressed="${on}"><span class="bxx">${I("check", 12)}</span>${I(ic, 14)}<span>${label}</span>${ct != null ? `<small>${ct}</small>` : ""}</button>`; };
A.ctick = async a => {
  const x = a.split(":"), on = !(x[1] === "theory_external_done" ? LN.st(x[0]).theoryDone : !!(D.tk[x[0]] || {})[x[1]]); await LN.setTick(x[0], x[1], on);
  if (on) tt("Marked as done"); const row = $(`.crow[data-c="${x[0]}"]`);
  if (row) { const open = row.classList.contains("open"); row.outerHTML = chRow(chap(x[0]), +row.dataset.i); const nr = $(`.crow[data-c="${x[0]}"]`); if (open && nr) { nr.querySelector(".chd").click(); } }
  refreshSubHead();
};
function refreshSubHead() { const el = $("#sp"); if (!el) return; const s = chap($(".crow") ? $(".crow").dataset.c : 0); if (!s) return; const p = subPct(s.subject); el.textContent = p + "%"; const b = $("#spb"); if (b) b.style.width = p + "%"; const d = $("#sdn"); if (d) d.textContent = subDone(s.subject) + " of " + sub(s.subject).length + " chapters complete"; }

/* ---------- subject page ---------- */
const TYPE_BOX = sb => [["Notes", "pen", "pdfs/Notes@" + sb, f => f.filter(p => p.type == "Notes" || p.type == "Handwritten").length],
  ["Sample papers", "file", "pdfs/Sample papers@" + sb, f => f.filter(p => p.type == "Sample papers").length],
  ["Mind maps", "map", "pdfs/Mind map@" + sb, f => f.filter(p => p.type == "Mind map").length],
  ["NCERT solutions", "book", "pdfs/NCERT solutions@" + sb, f => f.filter(p => p.type == "NCERT solutions").length],
  ["Question bank", "quiz", "pdfs/Question bank@" + sb, f => f.filter(p => p.type == "Question bank").length],
  ["Previous year questions", "calendar", "papers/" + sb, f => f.filter(p => p.type == "PYQ").length],
  ["Videos", "play", "videos/" + sb, () => D.vid.filter(v => { const c = chap(v.chapter_id); return c && c.subject == sb }).length],
  ["Quiz", "quiz", "quizzes/" + sb, () => D.quiz.filter(q => q.subject == sb).length],
  ["Mock", "clock", "mocks/" + sb, () => D.mock.filter(m => m.subject == sb).length]];
function wbars(rows, mx) { return rows.map((x, i) => `<div class="wb wa" style="--i:${i}"><span>${esc(x[0])}</span><div class="prog"><i style="--w:${x[1] / mx * 100}%"></i></div><b data-n="${x[1]}">0</b></div>`).join(""); }
const chRow = (c, i) => {
  const s = LN.st(c.id), ct = LN.content(c.id), n = (D.tk[c.id] || {});
  const pct = Math.round(s.frac * 100), offset = 88 * (1 - pct / 100);
  return `<div class="crow${s.complete ? " dn" : ""}" data-c="${c.id}" data-i="${i}" style="--i:${i}"><div class="chd" data-act="cx" data-a="${c.id}"><span class="cn">${i + 1}</span><div class="cm"><b>${esc(c.name)}</b><small>${esc(c.unit || "")}</small></div><span class="tag ${lvc(c.level)}">${c.level}${c.marks ? " · " + c.marks + " marks" : ""}</span>${badge(s.badge, true)}<span class="cpr" aria-label="${pct}% complete"><svg viewBox="0 0 36 36"><circle class="rb" cx="18" cy="18" r="14"/><circle class="rf" cx="18" cy="18" r="14" style="stroke-dasharray:88;stroke-dashoffset:${offset}"/></svg><em>${s.complete ? "✓" : pct}</em></span><span class="cv">${I("chev", 16)}</span></div><div class="cbody" hidden></div></div>`;
};
function chBody(c) {
  const s = LN.st(c.id), ct = LN.content(c.id), tk = D.tk[c.id] || {};
  const files = (types) => vis().filter(p => p.chapter_id == c.id && types.includes(p.type));
  const fl = (arr, empty, lock) => arr.length ? arr.map(p => lock ? `<button type="button" class="mat locked" data-act="lockedmsg"><span class="tag">${esc(p.type)}</span><span>${esc(p.title)}</span><b>${I("lock", 14)} Locked</b></button>` : `<a class="mat" href="#/pdf/${p.id}"><span class="tag">${esc(p.type)}</span><span>${esc(p.title)}</span><b>${money(p.price)}</b></a>`).join("") : `<p class="mut sm">${empty}</p>`;
  const vids = ct.videos.length ? ct.videos.map(v => `<button class="mat" data-act="vplay" data-a="${v.id}"><span class="tag c1">${v.pl ? "Playlist" : "One shot"}</span><span>${esc(v.title)}</span>${I("play", 16)}</button>`).join("") : '<p class="mut sm">No video added yet.</p>';
  const tst = (href, tag, label, tries, hint) => { const best = tries.length ? Math.max(...tries.map(a => +a.score_pct)) : null; return `<a class="mat tst" href="${href}">${tag}<span class="tst-l">${label}</span><span class="tst-r">${best != null ? `<b class="${pcTone(best)}">${Math.round(best)}%</b><small>${tries.length} attempt${tries.length == 1 ? "" : "s"}</small>` : `<b class="nil">–</b><small>${hint || "Not attempted"}</small>`}</span></a>`; };
  const lv = LV.map(L => {
    const qs = D.quiz.filter(q => q.chapter_id == c.id && q.level == L), ids = qs.map(q => q.id), tries = D.at.filter(a => a.kind == "quiz" && ids.includes(a.ref_id)), href = `#/quizzes/${encodeURIComponent(c.subject)}~${c.id}~${L}`;
    const label = qs.length ? qs.length + " quiz" + (qs.length > 1 ? "zes" : "") : "None yet";
    if (L === "Mix") return tst(href, '<span class="tag c4">Mix</span>', label, tries, "Extra practice"); /* Mix is extra practice: badges use Easy, Moderate and Hard only */
    const t = s.tests[L.toLowerCase()];
    return tst(href, `<span class="tag ${t.ok ? "f" : "p"}">${L}</span>`, label, tries, "Need " + t.pass + "%");
  }).join("");
  const mocks = D.mock.filter(m => m.chapter_id == c.id && m.kind == "chapter").sort((a, b) => a.pos - b.pos);
  const mk = mocks.length ? mocks.map(m => tst(`#/mocks/${encodeURIComponent(c.subject)}~${c.id}`, '<span class="tag c4">Mock</span>', esc(m.title), attemptsOf("mock", m.id), "Need " + th().mock + "%")).join("") : '<p class="mut sm">No chapter mocks yet.</p>';
  const lockIt = h => h; /* quizzes and mocks are always open: theory only drives the planner, not access */
  const lockNote = "";
  const bar = (k, ic, label) => tickBtn(c.id, k, label, ic);
  const notesFiles = files(["Notes", "Handwritten"]), mindFiles = files(["Mind map"]);
  const theoryRows = [
    notesFiles.length ? `<div class="phr"><div class="phl"><h5>Notes</h5>${fl(notesFiles, "")}</div><div>${bar("notes", "pen", "Notes read")}</div></div>` : "",
    ct.videos.length ? `<div class="phr"><div class="phl"><h5>Videos</h5>${vids}</div><div>${bar("video", "play", "Videos watched")}</div></div>` : "",
    mindFiles.length ? `<div class="phr"><div class="phl"><h5>Mind maps</h5>${fl(mindFiles, "")}</div><div>${bar("mindmap", "map", "Mind map done")}</div></div>` : ""
  ].filter(Boolean).join("");
  const noTheoryFiles = !notesFiles.length && !ct.videos.length && !mindFiles.length;
  const theoryControl = noTheoryFiles ? `<div class="phr"><div class="phl"><h5>Self-study / NCERT</h5><p class="mut sm">No theory files are uploaded for this chapter. Mark this when you have studied it from NCERT or your own source.</p></div><div>${bar("theory_external_done", "book", "Theory studied")}</div></div>` : theoryRows;
  return `<div class="phs"><div class="ph th"><div class="phh"><span class="phn">1</span><h4>Theory</h4>${s.theoryDone ? '<span class="tag f">Done</span>' : '<span class="tag p">In progress</span>'}</div>
${theoryControl}</div>
<div class="ph pr"><div class="phh"><span class="phn">2</span><h4>Practice</h4>${s.theoryDone ? "" : `<span class="tag c2">${I("lock", 11)} Locked</span>`}${s.practiceDone ? '<span class="tag f">Done</span>' : '<span class="tag p">Pending</span>'}</div>
${files(["NCERT solutions"]).length ? `<div class="phr"><div class="phl"><h5>NCERT solutions</h5>${fl(files(["NCERT solutions"]), "", !s.theoryDone)}</div><div></div></div>` : ""}${files(["Question bank"]).length ? `<div class="phr"><div class="phl"><h5>Question bank</h5>${fl(files(["Question bank"]), "", !s.theoryDone)}</div><div></div></div>` : ""}<div class="phr"><div class="phl"><h5>Previous year questions</h5>${fl(files(["PYQ"]), "No PYQs uploaded yet.", !s.theoryDone)}</div><div>${bar("pyq", "calendar", "PYQs solved")}</div></div></div>
<div class="ph ts"><div class="phh"><span class="phn">3</span><h4>Test</h4>${s.complete ? '<span class="tag f">Chapter complete</span>' : '<span class="tag p">Minimum: ' + th().easy + "/" + th().moderate + "/" + th().hard + " and mock " + th().mock + "%</span>"}</div>
${lockNote}<div class="phl"><h5>Quizzes</h5>${lockIt(lv)}</div><div class="phl"><h5>Chapter mocks</h5>${lockIt(mk)}</div>
<div class="bdrow">${badge(s.badge)}<p class="mut sm">${esc(E.BADGES[s.badge].tip)}</p></div></div></div>
<div class="extra"><span class="mut sm">Extra help</span><a class="btn sec sm" href="#/t/notesgen~${c.id}">${I("spark", 14)}Study with AI</a><a class="btn sec sm" href="#/t/flashcards~${c.id}">Flashcards</a><a class="btn sec sm" href="#/t/mindmap~${c.id}">Mind map</a><a class="btn sec sm" href="#/t/explain~${c.id}">Explain</a></div>`;
}
A.lockedmsg = () => tt("Finish this chapter's theory first: tick Notes or Videos as completed. Then practice and tests unlock.");
A.cx = (a, el) => { const row = el.parentElement, b = $(".cbody", row); if (b.hidden) { b.innerHTML = chBody(chap(a)); } b.hidden = !b.hidden; row.classList.toggle("open", !b.hidden); };

const MARK_COLS = ["#2547D0", "#7C3AED", "#0EC9A0", "#F59E0B", "#EC4899", "#06B6D4", "#84CC16"];
function marksDonut(rows) {
  const total = rows.reduce((n, x) => n + x[1], 0), circumference = 276.5;
  let offset = 0;
  const segments = rows.map((x, i) => {
    const length = total ? x[1] / total * circumference : 0;
    const html = `<circle class="dseg" cx="60" cy="60" r="44" data-l="${length.toFixed(2)}" style="stroke:${MARK_COLS[i % MARK_COLS.length]};stroke-dasharray:0 276.5;stroke-dashoffset:${-offset}" transform="rotate(-90 60 60)"/>`;
    offset += length;
    return html;
  }).join("");
  return `<svg class="don" viewBox="0 0 120 120" role="img" aria-label="${total} marks across ${rows.length} units"><circle cx="60" cy="60" r="44" class="rb" style="stroke-width:16"/>${segments}<text x="60" y="57" text-anchor="middle" class="dt1">${total}</text><text x="60" y="73" text-anchor="middle" class="dt2">total marks</text></svg>`;
}
/* Sample papers are full papers for the whole subject, so they sit on the subject page (newest year first), not inside a chapter. */
function samplePapersBlock(sbj, pf) {
  const l = pf.filter(p => p.type == "Sample papers").sort((a, b) => (b.year || 0) - (a.year || 0) || new Date(b.created_at) - new Date(a.created_at));
  if (!l.length) return "";
  return `<div class="sh2"><h2>Sample papers</h2><a class="lk" href="${CH.href("pdfs/Sample papers@" + sbj)}">${l.length > 4 ? "View all " + l.length : "Open list"} ${I("arrow", 14)}</a></div><p class="mut sm">Full ${esc(sbj)} papers for the whole subject. Attempt them in exam conditions once you have finished the chapters.</p><div class="g4">${l.slice(0, 4).map(p => CH.pcard(p)).join("")}</div>`;
}
V.subject = a => {
  const sb2 = S.includes(a) ? a : S[0], cs = sub(sb2), pf = vis().filter(p => p.subject == sb2), units = {};
  cs.forEach(c => { const unit = c.unit || "Other units"; units[unit] = (units[unit] || 0) + (c.marks || 0); });
  const englishLiterature = sb2 === "English" ? cs.filter(c => !/^(Reading|Writing and Grammar)$/i.test(c.unit || "")) : [];
  const um = sb2 === "English" ? [["A · Reading Skills",20],["B · Grammar and Creative Writing Skills",20],["C · Literature Textbook",40]] : Object.entries(units).filter(x => x[1] > 0);
  const mx = Math.max(1, ...um.map(x => x[1])), pc = subPct(sb2), box = TYPE_BOX(sb2);
  const totalMarks = sb2 === "English" ? 80 : um.reduce((n, x) => n + x[1], 0);
  const slug = sb2.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `<div class="pg subject-page subject-${slug}"><a class="mut" href="#/home">&larr; Home</a><div class="mt">${pgh(sb2, "Class 10 CBSE · latest syllabus", `<div class="spw"><b id="sp">${pc}%</b><div class="prog"><i id="spb" style="width:${pc}%"></i></div><span class="mut sm" id="sdn">${subDone(sb2)} of ${cs.length} chapters complete</span></div>`)}</div>
<div class="sh2"><h2>Subject snapshot</h2><span class="mut sm">Your uploaded learning resources</span></div><div class="snapg">${box.map((b, i) => `<a class="card snk" style="--i:${i}" href="${CH.href(b[2])}"><span class="ico">${I(b[1], 20)}</span><b class="cu" data-n="${b[3](pf)}">0</b><span>${b[0]}</span></a>`).join("")}</div>
<div class="sh2"><h2>Marks weightage</h2><span class="mut sm">${sb2 === "English" ? "CBSE theory paper · 80 marks" : `Official unit split · ${totalMarks} marks total`}</span></div><div class="card wtc"><div class="wdon">${um.length ? marksDonut(um) : `<div class="don-empty"><b>—</b><span>Marks data</span></div>`}</div><div class="wbars">${um.map((x, i) => `<div class="wbr" style="--i:${i}"><span class="wl">${esc(x[0])}</span><div class="wt"><i data-w="${x[1] / mx * 100}" style="background:${MARK_COLS[i % MARK_COLS.length]}"></i></div><b class="cu" data-n="${x[1]}">0</b></div>`).join("") || `<p class="mut">${[...new Set(cs.map(c => c.unit))].map(esc).join(", ") || "Chapters coming soon."}</p>`}</div></div>${sb2 === "English" ? `<div class="card english-lit-weightage"><div class="english-lit-head"><b>Literature chapters included in Section C</b><span class="tag">40 marks combined</span></div><p class="mut sm">CBSE gives a combined Literature section weightage. It does not prescribe a fixed mark allocation for each individual chapter, so the 40 marks are not divided chapter by chapter.</p><div class="english-lit-list">${englishLiterature.map(c => `<span>${esc(c.name)}</span>`).join("")}</div></div>` : `<p class="mut sm mt">Marks are the official unit split. Chapter marks are estimates.</p>`}
<div class="sh2"><h2>Chapters</h2><span class="mut sm">Open a chapter: Theory, Practice, then Test. Tick things as you finish them.</span></div><div class="bleg">${["explorer", "practitioner", "below", "qualified", "mastered"].map(k => badge(k, true)).join("")}</div>
<div class="chl">${cs.map((c, i) => chRow(c, i)).join("") || '<p class="mut">Chapters for this subject are coming soon.</p>'}</div>${samplePapersBlock(sb2, pf)}</div>`;
};
AF.subject = () => animateBars($("#view"));
function animateBars(root) {
  requestAnimationFrame(() => {
    $$(".wa", root).forEach(w => { w.classList.add("go"); const b = $("b[data-n]", w); if (b) tween(b, +b.dataset.n, 900); });
    $$(".cu[data-n]", root).forEach(b => tween(b, +b.dataset.n, 1100));
    $$(".wbr .wt i[data-w]", root).forEach(b => { b.style.width = b.dataset.w + "%"; });
    $$(".dseg[data-l]", root).forEach(e => { e.style.strokeDasharray = e.dataset.l + " 276.5"; });
  });
}
LN.animateBars = animateBars;

/* ---------- study hub (mobile bottom tab) ---------- */
V.study = () => `<div class="pg">${pgh("Study material", "Everything for Class 10 CBSE, by type")}<div class="g4">${[["Notes", "pen", "pdfs/Notes"], ["Sample papers", "file", "pdfs/Sample papers"], ["Mind maps", "map", "pdfs/Mind map"], ["Previous year questions", "calendar", "papers"], ["Question bank", "quiz", "pdfs/Question bank"], ["Videos", "play", "videos"], ["Quiz", "quiz", "quizzes"], ["Mock", "clock", "mocks"], ["NCERT solutions", "book", "pdfs/NCERT solutions"]].map((t, i) => `<a class="card tcard" style="--i:${i}" href="${CH.href(t[2])}"><span class="ico">${I(t[1], 22)}</span><h3>${t[0]}</h3></a>`).join("")}</div><div class="sh2"><h2>Subjects</h2></div><div class="g5">${S.map(s => `<a class="card subc" href="#/subject/${encodeURIComponent(s)}"><span class="ico">${I("book", 22)}</span><h3>${s}</h3><div class="prog"><i style="width:${subPct(s)}%"></i></div><span class="mut sm">${subPct(s)}% complete</span></a>`).join("")}</div></div>`;

/* ---------- previous year questions (card grid, search, filters & sorting like Mind maps) ---------- */
let PP = { sub: "All", ch: "", yr: "", sort: "study", q: "" };
V.papers = a => {
  const focus = S.includes(a) ? a : "All";
  PP.sub = focus; PP.ch = ""; PP.yr = "";
  return `<div class="pg">${pgh("Previous year questions", PP.sub != "All" ? PP.sub + " · Class 10 CBSE" : "Class 10 CBSE", `<a class="btn sec sm" href="#/topics${PP.sub != "All" ? "/" + encodeURIComponent(PP.sub) : ""}">${I("star", 14)}Topic-wise analysis</a>`)}<div class="fr3"><div class="sbx">${I("search", 16)}<input class="in" id="ppq" placeholder="Search previous year questions" value="${esc(PP.q)}"></div><span class="row gap" id="ppxf"></span></div><div class="chips" id="ppchips"></div><p class="mut sm" id="ppcn"></p><div class="g4" id="ppgrid"></div></div>`;
};
function drawPapers() {
  const grid = $("#ppgrid"); if (!grid) return;
  const q = PP.q.trim().toLowerCase();
  const base = vis().filter(p => {
    if (p.type != "PYQ") return false;
    if (PP.sub != "All" && p.subject != PP.sub) return false;
    if (!q) return true;
    const ch = p.chapter_id && chap(p.chapter_id);
    return (p.title + " " + (p.subject || "") + " " + (ch ? ch.name : "") + " " + (p.year || "")).toLowerCase().includes(q);
  });
  let xf = "";
  if (PP.sub != "All") {
    const ids = [...new Set(base.filter(p => p.chapter_id).map(p => p.chapter_id))];
    const cs = D.ch.filter(c => ids.includes(c.id)).sort((a, b) => (a.pos || 0) - (b.pos || 0));
    if (cs.length) xf += `<select class="in auto" data-act="ppxch" aria-label="Chapter"><option value="">All chapters</option>${cs.map(c => `<option value="${c.id}"${c.id == PP.ch ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select>`;
  }
  const ys = [...new Set(base.map(p => p.year).filter(Boolean))].sort((a, b) => b - a);
  if (ys.length) xf += `<select class="in auto" data-act="ppxyr" aria-label="Year"><option value="">All years</option>${ys.map(y => `<option value="${y}"${y == PP.yr ? " selected" : ""}>${y}</option>`).join("")}</select>`;
  xf += `<select class="in auto" data-act="ppsort" aria-label="Sort">${[["study", "Subject & chapter"], ["new", "Newest year first"], ["old", "Oldest year first"], ["az", "Title A–Z"]].map(o => `<option value="${o[0]}"${o[0] == PP.sort ? " selected" : ""}>${o[1]}</option>`).join("")}</select>`;
  const xe = $("#ppxf"); if (xe && xe.dataset.k != xf) { xe.dataset.k = xf; xe.innerHTML = xf; }
  const l = base.filter(p => (!PP.ch || p.chapter_id == PP.ch) && (!PP.yr || p.year == PP.yr));
  const so = p => { const i = S.indexOf(p.subject); return i < 0 ? 99 : i; };
  const cp = p => { const c = p.chapter_id && chap(p.chapter_id); return c ? (c.pos || 0) : 999; };
  l.sort((a, b) => {
    if (PP.sort == "new") return (b.year || 0) - (a.year || 0) || so(a) - so(b) || cp(a) - cp(b) || String(a.title).localeCompare(String(b.title), undefined, { numeric: true });
    if (PP.sort == "old") return (a.year || 0) - (b.year || 0) || so(a) - so(b) || cp(a) - cp(b) || String(a.title).localeCompare(String(b.title), undefined, { numeric: true });
    if (PP.sort == "az") return String(a.title).localeCompare(String(b.title), undefined, { numeric: true });
    return so(a) - so(b) || cp(a) - cp(b) || (b.year || 0) - (a.year || 0) || String(a.title).localeCompare(String(b.title), undefined, { numeric: true });
  });
  const cn = $("#ppcn"); if (cn) cn.textContent = l.length + " file" + (l.length == 1 ? "" : "s");
  const chp = $("#ppchips"); if (chp) chp.innerHTML = ["All", ...S].map(s => `<button class="pill${s == PP.sub ? " on" : ""}" data-act="ppchip" data-a="${s}">${s}</button>`).join("");
  grid.innerHTML = l.length ? l.map(CH.pcard).join("") : `<p class="mut">${!vis().some(p => p.type == "PYQ") ? "No previous year questions uploaded yet. New files show up here as soon as they are added." : "Nothing matches. Try another subject, year or search."}</p>`;
}
AF.papers = drawPapers;
A.ppchip = s => { PP.sub = s; PP.ch = ""; drawPapers(); };
A.ppxch = (a, el) => { PP.ch = el.value; drawPapers(); };
A.ppxyr = (a, el) => { PP.yr = el.value; drawPapers(); };
A.ppsort = (a, el) => { PP.sort = el.value; drawPapers(); };
document.addEventListener("input", e => { if (e.target && e.target.id == "ppq") { PP.q = e.target.value; drawPapers(); } });

/* ---------- quizzes and mocks: list pages ---------- */
let QS = { sub: "Mathematics", ch: "", lv: "" }, PLAY = null, RV = null;
const levelOf = q => String(q.level || "Easy");
const routeOf = kind => kind == "quiz" ? "quizzes" : "mocks";
const attemptsOf = (kind, id) => D.at.filter(x => x.kind == kind && x.ref_id == id).sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id);
const whenOf = d => { try { return new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) } catch (e) { return "" } };
const pcTone = p => p >= 70 ? "f" : p >= 40 ? "p" : "b";
/* routes: #/quizzes/<subject>~<chapterId>~<level>  (open that chapter)   #/quizzes/play~<id>  (start)   #/quizzes/view~<attemptId>  (saved result) */
function parseAssess(a) {
  const x = (a || "").split("~"), o = { sub: "", ch: "", lv: "", play: 0, view: 0 };
  if (x[0] == "play") { o.play = +x[1] || 0; return o }
  if (x[0] == "view") { o.view = +x[1] || 0; return o }
  try { o.sub = decodeURIComponent(x[0] || "") } catch (e) { o.sub = x[0] || "" }
  if (x[1] == "play") { o.play = +x[2] || 0; return o }
  if (x[1] == "view") { o.view = +x[2] || 0; return o }
  o.ch = x[1] || ""; o.lv = x[2] || ""; return o;
}
function enterAssess(a) { const o = parseAssess(a); if (S.includes(o.sub)) QS.sub = o.sub; QS.ch = o.ch; QS.lv = o.lv; return o }
V.quizzes = a => {
  const o = enterAssess(a); if (o.play || o.view) return playShell("quiz");
  return `<div class="pg assessment-page quiz-page"><div class="assessment-page-heading">${pgh("Quizzes", "Chapter and subject quizzes. Easy, Moderate, Hard and Mix.", `<select class="in auto" data-act="qzsub" aria-label="Choose subject">${S.map(s => `<option${s == QS.sub ? " selected" : ""}>${s}</option>`).join("")}</select>`)}</div><div id="qzb"></div></div>`;
};
AF.quizzes = a => { const o = parseAssess(a); if (o.play) return startPlay("quiz", o.play); if (o.view) return viewAttempt("quiz", o.view); drawQuizzes(); };
A.qzsub = (a, el) => { location.hash = "#/quizzes/" + encodeURIComponent(el.value) };
/* one quiz or mock: the open button, and every saved result right under it */
function qrow(q, kind) {
  const t = attemptsOf(kind, q.id), best = t.length ? Math.max(...t.map(x => +x.score_pct)) : null;
  const title = esc(q.title), mins = +q.mins || (kind == "quiz" ? 15 : 60);
  const subline = kind == "quiz" ? (q.chapter_id ? "Chapter practice" : "Subject-wide practice") : (q.kind == "full" ? "Full subject paper" : "Chapter assessment");
  const head = `<button type="button" class="qrow assessment-row" data-act="qopen" data-a="${kind}:${q.id}">
    <span class="assessment-row-mark ${kind == "quiz" ? "quiz-mark" : "mock-mark-icon"}">${I(kind == "quiz" ? "quiz" : "clock", 18)}</span>
    <span class="grow assessment-row-main"><span class="assessment-row-title"><b>${title}</b></span>
    <small class="mut">${subline} · ${mins} min${!q.counts ? " · Practice only" : ""}</small></span>
    <span class="assessment-row-state">${best != null ? `<span class="tag ${pcTone(best)}">Best ${Math.round(best)}%</span><small>${t.length} attempt${t.length == 1 ? "" : "s"}</small>` : `<span class="tag">Not attempted</span><small>Ready when you are</small>`}</span>
    <span class="assessment-row-arrow">${I("arrow", 16)}</span></button>`;
  const list = t.length ? `<div class="att-list" aria-label="Saved results">${t.map((x, i) => `<button type="button" class="att-item" data-act="attview" data-a="${kind}:${x.id}"><span class="att-n">Result ${i + 1}</span><span class="att-when">${whenOf(x.created_at)}</span><span class="att-score">${x.correct}/${x.total}</span><b class="att-pc ${pcTone(+x.score_pct)}">${Math.round(+x.score_pct)}%</b><span class="att-go">${I("arrow", 13)}</span></button>`).join("")}</div>` : "";
  return `<div class="assess-item">${head}${list}</div>`;
}
const routeFor = (kind, id) => `#/${routeOf(kind)}/play~${id}`;
A.qopen = a => {
  const [kind, id] = a.split(":"), q = (kind == "quiz" ? D.quiz : D.mock).find(x => x.id == id); if (!q) return;
  const t = attemptsOf(kind, +id);
  if (!t.length) { location.hash = routeFor(kind, id); return }
  const best = Math.max(...t.map(x => +x.score_pct)), last = t[t.length - 1], used = q.attempts_allowed && t.length >= q.attempts_allowed;
  modal(`<div class="submit-dialog att-dialog"><span class="tag c3">Already attempted</span><h2>${esc(q.title)}</h2>
    <p class="mut">You have attempted this ${t.length} time${t.length == 1 ? "" : "s"}. Best score <b>${Math.round(best)}%</b>, last score <b>${Math.round(+last.score_pct)}%</b>.${used ? " You have used all the attempts allowed." : ` A new attempt is saved as <b>Result ${t.length + 1}</b> below the earlier ones. Your old results stay.`}</p>
    <div class="row gap mt att-actions">${used ? "" : `<button class="btn" data-act="qgo" data-a="${kind}:${id}">Attempt again</button>`}<button class="btn sec" data-act="attview" data-a="${kind}:${last.id}">View last result</button><button class="btn ghost" data-act="mclose">Cancel</button></div></div>`);
};
A.qgo = a => { const [kind, id] = a.split(":"); closeModal(); location.hash = routeFor(kind, id) };
A.attview = a => { const [kind, id] = a.split(":"); closeModal(); location.hash = `#/${routeOf(kind)}/view~${id}` };
function assessmentChapterSummary(c, i, badgeHtml, count, type) {
  const unit = type === "quiz" ? "Chapter practice" : "Chapter assessment";
  const plural = type === "quiz" ? (count === 1 ? "quiz" : "quizzes") : (count === 1 ? "mock" : "mocks");
  return `<summary class="assessment-chapter-summary">
    <span class="assessment-chapter-index">${String(i + 1).padStart(2, "0")}</span>
    <span class="assessment-chapter-name"><b title="${esc(c.name)}">${esc(c.name)}</b><small>${esc(c.unit || unit)}</small></span>
    <span class="assessment-chapter-meta">${badgeHtml}<span class="assessment-chapter-count">${count} ${plural}</span></span>
    <span class="assessment-chevron">${I("chev", 16)}</span>
  </summary>`;
}
/* a chapter that was asked for in the link opens by itself and scrolls into view */
function focusChapter() { if (!QS.ch) return; const d = $(".qch[open]"); if (d) setTimeout(() => d.scrollIntoView({ block: "start", behavior: CH.rm ? "auto" : "smooth" }), 60) }

function drawQuizzes() {
  const e = $("#qzb"); if (!e) return;
  const cs = sub(QS.sub), qs = D.quiz.filter(q => q.subject == QS.sub), subjQ = qs.filter(q => !q.chapter_id);
  const attempts = D.at.filter(x => x.kind == "quiz" && qs.some(q => q.id == x.ref_id));
  const chapterCount = cs.filter(c => qs.some(q => q.chapter_id == c.id)).length;
  const grp = (list) => LV.map(L => {
    const l = list.filter(q => levelOf(q) == L);
    return l.length ? `<div class="assessment-level-group${QS.lv == L ? " lv-focus" : ""}"><span class="tag lv-${L}">${L}</span><div class="assessment-row-list">${l.map(q => qrow(q, "quiz")).join("")}</div></div>` : "";
  }).join("");
  e.innerHTML = `<div class="assessment-overview quiz-overview">
      <div class="assessment-overview-copy"><span class="assessment-kicker">PRACTICE MODE</span><h2>Build your confidence, one question at a time.</h2><p>Choose a subject quiz or open a chapter to practise by difficulty. Every attempt is saved, and you can open its result any time.</p></div>
      <div class="assessment-stats"><div><b>${qs.length}</b><span>Available quizzes</span></div><div><b>${chapterCount}</b><span>Chapters covered</span></div><div><b>${attempts.length}</b><span>Attempts made</span></div></div>
    </div>
    <section class="assessment-feature"><div class="assessment-section-heading"><div><span class="assessment-kicker">START HERE</span><h3>${I("quiz", 18)} Whole ${esc(QS.sub)} quizzes</h3><p class="mut sm">A subject-wide practice set across the syllabus.</p></div><span class="assessment-count">${subjQ.length} set${subjQ.length == 1 ? "" : "s"}</span></div>
      ${subjQ.length ? `<div class="assessment-levels">${grp(subjQ)}</div>` : '<div class="assessment-empty">No subject-level quiz has been added yet. Choose a chapter below to keep practising.</div>'}
    </section>
    <div class="assessment-section-heading assessment-chapter-heading"><div><span class="assessment-kicker">FOCUSED PRACTICE</span><h3>Chapter-wise quizzes</h3><p class="mut sm">Clear the required score at each difficulty to build chapter mastery.</p></div><span class="assessment-count">${cs.length} chapters</span></div>
    <div class="chl assessment-chapters">${cs.map((c, i) => {
      const own = qs.filter(q => q.chapter_id == c.id), s = LN.st(c.id), body = grp(own);
      return `<details class="card acc qch assessment-chapter"${QS.ch == c.id ? " open" : ""}>${assessmentChapterSummary(c, i, badge(s.badge, true), own.length, "quiz")}<div class="assessment-chapter-body">${body || '<p class="assessment-empty">Quizzes for this chapter are coming soon.</p>'}</div></details>`;
    }).join("")}</div>`;
  focusChapter();
}

/* ---------- mocks ---------- */
V.mocks = a => {
  const o = enterAssess(a); if (o.play || o.view) return playShell("mock");
  return `<div class="pg assessment-page mock-page"><div class="assessment-page-heading">${pgh("Mock tests", "Timed chapter and full-subject papers, with review after each attempt.", `<select class="in auto" data-act="mksub" aria-label="Choose subject">${S.map(s => `<option${s == QS.sub ? " selected" : ""}>${s}</option>`).join("")}</select>`)}</div><div id="mkb"></div></div>`;
};
AF.mocks = a => { const o = parseAssess(a); if (o.play) return startPlay("mock", o.play); if (o.view) return viewAttempt("mock", o.view); drawMocks(); };
A.mksub = (a, el) => { location.hash = "#/mocks/" + encodeURIComponent(el.value) };
function drawMocks() {
  const e = $("#mkb"); if (!e) return;
  const ms = D.mock.filter(m => m.subject == QS.sub), full = ms.filter(m => m.kind == "full").sort((a, b) => a.pos - b.pos);
  const chapterMocks = ms.filter(m => m.kind != "full"), attempts = D.at.filter(x => x.kind == "mock" && ms.some(m => m.id == x.ref_id));
  e.innerHTML = `<div class="assessment-overview mock-overview">
      <div class="assessment-overview-copy"><span class="assessment-kicker">EXAM PRACTICE</span><h2>Practise under time. Learn from every attempt.</h2><p>Take a full subject paper or focus on one chapter. Every score and mistake is saved, and you can reopen any result.</p></div>
      <div class="assessment-stats"><div><b>${ms.length}</b><span>Available papers</span></div><div><b>${full.length}</b><span>Full mocks</span></div><div><b>${attempts.length}</b><span>Attempts made</span></div></div>
    </div>
    <section class="assessment-feature mock-feature"><div class="assessment-section-heading"><div><span class="assessment-kicker">FULL-LENGTH PRACTICE</span><h3>${I("clock", 18)} Full ${esc(QS.sub)} mocks</h3><p class="mut sm">Sit the paper in one focused session, just like an exam.</p></div><span class="assessment-count">${full.length} paper${full.length == 1 ? "" : "s"}</span></div>
      ${full.length ? `<div class="assessment-row-list">${full.map(m => qrow(m, "mock")).join("")}</div>` : '<div class="assessment-empty">No full mock has been added for this subject yet.</div>'}
    </section>
    <div class="assessment-section-heading assessment-chapter-heading"><div><span class="assessment-kicker">CHAPTER PRACTICE</span><h3>Chapter-wise mocks</h3><p class="mut sm">Aim for at least ${th().mock}% in each counted chapter mock.</p></div><span class="assessment-count">${sub(QS.sub).length} chapters</span></div>
    <div class="chl assessment-chapters">${sub(QS.sub).map((c, i) => {
      const l = chapterMocks.filter(m => m.chapter_id == c.id).sort((a, b) => a.pos - b.pos);
      return `<details class="card acc qch assessment-chapter"${QS.ch == c.id ? " open" : ""}>${assessmentChapterSummary(c, i, badge(LN.st(c.id).badge, true), l.length, "mock")}<div class="assessment-chapter-body">${l.length ? `<div class="assessment-row-list">${l.map(m => qrow(m, "mock")).join("")}</div>` : '<p class="assessment-empty">Mocks for this chapter are coming soon.</p>'}</div></details>`;
    }).join("")}</div>`;
  focusChapter();
}

/* ---------- play (quiz or mock, scored on the server) ---------- */
function playShell(kind) {
  const isMock = kind == "mock";
  return `<div class="pg assessment-page assessment-player ${isMock ? "mock-player" : "quiz-player"}">
    <a class="assessment-back" id="pback" href="#/${isMock ? "mocks" : "quizzes"}">${I("arrow", 15)} Back to ${isMock ? "mocks" : "quizzes"}</a>
    <div class="assessment-player-intro" id="playerIntro"><span class="assessment-kicker">${isMock ? "TIMED MOCK" : "QUICK PRACTICE"}</span><h1>${isMock ? "Preparing your mock test" : "Preparing your quiz"}</h1><p class="mut">Loading your questions and setting up your session…</p></div>
    <div id="play" class="assessment-play mt"><div class="skel"></div><div class="skel s2"></div></div>
  </div>`;
}
async function startPlay(kind, id) {
  if (PLAY && PLAY.tm) clearInterval(PLAY.tm);
  const meta = (kind == "quiz" ? D.quiz : D.mock).find(x => x.id == id), box = $("#play"); if (!box) return;
  if (!meta) { box.innerHTML = '<div class="card"><h3>Not found</h3><p class="mut">This one is no longer available.</p></div>'; return }
  const back = $("#pback"); if (back) back.href = listLink(kind, meta.chapter_id || "", meta.subject);
  const intro = $("#playerIntro");
  if (intro) intro.innerHTML = `<span class="assessment-kicker">${kind == "quiz" ? "QUICK PRACTICE" : "TIMED MOCK"}</span><h1>${esc(meta.title)}</h1><p class="mut">${esc(meta.subject || "Class 10 CBSE")} <span>·</span> ${kind == "quiz" ? esc(levelOf(meta)) + " quiz" : "Mock test"} <span>·</span> ${+meta.mins || (kind == "quiz" ? 15 : 60)} minutes</p>`;
  const gate = (await sb.rpc("assessment_gate", { p_kind: kind, p_id: id })).data;
  if (gate && gate.ok === false && gate.error && gate.error !== "login") {
    const msg = gate.error == "locked" ? "Finish this chapter's theory first. Tick Notes or Videos as completed on the chapter page, then this " + kind + " opens." : gate.error == "attempts_exhausted" ? "You have used all " + gate.allowed + " allowed attempt" + (gate.allowed > 1 ? "s" : "") + " for this " + kind + "." : "This " + kind + " is not available.";
    box.innerHTML = `<div class="assessment-empty-state"><span>${I("lock", 26)}</span><h3>${gate.error == "locked" ? "Locked until theory is done" : "Not available"}</h3><p class="mut">${esc(msg)}</p><a class="btn sec" href="#/subject/${encodeURIComponent(meta.subject)}">Back to chapters</a></div>`; return;
  }
  const r = await sb.rpc("quiz_start", { p_kind: kind, p_id: id }), qs = r.data || [];
  if (r.error || !Array.isArray(qs) || !qs.length) {
    box.innerHTML = `<div class="assessment-empty-state"><span>${I("book", 26)}</span><h3>${r.error ? "Could not load this assessment" : "No questions yet"}</h3><p class="mut">${r.error ? "Please refresh and try again. If this keeps happening, contact your teacher." : "The admin has not added questions here yet."}</p><a class="btn sec" href="#/${kind == "quiz" ? "quizzes" : "mocks"}/${encodeURIComponent(meta.subject)}">Back to ${kind == "quiz" ? "quizzes" : "mocks"}</a></div>`;
    return;
  }
  PLAY = { kind, meta, qs, i: 0, picks: {}, flags: {}, t0: Date.now(), left: (meta.mins || 15) * 60, done: false, tm: null, sk: "ch_play_" + kind + "_" + id + "_" + (D.user ? D.user.id : "") };
  /* a refresh or a dropped connection must not lose the attempt: picks, flags and the clock are restored */
  try { const sv = JSON.parse(sessionStorage.getItem(PLAY.sk) || "null"); if (sv && sv.t0 && Date.now() - sv.t0 < (meta.mins || 15) * 60000) { PLAY.picks = sv.picks || {}; PLAY.flags = sv.flags || {}; PLAY.i = Math.min(qs.length - 1, sv.i || 0); PLAY.t0 = sv.t0; PLAY.left = Math.max(1, (meta.mins || 15) * 60 - Math.round((Date.now() - sv.t0) / 1000)); tt("Your earlier progress on this attempt was restored.") } } catch (e) { }
  const ses = (await sb.rpc("assessment_session", { p_kind: kind, p_id: id })).data; /* the deadline lives on the server: a reload cannot reset the clock */
  if (ses && ses.remaining != null) PLAY.left = Math.max(1, ses.remaining);
  CH.WR.reset(qs.filter(q => q.written).map(q => "q" + q.id));
  CH.WR.onchange = (key, typing) => { if (!typing && PLAY && !PLAY.done && $("#play .assessment-run-head")) drawPlay(); };
  drawPlay();
  clearInterval(PLAY.tm);
  PLAY.tm = setInterval(() => {
    const e = $("#ptm");
    if (!e || !PLAY || PLAY.done) { clearInterval(PLAY && PLAY.tm); return }
    PLAY.left--;
    const remain = Math.max(0, PLAY.left);
    e.textContent = Math.floor(remain / 60) + ":" + pad(remain % 60);
    const timer = e.closest(".mock-timer"); if (timer) timer.classList.toggle("is-urgent", remain <= 300);
    if (remain <= 0) A.psubmit2();
  }, 1000);
}
const savePlay = () => { const P = PLAY; if (!P || P.done || !P.sk) return; try { sessionStorage.setItem(P.sk, JSON.stringify({ picks: P.picks, flags: P.flags, i: P.i, t0: P.t0 })) } catch (e) { } };
const answeredCount = P => P.qs.filter(x => x.written ? CH.WR.has("q" + x.id) : P.picks[x.id] != null).length;
const qKind = q => q.written ? "WRITE YOUR ANSWER ON PAPER" : q.qtype == "numerical" ? "SOLVE, THEN CHOOSE THE ANSWER" : q.qtype == "case" ? "READ THE CASE, THEN CHOOSE" : "CHOOSE THE BEST ANSWER";
function qBody(q, P) {
  const mk = +q.marks || 1, tag = `<span class="tag wr-mk">${mk} mark${mk > 1 ? "s" : ""}</span>`;
  const cs = q.case_text ? `<div class="case-box"><b>Case</b><p>${esc(q.case_text)}</p></div>` : "";
  if (q.written) return `<div class="quiz-prompt">${qKind(q)} ${tag}</div>${cs}<h3 class="qq">${esc(q.q)}</h3>${CH.WR.box("q" + q.id)}<p class="mut sm">A photo of your page is marked step by step, like a board examiner. You can also type the answer.</p>`;
  return `<div class="quiz-prompt">${qKind(q)} ${mk > 1 ? tag : ""}</div>${cs}<h3 class="qq">${esc(q.q)}</h3>
        <div class="opts quiz-options">${q.options.map((t, j) => `<button class="opt quiz-option${P.picks[q.id] === j ? " sel" : ""}" data-act="ppick" data-a="${j}" aria-pressed="${P.picks[q.id] === j}"><b>${"ABCD"[j]}</b><span>${esc(t)}</span>${P.picks[q.id] === j ? '<span class="quiz-check">✓</span>' : ""}</button>`).join("")}</div>`;
}
function drawPlay() {
  const P = PLAY, box = $("#play"); if (!box || P.done) return; savePlay();
  const q = P.qs[P.i], ans = answeredCount(P), total = P.qs.length, pct = Math.round(ans / total * 100);
  const clock = Math.max(0, P.left), isMock = P.kind == "mock";
  box.innerHTML = `<div class="assessment-run-head">
      <div class="assessment-run-title"><span class="tag c0">${isMock ? "TIMED MOCK" : esc(levelOf(P.meta))}</span><span class="mut sm">${esc(P.meta.subject || "Class 10 CBSE")}</span></div>
      <div class="assessment-run-actions"><span class="mock-timer" id="ptmwrap">${I("clock", 15)}<b id="ptm">${Math.floor(clock / 60)}:${pad(clock % 60)}</b></span><button class="btn sm" data-act="psubmit">Submit ${isMock ? "mock" : "quiz"}</button></div>
      <div class="assessment-run-progress"><div class="row between"><span>${ans} of ${total} answered</span><b>${pct}%</b></div><div class="mock-progress"><i style="width:${pct}%"></i></div></div>
    </div>
    <div class="assessment-run-grid">
      <section class="qslide assessment-question"><div class="quiz-topline"><div><span class="tag">Question ${P.i + 1} of ${total}</span>${q.topic ? `<span class="quiz-topic">${esc(q.topic)}</span>` : ""}</div><div class="quiz-score"><b>${ans}</b><small>answered</small></div></div>
        <div class="quiz-progress"><i style="width:${pct}%"></i></div>${qBody(q, P)}
        <div class="assessment-question-nav"><button class="btn sec" data-act="pnav" data-a="-1"${P.i ? "" : " disabled"}>${I("arrow", 14)} Previous</button><button class="btn sec flagbtn${P.flags[q.id] ? " on" : ""}" data-act="pflag" aria-pressed="${!!P.flags[q.id]}" title="Mark this question to come back to it (F)">${P.flags[q.id] ? "⚑ Marked" : "⚐ Mark for review"}</button><span class="mut sm qhint">${(q.written ? CH.WR.has("q" + q.id) : P.picks[q.id] != null) ? "Answer saved" : q.written ? "Upload a photo or type it" : "Choose one answer"}</span><button class="btn" data-act="pnav" data-a="1"${P.i < total - 1 ? "" : " disabled"}>Next ${I("arrow", 14)}</button></div>
      </section>
      <aside class="qnav assessment-question-navbox"><div class="assessment-nav-head"><div><b>Question map</b><small>${ans} of ${total} answered</small></div><span class="assessment-nav-dot"></span></div><div class="qgrid">${P.qs.map((x, k) => `<button class="qn${k == P.i ? " cur" : ""}${P.flags[x.id] ? " flag" : ""}${(x.written ? CH.WR.has("q" + x.id) : P.picks[x.id] != null) ? " ans" : ""}" data-act="pgo" data-a="${k}" aria-label="Go to question ${k + 1}" aria-current="${k == P.i ? "step" : "false"}">${k + 1}</button>`).join("")}</div><div class="assessment-nav-legend"><span><i class="legend-current"></i>Current</span><span><i class="legend-answered"></i>Answered</span><span><i class="legend-empty"></i>Not answered</span><span><i class="legend-flag"></i>Marked</span></div><p class="mut sm">Move freely before submitting. Keys: A–D choose, ← → move, F mark.</p><button class="btn sec wide sm qsubmit-side" data-act="psubmit">Submit ${isMock ? "mock" : "quiz"}</button></aside>
    </div>`;
}
A.pflag = () => { const P = PLAY, q = P.qs[P.i]; if (P.flags[q.id]) delete P.flags[q.id]; else P.flags[q.id] = true; drawPlay() };
document.addEventListener("keydown", e => {
  const P = PLAY; if (!P || P.done || !$("#play .assessment-run-head") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest && e.target.closest("input,textarea,select,[contenteditable]")) return;
  const q = P.qs[P.i], k = e.key.toLowerCase();
  if (k === "arrowright") { A.pnav(1); e.preventDefault() } else if (k === "arrowleft") { A.pnav(-1); e.preventDefault() } else if (k === "f") A.pflag();
  else if (q && !q.written && q.options) { const j = "abcd".indexOf(k) >= 0 && k.length === 1 ? "abcd".indexOf(k) : ("1234".indexOf(k) >= 0 && k.length === 1 ? "1234".indexOf(k) : -1); if (j >= 0 && j < q.options.length) A.ppick(j) }
});
A.ppick = a => { const P = PLAY, q = P.qs[P.i]; P.picks[q.id] = +a; drawPlay() };
A.rvf = (a, el) => { const l = $("#rvl"); if (!l) return; l.dataset.f = a; $$(".rvf button").forEach(b => b.classList.toggle("on", b === el)) };
A.pnav = a => { PLAY.i = Math.max(0, Math.min(PLAY.qs.length - 1, PLAY.i + +a)); drawPlay() };
A.pgo = a => { PLAY.i = +a; drawPlay() };
A.psubmit = () => {
  const P = PLAY; if (!P || P.done) return; const un = P.qs.map((q, k) => [q, k]).filter(x => !(x[0].written ? CH.WR.has("q" + x[0].id) : P.picks[x[0].id] != null)), fl = P.qs.map((q, k) => [q, k]).filter(x => P.flags[x[0].id]);
  if (P.left > 0 && (un.length || fl.length)) {
    return modal(`<div class="submit-dialog"><span class="tag c3">Before you submit</span><h2>Ready to hand it in?</h2><p class="mut">${un.length ? `<b>${un.length}</b> question${un.length > 1 ? "s are" : " is"} still unanswered. ` : ""}${fl.length ? `<b>${fl.length}</b> marked for review.` : ""} You cannot change answers after submitting.</p><div class="sd-chips">${un.map(x => `<button class="qn" data-act="psdgo" data-a="${x[1]}">${x[1] + 1}</button>`).join("")}${fl.filter(x => !un.some(u => u[1] === x[1])).map(x => `<button class="qn flag" data-act="psdgo" data-a="${x[1]}">${x[1] + 1}</button>`).join("")}</div><div class="row gap mt"><button class="btn" data-act="mclose">Keep working</button><button class="btn sec" data-act="psubmit2">Submit anyway</button></div></div>`);
  }
  A.psubmit2();
};
A.psdgo = a => { closeModal(); PLAY.i = +a; drawPlay() };
A.psubmit2 = async () => {
  const P = PLAY; if (!P || P.done || P.submitting) return; closeModal(); P.submitting = true;
  P.done = true; clearInterval(P.tm); const box = $("#play"); box.innerHTML = '<div class="skel"></div><div class="skel s2"></div>';
  const r = await sb.rpc("quiz_submit", { p_kind: P.kind, p_id: P.meta.id, p_picks: P.picks, p_secs: Math.round((Date.now() - P.t0) / 1000) });
  const er = r.data && r.data.error, back = `#/${P.kind == "quiz" ? "quizzes" : "mocks"}/${encodeURIComponent(P.meta.subject)}`;
  if (er == "already_submitted") { try { sessionStorage.removeItem(P.sk) } catch (e) { } box.innerHTML = `<div class="assessment-empty-state"><span>${I("check", 26)}</span><h3>Already submitted</h3><p class="mut">This attempt was already saved (maybe from another tab). It was not counted twice.</p><a class="btn sec" href="${back}">Back</a></div>`; await CH.who(); return; }
  if (er == "locked" || er == "attempts_exhausted" || er == "no_session") { P.submitting = false; box.innerHTML = `<div class="assessment-empty-state"><span>${I("lock", 26)}</span><h3>Could not save this attempt</h3><p class="mut">${er == "locked" ? "Theory for this chapter is not marked complete yet." : er == "attempts_exhausted" ? "No attempts left." : "This session was closed. Start it again."}</p><a class="btn sec" href="${back}">Back</a></div>`; return; }
  if (r.error || !r.data || r.data.error) { P.done = false; P.submitting = false; savePlay(); drawPlay(); return tt("Could not submit. Try again") }
  try { sessionStorage.removeItem(P.sk) } catch (e) { }
  if (r.data.late) tt("Submitted after the time limit. It is saved but does not count towards your chapter badge.");
  await CH.who(); await CH.afterAttempt(r.data, P.kind, P.meta);
  try { if (r.data.attempt_id) history.replaceState(null, "", "#/" + routeOf(P.kind) + "/view~" + r.data.attempt_id) } catch (e) { }
  if ((r.data.written || []).length) return markAll(r.data, P);
  showResult(r.data, P);
};
CH.afterAttempt = async function () { };
/* ---------- AI marking of uploaded written answers ---------- */
function markingHtml(P) {
  const w = P.wr, W = w.res.written, failed = W.filter(q => w.err[q.id]), left = W.filter(q => !w.items[q.id] && !w.err[q.id]).length;
  return `<div class="assessment-results"><section class="card wr-marking"><span class="assessment-kicker">MARKING YOUR WRITTEN ANSWERS</span><h2>${left ? "Marking like a CBSE examiner…" : failed.length ? "Some answers need another try" : "Done"}</h2><p class="mut">Your multiple-choice part is already saved. Each written answer is checked step by step. This takes a few seconds per question.</p>
    <div class="wr-mlist">${W.map((q, i) => { const it = w.items[q.id], er = w.err[q.id]; return `<div class="wr-mrow${it ? " done" : er ? " err" : w.cur == q.id ? " now" : ""}"><b>${i + 1}</b><span>${esc(q.q).slice(0, 110)}</span><em>${it ? CH.WR.fmt(it.got) + " / " + CH.WR.fmt(it.marks) : er ? "Needs retry" : w.cur == q.id ? "Marking…" : "Waiting"}</em>${er ? `<small>${esc(er)}</small>` : ""}</div>` }).join("")}</div>
    ${failed.length ? `<div class="row gap mt"><button class="btn" data-act="wrretry">Retry ${failed.length} answer${failed.length > 1 ? "s" : ""}</button><button class="btn sec" data-act="wrfinish">See results without ${failed.length > 1 ? "them" : "it"}</button></div><p class="mut sm">A photo that is blurry or cut off cannot be marked. Go back to the question, retake it in good light and retry.</p>` : ""}</section></div>`;
}
async function markOne(q, P) {
  const w = P.wr, key = "q" + q.id, box = () => { const b = $("#play"); if (b && P.wr === w) b.innerHTML = markingHtml(P) };
  delete w.err[q.id]; w.cur = q.id; box();
  try {
    const j = await CH.WR.mark(Object.assign({ mode: "db", attemptId: w.res.attempt_id, qid: q.id }, CH.WR.has(key) ? CH.WR.payload(key) : { skip: true }));
    w.items[q.id] = j.item; w.res = Object.assign({}, w.res, { score_pct: j.attempt.score_pct, correct: j.attempt.correct, total: j.attempt.total });
  } catch (e) {
    if (e.code == "unreadable") { try { const j = await CH.WR.mark({ mode: "db", attemptId: w.res.attempt_id, qid: q.id, skip: true, note: e.message }); w.items[q.id] = j.item; w.res = Object.assign({}, w.res, { score_pct: j.attempt.score_pct, correct: j.attempt.correct, total: j.attempt.total }); tt("One photo could not be read, so it scored 0. Photograph it flat, in good light, next time.") } catch (e2) { w.err[q.id] = e2.message || "Could not save" } }
    else w.err[q.id] = e.message || "Could not mark this answer";
  }
  w.cur = null; box();
}
async function markAll(res, P) {
  P.wr = { res, items: {}, err: {}, cur: null };
  const b = $("#play"); if (b) b.innerHTML = markingHtml(P);
  for (const q of res.written) await markOne(q, P);
  await afterMarking(P);
}
async function afterMarking(P) {
  const w = P.wr; if (!w || w.res.written.some(q => w.err[q.id])) return;
  await CH.who(); showResult(Object.assign({}, w.res, { wr_items: w.res.written.map(q => w.items[q.id]).filter(Boolean) }), P);
}
A.wrretry = async () => { const P = PLAY; if (!P || !P.wr) return; for (const q of P.wr.res.written.filter(x => P.wr.err[x.id])) await markOne(q, P); await afterMarking(P) };
A.wrfinish = async () => { const P = PLAY; if (!P || !P.wr) return; await CH.who(); const w = P.wr; showResult(Object.assign({}, w.res, { wr_items: w.res.written.map(q => w.items[q.id]).filter(Boolean) }), P) };

function ring(p, col) { const c = 2 * Math.PI * 52; return `<div class="ringw big"><svg viewBox="0 0 120 120"><circle class="rb" cx="60" cy="60" r="52"/><circle class="rf rfa" cx="60" cy="60" r="52" style="stroke:${col};--c:${c};--o:${c * (1 - p / 100)}"/></svg><div class="rn"><b data-n="${Math.round(p)}">0</b><span>%</span></div></div>` }
LN.ring = ring;
/* ---------- result screen (live after submit, or reopened from the saved results) ---------- */
const STAT = { right: ["Right", "check"], wrong: ["Wrong", "x"], skipped: ["Skipped", ""] };
const stI = n => n ? I(n, 13) : "–";
const statOf = x => x.status || (x.picked != null && +x.picked < 0 ? "skipped" : x.ok ? "right" : "wrong");
const mmss = s => { s = Math.max(0, Math.round(+s || 0)); return Math.floor(s / 60) + ":" + pad(s % 60) };
function listLink(kind, ch, subj) { return `#/${routeOf(kind)}/${encodeURIComponent(subj || QS.sub)}${ch ? "~" + ch : ""}` }
function showResult(r, P) {
  const box = $("#play"); if (!box) return;
  const p = +r.score_pct || 0, c = p >= 85 ? "var(--ok)" : p >= 60 ? "var(--bl)" : "var(--bad)";
  const mcq = (r.review || []).map(x => Object.assign({}, x, { status: statOf(x) }));
  /* written questions join the same overview: skipped, partly right, right. Their step-wise detail stays in the panel below too. */
  const wl = r.written && r.written.length ? r.written.map(w => ({ id: w.id, q: w.q, marks: w.marks, topic: w.topic })) : (r.wr_items || []).map(it => ({ id: it.qid, q: it.q, marks: it.marks, topic: it.topic }));
  const wit = wl.map(w => { const it = (r.wr_items || []).find(z => String(z.qid) == String(w.id)), skipped = CH.WR.isSkipped(it);
    const got = it ? +it.got || 0 : 0, mk = +w.marks || (it && +it.marks) || 1, status = skipped ? "skipped" : got >= mk - 1e-9 ? "right" : "wrong";
    return { written: true, q: w.q, topic: w.topic, marks: mk, got, it, status, label: !it ? "Not marked" : skipped ? "Skipped" : got >= mk - 1e-9 ? "Right" : got > 0 ? "Partly right" : "Wrong" } });
  const items = mcq.concat(wit);
  const n = { right: items.filter(x => x.status == "right").length, wrong: items.filter(x => x.status == "wrong").length, skipped: items.filter(x => x.status == "skipped").length };
  RV = { items, f: "all", i: 0, legacy: !!r.legacy, n };
  const tp = Object.entries(r.topics || {}).map(x => [x[0], x[1].c, x[1].t]).sort((a, b) => (a[2] ? a[1] / a[2] : 0) - (b[2] ? b[1] / b[2] : 0));
  const ch = r.chapter_id ? chap(r.chapter_id) : null, s = ch ? LN.st(ch.id) : null;
  const msg = p >= 90 ? "Excellent work. You are at mastery level." : p >= 70 ? "Good work. Close a few gaps and keep it steady." : p >= 50 ? "You are getting there. Use the review below to pick your next topics." : "Every attempt teaches you something. Go through the explanations, then try again.";
  const kindName = P.kind == "quiz" ? levelOf(P.meta) + " quiz" : "Mock test";
  const no = r.attempt_id ? attemptsOf(P.kind, P.meta.id || r.ref_id).findIndex(x => x.id == r.attempt_id) + 1 : 0;
  const answered = items.length ? n.right + n.wrong : null, unit = r.written_max ? "marks" : "correct";
  const fact = (v, l, t) => `<span class="rf-chip ${t || ""}"><b>${v}</b><small>${l}</small></span>`;
  const topicHtml = tp.length ? tp.map((t, i) => { const pc = t[2] ? Math.round(t[1] / t[2] * 100) : 0; return `<div class="tpr wa" style="--i:${i}"><div class="tpr-h"><span>${esc(t[0])}</span><b class="${pcTone(pc)}">${t[1]}/${t[2]}</b></div><div class="prog"><i style="--w:${pc}%"></i></div></div>` }).join("") : '<p class="mut sm">No topics are tagged in this paper yet.</p>';
  const listHref = listLink(P.kind, ch ? ch.id : "", r.subject || (P.meta && P.meta.subject));
  const allowed = P.meta && P.meta.attempts_allowed ? attemptsOf(P.kind, P.meta.id).length >= P.meta.attempts_allowed : false;
  box.innerHTML = `<div class="assessment-results rs2">
    <section class="assessment-result-hero card rs2-hero">
      <div class="assessment-result-ring">${ring(p, c)}</div>
      <div class="assessment-result-copy"><span class="assessment-kicker">${no ? "RESULT " + no + " · " : ""}${esc(kindName).toUpperCase()}${P.past && r.created_at ? " · " + esc(whenOf(r.created_at)).toUpperCase() : ""}</span><h2>${esc(r.title || (P.meta && P.meta.title) || "Result")}</h2><p class="mut">${r.correct} of ${r.total} ${unit}. ${msg}</p>
        <div class="rf-chips">${fact(Math.round(p) + "%", "Score", pcTone(p))}${fact(r.correct + "/" + r.total, r.written_max ? "Marks" : "Correct")}${items.length && !r.legacy ? fact(n.wrong, "Wrong", n.wrong ? "b" : "") + fact(n.skipped, "Skipped", n.skipped ? "p" : "") : ""}${r.seconds ? fact(mmss(r.seconds), "Time taken") : ""}</div>
        ${s ? `<div class="bdrow">${badge(s.badge)}<p class="mut sm">${s.complete ? "Chapter complete." : esc(E.BADGES[s.badge].tip)}</p></div>` : ""}${r.late ? '<p class="note sm">Submitted after the time limit, so it does not count towards the chapter badge.</p>' : ""}
      </div>
    </section>
    <div class="rs2-grid">
      <div class="rs2-side">
        <section class="card inner rs2-card"><div class="assessment-panel-heading"><div><span class="assessment-kicker">YOUR PERFORMANCE</span><h3>Accuracy by topic</h3></div></div>${topicHtml}</section>
        <section class="card inner rs2-card"><div class="assessment-panel-heading"><div><span class="assessment-kicker">QUESTION MAP</span><h3>Every question</h3></div></div><div class="rq-map" id="rqmap"></div>
          <div class="rq-legend"><span><i class="st-right"></i>Right</span><span><i class="st-wrong"></i>Wrong</span><span><i class="st-skipped"></i>Skipped</span></div></section>
      </div>
      <section class="card inner rs2-card rs2-review"><div class="assessment-panel-heading"><div><span class="assessment-kicker">LEARN FROM IT</span><h3>Question review</h3><p class="mut sm">Use the arrows (or the ← → keys) to move between questions.</p></div></div>
        <div class="rq-filter" id="rqf"></div><div id="rqbox"></div></section>
    </div>
    ${r.wr_items && r.wr_items.length ? CH.WR.panel(r.wr_items, "Step-wise marking of your written answers") : ""}
    <div class="assessment-result-actions">${allowed ? "" : `<button class="btn" data-act="qgo" data-a="${P.kind}:${P.meta.id}">${I("clock", 15)} Attempt again</button>`}<a class="btn sec" href="${listHref}">${I("arrow", 15)} All ${P.kind == "quiz" ? "quizzes" : "mocks"}${ch ? " of this chapter" : ""}</a><a class="btn sec" href="#/analytics">${I("chart", 15)} See analytics</a>${ch ? `<a class="btn sec" href="#/subject/${encodeURIComponent(ch.subject)}">Back to chapters</a>` : ""}</div>
  </div>`;
  drawReview();
  animateBars(box); $$(".rfa", box).forEach(e => { e.getBoundingClientRect(); e.style.strokeDashoffset = e.style.getPropertyValue("--o") }); $$(".rn b[data-n]", box).forEach(b => tween(b, +b.dataset.n, 1100));
  if (!CH.rm) box.classList.add("pop");
}
const rqView = () => RV.items.map((x, k) => [x, k]).filter(z => RV.f == "all" || z[0].status == RV.f);
function drawReview() {
  const R = RV, fb = $("#rqf"), bx = $("#rqbox"), mp = $("#rqmap"); if (!R || !bx) return;
  const view = rqView(); if (R.i >= view.length) R.i = Math.max(0, view.length - 1);
  const cur = view[R.i], chip = (f, l, k) => `<button type="button" class="${R.f == f ? "on" : ""}" data-act="rqf" data-a="${f}"${k === 0 ? " disabled" : ""}>${l}${k != null ? ` <em>${k}</em>` : ""}</button>`;
  fb.innerHTML = chip("all", "All", R.items.length) + chip("wrong", "Wrong", R.n.wrong) + chip("right", "Right", R.n.right) + chip("skipped", "Skipped", R.n.skipped);
  mp.innerHTML = R.items.length ? R.items.map((x, k) => `<button type="button" class="rq-dot st-${x.status}${cur && cur[1] == k ? " cur" : ""}" data-act="rqg" data-a="${k}" aria-label="Question ${k + 1}, ${STAT[x.status][0]}">${k + 1}</button>`).join("") : '<p class="mut sm">Nothing to show.</p>';
  if (!R.items.length) { bx.innerHTML = `<div class="assessment-empty-state rq-empty"><span>${I("book", 24)}</span><h3>No question review was saved</h3><p class="mut">${R.legacy ? "This attempt was taken before reviews were saved." : "This paper has no multiple-choice questions to review."}</p></div>`; return }
  if (!cur) { bx.innerHTML = `<div class="assessment-empty-state rq-empty"><span>${I("check", 24)}</span><h3>Nothing here</h3><p class="mut">${R.f == "wrong" ? "No wrong answers in this attempt. Well done." : R.f == "skipped" ? "You did not skip any question." : "No questions in this group."}</p></div>`; return }
  const x = cur[0], k = cur[1], st = STAT[x.status], mk = +x.marks || 1;
  if (x.written) {
    const full = x.it ? CH.WR.itemHtml(x.it) : `<p class="rq-q">${esc(x.q)}</p><p class="rq-note">This written answer was not marked.</p>`;
    bx.innerHTML = `<article class="rq-card st-${x.status}"><div class="rq-top"><span class="tag">Question ${k + 1} of ${R.items.length}</span><span class="rq-st st-${x.status}">${stI(st[1])} ${x.label || st[0]}</span><span class="tag c3">Written answer</span>${x.topic ? `<span class="rq-topic">${esc(x.topic)}</span>` : ""}<span class="tag wr-mk">${x.got != null ? CH.WR.fmt(x.got) + " / " : ""}${CH.WR.fmt(mk)} marks</span></div>${x.status == "skipped" ? '<p class="rq-note">You did not upload or type an answer. Full steps and the model answer are below.</p>' : ""}${full}</article>
    <div class="rq-nav"><button class="btn sec" data-act="rqn" data-a="-1"${R.i ? "" : " disabled"}>${I("arrow", 14)} Previous</button><span class="mut sm">${R.i + 1} of ${view.length}${R.f == "all" ? "" : " " + R.f}</span><button class="btn" data-act="rqn" data-a="1"${R.i < view.length - 1 ? "" : " disabled"}>Next ${I("arrow", 14)}</button></div>`;
    return;
  }
  bx.innerHTML = `<article class="rq-card st-${x.status}">
      <div class="rq-top"><span class="tag">Question ${k + 1} of ${R.items.length}</span><span class="rq-st st-${x.status}">${stI(st[1])} ${x.label || st[0]}</span>${x.topic ? `<span class="rq-topic">${esc(x.topic)}</span>` : ""}${mk > 1 ? `<span class="tag wr-mk">${mk} marks</span>` : ""}</div>
      ${x.case_text ? `<div class="case-box"><b>Case</b><p>${esc(x.case_text)}</p></div>` : ""}
      <h4 class="rq-q">${esc(x.q)}</h4>
      <div class="rq-opts">${(x.options || []).map((t, j) => { const isA = j == +x.answer, isP = j == +x.picked; return `<div class="rq-o${isA ? " is-right" : isP ? " is-wrong" : ""}"><b>${"ABCD"[j]}</b><span>${esc(t)}</span>${isA ? '<em class="rq-tagr">Correct answer</em>' : isP ? '<em class="rq-tagw">Your answer</em>' : ""}</div>` }).join("")}</div>
      ${x.status == "skipped" ? '<p class="rq-note">You did not answer this question.</p>' : ""}
      ${x.why ? `<div class="rq-why"><b>Why</b><p>${esc(x.why)}</p></div>` : '<p class="mut sm">No explanation was added for this question.</p>'}
    </article>
    <div class="rq-nav"><button class="btn sec" data-act="rqn" data-a="-1"${R.i ? "" : " disabled"}>${I("arrow", 14)} Previous</button><span class="mut sm">${R.i + 1} of ${view.length}${R.f == "all" ? "" : " " + R.f}</span><button class="btn" data-act="rqn" data-a="1"${R.i < view.length - 1 ? "" : " disabled"}>Next ${I("arrow", 14)}</button></div>`;
}
A.rqf = a => { if (!RV) return; RV.f = a; RV.i = 0; drawReview() };
A.rqn = a => { if (!RV) return; const m = rqView().length; RV.i = Math.max(0, Math.min(m - 1, RV.i + +a)); drawReview() };
A.rqg = a => { if (!RV) return; RV.f = "all"; RV.i = +a; drawReview(); const b = $("#rqbox"); if (b && innerWidth < 900) b.scrollIntoView({ block: "nearest", behavior: "smooth" }) };
document.addEventListener("keydown", e => {
  if (!RV || !$("#rqbox") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest && e.target.closest("input,textarea,select,[contenteditable]")) return;
  if (e.key == "ArrowRight") { A.rqn(1); e.preventDefault() } else if (e.key == "ArrowLeft") { A.rqn(-1); e.preventDefault() }
});
/* open a saved result (older attempts without a saved review fall back to their saved mistakes) */
async function viewAttempt(kind, id) {
  if (PLAY && PLAY.tm) clearInterval(PLAY.tm); PLAY = null;
  const box = $("#play"); if (!box) return;
  if (!D.user) { box.innerHTML = `<div class="assessment-empty-state"><span>${I("lock", 26)}</span><h3>Log in to see your results</h3><a class="btn" href="#/login/login">Log in</a></div>`; return }
  const a = D.at.find(x => x.id == id && x.kind == kind);
  if (!a) { box.innerHTML = `<div class="assessment-empty-state"><span>${I("book", 26)}</span><h3>Result not found</h3><p class="mut">This attempt is not on your account.</p><a class="btn sec" href="#/${routeOf(kind)}/${encodeURIComponent(QS.sub)}">Back</a></div>`; return }
  const meta = (kind == "quiz" ? D.quiz : D.mock).find(x => x.id == a.ref_id) || { id: a.ref_id, title: a.title, subject: a.subject, level: a.level, mins: 0 };
  const back = $("#pback"); if (back) back.href = listLink(kind, a.chapter_id || "", a.subject);
  const intro = $("#playerIntro"); if (intro) intro.innerHTML = `<span class="assessment-kicker">${kind == "quiz" ? "SAVED RESULT" : "SAVED RESULT · MOCK"}</span><h1>${esc(a.title || meta.title)}</h1><p class="mut">${esc(a.subject || "Class 10 CBSE")} <span>·</span> ${esc(whenOf(a.created_at))}</p>`;
  box.innerHTML = '<div class="skel"></div><div class="skel s2"></div>';
  const [rv, ms, wr] = await Promise.all([
    sb.from("attempt_reviews").select("review,written").eq("attempt_id", id).maybeSingle(),
    sb.from("mistakes").select("q,options,answer,picked,why,topic,qtype").eq("attempt_id", id).order("id"),
    sb.from("answer_reviews").select("items").eq("attempt_id", id).maybeSingle()]);
  let review = rv.data && Array.isArray(rv.data.review) ? rv.data.review : [], legacy = false;
  if (!review.length) { legacy = true; review = (ms.data || []).map(m => ({ q: m.q, options: m.options, answer: m.answer, picked: m.picked, why: m.why, topic: m.topic, qtype: m.qtype, ok: false, status: +m.picked < 0 ? "skipped" : "wrong" })) }
  showResult({ attempt_id: id, ref_id: a.ref_id, created_at: a.created_at, score_pct: a.score_pct, correct: a.correct, total: a.total, review, legacy, topics: a.topics, chapter_id: a.chapter_id, subject: a.subject, level: a.level, title: a.title, seconds: a.seconds, late: a.late, written_max: a.written_max, written: rv.data && Array.isArray(rv.data.written) ? rv.data.written : [], wr_items: wr.data && Array.isArray(wr.data.items) ? wr.data.items : [] }, { kind, meta, past: true });
  if (legacy && review.length) box.querySelector("#rqbox").insertAdjacentHTML("beforebegin", '<p class="note sm">This is an older attempt. Only the questions you got wrong or skipped were saved.</p>');
}

/* ---------- bundled 2023–2026 PYQ archive + saved historical additions ---------- */
const PYQ_FROM = 2023, PYQ_TO = 2026, PYQ_PAGE = 1000;
let PYQ = null, PYQ_LOADING = null, PYQ_ERROR = "", PYQ_AI = {}, PYQ_META = null, PYQ_BUNDLE_ERROR = "", PYQ_DB_ERROR = "";
const yearList = () => [2023, 2024, 2025, 2026];
const normPYQ = value => String(value || "").toLocaleLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function cleanTopic(value) {
  let t = String(value || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const subjectAliases = [...new Set(["mathematics", "maths", "math", "science", "social science", "social studies", "sst", "english", "hindi", "physics", "chemistry", "biology", "history", "geography", "political science", "economics", "environmental science", "computer applications", "information technology", "artificial intelligence", ...S.map(s => s.toLowerCase())])].sort((a, b) => b.length - a.length);
  let stripped = true;
  while (stripped && t) {
    stripped = false;
    const low = t.toLowerCase();
    for (const a of subjectAliases) {
      if (low === a) return "";
      if (low.startsWith(a) && /^\s*[:\-–|/]\s*/.test(t.slice(a.length))) {
        t = t.slice(a.length).replace(/^\s*[:\-–|/]\s*/, "").trim(); stripped = true; break;
      }
    }
  }
  if (!t || /^(all subjects?|general|unknown|none|n\/a|topic|chapter)$/i.test(t)) return "";
  return t.slice(0, 100);
}
function variantOptions(subject, selected, action) {
  const variants = subject === "Mathematics" ? ["Basic", "Standard"] : subject === "Hindi" ? ["Course A", "Course B"] : [];
  if (!variants.length) return "";
  return `<select class="in auto" data-act="${action}" aria-label="Paper variant"><option value=""${!selected ? " selected" : ""}>All variants</option>${variants.map(v => `<option value="${esc(v)}"${v === selected ? " selected" : ""}>${esc(v)}</option>`).join("")}</select>`;
}
function chapterNameOf(r) {
  if (r.chapter_id != null) { const c = chap(r.chapter_id); if (c) return c.name; }
  return String(r.chapter_name || r.chapter || "").trim();
}
function archiveChapterName(subject, rawChapter, rawTopic) {
  const chapter = String(rawChapter || "").trim();
  const topic = String(rawTopic || "").trim();
  const n = normPYQ(chapter), t = normPYQ(topic);
  const chapters = sub(subject);
  // English archive headings can be book sections rather than individual lessons.
  // Resolve a named lesson from the question topic before accepting the broad section.
  if (subject !== "English" || n !== normPYQ("Footprints Without Feet")) {
    const exact = chapters.find(c => normPYQ(c.name) === n);
    if (exact) return exact.name;
  }

  if (subject === "Science" && n === normPYQ("Light: Reflection and Refraction")) return "Light - Reflection and Refraction";
  if (subject === "Mathematics" && n === normPYQ("Arithmetic Progression")) return "Arithmetic Progressions";

  if (subject === "English") {
    const aliases = [
      ["nelson mandela", "Nelson Mandela: Long Walk to Freedom"],
      ["a letter to god", "A Letter to God"],
      ["two stories about flying", "Two Stories About Flying"],
      ["anne frank", "From the Diary of Anne Frank"],
      ["glimpses of india", "Glimpses of India"],
      ["mijbil", "Mijbil the Otter"],
      ["madam rides the bus", "Madam Rides the Bus"],
      ["sermon at benares", "The Sermon at Benares"],
      ["the proposal", "The Proposal"],
      ["dust of snow", "Dust of Snow"],
      ["fire and ice", "Fire and Ice"],
      ["tiger in the zoo", "A Tiger in the Zoo"],
      ["ball poem", "The Ball Poem"],
      ["amanda", "Amanda!"],
      ["the trees", "The Trees"],
      ["fog", "Fog"],
      ["custard", "The Tale of Custard the Dragon"],
      ["anne gregory", "For Anne Gregory"],
      ["triumph of surgery", "A Triumph of Surgery"],
      ["thief's story", "The Thief's Story"],
      ["midnight visitor", "The Midnight Visitor"],
      ["question of trust", "A Question of Trust"],
      ["footprints without feet", "Footprints Without Feet"],
      ["making of a scientist", "The Making of a Scientist"],
      ["necklace", "The Necklace"],
      ["bholi", "Bholi"],
      ["book that saved the earth", "The Book That Saved the Earth"]
    ];
    const hit = aliases.find(([key]) => t.includes(normPYQ(key)));
    if (hit) return chapters.find(c => normPYQ(c.name) === normPYQ(hit[1]))?.name || hit[1];
    if (n === normPYQ("Footprints Without Feet")) return "Footprints Without Feet section";
    if (n.includes("reading skills") || n === normPYQ("Reading")) return "Reading Comprehension";
    if (n.includes("writing skills") || n === normPYQ("Writing")) return "Writing Skills (Letter, Analytical Paragraph)";
    if (n === normPYQ("Grammar")) return "Grammar";
    if (t.includes("unseen passage") || t.includes("comprehension")) return "Reading Comprehension";
    if (t.includes("formal letter") || t.includes("analytical paragraph")) return "Writing Skills (Letter, Analytical Paragraph)";
    if (t.includes("editing") || t.includes("reported speech")) return "Grammar";
    if (t.includes("literature extract") || n.includes("first flight")) return "Literature extracts";
  }

  if (subject === "Hindi") {
    const groups = [
      ["साहित्य", "Literature"], ["व्याकरण", "Grammar"],
      ["रचनात्मक लेखन", "Writing"], ["पठन कौशल", "Reading"]
    ];
    const hit = groups.find(([key]) => n === normPYQ(key) || t === normPYQ(key));
    if (hit) return hit[1];
  }

  const fuzzy = chapters.find(c => {
    const cn = normPYQ(c.name);
    return cn && (n.includes(cn) || t.includes(cn) || cn.includes(n) && n.length > 7);
  });
  return fuzzy ? fuzzy.name : chapter;
}
function rowTopic(r, chapterName) {
  const topic = cleanTopic(r.topic);
  if (!topic || (chapterName && normPYQ(topic) === normPYQ(chapterName))) return "";
  return topic;
}
async function loadPYQ(force) {
  if (PYQ && !force) return PYQ;
  if (PYQ_LOADING) return PYQ_LOADING;
  PYQ_ERROR = ""; PYQ_BUNDLE_ERROR = ""; PYQ_DB_ERROR = "";
  PYQ_LOADING = (async () => {
    let bundled = [], dbRows = [];
    try {
      const response = await fetch("/data/pyq-analysis-2023-2026-preliminary.json", { cache: "force-cache" });
      if (!response.ok) throw new Error("Bundled PYQ file returned " + response.status);
      const bundle = await response.json(); PYQ_META = { ...(bundle.metadata || {}), coverage: bundle.coverage || (bundle.metadata && bundle.metadata.coverage) || [] };
      bundled = (bundle.records || []).map((r, i) => {
        const chapterName = archiveChapterName(r.subject, r.chapter, r.topic);
        const chapter = chapterName ? sub(r.subject).find(c => normPYQ(c.name) === normPYQ(chapterName)) : null;
        return {
          id: "bundle-" + i, subject: r.subject, chapter_id: chapter ? chapter.id : null,
          chapter_name: chapterName, year: +r.year, variant: r.variant || "", paper_variant: r.variant || "",
          paper_code: r.paperCode || "", source_file: r.sourceFile || "", question_no: r.questionNo || "",
          topic: cleanTopic(r.topic), marks: +r.marks || 0, q: r.question || "", qtype: r.questionType || "Unclassified",
          _source: "uploaded-archive", _provisional: true
        };
      });
    } catch (err) { PYQ_BUNDLE_ERROR = err.message || "Bundled PYQ file could not be loaded."; }
    let from = 0;
    while (true) {
      const r = await sb.from("pyq_items").select("id,subject,chapter_id,year,topic,marks,q,qtype")
        .gte("year", PYQ_FROM).lte("year", PYQ_TO).order("year", { ascending: true }).order("id", { ascending: true })
        .range(from, from + PYQ_PAGE - 1);
      if (r.error) { PYQ_DB_ERROR = r.error.message || "Could not read the saved historical PYQ archive."; break; }
      const part = r.data || []; dbRows.push(...part); if (part.length < PYQ_PAGE) break; from += PYQ_PAGE;
    }
    const seenQuestions = new Set(bundled.filter(r => String(r.q || "").trim()).map(r => [r.year, r.subject, normPYQ(chapterNameOf(r)), normPYQ(r.topic), normPYQ(r.q)].join("|")));
    const live = dbRows.filter(r => {
      const c = sub(r.subject).find(c => String(c.id) === String(r.chapter_id)), chapter = c ? c.name : "";
      const key = [r.year, r.subject, normPYQ(chapter), normPYQ(r.topic), normPYQ(r.q)].join("|");
      if (String(r.q || "").trim() && seenQuestions.has(key)) return false;
      if (String(r.q || "").trim()) seenQuestions.add(key);
      return true;
    }).map(r => {
      const c = sub(r.subject).find(c => String(c.id) === String(r.chapter_id));
      return { ...r, chapter_name: c ? c.name : "", variant: "", paper_variant: "", source_file: "", _source: "admin-bank", _provisional: false };
    });
    PYQ = bundled.concat(live); CH.PYQ = PYQ; CH.PYQ_META = PYQ_META;
    if (!PYQ.length && PYQ_BUNDLE_ERROR && PYQ_DB_ERROR) throw new Error("Neither bundled PYQ data nor the saved historical PYQ archive could be loaded. " + PYQ_BUNDLE_ERROR + " " + PYQ_DB_ERROR);
    return PYQ;
  })().catch(err => { PYQ_ERROR = err.message || "Could not read the PYQ archive."; throw err; }).finally(() => { PYQ_LOADING = null; });
  return PYQ_LOADING;
}
function pyqStats(subject, year, variant) {
  const source = (PYQ || []).filter(r => r.subject === subject && (!variant || r.paper_variant === variant)), years = yearList();
  const sourceCoverage = y => (PYQ_META && PYQ_META.coverage || []).filter(x => +x.year === +y && x.subject === subject && (!variant || x.variant === variant)).reduce((a, x) => {
    ["mainBoardCandidates", "textReadablePapers", "ocrRequiredPapers", "ocrComplete", "ocrPartial", "ocrNotStarted", "supplementary", "visuallyImpairedAlternates", "urduAlternates", "exactDuplicateCopies"].forEach(k => a[k] = (a[k] || 0) + (+x[k] || 0)); return a;
  }, {});
  const coverage = years.map(y => {
    const yr = source.filter(r => +r.year === y), meta = sourceCoverage(y);
    return { year: y, questions: yr.length, mappedQuestions: yr.filter(r => !!chapterNameOf(r)).length, tagged: yr.filter(r => !!rowTopic(r, chapterNameOf(r))).length,
      parsedPapers: new Set(yr.map(r => r.source_file).filter(Boolean)).size, adminRows: yr.filter(r => r._source === "admin-bank").length, ...meta };
  });
  const selectedRows = year ? source.filter(r => +r.year === +year) : source;
  const topicMap = {}, chapterMap = {}, typeMap = {};
  const sourceKey = r => r.source_file || (r._source === "admin-bank" ? "admin:" + r.id : "unknown:" + r.id);
  selectedRows.forEach(r => {
    const chapter = chapterNameOf(r), topic = rowTopic(r, chapter);
    if (topic) {
      const key = normPYQ(topic), item = topicMap[key] || (topicMap[key] = { topic, n: 0, marks: 0, years: {}, paperFiles: new Set(), variants: {} });
      item.n++; item.marks += +r.marks || 0; if (r.year) item.years[+r.year] = (item.years[+r.year] || 0) + 1;
      item.paperFiles.add(sourceKey(r)); const v = r.paper_variant || "Unspecified"; item.variants[v] = (item.variants[v] || 0) + 1;
    }
    if (r.chapter_id != null || chapter) {
      const key = r.chapter_id != null ? "id:" + r.chapter_id : "name:" + normPYQ(chapter);
      const c = chapterMap[key] || (chapterMap[key] = { id: r.chapter_id == null ? null : r.chapter_id, name: chapter || "Unmapped chapter", questions: 0, years: {}, topics: {}, paperFiles: new Set() });
      c.questions++; if (r.year) c.years[+r.year] = (c.years[+r.year] || 0) + 1;
      if (topic) c.topics[topic] = (c.topics[topic] || 0) + 1; c.paperFiles.add(sourceKey(r));
    }
    const type = String(r.qtype || "Unclassified").trim() || "Unclassified"; typeMap[type] = (typeMap[type] || 0) + 1;
  });
  const topics = Object.values(topicMap).map(x => ({ ...x, paperFiles: x.paperFiles.size })).sort((a, b) => b.n - a.n || b.marks - a.marks || a.topic.localeCompare(b.topic));
  const baseChapters = (subject === "Hindi" ? [] : sub(subject)).map(c => {
    const x = chapterMap["id:" + c.id] || chapterMap["name:" + normPYQ(c.name)] || { questions: 0, years: {}, topics: {}, paperFiles: new Set() };
    return { id: c.id, name: c.name, unit: c.unit || "", marks: +c.marks || 0, questions: x.questions, years: x.years, paperFiles: x.paperFiles.size || 0,
      topics: Object.entries(x.topics).sort((a, b) => b[1] - a[1]).map(([topic, n]) => ({ topic, n })) };
  });
  const knownNames = new Set(baseChapters.map(c => normPYQ(c.name)));
  const extraChapters = Object.values(chapterMap).filter(c => !knownNames.has(normPYQ(c.name))).map(c => ({ id: c.id, name: c.name, unit: "Archive grouping", marks: 0, questions: c.questions, years: c.years, paperFiles: c.paperFiles.size,
    topics: Object.entries(c.topics).sort((a, b) => b[1] - a[1]).map(([topic, n]) => ({ topic, n })) }));
  const total = selectedRows.length, tagged = selectedRows.filter(r => !!rowTopic(r, chapterNameOf(r))).length;
  const bundledRows = selectedRows.filter(r => r._source === "uploaded-archive").length, adminRows = selectedRows.length - bundledRows;
  const unmapped = selectedRows.filter(r => !chapterNameOf(r)).length;
  // Show the configured NCERT chapter list for the main subjects. Hindi papers in
  // this extraction are grouped by broad paper section, so retain those source groups
  // rather than pretending the records are mapped to individual textbook lessons.
  const chapters = subject === "Hindi" ? extraChapters : baseChapters;
  const mappedTotal = chapters.reduce((sum, c) => sum + (+c.questions || 0), 0);
  return { subject, year: year || "", variant: variant || "", years, coverage, sourceTotal: source.length, total, mappedTotal, tagged, untagged: total - tagged,
    unmapped, bundledRows, adminRows, topics, chapters,
    types: Object.entries(typeMap).sort((a, b) => b[1] - a[1]).map(([type, n]) => ({ type, n })), selectedRows };
}
function pyqChapterBreakdown(subject, chapterName, variant) {
  const key = normPYQ(chapterName), subjectRows = (PYQ || []).filter(r => r.subject === subject && (!variant || r.paper_variant === variant));
  const rows = subjectRows.filter(r => normPYQ(chapterNameOf(r)) === key);
  const map = {}, years = yearList();
  // null means this subject/variant has no extracted question blocks from that year;
  // 0 means the year is represented in the extracted subset but this chapter has none.
  const yearSourceCounts = Object.fromEntries(years.map(y => [y, subjectRows.filter(r => +r.year === y && !!chapterNameOf(r)).length]));
  const yearCounts = Object.fromEntries(years.map(y => [y, yearSourceCounts[y] ? rows.filter(r => +r.year === y).length : null]));
  rows.forEach(r => {
    const topic = rowTopic(r, chapterName); if (!topic) return;
    const k = normPYQ(topic), item = map[k] || (map[k] = { topic, n: 0, marks: 0, years: {}, paperFiles: new Set() });
    item.n++; item.marks += +r.marks || 0; if (r.year) item.years[+r.year] = (item.years[+r.year] || 0) + 1;
    if (r.source_file) item.paperFiles.add(r.source_file); else if (r.id) item.paperFiles.add(String(r.id));
  });
  const topics = Object.values(map).map(x => ({ ...x, paperFiles: x.paperFiles.size })).sort((a, b) => b.n - a.n || a.topic.localeCompare(b.topic));
  const tagged = rows.filter(r => !!rowTopic(r, chapterName)).length;
  return { subject, chapter: chapterName, total: rows.length, tagged, untagged: rows.length - tagged, years, yearCounts, yearSourceCounts, topics, rows };
}
CH.loadPYQ = loadPYQ; CH.getPYQStats = pyqStats; CH.getPYQChapterBreakdown = pyqChapterBreakdown; CH.cleanPYQTopic = cleanTopic;
CH.pyqYears = yearList;

/* ---------- simple topic analysis: subject → chapter → topic counts ---------- */
let TS = { sub: "", variant: "" };
const subjectClass = s => String(s || "").toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
const topicSubjectIcon = s => I(s === "Mathematics" ? "sigma" : s === "Science" ? "flask-conical" : s === "Social Science" ? "globe-2" : s === "English" ? "book-open" : "languages", 22);
function topicSubjectChooser() {
  return `<div class="simple-subject-grid">${S.map((s, i) => {
    const stats = pyqStats(s, "", "");
    return `<a class="simple-subject-card subject-${subjectClass(s)}" style="--i:${i}" href="#/topics/${encodeURIComponent(s)}"><span class="simple-subject-icon">${topicSubjectIcon(s)}</span><span class="simple-subject-name">${esc(s)}</span><strong>${stats.mappedTotal.toLocaleString("en-IN")}</strong><small>questions</small></a>`;
  }).join("")}</div>`;
}
V.topics = a => {
  if (S.includes(a)) { if (TS.sub !== a) TS.variant = ""; TS.sub = a; }
  else if (!a) { TS.sub = ""; TS.variant = ""; }
  return `<div class="pg simple-analysis ${TS.sub ? "subject-" + subjectClass(TS.sub) : ""}"><header class="simple-page-title"><h1>Topic-wise analysis</h1></header><div id="tpb"><div class="simple-loading"><span class="spin"></span>Loading…</div></div></div>`;
};
AF.topics = async () => {
  const e = $("#tpb"); if (!e) return;
  try { await loadPYQ(); drawTopics(); }
  catch (err) { e.innerHTML = `<div class="card empty"><p>Could not load the question counts. Please refresh.</p></div>`; }
};
A.tsub = (a, el) => { TS.sub = el.value; drawTopics(); };
A.tvar = (a, el) => { TS.variant = el.value; drawTopics(); };
function topicYearTrend(years, values, available, maxValue) {
  const max = Math.max(1, +maxValue || 0);
  return `<div class="simple-topic-trend" aria-label="Topic questions by year">${years.map(y => {
    const n = available[y] ? (+values[y] || 0) : null, pct = n == null ? 0 : Math.max(0, Math.min(100, n / max * 100));
    return `<div class="simple-topic-year"><div><small>${String(y)}</small><b>${n == null ? "—" : n}</b></div><span class="simple-topic-track"><i style="width:${pct}%"></i></span></div>`;
  }).join("")}</div>`;
}
function topicYearBars(years, values, available) {
  const mx = Math.max(1, ...years.map(y => +values[y] || 0));
  return `<div class="simple-year-chart">${years.map(y => { const n = available[y] ? (+values[y] || 0) : null; return `<div class="simple-year-bar"><span>${y}</span><div class="simple-meter"><i style="width:${n == null ? 0 : n/mx*100}%"></i></div><b>${n == null ? "—" : n}</b></div>`; }).join("")}</div>`;
}
function topicAnalysisColumns(years, values, label) {
  const nums = years.map(y => values[y] == null ? null : (+values[y] || 0)), max = Math.max(1, ...nums.filter(x => x != null));
  return `<div class="analysis-columns" role="img" aria-label="${esc(label || "Questions by year")}">${years.map((y, i) => { const n = nums[i], pct = n == null ? 0 : n / max * 100; return `<div class="analysis-column"><b>${n == null ? "—" : n.toLocaleString("en-IN")}</b><span class="analysis-column-track"><i style="--bar-h:${Math.max(n == null ? 0 : 5, pct)}%"></i></span><small>${y}</small></div>`; }).join("")}</div>`;
}
function topicAnalysisRanks(rows, label, maxValue) {
  const max = Math.max(1, +maxValue || 0);
  return rows.length ? `<div class="analysis-ranks">${rows.map((x, i) => `<div class="analysis-rank" style="--i:${i}"><span title="${esc(x.name)}">${esc(x.name)}</span><i><b style="--bar-w:${Math.min(100, (+x.value || 0) / max * 100)}%"></b></i><strong>${(+x.value || 0).toLocaleString("en-IN")}</strong></div>`).join("")}</div>` : `<p class="simple-no-data">No ${esc(label || "question counts")} are available yet.</p>`;
}
function topicYearSpark(c, years) {
  const max = Math.max(1, ...years.map(y => +c.years[y] || 0));
  return `<span class="simple-mini-years" aria-label="Yearly question counts">${years.map(y => { const n = +c.years[y] || 0; return `<span title="${y}: ${n} questions"><i style="--bar-h:${n ? Math.max(8, n / max * 100) : 0}%"></i><small>${String(y).slice(-2)}</small></span>`; }).join("")}</span>`;
}
function topicChapterTiles(stats) {
  const rows = stats.chapters, max = Math.max(1, ...rows.map(c => +c.questions || 0));
  return `<div class="simple-chapter-list">${rows.map((c, i) => `<button class="simple-chapter-row" style="--i:${i}" data-act="tch" data-a="${encodeURIComponent(c.name)}" aria-label="${esc(c.name)}: ${(+c.questions || 0).toLocaleString("en-IN")} questions"><span class="simple-chapter-title">${esc(c.name)}</span><span class="simple-chapter-count">${(+c.questions || 0).toLocaleString("en-IN")}</span><span class="simple-meter"><i style="width:${(+c.questions || 0)/max*100}%"></i></span>${topicYearSpark(c, stats.years)}<span class="simple-open">${I("chevron-right",16)}</span></button>`).join("") || `<p class="mut">No chapter counts available.</p>`}</div>`;
}
function drawTopics() {
  const e = $("#tpb"); if (!e || !PYQ) return;
  if (!TS.sub) { e.innerHTML = topicSubjectChooser(); return; }
  const stats = pyqStats(TS.sub, "", TS.variant);
  const variant = TS.sub === "Mathematics" || TS.sub === "Hindi" ? `<select class="in auto simple-variant" data-act="tvar" aria-label="Paper type"><option value="">All papers</option>${(TS.sub === "Mathematics" ? ["Basic", "Standard"] : ["Course A", "Course B"]).map(v=>`<option value="${v}"${TS.variant===v?" selected":""}>${v}</option>`).join("")}</select>` : "";
  const yearMap = Object.fromEntries(stats.coverage.map(x => [x.year, x.mappedQuestions]));
  const covered = stats.chapters.filter(c => +c.questions > 0).length;
  const topChapters = stats.chapters.slice().sort((a, b) => (+b.questions || 0) - (+a.questions || 0)).filter(c => +c.questions > 0).slice(0, 5).map(c => ({ name: c.name, value: c.questions }));
  const topTopics = stats.topics.slice(0, 5).map(t => ({ name: t.topic, value: t.n }));
  e.innerHTML = `<div class="simple-analysis-toolbar"><a href="#/topics" class="simple-back">← Subjects</a>${variant}</div><section class="simple-analysis-head subject-${subjectClass(TS.sub)}"><div><span class="simple-subject-icon">${topicSubjectIcon(TS.sub)}</span><h2>${esc(TS.sub)}</h2></div><div class="simple-total"><strong>${stats.mappedTotal.toLocaleString("en-IN")}</strong><span>mapped questions</span></div></section>
  <div class="analysis-kpis"><div><small>Mapped PYQs</small><b>${stats.mappedTotal.toLocaleString("en-IN")}</b><span>2023–2026 extracted + saved archive</span></div><div><small>Tagged questions</small><b>${stats.tagged.toLocaleString("en-IN")}</b><span>Questions with a topic label</span></div><div><small>Topics identified</small><b>${stats.topics.length.toLocaleString("en-IN")}</b><span>Distinct topic labels</span></div><div><small>Chapters represented</small><b>${covered}/${stats.chapters.length}</b><span>With mapped questions</span></div></div>
  <div class="analysis-visuals analysis-visuals-three"><section class="analysis-panel"><div class="analysis-panel-head"><b>Question trend by year</b><span>Mapped questions</span></div>${topicAnalysisColumns(stats.years, yearMap, TS.sub + " mapped questions by year")}</section><section class="analysis-panel"><div class="analysis-panel-head"><b>Most asked chapters</b><span>Top 5</span></div>${topicAnalysisRanks(topChapters, "chapter counts", Math.max(1, ...topChapters.map(x => +x.value || 0)))}</section><section class="analysis-panel"><div class="analysis-panel-head"><b>Most repeated topics</b><span>Top 5</span></div>${topicAnalysisRanks(topTopics, "topic counts", Math.max(1, ...topTopics.map(x => +x.value || 0)))}</section></div>
  <div class="simple-years-label">Choose a chapter to explore its topics <span>Tap any chapter card</span></div>${topicChapterTiles(stats)}`;
}
A.tch = a => {
  if (!TS.sub) return;
  let name = String(a || ""); try { name = decodeURIComponent(name); } catch (_) {}
  const info = pyqChapterBreakdown(TS.sub, name, TS.variant), available = Object.fromEntries(info.years.map(y => [y, info.yearCounts[y] != null]));
  const max = Math.max(1, ...info.topics.map(t => t.n));
  const rows = info.topics.map((t, i) => `<article class="simple-topic-item" style="--i:${i}"><div class="simple-topic-top"><b>${esc(t.topic)}</b><strong>${t.n.toLocaleString("en-IN")} <small>questions</small></strong></div>${topicYearTrend(info.years,t.years,available,max)}</article>`).join("");
  const rankedTopics = info.topics.slice(0, 6).map(t => ({ name: t.topic, value: t.n }));
  modal(`<div class="simple-topic-dialog subject-${subjectClass(TS.sub)}"><div class="simple-modal-top"><div><small>${esc(TS.sub)}</small><h2>${esc(name)}</h2></div><strong>${info.total.toLocaleString("en-IN")}<small>questions</small></strong></div><div class="analysis-panel analysis-modal-panel"><div class="analysis-panel-head"><b>Chapter question trend</b><span>2023–2026</span></div>${topicAnalysisColumns(info.years, info.yearCounts, name + " questions by year")}</div><div class="analysis-panel analysis-modal-panel"><div class="analysis-panel-head"><b>Most repeated topics</b><span>Top 6</span></div>${topicAnalysisRanks(rankedTopics, "topic counts", Math.max(1, ...rankedTopics.map(x => +x.value || 0)))}</div><div class="simple-topic-heading">Topic details by year <span>${info.topics.length} topics</span></div><div class="simple-topic-list">${rows || `<p class="simple-no-data">No topic questions found for this chapter.</p>`}</div></div>`);
};
CH.LN = LN; CH.badge = badge; CH.subPct = subPct;
Object.assign(CH, { chBody, chRow });
})();

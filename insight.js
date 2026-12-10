/* OnlyBoards v4: home hero meter, analytics, weakness and improvement, leaderboard, reveal animations */
(function () {
"use strict";
const { sb, $, $$, esc, S, MATT, D, V, AF, A, I, tt, st, vis, chap, pgh, pcard, bcard, toolCard, money, date, today, modal, closeModal, pad, tween, TOOLS } = CH;
const E = window.ENG, LN = CH.LN, PN = CH.PN;
const planToday = () => CH.planDay ? CH.planDay() : today();
const sub = s => D.ch.filter(c => c.subject == s);
const hrs = m => (m / 60).toFixed(m % 60 ? 1 : 0).replace(/\.0$/, "");
const fmtD = d => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const fmtL = d => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
/* Day numbers for analytics. Same as the planner's, except tasks the student unlocked as an emergency are left out of
   the completion numbers (the planner promises "Emergency, no penalty"). Time actually studied is still counted. */
const ds = tasks => { const list = Array.isArray(tasks) ? tasks : [], all = E.dayStats(list), keep = E.dayStats(list.filter(t => !t.excused)); return Object.assign({}, keep, { missed: all.missed, actualMins: all.actualMins, spentMins: all.spentMins }) };
const firstName = () => ((D.prof && (D.prof.full_name || D.prof.username)) || "").split(" ")[0];

/* ---------- readiness score ---------- */
let SC = null;
async function score() {
  await PN.load(); const r = await sb.rpc("analytics"), a = r.data && !r.data.error ? r.data : { points: 0, streak: 0, rank: "-", tools7: 0 };
  LN.refresh(); const all = D.ch, tw = all.reduce((x, c) => x + (c.marks || 3), 0) || 1, cover = all.reduce((x, c) => x + (c.marks || 3) * LN.st(c.id).frac, 0) / tw;
  const rec = (typeof planDays == "function" ? planDays() : PN.plans().map(p => p.day)).slice(-7).map(d => sn(d)).filter(k => k.n), adh = rec.length ? rec.reduce((x, k) => x + k.pct, 0) / rec.length / 100 : 0;
  const ts = bestScores(), tavg = ts.length ? ts.reduce((x, v) => x + v, 0) / ts.length / 100 : cover;
  const base = Math.round(Math.min(90, 90 * (.5 * cover + .3 * adh + .2 * tavg))), bonus = Math.min(8, a.tools7 || 0);
  SC = { score: base + bonus, base, bonus, cover: Math.round(cover * 100), adh: Math.round(adh * 100), tests: Math.round(tavg * 100), a }; return SC;
}
function bestScores() { const m = {}; D.at.filter(x => x.counted && ["quiz", "mock"].includes(x.kind)).forEach(x => { const k = x.kind + x.ref_id; m[k] = Math.max(m[k] || 0, +x.score_pct) }); return Object.keys(m).map(k => m[k]) }
CH.getScore = score;

/* ---------- animated meter ---------- */
let gid = 0;
function meter(id) {
  const g = "g" + (++gid), ticks = Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1 - i / 10), x1 = 100 + 86 * Math.cos(a), y1 = 100 - 86 * Math.sin(a), x2 = 100 + (i % 5 == 0 ? 72 : 78) * Math.cos(a), y2 = 100 - (i % 5 == 0 ? 72 : 78) * Math.sin(a); return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="mt${i % 5 == 0 ? " big" : ""}"/>` }).join("");
  return `<div class="meter" id="${id}" data-act="mreplay" title="Tap to replay" role="img" aria-label="Exam readiness meter"><div class="mhalo"></div><svg viewBox="0 0 200 116"><defs><linearGradient id="${g}" x1="0" x2="1"><stop offset="0" stop-color="#EF4444"/><stop offset=".45" stop-color="#F59E0B"/><stop offset=".75" stop-color="#22C55E"/><stop offset="1" stop-color="#2547D0"/></linearGradient><filter id="${g}f" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter></defs><path class="morb" d="M7 100 A93 93 0 0 1 193 100"/><path class="mbk" d="M20 100 A80 80 0 0 1 180 100"/><path class="mgl" filter="url(#${g}f)" stroke="url(#${g})" d="M20 100 A80 80 0 0 1 180 100"/><path class="mfl" stroke="url(#${g})" d="M20 100 A80 80 0 0 1 180 100"/>${ticks}<g class="mdt"><circle class="mdr" cx="100" cy="20" r="11"/><circle class="mdc" cx="100" cy="20" r="6"/></g><g class="mnd"><g class="mnw"><line x1="100" y1="100" x2="100" y2="30"/><circle cx="100" cy="100" r="6"/></g></g></svg><div class="mnn"><b class="mnum">0</b><span class="mtier">exam readiness</span></div><i class="spk s1"></i><i class="spk s2"></i><i class="spk s3"></i></div>`;
}
function fillMeter(id, v) {
  const m = $("#" + id); if (!m) return; const L = 251.3, f = $(".mfl", m), gl = $(".mgl", m), nd = $(".mnd", m), dt = $(".mdt", m), deg = -90 + 180 * v / 100;
  m.dataset.v = v; m.classList.remove("on", "settled", "tier-low", "tier-mid", "tier-high", "tier-top");
  [f, gl].forEach(p => { p.style.strokeDasharray = L; p.style.strokeDashoffset = L }); nd.style.transform = "rotate(-90deg)"; if (dt) dt.style.transform = "rotate(-90deg)";
  $$(".mt", m).forEach(t => t.classList.remove("lit")); m.getBoundingClientRect();
  requestAnimationFrame(() => {
    [f, gl].forEach(p => p.style.strokeDashoffset = L * (1 - v / 100)); nd.style.transform = "rotate(" + deg + "deg)"; if (dt) dt.style.transform = "rotate(" + deg + "deg)"; m.classList.add("on");
    /* ticks light up one after another as the needle sweeps past them */
    $$(".mt", m).forEach((t, i) => { if (i * 10 <= v) { t.style.transitionDelay = (i * 170) + "ms"; t.classList.add("lit") } });
  });
  tween($(".mnum", m), v, 1800); const t = v < 35 ? "Warming up" : v < 60 ? "Building up" : v < 80 ? "Strong" : "Board ready", tier = v < 35 ? "low" : v < 60 ? "mid" : v < 80 ? "high" : "top";
  clearTimeout(m._mt); m._mt = setTimeout(() => { const e = $(".mtier", m); if (e) e.textContent = t; m.classList.add("tier-" + tier, "settled") }, 1700);
}
A.mreplay = (a, el) => { const m = el.closest ? el.closest(".meter") || el : el; if (m && m.id) fillMeter(m.id, +m.dataset.v || 0) };
CH.meter = meter; CH.fillMeter = fillMeter;

/* ---------- home ---------- */
V.home = () => {
  const p = D.prof || {}, v = vis().filter(x => !MATT.includes(x.type)), pin = v.find(x => x.pinned) || v[0], ex = Math.ceil((new Date(PN.examStart()) - new Date(today())) / 864e5), hr = new Date().getHours(), gr = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening", nm = (p.full_name || p.username || "student").split(" ")[0];
  return `<div class="pg"><div class="card welcome hero4"><div class="wl"><span class="tag f">Class ${p.class_level || 10} · CBSE</span><h1>${gr}, ${esc(nm)}</h1><p class="mut">${ex >= 0 ? `${ex} days to the boards${st("exam_confirmed", "no") == "yes" ? "" : " (tentative)"}. Keep going.` : "Pick a subject below, or let the planner build your day."}</p><div class="row gap"><a class="btn" href="#/planner">${I("calendar", 16)}Plan my day</a><a class="btn sec" href="#/tools">AI tools</a></div></div><div class="gcw">${meter("hmeter")}<p class="mut sm ctr" id="hrk">Class rank <b>-</b></p></div></div>
<div class="sh2"><h2>Your subjects</h2><a class="lk" href="#/analysis">Chapter analysis ${I("arrow", 14)}</a></div><div class="g5">${S.map((s, i) => { const n = sub(s).length, pc = CH.subPct(s), dn = sub(s).filter(c => LN.st(c.id).complete).length; return `<a class="card subc" style="--i:${i}" href="#/subject/${encodeURIComponent(s)}"><span class="ico">${I("book", 22)}</span><h3>${s}</h3><p class="mut sm">${dn} of ${n} chapters complete</p><div class="prog"><i style="width:${pc}%"></i></div><span class="mut sm">${pc}% progress</span></a>` }).join("")}</div>
<div class="g2 mt"><div class="card" id="htd"><h3>Today's plan</h3><p class="mut">Loading...</p></div><div class="card">${pin ? `<span class="mut sm">${pin.pinned ? "Pinned by admin" : "Latest upload"}</span><h3>${esc(pin.title)}</h3><p class="mut sm">${esc(pin.subject || "")} · ${esc(pin.type)} · ${money(pin.price)}</p><a class="btn sm" href="#/pdf/${pin.id}">Open</a>` : `<h3>Study material</h3><p class="mut">New material will appear here.</p>`}</div></div>
<div class="sh2"><h2>AI tools</h2><a class="lk" href="#/tools">See all</a></div><div class="g4">${TOOLS.slice(0, 4).map(toolCard).join("")}</div>
<div class="sh2"><h2>Recently uploaded</h2><a class="lk" href="#/pdfs">View all</a></div><div class="g4">${v.slice(0, 4).map(pcard).join("") || '<p class="mut">No material yet.</p>'}</div>
${D.posts.length ? `<div class="sh2"><h2>From the blog</h2><a class="lk" href="#/blog">All posts</a></div><div class="g3">${D.posts.slice(0, 3).map(bcard).join("")}</div>` : ""}</div>`;
};
AF.home = async () => {
  fillMeter("hmeter", 0); const s = await score(); fillMeter("hmeter", s.score); const r = $("#hrk"); if (r) r.innerHTML = `Class rank <b>#${s.a.rank}</b>`;
  const tp = PN.plans().find(x => x.day == planToday()), e = $("#htd"); if (!e) return;
  if (tp) { const k = E.dayStats(tp.tasks); e.innerHTML = `<h3>Today's plan</h3><p class="mut">${k.done} of ${k.n} tasks done</p><div class="prog"><i style="width:${k.pct}%"></i></div><a class="btn sec sm" href="#/planner">Continue</a>` }
  else e.innerHTML = `<h3>Today's plan</h3><p class="mut">You have not got today's plan yet. A finished day earns ${st("pts_plan", "10")} points.</p><a class="btn sm" href="#/planner">Get today's plan</a>`;
};

/* ---------- small chart helpers ---------- */
function lineChart(series, labels, opt) {
  opt = opt || {}; const mob = window.innerWidth < 700, W = mob ? 360 : 640, H = mob ? 210 : 220, pl = 30, pr = 10, pt = 12, pb = 26, n = labels.length, x = i => n > 1 ? pl + i * (W - pl - pr) / (n - 1) : (W) / 2, y = v => pt + (H - pt - pb) * (1 - Math.max(0, Math.min(100, v)) / 100);
  const grid = [0, 25, 50, 75, 100].map(g => `<line x1="${pl}" x2="${W - pr}" y1="${y(g)}" y2="${y(g)}" class="gr"/><text x="${pl - 6}" y="${y(g) + 4}" class="ax" text-anchor="end">${g}</text>`).join("");
  const step = Math.ceil(n / (mob ? 7 : 8)), xl = labels.map((l, i) => i % step == 0 || i == n - 1 ? `<text x="${x(i)}" y="${H - 8}" class="ax" text-anchor="middle">${l}</text>` : "").join("");
  const bars = (opt.bars || []).map((b, i) => `<rect class="cb" style="--d:${i * 30}ms" x="${x(i) - 5}" y="${y(b)}" width="10" height="${Math.max(0, y(0) - y(b))}" rx="3"/>`).join("");
  const lines = series.map((s, k) => { const pts = s.v.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean); if (!pts.length) return ""; const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" "), area = d + ` L${pts[pts.length - 1][0].toFixed(1)} ${y(0)} L${pts[0][0].toFixed(1)} ${y(0)} Z`; return `${s.area ? `<path d="${area}" class="ar" style="fill:${s.c}"/>` : ""}<path d="${d}" class="ln draw" style="stroke:${s.c}"/>${pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" style="fill:${s.c}" class="dt"/>`).join("")}` }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="chart">${grid}${bars}${lines}${xl}</svg><div class="lgd">${(opt.bars ? [`<span><i style="background:var(--bl);opacity:.35"></i>${opt.barLabel}</span>`] : []).concat(series.map(s => `<span><i style="background:${s.c}"></i>${s.n}</span>`)).join("")}</div>`;
}
function animateCharts(root) { $$(".draw", root).forEach(p => { if (!p.getTotalLength) return; const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; p.getBoundingClientRect(); p.style.transition = "stroke-dashoffset 1.6s cubic-bezier(.3,.7,.2,1)"; p.style.strokeDashoffset = 0 }); $$(".cb", root).forEach(b => b.classList.add("up")); LN.animateBars(root) }

/* ---------- analytics ---------- */
let SNAPI = 0, WK = 0, BSORT = "chapter", AMIS = [], AMIS_ALL = [], STUDY_INTEL_TARGETS = [];

function aiAssessmentType(a){const meta=a&&a.topics&&typeof a.topics==="object"?a.topics:{};if(meta.assessment_type==="quiz"||meta.assessment_type==="mock")return meta.assessment_type;const title=String(a&&a.title||"");return /mock/i.test(title)?"mock":/quiz/i.test(title)?"quiz":null}
function aiAssessmentMeta(a){return a&&a.topics&&typeof a.topics==="object"?a.topics:{}}
function aiTopicRows(meta){return (Array.isArray(meta&&meta.topic_results)?meta.topic_results:[]).filter(t=>t&&t.topic&&String(t.topic).toLowerCase()!=="general"&&Number(t.max)>0).map(t=>({topic:String(t.topic),earned:Number(t.earned)||0,max:Number(t.max)||0,questions:Number(t.questions)||0,pct:Math.round((Number(t.earned)||0)*100/Math.max(1,Number(t.max)||0))})).sort((a,b)=>a.pct-b.pct)}
function aiReviewItems(a){const list=aiAssessmentMeta(a).question_review;return Array.isArray(list)?list:[]}
function drawAiAssess(){
 const e=$("#ai-assess");if(!e)return;
 const rows=D.at.filter(a=>a.kind==="ai"&&aiAssessmentType(a)).sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0)),quizzes=rows.filter(a=>aiAssessmentType(a)==="quiz"),mocks=rows.filter(a=>aiAssessmentType(a)==="mock");
 const average=list=>list.length?Math.round(list.reduce((n,a)=>n+(Number(a.score_pct)||0),0)/list.length):null;
 const metric=(label,list,isMock)=>{const avg=average(list),best=list.length?Math.max(...list.map(a=>Number(a.score_pct)||0)):null,newMocks=isMock?list.filter(a=>aiAssessmentMeta(a).schema===2):list;const oldMocks=isMock?list.length-newMocks.length:0;const avgLabel=isMock&&oldMocks===list.length&&list.length?"MCQ average":"Average score";return `<div class="card ai-assessment-stat"><div class="row between"><h3>${label}</h3><span class="tag">AI practice</span></div><div class="ai-assessment-number">${list.length}</div><p class="mut sm">${list.length} test${list.length===1?"":"s"} taken</p><div class="ai-assessment-kpis"><div><b>${avg==null?"—":avg+"%"}</b><span>${avgLabel}</span></div><div><b>${best==null?"—":best+"%"}</b><span>Best score</span></div></div>${isMock&&oldMocks?`<p class="mut xs">Older tries count only MCQs. New tries also count written answers.</p>`:""}</div>`};
 const recent=rows.slice(0,10).map(a=>{const meta=aiAssessmentMeta(a),type=aiAssessmentType(a),score=Number(a.score_pct)||0,subject=a.subject||"Class 10",focus=meta.focus||String(a.title||"").replace(/^AI\s*(quiz|mock)\s*:?[ \t]*/i,"")||"Practice session",chapter=meta.chapter_name||"",when=a.created_at?new Date(a.created_at).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}):"",hasReview=aiReviewItems(a).length>0;const scoreText=type==="mock"&&meta.schema!==2?`${Number(a.correct)||0}/${Number(a.total)||0} MCQs`:type==="mock"?`${Number(a.correct)||0}/${Number(a.total)||0} marks`:`${Number(a.correct)||0}/${Number(a.total)||0} correct`;return `<button type="button" class="ai-assessment-row ai-assessment-open" data-act="aiattempt" data-a="${esc(a.id)}"><span class="ai-assessment-row-main"><b>${type==="mock"?"AI Mock":"AI Quiz"}</b><span class="mut sm">${esc(subject)}${chapter?" · "+esc(chapter):""}</span><small class="mut">${esc(focus)}${meta.difficulty?" · "+esc(meta.difficulty):""}</small><small class="ai-assessment-row-link">${hasReview?"Open question-by-question review":"Open score and topic report"} ${I("arrow",12)}</small></span><span class="ai-assessment-row-score"><b>${scoreText}</b><span>${score}% · ${when}</span></span></button>`}).join("");
 const byTopic={};rows.forEach(a=>{aiTopicRows(aiAssessmentMeta(a)).forEach(t=>{const g=byTopic[t.topic]||(byTopic[t.topic]={earned:0,max:0});g.earned+=t.earned;g.max+=t.max})});
 const weak=Object.entries(byTopic).filter(([,v])=>v.max>0).sort((a,b)=>(a[1].earned/a[1].max)-(b[1].earned/b[1].max)).slice(0,4);
 e.innerHTML=`<div class="g2">${metric("AI Quizzes",quizzes,false)}${metric("AI Mocks",mocks,true)}</div>${rows.length?`<div class="card ai-assessment-history"><div class="row between ai-assessment-history-head"><div><h3>Your latest AI tests</h3><p class="mut sm">Select any attempt to open its report.</p></div><span class="tag">${rows.length} saved</span></div>${recent}</div>`:`<div class="card empty"><h3>Your AI practice results will appear here</h3><p class="mut">Take an AI quiz or an AI mock and your marks will show up here.</p><a class="btn" href="#/tools">Open AI tools</a></div>`}${weak.length?`<div class="card ai-assessment-history"><h3>AI topics to practise again</h3><p class="mut sm">These are the topics where your combined AI practice scores are lowest.</p>${weak.map(([name,v])=>`<div class="wb"><span>${esc(name)}</span><div class="prog"><i style="width:${Math.round(v.earned/Math.max(1,v.max)*100)}%"></i></div><small>${v.earned}/${v.max}</small></div>`).join("")}</div>`:""}`;
}
function aiReviewQuestion(item,i){
 const options=Array.isArray(item.options)?item.options:[],pick=Number(item.picked_index),answer=Number(item.correct_index),isWritten=!!item.written,isCorrect=!!item.correct;
 const selected=item.selected_answer||(pick>=0?options[pick]:"")||"Not answered",correct=item.correct_answer||(answer>=0?options[answer]:"")||"Not available";
 const status=isWritten?(Number(item.earned)>=Number(item.max)?"Full marks":"Review answer"):isCorrect?"Correct":"Review this";
 const steps=Array.isArray(item.steps)?item.steps:[];
 return `<details class="ai-review-question ${isCorrect?"is-correct":"is-wrong"}" ${isCorrect?"":"open"}><summary><span class="ai-review-qno">Q${item.number||i+1}</span><span class="ai-review-qtext">${esc(item.question||"Question text not saved")}</span><span class="ai-review-status">${esc(status)}</span></summary><div class="ai-review-qbody"><span class="ai-review-topic">${esc(item.topic||"General")}</span>${isWritten?`<div class="ai-review-marks"><b>${Number(item.earned)||0} / ${Number(item.max)||0}</b><span>marks awarded</span></div><div class="ai-review-answers ai-review-written-answers"><div><small>Your submitted answer${item.selected_answer?"":" · not available"}</small><b>${esc(item.selected_answer||"The submitted answer text was not available to save in this report.")}</b></div></div>${(CH.WR&&CH.WR.modelHtml)?CH.WR.modelHtml(item.correct_answer||item.model||"",{open:Number(item.earned)<Number(item.max)}):`<div class="ai-review-answers"><div><small>Model answer</small><b class="is-good">${esc(correct)}</b></div></div>`}${steps.length?`<div class="ai-review-steps"><b>Marking steps</b>${steps.map(st=>`<div><span>${esc(st.label||"Marking point")}</span><strong>${Number(st.earned)||0}/${Number(st.max)||0}</strong>${st.note?`<small>${esc(st.note)}</small>`:""}</div>`).join("")}</div>`:""}`:`<div class="ai-review-answers"><div><small>Your answer</small><b class="${isCorrect?"is-good":"is-bad"}">${esc(selected)}</b></div><div><small>Correct answer</small><b class="is-good">${esc(correct)}</b></div></div>${options.length?`<div class="ai-review-options">${options.map((option,j)=>`<div class="ai-review-option${j===pick?" picked":""}${j===answer?" answer":""}"><b>${"ABCD"[j]||j+1}</b><span>${esc(option)}</span>${j===pick?`<small>Your answer</small>`:""}${j===answer?`<small>Correct</small>`:""}</div>`).join("")}</div>`:""}`}${item.explanation?`<div class="ai-review-explain"><b>${isWritten?"Marker's feedback":"Why this is the answer"}</b><p>${esc(item.explanation)}</p></div>`:""}${item.mistakes&&item.mistakes.length?`<div class="ai-review-tip is-warn"><b>What cost marks</b><ul>${item.mistakes.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:""}${item.tips&&item.tips.length?`<div class="ai-review-tip"><b>How to improve</b><ul>${item.tips.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:""}</div></details>`;
}
A.aiattempt=id=>{
 const a=D.at.find(x=>String(x.id)===String(id));if(!a)return;const meta=aiAssessmentMeta(a),type=aiAssessmentType(a),items=aiReviewItems(a),topics=aiTopicRows(meta),weak=topics.filter(t=>t.pct<80),wrong=items.filter(x=>!x.correct),score=Math.round((Number(a.score_pct)||0)*10)/10,dateText=a.created_at?new Date(a.created_at).toLocaleString("en-IN",{day:"numeric",month:"long",year:"numeric",hour:"numeric",minute:"2-digit"}):"Date not available",duration=Number(meta.elapsed_seconds||a.seconds)||0;
 const durationText=duration?`${Math.floor(duration/60)}m ${duration%60} sec`:"—",scoreLabel=type==="mock"&&meta.schema!==2?`${Number(a.correct)||0} / ${Number(a.total)||0} MCQs`:type==="mock"||Number(meta.written&&meta.written.questions)>0?`${Number(a.correct)||0} / ${Number(a.total)||0} marks`:`${Number(a.correct)||0} / ${Number(a.total)||0} correct`;
 const topicHtml=topics.length?`<section class="ai-review-section"><h3>Topic-by-topic result</h3><p class="mut sm">See which parts of this test were comfortable and which need another look.</p><div class="ai-review-topic-list">${topics.map(t=>`<div class="ai-review-topic-row"><div><b>${esc(t.topic)}</b><span>${t.earned}/${t.max} marks · ${t.pct}%</span></div><div class="prog"><i style="width:${Math.max(0,Math.min(100,t.pct))}%"></i></div></div>`).join("")}</div></section>`:`<section class="ai-review-section"><h3>Topic results</h3><p class="mut">Topic tags were not saved for this attempt.</p></section>`;
 const tips=[];weak.slice(0,3).forEach(t=>tips.push(`Revise ${t.topic}: read the worked example once, then solve 3 fresh questions without looking at the solution.`));if(wrong.length)tips.push(`Revisit the ${wrong.length} question${wrong.length===1?"":"s"} marked for review. Read the explanation, cover it, and try to explain the answer in your own words.`);if(!tips.length&&items.length)tips.push("You did well across the topics in this attempt. Try a harder difficulty or a mixed quiz to check that you can apply the ideas in new questions.");if(!tips.length&&meta.focus)tips.push(`Try another short quiz on ${meta.focus} and check whether your score improves.`);
 const questionHtml=items.length?`<section class="ai-review-section"><div class="row between ai-review-section-head"><div><h3>Question-by-question review</h3><p class="mut sm">Open any question to see your answer, the correct answer and the explanation.</p></div><span class="tag">${wrong.length} to revisit</span></div><div class="ai-review-question-list">${items.map(aiReviewQuestion).join("")}</div></section>`:`<div class="ai-review-legacy"><span class="tag">Older attempt</span><h3>Question details were not saved for this test</h3><p>When this attempt was recorded, OnlyBoards saved the score and topic totals only. It did not save the original questions or the answers selected, so those details cannot be recovered for this attempt. New AI quizzes and mocks will save a full review here.</p></div>`;
 modal(`<div class="an-panel-modal ai-attempt-review"><div class="an-panel-modal-head"><span class="tag c0">${type==="mock"?"AI MOCK REVIEW":"AI QUIZ REVIEW"}</span><h2>${esc(meta.focus||a.title||"Practice attempt")}</h2><p class="mut">${esc(a.subject||"Class 10")}${meta.chapter_name?" · "+esc(meta.chapter_name):""}${meta.difficulty?" · "+esc(meta.difficulty):""} · ${esc(dateText)}</p></div><div class="ai-review-summary"><div><small>Score</small><b>${score}%</b></div><div><small>${type==="mock"?"Marks earned":"Result"}</small><b>${esc(scoreLabel)}</b></div><div><small>Time taken</small><b>${esc(durationText)}</b></div><div><small>Questions to revisit</small><b>${items.length?wrong.length:"—"}</b></div></div>${topicHtml}${questionHtml}${tips.length?`<section class="ai-review-section"><h3>What to do next</h3><p class="mut sm">These suggestions are based on this attempt's topic scores and answers.</p><div class="ai-review-tip"><ul>${tips.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div></section>`:""}<div class="row gap ai-review-actions"><button class="btn" data-act="aiweak" data-a="${esc(a.id)}">Practise these topics</button><button class="btn sec" data-act="mclose">Close review</button></div></div>`);
};
A.aiweak=id=>{
 const a=D.at.find(x=>String(x.id)===String(id));if(!a)return;const meta=aiAssessmentMeta(a),topics=aiTopicRows(meta).filter(t=>t.pct<80).slice(0,4).map(t=>t.topic),focus=(topics.length?topics:[meta.focus||a.title||""]).filter(Boolean).join(", ").slice(0,600),route=a.chapter_id?`#/t/quiz~${a.chapter_id}`:"#/t/quiz";
 closeModal();location.hash=route;setTimeout(()=>{const subject=$("#cs");if(subject&&a.subject&&subject.value!==a.subject){subject.value=a.subject;subject.dispatchEvent(new Event("change",{bubbles:true}))}setTimeout(()=>{const topic=$("#tp");if(topic)topic.value=focus},80)},180);
};
function drawStudyIntel(){
 const e=$("#study-intel");if(!e)return;
 LN.refresh();
 const chapters=Array.isArray(D.ch)?D.ch:[],plans=PN.plans()||[],attempts=Array.isArray(D.at)?D.at:[],answerRows=CH.WR&&Array.isArray(CH.WR.rows)?CH.WR.rows:[];
 const norm=v=>String(v||"").trim().toLowerCase().replace(/\s+/g," ");
 const clamp=(v,min=0,max=100)=>Math.max(min,Math.min(max,v));
 const chapterById=id=>chapters.find(c=>String(c.id)===String(id))||null;
 const resolveChapter=(a,meta)=>{
  const direct=chapterById(a&&a.chapter_id);if(direct)return direct;
  const name=norm(meta&&meta.chapter_name),subject=norm(a&&a.subject);
  if(!name)return null;
  const hits=chapters.filter(c=>norm(c.name)===name&&(!subject||norm(c.subject)===subject));
  return hits.length===1?hits[0]:null;
 };
 const manualChapter=a=>{
  const direct=chapterById(a&&a.chapter_id);if(direct)return direct;
  const bank=a&&a.kind==="quiz"?D.quiz:D.mock,item=(bank||[]).find(x=>String(x.id)===String(a&&a.ref_id));
  return chapterById(item&&item.chapter_id);
 };

 // Combine chapter tests and chapter-linked AI practice, weighting recent attempts more heavily.
 const chapterScores=new Map();
 const addChapterScore=(c,a,source)=>{
  if(!c||!a||!Number.isFinite(Number(a.score_pct)))return;
  const id=String(c.id),g=chapterScores.get(id)||{chapter:c,scores:[]};
  g.scores.push({pct:clamp(Number(a.score_pct)),at:Date.parse(a.created_at||"")||0,source});chapterScores.set(id,g);
 };
 attempts.filter(a=>a.counted&&["quiz","mock"].includes(a.kind)).forEach(a=>addChapterScore(manualChapter(a),a,"chapter test"));
 const aiRows=attempts.filter(a=>a.kind==="ai"&&aiAssessmentType(a));
 aiRows.forEach(a=>addChapterScore(resolveChapter(a,aiAssessmentMeta(a)),a,"AI practice"));
 const chapterPerformance=new Map();
 chapterScores.forEach((g,id)=>{
  const sorted=g.scores.slice().sort((a,b)=>b.at-a.at),all=sorted.map(x=>x.pct),avg=all.reduce((n,x)=>n+x,0)/all.length,recent=all.slice(0,3),recentAvg=recent.reduce((n,x)=>n+x,0)/recent.length;
  // Recent results count more than old results, so an improving student is not judged only by an old low score.
  const effective=avg*.35+recentAvg*.65;
  chapterPerformance.set(id,{chapter:g.chapter,count:all.length,avg:Math.round(avg),recentAvg:Math.round(recentAvg),effective:Math.round(effective),sources:[...new Set(sorted.map(x=>x.source))]});
 });

 // One topic can receive evidence from AI topic scores, AI question reviews, classic quiz mistakes,
 // and written-answer feedback. Keep chapter + subject in the key so similarly named topics do not merge.
 const topicGroups=new Map();
 const getTopic=(subject,chapterId,topic)=>{
  const name=String(topic||"").trim();if(!name||norm(name)==="general")return null;
  const c=chapterById(chapterId),sub=String(subject||(c&&c.subject)||"").trim(),id=c?String(c.id):(chapterId?String(chapterId):"");
  const key=[norm(sub),id,norm(name)].join("|");
  if(!topicGroups.has(key))topicGroups.set(key,{name,subject:sub,chapterId:id||null,earned:0,max:0,sample:0,attempts:new Set(),wrong:0,manualMistakes:0,writtenMistakes:0,tips:[],notes:[],sources:new Set()});
  return topicGroups.get(key);
 };
 const pushUnique=(arr,value)=>{const text=String(value||"").trim();if(text&&!arr.some(x=>norm(x)===norm(text))&&arr.length<4)arr.push(text)};
 aiRows.forEach(a=>{
  const meta=aiAssessmentMeta(a),c=resolveChapter(a,meta),cid=c?c.id:null,subject=a.subject||(c&&c.subject)||"",id=String(a.id);
  aiTopicRows(meta).forEach(t=>{
   const g=getTopic(subject,cid,t.topic);if(!g)return;
   g.earned+=t.earned;g.max+=t.max;g.sample+=t.questions||t.max||0;g.attempts.add(id);g.sources.add("AI practice");
  });
  aiReviewItems(a).forEach(item=>{
   const isWritten=!!item.written,earned=Number(item.earned)||0,max=Number(item.max)||0;
   const isWrong=item.correct===false||(isWritten&&max>0&&earned<max);
   if(!isWrong)return;
   const questionTopic=!item.topic||norm(item.topic)==="general"?meta.focus:item.topic;
   const g=getTopic(subject,cid,questionTopic);if(!g)return;
   g.wrong++;g.attempts.add(id);g.sources.add("AI question review");
   if(isWritten){g.writtenMistakes++;(item.mistakes||[]).forEach(x=>pushUnique(g.notes,x));(item.tips||[]).forEach(x=>pushUnique(g.tips,x));}
   else pushUnique(g.notes,item.explanation||item.feedback||"");
  });
 });
 // Open mistakes from normal chapter quizzes and mocks are already loaded for this student by CH.who().
 (D.mis||[]).forEach(m=>{
  const a=attempts.find(x=>String(x.id)===String(m.attempt_id)),c=chapterById(m.chapter_id)||(a?manualChapter(a):null),g=getTopic(m.subject||(a&&a.subject)||(c&&c.subject),c&&c.id,m.topic);
  if(!g)return;g.manualMistakes++;g.sources.add("saved quiz mistakes");pushUnique(g.notes,m.why||m.q||"");
 });
 // Written-answer reports are loaded asynchronously by WR.draw(). Analytics awaits that load below.
 // Use classic quiz/mock reports here; AI written answers are represented in their attempt snapshots above.
 answerRows.filter(r=>["quiz","mock"].includes(String(r.source||""))).forEach(r=>{
  const c=chapterById(r.chapter_id),subject=r.subject||(c&&c.subject)||"",aid=String(r.attempt_id||r.id);
  (Array.isArray(r.items)?r.items:[]).forEach(item=>{
   const got=Number(item.got)||0,max=Number(item.marks)||0,mistakes=Array.isArray(item.mistakes)?item.mistakes:[],tips=Array.isArray(item.tips)?item.tips:[],tags=Array.isArray(item.tags)?item.tags:[];
   if(!(max>0)||got>=max&&!mistakes.length&&!tags.length)return;
   const g=getTopic(subject,c&&c.id,item.topic);if(!g)return;
   g.manualMistakes++;g.writtenMistakes++;g.attempts.add(aid);g.sources.add("written-answer review");mistakes.forEach(x=>pushUnique(g.notes,x));tips.forEach(x=>pushUnique(g.tips,x));
  });
 });

 const actions=[];
 // Also surface repeated written-answer habits even when a student did not tag the answer to a topic.
 const writingPatterns=new Map();let writtenAnswersSeen=0;
 answerRows.forEach(r=>(Array.isArray(r.items)?r.items:[]).forEach(item=>{
  writtenAnswersSeen++;
  const tags=Array.isArray(item.tags)?item.tags:[],mistakes=Array.isArray(item.mistakes)?item.mistakes:[];
  if(!tags.length&&!mistakes.length)return;
  (tags.length?tags:(mistakes.length?["written_answer_feedback"]:[])).forEach(tag=>{const key=String(tag||"other"),g=writingPatterns.get(key)||{count:0,examples:[]};g.count++;mistakes.forEach(x=>pushUnique(g.examples,x));(item.tips||[]).forEach(x=>pushUnique(g.examples,x));writingPatterns.set(key,g);});
 }));
 const commonWriting=[...writingPatterns.entries()].sort((a,b)=>b[1].count-a[1].count).slice(0,3),writingIssueCount=commonWriting.reduce((n,x)=>n+x[1].count,0);
 const topicWrittenGroups=[...topicGroups.values()].filter(g=>g.writtenMistakes>0);
 if(commonWriting.length&&!topicWrittenGroups.length){
  const nice=v=>String(v||"").replace(/_/g," ").replace(/\b\w/g,x=>x.toUpperCase());
  const labels=commonWriting.map(([tag,v])=>`${nice(tag)} (${v.count})`).join(", "),firstTip=commonWriting.flatMap(x=>x[1].examples)[0];
  actions.push({score:82+Math.min(12,writingIssueCount*2),kind:"writing",label:"Answer-writing pattern",title:"Improve your written answers",evidence:`${writtenAnswersSeen} marked answers · ${writingIssueCount} feedback flags`,detail:`Your marked answers most often need work on: ${labels}.${firstTip?` Try this fix: ${firstTip}`:" Open a marked answer to see the exact feedback and marking steps."}`,cta:"Review written feedback",target:{kind:"writing"}});
 }

 // Highest-value actions: weak subtopics supported by marks lost or repeat mistakes.
 [...topicGroups.values()].forEach(g=>{
  const accuracy=g.max>0?g.earned/g.max*100:null,issues=g.wrong+g.manualMistakes;
  const scoreEvidence=accuracy!==null&&accuracy<75&&g.sample>=1,repeatEvidence=issues>=2,writtenEvidence=g.writtenMistakes>0;
  if(!scoreEvidence&&!repeatEvidence&&!writtenEvidence) return;
  if(accuracy!==null&&accuracy>=88&&issues===0)return;
  const severity=66+(accuracy===null?0:(100-accuracy)*.34)+Math.min(24,issues*6)+(writtenEvidence?7:0);
  const pieces=[];
  if(accuracy!==null)pieces.push(`${Math.round(g.earned*10)/10}/${Math.round(g.max*10)/10} marks (${Math.round(accuracy)}%) across ${g.attempts.size||1} practice attempt${(g.attempts.size||1)===1?"":"s"}`);
  if(issues)pieces.push(`${issues} saved answer${issues===1?"":"s"} to revisit`);
  let detail=pieces.join(" · ")||"Your saved answer feedback highlights this topic for another look.";
  const advice=g.tips[0]||g.notes[0];if(advice)detail+=` One useful fix: ${advice}`;
  const c=chapterById(g.chapterId),writtenOnly=writtenEvidence&&g.writtenMistakes>=Math.max(1,g.wrong);
  actions.push({score:severity,kind:writtenOnly?"writing":"topic",label:writtenOnly?"Answer-writing focus":"Topic to revisit",title:g.name+(c?` · ${c.name}`:""),detail,evidence:accuracy!==null?`${Math.round(accuracy)}% topic score`:`${issues} saved issues`,cta:writtenOnly?"Review written feedback":"Practise this topic",target:writtenOnly?{kind:"writing"}:{kind:"quiz",subject:g.subject,chapterId:g.chapterId,topic:g.name}});
 });

 // Older AI attempts may pre-date question-level saving. If such an attempt has a low score
 // but no topic breakdown, still give the learner a useful broad revision action instead of
 // silently ignoring that result. Newer attempts use the more precise topic/question signals above.
 const unmappedAi=aiRows.filter(a=>{
  const score=Number(a.score_pct),meta=aiAssessmentMeta(a);
  return Number.isFinite(score)&&score<70&&!aiTopicRows(meta).length&&!aiReviewItems(a).length;
 }).sort((a,b)=>(Date.parse(b.created_at||"")||0)-(Date.parse(a.created_at||"")||0)).slice(0,2);
 unmappedAi.forEach(a=>{
  const meta=aiAssessmentMeta(a),score=clamp(Number(a.score_pct)),type=aiAssessmentType(a),focus=String(meta.focus||a.title||"General practice").replace(/^AI\s*(quiz|mock)\s*:?[ \t]*/i,"").trim(),subject=a.subject||"";
  actions.push({score:74+(70-score)*.28,title:focus,label:"AI practice needs revision",evidence:`${score}% · ${type==="mock"?"AI mock":"AI quiz"}`,detail:`You scored ${score}% in this attempt. Its older saved record does not contain question-by-question or topic details, so try another focused quiz on this area to find exactly what needs work.`,cta:"Practise this area",target:{kind:"quiz",subject,topic:focus},kind:"ai-overall"});
 });

 // Weak chapter scores combine admin chapter tests and AI tests linked to the same chapter.
 chapterPerformance.forEach(g=>{
  if(g.effective>=70||(g.count===1&&g.effective>=60))return;
  const c=g.chapter,change=g.recentAvg-g.avg,trend=change>=10?` Your recent scores are up ${change} points, so keep that improvement going.`:"";
  actions.push({score:78+(70-g.effective)*.32,title:c.name,label:"Chapter score needs work",evidence:`${g.effective}% recent-weighted · ${g.count} test${g.count===1?"":"s"}`,detail:`Your average is ${g.avg}%, and your last ${Math.min(3,g.count)} result${g.count===1?"":"s"} average ${g.recentAvg}%. Try a focused chapter quiz.${trend}`,cta:"Practise this chapter",target:{kind:"quiz",subject:c.subject,chapterId:c.id,topic:""},kind:"chapter-score"});
 });

 // Follow the actual theory/practice/test phase. A chapter that has finished its learning checklists
 // should be directed to a test, not repeatedly told to finish studying.
 const chapterProgress=chapters.map(c=>({c,state:LN.st(c.id),progress:Math.round(100*LN.st(c.id).frac),weight:Number(c.marks)||3}));
 chapterProgress.forEach(x=>{
  const {c,state,progress,weight}=x;if(state.complete)return;
  const testStates=Object.values(state.tests||{}),hasTests=testStates.some(t=>t&&t.has),pending=testStates.filter(t=>t&&t.has&&!t.attempted).length;
  if(state.theoryDone&&state.practiceDone){
   if(pending||!hasTests){
    const detail=pending?`Your theory and practice checklists are complete. ${pending} available test section${pending===1?" has":"s have"} not been attempted yet.`:"Your theory and practice are complete. Take a mixed AI quiz to check what you remember before the chapter test.";
    actions.push({score:57+weight,title:c.name,label:"Ready for a test",evidence:pending?`${pending} test section${pending===1?"":"s"} left`:"Study checklists complete",detail,cta:"Take a chapter quiz",target:{kind:"quiz",subject:c.subject,chapterId:c.id,topic:""},kind:"chapter-test"});
   }
   return;
  }
  if(progress>=100)return;
  const stage=!state.theoryDone?"theory":"practice",detail=!state.theoryDone?`You have finished ${progress}% of this chapter. Complete the available notes, videos or mind-map checklist before moving to practice.`:`Your theory checklist is complete. Finish the chapter's PYQs and sample-paper checklist, then take a test. Current progress: ${progress}%.`;
  actions.push({score:48+weight*1.15+(100-progress)*.12,title:c.name,label:stage==="theory"?"Finish studying":"Finish chapter practice",evidence:`${progress}% chapter progress · ${weight} marks`,detail,cta:"Open subject chapters",target:{kind:"chapter",subject:c.subject,chapterId:c.id},kind:"chapter-progress"});
 });

 // Planner tasks from the previous seven completed planner days: ignore breaks, excused and dropped work.
 const now=planToday(),recentPlans=plans.filter(p=>p.day<now&&p.day>=E.add(now,-7)),missedByChapter={};let generalMissed=0;
 recentPlans.forEach(p=>(p.tasks||[]).forEach(t=>{
  if(!t||t.done||t.dropped||t.excused||t.type==="break")return;
  if(t.chapter_id){const id=String(t.chapter_id);missedByChapter[id]=(missedByChapter[id]||0)+1;}else generalMissed++;
 }));
 Object.entries(missedByChapter).sort((a,b)=>b[1]-a[1]).slice(0,3).forEach(([id,count])=>{const c=chapterById(id);if(!c)return;actions.push({score:38+Math.min(18,count*4),title:c.name,label:"Planner catch-up",evidence:`${count} unfinished task${count===1?"":"s"} · last 7 days`,detail:`You have ${count} unfinished task${count===1?"":"s"} for this chapter in the last seven days. Add a shorter study slot and complete one at a time.`,cta:"Open my planner",target:{kind:"planner"},kind:"planner"})});
 if(generalMissed)actions.push({score:35+Math.min(16,generalMissed*3),title:"Your study plan",label:"Planner catch-up",evidence:`${generalMissed} unfinished task${generalMissed===1?"":"s"}`,detail:`You have ${generalMissed} unfinished planner task${generalMissed===1?"":"s"} without a chapter tag. Move them to a realistic day or shorten the study slots.`,cta:"Open my planner",target:{kind:"planner"},kind:"planner"});

 // Keep the five strongest actions while preserving a useful mix: repeated topic advice
 // should not hide answer-writing, chapter-stage or planner actions whenever those exist.
 const distinct=[],keys=new Set(),categoryCounts={topic:0,writing:0,chapterScore:0,chapterStage:0,planner:0};
 const categoryOf=a=>a.kind==="topic"?"topic":a.kind==="writing"?"writing":a.kind==="chapter-score"||a.kind==="ai-overall"?"chapterScore":a.kind==="chapter-test"||a.kind==="chapter-progress"?"chapterStage":a.kind==="planner"?"planner":"other";
 const limits={topic:2,writing:1,chapterScore:1,chapterStage:1,planner:1};
 const addAction=a=>{
  const t=a.target||{},key=[t.kind||a.kind,t.chapterId||"",norm(t.subject),norm(t.topic),a.title].join("|");
  if(keys.has(key)||distinct.length>=5)return false;
  const category=categoryOf(a);if(limits[category]!=null&&categoryCounts[category]>=limits[category])return false;
  keys.add(key);distinct.push(a);if(categoryCounts[category]!=null)categoryCounts[category]++;return true;
 };
 actions.sort((a,b)=>b.score-a.score).forEach(addAction);
 // Fill unused places with the next strongest recommendations when one category had no signals.
 if(distinct.length<5)actions.sort((a,b)=>b.score-a.score).forEach(a=>{
  if(distinct.length>=5)return;
  const t=a.target||{},key=[t.kind||a.kind,t.chapterId||"",norm(t.subject),norm(t.topic),a.title].join("|");
  if(!keys.has(key)){keys.add(key);distinct.push(a);}
 });
 STUDY_INTEL_TARGETS=distinct.map(x=>x.target);
 const subjects=(S||[]).map(name=>{
  const set=chapterProgress.filter(x=>x.c.subject===name),total=set.reduce((a,x)=>a+x.weight,0)||1,coverage=Math.round(set.reduce((a,x)=>a+x.weight*x.progress,0)/total);
  return{name,coverage,count:set.length};
 }).filter(x=>x.count).sort((a,b)=>a.coverage-b.coverage);
 const sourceBits=["Chapter progress"];
 if(aiRows.length)sourceBits.push(`${aiRows.length} AI tests`);
 if((D.mis||[]).length)sourceBits.push(`${D.mis.length} saved quiz mistakes`);
 const writtenCount=writtenAnswersSeen;if(writtenCount)sourceBits.push(`${writtenCount} written answers`);
 if(recentPlans.length)sourceBits.push("planner history");
 const sourceHtml=sourceBits.map(x=>`<span class="study-intel-source">${esc(x)}</span>`).join("");
 const actionHtml=distinct.length?distinct.map((x,i)=>`<article class="study-intel-action-card" data-kind="${esc(x.kind||"topic")}"><div class="study-intel-action-top"><span class="study-intel-kind">${esc(x.label)}</span><span class="study-intel-evidence">${esc(x.evidence||"")}</span></div><h4>${esc(x.title)}</h4><p>${esc(x.detail)}</p><button type="button" class="btn sec sm study-intel-cta" data-act="studyintelgo" data-a="${i}">${I(x.target&&x.target.kind==="writing"?"pen":x.target&&x.target.kind==="planner"?"calendar":"spark",14)}${esc(x.cta||"Open")}</button></article>`).join(""):'<div class="study-intel-empty"><b>You are all caught up.</b><p>Keep studying and take a quiz after each chapter. Your next recommendations will update when new results or planner tasks are saved.</p><a class="btn sec sm" href="#/t/quiz">Take an AI quiz</a></div>';
 if(!chapters.length){e.innerHTML=`<div class="card empty"><p class="mut">Your chapter progress will appear here as you study.</p></div>`;return;}
 e.innerHTML=`<div class="study-intel-layout"><section class="card study-intel-card study-intel-primary"><div class="study-intel-heading"><div><h3>Do these next</h3><p class="mut sm">Your strongest next steps, ranked using your recent practice and study progress.</p></div><span class="study-intel-count">${distinct.length} action${distinct.length===1?"":"s"}</span></div><div class="study-intel-sources">${sourceHtml}</div><div class="study-intel-list">${actionHtml}</div></section><section class="card study-intel-card study-intel-subjects"><h3>Syllabus progress by subject</h3><p class="mut sm">Subjects with lower completion are shown first. Chapters with more marks count more.</p>${subjects.map(x=>`<div class="study-intel-subject-row"><div><b>${esc(x.name)}</b><strong>${x.coverage}%</strong></div><div class="prog"><i style="width:${x.coverage}%"></i></div><small>${x.coverage===100?"All chapter progress complete":"Weighted chapter progress"} · ${x.count} chapters</small></div>`).join("")||'<p class="mut sm">Start a chapter and your subject progress will show here.</p>'}</section></div>`;
}

A.studyintelgo=index=>{
 const target=STUDY_INTEL_TARGETS[Number(index)];if(!target)return;
 if(target.kind==="planner"){location.hash="#/planner";return;}
 if(target.kind==="chapter"){location.hash="#/subject/"+encodeURIComponent(target.subject||S[0]||"");return;}
 if(target.kind==="writing"){const el=$("#wrcard")||$("#wrsec");if(el)el.scrollIntoView({behavior:"smooth",block:"start"});return;}
 if(target.kind==="quiz"){
  location.hash=target.chapterId?`#/t/quiz~${target.chapterId}`:target.subject?`#/t/quiz~${encodeURIComponent(target.subject)}`:"#/t/quiz";
  const prefill=()=>{
   const subject=$("#cs");if(subject&&target.subject&&subject.tagName==="SELECT"&&subject.value!==target.subject){subject.value=target.subject;subject.dispatchEvent(new Event("change",{bubbles:true}));}
   const topic=$("#tp");if(topic)topic.value=target.topic||"";
  };
  setTimeout(prefill,220);setTimeout(prefill,460);
 }
};

/* ---------- simple graphical dashboard (same numbers as before, easier to read) ---------- */
function ringTile(pct, col, label, sub, big) {
  const p = Math.max(0, Math.min(100, pct)), c = 326.7;
  return `<div class="dtile"><div class="ringw"><svg viewBox="0 0 120 120"><circle class="rb" cx="60" cy="60" r="52"/><circle class="rf rfa" cx="60" cy="60" r="52" style="stroke:${col};stroke-dasharray:${c};stroke-dashoffset:${c};--o:${c * (1 - p / 100)}"/></svg><div class="rn"><b>${big != null ? big : Math.round(p)}</b>${big != null ? "" : "<span>%</span>"}</div></div><b class="dt-l">${label}</b><small class="mut">${sub}</small></div>`;
}
function drawDash(s, hasT) {
  const e = $("#dash"); if (!e) return; LN.refresh();
  const now = planToday(), days = Array.from({ length: 28 }, (_, i) => E.add(now, i - 27)), wk = days.slice(-7);
  const rowOf = d => (plan(d) || AN.map[d]) ? sn(d) : null;
  const mins = d => { const k = rowOf(d); return k ? Math.round(k.actualMins || k.spentMins || 0) : 0 };
  const wm = wk.map(mins), mx = Math.max(30, ...wm), W = 320, H = 130, bw = 26, gap = (W - 7 * bw) / 8;
  const lab = d => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "narrow" });
  const bars = wk.map((d, i) => { const k = rowOf(d), h = Math.max(3, (H - 34) * wm[i] / mx), x = gap + i * (bw + gap), ok = k && k.n && k.pct == 100; return `<g><rect class="cb dbar${ok ? " full" : ""}" style="--d:${i * 70}ms" x="${x}" y="${H - 22 - h}" width="${bw}" height="${h}" rx="7"/><text x="${x + bw / 2}" y="${H - 6}" class="ax" text-anchor="middle">${lab(d)}</text>${wm[i] ? `<text x="${x + bw / 2}" y="${H - 27 - h}" class="ax" text-anchor="middle">${wm[i]}</text>` : ""}</g>` }).join("");
  const totalMin = wm.reduce((a, v) => a + v, 0), activeDays = wm.filter(v => v > 0).length;
  const subs = (S || []).map(name => { const cs = D.ch.filter(c => c.subject == name); if (!cs.length) return null; const tw = cs.reduce((a, c) => a + (c.marks || 3), 0) || 1; return { name, v: Math.round(cs.reduce((a, c) => a + (c.marks || 3) * LN.st(c.id).frac, 0) / tw * 100) } }).filter(Boolean);
  const subCol = { "Mathematics": "#2547D0", "Science": "#0E9F6E", "Social Science": "#F59E0B", "English": "#DB2777", "Hindi": "#7C3AED" };
  const heat = days.map(d => { const k = rowOf(d), m = mins(d), lv = !k && !m ? 0 : k && k.pct == 100 ? 4 : k && k.pct >= 60 ? 3 : k && k.pct > 0 || m > 0 ? 2 : 1; return `<i class="hm l${lv}" title="${fmtD(d)}${k ? " · " + k.done + "/" + k.n + " tasks" : ""}"></i>` }).join("");
  const col = v => v >= 70 ? "#0E9F6E" : v >= 40 ? "#F59E0B" : "#EF4444";
  e.innerHTML = `<div class="drings">${ringTile(s.cover, col(s.cover), "Chapters done", "of syllabus")}${ringTile(s.adh, col(s.adh), "Plan tasks", "finished")}${ringTile(hasT ? s.tests : 0, hasT ? col(s.tests) : "#9CA3AF", "Test average", hasT ? "quiz and mock marks" : "no tests yet")}${ringTile(Math.min(100, s.a.streak * 100 / 14), "#F97316", "Study streak", "days in a row", s.a.streak)}</div>
<div class="g2 dgrid"><div class="card dcard"><div class="row between"><h3>Last 7 days</h3><span class="tag ${activeDays >= 5 ? "f" : "p"}">${activeDays}/7 days</span></div><p class="mut sm">Minutes studied each day. Green bars = whole plan finished.</p><svg viewBox="0 0 ${W} ${H}" class="chart dchart">${bars}</svg><div class="dsum"><b>${Math.round(totalMin / 60 * 10) / 10}h</b><span class="mut sm">studied this week</span></div></div>
<div class="card dcard"><h3>Syllabus by subject</h3><p class="mut sm">How much of each subject you have finished.</p>${subs.map((x, i) => `<div class="dsub wa" style="--i:${i}"><span>${esc(x.name)}</span><div class="prog"><i style="--w:${x.v}%;width:${x.v}%;background:${subCol[x.name] || "#2547D0"}"></i></div><b>${x.v}%</b></div>`).join("") || '<p class="mut sm">Your subjects will show here.</p>'}</div></div>
<div class="card dcard"><div class="row between"><h3>Your last 4 weeks</h3><span class="dleg mut sm">less <i class="hm l0"></i><i class="hm l2"></i><i class="hm l3"></i><i class="hm l4"></i> more</span></div><div class="heat">${heat}</div></div>`;
  $$(".rfa", e).forEach(r => { r.getBoundingClientRect(); r.style.strokeDashoffset = r.style.getPropertyValue("--o") });
  animateCharts(e);
}
function teacherHello() { const nm = firstName(); return nm ? "Hi " + esc(nm) + ", here is how you are doing" : "Here is how you are doing" }
function teacherNote(s, hasT) {
  const nm = firstName(), sfx = nm ? ", " + nm : "";
  if (!s.cover && !s.adh && !hasT) return "Welcome" + sfx + "! This page is your report card. It fills up as you study. Start with today's plan and come back tomorrow.";
  const lead = s.score >= 80 ? "Great work" + sfx + "! You are almost ready for the boards." : s.score >= 60 ? "Good going" + sfx + ". You are doing well and getting stronger." : s.score >= 35 ? "You are getting better" + sfx + ". A little study every day will take you far." : "Nice start" + sfx + ". Every day you study will push your score up.";
  const parts = [{ k: "cover", v: s.cover }, { k: "plan", v: s.adh }]; if (hasT) parts.push({ k: "test", v: s.tests });
  const low = parts.slice().sort((a, b) => a.v - b.v)[0];
  const focus = low.v >= 80 ? "Keep it up! Also revise your old chapters now and then so you do not forget them."
    : low.k == "cover" ? "Your weakest part is chapters: you have finished only " + s.cover + "% of them. Finish the chapters with more marks first."
    : low.k == "plan" ? "Your weakest part is your plan: you finished only " + s.adh + "% of your planned tasks. Make a lighter plan that you can finish fully."
    : "Your weakest part is test marks: you are scoring " + s.tests + "% on average. After every quiz, fix your mistakes before moving on.";
  return lead + " " + focus;
}
function analyticsPanelCard(key, title, description, icon, count, accent) {
  return `<button type="button" class="an-panel-card" data-act="anpanel" data-a="${key}" style="--panel-accent:${accent}" aria-label="Open ${title}: ${description}" title="${description}">
    <span class="an-panel-icon">${I(icon, 22)}</span><span class="an-panel-count">${esc(count)}</span>
    <strong>${title}</strong><span class="an-panel-desc">${description}</span>
    <span class="an-panel-open">Open report ${I("arrow", 14)}</span>
  </button>`;
}
V.analytics = a => `<div class="pg an-page">${pgh("How you are doing", "A simple look at your study, and what to do next.")}<div id="an2"><div class="skel"></div><div class="skel s2"></div></div></div>`;
AF.analytics = async a => {
  await loadAN(); const s = await score(), e = $("#an2"); if (!e) return; const plans = PN.plans();
  const rm = await sb.from("mistakes").select("id,status,created_at,cleared_at,topic,chapter_id,source").gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()); AMIS_ALL = rm.error ? [] : (rm.data || []).filter(x => String(x.source || "").toLowerCase() !== "ai"); AMIS = (D.mis || []).filter(x => String(x.source || "").toLowerCase() !== "ai");
  const hasT = bestScores().length > 0, tier = s.score < 35 ? "Warming up" : s.score < 60 ? "Building up" : s.score < 80 ? "Strong" : "Board ready";
  const bars = [
    ["Syllabus covered", s.cover, s.cover + "%", "How many chapters you have finished. Chapters with more marks count more."],
    ["Following your plan", s.adh, s.adh + "%", "Tasks you finished out of the tasks you planned in the last 7 days."],
    ["Quiz and mock marks", hasT ? s.tests : 0, hasT ? s.tests + "%" : "Not started", "Your average marks in quizzes and mocks (best try of each one)."]
  ];
  e.innerHTML = `<div class="card tn-card"><div class="tn-top"><div class="tn-meter">${meter("ameter")}<p class="tn-tier">${tier}</p></div><div class="tn-text"><span class="tag c0">Your report card</span><h2>${teacherHello()}</h2><p class="tn-msg">${esc(teacherNote(s, hasT))}</p><div class="tn-chips"><span class="chip">${I("trophy", 15)}Class rank #${s.a.rank}</span><span class="chip">${I("star", 15)}${+s.a.points} points</span><span class="chip">${I("flame", 15)}${s.a.streak} day streak</span></div></div></div>
<p class="mut sm tn-foot">Tap the meter to watch it move again.</p></div>
<div class="sh2 an-snaps-h"><h2>Your last 3 days</h2><span class="mut sm">Tap a card for the full picture of that day.</span></div><div id="snaps3"></div>
<div id="dash"></div>
<div class="sh2"><h2>What to do next</h2><span class="mut sm">Do these in order. The first one matters most.</span></div><div id="study-intel"></div>
<div class="sh2" id="wrsec"><h2>Answer writing</h2><span class="mut sm">Marked step by step. Open a card to see where marks were lost.</span></div><div id="wrcard"></div>
<div class="sh2 an-panel-heading"><h2>Explore your progress</h2><span class="mut sm">Open a box to see the full report, charts and results.</span></div>
<div class="an-panel-grid">
${analyticsPanelCard("mistakes", "Mistakes to fix", "Review the questions you missed and learn how to fix them.", "bulb", `${D.mis.filter(x => String(x.source || "").toLowerCase() !== "ai").length} open`, "#E5A11A")}
${analyticsPanelCard("week", "Your week", "Compare your study time and tasks this week or last week.", "chart", "7-day report", "#5574E8")}
${analyticsPanelCard("days", "Your days at a glance", "Open a day to see what you planned and what you finished.", "calendar", `${planDays().length} saved days`, "#159B78")}
${analyticsPanelCard("badges", "Quiz & mock results", "Check your best scores and the badges you have earned.", "trophy", `${D.at.filter(x => x.counted && ["quiz", "mock"].includes(x.kind)).length} attempts`, "#8C68D8")}
${analyticsPanelCard("ai", "Practice with AI", "See your AI quiz and mock marks, including topic scores.", "spark", `${D.at.filter(x => x.kind === "ai" && aiAssessmentType(x)).length} AI tests`, "#D56A9B")}
${analyticsPanelCard("journey", "Your learning journey", "See how your study time and test marks change over time.", "tree", `${plans.length} days tracked`, "#0B9EAE")}
</div>`;
  fillMeter("ameter", s.score); drawSnaps3(); if (CH.WR) await CH.WR.draw(); drawStudyIntel(); drawDash(s, hasT);
  if (a == "fix") setTimeout(() => { const w = $(".an-panel-grid"); if (w) w.scrollIntoView({ behavior: "smooth", block: "start" }) }, 500);
};

/* Each analytics tile opens its full report in a focused, scrollable modal. */
A.anpanel = key => {
  const panels = {
    mistakes: {
      title: "Mistakes to fix",
      intro: "Questions you got wrong are grouped by the quiz or mock you took. Revise them and try again to clear them.",
      body: '<div class="an-panel-hint">Start with the questions you missed most recently. Each card explains why an answer was wrong and how to fix it.</div><div id="wkn"></div>',
      draw: drawWeak
    },
    week: {
      title: "Your week",
      intro: "Compare this week with last week. The charts show your planned study, finished tasks and quiz or mock marks.",
      body: '<div class="sh2 an-modal-toolbar"><h2>Choose a week</h2><div class="row gap wknav"><button class="ib" data-act="wkn" data-a="1" aria-label="Earlier week">&larr;</button><div id="wklab" class="wklab"></div><button class="ib" data-act="wkn" data-a="-1" aria-label="Later week">&rarr;</button></div></div><div class="an-panel-hint">Grey bars show the time you planned. The lines show how many tasks you finished and how much of that time you studied.</div><div id="wkr"></div>',
      draw: drawWeek
    },
    days: {
      title: "Your days at a glance",
      intro: "Choose any day to see what you planned, what you finished and how much time you spent studying.",
      body: '<div class="an-panel-hint">Swipe or use the arrows to move through your saved days. Tap a day card to open its report.</div><div id="snaps"></div>',
      draw: drawSnaps
    },
    badges: {
      title: "Quiz & mock results",
      intro: "See your best score for each quiz or mock, and find out what to practise next.",
      body: `<div class="sh2 an-modal-toolbar"><h2>Arrange your results</h2><div class="seg"><button class="on" data-act="bsort" data-a="chapter">By subject and chapter</button><button data-act="bsort" data-a="badge">By badge</button></div></div><div class="an-panel-hint">Mastered means ${+st("master_pct", 90)}% or more. Qualified means you passed. Below means you need a little more practice. Tap a row to try again.</div><div id="bdb"></div>`,
      draw: drawBadges
    },
    ai: {
      title: "Practice with AI",
      intro: "These are quizzes and mocks created by AI. They are kept separate from your chapter tests.",
      body: '<div class="an-panel-hint">Check your average score, your best score and the topics where you can win back marks.</div><div id="ai-assess"></div>',
      draw: drawAiAssess
    },
    journey: {
      title: "Your learning journey",
      intro: "Follow your progress over time. Change the date range and tap a day on the graph to see its details.",
      body: '<div class="an-panel-hint">Use 7, 14 or 30 days to zoom in, or choose All to see your full study history. The graph makes it easier to spot your good study days.</div><div class="card an-journey-card"><div id="ovg"></div></div>',
      draw: drawOverall
    }
  };
  const panel = panels[key]; if (!panel) return;
  WK = 0; BSORT = "chapter"; OVR = 14; OVSEL = -1;
  modal(`<div class="an-panel-modal"><div class="an-panel-modal-head"><span class="tag c0">YOUR ANALYTICS</span><h2>${panel.title}</h2><p class="mut">${panel.intro}</p></div><div class="an-panel-modal-body" id="an-panel-body">${panel.body}</div></div>`);
  const body = $("#an-panel-body"); if (body) { panel.draw(); if (key === "journey") animateCharts(body); }
};

function plan(d) { return PN.plans().find(x => x.day == d) }
/* ---- server-verified numbers (analytics_days RPC). Study time is only what the timer really logged; planned time is never counted as studied. ---- */
let AN = { days: [], map: {}, att: [], ok: false };
async function loadAN() {
  try {
    const r = await sb.rpc("analytics_days", { p_from: E.add(planToday(), -120), p_to: planToday() });
    if (r.error || !r.data || r.data.error) { AN = { days: [], map: {}, att: [], ok: false }; return false }
    AN = { days: r.data.days || [], map: {}, att: r.data.attempts || [], ok: true }; AN.days.forEach(x => { AN.map[x.day] = x }); return true;
  } catch (e) { AN = { days: [], map: {}, att: [], ok: false }; return false }
}
const stShape = x => {
  const c = x.counts || {}, secs = (x.actual_secs_completed || 0) + (x.actual_secs_partial || 0), n = x.planned_tasks || 0;
  return { n, done: x.done_tasks || 0, pct: n ? Math.round((x.done_tasks || 0) / n * 100) : 0, plannedMins: x.planned_mins || 0, doneMins: x.done_planned_mins || 0,
    actualMins: Math.round(secs / 60), spentMins: Math.round(secs / 60), counts: c, raw: x, live: !x.frozen, server: true,
    missed: (x.tasks || []).filter(t => t.state != "done").map(t => ({ id: t.id, title: t.title, type: t.type, mins: t.mins, state: t.state, chapter_id: t.chapter_id, secs: t.secs, dropped: t.state == "deferred" || t.state == "emergency", excused: t.state == "emergency" })) };
};
/* one day in the shape the rest of this page expects; falls back to the browser copy only if the server call failed (and says so) */
const sn = d => { const x = AN.map[d]; if (x) return stShape(x); const p = plan(d); return p ? Object.assign(ds(p.tasks), { server: false }) : { n: 0, done: 0, pct: 0, plannedMins: 0, doneMins: 0, actualMins: 0, spentMins: 0, missed: [], counts: {}, server: false } };
const planDays = () => (AN.ok ? AN.days.map(x => x.day) : PN.plans().map(x => x.day));
const BUCKETS = [["learn", "Learning new topics"], ["practice", "Practice (PYQs, sample papers)"], ["test", "Quizzes and mocks"], ["revision", "Revision and fixes"]];
const mm = m => m >= 60 ? Math.floor(m / 60) + "h " + (m % 60 ? m % 60 + "m" : "") : m + "m";

/* daily snapshot boxes: the latest three days sit at the top of the page; "Your days at a glance" lists every saved day */
function snapCard(day, first) {
  const k = sn(day), isT = day == planToday(), dn = first ? E.diff(first, day) + 1 : 1, c = k.counts || {};
  const flags = [c.partial ? c.partial + " partly done" : "", c.deferred ? c.deferred + " moved" : "", c.missed ? c.missed + " missed" : "", isT && c.pending ? c.pending + " to go" : ""].filter(Boolean).join(" · ");
  return `<button class="snc dsn" data-act="snapo" data-a="${day}" aria-label="Open the snapshot for ${fmtL(day)}"><span class="row between"><span class="tag ${isT ? "c0" : ""}">${isT ? "Today" : "Day " + dn}</span><span class="tag ${k.live ? "c1" : ""}">${k.live ? "Live" : "Final"}</span></span><b>${fmtD(day)}${isT ? "" : " · Day " + dn}</b><div class="ringw sm"><svg viewBox="0 0 120 120"><circle class="rb" cx="60" cy="60" r="52"/><circle class="rf" cx="60" cy="60" r="52" style="stroke-dasharray:326.7;stroke-dashoffset:${326.7 * (1 - k.pct / 100)}"/></svg><div class="rn"><b>${k.pct}</b><span>%</span></div></div><small class="mut">${k.done}/${k.n} tasks · ${hrs(k.actualMins)}h logged of ${hrs(k.plannedMins)}h planned</small>${flags ? `<small class="snflags">${flags}</small>` : ""}</button>`;
}
function drawSnaps3() {
  const e = $("#snaps3"); if (!e) return; const days = planDays();
  if (!days.length) { e.innerHTML = `<div class="card empty"><span class="ico">${I("calendar", 24)}</span><h3>No snapshots yet</h3><p class="mut">Get your first daily plan and Day 1 appears here.</p><a class="btn" href="#/planner">Open planner</a></div>`; return }
  const first = days[0], last3 = days.slice(-3).reverse();
  e.innerHTML = `${AN.ok ? "" : `<p class="mut sm">Server numbers could not be loaded, so these figures come from this device and may be incomplete. Refresh to try again.</p>`}<div class="snapw"><button class="ib sna l" data-act="snapn" data-a="-1" aria-label="Previous snapshot">&larr;</button><div class="snap sn3" id="snap" tabindex="0">${last3.map(d => snapCard(d, first)).join("")}</div><button class="ib sna r" data-act="snapn" data-a="1" aria-label="Next snapshot">&rarr;</button></div><p class="mut sm snhint">Swipe or use the arrows. Today's card updates as you finish tasks. At 8:00 AM a day is frozen and never changes.</p>`;
}
function drawSnaps() {
  const e = $("#snaps"); if (!e) return; const days = planDays().slice().reverse();
  if (!days.length) { e.innerHTML = `<div class="card empty"><span class="ico">${I("calendar", 24)}</span><h3>No snapshots yet</h3><p class="mut">Get your first daily plan and Day 1 appears here.</p><a class="btn" href="#/planner">Open planner</a></div>`; return }
  const first = days[days.length - 1];
  e.innerHTML = `<div class="snapw"><button class="ib sna l" data-act="snapn" data-a="-1" aria-label="Previous">&larr;</button><div class="snap sn3" id="snap" tabindex="0">${days.map(d => snapCard(d, first)).join("")}</div><button class="ib sna r" data-act="snapn" data-a="1" aria-label="Next">&rarr;</button></div>`;
}
A.snapn = (a, el) => { const e = (el && el.parentElement && $(".snap", el.parentElement)) || $("#snap") || $(".snap"); if (e) e.scrollBy({ left: +a * Math.max(240, e.clientWidth * .85), behavior: "smooth" }) };
let SNT = null;
A.snapo = async d => {
  const render = () => { const b = $("#snapbody"); if (b) b.innerHTML = snapBody(d) };
  modal(`<h2 class="mh">${d == planToday() ? "Today · " + fmtD(d) : fmtL(d)}</h2><div id="snapbody">${snapBody(d)}</div>`); setTimeout(() => animateCharts($("#snapbody")), 60);
  clearInterval(SNT); if (d == planToday()) SNT = setInterval(async () => { if (!$("#snapbody")) { clearInterval(SNT); return } await loadAN(); render(); animateCharts($("#snapbody")) }, 20000);
};
/* A short note written only from the day's numbers. No guessing, no generic praise. */
function snapCoach(d, k) {
  const nm = ((D.prof && D.prof.full_name) || "").split(" ")[0], hi = nm ? nm + ", " : "", c = k.counts || {}, live = d == planToday(), list = k.missed.filter(t => t.state == "missed" || t.state == "partial").map(t => t.title);
  const names = list.slice(0, 3).map(t => '"' + t + '"').join(", ") + (list.length > 3 ? " and " + (list.length - 3) + " more" : "");
  if (!k.n) return hi + "there was no plan on this day.";
  let t;
  if (live) t = hi + "so far today you finished " + k.done + " of " + k.n + " tasks and logged " + mm(k.actualMins) + " on the timer" + (c.pending ? ", with " + c.pending + " still ahead." : ".") + (k.done == k.n ? " The whole plan is done. Well done." : "");
  else if (k.done == k.n) t = hi + "you finished all " + k.n + " tasks and logged " + mm(k.actualMins) + " on the timer. That is a complete day.";
  else if (k.done == 0 && !c.partial) t = hi + "no task was finished on this day. That happens, and nothing was deleted: all " + k.n + " tasks were carried forward to your next plans.";
  else t = hi + "you finished " + k.done + " of " + k.n + " tasks and logged " + mm(k.actualMins) + (k.done / k.n >= .7 ? ". A steady day." : ".");
  if (!live && list.length) t += " Not finished: " + names + ". " + (list.length == 1 ? "It was" : "They were") + " carried forward, not forgotten.";
  if (c.deferred) t += " You moved " + c.deferred + " task" + (c.deferred > 1 ? "s" : "") + " with the later button.";
  if (c.emergency) t += " " + c.emergency + " emergency release" + (c.emergency > 1 ? "s were" : " was") + " used, with no penalty.";
  const closed = planDays().filter(x => x <= d && x < planToday()).slice(-3), lowRuns = closed.filter(x => { const q = sn(x); return q.n >= 2 && q.done / q.n < .5 });
  if (!live && closed.length == 3 && lowRuns.length >= 2) t += " Several recent days finished under half of the plan, so the planner will ask whether to keep or adjust your roadmap. You always choose; nothing changes by itself.";
  return t;
}
function snapBody(d) {
  const k = sn(d); if (!k.n) return '<p class="mut">No plan for this day.</p>'; const c = k.counts || {}, live = d == planToday(), raw = k.raw || {};
  const tot = Math.max(1, k.n), seg = [["done", "Completed", c.done ?? k.done, "var(--ok,#0E9F6E)"], ["partial", "Partly done", c.partial || 0, "#E5A11A"], ["deferred", "Moved with later", (c.deferred || 0) + (c.emergency || 0), "#8C68D8"], [live ? "pending" : "missed", live ? "Still to do" : "Missed", live ? (c.pending || 0) : (c.missed || 0), live ? "var(--mut,#9aa3b2)" : "#E5484D"]];
  const pm = Math.max(1, k.plannedMins, k.actualMins);
  const bt = raw.by_type || {}, types = BUCKETS.map(([key, lab]) => { const b = bt[key] || {}, pl = b.planned_mins || 0, ac = Math.round((b.actual_secs || 0) / 60); return pl || ac ? [lab, pl, ac] : null }).filter(Boolean);
  const cum = {}, add = {};
  AN.days.filter(x => x.day <= d).forEach(x => Object.keys(x.chapter_secs || {}).forEach(cid => { if (cid == "none") return; const m = Math.round(x.chapter_secs[cid] / 60); if (!m) return; cum[cid] = (cum[cid] || 0) + m; if (x.day == d) add[cid] = (add[cid] || 0) + m }));
  const rows = Object.keys(cum).map(c2 => [c2, cum[c2], add[c2] || 0]).sort((a, b) => b[1] - a[1]).slice(0, 10), mx = Math.max(1, ...rows.map(r => r[1]));
  const stl = { missed: "missed", partial: "partly done", deferred: "moved with later", emergency: "emergency, no penalty", pending: "still to do" };
  return `<div class="snp">${k.server ? "" : '<p class="mut sm">Server numbers were not available, so this uses this device\'s copy and may be incomplete.</p>'}
<div class="card inner"><h3>Planned vs what you did</h3><div class="wb wa"><span>Planned</span><div class="prog"><i style="--w:${k.plannedMins / pm * 100}%"></i></div><b>${mm(k.plannedMins)}</b></div><div class="wb wa" style="--i:1"><span>Logged on timer</span><div class="prog ok"><i style="--w:${k.actualMins / pm * 100}%"></i></div><b>${mm(k.actualMins)}</b></div><p class="sm"><b>${k.done}</b> of <b>${k.n}</b> tasks done${live ? " so far. This updates as you work." : "."}</p><p class="mut sm">Only time the stopwatch really ran is counted. Planned time is never counted as studied.</p></div>
<div class="card inner"><h3>Where your time went</h3><div class="tsplit" role="img" aria-label="Tasks by outcome">${seg.map(x => x[2] ? `<i style="flex:${x[2]};background:${x[3]}" title="${x[1]}: ${x[2]}"></i>` : "").join("")}</div><div class="tleg">${seg.map(x => `<span><i style="background:${x[3]}"></i>${x[1]} <b>${x[2]}</b></span>`).join("")}</div>${types.length ? types.map(t => `<div class="wb wa hb"><span>${t[0]}</span><div class="prog"><i style="--w:${Math.min(100, t[2] / Math.max(1, t[1], t[2]) * 100)}%"></i></div><b>${t[2]}m <small class="mut">of ${t[1]}m</small></b></div>`).join("") : ""}<p class="mut sm">Time outside these tasks (breaks, your own to-dos, anything not on the stopwatch) is not measured, so it is not shown here.</p>${k.missed.length ? `<div class="mt">${k.missed.map(t => `<div class="cl"><span class="bx x">${I("x", 12)}</span><span class="tx">${esc(t.title)}</span><small class="mut">${t.mins} min · ${stl[t.state] || t.state}${t.secs ? " · " + mm(Math.round(t.secs / 60)) + " on timer" : ""}</small></div>`).join("")}</div>` : '<p class="sm mt">Nothing skipped or missed.</p>'}</div>
<div class="card inner coachc"><h3>Your coach says</h3><p>${esc(snapCoach(d, k))}</p><p class="mut sm">Written from this day's numbers only.</p></div>
<div class="card inner"><h3>Time you gave each chapter</h3>${rows.length ? rows.map((r, i) => { const ch = chap(r[0]); return `<div class="wb wa hb" style="--i:${i}"><span>${esc(ch ? ch.name : "Chapter")}</span><div class="prog"><i style="--w:${r[1] / mx * 100}%"></i>${r[2] ? `<u style="--w:${r[2] / mx * 100}%"></u>` : ""}</div><b>${r[1]}m</b></div>` }).join("") + '<p class="mut sm">Totals so far across all days. The bright part is what you added on this day.</p>' : '<p class="mut sm">Work on a task with the stopwatch to see time here.</p>'}</div></div>`;
}
/* weekly report: planned pace vs what the timer and your answers really show; page back through earlier weeks */
A.wkn = a => { /* a = 1: one week earlier, a = -1: one week later */
  const next = WK + +a; if (next < 0) return; const first = planDays()[0];
  if (+a > 0 && first && E.add(planToday(), -6 - WK * 7) <= first) return tt("That is the first week of your plans.");
  WK = next; drawWeek();
};
function weekDays() { const out = []; for (let i = 6; i >= 0; i--) out.push(E.add(planToday(), -i - WK * 7)); return out }
function drawWeek() {
  const e = $("#wkr"); if (!e) return; const days = weekDays(), have = days.filter(d => AN.map[d] || plan(d)), lab = $("#wklab");
  const live = days.includes(planToday()), partial = have.length < 7 || live;
  if (lab) lab.innerHTML = `<b>${fmtD(days[0])} to ${fmtD(days[6])}</b><small class="mut">${have.length} of 7 days had a plan${live ? ". Today is still in progress" : ""}</small>`;
  const prev = $('[data-act="wkn"][data-a="1"]'), nxt = $('[data-act="wkn"][data-a="-1"]'), first = planDays()[0]; if (nxt) nxt.disabled = WK == 0; if (prev) prev.disabled = !first || days[0] <= first;
  if (!have.length) { e.innerHTML = `<div class="card empty"><h3>No plan in this week</h3><p class="mut">Get your daily plan and this week's report will appear here.</p></div>`; return }
  const rows = days.map(d => ({ d, k: sn(d), has: !!(AN.map[d] || plan(d)) })), mx = Math.max(60, ...rows.map(r => Math.max(r.k.plannedMins, r.k.actualMins))), dl = days.map(d => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short" }));
  const sum = f => rows.reduce((a, r) => a + f(r.k), 0), tp = sum(k => k.plannedMins), ta = sum(k => k.actualMins), tn = sum(k => k.n), td = sum(k => k.done), cc = key => rows.reduce((a, r) => a + ((r.k.counts || {})[key] || 0), 0);
  const bsum = {}; BUCKETS.forEach(([key]) => { bsum[key] = [0, 0] }); rows.forEach(r => { const bt = (r.k.raw && r.k.raw.by_type) || {}; BUCKETS.forEach(([key]) => { const b = bt[key]; if (b) { bsum[key][0] += b.planned_mins || 0; bsum[key][1] += Math.round((b.actual_secs || 0) / 60) } }) });
  const att = AN.att.filter(x => days.includes(x.day) && x.counted && !x.late), avg = att.length ? Math.round(att.reduce((a, x) => a + +x.score, 0) / att.length) : null;
  const cmp = (l, ideal, act, u) => `<div class="cmp wa"><span>${l}</span><div class="cmb"><div class="prog"><i style="--w:100%"></i></div><div class="prog ok"><i style="--w:${ideal ? Math.min(100, act / ideal * 100) : 0}%"></i></div></div><b>${act}${u} <small class="mut">of ${ideal}${u} planned</small></b></div>`;
  const carry = cc("missed") + cc("partial") + cc("deferred") + cc("emergency");
  e.innerHTML = `${partial ? `<p class="mut sm wkpart">${I("bell", 13)} ${have.length < 7 ? "Only " + have.length + " of the 7 days had a plan, so totals are for those days and are not comparable with a full week. " : ""}${live ? "Today is not finished yet. " : ""}</p>` : ""}<div class="g2"><div class="card"><h3>How each day went</h3>${lineChart([{ n: "Tasks finished (%)", v: rows.map(r => r.has ? r.k.pct : null), c: "#0E9F6E", area: true }, { n: "Planned time logged (%)", v: rows.map(r => r.has && r.k.plannedMins ? Math.min(100, Math.round(r.k.actualMins / r.k.plannedMins * 100)) : null), c: "#2547D0" }], dl, { bars: rows.map(r => r.k.plannedMins / mx * 100), barLabel: "Time you planned" })}<p class="mut sm">Grey bars = planned time. Green line = tasks finished. Blue line = share of the planned time the stopwatch logged.</p></div>
<div class="card"><h3>Planned vs achieved</h3>${cmp("Tasks finished", tn, td, "")}${cmp("Study time (min)", tp, ta, "")}${BUCKETS.map(([key, l]) => cmp(l + " (min)", bsum[key][0], bsum[key][1], "")).join("")}<div class="row between mt wrap"><span class="chip">${I("quiz", 14)}${att.length} quizzes and mocks</span><span class="chip">${I("chart", 14)}Average ${avg == null ? "not enough data" : avg + "%"}</span><span class="chip">${I("refresh", 14)}${carry} task${carry == 1 ? "" : "s"} carried forward</span></div><p class="mut sm">Units: minutes of timer time vs minutes planned. Quiz and mock averages use only attempts that count towards badges.</p></div></div>`;
  animateCharts(e);
}
/* weakness and improvement */
function groupByAttempt() { const m = {}; (D.mis || []).filter(x => String(x.source || "").toLowerCase() !== "ai").forEach(x => { (m[x.attempt_id] = m[x.attempt_id] || []).push(x) }); return Object.keys(m).map(k => ({ id: +k, list: m[k], at: D.at.find(a => a.id == k) })).sort((a, b) => b.id - a.id) }
function drawWeak() {
  const e = $("#wkn"); if (!e) return; if (!WKR.loaded && !drawWeak.t) { drawWeak.t = 1; loadWeakRules().then(() => { drawWeak.t = 0; if ($("#wkn")) drawWeak() }) } const manualMistakes = (D.mis || []).filter(x => String(x.source || "").toLowerCase() !== "ai"), g = groupByAttempt(), all = manualMistakes.map(x => Object.assign({}, x, { chapter_name: (chap(x.chapter_id) || {}).name }));
  const pat = E.patterns(all), wk = new Date(Date.now() - 7 * 864e5), thisW = AMIS_ALL.filter(m => new Date(m.created_at) >= wk), clr = AMIS_ALL.filter(m => m.cleared_at && new Date(m.cleared_at) >= wk).length;
  const prevW = AMIS_ALL.filter(m => new Date(m.created_at) < wk && new Date(m.created_at) >= new Date(Date.now() - 14 * 864e5)), pClr = AMIS_ALL.filter(m => m.cleared_at && new Date(m.cleared_at) < wk && new Date(m.cleared_at) >= new Date(Date.now() - 14 * 864e5)).length;
  const sc = (arr) => arr.length ? Math.round(arr.reduce((a, x) => a + +x.score_pct, 0) / arr.length) : 0, manualTests = D.at.filter(x => x.counted && ["quiz", "mock"].includes(x.kind)), wa = manualTests.filter(x => new Date(x.created_at) >= wk), pa = manualTests.filter(x => new Date(x.created_at) < wk && new Date(x.created_at) >= new Date(Date.now() - 14 * 864e5));
  const imp = [["Quiz and mock average", sc(pa), sc(wa), "%"], ["Mistakes fixed", pClr, clr, ""], ["New mistakes", prevW.length, thisW.length, ""]], mxi = Math.max(1, ...imp.flatMap(x => [x[1], x[2]]));
  e.innerHTML = `${weakRulesCard()}${pat.length ? `<div class="card pat"><h3>${I("bell", 18)} What your mistakes tell us</h3><div class="patl">${pat.map(p => `<div class="patc"><b>${esc(p.t)}</b><p class="mut sm">${esc(p.d)}</p><p class="sm"><span class="tag f">Fix</span> ${esc(p.fix)}</p></div>`).join("")}</div><button class="btn sm mt" data-act="resched">${I("calendar", 14)}Add these fixes to my study plan</button></div>` : ""}
${g.length ? `<div class="wkg">${g.map(x => attemptCard(x)).join("")}</div>` : `<div class="card empty"><span class="ico">${I("check", 24)}</span><h3>No mistakes to fix right now</h3><p class="mut">Take a quiz or a mock. Questions you get wrong will show here, with a way to fix them.</p><a class="btn" href="#/quizzes">Take a quiz</a></div>`}
<div class="card mt"><h3>${I("chart", 18)} Compared with last week</h3><div class="g2 impg"><div>${imp.map((x, i) => `<div class="imr wa" style="--i:${i}"><span>${x[0]}</span><div class="cmb"><div class="prog"><i style="--w:${x[1] / mxi * 100}%"></i></div><div class="prog ok"><i style="--w:${x[2] / mxi * 100}%"></i></div></div><b>${x[2]}${x[3]} <small class="mut">vs ${x[1]}${x[3]}</small></b></div>`).join("")}<p class="mut sm">Grey is last week, green is this week.</p></div><div>${imp[0][2] >= imp[0][1] ? `<p class="sm"><b>In short:</b> your test average is ${imp[0][2] > imp[0][1] ? "up" : "the same"}${imp[1][2] ? ", and you fixed " + imp[1][2] + " mistake" + (imp[1][2] > 1 ? "s" : "") + " this week" : ""}. Keep it up!</p>` : `<p class="sm"><b>In short:</b> your average went down this week. Try your open mistakes again, then retake one quiz.</p>`}</div></div></div>`;
  animateCharts(e);
}
function slotsFor(cids) {
  const rm = D.ps && D.ps.roadmap && D.ps.roadmap.days || {}, td = planToday(), out = [];
  for (let i = 0; i < 8; i++) {
    const d = E.add(td, i), day = (PN.plans().find(p => p.day == d) || {}).tasks || (rm[d] && rm[d].tasks) || [];
    day.forEach(t => { if (t.chapter_id && cids.includes(+t.chapter_id) && /^fix/.test(t.id)) out.push({ d, deep: /^fixs:/.test(t.id), done: !!t.done }) });
  }
  return out;
}
function slotLine(x) {
  const cids = [...new Set(x.list.map(m => +m.chapter_id).filter(Boolean))], sl = slotsFor(cids);
  if (!sl.length) return `<p class="slot none sm">${I("calendar", 13)} Not in your plan yet. Press "Add these fixes to my study plan" above.</p>`;
  return `<p class="slot sm">${I("calendar", 13)} In your plan: ${sl.slice(0, 3).map(z => `<span class="tag ${z.done ? "f" : z.deep ? "c2" : "c0"}">${new Date(z.d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })} · ${z.deep ? "Sunday revision" : "Fix session"}${z.done ? " ✓" : ""}</span>`).join(" ")}</p>`;
}
/* v8.3 weakness rules: shown from the server's own settings so the screen never disagrees with the database */
let WKR = { gaps: [1, 3], needed: 2, similar_needed: 1, loaded: false };
async function loadWeakRules() { try { const r = await sb.rpc("weakness_rules"); if (!r.error && r.data && r.data.gaps) { WKR = Object.assign({ loaded: true }, r.data) } } catch (e) { } return WKR }
const isDue = m => !m.next_due || String(m.next_due).slice(0, 10) <= planToday();
const fmtDue = d => { const k = String(d).slice(0, 10), t = planToday(); return k <= t ? "now" : k == E.add(t, 1) ? "tomorrow" : new Date(k + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) };
function dots(step, need) { let h = ""; for (let i = 0; i < need; i++) h += `<i class="wkdot${i < step ? " on" : ""}" aria-hidden="true"></i>`; return `<span class="wkdots" role="img" aria-label="${step} of ${need} correct repeats">${h}</span>` }
function weakRulesCard() {
  const g = WKR.gaps || [1, 3], n = WKR.needed || g.length, sn = WKR.similar_needed;
  return `<div class="card wkrules"><h3>${I("bulb", 18)} How a weakness gets cleared</h3><ol class="wkol sm">
<li><b>Repeat the question.</b> The first repeat opens ${g[0] == 1 ? "the next day" : g[0] + " days later"}. After you get it right, the next repeat opens ${g.slice(1).map(x => x + " day" + (x > 1 ? "s" : "")).join(", then ") || "later"} after that. You need <b>${n} correct repeat${n > 1 ? "s" : ""} on different days</b>.</li>
<li><b>Two similar questions.</b> Every session also gives you two new questions on the same topic. ${sn ? `To clear a mistake on its last repeat you need at least <b>${sn} of the 2</b> right.` : "They are extra practice."}</li>
<li><b>A wrong answer</b> sends that question back to the start, due tomorrow. Practising early is fine, it just does not count.</li>
<li><b>A card clears</b> when every question on it is cleared. Then it leaves this page.</li></ol></div>`;
}
function attemptCard(x) {
  const a = x.at || {}, ch = a.chapter_id ? chap(a.chapter_id) : null, need = WKR.needed || 2, due = x.list.filter(isDue), nxt = x.list.filter(m => !isDue(m)).map(m => String(m.next_due).slice(0, 10)).sort()[0];
  const bar = x.list.reduce((t, m) => t + Math.min(m.repeat_step || 0, need), 0), tot = x.list.length * need;
  return `<div class="card wkc"><div class="row between"><div><span class="tag c0">${esc(a.kind == "mock" ? "Mock" : a.kind == "ai" ? "AI test" : "Quiz")}</span> <span class="mut sm">${esc(a.subject || "")}${ch ? " · " + esc(ch.name) : ""}</span><h3>${esc(a.title || "Test")}</h3></div><span class="tag c3">${x.list.length} to fix</span></div>
<div class="wkprog sm"><div class="prog ok"><i style="--w:${tot ? Math.round(bar / tot * 100) : 0}%"></i></div><span class="mut">${bar} of ${tot} repeats done</span></div>
${x.list.slice(0, 5).map(m => `<div class="wq"><div class="row between wrap"><p><b>${esc(m.q)}</b></p>${dots(Math.min(m.repeat_step || 0, need), need)}</div><p class="mut sm">Topic: ${esc(m.topic || "General")}${m.qtype ? " · " + esc(m.qtype) : ""} · ${isDue(m) ? '<span class="tag c3">Due now</span>' : "Next repeat " + fmtDue(m.next_due)}</p><p class="sm why2">${I("bulb", 13)} ${esc(E.reason(m))}</p></div>`).join("")}${x.list.length > 5 ? `<p class="mut sm">+${x.list.length - 5} more</p>` : ""}
<div class="row gap mt wrap">${due.length ? `<button class="btn sm" data-act="fixstart" data-a="${x.id}">Practise now (${due.length} due)</button>` : `<button class="btn sm sec" data-act="fixstart" data-a="${x.id}">Practise early</button><span class="mut sm">Nothing is due. The next repeat opens ${nxt ? fmtDue(nxt) : "soon"}; practising early does not count.</span>`}</div>${slotLine(x)}<p class="mut sm">This card goes away when every question on it is cleared.</p></div>`;
}
A.resched = async () => {
  await PN.load(); await PN.rebuild({}); const cids = [...new Set(D.mis.map(m => +m.chapter_id).filter(Boolean))], sl = slotsFor(cids);
  tt(sl.length ? sl.length + " revision slot" + (sl.length > 1 ? "s" : "") + " in this week's plan. Next: " + fmtD(sl[0].d) : "No open mistakes to schedule"); drawWeak();
};
/* re-attempt session: original questions + exactly two similar questions per topic. The server decides what counts. */
let RT = null;
const nkey = t => String(t || "").toLowerCase().replace(/[^a-z0-9]/g, "");
A.fixstart = async id => {
  const list = D.mis.filter(m => m.attempt_id == id); if (!list.length) return; await loadWeakRules();
  const topics = [...new Set(list.map(m => m.topic || "").filter(Boolean))].slice(0, 4), dueIds = list.filter(isDue).map(m => m.id);
  modal(`<h2 class="mh">Revise, then re-attempt</h2><div id="rtb"><p class="mut">Getting two similar questions per topic...</p><div class="skel"></div></div>`);
  let extra = [];
  try {
    const s = (await sb.auth.getSession()).data.session, a0 = list[0], r = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: JSON.stringify({ kind: "similar", text: (a0.subject || "") + " " + topics.join(", "), payload: { subject: a0.subject, topics: topics.map(t => ({ topic: t, q: (list.find(m => m.topic == t) || {}).q })) } }) }), j = await r.json();
    if (j.ok && j.data && j.data.questions) {
      const per = {}; topics.forEach(t => per[nkey(t)] = []);
      j.data.questions.forEach(q => { let k = nkey(q.topic); if (!per[k]) k = topics.map(nkey).find(z => (per[z] || []).length < 2) || null; if (k && per[k].length < 2 && Array.isArray(q.options) && q.options.length >= 2) per[k].push(Object.assign({}, q, { sim: true, topic: topics.find(t => nkey(t) == k) || q.topic })) });
      extra = topics.flatMap(t => per[nkey(t)] || []);
    }
  } catch (e) { }
  const revise = topics.length ? `<div class="note"><b>Revise first:</b> ${topics.map(esc).join(", ")}. Open the notes or Study with AI for these topics, then continue.</div>` : "";
  const early = dueIds.length ? "" : `<div class="note"><b>Practice only.</b> None of these is due yet, so this round will not change your progress.</div>`;
  RT = { qs: list.map(m => ({ id: m.id, q: m.q, options: m.options, answer: m.answer, why: m.why, topic: m.topic, orig: true, due: dueIds.includes(m.id) })).concat(extra), i: 0, pick: -1, ok: {}, sim: {}, att: id, dueIds }; rtDraw(early + revise);
};
function rtDraw(pre) {
  const R = RT, b = $("#rtb"); if (!b) return;
  if (R.i >= R.qs.length) { b.innerHTML = `<div class="qdone"><p class="mut">Saving your result...</p></div>`; rtSave(); return }
  const q = R.qs[R.i], nOrig = R.qs.filter(z => z.orig).length; b.innerHTML = `${R.i == 0 && pre ? pre : ""}<div class="row between"><span class="tag">${q.orig ? "Earlier mistake" : "Similar question"} ${R.i + 1} of ${R.qs.length}</span><span class="mut sm">${esc(q.topic || "")}</span></div><h3 class="qq">${esc(q.q)}</h3><div class="opts">${q.options.map((t, j) => `<button class="opt${R.pick >= 0 ? (j == q.answer ? " ok" : j == R.pick ? " bad" : "") : ""}"${R.pick >= 0 ? " disabled" : ""} data-act="rtpick" data-a="${j}"><b>${"ABCD"[j]}</b><span>${esc(t)}</span></button>`).join("")}</div>${R.pick >= 0 ? `<div class="why"><b>${R.pick == q.answer ? "Correct." : "Not quite."}</b> ${esc(q.why || "")}</div><button class="btn" data-act="rtnext">${R.i + 1 < R.qs.length ? "Next" : "Finish"}</button>` : ""}`;
}
A.rtpick = a => { const q = RT.qs[RT.i]; RT.pick = +a; const right = RT.pick == q.answer; if (q.orig) RT.ok[q.id] = right; else { const k = nkey(q.topic), o = RT.sim[k] || (RT.sim[k] = { r: 0, n: 0 }); o.n++; if (right) o.r++ } rtDraw() };
A.rtnext = () => { RT.i++; RT.pick = -1; rtDraw() };
/* send every counted original to the server; it applies the repeat rules and answers with what happened */
async function rtSave() {
  const R = RT, out = { cleared: 0, progress: [], reset: 0, held: 0, practice: 0, offline: false }, now = new Date().toISOString(), clearedIds = [];
  for (const q of R.qs.filter(z => z.orig)) {
    const k = nkey(q.topic), sm = R.sim[k] || { r: 0, n: 0 };
    if (!q.due) { out.practice++; continue }
    const r = await sb.rpc("weakness_retry", { p_id: q.id, p_correct: !!R.ok[q.id], p_sim_right: sm.r, p_sim_total: sm.n });
    if (r.error || !r.data || r.data.error) {
      /* the v8.3 migration has not been run yet: keep the old simple rule so nothing breaks */
      if (r.error && /weakness_retry|schema cache|does not exist/i.test(r.error.message || "")) { out.offline = true; if (R.ok[q.id]) { await sb.from("mistakes").update({ status: "cleared", cleared_at: now }).eq("id", q.id); out.cleared++; clearedIds.push(q.id) } continue }
      continue;
    }
    const d = r.data;
    if (d.cleared) { out.cleared++; clearedIds.push(q.id) } else if (d.held) out.held++; else if (!R.ok[q.id]) out.reset++; else out.progress.push(d);
  }
  R.fixed = clearedIds; R.out = out; const b = $("#rtb"); if (!b) return;
  const nOrig = R.qs.filter(z => z.orig).length, right = R.qs.filter(z => z.orig && R.ok[z.id]).length, sims = Object.values(R.sim).reduce((t, o) => ({ r: t.r + o.r, n: t.n + o.n }), { r: 0, n: 0 });
  const nd = out.progress.map(d => String(d.next_due).slice(0, 10)).sort()[0];
  const lines = [];
  if (out.cleared) lines.push(`<li><b>${out.cleared} cleared.</b> Gone from your list.</li>`);
  if (out.progress.length) lines.push(`<li><b>${out.progress.length} moved forward.</b> Next repeat ${fmtDue(nd)}.</li>`);
  if (out.held) lines.push(`<li><b>${out.held} on hold.</b> You got the question right but missed the similar ones. It comes back tomorrow.</li>`);
  if (out.reset) lines.push(`<li><b>${out.reset} sent back.</b> Wrong this time, so it is due again tomorrow.</li>`);
  if (out.practice) lines.push(`<li>${out.practice} practice only (not due yet), no change.</li>`);
  b.innerHTML = `<div class="qdone"><div class="bign">${right}</div><p>of ${nOrig} earlier mistakes right${sims.n ? `, and ${sims.r} of ${sims.n} similar questions` : ""}.</p><ul class="rtsum sm">${lines.join("")}</ul>${out.offline ? '<p class="mut sm">Your admin has not run migration 10 yet, so the simple rule was used (right once = cleared).</p>' : ""}<button class="btn" data-act="rtfinish">Done</button></div>`;
}
A.rtfinish = async () => { const ids = (RT && RT.fixed) || []; closeModal(); await CH.who(); const t = new Date().toISOString(); AMIS_ALL = AMIS_ALL.map(m => ids.includes(m.id) ? Object.assign(m, { cleared_at: t }) : m); drawWeak(); if (ids.length) tt(ids.length + " weakness" + (ids.length > 1 ? "es" : "") + " cleared"); else tt("Saved. Your repeat plan is updated.") };
/* badges board */
A.bsort = (a, el) => { BSORT = a; $$("button", el.parentElement).forEach(b => b.classList.toggle("on", b === el)); drawBadges() };
function itemBadge(best, pass) { return best == null ? "none" : best < pass ? "below" : best >= (+st("master_pct", 90)) ? "mastered" : "qualified" }
let BFS = "", BFB = "", BFC = "";
A.bfs = (a, el) => { BFS = a || ""; BFC = ""; drawBadges() }; A.bfb = (a, el) => { BFB = a || ""; drawBadges() }; A.bfc = (a, el) => { BFC = el && el.value != null ? el.value : (a || ""); drawBadges() };
function drawBadges() {
  const e = $("#bdb"); if (!e) return; const th = { Easy: +st("pass_easy", 85), Moderate: +st("pass_moderate", 70), Hard: +st("pass_hard", 60) }, mockP = +st("pass_mock", 70), rows = [];
  D.quiz.filter(q => q.counts).forEach(q => { const t = D.at.filter(a => a.counted && a.kind == "quiz" && a.ref_id == q.id), best = t.length ? Math.max(...t.map(a => +a.score_pct)) : null, pass = th[q.level]; if (pass) rows.push({ q, kind: "Quiz", lvl: q.level, best, pass, n: D.at.filter(a => a.kind == "quiz" && a.ref_id == q.id).length, b: itemBadge(best, pass) }) });
  D.mock.filter(m => m.counts).forEach(m => { const t = D.at.filter(a => a.counted && a.kind == "mock" && a.ref_id == m.id), best = t.length ? Math.max(...t.map(a => +a.score_pct)) : null; rows.push({ q: m, kind: "Mock", lvl: m.kind == "full" ? "Full" : "Chapter", best, pass: mockP, n: D.at.filter(a => a.kind == "mock" && a.ref_id == m.id).length, b: itemBadge(best, mockP) }) });
  if (!rows.length) { e.innerHTML = `<div class="card empty"><h3>No quizzes or mocks yet</h3><p class="mut">They appear here as soon as the admin adds them.</p></div>`; return }
  const allRows = rows.slice(), bo = { below: 0, none: 1, qualified: 2, mastered: 3 }, cn = r => { const c = r.q.chapter_id ? chap(r.q.chapter_id) : null; return c ? c.pos : -1 };
  /* chapter filter: only chapters that actually have a counted quiz or mock, for the chosen subject. "0" = whole-subject tests that belong to no chapter. */
  const chOpts = {}; allRows.filter(r => !BFS || r.q.subject == BFS).forEach(r => { const k = r.q.chapter_id ? String(r.q.chapter_id) : "0"; chOpts[k] = (chOpts[k] || 0) + 1 });
  if (BFC && !chOpts[BFC]) BFC = "";
  for (let i = rows.length - 1; i >= 0; i--) if ((BFS && rows[i].q.subject != BFS) || (BFB && rows[i].b != BFB) || (BFC && String(rows[i].q.chapter_id || "0") != BFC)) rows.splice(i, 1);
  rows.sort(BSORT == "badge" ? (a, b) => bo[a.b] - bo[b.b] || S.indexOf(a.q.subject) - S.indexOf(b.q.subject) : (a, b) => S.indexOf(a.q.subject) - S.indexOf(b.q.subject) || cn(a) - cn(b) || a.kind.localeCompare(b.kind));
  const bdg = r => r.b == "none" ? '<span class="tag">Not attempted</span>' : LN.badge(r.b, true);
  const cnt = { below: 0, none: 0, qualified: 0, mastered: 0 }; allRows.forEach(r => cnt[r.b]++);
  const chip = (act, val, cur, label) => `<button class="pill ${cur == val ? "on" : ""}" data-act="${act}" data-a="${val}" aria-pressed="${cur == val}">${label}</button>`;
  const filt = `<div class="bdfilt"><div class="row wrap gap" role="group" aria-label="Filter by subject">${chip("bfs", "", BFS, "All subjects")}${S.map(x => chip("bfs", x, BFS, esc(x))).join("")}</div><div class="row wrap gap bdch"><label class="mut sm" for="bfc">Chapter</label><select class="in" id="bfc" data-act="bfc" aria-label="Filter by chapter">${(() => { const ids = Object.keys(chOpts).filter(k => k != "0").sort((x, y) => { const cx = chap(+x) || {}, cy = chap(+y) || {}; return S.indexOf(cx.subject) - S.indexOf(cy.subject) || (cx.pos || 0) - (cy.pos || 0) }); return `<option value="">All chapters</option>${ids.map(k => { const c = chap(+k) || {}; return `<option value="${k}"${BFC == k ? " selected" : ""}>${BFS ? "" : esc((c.subject || "") + " · ")}${esc(c.name || "Chapter " + k)} (${chOpts[k]})</option>` }).join("")}${chOpts["0"] ? `<option value="0"${BFC == "0" ? " selected" : ""}>Whole subject, no chapter (${chOpts["0"]})</option>` : ""}` })()}</select></div><div class="row wrap gap" role="group" aria-label="Filter by result">${chip("bfb", "", BFB, "Any result")}${chip("bfb", "below", BFB, "Below minimum (" + cnt.below + ")")}${chip("bfb", "none", BFB, "Not attempted (" + cnt.none + ")")}${chip("bfb", "qualified", BFB, "Qualified (" + cnt.qualified + ")")}${chip("bfb", "mastered", BFB, "Mastered (" + cnt.mastered + ")")}</div></div>`;
  if (!rows.length) { e.innerHTML = filt + `<div class="card empty"><h3>Nothing matches these filters</h3><p class="mut">Try another subject, chapter or result.</p></div>`; return }
  e.innerHTML = filt + `<div class="bdt">${rows.map((r, i) => { const c = r.q.chapter_id ? chap(r.q.chapter_id) : null; return `<a class="bdr wa" style="--i:${Math.min(i, 12)}" href="#/${r.kind == "Quiz" ? "quizzes" : "mocks"}/${r.kind == "Quiz" ? encodeURIComponent(r.q.subject) + "~" + (r.q.chapter_id || "") + "~" + r.lvl : encodeURIComponent(r.q.subject) + "~" + (r.q.chapter_id || "")}"><div class="grow"><b>${esc(r.q.title)}</b><small class="mut">${esc(r.q.subject)}${c ? " · " + esc(c.name) : " · Whole subject"} · ${r.kind} · ${r.lvl}</small></div><span class="bdp">${r.best == null ? "-" : Math.round(r.best) + "%"}<small>${r.n ? r.n + " attempt" + (r.n == 1 ? "" : "s") + " · " : ""}need ${r.pass}%</small></span>${bdg(r)}</a>` }).join("")}</div>`;
  LN.animateBars(e);
}
/* overall study graph: range toggle, smooth animated lines, tap any day for its story */
let OVR = 14, OVSEL = -1, OVROWS = [];
A.ovr = (a, el) => { OVR = +a; OVSEL = -1; $$("button", el.parentElement).forEach(b => b.classList.toggle("on", b === el)); drawOverall() };
A.ovd = a => { OVSEL = +a; drawOverallDetail(); $$(".ovcol", $("#ovg")).forEach(c => c.classList.toggle("sel", +c.dataset.a === OVSEL)) };
function smoothPath(pts) {
  if (pts.length < 2) return pts.length ? "M" + pts[0][0] + " " + pts[0][1] : "";
  let d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
  for (let i = 1; i < pts.length; i++) { const p0 = pts[i - 1], p1 = pts[i], cx = (p0[0] + p1[0]) / 2; d += ` C${cx.toFixed(1)} ${p0[1].toFixed(1)} ${cx.toFixed(1)} ${p1[1].toFixed(1)} ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}` }
  return d;
}
function drawOverall() {
  const e = $("#ovg"); if (!e) return; const all = planDays().map(d => ({ day: d })); if (!all.length) { e.innerHTML = '<p class="mut">Plan your first day and the graph starts here.</p>'; return }
  const days = OVR >= 99 ? all : all.slice(-OVR); let lastT = null, cumMin = 0;
  all.filter(p => p.day < days[0].day).forEach(p => { cumMin += sn(p.day).actualMins });
  OVROWS = days.map(p => {
    const k = sn(p.day), at = D.at.filter(a => a.counted && !a.late && ["quiz", "mock"].includes(a.kind) && (a.created_at || "").slice(0, 10) <= p.day);
    if (at.length) lastT = Math.round(at.reduce((a, x) => a + +x.score_pct, 0) / at.length); cumMin += k.actualMins;
    return { d: p.day, k, comp: k.pct, test: lastT, hrs: k.actualMins / 60, cum: cumMin / 60 };
  });
  const mob = window.innerWidth < 700, W = mob ? 360 : 640, H = mob ? 230 : 250, pl = 32, pr = 12, pt = 16, pb = 32, inset = n0 => n0 > 1 ? Math.min(34, (W - pl - pr) / n0 / 2) : 0, n = OVROWS.length, ins = inset(n), x = i => n > 1 ? pl + ins + i * (W - pl - pr - 2 * ins) / (n - 1) : (pl + W - pr) / 2, y = v => pt + (H - pt - pb) * (1 - Math.max(0, Math.min(100, v)) / 100), bw = Math.max(5, Math.min(22, (W - pl - pr) / n * .55));
  const maxH = Math.max(4, ...OVROWS.map(r => r.hrs)), by = h => pt + (H - pt - pb) * (1 - h / maxH);
  const grid = [0, 25, 50, 75, 100].map(g => `<line x1="${pl}" x2="${W - pr}" y1="${y(g)}" y2="${y(g)}" class="gr"/><text x="${pl - 6}" y="${y(g) + 4}" class="ax" text-anchor="end">${g}</text>`).join("");
  const step = Math.ceil(n / (mob ? 5 : 8)), xl = OVROWS.map((r, i) => i % step == 0 || i == n - 1 ? `<text x="${x(i)}" y="${H - 10}" class="ax" text-anchor="middle">${fmtD(r.d)}</text>` : "").join("");
  const bars = OVROWS.map((r, i) => `<rect class="cb ovb" style="--d:${i * 25}ms" x="${x(i) - bw / 2}" y="${by(r.hrs)}" width="${bw}" height="${Math.max(0, y(0) - by(r.hrs))}" rx="4"/>`).join("");
  const cp = OVROWS.map((r, i) => [x(i), y(r.comp)]), tp = OVROWS.map((r, i) => r.test == null ? null : [x(i), y(r.test)]).filter(Boolean);
  const area = cp.length > 1 ? smoothPath(cp) + ` L${cp[cp.length - 1][0]} ${y(0)} L${cp[0][0]} ${y(0)} Z` : "";
  const last = cp[cp.length - 1], cols = OVROWS.map((r, i) => `<rect class="ovcol" data-act="ovd" data-a="${i}" x="${x(i) - Math.min(30, Math.max(8, (W - pl - pr) / n / 2))}" y="${pt}" width="${Math.min(60, Math.max(16, (W - pl - pr) / n))}" height="${H - pt - pb}"/>`).join("");
  const k = OVROWS.reduce((a, r) => ({ h: a.h + r.hrs, act: a.act + (r.k.done ? 1 : 0), best: Math.max(a.best, r.comp) }), { h: 0, act: 0, best: 0 }), cleared = AMIS_ALL.filter(m => m.cleared_at).length;
  const kp = [[Math.round(k.h * 10) / 10, "h", "hours logged on timer"], [k.act, "", "days you studied"], [k.best, "%", "best day (plan finished)"], [cleared, "", "mistakes fixed"]];
  e.innerHTML = `<div class="row between ovtop"><div class="ovk">${kp.map((q, i) => `<div class="ovs" style="--i:${i}"><b data-n="${q[0]}">0</b><span>${q[1]}</span><small>${q[2]}</small></div>`).join("")}</div></div>
<div class="seg ovseg"><button class="${OVR == 7 ? "on" : ""}" data-act="ovr" data-a="7">7 days</button><button class="${OVR == 14 ? "on" : ""}" data-act="ovr" data-a="14">14 days</button><button class="${OVR == 30 ? "on" : ""}" data-act="ovr" data-a="30">30 days</button><button class="${OVR >= 99 ? "on" : ""}" data-act="ovr" data-a="99">All</button></div>
<svg viewBox="0 0 ${W} ${H}" class="chart ovchart"><defs><linearGradient id="ovg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E9F6E" stop-opacity=".45"/><stop offset="1" stop-color="#0E9F6E" stop-opacity="0"/></linearGradient><linearGradient id="ovg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4F6FF0"/><stop offset="1" stop-color="#2547D0" stop-opacity=".25"/></linearGradient></defs>${grid}${bars}${area ? `<path d="${area}" fill="url(#ovg1)" class="ovarea"/>` : ""}${cp.length > 1 ? `<path d="${smoothPath(cp)}" class="ln draw" style="stroke:#0E9F6E"/>` : ""}${tp.length > 1 ? `<path d="${smoothPath(tp)}" class="ln draw" style="stroke:#4F6FF0;stroke-dasharray:0"/>` : ""}${cp.map((q, i) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3.5" fill="#0E9F6E" class="dt"/>`).join("")}${tp.map(q => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3.5" fill="#4F6FF0" class="dt"/>`).join("")}${last ? `<circle cx="${last[0]}" cy="${last[1]}" r="6" class="ovpulse"/>` : ""}${xl}${cols}</svg>
<div class="lgd"><span><i style="background:#0E9F6E"></i>Plan finished (%)</span><span><i style="background:#4F6FF0"></i>Test average (%)</span><span><i style="background:var(--bl);opacity:.4"></i>Hours logged on timer (not planned hours)</span></div>
<div id="ovdet"></div>`;
  $$(".ovs b[data-n]", e).forEach(b => { const v = +b.dataset.n; if (Number.isInteger(v)) tween(b, v, 1200); else b.textContent = v });
  if (OVSEL < 0 || OVSEL >= OVROWS.length) OVSEL = OVROWS.length - 1; drawOverallDetail(); animateCharts(e);
  $$(".ovcol", e).forEach(c => c.classList.toggle("sel", +c.dataset.a === OVSEL));
}
let OVMOB = window.innerWidth < 700, OVRT = null;
window.addEventListener("resize", () => { clearTimeout(OVRT); OVRT = setTimeout(() => { const m = window.innerWidth < 700; if (m !== OVMOB) { OVMOB = m; if ($("#ovg")) drawOverall(); if ($("#wkr")) drawWeek() } }, 200) });
function drawOverallDetail() {
  const d = $("#ovdet"), r = OVROWS[OVSEL]; if (!d || !r) return; const miss = r.k.missed.filter(t => t.type != "break").slice(0, 3);
  const pill = (v, l) => `<span class="ovp"><b>${v}</b><small>${l}</small></span>`;
  d.innerHTML = `<div class="ovdc" key="${r.d}"><div class="row between"><b>${fmtL(r.d)}</b><span class="tag ${r.comp == 100 ? "f" : r.comp >= 50 ? "c0" : "c3"}">${r.comp}% of plan</span></div><div class="ovpills">${pill(r.k.done + "/" + r.k.n, "tasks done")}${pill(hrs(r.k.actualMins) + "h", "logged")}${pill(hrs(r.k.plannedMins) + "h", "planned")}${r.test == null ? "" : pill(r.test + "%", "test average")}</div><p class="sm mut">${Math.round(r.cum * 10) / 10}h studied in total so far</p>${miss.length ? `<p class="sm ovmiss"><b>Missed:</b> ${miss.map(t => esc(t.title)).join("; ")}</p>` : r.k.n ? '<p class="sm">Nothing missed this day.</p>' : ""}<p class="mut sm">Tap any day on the graph to see it here.</p></div>`;
}

CH.ANX = { loadAN, snapBody, snapCoach, stShape, drawWeek: () => drawWeek(), drawWeak: () => drawWeak(), drawBadges: () => drawBadges(), planDays };
/* ---------- leaderboard (v8.3): scopes, your gap, and a full history of why each point was given or lost ---------- */
const LB = { scope: "all", tab: "rank", hist: [], more: false, histData: null };
V.board = () => `<div class="pg lbpg">${pgh("Leaderboard", "Rankings and exactly where your points come from")}<div id="lb2"><div class="skel"></div></div></div>`;
const lbSeg = (act, cur, items) => `<div class="seg" role="tablist">${items.map(([v, l]) => `<button class="seg-b${cur == v ? " on" : ""}" role="tab" aria-selected="${cur == v}" data-act="${act}" data-a="${v}">${l}</button>`).join("")}</div>`;
const SCOPE_NAME = { all: "all time", week: "the last 7 days", today: "today" };
async function lbFetch() {
  const r = await sb.rpc("leaderboard_v2", { p_scope: LB.scope });
  if (!r.error && r.data && !r.data.error) return r.data;
  /* the v8.3 migration has not been run: fall back to the older board so the page still works */
  if (r.error && /leaderboard_v2|schema cache|does not exist/i.test(r.error.message || "")) {
    const o = await sb.rpc("leaderboard"); if (o.error || !o.data || o.data.error) return { error: (o.error && o.error.message) || (o.data && o.data.error) || "Please sign in again and retry." };
    const d = o.data; return { scope: "all", legacy: true, me: { username: d.me.username, points: d.me.points, streak: d.me.streak, rank: d.me.rank }, top: d.top.map((x, i) => ({ rank: i + 1, username: x.username, points: x.points, streak: x.streak, you: x.username == d.me.username })), week: d.week, today: d.today, rules: d.rules || {}, participants: d.top.length };
  }
  return { error: (r.error && r.error.message) || (r.data && r.data.error) || "Please sign in again and retry." };
}
AF.board = async () => {
  const e = $("#lb2"); if (!e) return; const a = await lbFetch();
  if (a.error) { e.innerHTML = `<div class="card"><p class="mut">Leaderboard could not load: ${esc(a.error)}</p><button class="btn sec mt" data-act="lb-retry">Try again</button></div>`; return }
  LB.data = a; drawBoard();
};
function lbRules(a) { const r = a.rules || {}, v = (k, d) => r[k] != null ? +r[k] : +st("pts_" + k, d); return [[v("plan", 10), "Finish every task of the day's plan"], [v("checkin", 1), "Check in once each planner day"], [v("ai", .5), "Use an AI tool on a chapter that is in today's plan (once per tool per chapter per day)"], [v("miss", -2), "Each planned task you never complete (charged once, even if it moves to a later day)"]] }
const sgn = n => (n > 0 ? "+" : n < 0 ? "-" : "") + Math.abs(+n);
function drawBoard() {
  const e = $("#lb2"), a = LB.data; if (!e || !a) return; const me = a.me, top = a.top || [], you = me.username;
  const head = `<div class="lbbar">${lbSeg("lbtab", LB.tab, [["rank", "Rankings"], ["pts", "My points"]])}${LB.tab == "rank" && !a.legacy ? lbSeg("lbscope", LB.scope, [["all", "All time"], ["week", "This week"], ["today", "Today"]]) : ""}</div>`;
  if (LB.tab == "pts") { e.innerHTML = head + `<div id="lbh"><div class="skel"></div></div>`; drawHistory(); return }
  const pod = [top[1], top[0], top[2]], cls = ["s2", "s1", "s3"], rk = [2, 1, 3], inTop = top.some(x => x.you || x.username == you);
  const gap = me.behind_by != null && me.rank > 1 ? `<p class="sm lbgap">${I("flame", 13)} <b>${+(+me.behind_by).toFixed(1)} pts</b> to pass @${esc(me.behind_user || "the next student")}.</p>` : me.rank == 1 && me.points > 0 ? `<p class="sm lbgap">${I("trophy", 13)} You are first${me.lead_over_next != null ? ", " + +(+me.lead_over_next).toFixed(1) + " pts clear." : "."}</p>` : "";
  const scopeNote = LB.scope == "all" ? "" : `<p class="mut sm">Points earned in ${SCOPE_NAME[LB.scope]} only.</p>`;
  const row = (x, i) => `<div class="lbr${x.you || x.username == you ? " you" : ""}" style="--i:${Math.min(i, 14)}"><span class="lbn">${x.rank}</span><span class="av">${esc(x.username[0].toUpperCase())}</span><b>@${esc(x.username)}</b><small class="mut">${I("flame", 12)} ${x.streak}</small><span class="lbp">${+(+x.points).toFixed(1)}</span></div>`;
  const wk = (a.week || []).map(x => +x.p), mx = Math.max(1, ...wk.map(Math.abs));
  e.innerHTML = head + `<div class="lbhero"><div class="lbglow"></div>${top.length ? `<div class="podium">${pod.map((x, i) => x ? `<div class="pod ${cls[i]}${x.you ? " you" : ""}" style="--i:${i}"><div class="pav">${i == 1 ? `<span class="crown">${I("trophy", 22)}</span>` : ""}<span class="av big">${esc(x.username[0].toUpperCase())}</span></div><b>@${esc(x.username)}</b><span class="ppt">${+(+x.points).toFixed(1)} pts</span><div class="pbar"><span>${rk[i]}</span></div></div>` : `<div class="pod ${cls[i]} empty"></div>`).join("")}</div>` : `<p class="mut ctr">No one has points ${LB.scope == "all" ? "yet" : "in " + SCOPE_NAME[LB.scope] + " yet"}. Be the first.</p>`}</div>
<div class="g2 lbg"><div class="card lbl"><h3>Rankings</h3>${scopeNote}${top.slice(3).map((x, i) => row(x, i)).join("") || '<p class="mut sm">Positions 4 and below show here.</p>'}${!inTop && me.points != null ? `<div class="lbsep mut sm">your position</div>${row({ rank: me.rank, username: you, streak: me.streak, points: me.points, you: true }, 0)}` : ""}</div>
<div><div class="card you4"><span class="mut sm">Your position${LB.scope == "all" ? "" : " (" + SCOPE_NAME[LB.scope] + ")"}</span><div class="yr"><b>#${me.rank}</b><div><h3>@${esc(you)}</h3><p class="mut sm">${+(+me.points).toFixed(1)} points · ${me.streak} day streak</p></div></div>${gap}<p class="sm">Today so far: <b>${sgn(+a.today)}</b></p>${wk.length ? `<div class="lbmini" aria-label="Points per day, last 7 days">${(a.week || []).map(x => `<div title="${esc(x.d)}: ${sgn(+x.p)}"><i class="${+x.p < 0 ? "neg" : ""}" style="--h:${Math.max(6, Math.abs(+x.p) / mx * 100)}%"></i><small>${esc(x.d[0])}</small></div>`).join("")}</div>` : ""}<button class="btn sec sm mt" data-act="lbtab" data-a="pts">See why you got each point</button></div>
<div class="card mt"><h3>How points work</h3>${lbRules(a).map(x => `<div class="rule"><b class="${x[0] < 0 ? "neg" : "pos"}">${sgn(x[0])}</b><span>${x[1]}</span></div>`).join("")}<p class="mut sm mt">Ties: ${esc(a.tiebreak || "points, then streak, then earliest sign-up, then username")}. Points never drop below 0.</p></div></div></div>`;
  $$(".lbr,.pod", e).forEach(el => el.classList.add("in"));
}
A.lbscope = async a => { LB.scope = a; const e = $("#lb2"); if (e) e.classList.add("busy"); const d = await lbFetch(); if (e) e.classList.remove("busy"); if (d.error) return tt(d.error); LB.data = d; drawBoard() };
A.lbtab = a => { LB.tab = a; if (!LB.data) return AF.board(); drawBoard() };
A["lb-retry"] = () => AF.board();
const KIND_ICON = { checkin: "check", plan: "calendar", ai: "bulb", miss: "x" };
async function drawHistory(more) {
  const box = $("#lbh"); if (!box) return;
  if (!more) { LB.hist = []; LB.histData = null }
  const before = LB.hist.length ? LB.hist[LB.hist.length - 1].id : null, r = await sb.rpc("point_history", { p_limit: 40, p_before: before });
  if (r.error || !r.data || r.data.error) { const miss = r.error && /point_history|schema cache|does not exist/i.test(r.error.message || ""); box.innerHTML = `<div class="card"><p class="mut">${miss ? "The point history needs migration 10 in your database. Ask your admin to run it once." : "Could not load your points: " + esc((r.error && r.error.message) || (r.data && r.data.error) || "try again")}</p><button class="btn sec mt" data-act="lbtab" data-a="pts">Try again</button></div>`; return }
  const d = r.data; LB.hist = LB.hist.concat(d.events || []); LB.more = !!d.more; if (!more) LB.histData = d;
  const h = LB.histData, t = h.totals || {}, bk = h.by_kind || {}, byDay = {};
  LB.hist.forEach(x => (byDay[x.day] = byDay[x.day] || []).push(x));
  const days = Object.keys(byDay).sort().reverse(), nm = { checkin: "Check-ins", plan: "Full plans", ai: "AI tools", miss: "Missed tasks" };
  const kinds = Object.keys(bk).sort((x, y) => Math.abs(bk[y].pts) - Math.abs(bk[x].pts));
  box.innerHTML = `<div class="lbpts"><div class="lbpts-top"><div class="card you4"><span class="mut sm">Your points</span><div class="yr"><b>${+(+h.balance).toFixed(1)}</b><div><h3>Current balance</h3><p class="mut sm">earned <strong class="pos">+${+(+t.earned || 0).toFixed(1)}</strong> · lost <strong class="neg">-${+(+t.lost || 0).toFixed(1)}</strong></p></div></div>${kinds.length ? `<div class="lbsrc">${kinds.map(k => `<div class="rule"><b class="${bk[k].pts < 0 ? "neg" : "pos"}">${sgn(+(+bk[k].pts).toFixed(1))}</b><span>${nm[k] || esc(k)} <small class="mut">(${bk[k].n}×)</small></span></div>`).join("")}</div>` : ""}<p class="mut sm mt">${esc(h.note || "")}</p></div></div>
<div class="card lbhist"><h3>Why each point was given or lost</h3>${days.length ? `<div class="lbdays">` + days.map(d => `<div class="lbday card inner"><h4>${new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })} <small class="mut">${sgn(+(byDay[d].reduce((q, x) => q + +x.pts, 0)).toFixed(1))} that day</small></h4><div class="lbdev">${byDay[d].map(x => `<div class="lbev"><span class="lbei ${+x.pts < 0 ? "neg" : "pos"}">${I(KIND_ICON[x.kind] || "chart", 16)}</span><div class="grow"><b>${esc(x.label)}</b><p class="mut sm">${esc(x.detail || "")}</p></div><span class="lbpt ${+x.pts < 0 ? "neg" : "pos"}">${sgn(+x.pts)}</span></div>`).join("")}</div></div>`).join("") + `</div>` : '<p class="mut">No points yet. Check in, finish a plan or use an AI tool on a planned chapter and it shows up here with the reason.</p>'}${LB.more ? '<button class="btn sec mt" data-act="lbmore">Show older</button>' : ""}</div></div>`;
}
A.lbmore = () => drawHistory(true);

/* ---------- reveal animation, confetti ---------- */
let IO = null;
CH.reveal = function () {
  if (PN.focusUI) PN.focusUI(); if (CH.rm) return; const v = $("#view"); if (!v) return;
  if (!IO) IO = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add("in"); IO.unobserve(x.target) } }), { rootMargin: "0px 0px -6% 0px" });
  $$(".card,.sh2,.pgh,.crow,.qrow,.stat", v).forEach((el, i) => { if (el.classList.contains("rv")) return; el.classList.add("rv"); el.style.setProperty("--rd", Math.min(i, 8) * 45 + "ms"); IO.observe(el) });
  setTimeout(() => $$(".rv:not(.in)", v).forEach(el => el.classList.add("in")), 1800);
};
CH.confetti = function () {
  if (CH.rm) return; const c = document.createElement("div"); c.className = "cfx"; const cols = ["#FFE45C", "#2547D0", "#0E9F6E", "#DB2777", "#F59E0B"];
  for (let i = 0; i < 46; i++) { const p = document.createElement("i"); p.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % 5]};animation-delay:${Math.random() * .4}s;--x:${(Math.random() - .5) * 160}px;--r:${Math.random() * 720}deg`; c.appendChild(p) }
  document.body.appendChild(c); setTimeout(() => c.remove(), 2600);
};
})();

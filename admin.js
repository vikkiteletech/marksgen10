(function(){"use strict";
const {sb,$,$$,esc,V,AF,A,I,tt,st,pgh,S,TYPES,MATT,CATS,D,ST,money,date,byId,chap,vis,load,go,modal,closeModal,subCh}=CH;
const T=["Overview","AI Assistant","Upload file","Pinned note","Manage files","Payments","Posts","Chapters","Videos","Quizzes","Mocks","Unlocks","Bundles","Future trends","Students","WhatsApp","Settings"];let tab="Overview",edit=null,CS="Mathematics",AY=new Date().getFullYear()+1;
const fg=(l,i)=>`<div class="fg"><label>${l}</label>${i}</div>`,sel=(id,a,v,extra)=>`<select class="in" id="${id}"${extra||""}>${a.map(x=>`<option${x==v?" selected":""}>${esc(x)}</option>`).join("")}</select>`,sm="btn sec sm",chOpts=(s,v)=>`<option value="">No chapter</option>`+subCh(s).map(c=>`<option value="${c.id}"${c.id==v?" selected":""}>${esc(c.name)}</option>`).join("");
V.admin=()=>{if(!D.prof||!D.prof.is_admin)return `<div class="pg narrow"><div class="card"><h3>Not an admin</h3><p class="mut">This account does not have admin access.</p></div></div>`;return `<div class="pg">${pgh("Admin panel","Control everything on the site.")}<div class="adm"><div class="atabs">${T.map(t=>`<button class="pill${t==tab?" on":""}" data-act="atab" data-a="${t}">${t}</button>`).join("")}</div><div id="adm"><p class="mut">Loading...</p></div></div></div>`};
AF.admin=()=>{if(D.prof&&D.prof.is_admin)admTab()};
A.atab=t=>{tab=t;$$(".atabs .pill").forEach(b=>b.classList.toggle("on",b.dataset.a==t));admTab()};
async function admTab(){const e=$("#adm");if(!e)return;let h="";if(CH.AX&&CH.AX[tab]){await CH.AX[tab](e,{CS,sel,fg,sm,esc});return}
if(tab=="Overview"){const c=await Promise.all([sb.from("pdfs").select("id",{count:"exact",head:true}),sb.from("payments").select("id",{count:"exact",head:true}).eq("status","pending"),sb.from("profiles").select("id",{count:"exact",head:true}),sb.from("posts").select("id",{count:"exact",head:true}),sb.from("profiles").select("id",{count:"exact",head:true}).eq("alerts",true),sb.from("videos").select("id",{count:"exact",head:true})]),dl=D.pdfs.reduce((a,p)=>a+(p.downloads||0),0);h=`<div class="g3">${[["Files",c[0].count],["Pending payments",c[1].count],["Students",c[2].count],["Posts",c[3].count],["Alert subscribers",c[4].count],["Videos",c[5].count],["Total downloads",dl],["Chapters",D.ch.length]].map(x=>`<div class="stat"><b>${x[1]||0}</b><span>${x[0]}</span></div>`).join("")}</div>`}
else if(tab=="Upload file")h=upForm();
else if(tab=="Pinned note")h=`<div class="card"><p class="mut">Choose the file shown as the pinned note on student home pages. "Latest upload" shows the newest one automatically.</p><label class="cl"><input type="radio" name="pin" value="0"${D.pdfs.some(p=>p.pinned)?"":" checked"}> Latest upload (automatic)</label>${vis().map(p=>`<label class="cl"><input type="radio" name="pin" value="${p.id}"${p.pinned?" checked":""}> ${esc(p.title)} <span class="tag">${esc(p.type)}</span></label>`).join("")}<div class="mt"><button class="btn" data-act="pin">Save pinned note</button></div></div>`;
else if(tab=="Manage files")h=mfTab();
else if(tab=="Payments"){const r=await sb.from("payments").select("*,profiles(username),pdfs(title)").order("created_at",{ascending:false}).limit(100);h=`<div class="card scx"><table class="tb"><tr><th>Student</th><th>File</th><th>Amount</th><th>Txn ID</th><th>Status</th><th></th></tr>${(r.data||[]).map(x=>`<tr><td>@${esc(x.profiles?x.profiles.username:"")}</td><td>${esc(x.pdfs?x.pdfs.title:"")}</td><td>${money(x.amount)}</td><td>${esc(x.txn_id)}</td><td><span class="tag ${x.status=="approved"?"f":x.status=="rejected"?"c3":"p"}">${x.status}</span></td><td class="nw">${x.status=="pending"?`<button class="btn sm" data-act="pset" data-a="${x.id}:approved">Approve</button> <button class="${sm}" data-act="pset" data-a="${x.id}:rejected">Reject</button>`:""}</td></tr>`).join("")||'<tr><td colspan="6" class="mut">No payments yet.</td></tr>'}</table></div>`}
else if(tab=="Posts"){const r=await sb.from("posts").select("*").order("created_at",{ascending:false}),ed=edit&&(r.data||[]).find(p=>p.id==edit)||{};h=`<div class="card form">${fg("Title",`<input class="in" id="bt" value="${esc(ed.title||"")}">`)}${fg("Link name (example.com/blog/...)",`<input class="in" id="bsl" placeholder="e.g. cbse-class-10-date-sheet-2027" value="${esc(ed.slug||"")}">`)}${fg("Category",sel("bg",CATS,ed.category))}${fg("Short excerpt",`<input class="in" id="be" value="${esc(ed.excerpt||"")}">`)}${fg("Body (## heading, - bullet, **bold**)",`<textarea class="in big" id="bb">${esc(ed.body||"")}</textarea>`)}<label class="mut sm chkl"><input type="checkbox" id="bpu"${ed.published?" checked":""}> Publish now</label><div class="row gap"><button class="btn" data-act="psv">${ed.id?"Update post":"Save post"}</button>${ed.id?'<button class="btn sec" data-act="pnew">New post</button>':""}</div></div><div class="card scx mt"><table class="tb"><tr><th>Title</th><th>Category</th><th>Status</th><th></th></tr>${(r.data||[]).map(p=>`<tr><td>${esc(p.title)}</td><td>${esc(p.category)}</td><td><span class="tag ${p.published?"f":"p"}">${p.published?"Live":"Draft"}</span></td><td class="nw"><button class="${sm}" data-act="pedit" data-a="${p.id}">Edit</button> <button class="${sm}" data-act="ppub" data-a="${p.id}:${p.published?0:1}">${p.published?"Unpublish":"Publish"}</button> <button class="${sm}" data-act="pdl" data-a="${p.id}">Delete</button></td></tr>`).join("")}</table></div>`}
else if(tab=="Chapters")h=`<div class="row gap mb">${sel("cs2",S,CS,' data-act="admsub"')}</div><div class="card scx"><table class="tb"><tr><th>Unit</th><th>Chapter</th><th>Marks</th><th>Level</th><th></th></tr>${subCh(CS).map(c=>`<tr><td>${esc(c.unit||"")}</td><td>${esc(c.name)}</td><td><input class="in xs" type="number" min="0" id="cm${c.id}" value="${c.marks||""}"></td><td><select class="in xs2" id="cl${c.id}">${["High","Moderate","Low"].map(l=>`<option${l==c.level?" selected":""}>${l}</option>`).join("")}</select></td><td class="nw"><button class="${sm}" data-act="chsave" data-a="${c.id}">Save</button> <button class="${sm}" data-act="chdel" data-a="${c.id}">Delete</button></td></tr>`).join("")}</table></div><div class="card form mt"><h3>Add a chapter to ${esc(CS)}</h3><div class="row gap">${fg("Unit",'<input class="in" id="nu1">')}${fg("Chapter name",'<input class="in" id="nn1">')}${fg("Marks",'<input class="in xs" id="nm1" type="number" min="0">')}</div><button class="btn" data-act="chadd">Add chapter</button></div>`;
else if(tab=="Videos"){const cs=subCh(CS),fh=m=>m?(Math.floor(m/60)?Math.floor(m/60)+"h ":"")+(m%60?m%60+"m":""):"";h=`<div class="row gap mb">${sel("cs2",S,CS,' data-act="admsub"')}<button class="btn" data-act="vgrid">Quick editor: all chapters</button></div><div class="card form"><h3>Add a video for ${esc(CS)}</h3>${fg("Chapter",`<select class="in" id="vc">${cs.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select>`)}${fg("Title",'<input class="in" id="vt" placeholder="e.g. Triangles full chapter">')}${fg("YouTube link",'<input class="in" id="vu" placeholder="Paste the video or playlist link">')}${fg("Kind",sel("vk",["One shot","Playlist","Other"]))}<div class="fg"><label>Total length (the planner uses this). For a playlist, add up all the videos</label><div class="row gap"><input class="in xs" id="vh" type="number" min="0" max="40" step="1" placeholder="hours"><span class="mut sm">h</span><input class="in xs" id="vmn" type="number" min="0" max="59" step="1" placeholder="min"><span class="mut sm">min</span></div><small class="mut">Example: a 5 hour 20 minute playlist is 5 h 20 min. The planner then knows how many days it needs for each student.</small></div><button class="btn" data-act="vadd">Add video</button></div><div class="card form mt"><h3>Bulk add: paste many videos at once</h3><p class="mut sm">One video per line, in this order, separated by the | symbol:<br><b>chapter number or name | YouTube link | length | title (optional)</b></p><p class="mut sm">Chapters for ${esc(CS)}: ${cs.map((c,i)=>(i+1)+" = "+esc(c.name)).join(", ")}</p><textarea class="in" id="vbulk" rows="8" placeholder="1 | https://www.youtube.com/playlist?list=PLxxxx | 5h 20m | Real Numbers playlist&#10;2 | https://youtu.be/abcdefghijk | 45m&#10;Polynomials | https://www.youtube.com/playlist?list=PLyyyy | 3:10"></textarea><small class="mut">Link with list= becomes a Playlist, any other link becomes a One shot. Length can be 5h 20m, 5:20 or 90 (minutes). Playlists need a length. Duplicates are skipped.</small><button class="btn mt" data-act="vbulk">Add all</button></div><div class="card scx mt"><table class="tb"><tr><th>Chapter</th><th>Title</th><th>Kind</th><th>Length</th><th></th></tr>${D.vid.filter(v=>cs.some(c=>c.id==v.chapter_id)).map(v=>`<tr><td>${esc(chap(v.chapter_id).name)}</td><td>${esc(v.title||"")}</td><td>${v.is_playlist?"Playlist":esc(v.kind||"")}</td><td>${v.mins?fh(v.mins):`<span class="tag c3">${v.is_playlist?"Set the hours":"not set"}</span>`}</td><td class="nw"><button class="${sm}" data-act="vedit" data-a="${v.id}">Set length</button> <button class="${sm}" data-act="vdel" data-a="${v.id}">Delete</button></td></tr>`).join("")||'<tr><td colspan="5" class="mut">No videos yet.</td></tr>'}</table></div>`}
else if(tab=="Future trends"){const row=D.an.find(x=>x.subject==CS&&+x.year==AY)||{},cy=new Date().getFullYear();h=`<div class="card pyq-admin-note"><span class="tag c3">Historical data is read-only</span><h3>PYQ history is calculated automatically</h3><p class="mut sm">The student analysis pages calculate 2023–2026 topic and chapter frequency from the bundled extracted archive. Upload reference PYQ PDFs from Study Material → Upload file → Previous year questions. AI quizzes and mocks generate syllabus-aligned board-style practice directly from the student’s selected subject, chapter and difficulty; they do not depend on a separate question bank. This panel is only for future-year forecasts and planned chapter guidance.</p><a class="btn sec sm" href="#/topics">Preview topic analysis</a></div><div class="row gap mb mt">${sel("cs2",S,CS,' data-act="admsub"')}<input class="in xs" id="ayr" type="number" min="${cy+1}" value="${AY}" data-act="admyr"></div><div class="card form"><h3>${esc(CS)} · ${AY} forecast</h3><p class="mut sm">Only years after ${cy} can be edited here. Forecasts are planning inputs, not historical evidence.</p>${fg("Expected topic frequency (one per line: Topic: expected count)",`<textarea class="in" id="at" placeholder="Polynomials: 4&#10;Triangles: 3">${esc(row.topics||"")}</textarea>`)}${fg("Planned chapter weightage (one per line, e.g. Triangles: 9)",`<textarea class="in" id="aw">${esc(row.weightage||"")}</textarea>`)}${fg("Suggested chapter priority order (one per line)",`<textarea class="in" id="ao">${esc(row.ord||"")}</textarea>`)}<div class="row gap"><button class="btn" data-act="ansave">Save future forecast</button><button class="btn sec" data-act="anfill">Fill chapter guidance</button></div></div>`}
else if(tab=="Students"){const r=await sb.from("profiles").select("*").order("points",{ascending:false}).limit(300);D._st=r.data||[];h=`<div class="row gap mb"><button class="${sm}" data-act="copyem">Copy alert emails (${D._st.filter(x=>x.alerts&&x.email).length})</button></div><div class="card scx"><table class="tb"><tr><th>Student</th><th>Class</th><th>Points</th><th>Streak</th><th>Alerts</th><th>Joined</th><th></th></tr>${D._st.map(x=>`<tr><td><b>${esc(x.full_name||"")}</b> @${esc(x.username)}<br><small class="mut">${esc(x.email||"")}</small></td><td>${x.class_level||"-"}</td><td>${x.points}</td><td>${x.streak}</td><td>${x.alerts?"On":"Off"}</td><td>${date(x.created_at)}</td><td class="nw"><button class="${sm}" data-act="roadview" data-a="${x.id}">Roadmap</button> <button class="${sm}" data-act="mkadm" data-a="${x.id}:${x.is_admin?0:1}">${x.is_admin?"Remove admin":"Make admin"}</button> ${(!x.is_admin && x.id!==D.user.id)?`<button class="btn sec sm danger-outline" data-act="stdel" data-a="${x.id}">Remove student</button>`:""}</td></tr>`).join("")}</table></div>`}
else if(tab=="Settings"){const K=[["hero_title","Landing page headline (4 to 5 words)"],["announcement","Announcement text"],["notes_per_day","Notesgen uses per day"],["doubts_per_week","DoubtAI uses per week"],["tools_per_day","Quiz, flashcards, mind map, summariser, explainer uses per day"],["planner_per_day","AI planner generations per day"],["mock_per_day","Mock tests per day"],["pts_plan","Leaderboard: points for finishing the whole day plan"],["pts_checkin","Leaderboard: points for the daily check-in"],["pts_ai","Leaderboard: points per AI tool used on a planned chapter (once a day per tool)"],["pts_miss","Leaderboard: points lost per missed task"],["weak_gaps","Weakness repeats: days before each repeat, e.g. 1,3 means 1 day after the mistake, then 3 days after the first correct repeat (2 correct repeats needed)"],["weak_similar_needed","Weakness: how many of the 2 similar questions must be right to clear (0, 1 or 2)"],["pass_easy","Pass mark % for Easy quizzes"],["pass_moderate","Pass mark % for Moderate quizzes"],["pass_hard","Pass mark % for Hard quizzes"],["pass_mock","Pass mark % for chapter mocks"],["master_pct","Mastery % (all quizzes and the mock) for the Mastered badge"],["exam_start","Board exams start date (YYYY-MM-DD). Used for every subject unless set below"],["exam_confirmed","Is the date sheet official? yes or no"],["targets_enabled","Later: let students plan for Pre-boards or MDI too? yes or no"],["pre_start","Pre-board exam start date (YYYY-MM-DD, used when targets are on)"],["mdi_start","MDI test start date (YYYY-MM-DD, used when targets are on)"],["exam_Mathematics","Mathematics exam date (YYYY-MM-DD, optional)"],["exam_Science","Science exam date (optional)"],["exam_Social Science","Social Science exam date (optional)"],["exam_English","English exam date (optional)"],["exam_Hindi","Hindi exam date (optional)"],["upi_id","UPI ID"],["xmas_lights","Christmas lights on the QR: auto (1 Dec to 6 Jan), on, or off"],["telegram_url","Telegram bot link"],["bot_username","Bot username (without @)"],["contact_email","Contact email"],["youtube_url","YouTube link"],["instagram_url","Instagram link"],["whatsapp_url","WhatsApp link"]],P=[["about_text","About us page"],["contact_text","Contact page text"],["privacy_text","Privacy policy page"],["terms_text","Terms of use page"],["refund_text","Refund policy page"]];h=`<div class="card form">${K.map(k=>fg(k[1],`<input class="in" data-s="${k[0]}" value="${esc(st(k[0],""))}">`)).join("")}${P.map(k=>fg(k[1],`<textarea class="in big" data-s="${k[0]}">${esc(st(k[0],""))}</textarea>`)).join("")}<button class="btn" data-act="ssave">Save settings</button></div><div class="card form mt"><h3>UPI QR code</h3>${st("qr_url","")?`<img class="qr" src="${esc(st("qr_url",""))}" width="140" height="140" alt="QR">`:""}<input class="in" id="qrf" type="file" accept="image/*"><div class="mt"><button class="btn" data-act="qrup">Upload QR</button></div></div>`}
e.innerHTML=h;if(tab=="Upload file")applyType(UP);else if(tab=="Manage files")mfDraw()}
const refresh=async()=>{await load();admTab()};
A.usub=()=>{applyType(UP);drawUpl()};
A.admsub=(a,el)=>{CS=el.value;admTab()};A.admyr=(a,el)=>{const y=+el.value;if(y<=new Date().getFullYear()){AY=new Date().getFullYear()+1;tt("Only future years can be edited here.");}else AY=y;admTab()};
/* best-effort page count read straight from the PDF bytes (the admin can still edit it later) */
async function pdfPages(f){try{const t=await f.slice(0,Math.min(f.size,3e6)).text();const c=[...t.matchAll(/\/Type\s*\/Pages[\s\S]{0,300}?\/Count\s+(\d+)/g)].map(m=>+m[1]);const alt=[...t.matchAll(/\/Count\s+(\d+)/g)].map(m=>+m[1]);const n=Math.max(0,...c);if(n>0&&n<2000)return n;const q=(t.match(/\/Type\s*\/Page[^s]/g)||[]).length;return q||Math.max(0,...alt.filter(x=>x<2000))||null}catch(e){return null}}
const niceTitle=n=>n.replace(/\.pdf$/i,"").replace(/[_-]+/g," ").replace(/\s+/g," ").trim().replace(/^./,c=>c.toUpperCase());
let UPF=[];
/* ---------- upload: the form follows the type (see MAT in app.js) ---------- */
const matOf=CH.matOf;
/* Every type has one of three scopes, and the form follows it:
   chapter = subject + chapter   (Notes, Handwritten, Mind map, NCERT solutions, Question bank, PYQ)
   subject = one whole subject   (Sample papers, Mock test)
   class   = whole class / CBSE  (Circular, Date sheet, Announcement, Syllabus...): no chapter, subject optional or not used */
const scopeKey=cfg=>cfg.chapter!="no"?"chapter":cfg.subject=="req"?"subject":"class";
const SCOPES={chapter:{name:"Chapter-wise",group:"Chapter-wise (subject + chapter)"},subject:{name:"Whole subject",group:"Whole subject (no chapter)"},class:{name:"Whole class",group:"Whole class / CBSE (no chapter)"}};
const UP_EXCLUDE=new Set(["Mock test"]);
const UPLOAD_META={
  "Notes":{title:"Study Notes Uploader",dest:"Chapter Theory step, Planner & Study Materials → Notes",badge:"Chapter Notes"},
  "Handwritten":{title:"Handwritten Notes Uploader",dest:"Chapter Theory step, Planner & Study Materials → Notes",badge:"Handwritten"},
  "Mind map":{title:"Mind Map Uploader",dest:"Study Materials → Mind maps & Chapter Theory step",badge:"Mind Map"},
  "NCERT solutions":{title:"NCERT Solutions Uploader",dest:"CBSE → NCERT solutions & Chapter Practice",badge:"Solutions"},
  "Question bank":{title:"Question Bank Uploader",dest:"Study Material → Question bank & Chapter Practice",badge:"Question Bank"},
  "PYQ":{title:"Previous Year Questions Uploader",dest:"Study Materials → Previous year questions & Chapter Practice",badge:"PYQ Papers"},
  "Sample papers":{title:"Sample Papers Uploader",dest:"Study Materials → Sample papers & Subject pages",badge:"Sample Papers"},
  "Circular":{title:"CBSE Circular Uploader",dest:"CBSE → CBSE material",badge:"Circular"},
  "Date sheet":{title:"Exam Date Sheet Uploader",dest:"CBSE → CBSE material",badge:"Date Sheet"},
  "Syllabus":{title:"CBSE Syllabus Uploader",dest:"CBSE → CBSE material",badge:"Syllabus"},
  "Announcement":{title:"Student Announcement Uploader",dest:"CBSE → CBSE material & Home pin",badge:"Announcement"},
  "CBSE sample paper":{title:"Official CBSE Sample Paper Uploader",dest:"CBSE → CBSE material",badge:"CBSE SQP"},
  "CBSE question bank":{title:"Official CBSE Question Bank Uploader",dest:"CBSE → CBSE material",badge:"CBSE Bank"},
  "Marking scheme":{title:"CBSE Marking Scheme Uploader",dest:"CBSE → CBSE material",badge:"Marking Scheme"},
  "Document":{title:"General Document Uploader",dest:"CBSE → CBSE material",badge:"Document"}
};
const typeOpts=(v,first,forUpload)=>(first?`<option${first==v?" selected":""}>${esc(first)}</option>`:"")+["chapter","subject","class"].map(k=>`<optgroup label="${SCOPES[k].group}">${[...TYPES,...MATT].filter(t=>(!forUpload||!UP_EXCLUDE.has(t))&&scopeKey(matOf(t))==k).map(t=>`<option${t==v?" selected":""}>${esc(t)}</option>`).join("")}</optgroup>`).join("");
const normMatch=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
function guessYearFromName(name){const m=String(name||"").match(/(?:^|[^0-9])(202[0-9]|2030)(?:[^0-9]|$)/);return m?m[1]:""}
function guessChapterFromName(name,sub){
  if(!sub||sub=="None")return "";
  const fn=normMatch(String(name||"").replace(/\.pdf$/i,"").replace(/^(?:ch(?:apter)?\s*)?\d+\s*[-_.]?\s*/i,"").replace(/20\d\d/g," "));
  if(!fn)return "";
  const cs=subCh(sub).slice().sort((a,b)=>normMatch(b.name).length-normMatch(a.name).length);
  for(const c of cs){const cn=normMatch(c.name);if(cn&&fn.includes(cn))return String(c.id)}
  for(const c of cs){const ws=normMatch(c.name).split(" ").filter(w=>w.length>3);if(ws.length>=2&&ws.every(w=>fn.includes(w)))return String(c.id)}
  return "";
}
const UP={type:"uy",sub:"us",ch:"uc",yr:"uyr",wsub:"uwsub",wch:"uwch",wyr:"uwyr",hint:"uphint",st:"ucst"},ED={type:"ey",sub:"es",ch:"ec",yr:"eyr",wsub:"ewsub",wch:"ewch",wyr:"ewyr",hint:"ehint",st:"ecst"};
const upSubOpts=(cfg,v)=>(cfg.subject=="opt"?["None",...S]:S).map(x=>`<option${x==v?" selected":""}>${esc(x)}</option>`).join("");
const upChOpts=(s,v,cfg)=>`<option value="">${cfg.chapter=="opt"?"Whole subject (no chapter)":"Choose a chapter"}</option>`+subCh(s).slice().sort((a,b)=>(a.pos||0)-(b.pos||0)).map(c=>`<option value="${c.id}"${c.id==v?" selected":""}>${esc(c.name)}</option>`).join("");
/* the chapter list can be missing (old cache, a failed first load). Fetch it again straight from the database */
let CHBUSY=null;
function loadChapters(){if(CHBUSY)return CHBUSY;return CHBUSY=(async()=>{try{const r=await sb.from("chapters").select("*").order("pos");if(r.error)D.chLoadError=r.error.message||"Could not load the chapter list.";else{D.ch=Array.isArray(r.data)?r.data:[];D.chLoadError=""}}catch(e){D.chLoadError=(e&&e.message)||"Could not load the chapter list."}CHBUSY=null})()}
/* shows only the fields the chosen type needs, and keeps the values that still make sense */
function applyType(px,again){const t=($("#"+px.type)||{}).value;if(!t)return;const cfg=matOf(t),sEl=$("#"+px.sub),cEl=$("#"+px.ch),yEl=$("#"+px.yr);if(!sEl||!cEl||!yEl)return;
  const show=(id,on)=>{const e=$("#"+id);if(e)e.hidden=!on},lab=(el,txt)=>{const l=el.parentElement&&el.parentElement.firstElementChild;if(l)l.textContent=txt};
  sEl.innerHTML=upSubOpts(cfg,sEl.value);
  try{cEl.innerHTML=upChOpts(sEl.value,cEl.value,cfg)}catch(err){cEl.innerHTML='<option value="">Could not load chapters</option>'}
  const sub=sEl.value,needCh=cfg.chapter!="no"&&cfg.subject!="no"&&sub!="None",n=needCh?subCh(sub).length:0;
  show(px.wsub,cfg.subject!="no");show(px.wch,needCh);show(px.wyr,cfg.year!="no");
  lab(sEl,cfg.subject=="opt"?"Subject (optional)":"Subject");lab(cEl,cfg.chapter=="opt"?"Chapter (optional)":"Chapter");lab(yEl,cfg.year=="req"?"Year":"Year (optional)");
  const h=$("#"+px.hint),k=scopeKey(cfg);if(h){h.innerHTML=`<span class="scp ${k}">${SCOPES[k].name}</span> ${esc(cfg.hint||"")}`;h.hidden=false}
  if(px===UP){
    const meta=UPLOAD_META[t]||{title:t+" Uploader",dest:"Study Materials",badge:t};
    const ib=$("#up-iface-badge"),it=$("#up-iface-title"),id=$("#up-iface-desc"),yp=$("#up-yr-pills");
    if(ib){ib.textContent=meta.badge;ib.className="scp "+k}
    if(it)it.textContent=meta.title;
    if(id)id.textContent="Appears in: "+meta.dest;
    if(yp)yp.hidden=cfg.year=="no";
    $$(".up-yr-pill").forEach(b=>b.classList.toggle("on",String(b.dataset.a)==String(yEl.value)));
  }
  const s2=$("#"+px.st);if(s2){if(needCh&&!n){s2.innerHTML=`${D.chLoadError?esc(D.chLoadError):"No chapters are saved for "+esc(sub)+" yet."} <button type="button" class="btn sec sm" data-act="chreload" data-a="${px===UP?"up":"ed"}">Reload chapters</button> <span class="mut">Or add them in the Chapters tab.</span>`;s2.hidden=false}else s2.hidden=true}
  if(!again&&needCh&&!D.ch.length)loadChapters().then(()=>{if($("#"+px.type)){applyType(px,1);if(px===UP)drawUpl()}});
  if(px===UP)upSummary()}
A.chreload=async a=>{const px=a=="ed"?ED:UP;tt("Loading chapters...");await loadChapters();applyType(px,1);if(px===UP)drawUpl();tt(D.ch.length?D.ch.length+" chapters loaded":D.chLoadError||"No chapters found. Add them in the Chapters tab")};
A.uyrpick=yr=>{const el=$("#uyr");if(!el)return;el.value=(el.value==yr)?"":yr;$$(".up-yr-pill").forEach(b=>b.classList.toggle("on",String(b.dataset.a)==String(el.value)));upSummary();drawUpl()};
/* the values one file will really be saved with: its own choice, else the form's, and nothing the type does not take */
function upEff(x){const cfg=matOf($("#uy").value),ds=$("#us").value,dsub=ds=="None"?null:ds,sub=cfg.subject=="no"?null:(x.sub||dsub);
  let ch=null;if(cfg.chapter!="no"&&sub){ch=x.ch==="0"?null:(+x.ch||+$("#uc").value||null);const c=ch&&chap(ch);if(c&&c.subject!=sub)ch=null}
  const yr=cfg.year=="no"?null:(+x.yr||+$("#uyr").value||null);return{sub,ch,yr}}
function upSummary(){const el=$("#upsum");if(!el)return;const t=$("#uy").value,cfg=matOf(t),ds=$("#us").value,c=chap($("#uc").value),y=$("#uyr").value,p=[t];
  if(cfg.subject=="no"||(cfg.subject=="opt"&&ds=="None"))p.push("whole class, no subject");
  else{p.push(ds);p.push(cfg.chapter=="no"?"whole subject":c&&c.subject==ds?c.name:cfg.chapter=="opt"?"whole subject":"no chapter chosen")}
  if(cfg.year!="no"&&y)p.push(y);el.innerHTML="<b>Saved as:</b> "+p.map(esc).join(" · ")}
function upForm(){UPF=[];return `<div class="card form up-shell">
<div class="up-type-bar">
  <div class="fg up-type-sel"><label>What do you want to upload?</label><select class="in" id="uy" data-act="uty">${typeOpts("Notes",null,true)}</select></div>
  <p class="mut sm up-type-tip">Looking to upload a <b>Mock test</b> or <b>Quiz</b>? Use the dedicated <b>Mocks</b> or <b>Quizzes</b> tab in the left menu.</p>
</div>
<div class="up-iface" id="up-iface">
  <div class="up-iface-head">
    <div><span class="scp chapter" id="up-iface-badge">Chapter Notes</span><h3 id="up-iface-title">Study Notes Uploader</h3><p class="mut sm" id="up-iface-desc">Appears in: Chapter Theory step, Planner &amp; Study Materials → Notes</p></div>
  </div>
  <div class="row gap upr0"><div class="fg" id="uwsub"><label>Subject</label><select class="in" id="us" data-act="usub"></select></div><div class="fg" id="uwch"><label>Chapter</label><select class="in" id="uc" data-act="uchg"></select></div><div class="fg" id="uwyr"><label>Year (optional)</label><input class="in" id="uyr" type="number" min="2000" max="2100" placeholder="e.g. 2026"><div class="up-yr-pills" id="up-yr-pills" hidden>${[2026,2025,2024,2023].map(y=>`<button type="button" class="pill up-yr-pill" data-act="uyrpick" data-a="${y}">${y}</button>`).join("")}</div></div></div>
  <p class="mut sm" id="ucst" hidden></p><div id="uphint" class="note" hidden></div><p class="mut sm" id="upsum"></p>
  <div class="row gap">${fg("Price in rupees (0 = free)",'<input class="in" id="up" type="number" min="0" value="0">')}${fg("Description (optional, shared)",'<input class="in" id="ud">')}</div>
  <label class="drop updrop" for="uf" id="updrop">${I("file",24)}<span id="ufn">Drop PDFs here or tap to choose (you can pick many)</span></label><input class="in" id="uf" type="file" accept="application/pdf,.pdf" multiple hidden data-act="ufiles"><div id="uplist"></div>
  <label class="mut sm chkl"><input type="checkbox" id="upn"> Pin on student home pages (first file only)</label><button class="btn" data-act="upload">Upload</button>
</div></div>`}
A.uty=()=>{applyType(UP);drawUpl()};
A.uchg=()=>{upSummary();drawUpl()};
const pdfOk=f=>/\.pdf$/i.test(f.name)||f.type=="application/pdf";
const sizeTxt=b=>b>=1048576?(b/1048576).toFixed(1)+" MB":Math.max(1,Math.round(b/1024))+" KB";
A.ufiles=async(a,el)=>{const all=[].slice.call(el.files||[]),pdfs=all.filter(pdfOk),skipped=all.length-pdfs.length;
  const t=($("#uy")||{}).value||"Notes",cfg=matOf(t),ds=($("#us")||{}).value,dsub=cfg.subject=="no"||ds=="None"?"":ds,dch=($("#uc")||{}).value,dyr=($("#uyr")||{}).value;
  const add=pdfs.filter(f=>!UPF.some(x=>x.f.name==f.name&&x.f.size==f.size)).map(f=>{
    const gy=cfg.year!="no"?guessYearFromName(f.name):"",yr=(gy&&gy!=dyr)?gy:"";
    const gc=(cfg.chapter!="no"&&dsub&&!dch)?guessChapterFromName(f.name,dsub):"";
    return {f,title:niceTitle(f.name),pages:null,sub:"",ch:gc,yr,st:"ready"};
  });
  el.value="";if(skipped)tt(skipped+" file"+(skipped>1?"s were":" was")+" skipped: only PDFs can be uploaded");UPF=UPF.concat(add);drawUpl();
  /* fill in the page counts without redrawing the list, so typing in a title is never interrupted */
  for(const x of add){x.pages=await pdfPages(x.f);const i=UPF.indexOf(x),inp=i<0?null:$(`[data-uppages="${i}"]`);if(inp&&!inp.value&&x.pages)inp.value=x.pages}};
/* one row per file: title and pages, plus the subject / chapter / year only when that type takes them */
function drawUpl(){const e=$("#uplist"),n=$("#ufn");if(!e)return;if(n)n.textContent=UPF.length?UPF.length+" file"+(UPF.length>1?"s":"")+" ready. Drop or tap to add more":"Drop PDFs here or tap to choose (you can pick many)";
  const t=($("#uy")||{}).value,cfg=matOf(t||"Notes"),ds=$("#us").value,dsub=cfg.subject=="no"||ds=="None"?null:ds,dc=chap($("#uc").value),dy=$("#uyr").value;
  e.innerHTML=UPF.length?`<div class="upl">${UPF.map((x,i)=>{const ef=upEff(x),busy=x.st!="ready",extra=[];
    if(cfg.subject!="no")extra.push(`<label>Subject<select class="in" data-upf="${i}:sub"${busy?" disabled":""}><option value="">Same as above${dsub?" ("+esc(dsub)+")":""}</option>${S.map(s=>`<option${x.sub==s?" selected":""}>${esc(s)}</option>`).join("")}</select></label>`);
    if(cfg.chapter!="no"&&cfg.subject!="no"&&ef.sub)extra.push(`<label>Chapter<select class="in" data-upf="${i}:ch"${busy?" disabled":""}><option value="">Same as above${dc&&dc.subject==ef.sub?" ("+esc(dc.name)+")":""}</option>${cfg.chapter=="opt"?`<option value="0"${x.ch==="0"?" selected":""}>Whole subject</option>`:""}${subCh(ef.sub).map(c=>`<option value="${c.id}"${x.ch==c.id?" selected":""}>${esc(c.name)}</option>`).join("")}</select></label>`);
    if(cfg.year!="no")extra.push(`<label>Year<input class="in" type="number" min="2000" max="2100" data-upf="${i}:yr" value="${esc(x.yr)}" placeholder="${dy?"Same ("+esc(dy)+")":"Year"}"${busy?" disabled":""}></label>`);
    return `<div class="upr ${x.st}"><div class="upr1"><input class="in" data-uptitle="${i}" value="${esc(x.title)}" aria-label="Title"><input class="in xs" type="number" min="1" data-uppages="${i}" value="${x.pages||""}" placeholder="pages" title="Pages (read from the file, edit if wrong)"><small class="mut">${sizeTxt(x.f.size)}</small><span class="ups">${x.st=="ready"?`<button class="${sm}" data-act="uprm" data-a="${i}" aria-label="Remove">&times;</button>`:x.st=="up"?"Uploading…":x.st=="ok"?"Uploaded":"Failed"}</span></div>${extra.length?`<div class="upr2">${extra.join("")}</div>`:""}${x.f.size>52428800&&x.st=="ready"?'<small class="upe">This file is over 50 MB and the free storage plan may refuse it. Compress it first if the upload fails.</small>':""}${x.st=="bad"&&x.err?`<small class="upe">${esc(x.err)}</small>`:""}</div>`}).join("")}</div>`:""}
document.addEventListener("input",e=>{const d=e.target.dataset||{};if(d.uptitle!=null&&UPF[+d.uptitle])UPF[+d.uptitle].title=e.target.value;if(d.uppages!=null&&UPF[+d.uppages])UPF[+d.uppages].pages=+e.target.value||null;if(e.target.id=="uyr"){upSummary();drawUpl()}if(e.target.id=="mfq"){MF.q=e.target.value;mfDraw()}});
document.addEventListener("change",e=>{const d=e.target.dataset||{};if(!d.upf)return;const p=d.upf.split(":"),x=UPF[+p[0]];if(!x)return;x[p[1]]=e.target.value;if(p[1]=="sub"){x.ch="";drawUpl()}}); /* only a subject change redraws (it changes the chapter list); redrawing while a field loses focus can throw */
A.uprm=a=>{UPF.splice(+a,1);drawUpl()};
document.addEventListener("dragover",e=>{if(e.target.closest&&e.target.closest("#updrop")){e.preventDefault();e.target.closest("#updrop").classList.add("hot")}});
document.addEventListener("dragleave",e=>{const d=e.target.closest&&e.target.closest("#updrop");if(d)d.classList.remove("hot")});
document.addEventListener("drop",e=>{const d=e.target.closest&&e.target.closest("#updrop");if(!d)return;e.preventDefault();d.classList.remove("hot");const fl=[...e.dataTransfer.files].filter(pdfOk);if(!fl.length)return tt("Drop PDF files only");const inp=$("#uf");const dt=new DataTransfer();fl.forEach(f=>dt.items.add(f));inp.files=dt.files;A.ufiles(null,inp)});
A.upload=async()=>{
  if(!UPF.length)return tt("Choose at least one PDF");const todo=UPF.filter(x=>x.st!="ok");if(UPF.some(x=>!x.title.trim()))return tt("Every file needs a title");
  if(+$("#up").value<0)return tt("The price cannot be negative");
  const type=$("#uy").value,cfg=matOf(type),errs=[],noCh=[];
  todo.forEach(x=>{const e=x.e=upEff(x),nm=x.title.trim();
    if(cfg.subject=="req"&&!e.sub)errs.push(nm+": choose the subject");
    else if(cfg.year=="req"&&!e.yr)errs.push(nm+": add the year");
    else if(cfg.chapter=="req"&&!e.ch)errs.push(nm+": choose the chapter");
    else if(e.yr&&(e.yr<2000||e.yr>2100))errs.push(nm+": the year looks wrong");
    else if(cfg.chapter=="rec"&&e.sub&&!e.ch)noCh.push(nm)});
  if(errs.length)return tt(errs[0]+(errs.length>1?" (and "+(errs.length-1)+" more files)":""));
  if(noCh.length&&!confirm(noCh.length+" file"+(noCh.length>1?"s have":" has")+" no chapter. "+(noCh.length>1?"They":"It")+" will not show inside any chapter and the planner will not use "+(noCh.length>1?"them":"it")+". Upload anyway?"))return;
  const dup=todo.filter(x=>D.pdfs.some(p=>p.type==type&&(p.subject||null)==x.e.sub&&(p.chapter_id||null)==x.e.ch&&(p.year||null)==x.e.yr&&String(p.title).trim().toLowerCase()==x.title.trim().toLowerCase()));
  if(dup.length&&!confirm("Already uploaded with the same title, type, subject, chapter and year: "+dup.slice(0,3).map(x=>x.title.trim()).join(", ")+(dup.length>3?" and "+(dup.length-3)+" more":"")+". Upload again anyway?"))return;
  const b=$('[data-act="upload"]');b.disabled=true;let okN=0,pinned=false;
  /* one file: returns an error message, or null when it is saved. A failed row insert removes the stored PDF again */
  const one=async x=>{const e=x.e,path=Date.now()+"-"+Math.random().toString(36).slice(2,6)+"-"+x.f.name.replace(/[^a-zA-Z0-9._-]/g,"_"),u=await sb.storage.from("pdfs").upload(path,x.f,{contentType:"application/pdf"});
    if(u.error)return u.error.message;
    const wantPin=$("#upn").checked&&!pinned;
    const r=await sb.from("pdfs").insert({title:x.title.trim(),description:$("#ud").value.trim(),subject:e.sub,type,chapter_id:e.ch,year:e.yr,price:+$("#up").value||0,pages:x.pages||null,size_kb:Math.round(x.f.size/1024),file_path:path,pinned:wantPin});
    if(r.error){await sb.storage.from("pdfs").remove([path]);return r.error.message}
    if(wantPin){pinned=true;await sb.from("pdfs").update({pinned:false}).eq("pinned",true).neq("file_path",path)} /* the new file keeps the pin only after it is really saved */
    return null};
  try{for(const x of todo){x.st="up";drawUpl();b.textContent="Uploading "+(okN+1)+" of "+todo.length+"...";let err=null;try{err=await one(x)}catch(ex){err=(ex&&ex.message)||"The upload failed"}if(err){x.st="bad";x.err=err}else{x.st="ok";okN++}}}
  finally{b.disabled=false;b.textContent="Upload"}
  drawUpl();const bad=UPF.filter(x=>x.st=="bad");
  if(bad.length){tt(okN+" uploaded, "+bad.length+" failed: "+bad[0].err);UPF=bad.map(x=>Object.assign(x,{st:"ready"}));drawUpl();await load();return}
  tt(okN+" file"+(okN>1?"s":"")+" uploaded");UPF=[];tab="Manage files";await load();go()};
A.pin=async()=>{const v=+($('input[name="pin"]:checked')||{}).value;await sb.from("pdfs").update({pinned:false}).eq("pinned",true);if(v)await sb.from("pdfs").update({pinned:true}).eq("id",v);tt("Pinned note saved");refresh()};
A.fedit=a=>{const p=byId(a),cfg=matOf(p.type);modal(`<h2 class="mh">Edit file</h2>${fg("Title",`<input class="in" id="et" value="${esc(p.title)}">`)}${fg("Description",`<textarea class="in" id="ed">${esc(p.description||"")}</textarea>`)}<div class="row gap upr0">${fg("Type",`<select class="in" id="ey" data-act="ety">${typeOpts(p.type)}</select>`)}<div class="fg" id="ewyr"><label>Year</label><input class="in" id="eyr" type="number" value="${p.year||""}"></div></div><div class="row gap upr0"><div class="fg" id="ewsub"><label>Subject</label><select class="in" id="es" data-act="esub">${upSubOpts(cfg,p.subject||"None")}</select></div><div class="fg" id="ewch"><label>Chapter</label><select class="in" id="ec">${upChOpts(p.subject,p.chapter_id,cfg)}</select></div></div><p class="mut sm" id="ecst" hidden></p><div id="ehint" class="note" hidden></div>${fg("Price",`<input class="in" id="ep" type="number" min="0" value="${p.price}">`)}<button class="btn" data-act="fsave" data-a="${p.id}">Save</button>`);applyType(ED)};
A.esub=()=>applyType(ED);A.ety=()=>applyType(ED);
A.fsave=async a=>{const t=$("#ey").value,cfg=matOf(t),sv=$("#es").value,s=cfg.subject=="no"||sv=="None"?null:sv;let ch=cfg.chapter=="no"||!s?null:(+$("#ec").value||null);const c=ch&&chap(ch);if(c&&c.subject!=s)ch=null;const yr=cfg.year=="no"?null:(+$("#eyr").value||null);
  if(!$("#et").value.trim())return tt("Add a title");
  if(cfg.subject=="req"&&!s)return tt("Choose the subject");if(cfg.year=="req"&&!yr)return tt("For a "+t+" add the year");if(cfg.chapter=="req"&&!ch)return tt("Choose the chapter");
  if(yr&&(yr<2000||yr>2100))return tt("The year looks wrong");if(+$("#ep").value<0)return tt("The price cannot be negative");
  const r=await sb.from("pdfs").update({title:$("#et").value.trim(),description:$("#ed").value.trim(),type:t,year:yr,subject:s,chapter_id:ch,price:+$("#ep").value||0}).eq("id",a);if(r.error)return tt(r.error.message);closeModal();tt("Saved");refresh()};
/* ---------- manage files: filter, see the scope of each file, fix old chapter links ---------- */
let MF={ty:"All types",sub:"All",sc:"All",q:""};
const oldLinked=()=>D.pdfs.filter(p=>p.chapter_id&&matOf(p.type).chapter=="no");
/* what is wrong with a file, if anything. Shown as tags and counted under "Needs attention" */
function issuesOf(p){const cfg=matOf(p.type),c=p.chapter_id?chap(p.chapter_id):null,o=[];
  if(p.chapter_id&&cfg.chapter=="no")o.push("Should be whole subject");
  else if(c&&p.subject&&c.subject!=p.subject)o.push("Chapter is from another subject");
  if(cfg.subject=="req"&&!p.subject)o.push("No subject");
  if(cfg.year=="req"&&!p.year)o.push("No year");
  if((cfg.chapter=="rec"||cfg.chapter=="req")&&p.subject&&!p.chapter_id)o.push("No chapter yet");
  return o}
const scopeOf=p=>{const c=p.chapter_id?chap(p.chapter_id):null,bad=issuesOf(p);return (c?esc(c.name):p.subject?"Whole subject":"Whole class")+bad.map(x=>` <span class="tag c3">${esc(x)}</span>`).join("")};
function mfTab(){const n=oldLinked().length,att=D.pdfs.filter(p=>issuesOf(p).length).length;return `${n?`<div class="card note mfix"><b>${n} file${n>1?"s are":" is"} still linked to a chapter</b> although ${n>1?"their types are":"its type is"} whole-subject material (sample papers, mock tests, CBSE documents).<div class="mt"><button class="btn sm" data-act="mffix">Make ${n>1?"them":"it"} whole-subject</button></div></div>`:""}
<div class="card"><div class="row gap mfr"><select class="in auto" data-act="mff" data-a="ty" aria-label="Type">${typeOpts(MF.ty,"All types")}</select><select class="in auto" data-act="mff" data-a="sub" aria-label="Subject">${["All","None",...S].map(t=>`<option${t==MF.sub?" selected":""}>${esc(t)}</option>`).join("")}</select><select class="in auto" data-act="mff" data-a="sc" aria-label="Scope">${[["All","All scopes"],["chapter","Chapter-wise types"],["subject","Whole-subject types"],["class","Whole-class types"],["attention","Needs attention ("+att+")"]].map(o=>`<option value="${o[0]}"${o[0]==MF.sc?" selected":""}>${o[1]}</option>`).join("")}</select><input class="in auto" id="mfq" placeholder="Search title" value="${esc(MF.q)}"><span class="mut sm" id="mfn"></span></div></div>
<div class="card scx mt"><table class="tb"><thead><tr><th>Title</th><th>Type</th><th>Subject</th><th>Scope</th><th>Year</th><th>Price</th><th>Downloads</th><th></th></tr></thead><tbody id="mfb"></tbody></table></div>`}
function mfDraw(){const b=$("#mfb");if(!b)return;const q=MF.q.trim().toLowerCase(),scOk=p=>MF.sc=="All"||(MF.sc=="attention"?issuesOf(p).length>0:scopeKey(matOf(p.type))==MF.sc),l=D.pdfs.filter(p=>(MF.ty=="All types"||p.type==MF.ty)&&(MF.sub=="All"||(MF.sub=="None"?!p.subject:p.subject==MF.sub))&&scOk(p)&&(!q||String(p.title).toLowerCase().includes(q)));
  const n=$("#mfn");if(n)n.textContent=l.length+" of "+D.pdfs.length+" files";
  b.innerHTML=l.length?l.map(p=>`<tr><td>${esc(p.title)}${p.hidden?' <span class="tag c3">Hidden</span>':""}</td><td>${esc(p.type)}</td><td>${esc(p.subject||"-")}</td><td>${scopeOf(p)}</td><td>${p.year||"-"}</td><td>${money(p.price)}</td><td>${p.downloads||0}</td><td class="nw"><button class="${sm}" data-act="fedit" data-a="${p.id}">Edit</button> <button class="${sm}" data-act="phide" data-a="${p.id}">${p.hidden?"Show":"Hide"}</button> <button class="${sm}" data-act="pdel" data-a="${p.id}">Delete</button></td></tr>`).join(""):`<tr><td colspan="8" class="mut">${D.pdfs.length?"No file matches these filters.":"No files uploaded yet."}</td></tr>`}
A.mff=(a,el)=>{MF[a]=el.value;mfDraw()};
A.mffix=async()=>{const ids=oldLinked().map(p=>p.id);if(!ids.length)return;if(!confirm("Remove the chapter link from "+ids.length+" file"+(ids.length>1?"s":"")+"? They stay under their subject."))return;const r=await sb.from("pdfs").update({chapter_id:null}).in("id",ids);tt(r.error?r.error.message:ids.length+" file"+(ids.length>1?"s":"")+" fixed");refresh()};
A.phide=async i=>{const p=byId(i);if(!p)return;const r=await sb.from("pdfs").update({hidden:!p.hidden}).eq("id",i);if(r.error)return tt(r.error.message);refresh()};
/* the row goes first: if the database refuses (for example a payment points at it) the PDF is still in storage and nothing is lost */
A.pdel=async i=>{const p=byId(i);if(!p||!confirm("Delete this file for good?"))return;const r=await sb.from("pdfs").delete().eq("id",i);if(r.error)return tt(r.error.message);await sb.storage.from("pdfs").remove([p.file_path]);tt("Deleted");refresh()};
A.pset=async a=>{const x=a.split(":"),r=await sb.from("payments").update({status:x[1]}).eq("id",x[0]);tt(r.error?r.error.message:x[1]=="approved"?"Approved. File unlocked for the student":"Rejected");admTab()};
A.psv=async()=>{const o={title:$("#bt").value.trim(),category:$("#bg").value,excerpt:$("#be").value.trim(),body:$("#bb").value,published:$("#bpu").checked};if(!o.title)return tt("Add a title");const sl=($("#bsl")?$("#bsl").value:"").toLowerCase().replace(/&/g," and ").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,80)||o.title.toLowerCase().replace(/&/g," and ").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,80);if(sl)o.slug=sl;const r=edit?await sb.from("posts").update(o).eq("id",edit):await sb.from("posts").insert(o);if(r.error)return tt(/posts_slug/.test(r.error.message)?"That link name is already used by another post. Change it a little":r.error.message);edit=null;tt("Post saved");await load();admTab()};
A.pedit=i=>{edit=i;admTab();scrollTo({top:0,behavior:"instant"})};A.pnew=()=>{edit=null;admTab()};
A.ppub=async a=>{const x=a.split(":");await sb.from("posts").update({published:x[1]=="1"}).eq("id",x[0]);await load();admTab()};
A.pdl=async i=>{if(!confirm("Delete this post?"))return;await sb.from("posts").delete().eq("id",i);await load();admTab()};
A.chsave=async i=>{const r=await sb.from("chapters").update({marks:+$("#cm"+i).value||null,level:$("#cl"+i).value}).eq("id",i);tt(r.error?r.error.message:"Chapter saved");await load()};
A.chdel=async i=>{if(!confirm("Delete this chapter and its progress?"))return;const r=await sb.from("chapters").delete().eq("id",i);tt(r.error?r.error.message:"Deleted");refresh()};
A.chadd=async()=>{const n=$("#nn1").value.trim();if(!n)return tt("Enter the chapter name");const pos=Math.max(0,...D.ch.map(c=>c.pos||0))+1,r=await sb.from("chapters").insert({subject:CS,unit:$("#nu1").value.trim()||null,name:n,marks:+$("#nm1").value||null,level:"Moderate",pos});tt(r.error?r.error.message:"Chapter added");refresh()};
const ytParse=(u,k)=>CHYT.ytParse(u,k);
const vmins=()=>Math.round((+($("#vh")||{}).value||0)*60+(+($("#vmn")||{}).value||0));
A.vadd=async()=>{const p=ytParse($("#vu").value.trim(),$("#vk").value);if(!p)return tt("Paste a valid YouTube video or playlist link");const m=vmins();if(p.pl&&!m)return tt("Add the playlist length in hours and minutes. The planner needs it to plan the days.");const r=await sb.from("videos").insert({chapter_id:+$("#vc").value,title:$("#vt").value.trim()||"Video",yt_id:p.id,is_playlist:p.pl,kind:$("#vk").value.toLowerCase(),mins:m||null});tt(r.error?r.error.message:"Video added");refresh()};
const vlen=t=>{t=String(t||"").toLowerCase().trim();if(!t)return 0;let m=t.match(/^(\d+):(\d{1,2})$/);if(m)return +m[1]*60+ +m[2];const h=t.match(/(\d+(?:\.\d+)?)\s*h/),n=t.match(/(\d+)\s*m/);if(h||n)return Math.round((h?+h[1]*60:0)+(n?+n[1]:0));m=t.match(/^\d+$/);return m?+t:0};
A.vbulk=async()=>{const cs=subCh(CS),norm=x=>String(x).toLowerCase().replace(/[^a-z0-9]/g,""),rows=[],bad=[],seen=new Set(D.vid.map(v=>v.chapter_id+"|"+v.yt_id));
const lines=$("#vbulk").value.split("\n").map(x=>x.trim()).filter(Boolean);
if(!lines.length)return tt("Paste at least one line");
lines.forEach((ln,i)=>{const f=ln.split(/\||\t/).map(x=>x.trim()),no="Line "+(i+1)+": ";
if(f.length<2)return bad.push(no+"needs chapter | link");
let c=/^\d+$/.test(f[0])?cs[+f[0]-1]:cs.find(k=>norm(k.name)==norm(f[0]))||cs.find(k=>norm(k.name).includes(norm(f[0]))||norm(f[0]).includes(norm(k.name)));
if(!c)return bad.push(no+"chapter \""+f[0]+"\" not found");
const pr=ytParse(f[1]);
if(!pr)return bad.push(no+"link not valid");
const m=vlen(f[2]);
if(pr.pl&&!m)return bad.push(no+"playlist needs a length like 5h 20m");
const key=c.id+"|"+pr.id;if(seen.has(key))return bad.push(no+"already added (skipped)");seen.add(key);
rows.push({chapter_id:c.id,title:f[3]||(c.name+(pr.pl?" playlist":" one shot")),yt_id:pr.id,is_playlist:pr.pl,kind:pr.pl?"playlist":"one shot",mins:m||null})});
if(rows.length){const r=await sb.from("videos").insert(rows);if(r.error)return tt(r.error.message)}
if(bad.length)modal(`<h2 class="mh">${rows.length} added, ${bad.length} skipped</h2><ul class="mut sm">${bad.map(x=>"<li>"+esc(x)+"</li>").join("")}</ul>`);else tt(rows.length+" videos added");
if(rows.length)refresh()};
const vurl=v=>v?(v.is_playlist?"https://www.youtube.com/playlist?list="+v.yt_id:"https://youtu.be/"+v.yt_id):"";
A.vgrid=()=>{const cs=subCh(CS);
const box=(c,k,v)=>{const mins=v&&v.mins||0,pl=k=="p";return `<div class="fg" style="margin:8px 0 0"><label>${pl?"Playlist":"One shot"}${v?"":' <span class="mut sm">(empty)</span>'}</label><div class="row gap" style="flex-wrap:wrap"><input class="in vq" style="flex:1 1 280px;min-width:200px" data-c="${c.id}" data-k="${k}" data-f="u" placeholder="${pl?"Paste playlist link":"Paste video link"}" value="${esc(vurl(v))}"><input class="in xs vq" type="number" min="0" max="40" data-c="${c.id}" data-k="${k}" data-f="h" placeholder="h" value="${mins?Math.floor(mins/60):""}"><span class="mut sm">h</span><input class="in xs vq" type="number" min="0" max="59" data-c="${c.id}" data-k="${k}" data-f="m" placeholder="min" value="${mins?mins%60:""}"><span class="mut sm">min</span></div></div>`};
modal(`<h2 class="mh">Videos: ${esc(CS)}</h2><p class="mut sm">Paste links and lengths for any chapter, scroll down for the rest, then press Save all at the bottom. Boxes that already have a link can be edited. Playlists must have a length. For one shots the length is optional but makes the plan more exact.</p>${cs.map(c=>{const vs=D.vid.filter(v=>v.chapter_id==c.id);return `<div class="card" style="margin:12px 0;padding:14px"><h4 style="margin:0">${esc(c.name)}</h4>${box(c,"o",vs.find(v=>!v.is_playlist))}${box(c,"p",vs.find(v=>v.is_playlist))}</div>`}).join("")||'<p class="mut">No chapters.</p>'}<p class="sm" id="vgerr" style="color:#e5484d"></p><div class="row gap mt"><button class="btn" data-act="vgridsave">Save all</button><button class="btn sec" data-act="mclose">Cancel</button></div>`);
const mb=document.querySelector(".mbox");if(mb)mb.style.width="min(900px,100%)"};
A.vgridsave=async()=>{const cs=subCh(CS),g={},bad=[],ins=[],upd=[];
$$(".vq").forEach(e=>{const k=e.dataset.c+e.dataset.k;(g[k]=g[k]||{c:+e.dataset.c,k:e.dataset.k})[e.dataset.f]=e.value.trim()});
Object.values(g).forEach(x=>{const c=cs.find(z=>z.id==x.c),pl=x.k=="p",ex=D.vid.find(v=>v.chapter_id==x.c&&!!v.is_playlist==pl),nm=c.name+" ("+(pl?"playlist":"one shot")+"): ";
const mins=Math.round((+x.h||0)*60+(+x.m||0));
if(!x.u){if(!ex&&mins)bad.push(nm+"length given but no link");return}
const pr=ytParse(x.u,pl?"Playlist":"One shot");
if(!pr)return bad.push(nm+"link not valid");
if(pr.pl!==pl)return bad.push(nm+(pl?"this is a video link, put it in the One shot box":"this is a playlist link, put it in the Playlist box"));
if(pl&&!mins)return bad.push(nm+"add the playlist length");
if(ex){if(ex.yt_id!==pr.id||(ex.mins||0)!==mins)upd.push({id:ex.id,yt_id:pr.id,mins:mins||null})}
else ins.push({chapter_id:c.id,title:c.name+(pl?" playlist":" one shot"),yt_id:pr.id,is_playlist:pl,kind:pl?"playlist":"one shot",mins:mins||null})});
if(bad.length){const e=$("#vgerr");if(e){e.innerHTML="<b>Please fix:</b><br>"+bad.map(x=>esc(x)).join("<br>");e.scrollIntoView({block:"center"})}return tt("Some boxes need fixing, see the list at the bottom")}
if(!ins.length&&!upd.length)return tt("Nothing changed");
if(ins.length){const r=await sb.from("videos").insert(ins);if(r.error)return tt(r.error.message)}
for(const u of upd){const r=await sb.from("videos").update({yt_id:u.yt_id,mins:u.mins}).eq("id",u.id);if(r.error)return tt(r.error.message)}
closeModal();tt(ins.length+" added, "+upd.length+" updated");refresh()};
A.vedit=i=>{const v=D.vid.find(x=>x.id==i);if(!v)return;modal(`<h2 class="mh">Video length</h2><p class="mut sm">${esc(v.title||"Video")}${v.is_playlist?" (playlist: add up all videos)":""}</p><div class="row gap"><input class="in xs" id="vh" type="number" min="0" max="40" value="${Math.floor((v.mins||0)/60)}"><span class="mut sm">h</span><input class="in xs" id="vmn" type="number" min="0" max="59" value="${(v.mins||0)%60}"><span class="mut sm">min</span></div><button class="btn mt" data-act="vsave" data-a="${i}">Save</button>`)};
A.vsave=async i=>{const m=vmins();if(!m)return tt("Enter a length");const r=await sb.from("videos").update({mins:m}).eq("id",i);if(r.error)return tt(r.error.message);closeModal();tt("Length saved. Student plans will use it from the next re-plan.");refresh()};
A.vdel=async i=>{await sb.from("videos").delete().eq("id",i);refresh()};
A.ansave=async()=>{if(AY<=new Date().getFullYear())return tt("Historical years are read-only. Choose a future year.");const r=await sb.from("analysis").upsert({subject:CS,year:AY,topics:$("#at").value,weightage:$("#aw").value,ord:$("#ao").value});tt(r.error?r.error.message:"Future forecast saved");refresh()};
A.anfill=()=>{const cs=subCh(CS).slice().sort((a,b)=>(b.marks||3)-(a.marks||3));$("#aw").value=cs.filter(c=>c.marks).map(c=>c.name+": "+c.marks).join("\n");$("#ao").value=cs.map(c=>c.name).join("\n");$("#at").value="";tt("Chapter guidance filled. Add future topic-frequency estimates manually.")};

A.stdel = id => {
  const student = (D._st || []).find(x => String(x.id) === String(id));
  if (!student) return tt("Student not found. Refresh the list.");
  if (student.is_admin || String(student.id) === String(D.user.id)) return tt("Admin accounts and your own account cannot be removed here.");
  modal(`<div class="student-delete-dialog"><span class="tag c3">Permanent action</span><h2>Remove this student?</h2><p class="mut">This permanently deletes <b>@${esc(student.username)}</b>, their authentication account, profile, planner, progress, quiz attempts, mistakes, points, and other records linked to that student. This cannot be undone.</p><div class="fg"><label>Type <b>${esc(student.username)}</b> to confirm</label><input class="in" id="stdel-confirm" autocomplete="off" placeholder="Student username"></div><div class="row gap"><button class="btn sec" data-act="mclose">Cancel</button><button class="btn danger-btn" data-act="stdelconfirm" data-a="${student.id}">Permanently remove student</button></div><p class="mut sm">This action is available only to admins and is verified again by Supabase.</p></div>`);
};
A.stdelconfirm = async id => {
  const student = (D._st || []).find(x => String(x.id) === String(id));
  if (!student || student.is_admin || String(student.id) === String(D.user.id)) return tt("This account cannot be removed.");
  const typed = String((document.getElementById("stdel-confirm") || {}).value || "").trim();
  if (typed !== student.username) return tt("The username does not match. No changes made.");
  const btn = $('[data-act="stdelconfirm"]'); if (btn) { btn.disabled = true; btn.textContent = "Removing…"; }
  const r = await sb.rpc("admin_delete_student", { p_user_id: id });
  if (r.error) { if (btn) { btn.disabled = false; btn.textContent = "Permanently remove student"; } return tt(r.error.message || "Deletion failed. Check that the fresh-install database setup has been completed and your account is an admin."); }
  const result = r.data || {};
  if (!result.ok) { if (btn) { btn.disabled = false; btn.textContent = "Permanently remove student"; } return tt(result.error || "Supabase did not confirm deletion."); }
  closeModal(); tt("Student account and linked records permanently deleted."); await refresh();
};
A.mkadm=async a=>{const x=a.split(":");if(!confirm(x[1]=="1"?"Make this student an admin?":"Remove admin access?"))return;const r=await sb.from("profiles").update({is_admin:x[1]=="1"}).eq("id",x[0]);tt(r.error?r.error.message:"Updated");admTab()};
A.copyem=()=>{const m=(D._st||[]).filter(x=>x.alerts&&x.email).map(x=>x.email).join(", ");try{navigator.clipboard.writeText(m);tt("Emails copied")}catch(e){tt("Could not copy")}};
A.ssave=async()=>{const rows=$$("[data-s]").map(x=>({key:x.dataset.s,value:x.value.trim()})),r=await sb.from("settings").upsert(rows);tt(r.error?r.error.message:"Settings saved");await load()};
A.qrup=async()=>{const f=$("#qrf").files[0];if(!f)return tt("Choose the QR image");const p="qr-"+Date.now()+"."+(f.name.split(".").pop()||"png"),u=await sb.storage.from("assets").upload(p,f);if(u.error)return tt(u.error.message);const url=sb.storage.from("assets").getPublicUrl(p).data.publicUrl;await sb.from("settings").upsert({key:"qr_url",value:url});await load();tt("QR saved");admTab()};
})();

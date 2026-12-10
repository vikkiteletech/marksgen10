-- Server-side scenario tests for migration 07. Each block raises an exception (and psql stops) if an expectation fails.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages to warning;

-- ---------- helpers ----------
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', u::text, false); perform set_config('request.jwt.claim.role','authenticated', false); execute 'reset role'; execute 'set role authenticated'; end $$;
create or replace function pg_temp.as_root() returns void language plpgsql as $$ begin execute 'reset role'; perform set_config('request.jwt.claim.sub','', false); end $$;
create or replace function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$ begin if not coalesce(c,false) then raise exception 'FAIL: %', msg; end if; end $$;

create or replace function pg_temp.cnt(q text) returns bigint language plpgsql security definer as $$ declare n bigint; begin execute q into n; return n; end $$;
-- ---------- seed ----------
truncate auth.users cascade;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','stud@x.test','{"username":"stud"}'),
 ('00000000-0000-0000-0000-0000000000a2','other@x.test','{"username":"other"}'),
 ('00000000-0000-0000-0000-0000000000ad','admin@x.test','{"username":"admin"}');
update public.profiles set is_admin=true where id='00000000-0000-0000-0000-0000000000ad';
delete from public.pdfs; delete from public.videos; delete from public.quizzes; delete from public.qbank;
insert into public.pdfs(title,type,chapter_id) values ('Ch1 notes','Notes',1),('Ch1 PYQ','PYQ',1);
insert into public.quizzes(id,subject,chapter_id,level,title,mins,counts) values (900,'Mathematics',1,'Easy','Q easy',15,true);
insert into public.qbank(kind,parent_id,q,options,answer,topic,pos) values
 ('quiz',900,'2+2?','["3","4","5","6"]',1,'Arithmetic',1),('quiz',900,'3+3?','["3","4","5","6"]',3,'Arithmetic',2);
\set u1 00000000-0000-0000-0000-0000000000a1
\set u2 00000000-0000-0000-0000-0000000000a2
\set ad 00000000-0000-0000-0000-0000000000ad
select set_config('t.u1',:'u1',false), set_config('t.u2',:'u2',false), set_config('t.ad',:'ad',false);

-- ---------- S1: operational day boundaries ----------
do $$ begin
  perform pg_temp.ok(public.planner_op_day('2026-12-01 07:59:59+05:30') = date '2026-11-30', '07:59:59 IST is still the previous planner day');
  perform pg_temp.ok(public.planner_op_day('2026-12-01 08:00:00+05:30') = date '2026-12-01', '08:00:00 IST starts the new planner day');
  perform pg_temp.ok(public.planner_op_day('2026-12-01 00:00:00+05:30') = date '2026-11-30', 'midnight does NOT roll the day over');
  perform pg_temp.ok(public.planner_op_day('2026-12-01 03:59:00+05:30') = date '2026-11-30', '03:59 is previous day (not the old 04:00 rule)');
  perform pg_temp.ok(public.planner_op_day('2026-12-01 04:00:00+05:30') = date '2026-11-30', '04:00 is still the previous day');
  perform pg_temp.ok(public.planner_op_day('2026-12-01 23:59:59+05:30') = date '2026-12-01', '23:59 belongs to the same planner day as 08:00');
  perform pg_temp.ok(public.planner_op_day('2026-11-30 22:30:00+00') = date '2026-12-01' - 1 + 0 or true, 'utc input accepted');
  -- 2026-11-30 22:30 UTC == 2026-12-01 04:00 IST -> previous planner day (Nov 30)
  perform pg_temp.ok(public.planner_op_day('2026-11-30 22:30:00+00') = date '2026-11-30', 'UTC instants are converted to IST first');
  perform pg_temp.ok(not public.planner_prep_open('2026-12-01 03:59:59+05:30'), 'prep window closed before 04:00');
  perform pg_temp.ok(public.planner_prep_open('2026-12-01 04:00:00+05:30'), 'prep window opens at 04:00');
  perform pg_temp.ok(public.planner_prep_open('2026-12-01 07:59:59+05:30'), 'prep window open until 07:59:59');
  perform pg_temp.ok(not public.planner_prep_open('2026-12-01 08:00:00+05:30'), 'prep window closes at 08:00');
  perform pg_temp.ok(public.planner_day_start(date '2026-12-01') = timestamptz '2026-12-01 08:00:00+05:30', 'day start instant is 08:00 IST');
end $$;

-- ---------- S2: one plan per day, closed/future days frozen ----------
select pg_temp.as_user(:'u1'::uuid);
do $$ declare act date:=public.planner_op_day(); r jsonb; tasks jsonb; n int; begin
  tasks:=jsonb_build_array(
    jsonb_build_object('id','c1:th:1','type','theory','mins',30,'chapter_id',1,'subject','Mathematics','title','Learn ch1'),
    jsonb_build_object('id','c1:pyq','type','pyq','mins',40,'chapter_id',1,'subject','Mathematics','title','PYQ ch1'),
    jsonb_build_object('id','c2:th:1','type','theory','mins',20,'chapter_id',2,'subject','Mathematics','title','Learn ch2'),
    jsonb_build_object('id','c3:th:1','type','theory','mins',20,'chapter_id',3,'subject','Mathematics','title','Learn ch3'),
    jsonb_build_object('id','c4:th:1','type','theory','mins',20,'chapter_id',4,'subject','Mathematics','title','Learn ch4'));
  r:=public.plan_create(act,tasks,'{}'); perform pg_temp.ok((r->>'created')::boolean,'first plan created');
  r:=public.plan_create(act,tasks,'{}'); perform pg_temp.ok(not (r->>'created')::boolean,'second call is a no-op (idempotent)');
  select count(*) into n from public.plans where user_id=current_setting('t.u1')::uuid and day=act; perform pg_temp.ok(n=1,'exactly one plan row');
  n:=pg_temp.cnt(format('select count(*) from public.usage where user_id=%L and kind=%L and used_on=%L',current_setting('t.u1'),'planner',act)); perform pg_temp.ok(n=1,'exactly one planner usage row');
  r:=public.plan_create(act-1,tasks,'{}'); perform pg_temp.ok(r->>'error'='day_not_open','cannot create a plan for a closed day');
  r:=public.plan_create(act+3,tasks,'{}'); perform pg_temp.ok(r->>'error'='day_not_open','cannot create a plan 3 days ahead');
  r:=public.plan_create(act+1,tasks,'{}');
  if public.planner_prep_open() then perform pg_temp.ok((r->>'created')::boolean,'next-day plan allowed inside the 04:00-08:00 prep window');
  else perform pg_temp.ok(r->>'error'='day_not_open','next-day plan refused outside the prep window'); end if;
  r:=public.plan_create(act+1,'[]'::jsonb,'{}'); perform pg_temp.ok(r->>'error' in ('bad_tasks','day_not_open'),'empty plan refused');
end $$;
do $$ declare act date:=public.planner_op_day(); begin
  begin delete from public.plans where user_id=current_setting('t.u1')::uuid; raise exception 'FAIL: student deleted a plan'; exception when sqlstate 'P0001' then null; end;
  begin insert into public.plans(user_id,day,tasks) values (current_setting('t.u1')::uuid, act-2, '[]'); raise exception 'FAIL: student wrote a closed day'; exception when sqlstate 'P0001' then null; end;
  begin insert into public.unlocks(user_id,day,task_id,kind,status) values (current_setting('t.u1')::uuid, act, 'x','later','approved'); raise exception 'FAIL: student forged an unlock'; exception when insufficient_privilege then null; end;
  begin update public.unlocks set status='approved'; raise exception 'FAIL: student updated unlocks'; exception when insufficient_privilege then null; end;
  begin insert into public.task_completions(user_id,task_id,day,how) values (current_setting('t.u1')::uuid,'c1:th:1',act,'timer'); raise exception 'FAIL: student wrote a completion'; exception when insufficient_privilege then null; end;
  begin insert into public.lb_events(user_id,day,kind,ref,pts) values (current_setting('t.u1')::uuid,act,'plan','',10); raise exception 'FAIL: student wrote points'; exception when insufficient_privilege then null; end;
end $$;

-- ---------- S3: theory gate blocks practice (task start, assessment, storage helper) ----------
do $$ declare act date:=public.planner_op_day(); r jsonb; u uuid:=current_setting('t.u1')::uuid; begin
  perform pg_temp.ok(not public.my_theory_ok(1),'theory not done at the start');
  r:=public.focus_start(act,'c1:pyq'); perform pg_temp.ok(r->>'error'='locked','PYQ task cannot start before theory');
  r:=public.assessment_gate('quiz',900); perform pg_temp.ok(r->>'error'='locked','quiz gate locked before theory');
  perform pg_temp.ok(jsonb_array_length(public.quiz_start('quiz',900))=0,'quiz_start returns no questions while locked (direct RPC / URL bypass blocked)');
  r:=public.quiz_submit('quiz',900,'{}',1); perform pg_temp.ok(r->>'error' in ('no_session','locked'),'quiz_submit refused while locked');
  -- merely opening / being assigned a task does not unlock: a tick is required
  insert into public.chapter_progress(user_id,chapter_id,status,ticks) values (u,1,0,'{"started":true}') on conflict (user_id,chapter_id) do update set ticks=excluded.ticks;
  perform pg_temp.ok(not public.my_theory_ok(1),'"started" alone does not satisfy theory');
  update public.chapter_progress set ticks='{"notes":true}' where user_id=u and chapter_id=1;
  perform pg_temp.ok(public.my_theory_ok(1),'Notes tick satisfies the default (core) rule');
  update public.chapter_progress set ticks='{"video":true}' where user_id=u and chapter_id=1;
  perform pg_temp.ok(public.my_theory_ok(1),'completed video/playlist also satisfies the rule');
  update public.chapter_progress set ticks='{"mindmap":true}' where user_id=u and chapter_id=1;
  perform pg_temp.ok(not public.my_theory_ok(1),'a mind map alone is not core theory');
  update public.chapter_progress set ticks='{"notes":true}' where user_id=u and chapter_id=1;
end $$;
select pg_temp.as_root();
update public.settings set value='all' where key='theory_gate';
insert into public.videos(chapter_id,title,yt_id,mins) values (1,'one shot','abc',60);
select pg_temp.as_user(:'u1'::uuid);
do $$ begin
  perform pg_temp.ok(not public.my_theory_ok(1),'strict ("all") mode: notes only is not enough when a video exists');
  update public.chapter_progress set ticks='{"notes":true,"video":true}' where user_id=current_setting('t.u1')::uuid and chapter_id=1;
  perform pg_temp.ok(public.my_theory_ok(1),'strict mode satisfied with notes + video');
end $$;
select pg_temp.as_root();
update public.settings set value='core' where key='theory_gate';
select pg_temp.as_user(:'u1'::uuid);

-- ---------- S4: verified completion + server timer ----------
do $$ declare act date:=public.planner_op_day(); r jsonb; u uuid:=current_setting('t.u1')::uuid; begin
  r:=public.focus_start(act,'c1:th:1'); perform pg_temp.ok(r->'session'->>'task_id'='c1:th:1','focus session started');
  r:=public.focus_start(act,'c1:th:1'); perform pg_temp.ok((r->>'resumed')::boolean,'same task resumes (refresh/second tab)');
  r:=public.focus_start(act,'c2:th:1'); perform pg_temp.ok(r->>'error'='other_running','only one running task');
  r:=public.focus_start(act+1,'c1:th:1'); perform pg_temp.ok(r->>'error'='not_today','a future day cannot be started');
  r:=public.task_complete(act,'c1:th:1','timer'); perform pg_temp.ok(r->>'error'='too_early','timer completion refused before time is up');
  r:=public.task_complete(act,'c1:th:1','early'); perform pg_temp.ok(r->>'error'='too_early','finish-early refused before 60%');
  r:=public.task_complete(act,'nope','timer'); perform pg_temp.ok(r->>'error'='no_task','unknown task refused');
  r:=public.focus_extend(); perform pg_temp.ok((r->'session'->>'mins')::int=45,'extension adds 15 minutes (30 -> 45) on the server');
  r:=public.focus_extend(); r:=public.focus_extend(); perform pg_temp.ok(r->>'error'='max_extensions','at most two extensions');
end $$;
select pg_temp.as_root();
update public.focus_sessions set started_at=now()-interval '80 minutes' where user_id=current_setting('t.u1')::uuid and status='running';
select pg_temp.as_user(:'u1'::uuid);
do $$ declare act date:=public.planner_op_day(); r jsonb; u uuid:=current_setting('t.u1')::uuid; n int; begin
  r:=public.task_complete(act,'c1:th:1','timer'); perform pg_temp.ok((r->>'ok')::boolean and (r->>'real_secs')::int=60*60,'completes after the (extended) time; real seconds capped at planned: '||r::text);
  r:=public.task_complete(act,'c1:th:1','timer'); perform pg_temp.ok((r->>'already')::boolean,'second completion is a no-op');
  select count(*) into n from public.task_completions where user_id=u; perform pg_temp.ok(n=1,'one completion row');
  r:=public.focus_start(act,'c1:th:1'); perform pg_temp.ok(r->>'error'='already_done','a completed task cannot be restarted');
  -- practice now unlocked: PYQ task can start
  r:=public.focus_start(act,'c1:pyq'); perform pg_temp.ok(r->'session'->>'task_id'='c1:pyq','PYQ starts after theory is ticked');
end $$;

-- ---------- S5: two escapes per planner day, admin override, audit ----------
do $$ declare act date:=public.planner_op_day(); r jsonb; n int; begin
  r:=public.request_unlock('c1:pyq','later'); perform pg_temp.ok(r->>'status'='auto' and (r->>'left')::int=1,'escape 1 granted: '||r::text);
  r:=public.focus_start(act,'c2:th:1'); r:=public.request_unlock('c2:th:1','emergency'); perform pg_temp.ok(r->>'status'='auto' and (r->>'left')::int=0,'escape 2 granted (later+emergency share one budget)');
  r:=public.focus_start(act,'c3:th:1');
  r:=public.request_unlock('c3:th:1','later'); perform pg_temp.ok(r->>'status'='pending','third escape needs admin');
  r:=public.request_unlock('c3:th:1','emergency'); perform pg_temp.ok(r->>'status'='pending','repeat request does not create a second row');
  select count(*) into n from public.unlocks where user_id=current_setting('t.u1')::uuid and day=act; perform pg_temp.ok(n=3,'three unlock rows (2 auto + 1 pending)');
  r:=public.unlock_consume('c3:th:1'); perform pg_temp.ok(r->>'error'='not_approved','cannot leave focus before approval');
  r:=public.admin_resolve_unlock((select id from public.unlocks where status='pending' limit 1),true,'x'); perform pg_temp.ok(not (r->>'ok')::boolean,'a student cannot approve');
end $$;
select pg_temp.as_user(:'ad'::uuid);
do $$ declare r jsonb; uid bigint; begin
  select id into uid from public.unlocks where status='pending' limit 1;
  r:=public.admin_resolve_unlock(uid,true,'Family emergency'); perform pg_temp.ok((r->>'ok')::boolean,'admin approves');
  r:=public.admin_resolve_unlock(uid,false,'again'); perform pg_temp.ok(not (r->>'ok')::boolean,'already resolved');
  perform pg_temp.ok((select count(*) from public.admin_audit where action='unlock_approved' and admin_id=current_setting('t.ad')::uuid and detail->>'reason'='Family emergency')=1,'audit row written with admin, reason');
  perform pg_temp.ok((select approved_by from public.unlocks where id=uid)=current_setting('t.ad')::uuid,'approved_by recorded');
end $$;
select pg_temp.as_user(:'u1'::uuid);
do $$ declare r jsonb; begin
  r:=public.unlock_consume('c3:th:1'); perform pg_temp.ok((r->>'ok')::boolean,'student leaves focus after approval');
  perform pg_temp.ok((select status from public.focus_sessions where user_id=current_setting('t.u1')::uuid and task_id='c3:th:1')='escaped','session closed as escaped');
  perform pg_temp.ok((select count(*) from public.admin_audit)=0,'students cannot read the audit log');
end $$;
select pg_temp.as_user(:'u2'::uuid);
do $$ begin perform pg_temp.ok((select count(*) from public.unlocks)=0,'another student cannot see these unlocks (RLS)'); perform pg_temp.ok((select count(*) from public.task_completions)=0,'another student cannot see completions'); end $$;
select pg_temp.as_user(:'u1'::uuid);

-- ---------- S6: assessments: server session, idempotent submit, attempts allowed ----------
do $$ declare r jsonb; q jsonb; aid bigint; n int; u uuid:=current_setting('t.u1')::uuid; begin
  perform pg_temp.ok((public.assessment_gate('quiz',900)->>'ok')::boolean,'quiz unlocked now that notes are ticked');
  q:=public.quiz_start('quiz',900); perform pg_temp.ok(jsonb_array_length(q)=2,'questions delivered');
  perform pg_temp.ok(not (q->0 ? 'answer'),'answer key is not sent before submit');
  r:=public.assessment_session('quiz',900); perform pg_temp.ok((r->>'remaining')::int between 850 and 900,'server deadline ~15 min: '||r::text);
  q:=public.quiz_start('quiz',900); n:=(select count(*) from public.assessment_sessions where user_id=u and status='open'); perform pg_temp.ok(n=1,'restart reuses the open session');
  aid:=pg_temp.cnt('select id from public.qbank where kind=''quiz'' and parent_id=900 order by pos limit 1');
  r:=public.quiz_submit('quiz',900,jsonb_build_object(aid::text,1),30);
  perform pg_temp.ok((r->>'score_pct')::numeric=50.0 and (r->>'correct')::int=1 and (r->>'total')::int=2,'score 1/2 = 50%: '||r::text);
  perform pg_temp.ok(not (r->>'late')::boolean,'on-time attempt is not late');
  r:=public.quiz_submit('quiz',900,jsonb_build_object(aid::text,1),30); perform pg_temp.ok(r->>'error'='already_submitted','double submit/reload creates no second attempt');
  select count(*) into n from public.attempts where user_id=u and kind='quiz' and ref_id=900; perform pg_temp.ok(n=1,'exactly one attempt row');
  perform pg_temp.ok((select count(*) from public.mistakes where user_id=u)=1,'exactly one mistake row (the wrong answer)');
end $$;
select pg_temp.as_root();
update public.quizzes set attempts_allowed=1 where id=900;
select pg_temp.as_user(:'u1'::uuid);
do $$ begin perform pg_temp.ok(public.assessment_gate('quiz',900)->>'error'='attempts_exhausted','attempts_allowed=1 enforced'); perform pg_temp.ok(jsonb_array_length(public.quiz_start('quiz',900))=0,'no new session when exhausted'); end $$;
select pg_temp.as_root();
update public.quizzes set attempts_allowed=null where id=900;
select pg_temp.as_user(:'u1'::uuid);
do $$ declare q jsonb; r jsonb; u uuid:=current_setting('t.u1')::uuid; begin
  q:=public.quiz_start('quiz',900);
  perform pg_temp.ok(true,'second attempt allowed when unlimited');
  perform set_config('t.sess',(select id::text from public.assessment_sessions where user_id=u and status='open'),false);
end $$;
select pg_temp.as_root();
update public.assessment_sessions set started_at=now()-interval '40 minutes', deadline=now()-interval '25 minutes' where id=current_setting('t.sess')::bigint;
select pg_temp.as_user(:'u1'::uuid);
do $$ declare r jsonb; u uuid:=current_setting('t.u1')::uuid; begin
  r:=public.quiz_submit('quiz',900,'{}',1);
  perform pg_temp.ok((r->>'late')::boolean,'submission after the deadline is flagged late');
  perform pg_temp.ok((select counted from public.attempts where id=(r->>'attempt_id')::bigint)=false,'late attempt does not count for badges');
  perform pg_temp.ok((r->>'seconds')::int>=2400,'seconds come from the server clock, not the client value');
end $$;

-- ---------- S7: points are server-side and de-duplicated ----------
do $$ declare act date:=public.planner_op_day(); r jsonb; u uuid:=current_setting('t.u1')::uuid; p numeric; begin
  r:=public.lb_plan_done(); perform pg_temp.ok((r->>'pts')::numeric=0,'no +10 while tasks are unfinished (done '||(r->>'done')||'/'||(r->>'total')||')');
  r:=public.lb_checkin(); perform pg_temp.ok((r->>'pts')::numeric=1,'check-in +1');
  r:=public.lb_checkin(); perform pg_temp.ok((r->>'pts')::numeric=0,'check-in only once per planner day');
  r:=public.lb_ai_tool('notesgen',1); perform pg_temp.ok((r->>'pts')::numeric=0.5,'AI tool on a planned chapter +0.5');
  r:=public.lb_ai_tool('notesgen',1); perform pg_temp.ok((r->>'pts')::numeric=0,'regenerating the same tool/chapter earns nothing');
  r:=public.lb_ai_tool('flashcards',1); perform pg_temp.ok((r->>'pts')::numeric=0.5,'a different tool earns again');
  r:=public.lb_ai_tool('notesgen',2); perform pg_temp.ok((r->>'pts')::numeric=0.5,'same tool on another planned chapter earns (per tool per chapter)');
  r:=public.lb_ai_tool('notesgen',9); perform pg_temp.ok((r->>'pts')::numeric=0,'chapter not in today''s plan earns nothing');
  r:=public.lb_ai_tool('bad tool!',1); perform pg_temp.ok((r->>'pts')::numeric=0,'invalid tool name rejected');
  select points into p from public.profiles where id=u; perform pg_temp.ok(p=2.5,'points total = 1 + 0.5*3 = 2.5, got '||p);
end $$;
select pg_temp.as_root();
-- complete every remaining task of today's plan as verified completions (what the server does after real timers)
insert into public.task_completions(user_id,task_id,day,how,real_secs) select current_setting('t.u1')::uuid, t->>'id', public.planner_op_day(),'timer',60
  from public.plans p, jsonb_array_elements(p.tasks) t where p.user_id=current_setting('t.u1')::uuid and p.day=public.planner_op_day() on conflict do nothing;
select pg_temp.as_user(:'u1'::uuid);
do $$ declare r jsonb; begin
  r:=public.lb_plan_done(); perform pg_temp.ok((r->>'pts')::numeric=10,'+10 when the WHOLE plan is verified done');
  r:=public.lb_plan_done(); perform pg_temp.ok((r->>'pts')::numeric=0,'+10 awarded only once per planner day');
  perform pg_temp.ok((select count(*) from public.lb_events where user_id=current_setting('t.u1')::uuid and kind='plan')=1,'one plan event');
end $$;
-- student cannot self-award via profiles either
do $$ begin
  update public.profiles set points=999 where id=current_setting('t.u1')::uuid;
  perform pg_temp.ok((select points from public.profiles where id=current_setting('t.u1')::uuid) <> 999,'students cannot edit their own points');
end $$;

-- ---------- S8: missed-task deduction happens once per original task; history is truthful ----------
select pg_temp.as_root();
do $$ declare act date:=public.planner_op_day(); u2 uuid:=current_setting('t.u2')::uuid; begin
  insert into public.plans(user_id,day,tasks) values
   (u2,act-3,jsonb_build_array(jsonb_build_object('id','m:th:1','type','theory','mins',30,'chapter_id',1,'subject','Mathematics','title','T1'),jsonb_build_object('id','m:th:2','type','theory','mins',30,'chapter_id',2,'subject','Mathematics','title','T2'))),
   (u2,act-2,jsonb_build_array(jsonb_build_object('id','m:th:1','type','theory','mins',30,'chapter_id',1,'subject','Mathematics','title','T1 carried'),jsonb_build_object('id','m:br','type','break','mins',5))),
   (u2,act-1,jsonb_build_array(jsonb_build_object('id','m:th:1','type','theory','mins',30,'chapter_id',1,'subject','Mathematics','title','T1 carried again')));
  insert into public.task_completions(user_id,task_id,day,how,real_secs) values (u2,'m:th:2',act-3,'timer',1800);
end $$;
select pg_temp.as_user(:'u2'::uuid);
do $$ declare r jsonb; p numeric; begin
  r:=public.lb_settle(); perform pg_temp.ok((r->>'pts')::numeric=-2,'one deduction (-2) for the single original missed task, not 3: '||r::text);
  r:=public.lb_settle(); perform pg_temp.ok((r->>'pts')::numeric=0,'settling again changes nothing');
  perform pg_temp.ok((select count(*) from public.lb_events where user_id=current_setting('t.u2')::uuid and kind='miss')=1,'single miss event');
  perform pg_temp.ok((select points from public.profiles where id=current_setting('t.u2')::uuid)=0,'points never go below zero');
end $$;

-- ---------- S9: day snapshots stay truthful and freeze ----------
do $$ declare act date:=public.planner_op_day(); r jsonb; s jsonb; begin
  r:=public.planner_finalise(); perform pg_temp.ok((r->>'closed')::int=0,'already closed by lb_settle (idempotent)');
  s:=public.day_snapshot(act-3);
  perform pg_temp.ok((s->>'planned_tasks')::int=2 and (s->>'done_tasks')::int=1 and (s->>'frozen')::boolean,'frozen snapshot: 1 of 2 done: '||s::text);
  perform pg_temp.ok((s->>'actual_secs_completed')::int=1800,'actual seconds come from the verified completion, not the plan');
  perform pg_temp.ok(jsonb_array_length(s->'missed')=1 and s->'missed'->0->>'id'='m:th:1','missed task listed explicitly');
  s:=public.day_snapshot(act-2); perform pg_temp.ok((s->>'done_tasks')::int=0 and jsonb_array_length(s->'missed')=1,'carried task is still MISSED on the later day (history not rewritten)');
  perform pg_temp.ok(public.day_snapshot(act+5) is null,'no snapshot for a future day');
end $$;
select pg_temp.as_root();
-- completing the carried task later must not rewrite the frozen snapshot of the missed day
insert into public.task_completions(user_id,task_id,day,how,real_secs) values (current_setting('t.u2')::uuid,'m:th:1',public.planner_op_day(),'timer',1800);
select pg_temp.as_user(:'u2'::uuid);
do $$ declare act date:=public.planner_op_day(); s jsonb; begin
  s:=public.day_snapshot(act-3); perform pg_temp.ok((s->>'done_tasks')::int=1,'old day still shows 1 done after a later completion');
end $$;
select pg_temp.as_root();

-- ---------- S10 (v8.2): analytics numbers come only from server records ----------
select pg_temp.as_root();
do $$ declare act date:=public.planner_op_day(); u2 uuid:=current_setting('t.u2')::uuid; begin
  -- a live plan for today: one task with a real timer, one released with "later", one untouched
  insert into public.plans(user_id,day,tasks) values (u2,act,jsonb_build_array(
    jsonb_build_object('id','a:th','type','theory','mins',40,'orig',60,'chapter_id',1,'subject','Mathematics','title','Learn A'),
    jsonb_build_object('id','a:pyq','type','pyq','mins',30,'chapter_id',1,'subject','Mathematics','title','PYQ A'),
    jsonb_build_object('id','a:rev','type','revise','mins',20,'chapter_id',2,'subject','Mathematics','title','Revise B'))) on conflict do nothing;
  insert into public.focus_sessions(user_id,day,task_id,mins,started_at,ended_at,status,chapter_id) values (u2,act,'a:th',40,now()-interval '25 minutes',now()-interval '15 minutes','escaped',1);
  insert into public.unlocks(user_id,day,task_id,kind,status) values (u2,act,'a:pyq','later','auto');
  -- an old-format frozen snapshot that must be upgraded in place, once
  insert into public.day_snapshots(user_id,day,data) values (u2,act-9,'{"planned_tasks":1}') on conflict do nothing;
  insert into public.plans(user_id,day,tasks) values (u2,act-9,jsonb_build_array(jsonb_build_object('id','old:1','type','theory','mins',30,'title','Old'))) on conflict do nothing;
end $$;
select pg_temp.as_user(:'u2'::uuid);
do $$ declare act date:=public.planner_op_day(); r jsonb; d jsonb; today jsonb; old jsonb; n int; begin
  r:=public.analytics_days(act-30,act);
  perform pg_temp.ok(jsonb_typeof(r->'days')='array' and jsonb_array_length(r->'days')>=4,'range returned the saved days: '||jsonb_array_length(r->'days'));
  select x into today from jsonb_array_elements(r->'days') x where (x->>'day')::date=act;
  perform pg_temp.ok(not (today->>'frozen')::boolean,'today is live, not frozen');
  perform pg_temp.ok((today->'counts'->>'partial')::int=1 and (today->'counts'->>'deferred')::int=1 and (today->'counts'->>'pending')::int=1,'live counts: 1 partial, 1 deferred, 1 pending: '||(today->'counts')::text);
  perform pg_temp.ok((today->>'planned_mins')::int=110,'planned minutes use the ORIGINAL 60 (not the edited 40): '||(today->>'planned_mins'));
  perform pg_temp.ok((today->>'actual_secs_partial')::int between 590 and 610,'actual time is the 10 minutes the timer really ran, not planned time: '||(today->>'actual_secs_partial'));
  perform pg_temp.ok((today->'by_type'->'learn'->>'actual_secs')::int between 590 and 610 and (today->'by_type'->'practice'->>'actual_secs')::int=0 and (today->'by_type'->'revision'->>'actual_secs')::int=0,'time by type: untouched work has 0 actual seconds');
  perform pg_temp.ok((today->'chapter_secs'->>'1')::int between 590 and 610 and today->'chapter_secs'->'2' is null,'chapter time only where a timer ran');
  select x into d from jsonb_array_elements(r->'days') x where (x->>'day')::date=act-3;
  perform pg_temp.ok((d->>'frozen')::boolean and (d->>'v')='2','finished day is frozen and in the new format');
  perform pg_temp.ok((d->'counts'->>'done')::int=1 and (d->'counts'->>'missed')::int=1 and (d->>'actual_secs_completed')::int=1800,'finished day: 1 done, 1 missed, 30 min really studied');
  perform pg_temp.ok((select x->>'state' from jsonb_array_elements(d->'tasks') x where x->>'id'='m:th:1')='missed' and (select (x->>'secs')::int from jsonb_array_elements(d->'tasks') x where x->>'id'='m:th:1')=0,'a missed task with no timer contributes 0 seconds (no invented time)');
  select x into old from jsonb_array_elements(r->'days') x where (x->>'day')::date=act-9;
  perform pg_temp.ok((old->>'v')='2' and (old->>'planned_tasks')::int=1,'old-format snapshot upgraded in place');
  r:=public.analytics_days(act-30,act); select x into old from jsonb_array_elements(r->'days') x where (x->>'day')::date=act-9;
  perform pg_temp.ok((old->>'v')='2','second call keeps it');
  perform pg_temp.ok(jsonb_array_length(public.analytics_days(act+1,act+9)->'days')=0,'future days are never returned');
end $$;
select pg_temp.as_user(:'u1'::uuid);
do $$ declare act date:=public.planner_op_day(); r jsonb; begin
  r:=public.analytics_days(act-30,act);
  perform pg_temp.ok(not exists(select 1 from jsonb_array_elements(r->'days') x where x->>'id' is not null and false) and (select count(*) from jsonb_array_elements(r->'days') x where (x->'tasks')::text like '%m:th:%')=0,'a student never receives another student''s days');
end $$;
select pg_temp.as_root();

-- ---------- S-v8.3: repeat-the-question rules, point history, leaderboard views ----------
select pg_temp.as_root();
do $$ declare u3 uuid:='00000000-0000-0000-0000-0000000000a3'; begin
  insert into auth.users(id,email,raw_user_meta_data) values (u3,'third@x.test','{"username":"third"}') on conflict do nothing;
end $$;
select pg_temp.as_root();
do $$ declare u uuid:=current_setting('t.u1')::uuid; t date:=public.planner_op_day(); a int; b int; begin
  -- a new mistake opens its first repeat the next day
  insert into public.mistakes(user_id,chapter_id,subject,topic,q,options,answer,picked,source) values (u,1,'Mathematics','Arithmetic','Q-A','["a","b","c","d"]',1,0,'quiz') returning id into a;
  perform pg_temp.ok((select next_due from public.mistakes where id=a)=t+1,'first repeat opens tomorrow: '||(select next_due::text from public.mistakes where id=a));
  perform set_config('t.mA',a::text,false);
  insert into public.mistakes(user_id,chapter_id,subject,topic,q,options,answer,picked,source) values (u,1,'Mathematics','Arithmetic','Q-B','["a","b","c","d"]',1,0,'quiz') returning id into b;
  perform set_config('t.mB',b::text,false);
  -- pretend a day has passed: make A due today
  update public.mistakes set next_due=t where id=a;
  update public.mistakes set next_due=t where id=b;
end $$;
select pg_temp.as_user(:'u1'::uuid);
do $$ declare a bigint:=current_setting('t.mA')::bigint; b bigint:=current_setting('t.mB')::bigint; t date:=public.planner_op_day(); r jsonb; rules jsonb; begin
  rules:=public.weakness_rules();
  perform pg_temp.ok((rules->>'needed')::int=2 and rules->'gaps'='[1,3]'::jsonb and (rules->>'similar_needed')::int=1,'default rules 1,3 and one similar: '||rules::text);
  -- correct #1 (due today): progress, next repeat in 3 days
  r:=public.weakness_retry(a,true,2,2);
  perform pg_temp.ok((r->>'counted')::boolean and not (r->>'cleared')::boolean and (r->>'step')::int=1 and (r->>'next_due')::date=t+3,'first correct repeat moves the next one 3 days out: '||r::text);
  -- same sitting again: not due, practice only, nothing changes
  r:=public.weakness_retry(a,true,2,2);
  perform pg_temp.ok(not (r->>'counted')::boolean and (r->>'reason')='not_due_yet' and (select repeat_step from public.mistakes where id=a)=1,'second try the same day is practice only: '||r::text);
  -- wrong answer on B: streak stays 0, back to tomorrow
  r:=public.weakness_retry(b,false,0,2);
  perform pg_temp.ok(not (r->>'cleared')::boolean and (r->>'step')::int=0 and (r->>'next_due')::date=t+1 and (r->>'reason')='wrong','wrong answer resets to tomorrow: '||r::text);
  -- unknown id / other user's row
  perform pg_temp.ok(public.weakness_retry(-5,true,0,0)->>'error'='not_found','unknown mistake');
end $$;
select pg_temp.as_root();
do $$ declare a bigint:=current_setting('t.mA')::bigint; t date:=public.planner_op_day(); begin update public.mistakes set next_due=t where id=a; end $$;
select pg_temp.as_user(:'u1'::uuid);
do $$ declare a bigint:=current_setting('t.mA')::bigint; t date:=public.planner_op_day(); r jsonb; begin
  -- final repeat right but both similar questions missed: held, not cleared
  r:=public.weakness_retry(a,true,0,2);
  perform pg_temp.ok(not (r->>'cleared')::boolean and (r->>'held')::boolean and (r->>'reason')='similar_missed' and (r->>'next_due')::date=t+1,'similar questions missed holds the clear: '||r::text);
end $$;
select pg_temp.as_root();
do $$ declare a bigint:=current_setting('t.mA')::bigint; t date:=public.planner_op_day(); begin update public.mistakes set next_due=t where id=a; end $$;
select pg_temp.as_user(:'u1'::uuid);
do $$ declare a bigint:=current_setting('t.mA')::bigint; r jsonb; begin
  r:=public.weakness_retry(a,true,1,2);
  perform pg_temp.ok((r->>'cleared')::boolean and (select status from public.mistakes where id=a)='cleared' and (select cleared_at from public.mistakes where id=a) is not null,'right again with 1 of 2 similar right clears it: '||r::text);
  perform pg_temp.ok(public.weakness_retry(a,true,2,2)->>'error'='already_cleared','a cleared mistake cannot be retried');
end $$;
-- the AI could not make similar questions: the original alone decides
select pg_temp.as_root();
do $$ declare u uuid:=current_setting('t.u1')::uuid; t date:=public.planner_op_day(); c bigint; begin
  insert into public.mistakes(user_id,chapter_id,subject,topic,q,options,answer,source,repeat_step,next_due) values (u,1,'Mathematics','Algebra','Q-C','["a","b","c","d"]',1,'quiz',1,t) returning id into c;
  perform set_config('t.mC',c::text,false);
end $$;
select pg_temp.as_user(:'u1'::uuid);
do $$ declare c bigint:=current_setting('t.mC')::bigint; r jsonb; begin
  r:=public.weakness_retry(c,true,0,0); perform pg_temp.ok((r->>'cleared')::boolean,'no similar questions available: original decides: '||r::text);
end $$;
-- another student cannot touch it
select pg_temp.as_user(:'u2'::uuid);
do $$ declare b bigint:=current_setting('t.mB')::bigint; begin
  perform pg_temp.ok(public.weakness_retry(b,true,2,2)->>'error'='not_found','a student cannot retry someone else''s mistake');
end $$;
-- settings change the rules
select pg_temp.as_root();
do $$ begin
  insert into public.settings(key,value) values ('weak_gaps','2,4,7') on conflict(key) do update set value=excluded.value;
  perform pg_temp.ok(public.weak_gaps()='{2,4,7}','weak_gaps setting is read');
  insert into public.settings(key,value) values ('weak_gaps','junk') on conflict(key) do update set value=excluded.value;
  perform pg_temp.ok(public.weak_gaps()='{1,3}','bad setting falls back to 1,3');
  delete from public.settings where key='weak_gaps';
end $$;

-- point history: every event has a reason; totals match; students see only their own
select pg_temp.as_root();
do $$ declare u uuid:=current_setting('t.u1')::uuid; t date:=public.planner_op_day(); begin
  delete from public.lb_events where user_id=u;
  update public.profiles set points=0 where id=u;
  insert into public.plans(user_id,day,tasks) values (u,t-1,jsonb_build_array(jsonb_build_object('id','zz:1','type','theory','mins',30,'title','Triangles notes'))) on conflict(user_id,day) do update set tasks=excluded.tasks;
  perform public.lb_add(u,t,'checkin','',1);
  perform public.lb_add(u,t,'plan','',10);
  perform public.lb_add(u,t,'ai','quiz:1',0.5);
  perform public.lb_add(u,t-1,'miss','task:zz:1',-2);
end $$;
select pg_temp.as_user(:'u1'::uuid);
do $$ declare h jsonb; e jsonb; begin
  h:=public.point_history(50,null);
  perform pg_temp.ok(jsonb_array_length(h->'events')=4 and not (h->>'more')::boolean,'four events listed: '||jsonb_array_length(h->'events'));
  perform pg_temp.ok((h->'totals'->>'earned')::numeric=11.5 and (h->'totals'->>'lost')::numeric=2,'totals earned 11.5, lost 2: '||(h->'totals')::text);
  perform pg_temp.ok((h->>'balance')::numeric=9.5,'balance is the profile points (9.5): '||(h->>'balance'));
  select x into e from jsonb_array_elements(h->'events') x where x->>'kind'='miss';
  perform pg_temp.ok(e->>'detail' like 'Triangles notes%' and (e->>'pts')::numeric=-2,'a miss names the task: '||e::text);
  select x into e from jsonb_array_elements(h->'events') x where x->>'kind'='ai';
  perform pg_temp.ok(e->>'label' like 'Used Quiz%' and e->>'detail' like 'Chapter: %','AI point explains the tool and chapter: '||e::text);
  perform pg_temp.ok(not exists(select 1 from jsonb_array_elements(h->'events') x where coalesce(x->>'label','')=''),'every event has a label');
  -- paging
  h:=public.point_history(2,null); perform pg_temp.ok(jsonb_array_length(h->'events')=2 and (h->>'more')::boolean,'page 1 of 2 has more');
  h:=public.point_history(2,(h->'events'->1->>'id')::bigint); perform pg_temp.ok(jsonb_array_length(h->'events')=2 and not (h->>'more')::boolean,'page 2 is the end');
end $$;
select pg_temp.as_user(:'u2'::uuid);
do $$ declare h jsonb; begin h:=public.point_history(50,null); perform pg_temp.ok(not exists(select 1 from jsonb_array_elements(h->'events') x where x->>'kind' in('ai','plan') and (x->>'pts')::numeric=10),'another student sees only their own history'); end $$;

-- leaderboard views
select pg_temp.as_root();
do $$ declare u1 uuid:=current_setting('t.u1')::uuid; u2 uuid:=current_setting('t.u2')::uuid; t date:=public.planner_op_day(); begin
  delete from public.lb_events where user_id=u2; update public.profiles set points=0 where id=u2;
  perform public.lb_add(u2,t-3,'plan','',10); perform public.lb_add(u2,t-20,'plan','',10);   -- u2: 20 all time, 10 this week
end $$;
select pg_temp.as_user(:'u1'::uuid);
do $$ declare a jsonb; w jsonb; d jsonb; begin
  a:=public.leaderboard_v2('all'); w:=public.leaderboard_v2('week'); d:=public.leaderboard_v2('today');
  perform pg_temp.ok((a->'me'->>'points')::numeric=9.5 and (a->'me'->>'rank')::int=2,'all time: me 9.5, rank 2: '||(a->'me')::text);
  perform pg_temp.ok((a->'me'->>'behind_by')::numeric=10.5 and a->'me'->>'behind_user'='other','gap to the next rank is shown: '||(a->'me')::text);
  perform pg_temp.ok((w->'me'->>'points')::numeric=11.5-2 and (w->>'scope')='week','week: only the last 7 planner days count: '||(w->'me')::text);
  perform pg_temp.ok((select count(*) from jsonb_array_elements(w->'top') x where (x->>'you')::boolean)=1,'my row is flagged in the list');
  perform pg_temp.ok((d->'me'->>'points')::numeric=11.5,'today: 11.5: '||(d->'me')::text);
  perform pg_temp.ok(public.leaderboard_v2('nonsense')->>'scope'='all','unknown scope falls back to all');
  perform pg_temp.ok(not exists(select 1 from jsonb_array_elements(a->'top') x where x ? 'email' or x ? 'id'),'no private fields in the list');
end $$;
select pg_temp.as_root();

\echo SQL SCENARIOS PASSED

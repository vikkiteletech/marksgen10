-- 12: Quizzes and mocks never need theory to be finished.
-- Theory completion still drives the planner (task order, badges, PYQ/Sample paper files), but a student can open,
-- attempt and submit any quiz or mock at any time, and the attempt is analysed like any other.
-- Run once in the Supabase SQL editor. Safe to re-run.

create or replace function public.assessment_gate(p_kind text,p_id bigint) returns jsonb
language plpgsql stable security definer set search_path=public
as $$
declare u uuid:=auth.uid(); cid bigint; allowed int; used int; ttl text;
begin
  if u is null then return jsonb_build_object('ok',false,'error','login'); end if;
  if p_kind='quiz' then select chapter_id,attempts_allowed,title into cid,allowed,ttl from public.quizzes where id=p_id;
  elsif p_kind='mock' then select chapter_id,attempts_allowed,title into cid,allowed,ttl from public.mocks where id=p_id;
  else return jsonb_build_object('ok',false,'error','kind'); end if;
  if ttl is null then return jsonb_build_object('ok',false,'error','missing'); end if;
  select count(*) into used from public.attempts where user_id=u and kind=p_kind and ref_id=p_id;
  if allowed is not null and used>=allowed then return jsonb_build_object('ok',false,'error','attempts_exhausted','used',used,'allowed',allowed); end if;
  return jsonb_build_object('ok',true,'used',used,'allowed',allowed);
end $$;
grant execute on function public.assessment_gate(text,bigint) to authenticated;

create or replace function public.focus_start(p_day date, p_task text) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); act date:=public.planner_op_day(); t jsonb; s public.focus_sessions; m int; ty text; cid bigint;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if p_day is distinct from act then return jsonb_build_object('error','not_today'); end if;     -- future/past days are read-only
  perform pg_advisory_xact_lock(hashtextextended('focus:'||u::text,0));
  t := public._plan_task(u,p_day,p_task);
  if t is null then return jsonb_build_object('error','no_task'); end if;
  if exists(select 1 from public.task_completions where user_id=u and task_id=p_task) then return jsonb_build_object('error','already_done'); end if;
  select * into s from public.focus_sessions where user_id=u and status='running';
  if s.id is not null then
    if s.task_id=p_task and s.day=p_day then return jsonb_build_object('server_now',now(),'session',to_jsonb(s),'resumed',true); end if;
    return jsonb_build_object('error','other_running','session',to_jsonb(s));
  end if;
  ty := coalesce(t->>'type',t->>'kind',''); cid := nullif(t->>'chapter_id','')::bigint;
  if ty in ('pyq','sample') and cid is not null and not public.chapter_theory_ok(u,cid) then
    return jsonb_build_object('error','locked','reason','theory_incomplete');
  end if;
  if coalesce(t->>'dropped','')='true' then return jsonb_build_object('error','dropped'); end if;
  m := greatest(1, least(600, coalesce(nullif(t->>'mins','')::numeric,30)::int));
  insert into public.focus_sessions(user_id,day,task_id,title,task_type,chapter_id,subject,res,mins)
  values(u,p_day,p_task,left(coalesce(t->>'title',''),160),ty,cid,t->>'subject',case when jsonb_typeof(t->'res')='object' then t->'res' else '{}'::jsonb end,m)
  returning * into s;
  return jsonb_build_object('server_now',now(),'session',to_jsonb(s));
end $$;

create or replace function public.task_complete(p_day date, p_task text, p_how text, p_attempt bigint default null) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); act date:=public.planner_op_day(); t jsonb; s public.focus_sessions; el int; need int; a public.attempts;
        ty text; cid bigint; secs int; n int;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if p_how not in ('timer','early','ext','attempt') then return jsonb_build_object('error','how'); end if;
  if p_day is distinct from act then return jsonb_build_object('error','not_today'); end if;
  perform pg_advisory_xact_lock(hashtextextended('tc:'||u::text||p_task,0));
  t := public._plan_task(u,p_day,p_task);
  if t is null then return jsonb_build_object('error','no_task'); end if;
  if exists(select 1 from public.task_completions where user_id=u and task_id=p_task) then return jsonb_build_object('ok',true,'already',true); end if;
  ty := coalesce(t->>'type',t->>'kind',''); cid := nullif(t->>'chapter_id','')::bigint;
  if ty in ('pyq','sample') and cid is not null and not public.chapter_theory_ok(u,cid) then
    return jsonb_build_object('error','locked','reason','theory_incomplete');
  end if;
  if p_how='attempt' then
    select * into a from public.attempts where id=p_attempt and user_id=u;
    if a.id is null or a.created_at < public.planner_day_start(p_day) then return jsonb_build_object('error','attempt'); end if;
    if (t->'res'->>'quiz_id') is not null and not (a.kind='quiz' and a.ref_id=(t->'res'->>'quiz_id')::bigint) then return jsonb_build_object('error','attempt_mismatch'); end if;
    if (t->'res'->>'mock_id') is not null and not (a.kind='mock' and a.ref_id=(t->'res'->>'mock_id')::bigint) then return jsonb_build_object('error','attempt_mismatch'); end if;
    if ty not in ('quiz','mock') then return jsonb_build_object('error','attempt_type'); end if;
    secs := greatest(0, coalesce(a.seconds,0));
  else
    select * into s from public.focus_sessions where user_id=u and task_id=p_task and day=p_day and status='running';
    if s.id is null then return jsonb_build_object('error','no_session'); end if;
    el := greatest(0, extract(epoch from (now()-s.started_at))::int);
    need := case when p_how='early' then greatest(least(s.mins,10), round(s.mins*0.6)::int)*60 else s.mins*60 end;
    if el + 3 < need then return jsonb_build_object('error','too_early','elapsed',el,'needed',need); end if;
    secs := least(el, s.mins*60);
    update public.focus_sessions set status='done', ended_at=now() where id=s.id;
    if p_how='timer' and s.ext>0 then p_how:='ext'; end if;
  end if;
  insert into public.task_completions(user_id,task_id,day,how,real_secs,planned_mins,chapter_id,subject,attempt_id)
  values(u,p_task,p_day,p_how,secs,nullif(t->>'mins','')::numeric::int,cid,t->>'subject',p_attempt) on conflict do nothing;
  get diagnostics n=row_count;
  return jsonb_build_object('ok',true,'already',n=0,'real_secs',secs,'how',p_how);
end $$;

-- ConceptHub v8.1 — operational day (08:00 IST), server-side focus timer and escapes,
-- verified task completion, one-plan-per-day guard, leaderboard hardening, assessment sessions.
--
-- RUN ONCE in Supabase > SQL Editor on your EXISTING project, AFTER 01..07 (07_planner_8am_next_day.sql).
-- It supersedes the planner_active_day() of file 07 (which depended on yesterday having a plan); planner_quota()/use_planner() from 07 stay
-- installed but the app now uses plan_create(), which records the daily use atomically.
-- It is idempotent (safe to run twice) and additive: no table is dropped, no row is deleted.
-- DO NOT re-run 01_fresh_install.sql on an existing database.
--
-- OPERATIONAL-DAY KEY (the single formula used by SQL and JavaScript):
--     planner_day(ts) = ( (ts AT TIME ZONE 'Asia/Kolkata') - INTERVAL '8 hours' )::date
--   i.e. 08:00:00.000 IST is the first instant of a new planner day; 07:59:59.999 still belongs to the previous one.
--   From 04:00 to 07:59:59 IST (the "prep window") the NEXT day's plan may be created in advance.
--
-- ROLLBACK NOTES: functions are replaced with CREATE OR REPLACE; to roll back, re-run the function bodies from
-- 04_ai_cache_and_planner_day.sql / 06_written_answers_and_import.sql / 07_planner_8am_next_day.sql. New tables can simply stay unused.

begin;

/* ------------------------------------------------------------------ 1. day helpers */
create or replace function public.planner_op_day(p_ts timestamptz default now()) returns date
language sql stable
as $$ select (((p_ts at time zone 'Asia/Kolkata') - interval '8 hours'))::date $$;

create or replace function public.planner_day_start(p_day date) returns timestamptz
language sql immutable
as $$ select ((p_day::timestamp + interval '8 hours') at time zone 'Asia/Kolkata') $$;

create or replace function public.planner_prep_open(p_ts timestamptz default now()) returns boolean
language sql stable
as $$ select (p_ts at time zone 'Asia/Kolkata')::time >= time '04:00' and (p_ts at time zone 'Asia/Kolkata')::time < time '08:00' $$;

-- Keeps the old name so quota(), use_feature(), lb_* and request_unlock() from migration 04 keep working.
create or replace function public.planner_active_day() returns date
language sql stable security definer set search_path=public
as $$ select public.planner_op_day(now()) $$;

create or replace function public.planner_clock() returns jsonb
language sql stable security definer set search_path=public
as $$ select jsonb_build_object(
  'now', now(),
  'active_day', public.planner_op_day(now()),
  'next_day', public.planner_op_day(now()) + 1,
  'prep_open', public.planner_prep_open(now()),
  'rollover_at', public.planner_day_start(public.planner_op_day(now()) + 1),
  'prep_opens_at', public.planner_day_start(public.planner_op_day(now()) + 1) - interval '4 hours') $$;

grant execute on function public.planner_op_day(timestamptz), public.planner_day_start(date), public.planner_prep_open(timestamptz),
  public.planner_active_day(), public.planner_clock() to authenticated;

/* ------------------------------------------------------------------ 2. audit log */
create table if not exists public.admin_audit (
  id bigserial primary key,
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_user uuid references public.profiles(id) on delete set null,
  ref text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_created_idx on public.admin_audit(created_at desc);
alter table public.admin_audit enable row level security;
drop policy if exists admin_audit_read on public.admin_audit;
create policy admin_audit_read on public.admin_audit for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.admin_audit from authenticated, anon;
grant select on public.admin_audit to authenticated;

/* ------------------------------------------------------------------ 3. theory gate (practice and tests need theory) */
insert into public.settings(key,value) values ('theory_gate','core') on conflict(key) do nothing;
-- 'core' (default): Notes OR video (one-shot/playlist) ticked is enough; with no notes/video uploaded the
--                   student must tick "I studied this chapter" (theory_external_done).
-- 'all'           : every uploaded theory resource (notes, video, mind map) must be ticked.

create or replace function public.chapter_theory_ok(p_user uuid, p_chapter bigint) returns boolean
language plpgsql stable security definer set search_path=public
as $$
declare tk jsonb; mode text; has_notes boolean; has_video boolean; has_mm boolean; ext boolean;
begin
  if p_chapter is null then return true; end if;                       -- subject-level assessment: no single chapter gate
  select ticks into tk from public.chapter_progress where user_id=p_user and chapter_id=p_chapter;
  tk := coalesce(tk,'{}'::jsonb);
  mode := coalesce(nullif(public.get_setting('theory_gate','core'),''),'core');
  ext := coalesce(tk->>'theory_external_done','')='true';
  has_notes := exists(select 1 from public.pdfs where chapter_id=p_chapter and type in('Notes','Handwritten') and not hidden);
  has_video := exists(select 1 from public.videos where chapter_id=p_chapter);
  has_mm    := exists(select 1 from public.pdfs where chapter_id=p_chapter and type='Mind map' and not hidden);
  if mode='all' then
    if not (has_notes or has_video or has_mm) then return ext; end if;
    return (not has_notes or coalesce(tk->>'notes','')='true')
       and (not has_video or coalesce(tk->>'video','')='true')
       and (not has_mm or coalesce(tk->>'mindmap','')='true');
  end if;
  if not (has_notes or has_video) then return ext; end if;
  return coalesce(tk->>'notes','')='true' or coalesce(tk->>'video','')='true' or ext;
end $$;
revoke all on function public.chapter_theory_ok(uuid,bigint) from public, anon;
grant execute on function public.chapter_theory_ok(uuid,bigint) to authenticated;

create or replace function public.my_theory_ok(p_chapter bigint) returns boolean
language sql stable security definer set search_path=public
as $$ select auth.uid() is not null and public.chapter_theory_ok(auth.uid(), p_chapter) $$;
grant execute on function public.my_theory_ok(bigint) to authenticated;

/* Practice PDFs (PYQ / Sample papers) of a chapter cannot be opened before theory is done; students call
   this to learn why a file is locked. The storage policy below enforces it for the file itself. */
drop policy if exists ch_pdf_storage_read on storage.objects;
create policy ch_pdf_storage_read on storage.objects for select to authenticated using(
  bucket_id='pdfs' and exists(
    select 1 from public.pdfs p where p.file_path=name and (not p.hidden or public.is_admin())
    and (coalesce(p.price,0)=0 or public.is_admin() or exists(select 1 from public.payments pay where pay.user_id=auth.uid() and pay.pdf_id=p.id and pay.status='approved'))
    and (public.is_admin() or p.chapter_id is null or p.type not in ('PYQ','Sample papers') or public.chapter_theory_ok(auth.uid(), p.chapter_id))
  )
);

/* ------------------------------------------------------------------ 4. verified task completion + focus sessions */
create table if not exists public.task_completions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id text not null check (length(task_id) between 1 and 120),
  day date not null,                       -- planner day on which the task was completed
  how text not null check (how in ('timer','early','ext','attempt')),
  real_secs int not null default 0 check (real_secs >= 0),
  planned_mins int,
  chapter_id bigint,
  subject text,
  attempt_id bigint,
  created_at timestamptz not null default now(),
  primary key (user_id, task_id)
);
create index if not exists task_completions_user_day_idx on public.task_completions(user_id, day);
alter table public.task_completions enable row level security;
drop policy if exists tc_read on public.task_completions;
create policy tc_read on public.task_completions for select to authenticated using (user_id=auth.uid() or public.is_admin());
revoke insert, update, delete on public.task_completions from authenticated, anon;
grant select on public.task_completions to authenticated;

create table if not exists public.focus_sessions (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  task_id text not null,
  title text,
  task_type text,
  chapter_id bigint,
  subject text,
  res jsonb not null default '{}'::jsonb,
  mins int not null check (mins between 1 and 600),
  ext int not null default 0 check (ext between 0 and 2),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  status text not null default 'running' check (status in ('running','done','escaped','closed'))
);
create unique index if not exists focus_one_running_uidx on public.focus_sessions(user_id) where status='running';
create index if not exists focus_user_day_idx on public.focus_sessions(user_id, day);
alter table public.focus_sessions enable row level security;
drop policy if exists focus_read on public.focus_sessions;
create policy focus_read on public.focus_sessions for select to authenticated using (user_id=auth.uid() or public.is_admin());
revoke insert, update, delete on public.focus_sessions from authenticated, anon;
grant select on public.focus_sessions to authenticated;

create or replace function public._plan_task(p_user uuid, p_day date, p_task text) returns jsonb
language sql stable security definer set search_path=public
as $$ select t from public.plans p cross join lateral jsonb_array_elements(p.tasks) t
        where p.user_id=p_user and p.day=p_day and t->>'id'=p_task limit 1 $$;
revoke all on function public._plan_task(uuid,date,text) from public, anon, authenticated;

create or replace function public.focus_state() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); act date:=public.planner_op_day(); s public.focus_sessions;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  -- a session left over from a finished planner day is closed (its real elapsed time is kept for the snapshot)
  update public.focus_sessions set status='closed', ended_at=least(now(), public.planner_day_start(day+1))
   where user_id=u and status='running' and day<act;
  select * into s from public.focus_sessions where user_id=u and status='running';
  return jsonb_build_object('server_now', now(), 'session', case when s.id is null then null else to_jsonb(s) end,
    'escapes_used', (select count(*) from public.unlocks where user_id=u and day=act and status='auto'),
    'escapes_limit', 2);
end $$;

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
  if ty in ('pyq','sample','quiz','mock') and cid is not null and not public.chapter_theory_ok(u,cid) then
    return jsonb_build_object('error','locked','reason','theory_incomplete');
  end if;
  if coalesce(t->>'dropped','')='true' then return jsonb_build_object('error','dropped'); end if;
  m := greatest(1, least(600, coalesce(nullif(t->>'mins','')::numeric,30)::int));
  insert into public.focus_sessions(user_id,day,task_id,title,task_type,chapter_id,subject,res,mins)
  values(u,p_day,p_task,left(coalesce(t->>'title',''),160),ty,cid,t->>'subject',case when jsonb_typeof(t->'res')='object' then t->'res' else '{}'::jsonb end,m)
  returning * into s;
  return jsonb_build_object('server_now',now(),'session',to_jsonb(s));
end $$;

create or replace function public.focus_extend() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); s public.focus_sessions;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select * into s from public.focus_sessions where user_id=u and status='running' for update;
  if s.id is null then return jsonb_build_object('error','no_session'); end if;
  if s.ext>=2 then return jsonb_build_object('error','max_extensions','session',to_jsonb(s)); end if;
  update public.focus_sessions set ext=ext+1, mins=least(600,mins+15) where id=s.id returning * into s;
  return jsonb_build_object('server_now',now(),'session',to_jsonb(s));
end $$;

/* The ONLY way a task becomes "done" for points, snapshots and deductions. Timing comes from the server clock. */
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
  if ty in ('pyq','sample','quiz','mock') and cid is not null and not public.chapter_theory_ok(u,cid) then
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

/* ------------------------------------------------------------------ 5. escapes: 2 per planner day, server counted */
alter table public.unlocks add column if not exists approved_by uuid references public.profiles(id) on delete set null;
alter table public.unlocks add column if not exists resolved_at timestamptz;
alter table public.unlocks add column if not exists reason text;
-- Older versions could record the same task twice on one day. Keep the first row, mark extra rows 'superseded'
-- (they stop counting as escapes) so the uniqueness rule below can be created on existing data.
update public.unlocks u set status='superseded'
 where u.status in ('auto','pending','approved')
   and exists(select 1 from public.unlocks o where o.user_id=u.user_id and o.day=u.day and o.task_id=u.task_id and o.status in ('auto','pending','approved') and o.id<u.id);
create unique index if not exists unlocks_one_per_task_uidx on public.unlocks(user_id, day, task_id) where status in ('auto','pending','approved');

drop policy if exists unlocks_insert on public.unlocks;
drop policy if exists unlocks_admin_update on public.unlocks;
revoke insert, update, delete on public.unlocks from authenticated, anon;
grant select on public.unlocks to authenticated;

create or replace function public.request_unlock(p_task text,p_kind text) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_op_day(); n int; cur text; s public.focus_sessions;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if p_kind not in('later','emergency') then return jsonb_build_object('error','kind'); end if;
  perform pg_advisory_xact_lock(hashtextextended('esc:'||u::text||t::text,0));        -- serialises devices/tabs
  select * into s from public.focus_sessions where user_id=u and status='running';
  if s.id is null or s.task_id is distinct from p_task then return jsonb_build_object('error','no_session'); end if;
  select status into cur from public.unlocks where user_id=u and day=t and task_id=p_task and status in('approved','pending','auto') order by id desc limit 1;
  if cur='approved' or cur='auto' then
    update public.focus_sessions set status='escaped', ended_at=now() where id=s.id;
    return jsonb_build_object('status',cur,'left',greatest(0,2-(select count(*) from public.unlocks where user_id=u and day=t and status='auto')));
  end if;
  if cur='pending' then return jsonb_build_object('status','pending'); end if;
  select count(*) into n from public.unlocks where user_id=u and day=t and status='auto';
  if n<2 then
    insert into public.unlocks(user_id,day,task_id,kind,status) values(u,t,p_task,p_kind,'auto');
    update public.focus_sessions set status='escaped', ended_at=now() where id=s.id;
    return jsonb_build_object('status','auto','left',1-n);
  end if;
  insert into public.unlocks(user_id,day,task_id,kind,status) values(u,t,p_task,p_kind,'pending');
  return jsonb_build_object('status','pending','left',0);
end $$;

/* Called by the student's browser after an admin approval arrived, to actually leave the timer. */
create or replace function public.unlock_consume(p_task text) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_op_day(); ok boolean;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select exists(select 1 from public.unlocks where user_id=u and day=t and task_id=p_task and status='approved') into ok;
  if not ok then return jsonb_build_object('error','not_approved'); end if;
  update public.focus_sessions set status='escaped', ended_at=now() where user_id=u and task_id=p_task and status='running';
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.admin_resolve_unlock(p_id bigint, p_approve boolean, p_reason text default null) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare r public.unlocks;
begin
  if auth.uid() is null or not public.is_admin() then return jsonb_build_object('ok',false,'error','Admin access required.'); end if;
  select * into r from public.unlocks where id=p_id for update;
  if r.id is null then return jsonb_build_object('ok',false,'error','Request not found.'); end if;
  if r.status<>'pending' then return jsonb_build_object('ok',false,'error','Already '||r.status||'.'); end if;
  update public.unlocks set status=case when p_approve then 'approved' else 'denied' end, approved_by=auth.uid(), resolved_at=now(), reason=left(nullif(trim(coalesce(p_reason,'')),''),300) where id=p_id;
  insert into public.admin_audit(admin_id,action,target_user,ref,detail)
  values(auth.uid(),case when p_approve then 'unlock_approved' else 'unlock_denied' end,r.user_id,r.task_id,jsonb_build_object('unlock_id',r.id,'day',r.day,'kind',r.kind,'reason',left(coalesce(p_reason,''),300)));
  return jsonb_build_object('ok',true);
end $$;

/* ------------------------------------------------------------------ 6. one plan per day, closed days are frozen */
create or replace function public.plan_create(p_day date, p_tasks jsonb, p_meta jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); act date:=public.planner_op_day(); k jsonb; n int;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if p_day is distinct from act and not (p_day = act+1 and public.planner_prep_open()) then return jsonb_build_object('error','day_not_open'); end if;
  if jsonb_typeof(p_tasks)<>'array' or jsonb_array_length(p_tasks) not between 1 and 80 or pg_column_size(p_tasks)>200000 then return jsonb_build_object('error','bad_tasks'); end if;
  for k in select * from jsonb_array_elements(p_tasks) loop
    if jsonb_typeof(k)<>'object' or length(coalesce(k->>'id',''))=0 or length(k->>'id')>120 then return jsonb_build_object('error','bad_task'); end if;
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('plan:'||u::text||p_day::text,0));
  insert into public.plans(user_id,day,tasks,meta) values(u,p_day,p_tasks,coalesce(p_meta,'{}'::jsonb)) on conflict (user_id,day) do nothing;
  get diagnostics n=row_count;
  if n=0 then return jsonb_build_object('created',false,'day',p_day); end if;
  insert into public.usage(user_id,kind,used_on) values(u,'planner',p_day);
  return jsonb_build_object('created',true,'day',p_day);
end $$;

create or replace function public.plans_guard() returns trigger
language plpgsql security definer set search_path=public
as $$
declare act date:=public.planner_op_day();
begin
  if auth.uid() is null or coalesce(auth.role(),'')='service_role' or public.is_admin() then
    if tg_op='DELETE' then return old; end if; return new;
  end if;
  if tg_op='DELETE' then raise exception 'plan_locked: a plan cannot be deleted' using errcode='P0001'; end if;
  if new.day < act then raise exception 'day_closed: this planner day is finished and can no longer change' using errcode='P0001'; end if;
  if new.day > act+1 or (new.day = act+1 and not public.planner_prep_open()) then raise exception 'day_not_open: this planner day has not started yet' using errcode='P0001'; end if;
  if jsonb_typeof(new.tasks)<>'array' or jsonb_array_length(new.tasks)>80 or pg_column_size(new.tasks)>200000 then raise exception 'bad_tasks' using errcode='P0001'; end if;
  return new;
end $$;
drop trigger if exists plans_guard_trg on public.plans;
create trigger plans_guard_trg before insert or update or delete on public.plans for each row execute function public.plans_guard();

/* ------------------------------------------------------------------ 7. frozen daily snapshots */
create table if not exists public.day_snapshots (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  data jsonb not null,
  closed_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.day_snapshots enable row level security;
drop policy if exists ds_read on public.day_snapshots;
create policy ds_read on public.day_snapshots for select to authenticated using (user_id=auth.uid() or public.is_admin());
revoke insert, update, delete on public.day_snapshots from authenticated, anon;
grant select on public.day_snapshots to authenticated;

-- Numbers come from server records only: plan rows, verified completions and focus-session time. Nothing is guessed.
create or replace function public.day_snapshot_calc(p_user uuid, p_day date) returns jsonb
language plpgsql stable security definer set search_path=public
as $$
declare pl jsonb; r record; planned_n int:=0; planned_m int:=0; done_n int:=0; done_m int:=0; secs_done int:=0; secs_part int:=0;
        missed jsonb:='[]'::jsonb; chap jsonb:='{}'::jsonb; cid text; cur int; dayend timestamptz:=public.planner_day_start(p_day+1);
begin
  select tasks into pl from public.plans where user_id=p_user and day=p_day;
  if pl is null then return null; end if;
  for r in
    select t, tc.real_secs as rs, (tc.task_id is not null) as is_done
      from jsonb_array_elements(pl) t
      left join public.task_completions tc on tc.user_id=p_user and tc.task_id=t->>'id' and tc.day=p_day
     where coalesce(t->>'type','')<>'break'
  loop
    planned_n:=planned_n+1; planned_m:=planned_m+coalesce(nullif(r.t->>'orig','')::numeric,nullif(r.t->>'mins','')::numeric,0)::int;
    cid:=coalesce(nullif(r.t->>'chapter_id',''),'none');
    if r.is_done then
      done_n:=done_n+1; done_m:=done_m+coalesce(nullif(r.t->>'orig','')::numeric,nullif(r.t->>'mins','')::numeric,0)::int; secs_done:=secs_done+coalesce(r.rs,0);
      chap:=jsonb_set(chap,array[cid],to_jsonb(coalesce((chap->>cid)::int,0)+coalesce(r.rs,0)),true);
    else
      -- unfinished work: partial timer time (if any) is real study time and is kept, the task itself stays "missed"
      select coalesce(sum(least(greatest(0,extract(epoch from (coalesce(ended_at,least(now(),dayend))-started_at))::int),mins*60)),0) into cur
        from public.focus_sessions where user_id=p_user and day=p_day and task_id=r.t->>'id' and status in ('running','escaped','closed');
      secs_part:=secs_part+cur;
      if cur>0 then chap:=jsonb_set(chap,array[cid],to_jsonb(coalesce((chap->>cid)::int,0)+cur),true); end if;
      missed:=missed||jsonb_build_array(jsonb_build_object('id',r.t->>'id','title',r.t->>'title','type',coalesce(r.t->>'type',r.t->>'kind'),'subject',r.t->>'subject','chapter_id',nullif(r.t->>'chapter_id',''),'mins',nullif(r.t->>'mins','')::numeric,'partial_secs',cur,
        'escape',(select u.kind from public.unlocks u where u.user_id=p_user and u.day=p_day and u.task_id=r.t->>'id' and u.status in('auto','approved') limit 1)));
    end if;
  end loop;
  return jsonb_build_object('day',p_day,'planned_tasks',planned_n,'planned_mins',planned_m,'done_tasks',done_n,'done_planned_mins',done_m,
    'actual_secs_completed',secs_done,'actual_secs_partial',secs_part,'missed',missed,'chapter_secs',chap);
end $$;
revoke all on function public.day_snapshot_calc(uuid,date) from public, anon, authenticated;

-- Closes every finished planner day once. Safe to call as often as you like.
create or replace function public.planner_finalise() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); act date:=public.planner_op_day(); d date; n int:=0; snap jsonb; ins int;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  update public.focus_sessions set status='closed', ended_at=least(now(), public.planner_day_start(day+1)) where user_id=u and status='running' and day<act;
  for d in select p.day from public.plans p where p.user_id=u and p.day<act and p.day>=act-60
            and not exists(select 1 from public.day_snapshots s where s.user_id=u and s.day=p.day) order by p.day loop
    snap:=public.day_snapshot_calc(u,d);
    if snap is not null then
      insert into public.day_snapshots(user_id,day,data) values(u,d,snap) on conflict do nothing;
      get diagnostics ins=row_count; n:=n+ins;
    end if;
  end loop;
  return jsonb_build_object('closed',n,'active_day',act);
end $$;

create or replace function public.day_snapshot(p_day date) returns jsonb
language plpgsql stable security definer set search_path=public
as $$
declare u uuid:=auth.uid(); s jsonb;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select data into s from public.day_snapshots where user_id=u and day=p_day;
  if s is not null then return s||jsonb_build_object('frozen',true); end if;
  if p_day>public.planner_op_day() then return null; end if;
  s:=public.day_snapshot_calc(u,p_day);
  return case when s is null then null else s||jsonb_build_object('frozen',false) end;
end $$;

/* ------------------------------------------------------------------ 8. leaderboard rules (server side, deduplicated) */
create or replace function public.lb_checkin() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_op_day(); la date; g numeric;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select last_active into la from public.profiles where id=u;
  g:=public.lb_add(u,t,'checkin','',coalesce(nullif(public.get_setting('pts_checkin','1'),'')::numeric,1));
  update public.profiles set streak=case when la=t then streak when la=t-1 then streak+1 else 1 end,last_active=t where id=u;
  return jsonb_build_object('pts',g);
end $$;

-- +10 only when EVERY task of today's plan has a verified completion row.
create or replace function public.lb_plan_done() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_op_day(); tk jsonb; tot int; dn int; g numeric:=0;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select tasks into tk from public.plans where user_id=u and day=t;
  if tk is null or jsonb_typeof(tk)<>'array' then return jsonb_build_object('pts',0); end if;
  select count(*), count(*) filter(where exists(select 1 from public.task_completions c where c.user_id=u and c.task_id=k->>'id' and c.day=t))
    into tot,dn from jsonb_array_elements(tk) k where coalesce(k->>'type','')<>'break';
  if tot>0 and tot=dn then g:=public.lb_add(u,t,'plan','',coalesce(nullif(public.get_setting('pts_plan','10'),'')::numeric,10)); end if;
  return jsonb_build_object('pts',g,'done',dn,'total',tot);
end $$;

-- +0.5 once per distinct (tool, chapter) per planner day, only for a chapter that is in today's plan.
create or replace function public.lb_ai_tool(p_tool text,p_chapter bigint) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_op_day(); g numeric:=0; tool text:=lower(left(coalesce(p_tool,''),30));
begin
  if u is null or p_chapter is null or tool !~ '^[a-z0-9_]{2,30}$' then return jsonb_build_object('pts',0); end if;
  if exists(select 1 from public.plans p cross join lateral jsonb_array_elements(p.tasks) k
             where p.user_id=u and p.day=t and coalesce(k->>'type','')<>'break' and nullif(k->>'chapter_id','')::bigint=p_chapter) then
    g:=public.lb_add(u,t,'ai',tool||':'||p_chapter::text,coalesce(nullif(public.get_setting('pts_ai','0.5'),'')::numeric,0.5));
  end if;
  return jsonb_build_object('pts',g);
end $$;

-- Deducts once per ORIGINAL missed task (key = task id). A task carried forward and missed again is not charged twice.
-- A task the student released with a counted escape ("later"/"emergency") that day is not charged for that day.
create or replace function public.lb_settle() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_op_day(); r record; pen numeric:=coalesce(nullif(public.get_setting('pts_miss','2'),'')::numeric,2); tot numeric:=0;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  perform public.planner_finalise();
  for r in
    select distinct on (k->>'id') p.day, k->>'id' as tid        -- earliest genuine miss only: a carried task is charged once
      from public.plans p cross join lateral jsonb_array_elements(coalesce(p.tasks,'[]'::jsonb)) k
     where p.user_id=u and p.day<t and p.day>=t-30 and coalesce(k->>'type','')<>'break' and length(coalesce(k->>'id',''))>0
       and not exists(select 1 from public.lb_events e where e.user_id=u and e.day=p.day and e.kind='miss' and e.ref='settle')            -- days already settled by the old rule
       and not exists(select 1 from public.task_completions c where c.user_id=u and c.task_id=k->>'id' and c.day=p.day)
       and not exists(select 1 from public.unlocks x where x.user_id=u and x.day=p.day and x.task_id=k->>'id' and x.status in('auto','approved'))
       and not exists(select 1 from public.lb_events e2 where e2.user_id=u and e2.kind='miss' and e2.ref='task:'||(k->>'id'))
     order by k->>'id', p.day
  loop
    tot:=tot+public.lb_add(u,r.day,'miss','task:'||r.tid,-pen);
  end loop;
  return jsonb_build_object('pts',tot);
end $$;

-- Documented tie-break: points desc, then streak desc, then earliest sign-up, then username.
create or replace function public.leaderboard() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_op_day(); me public.profiles;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select * into me from public.profiles where id=u;
  if me.id is null then return jsonb_build_object('error','profile_missing'); end if;
  return jsonb_build_object(
    'me',jsonb_build_object('username',me.username,'points',me.points,'streak',me.streak,'rank',1+(select count(*) from public.profiles p where p.points>me.points or (p.points=me.points and (p.streak>me.streak or (p.streak=me.streak and (p.created_at<me.created_at or (p.created_at=me.created_at and p.username<me.username))))))),
    'today',(select coalesce(sum(pts),0) from public.lb_events where user_id=u and day=t),
    'week',(select coalesce(jsonb_agg(jsonb_build_object('d',to_char(g,'Dy'),'p',coalesce(s.p,0)) order by g),'[]'::jsonb) from generate_series(t-6,t,'1 day') g left join (select day,sum(pts) p from public.lb_events where user_id=u and day>=t-6 group by day) s on s.day=g::date),
    'top',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select username,points,streak from public.profiles where points>0 order by points desc,streak desc,created_at asc,username asc limit 50) x),
    'rules',jsonb_build_object('plan',coalesce(nullif(public.get_setting('pts_plan','10'),'')::numeric,10),'checkin',coalesce(nullif(public.get_setting('pts_checkin','1'),'')::numeric,1),
      'ai',coalesce(nullif(public.get_setting('pts_ai','0.5'),'')::numeric,0.5),'miss',-coalesce(nullif(public.get_setting('pts_miss','2'),'')::numeric,2),
      'tiebreak','points, then streak, then earliest sign-up, then username'));
end $$;

/* ------------------------------------------------------------------ 9. assessments: sessions, gate, attempts allowed, idempotent submit */
alter table public.quizzes add column if not exists attempts_allowed int check (attempts_allowed is null or attempts_allowed>=1);
alter table public.mocks   add column if not exists attempts_allowed int check (attempts_allowed is null or attempts_allowed>=1);
alter table public.attempts add column if not exists session_id bigint;
alter table public.attempts add column if not exists late boolean not null default false;

create table if not exists public.assessment_sessions (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('quiz','mock')),
  ref_id bigint not null,
  started_at timestamptz not null default now(),
  deadline timestamptz not null,
  status text not null default 'open' check (status in ('open','submitted','expired')),
  attempt_id bigint
);
create unique index if not exists assess_one_open_uidx on public.assessment_sessions(user_id,kind,ref_id) where status='open';
create unique index if not exists attempts_session_uidx on public.attempts(session_id) where session_id is not null;
alter table public.assessment_sessions enable row level security;
drop policy if exists as_read on public.assessment_sessions;
create policy as_read on public.assessment_sessions for select to authenticated using (user_id=auth.uid() or public.is_admin());
revoke insert, update, delete on public.assessment_sessions from authenticated, anon;
grant select on public.assessment_sessions to authenticated;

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
  if not public.chapter_theory_ok(u,cid) then return jsonb_build_object('ok',false,'error','locked','reason','theory_incomplete','chapter_id',cid); end if;
  if allowed is not null and used>=allowed then return jsonb_build_object('ok',false,'error','attempts_exhausted','used',used,'allowed',allowed); end if;
  return jsonb_build_object('ok',true,'used',used,'allowed',allowed);
end $$;
grant execute on function public.assessment_gate(text,bigint) to authenticated;

-- Same signature as before: returns the question array (answers stay hidden). Returns [] when locked.
create or replace function public.quiz_start(p_kind text,p_id bigint) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); g jsonb; mins int; s public.assessment_sessions;
begin
  if u is null or p_kind not in('quiz','mock') then return '[]'::jsonb; end if;
  g:=public.assessment_gate(p_kind,p_id);
  if not coalesce((g->>'ok')::boolean,false) then return '[]'::jsonb; end if;
  perform pg_advisory_xact_lock(hashtextextended('as:'||u::text||p_kind||p_id::text,0));
  update public.assessment_sessions set status='expired' where user_id=u and kind=p_kind and ref_id=p_id and status='open' and deadline < now() - interval '2 minutes';
  select * into s from public.assessment_sessions where user_id=u and kind=p_kind and ref_id=p_id and status='open';
  if s.id is null then
    if p_kind='quiz' then select coalesce(q.mins,15) into mins from public.quizzes q where q.id=p_id; else select coalesce(m.mins,30) into mins from public.mocks m where m.id=p_id; end if;
    insert into public.assessment_sessions(user_id,kind,ref_id,deadline) values(u,p_kind,p_id,now()+make_interval(mins=>greatest(1,mins))) returning * into s;
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'q',q,'options',options,'topic',topic,'qtype',qtype,'marks',marks,'case_text',case_text,'written',(options is null)) order by pos,id),'[]'::jsonb)
          from public.qbank where kind=p_kind and parent_id=p_id);
end $$;

create or replace function public.assessment_session(p_kind text,p_id bigint) returns jsonb
language sql stable security definer set search_path=public
as $$ select coalesce((select jsonb_build_object('started_at',s.started_at,'deadline',s.deadline,'server_now',now(),'remaining',greatest(0,extract(epoch from (s.deadline-now()))::int))
        from public.assessment_sessions s where s.user_id=auth.uid() and s.kind=p_kind and s.ref_id=p_id and s.status='open'),'null'::jsonb) $$;
grant execute on function public.assessment_session(text,bigint) to authenticated;

create or replace function public.quiz_submit(p_kind text,p_id bigint,p_picks jsonb,p_secs int) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); r record; pk int; ok boolean; c int:=0; t int:=0; wn int:=0; wmax int:=0; rev jsonb:='[]'::jsonb; wl jsonb:='[]'::jsonb; aid bigint; v_subject text; chid bigint; lvl text; ttl text; cnt boolean; tp jsonb:='{}'::jsonb; k text; mk int;
        s public.assessment_sessions; g jsonb; is_late boolean; secs int; prev public.assessment_sessions;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if p_kind not in('quiz','mock') then return jsonb_build_object('error','kind'); end if;
  perform pg_advisory_xact_lock(hashtextextended('as:'||u::text||p_kind||p_id::text,0));
  select * into s from public.assessment_sessions where user_id=u and kind=p_kind and ref_id=p_id and status='open' for update;
  if s.id is null then
    select * into prev from public.assessment_sessions where user_id=u and kind=p_kind and ref_id=p_id and status='submitted' and started_at > now()-interval '30 minutes' order by id desc limit 1;
    if prev.id is not null then return jsonb_build_object('error','already_submitted','attempt_id',prev.attempt_id); end if;
    return jsonb_build_object('error','no_session');
  end if;
  g:=public.assessment_gate(p_kind,p_id);
  if not coalesce((g->>'ok')::boolean,false) then return jsonb_build_object('error',coalesce(g->>'error','locked'),'detail',g); end if;
  if p_kind='quiz' then select subject,chapter_id,level,title,counts into v_subject,chid,lvl,ttl,cnt from public.quizzes where id=p_id;
  else select subject,chapter_id,case when kind='full' then 'Full' else 'Chapter' end,title,counts into v_subject,chid,lvl,ttl,cnt from public.mocks where id=p_id; end if;
  if v_subject is null then return jsonb_build_object('error','missing'); end if;
  is_late := now() > s.deadline + interval '20 seconds';
  secs := greatest(0,least(86400,extract(epoch from (now()-s.started_at))::int));
  insert into public.attempts(user_id,kind,ref_id,chapter_id,subject,level,title,counted,seconds,session_id,late)
  values(u,p_kind,p_id,chid,v_subject,lvl,ttl,coalesce(cnt,false) and not is_late,secs,s.id,is_late) returning id into aid;
  for r in select * from public.qbank where kind=p_kind and parent_id=p_id order by pos,id loop
    mk:=greatest(1,coalesce(r.marks,1));
    if r.options is null then
      wn:=wn+1; wmax:=wmax+mk;
      wl:=wl||jsonb_build_object('id',r.id,'q',r.q,'marks',mk,'case_text',r.case_text,'topic',r.topic,'qtype',r.qtype);
      continue;
    end if;
    t:=t+mk;
    begin pk:=coalesce(nullif(p_picks->>(r.id::text),'')::int,-1); exception when others then pk:=-1; end;
    ok:=(pk=r.answer); k:=coalesce(nullif(r.topic,''),'General');
    tp:=jsonb_set(tp,array[k],jsonb_build_object('c',coalesce((tp->k->>'c')::int,0)+(case when ok then mk else 0 end),'t',coalesce((tp->k->>'t')::int,0)+mk),true);
    if ok then c:=c+mk; else
      insert into public.mistakes(user_id,attempt_id,chapter_id,subject,topic,q,options,answer,picked,why,qtype,source)
      values(u,aid,chid,v_subject,r.topic,r.q,r.options,r.answer,pk,r.why,r.qtype,p_kind);
    end if;
    rev:=rev||jsonb_build_object('id',r.id,'q',r.q,'options',r.options,'answer',r.answer,'picked',pk,'why',r.why,'topic',r.topic,'ok',ok,'marks',mk,'case_text',r.case_text,'qtype',r.qtype);
  end loop;
  if t+wmax=0 then delete from public.attempts where id=aid; return jsonb_build_object('error','empty'); end if;
  update public.attempts set correct=c,total=t+wmax,score_pct=round(c*100.0/(t+wmax),1),topics=tp,mcq_got=c,mcq_max=t,written_n=wn,written_max=wmax where id=aid;
  update public.assessment_sessions set status='submitted',attempt_id=aid where id=s.id;
  return jsonb_build_object('attempt_id',aid,'score_pct',round(c*100.0/(t+wmax),1),'correct',c,'total',t+wmax,'mcq_got',c,'mcq_max',t,'review',rev,'written',wl,'written_max',wmax,'topics',tp,'chapter_id',chid,'subject',v_subject,'level',lvl,'title',ttl,'late',is_late,'seconds',secs);
end $$;

/* ------------------------------------------------------------------ 10. playlist parts + durations (read by the planner) */
alter table public.videos add column if not exists parts jsonb;                         -- [{"title":"Part 1","mins":42,"yt_id":"..."}]
alter table public.videos add column if not exists mins_known boolean not null default true;
update public.videos set mins_known=false where mins is null and mins_known;

/* ------------------------------------------------------------------ 11. grants */
-- Students may READ their own point history (policy lb_events_read limits rows to their own); writes stay server-only.
grant select on public.lb_events to authenticated;
revoke insert, update, delete on public.lb_events from authenticated, anon;
grant execute on function public.focus_state(), public.focus_start(date,text), public.focus_extend(), public.task_complete(date,text,text,bigint),
  public.request_unlock(text,text), public.unlock_consume(text), public.admin_resolve_unlock(bigint,boolean,text), public.plan_create(date,jsonb,jsonb),
  public.planner_finalise(), public.day_snapshot(date), public.lb_checkin(), public.lb_plan_done(), public.lb_ai_tool(text,bigint), public.lb_settle(),
  public.leaderboard(), public.quiz_start(text,bigint), public.quiz_submit(text,bigint,jsonb,int) to authenticated;
revoke all on function public.focus_state(), public.focus_start(date,text), public.focus_extend(), public.task_complete(date,text,text,bigint),
  public.unlock_consume(text), public.admin_resolve_unlock(bigint,boolean,text), public.plan_create(date,jsonb,jsonb), public.planner_finalise(), public.day_snapshot(date) from anon;

commit;

-- VERIFY (optional, read-only):
--   select public.planner_clock();
--   select policyname from pg_policies where tablename='unlocks';        -- expect only unlocks_read
--   select tgname from pg_trigger where tgrelid='public.plans'::regclass and not tgisinternal;   -- expect plans_guard_trg

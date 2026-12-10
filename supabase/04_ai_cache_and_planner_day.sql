-- ConceptHub v6.2: shared same-day AI result cache + 04:00 IST planner-day boundary.
-- Run after 01_fresh_install.sql on new installs, or once on an existing project.

begin;

-- Shared cache is intentionally limited to generic topic/chapter study outputs.
-- Personal doubts, uploaded-file summaries, and per-user planner prompts are not cached.
create table if not exists public.ai_generation_cache (
  cache_key text primary key check (cache_key ~ '^[0-9a-f]{64}$'),
  kind text not null check (kind in ('notes','quiz','flashcards','mindmap','explain','mock','formulasheet','scisheet')),
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists ai_generation_cache_expiry_idx on public.ai_generation_cache(expires_at);
alter table public.ai_generation_cache enable row level security;
revoke all on table public.ai_generation_cache from public, anon, authenticated;

create or replace function public.ai_cache_get(p_key text) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare r jsonb;
begin
  if auth.uid() is null or p_key !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('hit',false);
  end if;
  select result into r
    from public.ai_generation_cache
   where cache_key=p_key and expires_at>now();
  if not found then return jsonb_build_object('hit',false); end if;
  return jsonb_build_object('hit',true,'result',r);
end $$;

create or replace function public.ai_cache_put(p_key text,p_kind text,p_result jsonb,p_expires_at timestamptz) returns jsonb
language plpgsql security definer set search_path=public
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then return jsonb_build_object('ok',false,'error','server_only'); end if;
  if p_key is null or p_kind is null or p_result is null or p_expires_at is null
     or p_key !~ '^[0-9a-f]{64}$'
     or p_kind not in ('notes','quiz','flashcards','mindmap','explain','mock','formulasheet','scisheet')
     or jsonb_typeof(p_result)<>'object'
     or p_expires_at<=now() or p_expires_at>now()+interval '1 day' then
    return jsonb_build_object('ok',false,'error','invalid_cache_entry');
  end if;
  delete from public.ai_generation_cache where expires_at<=now();
  insert into public.ai_generation_cache(cache_key,kind,result,created_at,expires_at)
  values(p_key,p_kind,p_result,now(),p_expires_at)
  on conflict(cache_key) do update
    set kind=excluded.kind,result=excluded.result,created_at=excluded.created_at,expires_at=excluded.expires_at;
  return jsonb_build_object('ok',true);
end $$;

revoke all on function public.ai_cache_get(text) from public,anon;
revoke all on function public.ai_cache_put(text,text,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.ai_cache_get(text) to authenticated;
grant execute on function public.ai_cache_put(text,text,jsonb,timestamptz) to service_role;

-- Calendar day changes at 04:00 IST only when the previous day's plan exists.
-- This preserves the first generated day from its midnight date through 04:00
-- the following morning, then uses 04:00-to-04:00 windows thereafter.
create or replace function public.planner_active_day() returns date
language plpgsql stable security definer set search_path=public
as $$
declare
  u uuid:=auth.uid();
  t date:=(now() at time zone 'Asia/Kolkata')::date;
  local_time time:=(now() at time zone 'Asia/Kolkata')::time;
begin
  if u is not null and local_time<time '04:00'
     and exists(select 1 from public.plans where user_id=u and day=t-1) then
    return t-1;
  end if;
  return t;
end $$;
revoke all on function public.planner_active_day() from public,anon;
grant execute on function public.planner_active_day() to authenticated;

create or replace function public.quota() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare
  u uuid:=auth.uid();
  t date:=(now() at time zone 'Asia/Kolkata')::date;
  pt date:=public.planner_active_day();
  nu int; du int; tu int; pu int; mu int;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select count(*) into nu from public.usage where user_id=u and kind='notes' and used_on=t;
  select count(*) into du from public.usage where user_id=u and kind='doubt' and used_on>=date_trunc('week',t)::date;
  select count(*) into tu from public.usage where user_id=u and kind in('flashcards','quiz','mindmap','summary','explain') and used_on=t;
  select count(*) into pu from public.usage where user_id=u and kind='planner' and used_on=pt;
  select count(*) into mu from public.usage where user_id=u and kind='mock' and used_on=t;
  return jsonb_build_object(
    'notes_limit',get_setting('notes_per_day','3')::int,'notes_left',greatest(get_setting('notes_per_day','3')::int-nu,0),
    'doubts_limit',get_setting('doubts_per_week','3')::int,'doubts_left',greatest(get_setting('doubts_per_week','3')::int-du,0),
    'tools_limit',get_setting('tools_per_day','5')::int,'tools_left',greatest(get_setting('tools_per_day','5')::int-tu,0),
    'planner_limit',get_setting('planner_per_day','1')::int,'planner_left',greatest(get_setting('planner_per_day','1')::int-pu,0),
    'mock_limit',get_setting('mock_per_day','2')::int,'mock_left',greatest(get_setting('mock_per_day','2')::int-mu,0));
end $$;

create or replace function public.use_feature(p_kind text) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); q jsonb; lim text; used_day date;
begin
  if u is null then return jsonb_build_object('ok',false,'error','login'); end if;
  if p_kind not in('planner','notes','doubt','flashcards','quiz','mindmap','summary','explain','mock') then return jsonb_build_object('ok',false,'error','kind'); end if;
  q:=public.quota();
  lim:=case when p_kind in('flashcards','quiz','mindmap','summary','explain') then 'tools' when p_kind='doubt' then 'doubts' else p_kind end;
  if coalesce((q->>(lim||'_left'))::int,0)<=0 then return jsonb_build_object('ok',false,'error','limit'); end if;
  used_day:=case when p_kind='planner' then public.planner_active_day() else (now() at time zone 'Asia/Kolkata')::date end;
  insert into public.usage(user_id,kind,used_on) values(u,p_kind,used_day);
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.lb_plan_done() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_active_day(); tk jsonb; tot int; dn int; g numeric:=0;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select tasks into tk from public.plans where user_id=u and day=t;
  if tk is null or jsonb_typeof(tk)<>'array' then return jsonb_build_object('pts',0); end if;
  select count(*),count(*) filter(where coalesce((k->>'done')::boolean,false)) into tot,dn from jsonb_array_elements(tk) k where coalesce(k->>'type','')<>'break';
  if tot>0 and tot=dn then g:=public.lb_add(u,t,'plan','',get_setting('pts_plan','10')::numeric); end if;
  return jsonb_build_object('pts',g);
end $$;

create or replace function public.lb_ai_tool(p_tool text,p_chapter bigint) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_active_day(); g numeric:=0;
begin
  if u is null or p_chapter is null then return jsonb_build_object('pts',0); end if;
  if exists(select 1 from public.plans p cross join lateral jsonb_array_elements(p.tasks) k where p.user_id=u and p.day=t and nullif(k->>'chapter_id','')::bigint=p_chapter) then
    g:=public.lb_add(u,t,'ai',left(coalesce(p_tool,'ai'),40),get_setting('pts_ai','0.5')::numeric);
  end if;
  return jsonb_build_object('pts',g);
end $$;

create or replace function public.lb_settle() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_active_day(); r record; m int; pen numeric:=get_setting('pts_miss','2')::numeric; tot numeric:=0;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  for r in select day,tasks from public.plans where user_id=u and day<t and day>=t-30 loop
    if not exists(select 1 from public.lb_events where user_id=u and day=r.day and kind='miss') then
      select count(*) into m from jsonb_array_elements(coalesce(r.tasks,'[]'::jsonb)) as item(value) where coalesce(item.value->>'type','')<>'break' and not coalesce((item.value->>'done')::boolean,false) and not coalesce((item.value->>'excused')::boolean,false);
      tot:=tot+public.lb_add(u,r.day,'miss','settle',-(m*pen));
    end if;
  end loop;
  return jsonb_build_object('pts',tot);
end $$;

create or replace function public.request_unlock(p_task text,p_kind text) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_active_day(); n int; current_status text;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if p_kind not in('later','emergency') then return jsonb_build_object('error','kind'); end if;
  select status into current_status from public.unlocks where user_id=u and day=t and task_id=p_task and status in('approved','pending') order by id desc limit 1;
  if current_status='approved' then return jsonb_build_object('status','approved'); end if;
  if current_status='pending' then return jsonb_build_object('status','pending'); end if;
  select count(*) into n from public.unlocks where user_id=u and day=t and status='auto';
  if n<2 then insert into public.unlocks(user_id,day,task_id,kind,status) values(u,t,p_task,p_kind,'auto'); return jsonb_build_object('status','auto','left',1-n); end if;
  insert into public.unlocks(user_id,day,task_id,kind,status) values(u,t,p_task, p_kind,'pending');
  return jsonb_build_object('status','pending');
end $$;

grant execute on function public.quota(),public.use_feature(text),public.lb_plan_done(),public.lb_ai_tool(text,bigint),public.lb_settle(),public.request_unlock(text,text) to authenticated;

commit;

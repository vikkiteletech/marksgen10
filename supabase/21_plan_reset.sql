-- OnlyBoards: a regenerated plan starts from zero. RUN ONCE after 20_wa_verify.sql (safe to run twice).
-- The old plan is moved to plan_archive (nothing is lost), so the planner, analytics, "What to do next" and Telegram only see the new one.
-- Kept: chapter progress, quiz/mock attempts and mistakes, points, streak, personal calendar to-dos.
begin;

create table if not exists public.plan_archive (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  data jsonb not null,
  archived_at timestamptz not null default now()
);
alter table public.plan_archive enable row level security;
drop policy if exists plan_archive_read on public.plan_archive;
create policy plan_archive_read on public.plan_archive for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.plan_archive from authenticated, anon;
grant select on public.plan_archive to authenticated;

-- same guard as 08, plus one exception: plan_reset() may remove the old rows
create or replace function public.plans_guard() returns trigger
language plpgsql security definer set search_path=public
as $$
declare act date:=public.planner_op_day();
begin
  if auth.uid() is null or coalesce(auth.role(),'')='service_role' or public.is_admin() then
    if tg_op='DELETE' then return old; end if; return new;
  end if;
  if tg_op='DELETE' then
    if coalesce(current_setting('app.plan_reset',true),'')='1' then return old; end if;
    raise exception 'plan_locked: a plan cannot be deleted' using errcode='P0001';
  end if;
  if new.day < act then raise exception 'day_closed: this planner day is finished and can no longer change' using errcode='P0001'; end if;
  if new.day > act+1 or (new.day = act+1 and not public.planner_prep_open()) then raise exception 'day_not_open: this planner day has not started yet' using errcode='P0001'; end if;
  if jsonb_typeof(new.tasks)<>'array' or jsonb_array_length(new.tasks)>80 or pg_column_size(new.tasks)>200000 then raise exception 'bad_tasks' using errcode='P0001'; end if;
  return new;
end $$;

-- one transaction: either the old plan is archived AND the new roadmap is saved, or nothing changes
create or replace function public.plan_reset(p_setup jsonb, p_roadmap jsonb) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); act date:=public.planner_op_day();
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if jsonb_typeof(p_setup) is distinct from 'object' or jsonb_typeof(p_roadmap) is distinct from 'object' then return jsonb_build_object('error','bad_plan'); end if;
  perform pg_advisory_xact_lock(hashtextextended('focus:'||u::text,0));
  perform public.lb_settle();   -- missed work on finished days is charged first, so a reset cannot dodge it

  insert into public.plan_archive(user_id,data) values(u, jsonb_build_object(
    'state',(select to_jsonb(s) from public.planner_state s where s.user_id=u),
    'plans',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from public.plans x where x.user_id=u),
    'completions',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from public.task_completions x where x.user_id=u),
    'sessions',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from public.focus_sessions x where x.user_id=u),
    'snapshots',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from public.day_snapshots x where x.user_id=u)));

  perform set_config('app.plan_reset','1',true);
  delete from public.plans where user_id=u;
  perform set_config('app.plan_reset','',true);
  delete from public.task_completions where user_id=u;
  delete from public.focus_sessions where user_id=u;
  delete from public.day_snapshots where user_id=u;
  delete from public.usage where user_id=u and kind='planner' and used_on>=act;
  -- old unlock rows stay (today's free-unlock count is not refilled) but no longer match new tasks
  update public.unlocks set status=case when status='pending' then 'denied' else status end,
         task_id='old:'||id::text||':'||task_id where user_id=u and task_id not like 'old:%';

  insert into public.planner_state(user_id,onboarded,setup,roadmap,updated_at) values(u,true,p_setup,p_roadmap,now())
  on conflict (user_id) do update set setup=excluded.setup, roadmap=excluded.roadmap, updated_at=now();
  return jsonb_build_object('ok',true);
end $$;
revoke all on function public.plan_reset(jsonb,jsonb) from public, anon;
grant execute on function public.plan_reset(jsonb,jsonb) to authenticated;
commit;

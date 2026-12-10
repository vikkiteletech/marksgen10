-- ConceptHub v8: planner day now closes at 08:00 IST (was 04:00), and tomorrow's plan can be generated from 04:00.
-- Run once in Supabase -> SQL Editor. Safe to run again.
begin;

create or replace function public.planner_active_day() returns date
language plpgsql stable security definer set search_path=public
as $$
declare
  u uuid:=auth.uid();
  t date:=(now() at time zone 'Asia/Kolkata')::date;
  local_time time:=(now() at time zone 'Asia/Kolkata')::time;
begin
  if u is not null and local_time<time '08:00'
     and exists(select 1 from public.plans where user_id=u and day=t-1) then
    return t-1;
  end if;
  return t;
end $$;
revoke all on function public.planner_active_day() from public,anon;
grant execute on function public.planner_active_day() to authenticated;

-- How many plan generations are left for one specific planner day (the early "tomorrow" plan counts against tomorrow).
create or replace function public.planner_quota(p_day date) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); pu int; lim int:=get_setting('planner_per_day','1')::int;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select count(*) into pu from public.usage where user_id=u and kind='planner' and used_on=p_day;
  return jsonb_build_object('left',greatest(lim-pu,0),'limit',lim);
end $$;

-- Records one generation for p_day. Allowed for the active planner day, or the next day from 04:00 IST.
create or replace function public.use_planner(p_day date) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); act date:=public.planner_active_day(); lt time:=(now() at time zone 'Asia/Kolkata')::time; used int; lim int:=get_setting('planner_per_day','1')::int;
begin
  if u is null then return jsonb_build_object('ok',false,'error','login'); end if;
  if not (p_day=act or (p_day=act+1 and lt>=time '04:00' and lt<time '08:00')) then return jsonb_build_object('ok',false,'error','day'); end if;
  select count(*) into used from public.usage where user_id=u and kind='planner' and used_on=p_day;
  if used>=lim then return jsonb_build_object('ok',false,'error','limit'); end if;
  insert into public.usage(user_id,kind,used_on) values(u,'planner',p_day);
  return jsonb_build_object('ok',true);
end $$;

grant execute on function public.planner_quota(date), public.use_planner(date) to authenticated;
commit;

-- Keep AI-generated assessments out of the study-material readiness bonus.
create or replace function public.analytics() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=(now() at time zone 'Asia/Kolkata')::date; me public.profiles;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select * into me from public.profiles where id=u;
  return jsonb_build_object(
    'points',me.points,'streak',me.streak,'rank',1+(select count(*) from public.profiles where points>me.points),
    'tools7',(select count(distinct kind) from public.usage where user_id=u and used_on>=t-6 and kind not in('planner','quiz','mock')),
    'week',(select coalesce(jsonb_agg(jsonb_build_object('d',to_char(g,'Dy'),'p',coalesce(s.p,0)) order by g),'[]'::jsonb) from generate_series(t-6,t,'1 day') g left join (select day,sum(pts) p from public.lb_events where user_id=u group by day) s on s.day=g::date),
    'top',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select username,points from public.profiles where points>0 order by points desc,username limit 10) x));
end $$;

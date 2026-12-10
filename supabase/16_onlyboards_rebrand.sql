-- OnlyBoards rebrand (v11). Run ONCE in Supabase > SQL Editor, after file 15. Safe to run twice. Deletes nothing.
--   1. Points the website and bot at the new Telegram bot (YOUR_BOT_USERNAME).
--   2. Swaps the old brand name in the editable texts (About, Contact, Privacy, Terms, Refund ...) stored in the settings table.
--   3. Updates the wording of the point-history line "You opened OnlyBoards ..." (same function as file 10, only that sentence changed).

begin;

insert into public.settings(key, value) values
  ('telegram_url', 'https://t.me/YOUR_BOT_USERNAME'),
  ('bot_username', 'YOUR_BOT_USERNAME')
on conflict (key) do update set value = excluded.value;

update public.settings
   set value = replace(replace(value, 'ConceptHub', 'OnlyBoards'), 'Concepthub', 'OnlyBoards')
 where key like '%text%' and (value like '%ConceptHub%' or value like '%Concepthub%');

create or replace function public.point_history(p_limit int default 60, p_before bigint default null) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); lim int:=greatest(1,least(coalesce(p_limit,60),200)); ev jsonb; tot jsonb; bykind jsonb; bal numeric; more boolean:=false; n int;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select points into bal from public.profiles where id=u;

  with page as (
    select e.* from public.lb_events e where e.user_id=u and (p_before is null or e.id<p_before) order by e.id desc limit lim+1
  ), shown as (select * from page order by id desc limit lim)
  select coalesce(jsonb_agg(jsonb_build_object(
      'id',s.id,'day',s.day,'kind',s.kind,'pts',s.pts,'at',s.created_at,
      'label',case
        when s.kind='checkin' then 'Daily check-in'
        when s.kind='plan'    then 'Finished the whole day plan'
        when s.kind='ai'      then 'Used '||coalesce(nullif(initcap(replace(split_part(s.ref,':',1),'_',' ')),''),'an AI tool')||' on a planned chapter'
        when s.kind='miss' and s.ref like 'task:%' then 'Missed a planned task'
        when s.kind='miss'    then 'Missed planned tasks'
        else initcap(replace(s.kind,'_',' ')) end,
      'detail',case
        when s.kind='checkin' then 'You opened OnlyBoards on this planner day.'
        when s.kind='plan'    then 'Every task of that day''s plan was completed.'
        when s.kind='ai'      then coalesce('Chapter: '||(select c.name from public.chapters c where c.id=nullif(split_part(s.ref,':',2),'')::bigint),'The chapter was in that day''s plan.')||'. Counted once per tool per day.'
        when s.kind='miss' and s.ref like 'task:%' then coalesce((select k->>'title' from public.plans p cross join lateral jsonb_array_elements(coalesce(p.tasks,'[]'::jsonb)) k where p.user_id=u and p.day=s.day and k->>'id'=substr(s.ref,6) limit 1),'A task that day was not completed.')||' (charged once, even if it moved to a later day)'
        when s.kind='miss'    then 'Tasks left undone that day (older scoring rule).'
        else '' end
    ) order by s.id desc),'[]'::jsonb) into ev from shown s;

  select count(*) into n from public.lb_events e where e.user_id=u and (p_before is null or e.id<p_before);
  more:=n>lim;

  select jsonb_build_object('earned',coalesce(sum(pts) filter(where pts>0),0),'lost',coalesce(-sum(pts) filter(where pts<0),0),'events',count(*)) into tot from public.lb_events where user_id=u;
  select coalesce(jsonb_object_agg(kind,jsonb_build_object('pts',s,'n',c)),'{}'::jsonb) into bykind from (select kind,sum(pts) s,count(*) c from public.lb_events where user_id=u group by kind) x;

  return jsonb_build_object('events',ev,'more',more,'balance',coalesce(bal,0),'totals',tot,'by_kind',bykind,
    'rules',jsonb_build_object('plan',coalesce(nullif(public.get_setting('pts_plan','10'),'')::numeric,10),'checkin',coalesce(nullif(public.get_setting('pts_checkin','1'),'')::numeric,1),
      'ai',coalesce(nullif(public.get_setting('pts_ai','0.5'),'')::numeric,0.5),'miss',-coalesce(nullif(public.get_setting('pts_miss','2'),'')::numeric,2)),
    'note','Points never go below 0, so your balance can be higher than the sum of the list if a deduction came when you had very few points.');
end $$;

commit;

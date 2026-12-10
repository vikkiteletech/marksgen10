-- ConceptHub v8.3: Weakness & Improvement rules, point history, leaderboard views.
-- Run once in the Supabase SQL Editor AFTER 08 and 09. Safe to run twice. Never drops or deletes user data.
-- Needs: 01..09 already applied (planner_op_day, get_setting, lb_events and mistakes exist).
begin;

/* ------------------------------------------------------------------ 1. repeat-the-question plan: columns on mistakes */
alter table public.mistakes add column if not exists repeat_step  int  not null default 0;   -- correct repeats on different days so far
alter table public.mistakes add column if not exists next_due     date;                       -- first planner day the next repeat counts
alter table public.mistakes add column if not exists last_tried   date;
alter table public.mistakes add column if not exists tries        int  not null default 0;
alter table public.mistakes add column if not exists similar_seen  int not null default 0;    -- similar questions shown, all sessions
alter table public.mistakes add column if not exists similar_right int not null default 0;    -- similar questions answered right

-- Gap list "1,3": the first repeat opens 1 day after the mistake, the second 3 days after the first correct repeat.
-- The number of entries is also how many correct repeats (on different days) a mistake needs before it clears.
create or replace function public.weak_gaps() returns int[]
language plpgsql stable security definer set search_path=public
as $$
declare raw text:=coalesce(nullif(trim(public.get_setting('weak_gaps','1,3')),''),'1,3'); parts text[]; out int[]:='{}'; x text; n int;
begin
  parts:=string_to_array(regexp_replace(raw,'[^0-9,]','','g'),',');
  foreach x in array parts loop
    if x ~ '^[0-9]{1,2}$' then n:=x::int; if n>=1 and n<=30 then out:=out||n; end if; end if;
  end loop;
  if coalesce(array_length(out,1),0)=0 then out:='{1,3}'; end if;
  if array_length(out,1)>5 then out:=out[1:5]; end if;
  return out;
end $$;

create or replace function public.weak_similar_needed() returns int
language sql stable security definer set search_path=public
as $$ select least(2,greatest(0,coalesce(nullif(regexp_replace(public.get_setting('weak_similar_needed','1'),'[^0-9]','','g'),'')::int,1))) $$;

create or replace function public.mistakes_set_due() returns trigger
language plpgsql set search_path=public
as $$
begin
  if new.next_due is null then new.next_due:=public.planner_op_day(coalesce(new.created_at,now()))+(public.weak_gaps())[1]; end if;
  return new;
end $$;
drop trigger if exists mistakes_set_due_trg on public.mistakes;
create trigger mistakes_set_due_trg before insert on public.mistakes for each row execute function public.mistakes_set_due();

-- Mistakes that already exist: first repeat opens the day after they were made (so most are due right now).
update public.mistakes set next_due=public.planner_op_day(created_at)+1 where next_due is null and status='open';

/* ------------------------------------------------------------------ 2. the rule engine for one repeat attempt (server decides) */
-- p_correct   : did the student get the ORIGINAL question right in this session
-- p_sim_right : how many of the similar questions shown in this session were right
-- p_sim_total : how many similar questions were shown (0 when the AI could not make any)
-- Rules
--   * A repeat only counts on or after next_due. Practising early is allowed but changes nothing, so cramming one sitting cannot clear a mistake.
--   * Wrong: the streak of correct repeats goes back to 0 and the next repeat opens tomorrow.
--   * Right: the streak goes up by one. If it has reached the number of gaps, the mistake is cleared, but only if
--     enough similar questions were right (weak_similar_needed, default 1 of 2). If none could be shown, the original alone decides.
--     If the similar questions were missed, the mistake waits one day and the final repeat is asked again.
--   * A weakness card (all mistakes of one test) disappears when its last mistake clears.
create or replace function public.weakness_retry(p_id bigint, p_correct boolean, p_sim_right int default 0, p_sim_total int default 0) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_op_day(); m public.mistakes; gaps int[]:=public.weak_gaps(); need int:=array_length(public.weak_gaps(),1);
        sneed int:=public.weak_similar_needed(); sr int:=greatest(0,least(coalesce(p_sim_right,0),2)); st int:=greatest(0,least(coalesce(p_sim_total,0),2));
        step int; nd date; cleared boolean:=false; counted boolean:=true; held boolean:=false; why text;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if sr>st then sr:=st; end if;
  select * into m from public.mistakes where id=p_id and user_id=u for update;
  if m.id is null then return jsonb_build_object('error','not_found'); end if;
  if m.status<>'open' then return jsonb_build_object('error','already_cleared','status',m.status); end if;

  if m.next_due is not null and t<m.next_due then
    -- practice only
    update public.mistakes set similar_seen=similar_seen+st, similar_right=similar_right+sr where id=m.id;
    return jsonb_build_object('counted',false,'cleared',false,'step',m.repeat_step,'needed',need,'next_due',m.next_due,'reason','not_due_yet');
  end if;

  if not coalesce(p_correct,false) then
    step:=0; nd:=t+1; why:='wrong';
  else
    step:=m.repeat_step+1;
    if step>=need then
      if st=0 or sr>=sneed then cleared:=true; why:='cleared';
      else step:=need-1; nd:=t+1; held:=true; why:='similar_missed'; end if;
    else
      nd:=t+gaps[step+1]; why:='progress';
    end if;
  end if;

  if cleared then
    update public.mistakes set status='cleared',cleared_at=now(),repeat_step=need,tries=tries+1,last_tried=t,next_due=null,
           similar_seen=similar_seen+st,similar_right=similar_right+sr where id=m.id;
  else
    update public.mistakes set repeat_step=step,next_due=nd,tries=tries+1,last_tried=t,
           similar_seen=similar_seen+st,similar_right=similar_right+sr where id=m.id;
  end if;
  return jsonb_build_object('counted',counted,'cleared',cleared,'held',held,'step',step,'needed',need,'next_due',nd,'reason',why);
end $$;

-- What the student sees on the Weakness page: the rules in force (so the screen never hard-codes them).
create or replace function public.weakness_rules() returns jsonb
language sql stable security definer set search_path=public
as $$ select jsonb_build_object('gaps',to_jsonb(public.weak_gaps()),'needed',array_length(public.weak_gaps(),1),'similar_needed',public.weak_similar_needed(),'today',public.planner_op_day()) $$;

/* ------------------------------------------------------------------ 3. point history: why each point was given or lost */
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
        when s.kind='checkin' then 'You opened ConceptHub on this planner day.'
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

/* ------------------------------------------------------------------ 4. leaderboard views: all time, this week, today */
create or replace function public.leaderboard_v2(p_scope text default 'all') returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=public.planner_op_day(); sc text:=case when p_scope in('all','week','today') then p_scope else 'all' end;
        from_day date:=case sc when 'today' then t when 'week' then t-6 else null end; res jsonb; meid uuid:=u;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if not exists(select 1 from public.profiles where id=u) then return jsonb_build_object('error','profile_missing'); end if;
  with s as (
    select p.id,p.username,p.streak,p.created_at,
           case when sc='all' then p.points else greatest(0,coalesce(a.pts,0)) end as pts
      from public.profiles p
      left join (select user_id,sum(pts) pts from public.lb_events where from_day is not null and day>=from_day and day<=t group by user_id) a on a.user_id=p.id
  ), r as (
    select s.*,row_number() over (order by s.pts desc,s.streak desc,s.created_at asc,s.username asc) as rn from s
  )
  select jsonb_build_object(
    'scope',sc,'from',from_day,'to',t,
    'participants',(select count(*) from r where pts>0),
    'me',(select jsonb_build_object('username',m.username,'points',m.pts,'streak',m.streak,'rank',m.rn,
            'behind_by',(select (n.pts-m.pts) from r n where n.rn=m.rn-1),'behind_user',(select n.username from r n where n.rn=m.rn-1),
            'lead_over_next',(select (m.pts-n.pts) from r n where n.rn=m.rn+1 and n.pts>0)) from r m where m.id=meid),
    'top',(select coalesce(jsonb_agg(jsonb_build_object('rank',x.rn,'username',x.username,'points',x.pts,'streak',x.streak,'you',x.id=meid) order by x.rn),'[]'::jsonb) from (select * from r where pts>0 order by rn limit 50) x),
    'week',(select coalesce(jsonb_agg(jsonb_build_object('d',to_char(g,'Dy'),'p',coalesce(w.p,0)) order by g),'[]'::jsonb) from generate_series(t-6,t,'1 day') g left join (select day,sum(pts) p from public.lb_events where user_id=u and day>=t-6 group by day) w on w.day=g::date),
    'today',(select coalesce(sum(pts),0) from public.lb_events where user_id=u and day=t),
    'rules',jsonb_build_object('plan',coalesce(nullif(public.get_setting('pts_plan','10'),'')::numeric,10),'checkin',coalesce(nullif(public.get_setting('pts_checkin','1'),'')::numeric,1),
      'ai',coalesce(nullif(public.get_setting('pts_ai','0.5'),'')::numeric,0.5),'miss',-coalesce(nullif(public.get_setting('pts_miss','2'),'')::numeric,2)),
    'tiebreak','points, then streak, then earliest sign-up, then username') into res;
  return res;
end $$;

/* ------------------------------------------------------------------ 5. permissions */
revoke all on function public.weakness_retry(bigint,boolean,int,int), public.weakness_rules(), public.point_history(int,bigint), public.leaderboard_v2(text) from public, anon;
grant execute on function public.weakness_retry(bigint,boolean,int,int), public.weakness_rules(), public.point_history(int,bigint), public.leaderboard_v2(text) to authenticated;
revoke all on function public.weak_gaps(), public.weak_similar_needed() from public, anon;
grant execute on function public.weak_gaps(), public.weak_similar_needed() to authenticated;

commit;

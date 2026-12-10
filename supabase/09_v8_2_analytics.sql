-- ConceptHub v8.2: server-verified analytics numbers. RUN ONCE after 08_v8_1_operational_day_and_security.sql (safe to run twice).
-- Adds richer daily snapshots (per-task state, time by learn/practice/test/revision, deferred/partial/missed counts) and ONE call that returns
-- a date range of snapshots for the Analytics page. Finished days are frozen: a day's record is rebuilt once into the new format from the same
-- immutable inputs (closed plan rows, verified completions, timer sessions) and is never changed again.
-- Nothing here guesses study time: unfinished tasks contribute only the seconds their timer really ran.
begin;

create or replace function public._task_bucket(p_type text) returns text language sql immutable as $$
  select case when p_type in ('theory','mindmap') then 'learn' when p_type in ('pyq','sample') then 'practice'
              when p_type in ('quiz','mock') then 'test' when p_type in ('revise','fix') then 'revision' else 'other' end $$;

create or replace function public.day_snapshot_calc(p_user uuid, p_day date) returns jsonb
language plpgsql stable security definer set search_path=public
as $$
declare pl jsonb; r record; planned_n int:=0; planned_m int:=0; done_n int:=0; done_m int:=0; secs_done int:=0; secs_part int:=0;
        tl jsonb:='[]'::jsonb; chap jsonb:='{}'::jsonb; bt jsonb:='{}'::jsonb; cid text; cur int; stt text; esc text; b text; om int; ty text; secs int;
        live boolean:=(p_day=public.planner_op_day()); dayend timestamptz:=public.planner_day_start(p_day+1);
        c_def int:=0; c_part int:=0; c_miss int:=0; c_pend int:=0; c_emg int:=0;
begin
  select tasks into pl from public.plans where user_id=p_user and day=p_day;
  if pl is null or jsonb_typeof(pl)<>'array' then return null; end if;
  for r in
    select t, tc.real_secs as rs, (tc.task_id is not null) as is_done
      from jsonb_array_elements(pl) t
      left join public.task_completions tc on tc.user_id=p_user and tc.task_id=t->>'id' and tc.day=p_day
     where coalesce(t->>'type','')<>'break'
  loop
    om:=coalesce(nullif(r.t->>'orig','')::numeric,nullif(r.t->>'mins','')::numeric,0)::int;
    ty:=coalesce(r.t->>'type',r.t->>'kind',''); b:=public._task_bucket(ty);
    cid:=coalesce(nullif(r.t->>'chapter_id',''),'none');
    planned_n:=planned_n+1; planned_m:=planned_m+om;
    cur:=0; esc:=null;
    if r.is_done then
      done_n:=done_n+1; done_m:=done_m+om; secs:=coalesce(r.rs,0); secs_done:=secs_done+secs; stt:='done';
    else
      select coalesce(sum(least(greatest(0,extract(epoch from (coalesce(ended_at,least(now(),dayend))-started_at))::int),mins*60)),0) into cur
        from public.focus_sessions where user_id=p_user and day=p_day and task_id=r.t->>'id' and status in ('running','escaped','closed');
      select u.kind into esc from public.unlocks u where u.user_id=p_user and u.day=p_day and u.task_id=r.t->>'id' and u.status in('auto','approved') order by u.id limit 1;
      secs:=cur; secs_part:=secs_part+cur;
      stt:=case when esc='emergency' then 'emergency' when esc='later' then 'deferred' when cur>0 then 'partial' when live then 'pending' else 'missed' end;
      if stt='emergency' then c_emg:=c_emg+1; elsif stt='deferred' then c_def:=c_def+1; elsif stt='partial' then c_part:=c_part+1; elsif stt='pending' then c_pend:=c_pend+1; else c_miss:=c_miss+1; end if;
    end if;
    if secs>0 then chap:=jsonb_set(chap,array[cid],to_jsonb(coalesce((chap->>cid)::int,0)+secs),true); end if;
    bt:=jsonb_set(bt,array[b],jsonb_build_object('planned_mins',coalesce((bt->b->>'planned_mins')::int,0)+om,'actual_secs',coalesce((bt->b->>'actual_secs')::int,0)+secs),true);
    tl:=tl||jsonb_build_array(jsonb_build_object('id',r.t->>'id','title',left(coalesce(r.t->>'title',''),120),'type',ty,'subject',r.t->>'subject','chapter_id',nullif(r.t->>'chapter_id',''),'mins',om,'state',stt,'secs',secs));
  end loop;
  return jsonb_build_object('v',2,'day',p_day,'planned_tasks',planned_n,'planned_mins',planned_m,'done_tasks',done_n,'done_planned_mins',done_m,
    'actual_secs_completed',secs_done,'actual_secs_partial',secs_part,'tasks',tl,'chapter_secs',chap,'by_type',bt,
    'counts',jsonb_build_object('done',done_n,'partial',c_part,'deferred',c_def,'emergency',c_emg,'missed',c_miss,'pending',c_pend),
    'missed',(select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements(tl) x where x->>'state' in ('missed','partial','deferred','emergency')));
end $$;
revoke all on function public.day_snapshot_calc(uuid,date) from public, anon, authenticated;

-- One call for a range of planner days: frozen rows for finished days (upgraded to format 2 once), live numbers for the active day.
create or replace function public.analytics_days(p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); act date:=public.planner_op_day(); d date; s jsonb; out jsonb:='[]'::jsonb; lo date; hi date; fz jsonb;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  perform public.planner_finalise();
  lo:=greatest(p_from, act-120); hi:=least(p_to, act);
  for d in select p.day from public.plans p where p.user_id=u and p.day between lo and hi order by p.day loop
    if d<act then
      select data into fz from public.day_snapshots where user_id=u and day=d;
      if fz is not null and (fz->>'v')='2' then s:=fz;
      else s:=public.day_snapshot_calc(u,d);
        if s is not null then insert into public.day_snapshots(user_id,day,data) values(u,d,s) on conflict (user_id,day) do update set data=excluded.data where (public.day_snapshots.data->>'v') is distinct from '2'; end if;
      end if;
      if s is not null then out:=out||jsonb_build_array(s||jsonb_build_object('frozen',true)); end if;
    else
      s:=public.day_snapshot_calc(u,d); if s is not null then out:=out||jsonb_build_array(s||jsonb_build_object('frozen',false)); end if;
    end if;
  end loop;
  return jsonb_build_object('days',out,'active_day',act,'server_now',now(),
    'attempts',(select coalesce(jsonb_agg(jsonb_build_object('day',public.planner_op_day(a.created_at),'kind',a.kind,'score',a.score_pct,'counted',a.counted,'late',a.late)),'[]'::jsonb)
                  from public.attempts a where a.user_id=u and a.kind in ('quiz','mock') and public.planner_op_day(a.created_at) between lo and hi));
end $$;
grant execute on function public.analytics_days(date,date) to authenticated;
revoke all on function public.analytics_days(date,date) from anon;

commit;

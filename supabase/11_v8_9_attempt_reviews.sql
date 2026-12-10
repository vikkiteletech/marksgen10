-- v8.9: every quiz / mock attempt keeps its own question-by-question review
-- (right, wrong, skipped, with the explanation). Run once, after 10_v8_3_weakness_and_leaderboard.sql.
-- Safe to run twice. Old attempts keep working; they just have no saved review.

create table if not exists public.attempt_reviews (
  attempt_id bigint primary key references public.attempts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  review jsonb not null default '[]'::jsonb,
  written jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists attempt_reviews_user_idx on public.attempt_reviews(user_id);
alter table public.attempt_reviews enable row level security;
drop policy if exists attempt_reviews_read on public.attempt_reviews;
create policy attempt_reviews_read on public.attempt_reviews for select to authenticated using (user_id=auth.uid() or public.is_admin());
revoke insert, update, delete on public.attempt_reviews from authenticated, anon;
grant select on public.attempt_reviews to authenticated;

-- quiz_submit: same as 08, plus 'status' (right / wrong / skipped) on each question and the saved review.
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
    rev:=rev||jsonb_build_object('id',r.id,'q',r.q,'options',r.options,'answer',r.answer,'picked',pk,'why',r.why,'topic',r.topic,'ok',ok,'status',case when pk<0 then 'skipped' when ok then 'right' else 'wrong' end,'marks',mk,'case_text',r.case_text,'qtype',r.qtype);
  end loop;
  if t+wmax=0 then delete from public.attempts where id=aid; return jsonb_build_object('error','empty'); end if;
  update public.attempts set correct=c,total=t+wmax,score_pct=round(c*100.0/(t+wmax),1),topics=tp,mcq_got=c,mcq_max=t,written_n=wn,written_max=wmax where id=aid;
  update public.assessment_sessions set status='submitted',attempt_id=aid where id=s.id;
  insert into public.attempt_reviews(attempt_id,user_id,review,written) values(aid,u,rev,wl) on conflict (attempt_id) do update set review=excluded.review,written=excluded.written;
  return jsonb_build_object('attempt_id',aid,'score_pct',round(c*100.0/(t+wmax),1),'correct',c,'total',t+wmax,'mcq_got',c,'mcq_max',t,'review',rev,'written',wl,'written_max',wmax,'topics',tp,'chapter_id',chid,'subject',v_subject,'level',lvl,'title',ttl,'late',is_late,'seconds',secs);
end $$;
grant execute on function public.quiz_submit(text,bigint,jsonb,int) to authenticated;

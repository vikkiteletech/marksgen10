-- ConceptHub v7.2: all question types in quizzes/mocks, upload-your-answer marking, answer-writing analytics.
-- Safe to run more than once. Run it in Supabase -> SQL Editor AFTER 01 to 05.

-- 1. Question bank: MCQ / numerical / case-based (options) and written (no options, marked by AI)
alter table public.qbank alter column options drop not null;
alter table public.qbank alter column answer drop not null;
alter table public.qbank drop constraint if exists qbank_answer_check;
alter table public.qbank add constraint qbank_answer_check check (answer is null or answer between 0 and 3);
alter table public.qbank add column if not exists marks int not null default 1;
alter table public.qbank add column if not exists case_text text;
alter table public.qbank add column if not exists model_answer text;
alter table public.qbank add column if not exists steps jsonb;          -- [{"s":"Writes the formula","m":1},...] CBSE step marking scheme

-- 2. Attempts remember how the marks split between auto-marked and AI-marked questions
alter table public.attempts add column if not exists mcq_got int not null default 0;
alter table public.attempts add column if not exists mcq_max int not null default 0;
alter table public.attempts add column if not exists written_n int not null default 0;
alter table public.attempts add column if not exists written_max int not null default 0;

-- 3. Answer-writing reviews (one row per attempt)
create table if not exists public.answer_reviews (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  attempt_id bigint references public.attempts(id) on delete cascade,
  source text not null,                       -- quiz | mock | aiquiz | aimock
  ref_id bigint,
  title text,
  subject text,
  chapter_id bigint references public.chapters(id) on delete set null,
  level text,
  marks_got numeric(6,1) not null default 0,
  marks_max numeric(6,1) not null default 0,
  summary text,
  tips jsonb not null default '[]'::jsonb,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists answer_reviews_attempt_uq on public.answer_reviews(attempt_id) where attempt_id is not null;
create index if not exists answer_reviews_user_idx on public.answer_reviews(user_id,created_at desc);
alter table public.answer_reviews enable row level security;
drop policy if exists ar_read on public.answer_reviews;
create policy ar_read on public.answer_reviews for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists ar_ai_ins on public.answer_reviews;
create policy ar_ai_ins on public.answer_reviews for insert to authenticated with check(user_id=auth.uid() and source in('aiquiz','aimock'));
drop policy if exists ar_ai_upd on public.answer_reviews;
create policy ar_ai_upd on public.answer_reviews for update to authenticated using(user_id=auth.uid() and source in('aiquiz','aimock')) with check(user_id=auth.uid() and source in('aiquiz','aimock'));
drop policy if exists ar_del on public.answer_reviews;
create policy ar_del on public.answer_reviews for delete to authenticated using(user_id=auth.uid());
grant select,insert,update,delete on public.answer_reviews to authenticated;
grant usage,select on sequence public.answer_reviews_id_seq to authenticated;

-- 4. Overall AI analysis of a student's answer writing, one row per filter (all | aiquiz | aimock | quiz | mock), cached
create table if not exists public.writing_overall (
  user_id uuid not null references public.profiles(id) on delete cascade,
  scope text not null default 'all',
  based_on int not null default 0,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key(user_id,scope)
);
alter table public.writing_overall enable row level security;
drop policy if exists wo_all on public.writing_overall;
create policy wo_all on public.writing_overall for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,update,delete on public.writing_overall to authenticated;

-- 5. Student-facing question loader: never returns answers, model answers or marking steps
create or replace function public.quiz_start(p_kind text,p_id bigint) returns jsonb
language plpgsql stable security definer set search_path=public
as $$
begin
  if auth.uid() is null then return '[]'::jsonb; end if;
  if p_kind not in('quiz','mock') then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'q',q,'options',options,'topic',topic,'qtype',qtype,'marks',marks,'case_text',case_text,'written',(options is null)) order by pos,id),'[]'::jsonb)
          from public.qbank where kind=p_kind and parent_id=p_id);
end $$;

-- 6. Submit: options-based questions are scored here by marks; written ones are listed for AI marking
create or replace function public.quiz_submit(p_kind text,p_id bigint,p_picks jsonb,p_secs int) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); r record; pk int; ok boolean; c int:=0; t int:=0; wn int:=0; wmax int:=0; rev jsonb:='[]'::jsonb; wl jsonb:='[]'::jsonb; aid bigint; v_subject text; chid bigint; lvl text; ttl text; cnt boolean; tp jsonb:='{}'::jsonb; k text; mk int;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if p_kind='quiz' then select subject,chapter_id,level,title,counts into v_subject,chid,lvl,ttl,cnt from public.quizzes where id=p_id;
  elsif p_kind='mock' then select subject,chapter_id,case when kind='full' then 'Full' else 'Chapter' end,title,counts into v_subject,chid,lvl,ttl,cnt from public.mocks where id=p_id;
  else return jsonb_build_object('error','kind'); end if;
  if v_subject is null then return jsonb_build_object('error','missing'); end if;
  insert into public.attempts(user_id,kind,ref_id,chapter_id,subject,level,title,counted,seconds)
  values(u,p_kind,p_id,chid,v_subject,lvl,ttl,coalesce(cnt,false),greatest(0,least(coalesce(p_secs,0),86400))) returning id into aid;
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
  return jsonb_build_object('attempt_id',aid,'score_pct',round(c*100.0/(t+wmax),1),'correct',c,'total',t+wmax,'mcq_got',c,'mcq_max',t,'review',rev,'written',wl,'written_max',wmax,'topics',tp,'chapter_id',chid,'subject',v_subject,'level',lvl,'title',ttl);
end $$;

-- 7. Server-only: store one AI-marked written answer and refresh the attempt's score (called by api/ai.js with the service-role key)
create or replace function public.apply_written_item(p_attempt bigint,p_user uuid,p_item jsonb) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare a public.attempts; rv public.answer_reviews; its jsonb; got numeric; mx numeric; cor int; tot int;
begin
  select * into a from public.attempts where id=p_attempt and user_id=p_user for update;
  if not found then return jsonb_build_object('error','attempt'); end if;
  insert into public.answer_reviews(user_id,attempt_id,source,ref_id,title,subject,chapter_id,level)
  values(p_user,a.id,a.kind,a.ref_id,a.title,a.subject,a.chapter_id,a.level) on conflict do nothing;
  select * into rv from public.answer_reviews where attempt_id=a.id for update;
  its:=coalesce((select jsonb_agg(x order by (x->>'qid')) from jsonb_array_elements(rv.items) x where (x->>'qid') is distinct from (p_item->>'qid')),'[]'::jsonb)||jsonb_build_array(p_item);
  select coalesce(sum((x->>'got')::numeric),0),coalesce(sum((x->>'marks')::numeric),0) into got,mx from jsonb_array_elements(its) x;
  update public.answer_reviews set items=its,marks_got=got,marks_max=mx,updated_at=now() where id=rv.id;
  cor:=a.mcq_got+floor(got+0.5)::int; tot:=a.mcq_max+a.written_max;
  update public.attempts set correct=cor,total=tot,score_pct=case when tot>0 then round(cor*100.0/tot,1) else 0 end where id=a.id;
  return jsonb_build_object('score_pct',case when tot>0 then round(cor*100.0/tot,1) else 0 end,'correct',cor,'total',tot,
    'marked',jsonb_array_length(its),'of',a.written_n,'done',jsonb_array_length(its)>=a.written_n,'marks_got',got,'marks_max',mx);
end $$;
revoke all on function public.apply_written_item(bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.apply_written_item(bigint,uuid,jsonb) to service_role;

-- 8. The service role needs to read the hidden marking data
grant select on public.qbank to service_role;
grant select on public.attempts to service_role;

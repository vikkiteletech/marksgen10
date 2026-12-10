-- ConceptHub v10: Telegram bot upgrade (daily quiz, nudges, revisions, weekly report, downloads library,
-- subject alerts, payment notices) + Mini App guest limits keyed on the Telegram id.
-- Run ONCE in Supabase > SQL Editor, after files 01-14. Safe to run twice. Never deletes student data.
-- Needs 13_telegram.sql and 14_guest_access.sql to have been run first.

begin;

/* ---------------------------------------------------------------- tg_users: new per-student settings */
alter table public.tg_users
  add column if not exists subjects        text[]  not null default '{}',     -- subjects the student wants alerts for
  add column if not exists remind_quiz     int     check (remind_quiz between 0 and 23),  -- IST hour of the daily quiz, null = off
  add column if not exists remind_revision boolean not null default true,     -- "N revisions due" at 4 PM IST
  add column if not exists night_nudge     boolean not null default true,     -- 9 PM IST streak / rank nudge
  add column if not exists weekly_report   boolean not null default true,     -- Sunday 7 PM IST
  add column if not exists last_quiz       date,
  add column if not exists last_revision   date,
  add column if not exists last_nudge      date,
  add column if not exists last_weekly     date,
  add column if not exists quiz_streak     int     not null default 0,
  add column if not exists quiz_best       int     not null default 0,
  add column if not exists quiz_day        date,                              -- last day a quiz question was answered
  add column if not exists save_downloads  boolean not null default true,     -- copy every download into the chat
  add column if not exists dl_window       timestamptz,
  add column if not exists dl_count        int     not null default 0,
  add column if not exists doubt_busy      timestamptz,
  add column if not exists last_cheer      date;                              -- 'whole plan done' message sent on this day

alter table public.tg_broadcasts add column if not exists subject text;

/* ---------------------------------------------------------------- daily quiz polls */
create table if not exists public.tg_quiz_polls (
  poll_id    text primary key,
  tg_id      bigint not null references public.tg_users(tg_id) on delete cascade,
  qbank_id   bigint,
  chapter_id bigint,
  subject    text,
  correct    int  not null,
  day        date not null,
  answered   boolean not null default false,
  picked     int,
  is_right   boolean,
  created_at timestamptz not null default now()
);
create index if not exists tg_quiz_polls_user_idx on public.tg_quiz_polls(tg_id, created_at desc);

/* ---------------------------------------------------------------- downloads library (one row per student per file) */
create table if not exists public.tg_downloads (
  tg_id      bigint not null references public.tg_users(tg_id) on delete cascade,
  pdf_id     bigint not null references public.pdfs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tg_id, pdf_id)
);
create index if not exists tg_downloads_recent_idx on public.tg_downloads(tg_id, created_at desc);

alter table public.tg_quiz_polls enable row level security;
alter table public.tg_downloads  enable row level security;
revoke all on public.tg_quiz_polls, public.tg_downloads from anon, authenticated;

/* ---------------------------------------------------------------- "payment approved" notices: only NEW approvals are announced */
-- Existing rows are marked as already announced (default true while adding), then the default flips to false.
alter table public.payments add column if not exists tg_notified boolean not null default true;
alter table public.payments alter column tg_notified set default false;
update public.payments set tg_notified = false where status = 'pending';   -- pending ones are announced when they get approved

/* ---------------------------------------------------------------- settings */
insert into public.settings(key,value) values ('tg_auto_pdf_alerts','no'), ('tg_banner_url','')
on conflict(key) do nothing;

/* ---------------------------------------------------------------- Mini App guests: also count by verified Telegram id */
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.guest_ai_usage'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%scope%'
  loop
    execute 'alter table public.guest_ai_usage drop constraint ' || quote_ident(c);
  end loop;
  alter table public.guest_ai_usage add constraint guest_ai_usage_scope_check check (scope in ('gid','ip','tg'));
end $$;

drop function if exists public.guest_ai_check(text, text, text, int);
drop function if exists public.guest_ai_use(text, text, text);

-- Same rules as file 14 (1 try per tool per day, India calendar day) plus a third key: the verified Telegram id.
-- Old callers that do not pass p_tg keep working (p_tg defaults to '').
create or replace function public.guest_ai_check(p_gid text, p_ip text, p_kind text, p_ip_cap int default 20, p_tg text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date; g int; i int; t int;
begin
  if coalesce(p_gid,'') = '' or coalesce(p_kind,'') = '' then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  select n into g from public.guest_ai_usage where day = d and kind = p_kind and scope = 'gid' and k = p_gid;
  if coalesce(g,0) >= 1 then return jsonb_build_object('ok', false, 'why', 'gid'); end if;
  if coalesce(p_tg,'') <> '' then
    select n into t from public.guest_ai_usage where day = d and kind = p_kind and scope = 'tg' and k = p_tg;
    if coalesce(t,0) >= 1 then return jsonb_build_object('ok', false, 'why', 'tg'); end if;
  end if;
  if coalesce(p_ip,'') <> '' then
    select n into i from public.guest_ai_usage where day = d and kind = p_kind and scope = 'ip' and k = p_ip;
    if coalesce(i,0) >= greatest(1, coalesce(p_ip_cap, 20)) then return jsonb_build_object('ok', false, 'why', 'ip'); end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.guest_ai_use(p_gid text, p_ip text, p_kind text, p_tg text default '')
returns void language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if coalesce(p_gid,'') = '' or coalesce(p_kind,'') = '' then return; end if;
  insert into public.guest_ai_usage(day, kind, scope, k, n) values (d, p_kind, 'gid', p_gid, 1)
    on conflict (day, kind, scope, k) do update set n = public.guest_ai_usage.n + 1;
  if coalesce(p_tg,'') <> '' then
    insert into public.guest_ai_usage(day, kind, scope, k, n) values (d, p_kind, 'tg', p_tg, 1)
      on conflict (day, kind, scope, k) do update set n = public.guest_ai_usage.n + 1;
  end if;
  if coalesce(p_ip,'') <> '' then
    insert into public.guest_ai_usage(day, kind, scope, k, n) values (d, p_kind, 'ip', p_ip, 1)
      on conflict (day, kind, scope, k) do update set n = public.guest_ai_usage.n + 1;
  end if;
  if random() < 0.02 then delete from public.guest_ai_usage where day < d - 7; end if;
end $$;

revoke all on function public.guest_ai_check(text, text, text, int, text) from public, anon, authenticated;
revoke all on function public.guest_ai_use(text, text, text, text)        from public, anon, authenticated;
grant execute on function public.guest_ai_check(text, text, text, int, text) to service_role;
grant execute on function public.guest_ai_use(text, text, text, text)        to service_role;

/* ---------------------------------------------------------------- helpers for the bot (service role only, read-only) */

-- how many open mistakes are due for a repeat today, per student (same rule as the website: next_due is null or <= planner day)
create or replace function public.tg_due_counts(p_day date, p_ids uuid[]) returns jsonb
language sql security definer set search_path = public stable as $$
  select coalesce(jsonb_object_agg(user_id::text, n), '{}'::jsonb)
  from (select user_id, count(*)::int n from public.mistakes
         where status = 'open' and user_id = any(p_ids) and (next_due is null or next_due <= p_day)
         group by user_id) x
$$;

-- who is just above this student on the all-time board (same ordering as tg_leaderboard)
create or replace function public.tg_rival(p_user uuid) returns jsonb
language sql security definer set search_path = public stable as $$
  with r as (
    select id, username, points, row_number() over (order by points desc, streak desc, created_at asc, username asc) rn from public.profiles
  )
  select coalesce((
    select jsonb_build_object('rank', me.rn, 'points', me.points,
             'above', (select a.username from r a where a.rn = me.rn - 1),
             'gap',   (select a.points - me.points from r a where a.rn = me.rn - 1))
      from r me where me.id = p_user), '{}'::jsonb)
$$;

-- last 7 planner days for the Sunday report
create or replace function public.tg_week_report(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public stable as $$
declare t date := public.planner_op_day(); secs int; done int; wk jsonb;
begin
  select coalesce(sum(seconds), 0) into secs from public.study_time where user_id = p_user and day between t - 6 and t;
  select count(*) into done from public.task_completions where user_id = p_user and day between t - 6 and t;
  select jsonb_build_object('chapter', c.name, 'subject', c.subject, 'n', x.n) into wk
    from (select chapter_id, count(*) n from public.mistakes where user_id = p_user and status = 'open' and chapter_id is not null
           group by chapter_id order by count(*) desc limit 1) x
    join public.chapters c on c.id = x.chapter_id;
  return jsonb_build_object('study_secs', secs, 'tasks_done', done, 'weakest', wk);
end $$;

revoke all on function public.tg_due_counts(date, uuid[]), public.tg_rival(uuid), public.tg_week_report(uuid) from public, anon, authenticated;
grant execute on function public.tg_due_counts(date, uuid[]), public.tg_rival(uuid), public.tg_week_report(uuid) to service_role;

commit;

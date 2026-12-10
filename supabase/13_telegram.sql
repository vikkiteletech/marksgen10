-- ConceptHub v9.4: Telegram bot + Mini App
-- Run ONCE in Supabase > SQL Editor, after files 01-12. Safe to run twice.
-- These tables are only ever touched by the server (service role). No browser policies are created on purpose.

begin;

create table if not exists public.tg_users (
  tg_id            bigint primary key,
  user_id          uuid unique references public.profiles(id) on delete set null,   -- set when the student links their ConceptHub account
  first_name       text,
  username         text,
  ref_code         text unique not null default substr(md5(random()::text || clock_timestamp()::text), 1, 8),
  ref_by           bigint references public.tg_users(tg_id) on delete set null,
  ref_rewarded     boolean not null default false,
  premium_waitlist boolean not null default false,
  blocked          boolean not null default false,
  remind_morning   int check (remind_morning between 0 and 23),                      -- IST hour, null = off
  remind_evening   int check (remind_evening between 0 and 23),
  last_morning     date,
  last_evening     date,
  created_at       timestamptz not null default now(),
  linked_at        timestamptz,
  last_seen        timestamptz not null default now()
);
create index if not exists tg_users_ref_by_idx on public.tg_users(ref_by);
create index if not exists tg_users_remind_idx on public.tg_users(remind_morning, remind_evening) where user_id is not null and not blocked;

create table if not exists public.tg_broadcasts (
  id          bigserial primary key,
  body        text not null,
  btn_label   text,
  btn_url     text,
  audience    text not null default 'all' check (audience in ('all','linked','waitlist')),
  status      text not null default 'draft' check (status in ('draft','sending','done','cancelled')),
  cursor      bigint not null default 0,          -- last tg_id already handled
  sent        int not null default 0,
  failed      int not null default 0,
  created_by  bigint,
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);

alter table public.tg_users enable row level security;
alter table public.tg_broadcasts enable row level security;
revoke all on public.tg_users, public.tg_broadcasts from anon, authenticated;
revoke all on sequence public.tg_broadcasts_id_seq from anon, authenticated;

-- default settings (edit them in Admin > Settings, or directly in the settings table)
insert into public.settings(key,value) values ('tg_ref_points','5'), ('tg_ref_max','50'), ('tg_auto_alerts','no')
on conflict(key) do nothing;

/* ---------------------------------------------------------------- leaderboard for the bot (same ranking rules as leaderboard_v2) */
create or replace function public.tg_leaderboard(p_scope text default 'all', p_user uuid default null, p_limit int default 10) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare sc text:=case when p_scope in('all','week','today') then p_scope else 'all' end;
        t date:=public.planner_op_day();
        from_day date; res jsonb; lim int:=greatest(1,least(coalesce(p_limit,10),25));
begin
  from_day := case sc when 'today' then t when 'week' then t-6 else null end;
  with s as (
    select p.id,p.username,p.streak,p.created_at,
           case when sc='all' then p.points else greatest(0,coalesce(a.pts,0)) end as pts
      from public.profiles p
      left join (select user_id,sum(pts) pts from public.lb_events where from_day is not null and day>=from_day and day<=t group by user_id) a on a.user_id=p.id
  ), r as (
    select s.*,row_number() over (order by s.pts desc,s.streak desc,s.created_at asc,s.username asc) as rn from s
  )
  select jsonb_build_object(
    'scope',sc,
    'participants',(select count(*) from r where pts>0),
    'me',(select jsonb_build_object('username',m.username,'points',m.pts,'streak',m.streak,'rank',m.rn) from r m where m.id=p_user),
    'top',(select coalesce(jsonb_agg(jsonb_build_object('rank',x.rn,'username',x.username,'points',x.pts,'streak',x.streak,'you',coalesce(x.id=p_user,false)) order by x.rn),'[]'::jsonb)
             from (select * from r where pts>0 order by rn limit lim) x)
  ) into res;
  return res;
end $$;

/* ---------------------------------------------------------------- referral reward (once per invited person, called when they link an account) */
create or replace function public.tg_reward_referral(p_tg bigint) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare me public.tg_users; rf public.tg_users; pts numeric; cap int; done int;
begin
  select * into me from public.tg_users where tg_id=p_tg for update;
  if me.tg_id is null or me.ref_by is null or me.user_id is null or me.ref_rewarded then return jsonb_build_object('rewarded',false); end if;
  select * into rf from public.tg_users where tg_id=me.ref_by;
  if rf.tg_id is null or rf.user_id is null or rf.user_id=me.user_id then return jsonb_build_object('rewarded',false); end if;
  pts := coalesce(nullif(public.get_setting('tg_ref_points','5'),'')::numeric, 5);
  cap := coalesce(nullif(public.get_setting('tg_ref_max','50'),'')::int, 50);
  select count(*) into done from public.tg_users where ref_by=rf.tg_id and ref_rewarded;
  update public.tg_users set ref_rewarded=true where tg_id=p_tg;                       -- mark first so it can never be paid twice
  if done >= cap or pts <= 0 then return jsonb_build_object('rewarded',false,'capped',true); end if;
  perform public.lb_add(rf.user_id, (now() at time zone 'Asia/Kolkata')::date, 'referral', p_tg::text, pts);
  return jsonb_build_object('rewarded',true,'pts',pts,'referrer_tg',rf.tg_id);
end $$;

revoke all on function public.tg_leaderboard(text,uuid,int), public.tg_reward_referral(bigint) from public, anon, authenticated;
grant execute on function public.tg_leaderboard(text,uuid,int), public.tg_reward_referral(bigint) to service_role;

commit;

-- Optional (alternative to cron-job.org): run the bot's scheduler from inside Supabase every minute.
-- 1) Dashboard > Database > Extensions: enable pg_cron and pg_net.
-- 2) Replace YOUR-SITE and YOUR_CRON_SECRET, then run:
--
-- select cron.schedule('tg-tick', '* * * * *', $$
--   select net.http_post(
--     url := 'https://YOUR-SITE/api/tg-cron',
--     headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','YOUR_CRON_SECRET'),
--     body := '{}'::jsonb);
-- $$);

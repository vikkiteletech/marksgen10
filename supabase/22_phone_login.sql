-- Run once in Supabase SQL Editor, after 20_wa_verify.sql
begin;
create table if not exists public.phone_login_otps(
  phone text primary key, code text not null, tries int not null default 0,
  sent_at timestamptz not null default now());
alter table public.phone_login_otps enable row level security;
revoke all on public.phone_login_otps from anon, authenticated;
grant all on public.phone_login_otps to service_role;
commit;

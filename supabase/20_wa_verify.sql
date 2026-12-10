-- Run once in Supabase SQL Editor (after 03_whatsapp_channel_gate.sql).
begin;
alter table public.profiles
  add column if not exists verified_phone text,
  add column if not exists phone_verified_at timestamptz;
create unique index if not exists profiles_verified_phone_key on public.profiles(verified_phone);

create table if not exists public.phone_otps(
  user_id uuid primary key references public.profiles(id) on delete cascade,
  phone text not null, code text not null, tries int not null default 0,
  sent_at timestamptz not null default now());
alter table public.phone_otps enable row level security;
revoke all on public.phone_otps from anon, authenticated;

create or replace function public.request_phone_otp(p_phone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); c text;
begin
  if u is null then return '{"error":"login"}'; end if;
  if p_phone is null or p_phone !~ '^[6-9][0-9]{9}$' then return '{"error":"phone"}'; end if;
  if exists(select 1 from profiles where verified_phone = p_phone and id <> u) then return '{"error":"taken"}'; end if;
  if exists(select 1 from phone_otps where user_id = u and sent_at > now() - interval '30 seconds') then return '{"error":"wait"}'; end if;
  c := lpad(floor(random() * 1000000)::int::text, 6, '0');
  insert into phone_otps(user_id, phone, code) values(u, p_phone, c)
    on conflict (user_id) do update set phone = excluded.phone, code = excluded.code, tries = 0, sent_at = now();
  return jsonb_build_object('code', c);
end $$;

create or replace function public.confirm_phone_otp(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); o phone_otps;
begin
  select * into o from phone_otps where user_id = u for update;
  if not found or o.sent_at < now() - interval '5 minutes' or o.tries >= 5 then return '{"error":"expired"}'; end if;
  if o.code is distinct from p_code then
    update phone_otps set tries = tries + 1 where user_id = u; return '{"error":"wrong"}';
  end if;
  begin
    update profiles set verified_phone = o.phone, phone_verified_at = now() where id = u;
  exception when unique_violation then return '{"error":"taken"}';
  end;
  delete from phone_otps where user_id = u;
  return '{"ok":true}';
end $$;

create or replace function public.verified_usernames() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(username), '{}') from profiles where phone_verified_at is not null $$;

revoke all on function public.request_phone_otp(text), public.confirm_phone_otp(text), public.verified_usernames() from public, anon;
grant execute on function public.request_phone_otp(text), public.confirm_phone_otp(text), public.verified_usernames() to authenticated;
commit;

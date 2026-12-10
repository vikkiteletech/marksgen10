-- ConceptHub v5.8: one-time WhatsApp channel invite status.
-- Run once in Supabase SQL Editor AFTER the existing v5.7 fresh install.
-- This is an additive migration; do not re-run 01_fresh_install.sql.

begin;

alter table public.profiles
  add column if not exists whatsapp_joined boolean not null default false,
  add column if not exists whatsapp_joined_at timestamptz;

create or replace function public.mark_whatsapp_joined()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'You must be signed in to save WhatsApp channel status.';
  end if;

  update public.profiles
     set whatsapp_joined = true,
         whatsapp_joined_at = coalesce(whatsapp_joined_at, now())
   where id = v_user;

  if not found then
    raise exception 'Student profile not found.';
  end if;

  return true;
end;
$$;

revoke all on function public.mark_whatsapp_joined() from public;
revoke all on function public.mark_whatsapp_joined() from anon;
grant execute on function public.mark_whatsapp_joined() to authenticated;

commit;

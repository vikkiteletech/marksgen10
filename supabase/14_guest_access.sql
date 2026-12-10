-- ConceptHub v9.5: guest (not logged in) access + new Telegram bot link
-- Run ONCE in Supabase > SQL Editor, after files 01-13. Safe to run twice. Never drops or deletes student data.
--
-- What this does
--   1. Guests may download FREE study PDFs (the pdfs bucket was login-only before).
--      Paid PDFs still need an approved payment. Chapter practice papers (PYQ / Sample papers that belong to
--      a chapter) stay locked behind the chapter's theory, exactly like for logged-in students.
--   2. Guests get 1 free AI try per tool per day. The count lives in a new server-only table; the browser can never touch it.
--   3. Lets the server read the shared AI cache on behalf of a guest.
--   4. Points the website at the new Telegram bot (YOUR_BOT_USERNAME).

begin;

/* ---------------------------------------------------------------- 1. free PDFs for guests */
drop policy if exists ch_pdf_storage_read_guest on storage.objects;
create policy ch_pdf_storage_read_guest on storage.objects for select to anon using(
  bucket_id='pdfs' and exists(
    select 1 from public.pdfs p
    where p.file_path=name and not p.hidden and coalesce(p.price,0)=0
      and (p.chapter_id is null or p.type not in ('PYQ','Sample papers'))
  )
);

/* ---------------------------------------------------------------- 2. guest AI tries (1 per tool per day) */
create table if not exists public.guest_ai_usage (
  day   date not null,
  kind  text not null,
  scope text not null check (scope in ('gid','ip')),   -- gid = the browser's guest id, ip = hashed network address
  k     text not null,
  n     int  not null default 0,
  primary key (day, kind, scope, k)
);
alter table public.guest_ai_usage enable row level security;
revoke all on table public.guest_ai_usage from public, anon, authenticated;   -- server (service role) only

/* Read-only check. ok=false when this guest already used today's try for this tool, or this network is over its daily cap.
   The India calendar day is used, so every guest's day resets at midnight IST. */
create or replace function public.guest_ai_check(p_gid text, p_ip text, p_kind text, p_ip_cap int default 20)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date; g int; i int;
begin
  if coalesce(p_gid,'') = '' or coalesce(p_kind,'') = '' then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  select n into g from public.guest_ai_usage where day = d and kind = p_kind and scope = 'gid' and k = p_gid;
  if coalesce(g,0) >= 1 then return jsonb_build_object('ok', false, 'why', 'gid'); end if;
  if coalesce(p_ip,'') <> '' then
    select n into i from public.guest_ai_usage where day = d and kind = p_kind and scope = 'ip' and k = p_ip;
    if coalesce(i,0) >= greatest(1, coalesce(p_ip_cap, 20)) then return jsonb_build_object('ok', false, 'why', 'ip'); end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;

/* Called by the server only AFTER a guest really received a result. */
create or replace function public.guest_ai_use(p_gid text, p_ip text, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if coalesce(p_gid,'') = '' or coalesce(p_kind,'') = '' then return; end if;
  insert into public.guest_ai_usage(day, kind, scope, k, n) values (d, p_kind, 'gid', p_gid, 1)
    on conflict (day, kind, scope, k) do update set n = public.guest_ai_usage.n + 1;
  if coalesce(p_ip,'') <> '' then
    insert into public.guest_ai_usage(day, kind, scope, k, n) values (d, p_kind, 'ip', p_ip, 1)
      on conflict (day, kind, scope, k) do update set n = public.guest_ai_usage.n + 1;
  end if;
  if random() < 0.02 then delete from public.guest_ai_usage where day < d - 7; end if;   -- tidy old counters now and then
end $$;

revoke all on function public.guest_ai_check(text, text, text, int) from public, anon, authenticated;
revoke all on function public.guest_ai_use(text, text, text)        from public, anon, authenticated;
grant execute on function public.guest_ai_check(text, text, text, int) to service_role;
grant execute on function public.guest_ai_use(text, text, text)        to service_role;

/* ---------------------------------------------------------------- 3. shared AI cache for guests (read by the server) */
grant execute on function public.ai_cache_get(text) to service_role;

/* ---------------------------------------------------------------- 4. new Telegram bot */
insert into public.settings(key, value) values
  ('telegram_url', 'https://t.me/YOUR_BOT_USERNAME'),
  ('bot_username', 'YOUR_BOT_USERNAME')
on conflict (key) do update set value = excluded.value;

commit;

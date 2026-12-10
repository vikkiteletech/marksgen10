-- OnlyBoards Bundles (paid study bundles per subject + AI answer-template checker)
-- Run ONCE in Supabase > SQL Editor on your existing project (safe to run twice). Never drops user tables.
begin;

-- 1. Settings: students see "Coming soon" until you set bundles_mode to live.
--    bundles_mode: soon (students see Coming soon) | live (students can buy and open) | hidden (menu item hidden from students)
insert into public.settings(key,value) values ('bundles_mode','soon'),('bundle_tool_per_day','10')
on conflict(key) do nothing;

create or replace function public.bundles_live() returns boolean
language sql stable security definer set search_path=public
as $$ select public.get_setting('bundles_mode','soon')='live' $$;

-- 2. Tables
create table if not exists public.bundles (
  subject text primary key check (subject in ('Mathematics','Science','Social Science')),
  price int not null default 0 check (price>=0),
  blurb text,
  updated_at timestamptz not null default now()
);
insert into public.bundles(subject) values ('Mathematics'),('Science'),('Social Science') on conflict(subject) do nothing;

create table if not exists public.bundle_items (
  id bigserial primary key,
  subject text not null check (subject in ('Mathematics','Science','Social Science')),
  section text not null,
  chapter_id bigint references public.chapters(id) on delete set null,
  title text not null,
  description text,
  file_path text not null,
  mime text,
  pages int,
  size_kb int,
  preview boolean not null default false,
  hidden boolean not null default false,
  pos int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists bundle_items_subject_idx on public.bundle_items(subject,section,pos);

create table if not exists public.bundle_payments (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null check (subject in ('Mathematics','Science','Social Science')),
  txn_id text,
  amount int,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create unique index if not exists bundle_payments_one_open_uidx on public.bundle_payments(user_id,subject) where status in ('pending','approved');

create table if not exists public.bundle_templates (
  key text primary key check (key in ('numerical','maths','biology','chemistry','sst')),
  body text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.bundle_tool_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  n int not null default 0,
  primary key (user_id,day)
);

-- 3. Access helper: admin, or (bundles are live and the student has an approved purchase)
create or replace function public.has_bundle(p_subject text) returns boolean
language sql stable security definer set search_path=public
as $$ select public.is_admin() or (public.bundles_live() and exists(select 1 from public.bundle_payments p where p.user_id=auth.uid() and p.subject=p_subject and p.status='approved')) $$;

-- The amount is always the real price, never what the browser sent.
create or replace function public.bundle_payment_amount() returns trigger
language plpgsql security definer set search_path=public
as $$
declare v_price int;
begin
  select price into v_price from public.bundles where subject=new.subject;
  if coalesce(v_price,0)<=0 then raise exception 'This bundle has no price yet'; end if;
  new.amount := v_price;
  return new;
end $$;
drop trigger if exists bundle_payment_amount_trg on public.bundle_payments;
create trigger bundle_payment_amount_trg before insert on public.bundle_payments for each row execute function public.bundle_payment_amount();

-- 4. Daily limit for the AI answer checker (called only by the server with the service key)
create or replace function public.bundle_tool_left(p_user uuid) returns int
language sql stable security definer set search_path=public
as $$ select greatest(0, coalesce(nullif(public.get_setting('bundle_tool_per_day','10'),'')::int,10) - coalesce((select n from public.bundle_tool_usage where user_id=p_user and day=(now() at time zone 'Asia/Kolkata')::date),0)) $$;

create or replace function public.bundle_tool_use(p_user uuid) returns int
language plpgsql security definer set search_path=public
as $$
begin
  insert into public.bundle_tool_usage(user_id,day,n) values (p_user,(now() at time zone 'Asia/Kolkata')::date,1)
  on conflict(user_id,day) do update set n=public.bundle_tool_usage.n+1;
  return public.bundle_tool_left(p_user);
end $$;
revoke all on function public.bundle_tool_left(uuid), public.bundle_tool_use(uuid) from public, anon, authenticated;
grant execute on function public.bundle_tool_left(uuid), public.bundle_tool_use(uuid) to service_role;

-- 5. Row level security
alter table public.bundles enable row level security;
alter table public.bundle_items enable row level security;
alter table public.bundle_payments enable row level security;
alter table public.bundle_templates enable row level security;
alter table public.bundle_tool_usage enable row level security;

drop policy if exists bundles_read on public.bundles;
create policy bundles_read on public.bundles for select to anon,authenticated using(public.is_admin() or public.bundles_live());
drop policy if exists bundles_admin on public.bundles;
create policy bundles_admin on public.bundles for all to authenticated using(public.is_admin()) with check(public.is_admin());

drop policy if exists bundle_items_read on public.bundle_items;
create policy bundle_items_read on public.bundle_items for select to anon,authenticated using(public.is_admin() or (not hidden and public.bundles_live()));
drop policy if exists bundle_items_admin on public.bundle_items;
create policy bundle_items_admin on public.bundle_items for all to authenticated using(public.is_admin()) with check(public.is_admin());

drop policy if exists bundle_payments_read on public.bundle_payments;
create policy bundle_payments_read on public.bundle_payments for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists bundle_payments_insert on public.bundle_payments;
create policy bundle_payments_insert on public.bundle_payments for insert to authenticated with check(user_id=auth.uid() and status='pending' and public.bundles_live());
drop policy if exists bundle_payments_admin_update on public.bundle_payments;
create policy bundle_payments_admin_update on public.bundle_payments for update to authenticated using(public.is_admin()) with check(public.is_admin());

drop policy if exists bundle_templates_admin on public.bundle_templates;
create policy bundle_templates_admin on public.bundle_templates for all to authenticated using(public.is_admin()) with check(public.is_admin());

drop policy if exists bundle_tool_usage_admin on public.bundle_tool_usage;
create policy bundle_tool_usage_admin on public.bundle_tool_usage for select to authenticated using(public.is_admin());

grant select on public.bundles, public.bundle_items to anon, authenticated;
grant select, insert, update, delete on public.bundles, public.bundle_items, public.bundle_templates to authenticated;
grant select, insert, update on public.bundle_payments to authenticated;
grant select on public.bundle_tool_usage to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.bundles_live(), public.has_bundle(text) to anon, authenticated;

-- 6. Private storage bucket for bundle files
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('bundles','bundles',false,52428800,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists ch_bundle_storage_read on storage.objects;
create policy ch_bundle_storage_read on storage.objects for select to authenticated using(
  bucket_id='bundles' and exists(
    select 1 from public.bundle_items i where i.file_path=name and (
      public.is_admin() or (not i.hidden and public.bundles_live() and (i.preview or public.has_bundle(i.subject)))
    )
  )
);
drop policy if exists ch_bundle_storage_admin on storage.objects;
create policy ch_bundle_storage_admin on storage.objects for all to authenticated using(bucket_id='bundles' and public.is_admin()) with check(bucket_id='bundles' and public.is_admin());

commit;

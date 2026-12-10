-- OnlyBoards Bundles v2: price per file, a complete bundle (all 3 subjects) and single-file purchases.
-- Run ONCE in Supabase > SQL Editor after 18_bundles.sql (safe to run twice). Never drops user tables.
-- Price rules: a file with price 0 is FREE for any logged-in student once bundles are live.
-- A file with a price is unlocked by buying that file, its subject bundle, or the complete bundle.
begin;

alter table public.bundle_items add column if not exists price int not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='bundle_items_price_check') then
    alter table public.bundle_items add constraint bundle_items_price_check check (price>=0);
  end if;
end $$;

alter table public.bundle_payments add column if not exists item_id bigint references public.bundle_items(id) on delete cascade;

-- allow the 'All' (complete bundle) row: drop the old subject checks, add new ones
do $$ declare r record; begin
  for r in select c.conname, c.conrelid::regclass::text as t from pg_constraint c
    where c.contype='c' and c.conrelid in ('public.bundles'::regclass,'public.bundle_payments'::regclass) and pg_get_constraintdef(c.oid) ilike '%subject%'
  loop execute format('alter table %s drop constraint %I', r.t, r.conname); end loop;
end $$;
alter table public.bundles add constraint bundles_subject_check check (subject in ('Mathematics','Science','Social Science','All'));
alter table public.bundle_payments add constraint bundle_payments_subject_check check (subject in ('Mathematics','Science','Social Science','All'));

insert into public.bundles(subject,price,blurb) values ('All',499,'Maths, Science and SST: every file and the AI answer checker.') on conflict(subject) do nothing;

-- one open (pending or approved) purchase per student per target
drop index if exists public.bundle_payments_one_open_uidx;
create unique index if not exists bundle_payments_open_subject_uidx on public.bundle_payments(user_id,subject) where item_id is null and status in ('pending','approved');
create unique index if not exists bundle_payments_open_item_uidx on public.bundle_payments(user_id,item_id) where item_id is not null and status in ('pending','approved');

-- the amount always comes from the database price, never from the browser
create or replace function public.bundle_payment_amount() returns trigger
language plpgsql security definer set search_path=public
as $$
declare v_price int; v_subject text;
begin
  if new.item_id is not null then
    select price, subject into v_price, v_subject from public.bundle_items where id=new.item_id and not hidden;
    if not found or coalesce(v_price,0)<=0 then raise exception 'This file is free or not available'; end if;
    new.subject := v_subject;
  else
    select price into v_price from public.bundles where subject=new.subject;
  end if;
  if coalesce(v_price,0)<=0 then raise exception 'This bundle has no price yet'; end if;
  new.amount := v_price;
  return new;
end $$;

-- subject-level (or complete-bundle) access. Also gates the AI answer checker.
create or replace function public.has_bundle(p_subject text) returns boolean
language sql stable security definer set search_path=public
as $$ select public.is_admin() or (public.bundles_live() and exists(
  select 1 from public.bundle_payments p where p.user_id=auth.uid() and p.item_id is null and p.status='approved' and p.subject in (p_subject,'All'))) $$;

-- can the signed-in user open this file?
create or replace function public.item_access(p_item bigint) returns boolean
language sql stable security definer set search_path=public
as $$ select public.is_admin() or (public.bundles_live() and exists(
  select 1 from public.bundle_items i where i.id=p_item and not i.hidden and (
    i.price=0 or i.preview or public.has_bundle(i.subject)
    or exists(select 1 from public.bundle_payments p where p.user_id=auth.uid() and p.item_id=i.id and p.status='approved')))) $$;
grant execute on function public.has_bundle(text), public.item_access(bigint) to anon, authenticated;

drop policy if exists ch_bundle_storage_read on storage.objects;
create policy ch_bundle_storage_read on storage.objects for select to authenticated using(
  bucket_id='bundles' and exists(select 1 from public.bundle_items i where i.file_path=name and public.item_access(i.id))
);

commit;

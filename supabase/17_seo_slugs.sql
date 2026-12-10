-- 17: SEO link names for blog posts (example.com/blog/<slug>). Safe to run twice. Deletes nothing.
begin;

alter table public.posts add column if not exists slug text;

-- give every existing post a slug made from its title (adds -<id> only if two titles collide)
update public.posts p
set slug = sub.s
from (
  select id,
         case when row_number() over (partition by base order by id) = 1 then base else base || '-' || id end as s
  from (
    select id,
           coalesce(nullif(left(trim(both '-' from regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g')), 80), ''), 'post') as base
    from public.posts
    where slug is null or slug = ''
  ) t
) sub
where p.id = sub.id
  and not exists (select 1 from public.posts q where q.slug = sub.s and q.id <> p.id);

create unique index if not exists posts_slug_uidx on public.posts (slug) where slug is not null;

commit;

-- ConceptHub fresh install (v5.7)
-- Run this ONE file exactly once in Supabase > SQL Editor on a brand-new, empty project.
-- Region is selected when the Supabase project is created (Mumbai / ap-south-1).
-- Do not use this as an update migration on an existing production database.

begin;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  email text,
  full_name text,
  class_level int default 10,
  is_admin boolean not null default false,
  alerts boolean not null default false,
  exam_date date,
  points numeric(10,1) not null default 0,
  streak int not null default 0,
  last_active date,
  created_at timestamptz not null default now()
);

create table if not exists public.chapters (
  id bigserial primary key,
  subject text not null,
  unit text,
  name text not null,
  marks int,
  level text default 'Moderate',
  pos int not null default 0
);

create unique index if not exists chapters_subject_name_uidx on public.chapters(subject, name);

create table if not exists public.pdfs (
  id bigserial primary key,
  title text not null,
  description text,
  subject text,
  type text,
  cls int default 10,
  price int not null default 0,
  pages int,
  size_kb int,
  file_path text,
  chapter_id bigint references public.chapters(id) on delete set null,
  year int,
  pinned boolean not null default false,
  hidden boolean not null default false,
  downloads int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  pdf_id bigint not null references public.pdfs(id) on delete cascade,
  txn_id text,
  amount int,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id bigserial primary key,
  title text not null,
  category text,
  excerpt text,
  body text,
  cover text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value text
);

create table if not exists public.usage (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  used_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  created_at timestamptz not null default now()
);
create index if not exists usage_user_kind_day_idx on public.usage(user_id,kind,used_on);

create table if not exists public.point_events (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  kind text not null,
  pts numeric(10,1) not null default 0,
  primary key(user_id,day,kind)
);

create table if not exists public.chapter_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id bigint not null references public.chapters(id) on delete cascade,
  status int not null default 0,
  ticks jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key(user_id,chapter_id)
);

create table if not exists public.plans (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  tasks jsonb not null default '[]'::jsonb,
  meta jsonb not null default '{}'::jsonb,
  summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(user_id,day)
);

create table if not exists public.planner_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  onboarded boolean not null default false,
  onboarding jsonb not null default '{}'::jsonb,
  setup jsonb not null default '{}'::jsonb,
  roadmap jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.videos (
  id bigserial primary key,
  chapter_id bigint references public.chapters(id) on delete cascade,
  kind text default 'oneshot',
  title text not null,
  yt_id text not null,
  is_playlist boolean not null default false,
  mins int,
  label text,
  sort int default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.analysis (
  subject text not null,
  year int not null,
  topics text,
  weightage text,
  ord text,
  primary key(subject,year)
);

create table if not exists public.quizzes (
  id bigserial primary key,
  subject text not null,
  chapter_id bigint references public.chapters(id) on delete cascade,
  level text default 'Easy',
  title text not null,
  mins int default 15,
  counts boolean not null default true,
  pos int default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.mocks (
  id bigserial primary key,
  subject text not null,
  chapter_id bigint references public.chapters(id) on delete cascade,
  kind text default 'chapter',
  title text not null,
  mins int default 30,
  counts boolean not null default true,
  pos int default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.qbank (
  id bigserial primary key,
  kind text not null,
  parent_id bigint not null,
  q text not null,
  options jsonb not null,
  answer int not null check(answer between 0 and 3),
  why text,
  topic text,
  qtype text,
  pos int not null default 0
);
create index if not exists qbank_parent_idx on public.qbank(kind,parent_id,pos,id);

create table if not exists public.pyq_items (
  id bigserial primary key,
  subject text not null,
  chapter_id bigint references public.chapters(id) on delete set null,
  year int check(year between 1900 and 2200),
  topic text,
  marks int default 1,
  q text,
  qtype text,
  created_at timestamptz not null default now()
);
create index if not exists pyq_items_year_id_idx on public.pyq_items(year,id);
create index if not exists pyq_items_subject_year_id_idx on public.pyq_items(subject,year,id);

create table if not exists public.attempts (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  ref_id bigint,
  chapter_id bigint references public.chapters(id) on delete set null,
  subject text,
  level text,
  title text,
  counted boolean not null default false,
  correct int not null default 0,
  total int not null default 0,
  score_pct numeric(5,1) not null default 0,
  seconds int not null default 0,
  topics jsonb,
  created_at timestamptz not null default now()
);
create index if not exists attempts_user_created_idx on public.attempts(user_id,created_at desc);

create table if not exists public.mistakes (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  attempt_id bigint references public.attempts(id) on delete cascade,
  chapter_id bigint references public.chapters(id) on delete set null,
  subject text,
  topic text,
  q text,
  options jsonb,
  answer int,
  picked int,
  why text,
  qtype text,
  source text,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  cleared_at timestamptz
);
create index if not exists mistakes_user_status_idx on public.mistakes(user_id,status);

create table if not exists public.unlocks (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  task_id text not null,
  kind text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists public.lb_events (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  kind text not null,
  ref text not null default '',
  pts numeric(6,1) not null default 0,
  created_at timestamptz not null default now(),
  unique(user_id,day,kind,ref)
);

create table if not exists public.study_time (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  seconds int not null default 0,
  primary key(user_id,day)
);

create table if not exists public.alerts (
  id bigserial primary key,
  title text not null,
  body text,
  link text,
  created_at timestamptz not null default now()
);

create table if not exists public.alert_subs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email text,
  topics text[] not null default '{news,datesheet,uploads}',
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id bigserial primary key,
  name text,
  email text,
  body text not null,
  created_at timestamptz not null default now()
);

do $$ begin if not exists(select 1 from chapters) then
insert into chapters(subject,unit,name,marks,level,pos) values
('Mathematics','Number Systems','Real Numbers',6,'High',1),
('Mathematics','Algebra','Polynomials',4,'Low',2),
('Mathematics','Algebra','Pair of Linear Equations in Two Variables',6,'High',3),
('Mathematics','Algebra','Quadratic Equations',5,'Moderate',4),
('Mathematics','Algebra','Arithmetic Progressions',5,'Moderate',5),
('Mathematics','Coordinate Geometry','Coordinate Geometry',6,'High',6),
('Mathematics','Geometry','Triangles',9,'High',7),
('Mathematics','Geometry','Circles',6,'Moderate',8),
('Mathematics','Trigonometry','Introduction to Trigonometry',8,'High',9),
('Mathematics','Trigonometry','Some Applications of Trigonometry',4,'Low',10),
('Mathematics','Mensuration','Areas Related to Circles',5,'Moderate',11),
('Mathematics','Mensuration','Surface Areas and Volumes',5,'Low',12),
('Mathematics','Statistics and Probability','Statistics',6,'Moderate',13),
('Mathematics','Statistics and Probability','Probability',5,'Low',14),
('Science','Chemical Substances','Chemical Reactions and Equations',6,'Moderate',15),
('Science','Chemical Substances','Acids, Bases and Salts',7,'High',16),
('Science','Chemical Substances','Metals and Non-metals',6,'Moderate',17),
('Science','Chemical Substances','Carbon and its Compounds',6,'Moderate',18),
('Science','World of Living','Life Processes',8,'High',19),
('Science','World of Living','Control and Coordination',6,'Moderate',20),
('Science','World of Living','How do Organisms Reproduce?',5,'Moderate',21),
('Science','World of Living','Heredity',4,'Low',22),
('Science','Natural Phenomena','Light - Reflection and Refraction',7,'High',23),
('Science','Natural Phenomena','The Human Eye and the Colourful World',5,'Low',24),
('Science','Effects of Current','Electricity',8,'High',25),
('Science','Effects of Current','Magnetic Effects of Electric Current',5,'Low',26),
('Science','Natural Resources','Our Environment',7,'Moderate',27),
('Social Science','History','The Rise of Nationalism in Europe',4,'High',28),
('Social Science','History','Nationalism in India',4,'High',29),
('Social Science','History','The Making of a Global World',4,'High',30),
('Social Science','History','The Age of Industrialisation',4,'High',31),
('Social Science','History','Print Culture and the Modern World',4,'High',32),
('Social Science','Geography','Resources and Development',3,'Moderate',33),
('Social Science','Geography','Forest and Wildlife Resources',2,'Low',34),
('Social Science','Geography','Water Resources',3,'Low',35),
('Social Science','Geography','Agriculture',3,'Low',36),
('Social Science','Geography','Minerals and Energy Resources',3,'Low',37),
('Social Science','Geography','Manufacturing Industries',3,'Low',38),
('Social Science','Geography','Lifelines of National Economy',3,'Low',39),
('Social Science','Political Science','Power-sharing',4,'High',40),
('Social Science','Political Science','Federalism',4,'High',41),
('Social Science','Political Science','Gender, Religion and Caste',4,'Moderate',42),
('Social Science','Political Science','Political Parties',4,'Moderate',43),
('Social Science','Political Science','Outcomes of Democracy',4,'Moderate',44),
('Social Science','Economics','Development',4,'Moderate',45),
('Social Science','Economics','Sectors of the Indian Economy',4,'Moderate',46),
('Social Science','Economics','Money and Credit',4,'Moderate',47),
('Social Science','Economics','Globalisation and the Indian Economy',4,'Moderate',48),
('Social Science','Economics','Consumer Rights',4,'Moderate',49),
('English','Reading','Reading Comprehension',20,'High',50),
('English','Writing and Grammar','Writing Skills (Letter, Analytical Paragraph)',12,'Moderate',51),
('English','Writing and Grammar','Grammar',8,'Moderate',52),
('English','First Flight (Prose)','A Letter to God',null,'Moderate',53),
('English','First Flight (Prose)','Nelson Mandela: Long Walk to Freedom',null,'Moderate',54),
('English','First Flight (Prose)','Two Stories About Flying',null,'Moderate',55),
('English','First Flight (Prose)','From the Diary of Anne Frank',null,'Moderate',56),
('English','First Flight (Prose)','Glimpses of India',null,'Moderate',57),
('English','First Flight (Prose)','Mijbil the Otter',null,'Moderate',58),
('English','First Flight (Prose)','Madam Rides the Bus',null,'Moderate',59),
('English','First Flight (Prose)','The Sermon at Benares',null,'Moderate',60),
('English','First Flight (Prose)','The Proposal',null,'Moderate',61),
('English','First Flight (Poems)','Dust of Snow',null,'Moderate',62),
('English','First Flight (Poems)','Fire and Ice',null,'Moderate',63),
('English','First Flight (Poems)','A Tiger in the Zoo',null,'Moderate',64),
('English','First Flight (Poems)','How to Tell Wild Animals',null,'Moderate',65),
('English','First Flight (Poems)','The Ball Poem',null,'Moderate',66),
('English','First Flight (Poems)','Amanda!',null,'Moderate',67),
('English','First Flight (Poems)','The Trees',null,'Moderate',68),
('English','First Flight (Poems)','Fog',null,'Moderate',69),
('English','First Flight (Poems)','The Tale of Custard the Dragon',null,'Moderate',70),
('English','First Flight (Poems)','For Anne Gregory',null,'Moderate',71),
('English','Footprints Without Feet','A Triumph of Surgery',null,'Moderate',72),
('English','Footprints Without Feet','The Thief''s Story',null,'Moderate',73),
('English','Footprints Without Feet','The Midnight Visitor',null,'Moderate',74),
('English','Footprints Without Feet','A Question of Trust',null,'Moderate',75),
('English','Footprints Without Feet','Footprints Without Feet',null,'Moderate',76),
('English','Footprints Without Feet','The Making of a Scientist',null,'Moderate',77),
('English','Footprints Without Feet','The Necklace',null,'Moderate',78),
('English','Footprints Without Feet','Bholi',null,'Moderate',79),
('English','Footprints Without Feet','The Book That Saved the Earth',null,'Moderate',80),
('Hindi','Sparsh (Part 2)','पद (सूरदास)',null,'Moderate',81),
('Hindi','Sparsh (Part 2)','राम-लक्ष्मण-परशुराम संवाद',null,'Moderate',82),
('Hindi','Sparsh (Part 2)','सवैया और कवित्त',null,'Moderate',83),
('Hindi','Sparsh (Part 2)','आत्मकथ्य',null,'Moderate',84),
('Hindi','Sparsh (Part 2)','उत्साह और अट नहीं रही',null,'Moderate',85),
('Hindi','Sparsh (Part 2)','यह दंतुरित मुसकान और फसल',null,'Moderate',86),
('Hindi','Sparsh (Part 2)','छाया मत छूना',null,'Moderate',87),
('Hindi','Sparsh (Part 2)','कन्यादान',null,'Moderate',88),
('Hindi','Sparsh (Part 2)','संगतकार',null,'Moderate',89),
('Hindi','Sparsh (Part 2)','नेताजी का चश्मा',null,'Moderate',90),
('Hindi','Sparsh (Part 2)','बालगोबिन भगत',null,'Moderate',91),
('Hindi','Sparsh (Part 2)','लखनवी अंदाज़',null,'Moderate',92),
('Hindi','Sparsh (Part 2)','मानवीय करुणा की दिव्य चमक',null,'Moderate',93),
('Hindi','Sparsh (Part 2)','एक कहानी यह भी',null,'Moderate',94),
('Hindi','Sparsh (Part 2)','स्त्री शिक्षा के विरोधी कुतर्कों का खंडन',null,'Moderate',95),
('Hindi','Sparsh (Part 2)','नौबतखाने में इबादत',null,'Moderate',96),
('Hindi','Sparsh (Part 2)','संस्कृति',null,'Moderate',97),
('Hindi','Sanchayan (Part 2)','हरिहर काका',null,'Moderate',98),
('Hindi','Sanchayan (Part 2)','सपनों के-से दिन',null,'Moderate',99),
('Hindi','Sanchayan (Part 2)','टोपी शुक्ला',null,'Moderate',100);
end if; end $$;

-- Default values used by the app. Admins can edit them in the Admin panel.
insert into public.settings(key,value) values
 ('planner_per_day','1'),('mock_per_day','2'),('tools_per_day','5'),('notes_per_day','3'),('doubts_per_week','3'),
 ('pts_plan','10'),('pts_checkin','1'),('pts_ai','0.5'),('pts_miss','2'),
 ('pass_easy','85'),('pass_moderate','70'),('pass_hard','60'),('pass_mock','70'),('master_pct','90'),
 ('exam_start','2027-02-17'),('exam_confirmed','no'),('targets_enabled','no'),
 ('points_per_day','10'),('bonus_points','0'),('hero_title','Your complete study companion'),
 ('telegram_url',''),('bot_username',''),('contact_email',''),('upi_id',''),('qr_url','')
on conflict(key) do nothing;

-- Helpers and auth profile creation.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path=public
as $$ select coalesce((select p.is_admin from public.profiles p where p.id=auth.uid()),false) $$;

create or replace function public.get_setting(k text,d text default '') returns text
language sql stable security definer set search_path=public
as $$ select coalesce((select s.value from public.settings s where s.key=k),d) $$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path=public
as $$
declare v_base text; v_username text;
begin
  v_base := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username',split_part(coalesce(new.email,'student'),'@',1)),'[^a-zA-Z0-9_]+','','g'));
  if length(v_base)<3 then v_base := 'student'||substr(md5(random()::text||clock_timestamp()::text),1,5); end if;
  v_username := left(v_base,20);
  while exists(select 1 from public.profiles where username=v_username) loop
    v_username := left(v_base,14)||'_'||substr(md5(random()::text||clock_timestamp()::text),1,5);
  end loop;
  insert into public.profiles(id,username,email,full_name)
  values(new.id,v_username,new.email,coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name'))
  on conflict(id) do update set email=excluded.email;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.username_free(p text) returns boolean
language sql stable security definer set search_path=public
as $$ select lower(coalesce(p,'')) ~ '^[a-z0-9_]{3,20}$' and not exists(select 1 from public.profiles where username=lower(p)) $$;

create or replace function public.set_username(p text) returns jsonb
language plpgsql security definer set search_path=public
as $$
begin
  if auth.uid() is null then return jsonb_build_object('error','login'); end if;
  if p !~ '^[a-z0-9_]{3,20}$' then return jsonb_build_object('error','format'); end if;
  if exists(select 1 from public.profiles where username=p and id<>auth.uid()) then return jsonb_build_object('error','taken'); end if;
  update public.profiles set username=p where id=auth.uid();
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.save_onboarding(p_name text,p_class int) returns jsonb
language plpgsql security definer set search_path=public
as $$
begin
  if auth.uid() is null then return jsonb_build_object('error','login'); end if;
  if length(trim(coalesce(p_name,'')))<2 or p_class<>10 then return jsonb_build_object('error','bad'); end if;
  update public.profiles set full_name=left(trim(p_name),60),class_level=p_class where id=auth.uid();
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.set_alerts(p boolean) returns void
language sql security definer set search_path=public
as $$ update public.profiles set alerts=p where id=auth.uid() $$;

create or replace function public.set_exam_date(p date) returns void
language sql security definer set search_path=public
as $$ update public.profiles set exam_date=p where id=auth.uid() $$;

create or replace function public.bump_download(p_id bigint) returns void
language sql security definer set search_path=public
as $$ update public.pdfs set downloads=downloads+1 where id=p_id $$;

create or replace function public.quota() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=(now() at time zone 'Asia/Kolkata')::date; nu int; du int; tu int; pu int; mu int;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select count(*) into nu from public.usage where user_id=u and kind='notes' and used_on=t;
  select count(*) into du from public.usage where user_id=u and kind='doubt' and used_on>=date_trunc('week',t)::date;
  select count(*) into tu from public.usage where user_id=u and kind in('flashcards','quiz','mindmap','summary','explain') and used_on=t;
  select count(*) into pu from public.usage where user_id=u and kind='planner' and used_on=t;
  select count(*) into mu from public.usage where user_id=u and kind='mock' and used_on=t;
  return jsonb_build_object(
    'notes_limit',get_setting('notes_per_day','3')::int,'notes_left',greatest(get_setting('notes_per_day','3')::int-nu,0),
    'doubts_limit',get_setting('doubts_per_week','3')::int,'doubts_left',greatest(get_setting('doubts_per_week','3')::int-du,0),
    'tools_limit',get_setting('tools_per_day','5')::int,'tools_left',greatest(get_setting('tools_per_day','5')::int-tu,0),
    'planner_limit',get_setting('planner_per_day','1')::int,'planner_left',greatest(get_setting('planner_per_day','1')::int-pu,0),
    'mock_limit',get_setting('mock_per_day','2')::int,'mock_left',greatest(get_setting('mock_per_day','2')::int-mu,0));
end $$;

create or replace function public.use_feature(p_kind text) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); q jsonb; lim text;
begin
  if u is null then return jsonb_build_object('ok',false,'error','login'); end if;
  if p_kind not in('planner','notes','doubt','flashcards','quiz','mindmap','summary','explain','mock') then return jsonb_build_object('ok',false,'error','kind'); end if;
  q:=public.quota();
  lim:=case when p_kind in('flashcards','quiz','mindmap','summary','explain') then 'tools' when p_kind='doubt' then 'doubts' else p_kind end;
  if coalesce((q->>(lim||'_left'))::int,0)<=0 then return jsonb_build_object('ok',false,'error','limit'); end if;
  insert into public.usage(user_id,kind,used_on) values(u,p_kind,(now() at time zone 'Asia/Kolkata')::date);
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.analytics() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=(now() at time zone 'Asia/Kolkata')::date; me public.profiles;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select * into me from public.profiles where id=u;
  return jsonb_build_object(
    'points',me.points,'streak',me.streak,'rank',1+(select count(*) from public.profiles where points>me.points),
    'tools7',(select count(distinct kind) from public.usage where user_id=u and used_on>=t-6 and kind<>'planner'),
    'week',(select coalesce(jsonb_agg(jsonb_build_object('d',to_char(g,'Dy'),'p',coalesce(s.p,0)) order by g),'[]'::jsonb) from generate_series(t-6,t,'1 day') g left join (select day,sum(pts) p from public.lb_events where user_id=u group by day) s on s.day=g::date),
    'top',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select username,points from public.profiles where points>0 order by points desc,username limit 10) x));
end $$;

-- Quiz and mock questions are read/scored through these functions so answers stay private.
create or replace function public.quiz_start(p_kind text,p_id bigint) returns jsonb
language plpgsql stable security definer set search_path=public
as $$
begin
  if auth.uid() is null then return '[]'::jsonb; end if;
  if p_kind not in('quiz','mock') then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'q',q,'options',options,'topic',topic) order by pos,id),'[]'::jsonb) from public.qbank where kind=p_kind and parent_id=p_id);
end $$;

create or replace function public.quiz_submit(p_kind text,p_id bigint,p_picks jsonb,p_secs int) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); r record; pk int; ok boolean; c int:=0; t int:=0; rev jsonb:='[]'::jsonb; aid bigint; v_subject text; chid bigint; lvl text; ttl text; cnt boolean; tp jsonb:='{}'::jsonb; k text;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if p_kind='quiz' then select subject,chapter_id,level,title,counts into v_subject,chid,lvl,ttl,cnt from public.quizzes where id=p_id;
  elsif p_kind='mock' then select subject,chapter_id,case when kind='full' then 'Full' else 'Chapter' end,title,counts into v_subject,chid,lvl,ttl,cnt from public.mocks where id=p_id;
  else return jsonb_build_object('error','kind'); end if;
  if v_subject is null then return jsonb_build_object('error','missing'); end if;
  insert into public.attempts(user_id,kind,ref_id,chapter_id,subject,level,title,counted,seconds)
  values(u,p_kind,p_id,chid,v_subject,lvl,ttl,coalesce(cnt,false),greatest(0,least(coalesce(p_secs,0),86400))) returning id into aid;
  for r in select * from public.qbank where kind=p_kind and parent_id=p_id order by pos,id loop
    t:=t+1;
    begin pk:=coalesce(nullif(p_picks->>(r.id::text),'')::int,-1); exception when others then pk:=-1; end;
    ok:=(pk=r.answer); k:=coalesce(nullif(r.topic,''),'General');
    tp:=jsonb_set(tp,array[k],jsonb_build_object('c',coalesce((tp->k->>'c')::int,0)+(case when ok then 1 else 0 end),'t',coalesce((tp->k->>'t')::int,0)+1),true);
    if ok then c:=c+1; else
      insert into public.mistakes(user_id,attempt_id,chapter_id,subject,topic,q,options,answer,picked,why,qtype,source)
      values(u,aid,chid,v_subject,r.topic,r.q,r.options,r.answer,pk,r.why,r.qtype,p_kind);
    end if;
    rev:=rev||jsonb_build_object('id',r.id,'q',r.q,'options',r.options,'answer',r.answer,'picked',pk,'why',r.why,'topic',r.topic,'ok',ok);
  end loop;
  if t=0 then delete from public.attempts where id=aid; return jsonb_build_object('error','empty'); end if;
  update public.attempts set correct=c,total=t,score_pct=round(c*100.0/t,1),topics=tp where id=aid;
  return jsonb_build_object('attempt_id',aid,'score_pct',round(c*100.0/t,1),'correct',c,'total',t,'review',rev,'topics',tp,'chapter_id',chid,'subject',v_subject,'level',lvl,'title',ttl);
end $$;

-- Points are written only through these server-side functions.
create or replace function public.lb_add(p_u uuid,p_day date,p_kind text,p_ref text,p_pts numeric) returns numeric
language plpgsql security definer set search_path=public
as $$
declare n int;
begin
  insert into public.lb_events(user_id,day,kind,ref,pts) values(p_u,p_day,p_kind,coalesce(p_ref,''),p_pts) on conflict do nothing;
  get diagnostics n=row_count;
  if n>0 and p_pts<>0 then update public.profiles set points=greatest(0,points+p_pts) where id=p_u; return p_pts; end if;
  return 0;
end $$;

create or replace function public.lb_checkin() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=(now() at time zone 'Asia/Kolkata')::date; la date; g numeric;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select last_active into la from public.profiles where id=u;
  g:=public.lb_add(u,t,'checkin','',get_setting('pts_checkin','1')::numeric);
  update public.profiles set streak=case when la=t then streak when la=t-1 then streak+1 else 1 end,last_active=t where id=u;
  return jsonb_build_object('pts',g);
end $$;

create or replace function public.lb_plan_done() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=(now() at time zone 'Asia/Kolkata')::date; tk jsonb; tot int; dn int; g numeric:=0;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select tasks into tk from public.plans where user_id=u and day=t;
  if tk is null or jsonb_typeof(tk)<>'array' then return jsonb_build_object('pts',0); end if;
  select count(*),count(*) filter(where coalesce((k->>'done')::boolean,false)) into tot,dn from jsonb_array_elements(tk) k where coalesce(k->>'type','')<>'break';
  if tot>0 and tot=dn then g:=public.lb_add(u,t,'plan','',get_setting('pts_plan','10')::numeric); end if;
  return jsonb_build_object('pts',g);
end $$;

create or replace function public.lb_ai_tool(p_tool text,p_chapter bigint) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=(now() at time zone 'Asia/Kolkata')::date; g numeric:=0;
begin
  if u is null or p_chapter is null then return jsonb_build_object('pts',0); end if;
  if exists(select 1 from public.plans p cross join lateral jsonb_array_elements(p.tasks) k where p.user_id=u and p.day=t and nullif(k->>'chapter_id','')::bigint=p_chapter) then
    g:=public.lb_add(u,t,'ai',left(coalesce(p_tool,'ai'),40),get_setting('pts_ai','0.5')::numeric);
  end if;
  return jsonb_build_object('pts',g);
end $$;

create or replace function public.lb_settle() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=(now() at time zone 'Asia/Kolkata')::date; r record; m int; pen numeric:=get_setting('pts_miss','2')::numeric; tot numeric:=0;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  for r in select day,tasks from public.plans where user_id=u and day<t and day>=t-30 loop
    if not exists(select 1 from public.lb_events where user_id=u and day=r.day and kind='miss') then
      select count(*) into m from jsonb_array_elements(coalesce(r.tasks,'[]'::jsonb)) as item(value) where coalesce(item.value->>'type','')<>'break' and not coalesce((item.value->>'done')::boolean,false) and not coalesce((item.value->>'excused')::boolean,false);
      tot:=tot+public.lb_add(u,r.day,'miss','settle',-(m*pen));
    end if;
  end loop;
  return jsonb_build_object('pts',tot);
end $$;

-- Exactly one leaderboard() signature is created; no default-argument overload.
create or replace function public.leaderboard() returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=(now() at time zone 'Asia/Kolkata')::date; me public.profiles;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  select * into me from public.profiles where id=u;
  if me.id is null then return jsonb_build_object('error','profile_missing'); end if;
  return jsonb_build_object(
    'me',jsonb_build_object('username',me.username,'points',me.points,'streak',me.streak,'rank',1+(select count(*) from public.profiles where points>me.points)),
    'today',(select coalesce(sum(pts),0) from public.lb_events where user_id=u and day=t),
    'week',(select coalesce(jsonb_agg(jsonb_build_object('d',to_char(g,'Dy'),'p',coalesce(s.p,0)) order by g),'[]'::jsonb) from generate_series(t-6,t,'1 day') g left join (select day,sum(pts) p from public.lb_events where user_id=u and day>=t-6 group by day) s on s.day=g::date),
    'top',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select username,points,streak from public.profiles where points>0 order by points desc,username limit 50) x));
end $$;

create or replace function public.request_unlock(p_task text,p_kind text) returns jsonb
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); t date:=(now() at time zone 'Asia/Kolkata')::date; n int; current_status text;
begin
  if u is null then return jsonb_build_object('error','login'); end if;
  if p_kind not in('later','emergency') then return jsonb_build_object('error','kind'); end if;
  select status into current_status from public.unlocks where user_id=u and day=t and task_id=p_task and status in('approved','pending') order by id desc limit 1;
  if current_status='approved' then return jsonb_build_object('status','approved'); end if;
  if current_status='pending' then return jsonb_build_object('status','pending'); end if;
  select count(*) into n from public.unlocks where user_id=u and day=t and status='auto';
  if n<2 then insert into public.unlocks(user_id,day,task_id,kind,status) values(u,t,p_task,p_kind,'auto'); return jsonb_build_object('status','auto','left',1-n); end if;
  insert into public.unlocks(user_id,day,task_id,kind,status) values(u,t,p_task,p_kind,'pending');
  return jsonb_build_object('status','pending');
end $$;

create or replace function public.admin_delete_student(p_user_id uuid) returns jsonb
language plpgsql security definer set search_path=public,auth
as $$
begin
  if auth.uid() is null or not public.is_admin() then return jsonb_build_object('ok',false,'error','Admin access required.'); end if;
  if p_user_id is null or p_user_id=auth.uid() then return jsonb_build_object('ok',false,'error','You cannot remove your own account.'); end if;
  if exists(select 1 from public.profiles where id=p_user_id and is_admin) then return jsonb_build_object('ok',false,'error','Another admin account cannot be removed here.'); end if;
  delete from auth.users where id=p_user_id;
  if not found then return jsonb_build_object('ok',false,'error','Student account not found.'); end if;
  return jsonb_build_object('ok',true);
end $$;

-- Enable row-level security.
do $$ declare t text; begin
  foreach t in array array['profiles','chapters','pdfs','payments','posts','settings','usage','point_events','chapter_progress','plans','planner_state','videos','analysis','quizzes','mocks','qbank','pyq_items','attempts','mistakes','unlocks','lb_events','study_time','alerts','alert_subs','messages'] loop
    execute format('alter table public.%I enable row level security',t);
  end loop;
end $$;

-- Recreate only the policies owned by this setup file.
drop policy if exists ch_read on public.chapters; create policy ch_read on public.chapters for select to anon,authenticated using(true);
drop policy if exists ch_admin on public.chapters; create policy ch_admin on public.chapters for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists profiles_read on public.profiles; create policy profiles_read on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
drop policy if exists profiles_admin_update on public.profiles; create policy profiles_admin_update on public.profiles for update to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists pdfs_read on public.pdfs; create policy pdfs_read on public.pdfs for select to anon,authenticated using(not hidden or public.is_admin());
drop policy if exists pdfs_admin on public.pdfs; create policy pdfs_admin on public.pdfs for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists payments_read on public.payments; create policy payments_read on public.payments for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists payments_insert on public.payments; create policy payments_insert on public.payments for insert to authenticated with check(user_id=auth.uid() and status='pending');
drop policy if exists payments_admin_update on public.payments; create policy payments_admin_update on public.payments for update to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists posts_read on public.posts; create policy posts_read on public.posts for select to anon,authenticated using(published or public.is_admin());
drop policy if exists posts_admin on public.posts; create policy posts_admin on public.posts for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists settings_read on public.settings; create policy settings_read on public.settings for select to anon,authenticated using(true);
drop policy if exists settings_admin on public.settings; create policy settings_admin on public.settings for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists cp_own on public.chapter_progress; create policy cp_own on public.chapter_progress for all to authenticated using(user_id=auth.uid() or public.is_admin()) with check(user_id=auth.uid() or public.is_admin());
drop policy if exists plans_own on public.plans; create policy plans_own on public.plans for all to authenticated using(user_id=auth.uid() or public.is_admin()) with check(user_id=auth.uid() or public.is_admin());
drop policy if exists planner_state_own on public.planner_state; create policy planner_state_own on public.planner_state for all to authenticated using(user_id=auth.uid() or public.is_admin()) with check(user_id=auth.uid() or public.is_admin());
drop policy if exists videos_read on public.videos; create policy videos_read on public.videos for select to anon,authenticated using(true);
drop policy if exists videos_admin on public.videos; create policy videos_admin on public.videos for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists analysis_read on public.analysis; create policy analysis_read on public.analysis for select to anon,authenticated using(true);
drop policy if exists analysis_admin on public.analysis; create policy analysis_admin on public.analysis for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists quizzes_read on public.quizzes; create policy quizzes_read on public.quizzes for select to anon,authenticated using(true);
drop policy if exists quizzes_admin on public.quizzes; create policy quizzes_admin on public.quizzes for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists mocks_read on public.mocks; create policy mocks_read on public.mocks for select to anon,authenticated using(true);
drop policy if exists mocks_admin on public.mocks; create policy mocks_admin on public.mocks for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists qbank_admin on public.qbank; create policy qbank_admin on public.qbank for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists pyq_read on public.pyq_items; create policy pyq_read on public.pyq_items for select to anon,authenticated using(true);
drop policy if exists pyq_admin on public.pyq_items; create policy pyq_admin on public.pyq_items for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists attempts_read on public.attempts; create policy attempts_read on public.attempts for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists attempts_ai_insert on public.attempts; create policy attempts_ai_insert on public.attempts for insert to authenticated with check(user_id=auth.uid() and kind='ai' and counted=false);
drop policy if exists mistakes_own on public.mistakes; create policy mistakes_own on public.mistakes for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists mistakes_update_own on public.mistakes; create policy mistakes_update_own on public.mistakes for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists unlocks_read on public.unlocks; create policy unlocks_read on public.unlocks for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists unlocks_insert on public.unlocks; create policy unlocks_insert on public.unlocks for insert to authenticated with check(user_id=auth.uid());
drop policy if exists unlocks_admin_update on public.unlocks; create policy unlocks_admin_update on public.unlocks for update to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists lb_events_read on public.lb_events; create policy lb_events_read on public.lb_events for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists study_time_own on public.study_time; create policy study_time_own on public.study_time for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists alerts_read on public.alerts; create policy alerts_read on public.alerts for select to anon,authenticated using(true);
drop policy if exists alerts_admin on public.alerts; create policy alerts_admin on public.alerts for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists alert_subs_own on public.alert_subs; create policy alert_subs_own on public.alert_subs for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists messages_insert on public.messages; create policy messages_insert on public.messages for insert to anon,authenticated with check(length(trim(body)) between 5 and 4000);
drop policy if exists messages_admin_read on public.messages; create policy messages_admin_read on public.messages for select to authenticated using(public.is_admin());
drop policy if exists usage_admin_read on public.usage; create policy usage_admin_read on public.usage for select to authenticated using(public.is_admin());
drop policy if exists point_events_read on public.point_events; create policy point_events_read on public.point_events for select to authenticated using(user_id=auth.uid() or public.is_admin());

-- Storage: private study PDFs and public site assets/QR code images.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
 ('pdfs','pdfs',false,52428800,array['application/pdf']),
 ('assets','assets',true,5242880,array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists ch_pdf_storage_read on storage.objects;
create policy ch_pdf_storage_read on storage.objects for select to authenticated using(
  bucket_id='pdfs' and exists(
    select 1 from public.pdfs p where p.file_path=name and (not p.hidden or public.is_admin())
    and (coalesce(p.price,0)=0 or public.is_admin() or exists(select 1 from public.payments pay where pay.user_id=auth.uid() and pay.pdf_id=p.id and pay.status='approved'))
  )
);
drop policy if exists ch_pdf_storage_admin on storage.objects;
create policy ch_pdf_storage_admin on storage.objects for all to authenticated using(bucket_id='pdfs' and public.is_admin()) with check(bucket_id='pdfs' and public.is_admin());
drop policy if exists ch_assets_public_read on storage.objects;
create policy ch_assets_public_read on storage.objects for select to anon,authenticated using(bucket_id='assets');
drop policy if exists ch_assets_admin on storage.objects;
create policy ch_assets_admin on storage.objects for all to authenticated using(bucket_id='assets' and public.is_admin()) with check(bucket_id='assets' and public.is_admin());

-- Function permissions.
grant usage on schema public to anon,authenticated;
grant select on public.chapters,public.pdfs,public.posts,public.settings,public.videos,public.analysis,public.quizzes,public.mocks,public.pyq_items to anon,authenticated;
grant select,insert,update,delete on public.profiles,public.payments,public.chapter_progress,public.plans,public.planner_state,public.attempts,public.mistakes,public.unlocks,public.alert_subs,public.study_time,public.messages to authenticated;
grant select,insert,update,delete on public.pdfs,public.posts,public.settings,public.chapters,public.videos,public.analysis,public.quizzes,public.mocks,public.qbank,public.pyq_items,public.alerts,public.profiles,public.payments,public.unlocks to authenticated;
grant usage,select on all sequences in schema public to authenticated;

grant execute on function public.is_admin() to anon,authenticated;
grant execute on function public.username_free(text) to anon,authenticated;
grant execute on function public.bump_download(bigint) to anon,authenticated;
grant execute on function public.get_setting(text,text) to authenticated;
grant execute on function public.set_username(text),public.save_onboarding(text,int),public.set_alerts(boolean),public.set_exam_date(date),public.quota(),public.use_feature(text),public.analytics(),public.quiz_start(text,bigint),public.quiz_submit(text,bigint,jsonb,int),public.lb_checkin(),public.lb_plan_done(),public.lb_ai_tool(text,bigint),public.lb_settle(),public.leaderboard(),public.request_unlock(text,text),public.admin_delete_student(uuid) to authenticated;
revoke all on function public.lb_add(uuid,date,text,text,numeric) from public,anon,authenticated;

commit;

-- Discipleship, Bible study, and praying together. ADDITIVE.
--
-- Who walks with whom, the Lifelines, when people met and what they read, the
-- church's own library of lessons, and prayers without names.
--
-- The app works before this is applied: the Disciples page, the lessons and the
-- prayers say that a database update is needed, and the Bible and the reading
-- plans, which don't need the database, are there from the start.
--
-- As in follow_ups, there is nowhere to write about a person. What two people
-- talk about stays between them. This keeps that they met, when, and what they
-- read.
--
-- APPLY: Supabase SQL editor, after the other two. Safe to re-run.

-- 1. The church's library of lessons ----------------------------------------------
create table if not exists public.studies (
  id uuid primary key default gen_random_uuid(),
  -- In the address: /study/talking-with-god
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (char_length(title) between 1 and 120),
  -- As people write it: 'John 15:1-8', or 'Proverbs 13:20; 17:17'.
  passage text not null check (char_length(passage) between 1 and 160),
  series text check (series is null or char_length(series) <= 80),
  position integer,
  big_idea text,
  opener text,
  questions text[] not null default '{}',
  live_it text,
  prayer text,
  -- A single reference, such as 'John 15:5'.
  memory_verse text check (memory_verse is null or char_length(memory_verse) <= 60),
  leader_notes text,
  -- Which of the app's ready-made lessons it began as, if any.
  starter text,
  is_published boolean not null default false,
  -- This week's lesson is the published one featured last.
  featured_at timestamptz,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists studies_starter_idx on public.studies (starter) where starter is not null;

-- 2. Disciplers and disciples ----------------------------------------------------------
create table if not exists public.disciples (
  id uuid primary key default gen_random_uuid(),
  discipler_id uuid not null references public.members (id) on delete cascade,
  disciple_id uuid not null references public.members (id) on delete cascade,
  -- 'prospect' is someone a leader hopes to disciple. The person isn't told.
  kind text not null default 'disciple' constraint disciples_kind_check check (kind in ('disciple', 'prospect')),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint disciples_not_oneself check (discipler_id <> disciple_id),
  constraint disciples_pair_key unique (discipler_id, disciple_id)
);
-- One discipler each. Several people may hope to disciple the same person.
create unique index if not exists disciples_one_discipler on public.disciples (disciple_id) where kind = 'disciple';

-- 3. Lifelines ----------------------------------------------------------------------------
create table if not exists public.lifelines (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  -- 0 is Sunday. Null when it moves around.
  day smallint check (day between 0 and 6),
  start_time time,
  place text check (place is null or char_length(place) <= 160),
  -- What they're reading now, when it isn't the same as everyone else.
  study_id uuid references public.studies (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.lifeline_people (
  lifeline_id uuid not null references public.lifelines (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  role text not null default 'member' constraint lifeline_people_role_check check (role in ('leader', 'co_leader', 'member')),
  created_at timestamptz not null default now(),
  primary key (lifeline_id, member_id)
);
create index if not exists lifeline_people_member_idx on public.lifeline_people (member_id);

-- 4. "We met" --------------------------------------------------------------------------------
create table if not exists public.meetups (
  id uuid primary key default gen_random_uuid(),
  -- Null for a discipler and their disciple, meeting on their own.
  lifeline_id uuid references public.lifelines (id) on delete cascade,
  led_by uuid references public.members (id) on delete set null,
  met_on date not null,
  study_id uuid references public.studies (id) on delete set null,
  passage text check (passage is null or char_length(passage) <= 160),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists meetups_met_on_idx on public.meetups (met_on desc);
-- One evening is one meeting. Whoever leads and whoever helps may both type it in on the way home.
create unique index if not exists meetups_one_evening_idx on public.meetups (lifeline_id, met_on desc) where lifeline_id is not null;

create table if not exists public.meetup_people (
  meetup_id uuid not null references public.meetups (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  primary key (meetup_id, member_id)
);
create index if not exists meetup_people_member_idx on public.meetup_people (member_id);

-- Two steps that must both happen or neither, and are safe to send twice.
create or replace function public.set_discipler(p_disciple uuid, p_discipler uuid, p_by uuid default null)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.disciples
   where disciple_id = p_disciple
     and (kind = 'disciple' or discipler_id = p_discipler);
  insert into public.disciples (discipler_id, disciple_id, kind, created_by)
  values (p_discipler, p_disciple, 'disciple', p_by);
end $$;

create or replace function public.save_meetup(
  p_id uuid,
  p_met_on date,
  p_people uuid[],
  p_led_by uuid default null,
  p_lifeline_id uuid default null,
  p_study_id uuid default null,
  p_passage text default null,
  p_by uuid default null
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.meetups (id, lifeline_id, led_by, met_on, study_id, passage, created_by)
  values (p_id, p_lifeline_id, p_led_by, p_met_on, p_study_id, p_passage, p_by)
  on conflict (id) do update
    set met_on = excluded.met_on, study_id = excluded.study_id, passage = excluded.passage;
  delete from public.meetup_people where meetup_id = p_id and member_id <> all (p_people);
  insert into public.meetup_people (meetup_id, member_id)
  select p_id, person from unnest(p_people) as person
  on conflict do nothing;
end $$;

-- 5. What we're studying at an event ------------------------------------------------------------
alter table public.events
  add column if not exists study_id uuid references public.studies (id) on delete set null,
  add column if not exists passage text;

do $$ begin
  alter table public.events
    add constraint events_passage_check check (passage is null or char_length(passage) <= 160);
exception when duplicate_object then null; end $$;

-- 6. Following up can end in more than a message ------------------------------------------------
-- 'disciples': that leader disciples them now. 'lifeline': they were put in one.
do $$ begin
  if to_regclass('public.follow_ups') is not null then
    alter table public.follow_ups drop constraint if exists follow_ups_action_check;
    alter table public.follow_ups add constraint follow_ups_action_check
      check (action in ('claimed', 'messaged', 'replied', 'coming', 'not_now', 'moved', 'wrong_number', 'disciples', 'lifeline'));
  end if;
end $$;

-- 7. Praying together, without names -------------------------------------------------------------
-- NOBODY MAY BE ABLE TO FIND OUT WHO WROTE A PRAYER. People were promised that, and some are
-- children. So there is no column for who wrote it, and there must never be one: no member, no
-- address, no browser. Not even a time, which could be held against the check-in list. Only the day.
create table if not exists public.prayers (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'ask' constraint prayers_kind_check check (kind in ('ask', 'thanks')),
  words text not null check (char_length(words) between 1 and 600),
  -- Who the writer wants to see it.
  audience text not null default 'everyone' constraint prayers_audience_check check (audience in ('everyone', 'leaders')),
  -- 'waiting' until a leader has read it, then on the 'wall' or with the 'leaders'.
  place text not null default 'waiting' constraint prayers_place_check check (place in ('waiting', 'wall', 'leaders')),
  -- What the phone that wrote it is told when it isn't on the wall: it names someone, or it
  -- sounds as if they need help now.
  reason text constraint prayers_reason_check check (reason in ('names', 'help')),
  from_leaders boolean not null default false,
  -- A fingerprint of a random key that only the phone that wrote it has. It opens this and says
  -- nothing about whose phone it is.
  key_hash text not null,
  prayed integer not null default 0 check (prayed >= 0),
  -- The leader who read it. Never the writer.
  read_by uuid references public.members (id) on delete set null,
  written_on date not null,
  -- After this day it is deleted.
  last_day date not null
);
create index if not exists prayers_place_idx on public.prayers (place, written_on desc);

create table if not exists public.prayer_updates (
  id uuid primary key default gen_random_uuid(),
  prayer_id uuid not null references public.prayers (id) on delete cascade,
  words text not null check (char_length(words) between 1 and 600),
  -- "God answered."
  answered boolean not null default false,
  place text not null default 'waiting' constraint prayer_updates_place_check check (place in ('waiting', 'wall', 'leaders')),
  read_by uuid references public.members (id) on delete set null,
  written_on date not null
);
create index if not exists prayer_updates_prayer_idx on public.prayer_updates (prayer_id);

-- Counted in one step, so two people praying at the same moment are two.
create or replace function public.pray_for(p_id uuid, p_take_back boolean default false)
returns void
language sql
set search_path = ''
as $$
  update public.prayers
     set prayed = greatest(prayed + case when p_take_back then -1 else 1 end, 0)
   where id = p_id and place = 'wall';
$$;

-- 8. Server only ---------------------------------------------------------------------------------
-- Supabase gives new tables to anon by default. Published lessons and the prayer wall are
-- public, but the pages read them on the server, so nothing here needs to be open.
do $$
declare
  name text;
begin
  foreach name in array array['studies', 'disciples', 'lifelines', 'lifeline_people', 'meetups', 'meetup_people', 'prayers', 'prayer_updates'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from public, anon, authenticated', name);
    execute format('grant all on public.%I to service_role', name);
  end loop;
end $$;

revoke all on function public.set_discipler(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.save_meetup(uuid, date, uuid[], uuid, uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.set_discipler(uuid, uuid, uuid) to service_role;
grant execute on function public.save_meetup(uuid, date, uuid[], uuid, uuid, uuid, text, uuid) to service_role;
revoke all on function public.pray_for(uuid, boolean) from public, anon, authenticated;
grant execute on function public.pray_for(uuid, boolean) to service_role;

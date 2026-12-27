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
-- They hoped for it before. If a leader takes the move back right after, they hope again: see set_discipler.
alter table public.disciples add column if not exists was_hope boolean not null default false;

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

-- Two steps that must both happen or neither, and are safe to send twice. `p_before` is who disciples them
-- now as far as the leader knows, or null for nobody. If it's somebody else, because another leader was
-- quicker, nothing changes: nobody loses a disciple without being asked. Gives back who disciples them now.
--
-- Undo is the same thing the other way around, a moment later. A phone puts back every hope it knows of. But
-- nobody is told that someone hopes to disciple THEM, so a leader who moves herself can't, and this does.
create or replace function public.set_discipler(p_disciple uuid, p_discipler uuid, p_by uuid default null, p_before uuid default null)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_now uuid;
  v_hoped boolean;
begin
  -- Of two leaders in the same second, the later one waits here, and then sees what the first one did.
  perform 1 from public.members where id = p_disciple for no key update;
  select discipler_id into v_now from public.disciples where disciple_id = p_disciple and kind = 'disciple';
  if v_now is null or v_now = p_before then
    v_hoped := exists (select from public.disciples where disciple_id = p_disciple and discipler_id = p_discipler and kind = 'prospect');
    update public.disciples set kind = 'prospect', was_hope = false
     where disciple_id = p_disciple and kind = 'disciple' and discipler_id <> p_discipler and was_hope and created_at > now() - interval '10 minutes';
    delete from public.disciples
     where disciple_id = p_disciple
       and (kind = 'disciple' or discipler_id = p_discipler);
    insert into public.disciples (discipler_id, disciple_id, kind, created_by, was_hope)
    values (p_discipler, p_disciple, 'disciple', p_by, v_hoped);
    v_now := p_discipler;
  end if;
  return v_now;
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

-- Everyone who has met with their discipler or Lifeline since a day. One question where the app would
-- need two, on pages that are opened while people wait at the door.
create or replace function public.met_since(day date)
returns setof uuid
language sql
stable
set search_path = ''
as $$
  select distinct there.member_id
    from public.meetup_people there
    join public.meetups meetup on meetup.id = there.meetup_id
   where meetup.met_on >= day
$$;

-- "We talked": the day a leader last talked with someone, called or wrote to them. Only that. What they
-- said is theirs, and there's nowhere to write it.
create table if not exists public.talks (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  leader_id uuid references public.members (id) on delete set null,
  talked_on date not null,
  how text not null constraint talks_how_check check (how in ('talked', 'called', 'messaged')),
  created_at timestamptz not null default now(),
  constraint talks_not_oneself check (member_id <> leader_id)
);
create index if not exists talks_day_idx on public.talks (talked_on desc);
create index if not exists talks_member_idx on public.talks (member_id, talked_on desc);
-- Tapped twice, or again after the answer got lost, it's one talk. An earlier version of this file let both in.
delete from public.talks a using public.talks b
 where a.ctid > b.ctid and a.member_id = b.member_id and a.leader_id = b.leader_id and a.talked_on = b.talked_on and a.how = b.how;
create unique index if not exists talks_once_idx on public.talks (member_id, leader_id, talked_on, how);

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
  -- 600 on the wall. Someone who tells the leaders what is happening to them may need more.
  words text not null check (char_length(words) between 1 and 2000),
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
  -- Whether it's this prayer's first, second or third. Two on one day would be in any order otherwise.
  nth int not null default 1,
  -- As many as the prayer itself may have.
  words text not null check (char_length(words) between 1 and 2000),
  -- "God answered."
  answered boolean not null default false,
  place text not null default 'waiting' constraint prayer_updates_place_check check (place in ('waiting', 'wall', 'leaders')),
  read_by uuid references public.members (id) on delete set null,
  written_on date not null
);
create index if not exists prayer_updates_prayer_idx on public.prayer_updates (prayer_id);

-- For a database where an earlier version of this file has run.
alter table public.prayer_updates add column if not exists nth int not null default 1;
alter table public.prayers drop constraint if exists prayers_words_check;
alter table public.prayers add constraint prayers_words_check check (char_length(words) between 1 and 2000);
alter table public.prayer_updates drop constraint if exists prayer_updates_words_check;
alter table public.prayer_updates add constraint prayer_updates_words_check check (char_length(words) between 1 and 2000);
drop function if exists public.pray_for(uuid, boolean);
drop function if exists public.set_discipler(uuid, uuid, uuid);

-- The one door for whatever a phone does here, reading included. The log of the database keeps the
-- address, the size and the time of every request, and may keep the size of the answer. This way it only
-- ever says "praying", and when.
--
-- Postgres itself also notes on each row which transaction wrote it last, and those numbers run in step
-- with the check-ins, which do have times. One question in the SQL editor would tell who had just come
-- in when a prayer was written. So every time, all of the prayers are written again, in an order that
-- means nothing.
--
-- `p` says what to do, and with what: see lib/prayers.ts. A second try never changes the words. A leader
-- may be reading them right now, and would put something on the wall that they haven't read.
create or replace function public.praying(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_do text := p ->> 'do';
  v_id uuid := (p ->> 'id')::uuid;
  v_today date := (p ->> 'today')::date;
  v_said text := 'ok';
  v_one uuid;
  v_answer jsonb;
  v_long int;
  v_filled int;
begin
  -- One at a time, or two of them would wait for each other's rows. Whoever only reads doesn't wait.
  if v_do <> 'read' then
    perform pg_advisory_xact_lock(hashtext('prayers'));
  elsif not pg_try_advisory_xact_lock(hashtext('prayers')) then
    v_do := 'nothing';
  end if;

  if v_do in ('write', 'update') and (p ->> 'most')::bigint <=
     (select count(*) from public.prayers where place = 'waiting') + (select count(*) from public.prayer_updates where place = 'waiting') then
    v_said := 'full';

  elsif v_do = 'write' then
    insert into public.prayers (id, key_hash, kind, words, audience, written_on, last_day)
    values (v_id, p ->> 'key_hash', p ->> 'kind', p ->> 'words', p ->> 'audience', v_today, (p ->> 'last_day')::date)
    on conflict (id) do nothing;
    if not found and exists (select from public.prayers where id = v_id and key_hash = p ->> 'key_hash' and words <> p ->> 'words') then
      v_said := 'another';
    end if;

  elsif v_do = 'update' then
    update public.prayers set last_day = (p ->> 'last_day')::date
     where id = (p ->> 'prayer')::uuid and key_hash = p ->> 'key_hash' and last_day >= v_today;
    if not found then
      v_said := 'gone';
    else
      insert into public.prayer_updates (id, prayer_id, nth, words, answered, written_on)
      values (v_id, (p ->> 'prayer')::uuid,
              (select coalesce(max(nth), 0) + 1 from public.prayer_updates where prayer_id = (p ->> 'prayer')::uuid),
              p ->> 'words', (p ->> 'answered')::boolean, v_today)
      on conflict (id) do nothing;
      if not found and exists (select from public.prayer_updates where id = v_id and prayer_id = (p ->> 'prayer')::uuid and words <> p ->> 'words') then
        v_said := 'another';
      end if;
    end if;

  elsif v_do = 'take down' then
    delete from public.prayers where id = v_id and key_hash = p ->> 'key_hash';

  elsif v_do in ('prayed', 'not after all') then
    update public.prayers set prayed = greatest(prayed + case when v_do = 'prayed' then 1 else -1 end, 0)
     where id = v_id and place = 'wall';
  end if;

  if v_do <> 'nothing' then
    delete from public.prayers where last_day < v_today;
    for v_one in select id from public.prayers order by random() loop
      update public.prayers set place = place where id = v_one;
    end loop;
    for v_one in select id from public.prayer_updates order by random() loop
      update public.prayer_updates set place = place where id = v_one;
    end loop;
  end if;

  v_answer := jsonb_build_object(
    'said', v_said,
    'prayers', (select coalesce(jsonb_agg(prayer), '[]') from public.prayers prayer),
    'updates', (select coalesce(jsonb_agg(one), '[]') from public.prayer_updates one)
  );
  -- All of them are in every answer, so it would grow at the very second somebody writes one, by as many
  -- letters as they wrote. Random letters fill it up to a round number, and which one that is depends on
  -- chance too, so there's no moment at which it steps up to the next. A few more, because the answer may
  -- be made smaller on its way.
  v_long := octet_length(v_answer::text);
  v_filled := ceil((v_long + random() * 16384) / 16384)::int * 16384 + (random() * 4096)::int;
  return v_answer || jsonb_build_object('pad', (
    select coalesce(string_agg(md5(random()::text), ''), '') from generate_series(1, (v_filled - v_long) / 32)
  ));
end $$;

-- A leader deletes some: only what's still where they saw it. Behind the same lock, or this and the
-- function above could each wait for a prayer that the other one is holding.
create or replace function public.delete_prayers(p_prayers uuid[], p_updates uuid[], p_was text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_prayers int;
  v_updates int;
begin
  perform pg_advisory_xact_lock(hashtext('prayers'));
  delete from public.prayers where id = any(p_prayers) and place = p_was;
  get diagnostics v_prayers = row_count;
  delete from public.prayer_updates where id = any(p_updates) and place = p_was;
  get diagnostics v_updates = row_count;
  return jsonb_build_object(
    'deleted', v_prayers + v_updates,
    'left', (select count(*) from public.prayers where id = any(p_prayers)) + (select count(*) from public.prayer_updates where id = any(p_updates))
  );
end $$;

-- Which copy of this file ran last. An admin's Home says so when it's older than what the app needs.
-- Add one here, and in lib/migrated.ts, with every change to this file.
create or replace function public.discipleship_version()
returns int
language sql
immutable
set search_path = ''
as 'select 2';

-- 8. Server only ---------------------------------------------------------------------------------
-- Supabase gives new tables to anon by default. Published lessons and the prayer wall are
-- public, but the pages read them on the server, so nothing here needs to be open.
do $$
declare
  name text;
begin
  foreach name in array array['studies', 'disciples', 'lifelines', 'lifeline_people', 'meetups', 'meetup_people', 'talks', 'prayers', 'prayer_updates'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from public, anon, authenticated', name);
    execute format('grant all on public.%I to service_role', name);
  end loop;
end $$;

revoke all on function public.set_discipler(uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.save_meetup(uuid, date, uuid[], uuid, uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.set_discipler(uuid, uuid, uuid, uuid) to service_role;
grant execute on function public.save_meetup(uuid, date, uuid[], uuid, uuid, uuid, text, uuid) to service_role;
revoke all on function public.met_since(date) from public, anon, authenticated;
grant execute on function public.met_since(date) to service_role;
revoke all on function public.praying(jsonb) from public, anon, authenticated;
grant execute on function public.praying(jsonb) to service_role;
revoke all on function public.delete_prayers(uuid[], uuid[], text) from public, anon, authenticated;
grant execute on function public.delete_prayers(uuid[], uuid[], text) to service_role;
revoke all on function public.discipleship_version() from public, anon, authenticated;
grant execute on function public.discipleship_version() to service_role;

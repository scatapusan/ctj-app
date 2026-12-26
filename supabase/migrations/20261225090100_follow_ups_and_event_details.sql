-- Follow-ups, a headcount, and a time and place for events. ADDITIVE.
--
-- APPLY AFTER 20261225090000, and before the new app goes live
-- (docs/update-december-2026.md). The old app doesn't notice any of this.
--
-- The new app also copes if this comes later. Until then the follow-up list
-- shows who is new without remembering who reached out, closing the door shows
-- the recap without saving the headcount, and events have no time or place.
-- Each switches on by itself within a minute of running this.
--
-- Supabase SQL editor. Safe to re-run.

-- 1. Follow-ups ------------------------------------------------------------------
-- One row each time a leader taps what happened, so that two leaders don't
-- message the same person and nobody is forgotten.
--
-- There is deliberately nowhere to type. Every leader login can open every
-- profile, many of these people are minors, and why someone stopped coming is
-- not something a database should hold. That belongs with the pastor, in person.
create table if not exists public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  leader_id uuid references public.members (id) on delete set null,
  -- Kept as text so the row still says who it was after that leader's account
  -- is gone.
  leader_name text not null,
  action text not null
    constraint follow_ups_action_check
    -- The last two come with the update after this one. They're here too, for whoever runs that one first.
    check (action in ('claimed', 'messaged', 'replied', 'coming', 'not_now', 'moved', 'wrong_number', 'disciples', 'lifeline')),
  created_at timestamptz not null default now()
);

create index if not exists follow_ups_member_idx on public.follow_ups (member_id, created_at desc);

-- Supabase grants new tables to anon by default. This one is server-only.
alter table public.follow_ups enable row level security;
revoke all on public.follow_ups from public, anon, authenticated;
grant all on public.follow_ups to service_role;

-- 2. When, where, and how many came ------------------------------------------------
alter table public.events
  add column if not exists start_time time,
  add column if not exists location text,
  -- People counted in the room when the door was closed. Compared with the
  -- number of names, it says whether the list can be trusted: only complete
  -- lists count when working out who hasn't been seen lately.
  add column if not exists headcount integer,
  add column if not exists door_closed_at timestamptz,
  add column if not exists door_closed_by text;

do $$ begin
  alter table public.events
    add constraint events_location_check check (location is null or char_length(location) <= 160);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.events
    add constraint events_headcount_check check (headcount is null or headcount between 0 and 5000);
exception when duplicate_object then null; end $$;

-- 3. Who brought them -----------------------------------------------------------------
alter table public.members
  add column if not exists invited_by text;

do $$ begin
  alter table public.members
    add constraint members_invited_by_check check (invited_by is null or char_length(invited_by) <= 120);
exception when duplicate_object then null; end $$;

-- 4. The birthday given on a retreat form ------------------------------------------------
-- The form asks everyone. For someone on file without a birthday, the answer is
-- what tells a leader on the day whether they're a minor. It is kept with the
-- registration, not copied onto the profile: that would let a stranger fill in
-- someone's birthday.
alter table public.attendance
  add column if not exists birthdate date;

-- 5. Who did what ------------------------------------------------------------------------------
-- Downloads, deletes and access changes, so that if a file of members' addresses
-- turns up in a group chat, someone can find out where it came from. Ids only:
-- the name of a person who asked to be erased must not live on in a log.
create table if not exists public.leader_log (
  id uuid primary key default gen_random_uuid(),
  leader_id uuid references public.members (id) on delete set null,
  leader_name text not null,
  action text not null,
  subject_id uuid,
  event_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists leader_log_created_idx on public.leader_log (created_at desc);

alter table public.leader_log enable row level security;
revoke all on public.leader_log from public, anon, authenticated;
grant all on public.leader_log to service_role;

-- 6. The door list is always read by event --------------------------------------------------
create index if not exists attendance_event_id_idx on public.attendance (event_id);

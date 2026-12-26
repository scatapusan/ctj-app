-- PIN and access security.
--
-- 1. Closes a direct door into the database. register_and_checkin was revoked
--    from PUBLIC, but Supabase grants every new function to `anon` and
--    `authenticated` BY NAME, and revoking from PUBLIC does not touch those.
--    Anyone holding the public key that ships in the website could call it and
--    create members or mark attendance, skipping consent and validation.
-- 2. Hashes PINs. They were stored as typed, readable by anyone with access to
--    the table or a backup.
-- 3. Retires the shared starter PIN. '1234' now only means "no PIN chosen yet":
--    verify_pin never accepts it, so it opens nothing.
-- 4. Puts emails in lower case, which is how the app looks for them.
-- 5. Adds a shared counter for failed PIN attempts. The app's own counter lives
--    in one server's memory, and Vercel runs many servers.
--
-- APPLY BEFORE THE NEW APP GOES LIVE (docs/update-december-2026.md): until this
-- has run, strangers can add people. The old app keeps working on the updated
-- database: verify_pin keeps its name and arguments, and hashing happens in a
-- trigger, so code that writes a plain PIN is fine. The new app also copes if
-- this comes later.
--
-- EXPECT: '1234' stops opening profiles at once, in the old app too. Nobody's
-- PIN changes. Leaders already signed in to the new app sign in once more,
-- because a sign-in is tied to the stored PIN.
--
-- Supabase SQL editor. Safe to re-run.

-- 1. No anonymous function calls ----------------------------------------------
-- Re-running the very first migration by hand brings back an old two-argument
-- copy of this function, and then every sign-up fails as "not unique". Clear it
-- if it's there.
drop function if exists public.register_and_checkin(jsonb, uuid);

revoke all on function public.register_and_checkin(jsonb, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.register_and_checkin(jsonb, uuid, text, jsonb) to service_role;

-- 2. Hashed PINs ---------------------------------------------------------------
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- pgcrypto lives in `extensions` on most Supabase projects and in `public` on
-- some older ones; the search_path below finds it in either. SECURITY DEFINER so
-- that hashing never depends on what the writing role can see: if it did, a
-- missing grant would turn into a failed PIN change.
create or replace function public.members_protect_pin()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if new.pin is null or btrim(new.pin) = '' then
    new.pin := '1234';
  end if;
  -- '1234' stays readable on purpose: it is the marker for "no PIN yet", and it
  -- is what lets the console count how many people still need to choose one.
  if new.pin <> '1234' and new.pin !~ '^\$2[abxy]\$' then
    new.pin := crypt(new.pin, gen_salt('bf', 8));
  end if;
  return new;
end;
$$;

revoke all on function public.members_protect_pin() from public, anon, authenticated;

drop trigger if exists members_protect_pin on public.members;
create trigger members_protect_pin
  before insert or update of pin on public.members
  for each row execute function public.members_protect_pin();

-- 3. verify_pin: compares hashes, never accepts the starter PIN ----------------
create or replace function public.verify_pin(p_member_id uuid, p_pin text)
returns boolean
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  select exists (
    select 1
      from public.members m
     where m.id = p_member_id
       and p_pin is not null
       and m.pin <> '1234'
       and case
             when m.pin ~ '^\$2[abxy]\$' then m.pin = crypt(p_pin, m.pin)
             else m.pin = p_pin
           end
  );
$$;

revoke all on function public.verify_pin(uuid, text) from public, anon, authenticated;
grant execute on function public.verify_pin(uuid, text) to service_role;

-- One PIN for another, in one step: it only changes while the old one still is
-- the right one. In two steps, somebody who knew the PIN could put it back at the
-- very moment an admin gave that person a new one. Returns what's stored now, or
-- nothing when it wasn't changed.
create or replace function public.change_pin(p_member_id uuid, p_current text, p_new text)
returns text
language sql
security definer
set search_path = public, extensions, pg_temp
as $$
  update public.members m
     set pin = p_new
   where m.id = p_member_id
     and m.pin <> '1234'
     and case
           when m.pin ~ '^\$2[abxy]\$' then m.pin = crypt(p_current, m.pin)
           else m.pin = p_current
         end
  returning m.pin;
$$;

revoke all on function public.change_pin(uuid, text, text) from public, anon, authenticated;
grant execute on function public.change_pin(uuid, text, text) to service_role;

-- Hash what is already there. Setting pin to itself is enough to fire the trigger.
update public.members
   set pin = pin
 where pin <> '1234'
   and pin !~ '^\$2[abxy]\$';

-- 4. Emails in lower case --------------------------------------------------------
-- The import kept them as people had typed them, and the app looks for them in
-- lower case. Someone saved as Juan@... is told they aren't on the list, and
-- becomes a second person. Two records that would end up with one email are left
-- as they are: that is one person twice, and somebody has to choose.
update public.members m
   set email = lower(btrim(m.email))
 where m.email <> lower(btrim(m.email))
   and not exists (
     select 1
       from public.members other
      where other.id <> m.id
        and lower(btrim(other.email)) = lower(btrim(m.email))
   );

-- 5. Shared attempt counter ----------------------------------------------------
-- `key` is a keyed hash made by the app, so no email or IP address is stored.
create table if not exists public.auth_throttle (
  key text primary key,
  hits integer not null default 0,
  window_ends_at timestamptz not null
);
alter table public.auth_throttle enable row level security;
revoke all on public.auth_throttle from public, anon, authenticated;
grant all on public.auth_throttle to service_role;

-- p_cost 0 looks without counting, for limits that only count failures.
create or replace function public.throttle_hit(
  p_key text,
  p_limit integer,
  p_window_seconds integer,
  p_cost integer default 1
)
returns table (allowed boolean, retry_after integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_hits integer;
  v_ends timestamptz;
begin
  delete from public.auth_throttle where window_ends_at < now() - interval '1 day';

  insert into public.auth_throttle as t (key, hits, window_ends_at)
  values (p_key, p_cost, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update
     set hits = case when t.window_ends_at <= now() then p_cost else t.hits + p_cost end,
         window_ends_at = case when t.window_ends_at <= now() then excluded.window_ends_at else t.window_ends_at end
  returning t.hits, t.window_ends_at into v_hits, v_ends;

  return query
    select case when p_cost = 0 then v_hits < p_limit else v_hits <= p_limit end,
           greatest(1, ceil(extract(epoch from (v_ends - now()))))::integer;
end;
$$;

create or replace function public.throttle_clear(p_key text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.auth_throttle where key = p_key;
$$;

revoke all on function public.throttle_hit(text, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.throttle_clear(text) from public, anon, authenticated;
grant execute on function public.throttle_hit(text, integer, integer, integer) to service_role;
grant execute on function public.throttle_clear(text) to service_role;

-- 6. Check it worked -----------------------------------------------------------
--   select p.proname, has_function_privilege('anon', p.oid, 'execute') as anyone_can_call
--     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname in ('register_and_checkin', 'verify_pin', 'throttle_hit', 'throttle_clear');
--     -> anyone_can_call must be false on every row
--
--   select count(*) from public.members where pin <> '1234' and pin !~ '^\$2';
--     -> must be 0
--
--   select first_name, last_name, email from public.members where email <> lower(btrim(email));
--     -> must be nobody. Anyone listed has a second record under the same email.

# Putting the December 2026 update live

About twenty minutes, best done a week or more before the next fellowship. Do steps 1 to 3 on the same day: the new privacy page describes the app as it is after step 3. If you're interrupted, nothing breaks. The app works at every step.

## 1. Make a copy first

In Supabase, open **Table Editor** and export `members`, `events` and `attendance` as CSV. Keep the files somewhere private and delete them once everything has settled: they hold everybody's details.

## 2. Put the new app live

Merge the branch and let Vercel deploy it. No new settings are needed.

Every leader signs in once more. After that they stay signed in for 100 days on their own phone, and are only asked for their PIN again before opening someone's personal details.

Until step 3 is done, the app hides what it can't do yet: headcounts, event times and places, who invited whom, remembering who has messaged whom, and the log of what leaders did.

## 3. Run the two database updates

In Supabase, open **SQL Editor**, paste each file whole, and press Run. In this order:

1. `supabase/migrations/20261225090000_pin_and_access_security.sql`
2. `supabase/migrations/20261225090100_follow_ups_and_event_details.sql`

Both can be run twice without harm. Leaders sign in once more after the first one. Nobody's PIN changes.

Then paste this to check:

```sql
select
  has_function_privilege('anon', 'public.register_and_checkin(jsonb, uuid, text, jsonb)', 'execute') as strangers_can_add_people,
  (select count(*) from public.members where pin <> '1234' and pin not like '$2%') as pins_still_readable,
  (select count(*) from public.members where pin = '1234' and not is_guest) as members_without_a_pin,
  to_regclass('public.follow_ups') is not null as follow_ups_ready;
```

You want `false`, `0`, a number around 61, and `true`.

## 4. Tidy up what came from the old app

Sign in as an admin and open **More, Admin tools**.

- **Birthdays.** The ones brought over from Bubble were probably saved one day early. The fellowship called "Feb 22, 2026" was saved as February 21 the same way. It lists each person with the date on file and the date it probably should be. Ask two or three of them first. Then untick anyone whose date on file is right, and move the rest. You get to do this once, for everybody together. After that, fix a birthday on the person's own profile.
- **Photos.** Eighteen profile photos are still on Bubble's servers, where anyone with the link can open them and where they disappear if that account is closed. One button brings them over.

In **Events**, correct the date of the February fellowship, and delete the 31 March event if it was only a test.

## 5. Before the next fellowship

- Set the event up in **Events**, with its time and place. "Same as last time" fills most of it in.
- Print the **permanent door poster**. It has one QR code that works for every fellowship.
- Send leaders [the guide for the door](leaders-guide.md), and let them practise with `npm run demo`.
- On the night, before you go home, **close the door**: count the room and type the number in. That count is what lets the app tell "wasn't there" from "nobody tapped them in".

## What people will notice

- **Members who never chose a PIN** (about 61 of 77) choose one the first time they open their own page. They confirm their birthday and the last four digits of their mobile number. Checking in never needs a PIN.
- **Totals go down a little.** People who signed up for the retreat and weren't marked used to be counted as having come. Now they aren't.
- **The Google Sheet** gets the right times from now on. Rows already there are eight hours early; "Copy everything to the Google Sheet" in Admin tools rewrites them.

## If something goes wrong

In Vercel, open **Deployments**, find the one from before, and choose **Instant Rollback** (or **Promote to Production**). Leave the database updates in place: the old app was tested against them and still works. The one difference is that `1234` no longer opens anyone's profile there either, so an admin who presses "Reset PIN" in the old app is giving out a PIN that does nothing.

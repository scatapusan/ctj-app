# Putting the December 2026 update live

About half an hour, all on one day, and best a week or more before the next fellowship. Keep to this order. If you're interrupted, nothing breaks: check-in works after every step.

## 1. Make a copy first

In Supabase, open **Table Editor** and export `members`, `events` and `attendance` as CSV. Keep the files somewhere private, and delete them once everything has settled: they hold everybody's details.

The members file also has everyone's PIN as typed, yours included. Delete the `pin` column before you keep it.

## 2. Run the two database updates

This comes before the new app because it closes a hole: until it has run, a stranger can add people to your list.

In Supabase, open **SQL Editor**. Open each file here, copy all of it, paste it in, and press **Run**. In this order:

1. [The first file](../supabase/migrations/20261225090000_pin_and_access_security.sql), `20261225090000_pin_and_access_security.sql`
2. [The second file](../supabase/migrations/20261225090100_follow_ups_and_event_details.sql), `20261225090100_follow_ups_and_event_details.sql`

Supabase may ask you to confirm the first one, because it replaces an old function. That's expected, so confirm it. Both can be run twice without harm.

Then paste this to check:

```sql
select
  has_function_privilege('anon', 'public.register_and_checkin(jsonb, uuid, text, jsonb)', 'execute') as strangers_can_add_people,
  (select count(*) from public.members where pin <> '1234' and pin not like '$2%') as pins_still_readable,
  (select count(*) from public.members where email <> lower(btrim(email))) as emails_with_capitals,
  to_regclass('public.follow_ups') is not null as follow_ups_ready,
  (select count(*) from public.members where pin = '1234' and not is_guest) as members_without_a_pin;
```

You want `false`, `0`, `0`, `true`, and a number around 61.

If `emails_with_capitals` isn't `0`, that many people are on file twice under one email. This says who:

```sql
select first_name, last_name, email from public.members where email <> lower(btrim(email));
```

After step 3, find them in **People**, delete the record with less on it, and run the first file again.

The old app keeps working in the meantime. The one thing people may notice is that `1234` no longer opens anyone's profile: it says "Incorrect PIN". They get to choose a PIN of their own after the next step.

## 3. Put the new app live

Merge the branch and let Vercel deploy it. No new settings are needed.

Every leader signs in once more. After that they stay signed in for 100 days on their own phone, and are only asked for their PIN again before opening someone's personal details.

(The new app also copes if step 2 comes later. It hides what it can't do yet, and shows it within a minute of the updates.)

## 4. Tidy up what came from the old app

Sign in as an admin and open **More**, then **Admin tools**.

- **Birthdays.** The ones brought over from Bubble were probably saved one day early. The fellowship called "Feb 22, 2026" was saved as February 21 the same way. You'll see each person with the date on file and the date it probably should be. Ask two or three of them first. Uncheck anyone whose saved date is right, then move the rest. You do this once, for everybody together. After that, fix a birthday on the person's own page.
- **Photos.** Eighteen profile photos are still on Bubble, where anyone with the link can open them, and where they disappear if that account is closed. Tap **Bring them over**. The old copies stay on Bubble until you delete them there or close that app.
- **Google Sheet.** The times already in it are eight hours early. Tap **Copy everything to the Sheet** and it writes them all again. That clears both tabs first, so if your team typed notes beside the rows, copy those to another tab before you start.

In **Events**, correct the date of the February fellowship, and delete the March 31 event if it was only a test.

## 5. Before the next fellowship

- Set the event up in **Events**, with its time and place. **Same as last time** fills most of it in.
- In **Events**, open **One QR for every event** and print the door poster. It works for every fellowship. No printer? **Save as picture** and send it to someone who has one.
- Send leaders [the guide for the door](leaders-guide.md). To let them practice, ask whoever looks after the app to run `npm run demo`.
- On the night, before people start going home, count the room, tap **Close the door** and type the number in. That count is what lets the app tell "wasn't there" from "nobody tapped them in".

## What people will notice

- **Members who never chose a PIN** (about 61 of 77) choose one the first time they open their own page. They confirm their birthday and the last four digits of the number we have. If we don't have both, an admin gives them their first PIN, from their page in **People**. Checking in never needs a PIN.
- **Totals go down a little.** People who signed up for the retreat and weren't marked used to be counted as having come. Now they aren't.

## If something goes wrong

In Vercel, open **Deployments**, find the one from before, and choose **Instant Rollback** (or **Promote to Production**). Leave the database updates in place: the old app works with them. Three things to know while you're back on it:

- **Anyone who tapped "I'm coming" is told they're already in, and they aren't.** On the old **Check-in** screen, pick the event. They're under **Pre-registered**. Tap **Mark attended** for each one who's really there.
- **PINs of 5 to 8 digits don't fit.** The old app has four boxes, so people who chose a longer one can't open their own profile. Checking in still works, and so does signing in as a leader.
- **Don't use "Reset PIN".** It gives people `1234`, which opens nothing now.

After a rollback, Vercel doesn't put new versions live by itself. When the new app is ready again, find it in **Deployments** and choose **Promote to Production**.

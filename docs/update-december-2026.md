# Putting the December 2026 update live

About half an hour, all on one day, and best a week or more before the next fellowship. Keep to this order. If you're interrupted, nothing breaks: check-in works after every step.

Before you start, sign in to Supabase, GitHub and Vercel on a laptop. You'll need all three.

## 1. Make a copy first

In Supabase, open **Table Editor** and export `members`, `events` and `attendance` as CSV. Keep the files somewhere private, and delete them once everything has settled: they hold everybody's details.

The members file also has everyone's PIN as typed, yours included. Delete the `pin` column before you keep it.

## 2. Run the three database updates

This comes before the new app because the first one closes a hole: until it has run, a stranger can add people to your list.

In Supabase, open **SQL Editor**. Then, for each file, in this order:

1. Open it here, and copy all of it. (On GitHub, the button with two small squares above the file copies everything.)
2. Paste it into an empty query, and press **Run**.
3. Wait until it says **Success**. Then do the next one.

| | File | What it switches on | If it waits |
|---|---|---|---|
| 1 | [`20261225090000_pin_and_access_security.sql`](../supabase/migrations/20261225090000_pin_and_access_security.sql) | Strangers can't add people anymore, and nobody can read a PIN | The hole stays open. Don't leave this one for later |
| 2 | [`20261225090100_follow_ups_and_event_details.sql`](../supabase/migrations/20261225090100_follow_ups_and_event_details.sql) | Follow-ups, the count when you close the door, an event's time and place, and the log of who downloaded or deleted something | Follow-ups can't remember who reached out, the count isn't kept, and events have no time or place |
| 3 | [`20261226090000_discipleship_and_bible_study.sql`](../supabase/migrations/20261226090000_discipleship_and_bible_study.sql) | Disciples, Lifelines, "We met", your own library of lessons, this week's lesson, and what you're studying at an event | **Disciples** and **Lessons** say that they're waiting for it. The Bible and the reading plans work without it |

Supabase may ask if you're sure. That's expected: the first file replaces an old function, and the other two make new tables, which they close to strangers themselves. Say yes. All three can be run twice without harm, and if you happened to do them in another order, that's fine too.

If you see an error in red instead, nothing from that file was saved, and people can still check in. Stop there, and send the message to whoever looks after the app.

Then paste this to check:

```sql
select
  has_function_privilege('anon', 'public.register_and_checkin(jsonb, uuid, text, jsonb)', 'execute') as strangers_can_add_people,
  (select count(*) from public.members where pin <> '1234' and pin not like '$2%') as pins_still_readable,
  (select count(*) from public.members where email <> lower(btrim(email))) as emails_with_capitals,
  to_regclass('public.follow_ups') is not null as follow_ups_ready,
  to_regclass('public.meetup_people') is not null as disciples_and_lessons_ready,
  coalesce(has_table_privilege('anon', to_regclass('public.meetup_people'), 'select'), false) as strangers_can_see_meetings,
  (select count(*) from public.members where pin = '1234' and not is_guest) as members_without_a_pin;
```

| It says | You want |
|---|---|
| `strangers_can_add_people` | `false` |
| `pins_still_readable` | `0` |
| `emails_with_capitals` | `0` |
| `follow_ups_ready` | `true` |
| `disciples_and_lessons_ready` | `true` |
| `strangers_can_see_meetings` | `false` |
| `members_without_a_pin` | a number around 61 |

If `emails_with_capitals` isn't `0`, that many people are on file twice under one email. This says who:

```sql
select first_name, last_name, email from public.members where email <> lower(btrim(email));
```

After step 3, find them in **People**, delete the record with less on it, and run the first file again.

The old app keeps working in the meantime. The one thing people may notice is that `1234` no longer opens anyone's profile: it says "Incorrect PIN". They get to choose a PIN of their own after the next step.

## 3. Put the new app live

Merge the branch on GitHub and let Vercel deploy it. No new settings are needed.

Then look at it on your phone. The front page now has **Home**, **Study**, **Bible** and **My page** along the bottom. Tap **Leaders** and sign in. If an update from step 2 is missing, **Home** tells you which one.

Every leader signs in once more. After that they stay signed in for 100 days on their own phone, and are only asked for their PIN again before opening someone's personal details.

(The new app also copes if step 2 comes later. It hides what it can't do yet, and shows it within a minute of the updates.)

## 4. Tidy up what came from the old app

Sign in as an admin and open **More**, then **Admin tools**.

- **Birthdays.** The ones brought over from Bubble were probably saved one day early. The fellowship called "Feb 22, 2026" was saved as February 21 the same way. You'll see each person with the date on file and the date it probably should be. Ask two or three of them first. Uncheck anyone whose saved date is right, then move the rest. You do this once, for everybody together. After that, fix a birthday on the person's own page.
- **Photos.** Eighteen profile photos are still on Bubble, where anyone with the link can open them, and where they disappear if that account is closed. Tap **Bring them over**. The old copies stay on Bubble until you delete them there or close that app.
- **Google Sheet.** The times already in it are eight hours early. Tap **Copy everything to the Sheet** and it writes them all again. That clears both tabs first, so if your team typed notes beside the rows, copy those to another tab before you start.

In **Events**, correct the date of the February fellowship, and delete the March 31 event if it was only a test.

## 5. The first week of Disciples and Study

From the first day, people will open **Study** and look at their own page. Until you've done this there's little to see, so do the first two soon.

1. **Have a pastor read the First steps lessons.** Eight short ones for someone who is new to faith, a few minutes each. They were drafted with AI, so somebody who knows what the church teaches has to read them first. Send them [this page](for-the-pastor.md) too: it has what only they can decide, such as who a leader calls when a child is in danger. They're under **More**, **Lessons**, **Ready-made lessons**. At the end of each one: **Add to our library**, or **Change it first**. Nobody outside the leaders sees a lesson before that.
2. **Choose this week's lesson**, at the top of **Lessons**. It goes on the front page and on top of **Study**, and every Lifeline sees it too.
3. **Connect the names people wrote.** On their profiles, 32 people wrote who disciples them, 24 who leads their Lifeline, 14 their disciples, and 9 who they hope to disciple. Until now that was only text. Open **Disciples**, **Everyone**, and tap **Names people wrote**. The app says who each one probably is, and you tap **Yes** if that's right. Ask when you aren't sure. Nobody gets a message about it, but they'll see their discipler on their own page.
4. **Set up the Lifelines**, in **Disciples**, **Lifelines**: the name, the day, the time, the place, who leads and who is in it.
5. **Tell whoever leads or disciples someone.** Send them [the leaders' guide](leaders-guide.md). Those who aren't core leaders find their own people on **My page**, once they've chosen a PIN.
6. **Tell everyone**, once there's a lesson to read. Something like this, with the link to the site:

   > There's something new in our app! Tap Study to read this week's lesson, or Bible to open any chapter. You don't need to sign in. And on My page you can see your Lifeline, and who walks with you.

   Parents should hear about it too: the church now keeps who disciples their child, and when they met. The privacy page, at the bottom of the site, says exactly what.

## 6. Before the next fellowship

- Set the event up in **Events**, with its time and place. **Same as last time** fills most of it in.
- In **Events**, open **One QR for every event** and print the door poster. It works for every fellowship. No printer? **Save as picture** and send it to someone who has one.
- In the event's form, say what you'll be studying. Everyone who checks in can then open it with one tap.
- Send leaders [the leaders' guide](leaders-guide.md). To let them practice, ask whoever looks after the app to run `npm run demo`.
- On the night, before people start going home, count the room, tap **Close the door** and type the number in. That count is what lets the app tell "wasn't there" from "nobody tapped them in".

## What people will notice

- **Members who never chose a PIN** (about 61 of 77) choose one the first time they open their own page. They confirm their birthday and the last four digits of the number we have. If we don't have both, an admin gives them their first PIN, from their page in **People**. Checking in never needs a PIN.
- **Study and Bible are new, and open to everyone.** Nobody has to sign in to read, and no leader sees what anyone reads there.
- **Their own page starts with their Lifeline and who disciples them**, once you've connected them. The box where they typed those names is gone by then.
- **Totals go down a little.** People who signed up for the retreat and weren't marked used to be counted as having come. Now they aren't.

## If something goes wrong

In Vercel, open **Deployments**, find the one from before, and choose **Instant Rollback** (or **Promote to Production**). Leave the database updates in place: the old app works with them. Four things to know while you're back on it:

- **Anyone who tapped "I'm coming" is told they're already in, and they aren't.** On the old **Check-in** screen, pick the event. They're under **Pre-registered**. Tap **Mark attended** for each one who's really there.
- **PINs of 5 to 8 digits don't fit.** The old app has four boxes, so people who chose a longer one can't open their own profile. Checking in still works, and so does signing in as a leader.
- **Don't use "Reset PIN".** It gives people `1234`, which opens nothing now.
- **Disciples, Lifelines, lessons and the Bible aren't in the old app.** Links to them don't open. What you recorded is still there when the new app is back.

After a rollback, Vercel doesn't put new versions live by itself. When the new app is ready again, find it in **Deployments** and choose **Promote to Production**.

### Taking out the third database update

You shouldn't need this. The old app doesn't notice the update, and the new one is fine with nobody using it. But if the church decides not to keep who disciples whom, this deletes it for good: every Lifeline, every meeting, and every lesson in your library.

```sql
drop table if exists public.meetup_people, public.meetups, public.lifeline_people, public.lifelines, public.disciples;
alter table public.events drop column if exists study_id, drop column if exists passage;
drop table if exists public.studies;
drop function if exists public.set_discipler(uuid, uuid, uuid);
drop function if exists public.save_meetup(uuid, date, uuid[], uuid, uuid, uuid, text, uuid);
```

The app then works as it does before the update. To have it back, empty, run the third file again.

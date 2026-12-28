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
| 3 | [`20261226090000_discipleship_and_bible_study.sql`](../supabase/migrations/20261226090000_discipleship_and_bible_study.sql) | Disciples and their map, Lifelines, "We talked" and "We met", your own library of lessons, this week's lesson, what you're studying at an event, and prayers without names | **Disciples** and **Lessons** say that they're waiting for it, and **Pray** says that it's coming. The Bible and the reading plans work without it |

Supabase may ask if you're sure. That's expected: the first file replaces an old function, and the other two make new tables, which they close to strangers themselves. Say yes. All three can be run twice without harm, and if you happened to do them in another order, that's fine too.

Have you run them before, from an earlier copy of this page? Run all three again. They've changed since.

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
  coalesce(has_table_privilege('anon', to_regclass('public.prayers'), 'select'), false) as strangers_can_open_prayers,
  has_table_privilege('anon', 'public.members', 'select, update') as strangers_can_open_people,
  exists (select from storage.buckets where id = 'member-photos' and public)
    or exists (select from pg_policies where schemaname = 'storage' and concat(qual, with_check) like '%member-photos%') as strangers_can_open_photos,
  (select count(*) from public.members where pin = '1234' and (is_admin or is_youth_ya_core)) as leaders_without_a_pin,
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
| `strangers_can_open_prayers` | `false` |
| `strangers_can_open_people` | `false` |
| `strangers_can_open_photos` | `false` |
| `leaders_without_a_pin` | `0` |
| `members_without_a_pin` | a number around 61 |

If `strangers_can_open_people` is `true`, an update from June never ran. Run [`20260626120100_rls_lockdown.sql`](../supabase/migrations/20260626120100_rls_lockdown.sql) the same way, now, and check again. Until then anyone who knows how can read and change people's details.

If `strangers_can_open_photos` is `true`, an update from August never ran. Run [`20260808090000_private_photo_bucket.sql`](../supabase/migrations/20260808090000_private_photo_bucket.sql) the same way, now, and check again. Until then anyone who knows how can open everybody's photos, also the ones of when they were small.

If `emails_with_capitals` isn't `0`, that many people are on file twice under one email. This says who:

```sql
select first_name, last_name, email from public.members where email <> lower(btrim(email));
```

After step 3, find them in **People**, delete the record with less on it, and run the first file again.

If `leaders_without_a_pin` isn't `0`, that many leaders still had `1234`, and they can't sign in now. An admin gives each of them a PIN after step 3, on their page in **People**. Are you the only admin, and one of them? Then give yourself one here, with your own email and six digits of your own:

```sql
update public.members set pin = '482915' where email = 'you@example.com';
```

The old app keeps working in the meantime. The one thing people may notice is that `1234` no longer opens anyone's profile: it says "Incorrect PIN". They get to choose a PIN of their own after the next step.

## 3. Put the new app live

Merge the branch on GitHub and let Vercel deploy it. No new settings are needed.

Then look at it on your phone. The front page now has **Home**, **Study**, **Bible**, **Pray** and **My page** along the bottom. Tap **Leaders** and sign in. If an update from step 2 is missing, **Home** tells you which one.

While you're there, scroll to the bottom of the front page and tap **Put CTJ on your phone**. Was the old one on your home screen? Take it off. That one was only a bookmark.

Every leader signs in once more. After that they stay signed in for 100 days on their own phone, and are only asked for their PIN again before opening someone's personal details.

(The new app also copes if step 2 comes later. It hides what it can't do yet, and shows it within a minute of the updates.)

## 4. Tidy up what came from the old app

Sign in as an admin and open **More**, then **Admin tools**.

- **Birthdays.** The ones brought over from Bubble were probably saved one day early. The fellowship called "Feb 22, 2026" was saved as February 21 the same way. You'll see each person with the date on file and the date it probably should be. Ask two or three of them first. Uncheck anyone whose saved date is right, then move the rest. You do this once, for everybody together. After that, fix a birthday on the person's own page.
- **Photos.** Eighteen profile photos are still on Bubble, where anyone with the link can open them, and where they disappear if that account is closed. Tap **Bring them over**. The old copies stay on Bubble until you do the next one.
- **The old app on Bubble.** Once the photos are here and nobody uses it anymore, sign in to Bubble and delete that app, or at least its list of people and their photos. Do it within a month, and write the day in your calendar now: whatever is still there isn't protected by anything on this page.
- **Google Sheet.** The times already in it are eight hours early. Tap **Copy everything to the Sheet** and it writes them all again. That clears both tabs first, so if your team typed notes beside the rows, copy those to another tab before you start. From now on its columns about disciplers, disciples and Lifelines follow what you connect in the app. Where nobody is connected yet, they have what people typed. **Prospect Disciples** stays empty: leaders share that sheet, and nobody should read there that someone hopes to disciple them.

In **Events**, correct the date of the February fellowship, and delete the March 31 event if it was only a test.

## 5. The first week of Disciples and Study

From the first day, people will open **Study** and look at their own page. Until you've done this there's little to see, so do the first two soon.

1. **Have a pastor read the First steps lessons.** Eight short ones for someone who is new to faith, a few minutes each. They were drafted with AI, so somebody who knows what the church teaches has to read them first. They're under **More**, **Lessons**, **Ready-made lessons**. Your pastor doesn't sign in to the app? Tap **All of them on paper** there, then print it or save it as a PDF and send it. It begins with [what only they can decide](for-the-pastor.md), such as who a leader calls when a child is in danger. When one is good, open it, and tap **Add to our library** at the end, or **Change it first**. Nobody outside the leaders sees a lesson before that.
2. **Choose this week's lesson**, at the top of **Lessons**. It goes on the front page and on top of **Study**, and every Lifeline sees it too.
3. **Connect the names people wrote.** On their profiles, 32 people wrote who disciples them, 24 who leads their Lifeline, 14 their disciples, and 9 who they hope to disciple. Until now that was only text. Open **Disciples**, **Everyone**, and tap **Names people wrote**. The app says who each one probably is, and you tap **Yes** if that's right. A name that isn't true anymore goes with **Not anymore** or **Nobody**. Ask when you aren't sure. Nobody gets a message about it, but they'll see their discipler on their own page.
4. **Set up the Lifelines**, in **Disciples**, **Lifelines**: the name, the day, the time, the place, who leads and who is in it.
5. **Tell whoever leads or disciples someone.** Core leaders have [the leaders' guide](leaders-guide.md) in the app, under **More**. Everyone else finds their own people on **My page**, once they've chosen a PIN, and what they need to know is linked right there: how to meet with someone, how to lead a lesson, and what to do when someone tells them something serious. Ask them to read that last one first.
6. **Agree who reads the prayers.** On **Pray**, anyone can ask for prayer without saying who they are, and nobody sees it until a core leader has read it. Someone should look every day, because now and then one of them can't wait. Read [Praying together](leaders-guide.md#praying-together) with your core leaders first, and write the first one yourselves: **More**, **Prayers**, **On the wall**, **Write one from the leaders**.
7. **Tell everyone**, once there's a lesson to read. Something like this, with the link to the site:

   > There's something new in our app! Tap Study to read this week's lesson, or Bible to open any chapter. You don't need to sign in. Tap Pray to ask for prayer, without your name. And on My page you can see your Lifeline, and who walks with you. To put it on your phone, tap the link at the very bottom.

   Parents should hear about it too: the church now keeps who disciples their child, and when they met or last talked. The privacy page, at the bottom of the site, says exactly what.

## 6. Before the next fellowship

- Set the event up in **Events**, with its place and its start time: that's how the app knows from when on to check people in. **Same as last time** fills most of it in.
- In **Events**, open **One QR for every event** and print the door poster. It works for every fellowship. No printer? **Save as picture** and send it to someone who has one.
- In the event's form, say what you'll be studying. Everyone who checks in can then open it with one tap.
- There's a second poster, for putting the app on people's phones. Open the site on a laptop, scroll to the bottom, click **Put CTJ on your phone** and print it there. Whoever scans it is shown how, for the phone they have.
- Ask leaders to read the start of their guide, under **More**. To let them practice, ask whoever looks after the app to run `npm run demo`.
- On the night, before people start going home, count the room, tap **Close the door** and type the number in. That count is what lets the app tell "wasn't there" from "nobody tapped them in".

## Let leaders sign in with a code

You can skip this, or do it later. It takes about ten minutes.

Leaders sign in once every few months. By then they've forgotten their PIN, and they need an admin while people are waiting at the door. With this, they type their email and get six digits in their inbox. Their PIN still works too. Until you've set it up there's only the PIN, and the app doesn't mention codes.

1. **Pick a Gmail for it.** The codes will come from there, so use the church's, not your own. A new one, only for this, is best: the app password you'll make in step 3 can open that whole mailbox.
2. **Turn on 2-Step Verification.** Sign in to that Gmail on a laptop, open [myaccount.google.com/security](https://myaccount.google.com/security), tap **2-Step Verification** and follow the steps. It asks for a phone number. Use the number of someone who'll still be around next year.
3. **Make an app password.** Open [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords), type a name like `CTJ app`, and tap **Create**. Google shows you 16 letters. It does that only once, so leave the window open. (If it says you can't, step 2 isn't done yet, or the account belongs to a school or an office. Use an ordinary Gmail.)
4. **Put both in Vercel.** Open the project, then **Settings**, **Environment Variables**. Add these two, for **Production**, and save:
   - `GMAIL_ADDRESS` is the whole address, like `ctj.marikina@gmail.com`
   - `GMAIL_APP_PASSWORD` is the 16 letters. The spaces don't matter
5. **Deploy again.** Until then nothing changes. Open **Deployments**, tap the three dots beside the one on top, and choose **Redeploy**.
6. **Send a test.** In the app, open **More**, then **Admin tools**. Under **Codes by email** it now says **On**. Tap **Send a test to my email**. Not there after a minute? Look in Spam. If something is wrong, it says what to do.
7. **Check your leaders' emails.** A code only goes to the email on their page in **People**. Whoever can open that inbox can open everyone's details, so make sure that each one is right, and really theirs. Only an admin can change them.
8. **Every admin keeps a PIN as well.** It's the spare key for a day when no email goes out. Someone who never had one signs in with a code, opens **More** and taps **Choose a PIN**.
9. **Have two admins.** When somebody else has typed a leader's email with wrong PINs all day, that leader can't sign in on a phone where they've never signed in before. An admin gives them a new PIN, and it works at once. If you're the only admin and it happens to you, run this in Supabase, in the **SQL Editor**. It only forgets the wrong tries:

   ```sql
   delete from public.auth_throttle;
   ```

Those 16 letters are as good as a password. They belong in Vercel, and nowhere else.

**When somebody changes the password of that Gmail**, Google throws the app password away. Codes stop, and leaders are told to use their PIN, which still works. Whoever you make a leader meanwhile gets a PIN, which you see once, to give to them. Do steps 3 to 6 again: put the new letters in place of the old ones.

**To stop using codes**, delete the two settings and deploy again. Leaders who never chose a PIN then need one from an admin.

## Open the NIV and the ESV inside the app

You don't have to. Without this, a tap on NIV opens the same chapter on YouVersion, and the Berean Bible, the King James and Ang Salita ng Diyos are always in the app. The NIV, the NASB, the Amplified Bible and the ESV belong to their publishers, who lend them to apps that are free, once the church has asked. Both keys below cost nothing. Read what each one asks you to agree to, because it's the church that agrees.

**The NIV, the NASB and the Amplified Bible**, from YouVersion:

1. Sign in at [platform.youversion.com](https://platform.youversion.com) and make an app there, with the name and the address of ours.
2. Look for the Bibles in it. Each publisher has a license of its own. Accept the ones you want: Biblica for the NIV, Lockman for the NASB and the Amplified Bible. One you haven't accepted goes on opening on YouVersion.
3. Copy the **App Key**.

**The ESV**, from Crossway:

1. Sign in at [api.esv.org](https://api.esv.org), and create an application.
2. Copy its key.

**Then, for either one:**

1. In Vercel, open the project, then **Settings**, **Environment Variables**. Add `YOUVERSION_APP_KEY` or `ESV_API_KEY` with the key behind it, for **Production**, and save.
2. Open **Deployments**, tap the three dots beside the newest one, and choose **Redeploy**.
3. In the app, open John 3, tap **BSB** at the top, and choose the NIV. It stays in the app now, and the publisher's own notice is at the end of the chapter.

**Still an arrow beside it in the menu?** Then it doesn't open with this key. Copy the key once more, all of it. Look again if that Bible's license is accepted. Then deploy again: the menu goes by what was true the last time you did.

These chapters need signal. They're never kept on a phone, because the publishers don't allow that.

## Make every page faster

Two minutes, and free. For each page the app asks the database a few things. Unless somebody has changed it, Vercel runs the app in Washington, D.C. If your database is in Singapore, each of those questions goes halfway around the world and back.

1. In Supabase, see which region your project is in, for example Southeast Asia (Singapore).
2. In Vercel, open the project, then **Settings**, **Functions**, **Function Regions**. Choose the one that's closest to the database, and save.
3. Open **Deployments**, tap the three dots beside the newest one, and choose **Redeploy**.

## What people will notice

- **Members who never chose a PIN** (about 61 of 77) choose one the first time they open their own page. They confirm their birthday and the last four digits of the number we have. If we don't have both, an admin gives them their first PIN, from their page in **People**. Checking in never needs a PIN.
- **Study and Bible are new, and open to everyone.** Nobody has to sign in to read, and no leader sees what anyone reads there. The whole Bible is in the app three times: the Berean Bible, the King James, and in Tagalog Ang Salita ng Diyos. Seven others are one tap away, the NIV, the NLT and the Magandang Balita among them. Every lesson and reading plan can be read in English or in Tagalog.
- **Pray is new, and open to everyone.** Prayers there have no name, and we can't find out who wrote one, not even for a parent who asks. They go away after 30 days.
- **Their own page starts with their Lifeline and who disciples them**, once you've connected them. The box where they typed those names is gone by then.
- **There are two looks, and a dark one of each.** Everyone starts with the look for the youth. At the bottom of the front page is **Pick your look**, with **Youth** and **Young adult**, and **Light**, **Dark** or **Like my phone**. It only changes on the phone where somebody picks it. Leaders have it under **More**. For the young adults' group chat, put `?look=young-adult` behind the address: whoever opens that link has their look from the start.
- **It can be an app now.** Whoever comes back to the front page gets a small card that offers it, once. On an Android phone it takes one tap, and an iPhone gets pictures of where to tap. It opens beside their other apps, and what they've read opens again without signal.
- **Totals go down a little.** People who signed up for the retreat and weren't marked used to be counted as having come. Now they aren't.

## If something goes wrong

In Vercel, open **Deployments**, find the one from before, and choose **Instant Rollback** (or **Promote to Production**). Leave the database updates in place: the old app works with them. Four things to know while you're back on it:

- **Anyone who tapped "I'm coming" is told they're already in, and they aren't.** On the old **Check-in** screen, pick the event. They're under **Pre-registered**. Tap **Mark attended** for each one who's really there.
- **PINs of 5 to 8 digits don't fit.** The old app has four boxes, so people who chose a longer one can't open their own profile. Checking in still works, and so does signing in as a leader with a PIN. There are no codes by email in the old app.
- **Don't use "Reset PIN".** It gives people `1234`, which opens nothing now.
- **Disciples, Lifelines, lessons, prayers and the Bible aren't in the old app.** Links to them don't open. What you recorded is still there when the new app is back.

Whoever put the app on their phone still has it. It opens whichever version is live.

After a rollback, Vercel doesn't put new versions live by itself. When the new app is ready again, find it in **Deployments** and choose **Promote to Production**.

### Taking out the third database update

You shouldn't need this. The old app doesn't notice the update, and the new one is fine with nobody using it. But if the church decides not to keep who disciples whom, this deletes it for good: every Lifeline, every talk and every meeting, every lesson in your library, and every prayer.

```sql
drop table if exists public.talks, public.meetup_people, public.meetups, public.lifeline_people, public.lifelines, public.disciples;
alter table public.events drop column if exists study_id, drop column if exists passage;
drop table if exists public.studies;
drop table if exists public.prayer_updates, public.prayers;
drop function if exists public.praying(jsonb);
drop function if exists public.delete_prayers(uuid[], uuid[], text);
drop function if exists public.discipleship_version();
drop function if exists public.met_since(date);
drop function if exists public.set_discipler(uuid, uuid, uuid, uuid);
drop function if exists public.save_meetup(uuid, date, uuid[], uuid, uuid, uuid, text, uuid);
```

The app then works as it does before the update. To have it back, empty, run the third file again.

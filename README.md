# CTJ Marikina

The app of the Youth and Young Adults of Come To Jesus Community Church of Marikina. It has four jobs:

- **Gather.** Young people say they're coming, check in at the door with one tap, and sign up for retreats. Leaders run the door from their phones, see who is new and who hasn't been around, and know whom to message.
- **Disciple.** Who walks with whom, on a map where people can be moved from one discipler to another, which Lifelines meet when, and when somebody last talked with each person, met with them and read the Bible with them. Leaders see it in the console, and everyone sees their own part on My page.
- **Study.** The church's own lessons, for a group around a table or for two people, with the Bible, reading plans and verses to share. Open to everyone, without signing in.
- **Pray.** Anyone can ask for prayer or thank God without saying who they are. A leader reads each one before anybody else does.

Admins also set up events, manage who has access, and look after the records.

It's a website that people can put on their phone like an app, on Android and on iPhone. What they've read opens again without signal, and so does the whole Bible for whoever asks for it.

Built with Next.js 15, React 19, Tailwind and Supabase. Runs on Vercel.

## Try it without touching real data

```bash
npm install
npm run demo
```

This starts the whole app on http://localhost:3000 with made-up people and a throwaway database. The sign-ins it prints are for the demo only. Nothing you do in it reaches the real ministry's data, so this is the way to try a change, show someone around, or practice for the door.

Leaders' sign-in codes really go out by email there, to a mailbox of the demo's own. It prints the address where you can read them. `npm run demo -- --no-mail` shows the app as it is where nobody has set up email.

`npm run demo -- --skip 20261226` runs it without the newest database update, and `--skip 20261225,20261226` without the last three, to check that the app still copes when they haven't been applied.

## Settings

Copy `.env.example` to `.env.local` and fill it in. On Vercel, set the same names under Project Settings, Environment Variables.

| Name | What it's for |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project's address |
| `SUPABASE_SERVICE_ROLE_KEY` | The server's key to the database. It can read everything, so it must never reach a browser or a chat |
| `ADMIN_SESSION_SECRET` | A long random string that signs leaders' sign-ins and the "remember me" cookie. Changing it signs everybody out |
| `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY` | Optional. The Google Sheet that new check-ins are copied to |
| `GOOGLE_SHEET_OWNER_EMAIL` | Optional. Who a sheet made by the app is shared with |
| `GMAIL_ADDRESS`, `GMAIL_APP_PASSWORD` | Optional. The Gmail that leaders' sign-in codes come from, and an app password for it. The steps are in [`docs/update-december-2026.md`](docs/update-december-2026.md) |
| `MAIL_URL`, `MAIL_FROM` | Optional. Any other mail server instead, like `smtps://user:password@host`, and the address it sends from |
| `YOUVERSION_APP_KEY` | Optional. Opens the NIV, the NASB and the Amplified Bible inside the app instead of on YouVersion. The steps are in [`docs/update-december-2026.md`](docs/update-december-2026.md) |
| `ESV_API_KEY` | Optional. The same for the ESV |
| `NEXT_PUBLIC_SITE_URL` | Optional. The site's address, for link previews when it isn't hosted on Vercel |

To start a new Google Sheet, set the service account's two settings, then sign in to the site as an admin and run `await (await fetch("/api/sheets/init", { method: "POST" })).json()` in the browser's console. It makes the sheet, shares it with `GOOGLE_SHEET_OWNER_EMAIL`, and answers with the id for `GOOGLE_SHEET_ID`. Once that is set, **Admin tools** can copy everything to it.

`npm run dev` uses `.env.local`. If that points at the real project, you are looking at real children's records and every tap is real. Prefer the demo.

## The database

The files in `supabase/migrations/` are applied **by hand**, in order, in the Supabase SQL editor. Don't use `supabase db push` or `supabase db reset` on this project: it was set up by hand, so the tool doesn't know which files have already run and would run them all again. `supabase/schema-snapshot.sql` shows how the oldest tables were made.

Apply a new one before the app that comes with it goes live. The app also copes when one is late: the features that need it stay hidden until it has run. But a migration can close a hole as well as add a feature, and a hole stays open until then.

## Tests

```bash
npm test
```

They run against a real Postgres that starts and stops by itself, and never against Supabase. `tests/db` checks the migrations, `tests/integration` runs the API routes against the demo database, with the newest updates and without them, and the rest covers the rules (dates, attendance, who is next to read what), every Bible reference in the lessons and plans, and the screens that are easy to get wrong.

Before opening a pull request, also run:

```bash
npx tsc --noEmit && npm run lint && npm run build
```

## Finding your way around

| Where | What |
|---|---|
| `app/page.tsx`, `app/attend`, `app/retreat`, `app/me` | What young people see |
| `app/study`, `app/bible`, `app/verse` | Lessons and reading plans, the Bible, and the pictures of a verse |
| `app/pray` | Prayers without names |
| `app/guide` | The parts of the leaders' guide for whoever disciples someone or leads a Lifeline, without signing in |
| `app/admin` | The leader console |
| `app/api` | The server routes. Each file starts with what it does and who may call it |
| `app/install`, `components/public/install` | How to put the app on a phone, for each phone and browser |
| `public/sw.js`, `components/public/offline`, `app/offline` | What opens without signal, and what people see in place of the rest |
| `lib/insights.ts` | The rules about people: who is new, who hasn't been around, when a list can be trusted |
| `lib/discipling.ts`, `lib/discipling-rules.ts` | Who walks with whom, when they met, and what they could read next |
| `lib/my-circle.ts` | What a member sees of that on My page, and nothing more |
| `lib/sign-in-code.ts`, `lib/mail.ts` | The codes leaders sign in with, why a stranger learns nothing by trying, and how they're sent |
| `lib/bible`, `lib/studies` | The Bible text and how references are read, the church's library, the ready-made lessons and the reading plans |
| `lib/bible/topics.ts`, `lib/bible/hurts.ts` | The verses that come first for what people look for most, in one list that a pastor can read through, and which searches show who to call |
| `lib/look-tokens.ts`, `lib/look.ts` | The colors and measures of the two looks, by day and at night, and how each phone keeps the one it chose. See [`docs/design-tokens.md`](docs/design-tokens.md) |
| `lib/prayers.ts`, `lib/prayer-words.ts` | Prayers without names: what the server keeps and never keeps, and what may be in one |
| `lib/sounds-serious.ts` | Which prayers bring up where to get help, and are read first: by what people say (`lib/serious-phrases.ts`), and by how much it, or one sentence in it, is like thousands of made-up ones (`scripts/serious-prayers`). It misses some, so the way to the numbers is always there |
| `content` | The words themselves: the Bible and the ready-made lessons. See [`content/README.md`](content/README.md) |
| `lib/manila.ts` | Every date and time. The server's clock is in UTC, eight hours behind Marikina, so nothing else should work out what day it is |
| `components/ui`, `components/brand` | The shared pieces. See `docs/design-tokens.md` |
| `scripts/demo` | The demo |

## On people's phones

`public/sw.js` is what makes pages open without signal. It's short, so read all of it before you change any of it.

- **With signal, every page comes from the network.** Whatever you put live is what people get the next time they open a page. Only when there's no answer for four seconds does a phone show the copy it has.
- **It only keeps what's on its list**: the Bible, lessons, reading plans and `/install`. Someone's own page, check-ins, the console and everything under `/api` are never kept, and `tests/lib/without-signal.test.ts` holds it to that. A new page that people should be able to read without signal goes on that list. A page that says something about a person never does.
- **It can't be seen with `npm run dev`.** Use `npm run build` and then `npm run demo -- --prod`.

**To switch it off for everyone**, change `const ON = true` to `false` at the top of `public/sw.js`, and put that live. Each phone deletes everything it kept and carries on as an ordinary website, the next time it opens any page. Don't delete the file instead: phones would go on with the one they have.

If you change the words of a Bible in `content`, give it another number in `FILES` in `lib/bible/chapter.ts`. Phones that keep the whole of it then get it again.

## Rules worth keeping

- **Leaders message parents, not children.** For anyone under 18, or with no birthday on file, the app only ever offers their parent's or guardian's number (`app/api/admin/follow-ups/contact`).
- **Signed up isn't the same as came.** They are never added together. And someone who tapped "I'm coming" and didn't make it is left off every list once the fellowship is over (`onRecord` in `lib/insights.ts`).
- **Not on the list isn't the same as not there.** Someone only counts as missing from a fellowship if the room was counted that night and the list nearly matched.
- **No free-text notes about a young person.** Anything sensitive belongs in a conversation with the pastor, not in a database. The app keeps that two people met, on which day and what they read. There is nowhere to write what they said.
- **A hope stays with the leaders.** Who hopes to disciple whom is never sent to a member's page.
- **What someone reads is theirs.** Reading plans, the last chapter opened and the pages that open without signal are kept on the phone, and never sent anywhere.
- **Nobody can find out who wrote a prayer.** Not the leaders, and not us. Reading the wall and writing on it are one and the same request, to one route (`app/api/prayers`) that never looks at a cookie, and to one function in the database (`praying`). So neither our host's log nor Supabase's can tell who wrote and who only looked, and nothing is stored about who sent one, from where, or at what time. If a feature needs any of that, it doesn't get built.
- **A leader reads every prayer first.** The page is open to the whole internet, and to children.
- **Nothing drafted with AI is public until a leader adds it.** Ready-made lessons become lessons of the church only after somebody has read them.
- **Only Bibles that are free for everyone are in the app.** That's the Berean Bible (BSB), the King James and Biblica's Ang Salita ng Diyos, which has a license of its own (CC BY-SA 4.0). The NIV, the ESV and the others belong to their publishers. The app opens those on YouVersion, or shows them straight from the publisher once the church has a key, and never keeps a copy. `content/bible/README.md` says how to add another one.
- **`1234` means "no PIN yet".** It opens nothing.
- **Only an admin changes a leader's email.** Sign-in codes go there, so whoever sets it decides who can open everyone's details. `tests/integration/leader-emails.test.ts` goes through every place that can write one.

More: [`docs/leaders-guide.md`](docs/leaders-guide.md) for leaders, at the door and with the people they disciple, [`docs/for-the-pastor.md`](docs/for-the-pastor.md) for whoever reads the lessons before they go out, and [`docs/update-december-2026.md`](docs/update-december-2026.md) for putting the December 2026 update live.

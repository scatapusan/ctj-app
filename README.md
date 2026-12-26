# CTJ Marikina

The app of the Youth and Young Adults of Come To Jesus Community Church of Marikina. It has three jobs:

- **Gather.** Young people say they're coming, check in at the door with one tap, and sign up for retreats. Leaders run the door from their phones, see who is new and who hasn't been around, and know whom to message.
- **Disciple.** Who walks with whom, which Lifelines meet when, and when people last met and what they read. Leaders see it in the console, and everyone sees their own part on My page.
- **Study.** The church's own lessons, for a group around a table or for two people, with the Bible, reading plans and verses to share. Open to everyone, without signing in.

Admins also set up events, manage who has access, and look after the records.

Built with Next.js 15, React 19, Tailwind and Supabase. Runs on Vercel.

## Try it without touching real data

```bash
npm install
npm run demo
```

This starts the whole app on http://localhost:3000 with made-up people and a throwaway database. The sign-ins it prints are for the demo only. Nothing you do in it reaches the real ministry's data, so this is the way to try a change, show someone around, or practice for the door.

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
| `app/admin` | The leader console |
| `app/api` | The server routes. Each file starts with what it does and who may call it |
| `lib/insights.ts` | The rules about people: who is new, who hasn't been around, when a list can be trusted |
| `lib/discipling.ts`, `lib/discipling-rules.ts` | Who walks with whom, when they met, and what they could read next |
| `lib/my-circle.ts` | What a member sees of that on My page, and nothing more |
| `lib/bible`, `lib/studies` | The Bible text and how references are read, the church's library, the ready-made lessons and the reading plans |
| `content` | The words themselves: the Bible and the ready-made lessons. See [`content/README.md`](content/README.md) |
| `lib/manila.ts` | Every date and time. The server's clock is in UTC, eight hours behind Marikina, so nothing else should work out what day it is |
| `components/ui`, `components/brand` | The shared pieces. See `docs/design-tokens.md` |
| `scripts/demo` | The demo |

## Rules worth keeping

- **Leaders message parents, not children.** For anyone under 18, or with no birthday on file, the app only ever offers their parent's or guardian's number (`app/api/admin/follow-ups/contact`).
- **Signed up isn't the same as came.** They are never added together. And someone who tapped "I'm coming" and didn't make it is left off every list once the fellowship is over (`onRecord` in `lib/insights.ts`).
- **Not on the list isn't the same as not there.** Someone only counts as missing from a fellowship if the room was counted that night and the list nearly matched.
- **No free-text notes about a young person.** Anything sensitive belongs in a conversation with the pastor, not in a database. The app keeps that two people met, on which day and what they read. There is nowhere to write what they said.
- **A hope stays with the leaders.** Who hopes to disciple whom is never sent to a member's page.
- **What someone reads is theirs.** Reading plans and the last chapter opened are kept in the browser, and never sent anywhere.
- **Nothing drafted with AI is public until a leader adds it.** Ready-made lessons become lessons of the church only after somebody has read them.
- **NIV and Tagalog are links.** The Berean Bible (BSB) is in the public domain, so the app holds its text. Those two belong to their publishers, so the app opens them on YouVersion and never keeps a copy.
- **`1234` means "no PIN yet".** It opens nothing.

More: [`docs/leaders-guide.md`](docs/leaders-guide.md) for leaders, at the door and with the people they disciple, [`docs/for-the-pastor.md`](docs/for-the-pastor.md) for whoever reads the lessons before they go out, and [`docs/update-december-2026.md`](docs/update-december-2026.md) for putting the December 2026 update live.

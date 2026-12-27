import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { request, startApp } from "./app"
import { POST as login } from "@/app/api/admin/login/route"

/**
 * docs/update-december-2026.md is followed once, by hand, on the real database.
 * This follows it first: the files it names, in its order, what its check should
 * say, and its way back.
 */
const app = startApp({ skip: ["20261225", "20261226"] })
const guide = readFileSync(join(process.cwd(), "docs/update-december-2026.md"), "utf8")
const MIGRATIONS = join(process.cwd(), "supabase/migrations")
const files = [...guide.matchAll(/^\| \d \| .*?\]\(\.\.\/supabase\/migrations\/(.+?)\)/gm)].map(([, file]) => file)
const [check, whoIsTwice, givePin, forgetTries, wayBack] = [...guide.matchAll(/```sql\n([\s\S]+?)```/g)].map(([, sql]) => sql)
/** `strangers_can_add_people` | `false` */
const wanted = Object.fromEntries([...guide.matchAll(/^\| `(\w+)` \| (.+?) \|$/gm)].map(([, name, value]) => [name, value.replaceAll("`", "")]))

/** All of a file at once, the way Supabase's editor sends it. */
const run = (file: string) => app.sql(readFileSync(join(MIGRATIONS, file), "utf8"))
async function checked() {
  const [row] = await app.sql<Record<string, unknown>>(check)
  return Object.fromEntries(Object.entries(row).map(([name, value]) => [name, String(value)]))
}

it("names every update the old app hasn't had, in the order they were made", () => {
  expect(files).toEqual(readdirSync(MIGRATIONS).filter((file) => file > "2026122").sort())
})

it("checks what it says it checks, and gets the answers it promises", async () => {
  // Supabase has these. The files leave them alone where they aren't.
  await app.sql(`
    create schema storage;
    create table storage.buckets (id text primary key, public boolean not null default false);
    create table storage.objects (bucket_id text, name text);
    insert into storage.buckets values ('member-photos', true);
    create policy "Anyone can look" on storage.objects for select using (bucket_id = 'member-photos')`)
  expect(await checked()).toMatchObject({ strangers_can_add_people: "true", follow_ups_ready: "false", disciples_and_lessons_ready: "false" })
  // As it would be if June's update had never run.
  await app.sql("grant update on public.members to anon")
  expect(await checked()).toMatchObject({ strangers_can_open_people: "true" })
  await app.sql("revoke update on public.members from anon")
  // And August's: the bucket is open, or it isn't and there's still a rule that lets anyone in.
  expect(await checked()).toMatchObject({ strangers_can_open_photos: "true" })
  await app.sql("update storage.buckets set public = false")
  expect(await checked()).toMatchObject({ strangers_can_open_photos: "true" })
  await run(guide.match(/`strangers_can_open_photos` is `true`.*?\/migrations\/(\d+\w+\.sql)\)/)![1])
  // Twice, as somebody will.
  for (const file of [...files, ...files]) await run(file)
  const { members_without_a_pin: unset, ...rest } = await checked()
  const { members_without_a_pin: about, ...promised } = wanted
  expect(rest).toEqual(promised)
  expect(Number(unset)).toBeGreaterThan(0)
  expect(about).toMatch(/around \d+/)
  expect(await app.sql(whoIsTwice)).toEqual([])
})

it("gives an admin who still had 1234 a way in", async () => {
  await app.sql("update members set pin = '1234' where email = 'admin@example.com'")
  expect(await checked()).toMatchObject({ leaders_without_a_pin: "1" })
  const signIn = async (pin: string) => (await login(request("POST", { email: "admin@example.com", pin }))).status
  expect(await signIn("1234")).toBe(401)
  await app.sql(givePin.replace("you@example.com", "admin@example.com"))
  const [, pin] = givePin.match(/pin = '(\d{6})'/)!
  expect(await signIn(pin)).toBe(200)
  expect(await checked()).toMatchObject({ leaders_without_a_pin: "0" })
  // Somebody else has used up all the tries, and there's no other admin.
  for (let i = 0; i < 9; i++) await signIn("0000")
  expect(await signIn(pin)).toBe(429)
  await app.sql(forgetTries)
  expect(await signIn(pin)).toBe(200)
})

it("can be done in another order, as it says", async () => {
  await app.sql(wayBack)
  await app.sql("drop table follow_ups")
  for (const file of [files[2], files[1], files[0]]) await run(file)
  const [{ id }] = await app.sql<{ id: string }>("select id from members limit 1")
  for (const action of ["claimed", "disciples", "lifeline"]) {
    await app.sql("insert into follow_ups (member_id, leader_name, action) values ($1, 'Andrea', $2)", [id, action])
  }
  expect(await checked()).toMatchObject({ follow_ups_ready: "true", disciples_and_lessons_ready: "true", strangers_can_add_people: "false" })
})

it("can take the third one out, and put it back", async () => {
  await app.sql("insert into studies (slug, title, passage) values ('the-vine', 'The vine', 'John 15:1-11')")
  await app.sql("update events set study_id = (select id from studies), passage = 'John 15:1-11'")
  const before = await app.sql("select count(*) from events")
  await app.sql(wayBack)
  expect(await checked()).toMatchObject({ disciples_and_lessons_ready: "false", follow_ups_ready: "true" })
  expect(await app.sql("select count(*) from events")).toEqual(before)
  expect(await app.sql("select to_regclass('public.prayers') as prayers")).toEqual([{ prayers: null }])
  await run(files[2])
  expect(await checked()).toMatchObject({ disciples_and_lessons_ready: "true", strangers_can_see_meetings: "false" })
  expect(await app.sql("select * from studies")).toEqual([])
})

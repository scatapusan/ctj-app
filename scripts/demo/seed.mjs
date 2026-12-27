import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const LESSONS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "content", "lessons.json")

/**
 * Fictional data for the local demo. Every name here is made up and every email
 * is on example.com — nothing is copied from the real ministry database.
 *
 * Dates are relative to today (Manila), so the demo always has an event
 * happening now, birthdays coming up, new faces to follow up, and a few people
 * who have quietly stopped coming.
 */

/** Small deterministic PRNG so every demo run looks the same. */
function mulberry32(seed) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const DAY = 24 * 60 * 60 * 1000

function manilaToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date())
  return new Date(`${parts}T00:00:00Z`)
}

function addDays(date, days) {
  return new Date(date.getTime() + days * DAY)
}

function ymd(date) {
  return date.toISOString().slice(0, 10)
}

/** A moment on a Manila calendar day, as a UTC timestamp. */
function atManila(date, hour, minute) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour - 8, minute)).toISOString()
}

const PEOPLE = [
  // [first, last, nickname, gender, age, pattern]
  ["Andrea", "Villanueva", "Andi", "Female", 27, "regular"],
  ["Paolo", "Marasigan", "Pao", "Male", 25, "regular"],
  ["Bea", "Santiago", null, "Female", 24, "regular"],
  ["Miguel", "Ocampo", "Migs", "Male", 28, "regular"],
  ["Tricia", "Del Rosario", "Trish", "Female", 23, "regular"],
  ["Joshua", "Magno", "Josh", "Male", 21, "regular"],
  ["Hannah", "Pascual", null, "Female", 19, "regular"],
  ["Gabriel", "Lazaro", "Gab", "Male", 18, "regular"],
  ["Princess", "Abad", "Cess", "Female", 17, "regular"],
  ["Nathaniel", "Robles", "Nate", "Male", 16, "regular"],
  ["Kyla", "Evangelista", null, "Female", 15, "regular"],
  ["Ezekiel", "Tan", "Zeke", "Male", 20, "regular"],
  ["Sofia", "Manalo", "Sofi", "Female", 22, "sometimes"],
  ["Carl", "Dimaculangan", null, "Male", 24, "sometimes"],
  ["Janine", "Cabrera", "Jaja", "Female", 26, "sometimes"],
  ["Rafael", "Buenaventura", "Raf", "Male", 23, "sometimes"],
  ["Alyssa", "Concepcion", "Aly", "Female", 18, "sometimes"],
  ["Marco", "Salonga", null, "Male", 17, "sometimes"],
  ["Denise", "Aguinaldo", "Den", "Female", 16, "sometimes"],
  ["Elijah", "Quiambao", "Eli", "Male", 14, "sometimes"],
  ["Faith", "Macaraeg", null, "Female", 13, "sometimes"],
  ["Christian", "Lumibao", "Ian", "Male", 19, "sometimes"],
  ["Louise", "Panganiban", "Wise", "Female", 21, "sometimes"],
  ["Vince", "Alcantara", null, "Male", 25, "sometimes"],
  ["Mikaela", "Rosales", "Mika", "Female", 20, "lapsed"],
  ["Jerome", "Catindig", null, "Male", 22, "lapsed"],
  ["Angelica", "Fajardo", "Angel", "Female", 24, "lapsed"],
  ["Daniel", "Sarmiento", "Dan", "Male", 18, "lapsed"],
  ["Patricia", "Yumul", "Pat", "Female", 17, "lapsed"],
  ["Kenneth", "Arellano", "Ken", "Male", 27, "lapsed"],
  ["Rica", "Baluyot", null, "Female", 16, "lapsed"],
  ["Samuel", "Tolentino", "Sam T", "Male", 23, "lapsed"],
  ["Jasmine", "Laxamana", "Jas", "Female", 19, "new"],
  ["Adrian", "Pineda", null, "Male", 17, "new"],
  ["Chloe", "Natividad", null, "Female", 15, "new"],
  ["Timothy", "Garcia-Uy", "Tim", "Male", 22, "new"],
  ["Bianca", "Soriano", "Bibi", "Female", 24, "new"],
  ["Luis", "Peñaflor", null, "Male", 14, "new"],
  ["Grace", "Atienza", null, "Female", 20, "never"],
  ["Noel", "Batungbakal", null, "Male", 26, "never"],
]

const GUESTS = [
  ["Jomar", "Reyes"],
  ["Shaina", "Cruz"],
  ["Migo", "Velasco"],
]

const BARANGAYS = ["Concepcion Uno", "Concepcion Dos", "Parang", "Malanday", "Sto. Niño", "Tañong", "Nangka", "Fortune", "San Roque", "Marikina Heights"]
const MINISTRIES = ["Worship Team", "Tech", "Ushering", "Kids Ministry", "Media", "Hospitality"]

const PALETTE = ["#FFC53D", "#F4875F", "#8FD3C1", "#A9C7F5", "#F7B6C2", "#FFE08A"]
const SKIN = ["#E8B58C", "#D79B6E", "#C68557", "#F0C6A0"]
const HAIR = ["#1F2B4D", "#3A2A25", "#4B2E22"]

/** A simple illustrated face — no photograph of anyone is used in the demo. */
function faceSvg(index, baby = false) {
  const bg = PALETTE[index % PALETTE.length]
  const skin = SKIN[index % SKIN.length]
  const hair = HAIR[index % HAIR.length]
  const long = index % 2 === 0
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="400" height="400">
  <rect width="200" height="200" fill="${bg}"/>
  ${long && !baby ? `<path d="M48 96c0-38 22-62 52-62s52 24 52 62v56H48z" fill="${hair}"/>` : ""}
  <path d="M40 200c4-34 28-50 60-50s56 16 60 50z" fill="${baby ? "#fff" : PALETTE[(index + 2) % PALETTE.length]}" stroke="#1F2B4D" stroke-width="4"/>
  <circle cx="100" cy="100" r="${baby ? 54 : 44}" fill="${skin}" stroke="#1F2B4D" stroke-width="4"/>
  ${baby
    ? `<path d="M88 46c6-16 26-14 24 0" fill="none" stroke="${hair}" stroke-width="6" stroke-linecap="round"/>`
    : `<path d="M56 92c2-34 22-46 44-46s42 12 44 46c-20-6-30-20-34-26-10 14-30 24-54 26z" fill="${hair}"/>`}
  <circle cx="84" cy="104" r="5" fill="#1F2B4D"/><circle cx="116" cy="104" r="5" fill="#1F2B4D"/>
  <path d="M84 120c8 10 24 10 32 0" fill="none" stroke="#1F2B4D" stroke-width="5" stroke-linecap="round"/>
  ${baby ? `<circle cx="70" cy="118" r="8" fill="#F4875F" opacity=".5"/><circle cx="130" cy="118" r="8" fill="#F4875F" opacity=".5"/>` : ""}
</svg>`
}

export async function seed(client, shim) {
  const random = mulberry32(20261224)
  const pick = (list) => list[Math.floor(random() * list.length)]
  const today = manilaToday()

  // ---- Events: monthly fellowships, one retreat, one event today ------------
  const events = []
  async function addEvent(name, date, { active = false, mode = "checkin", description = null } = {}) {
    const { rows } = await client.query(
      `insert into public.events (name, description, event_date, is_active, registration_mode, created_at)
       values ($1, $2, $3, $4, $5, $6) returning id`,
      [name, description, ymd(date), active, mode, addDays(date, -14).toISOString()],
    )
    const event = { id: rows[0].id, name, date, mode }
    events.push(event)
    return event
  }

  const offsets = [-238, -210, -175, -147, -84, -56, -28]
  const titles = ["Kickoff Fellowship", "Love Month Fellowship", "Summer Fellowship", "Youth & YA Fellowship", "Redirection Night", "Barkada Night", "Worship Night"]
  const past = []
  for (let i = 0; i < offsets.length; i++) {
    past.push(await addEvent(titles[i], addDays(today, offsets[i]), { active: i === offsets.length - 1 }))
  }
  const retreat = await addEvent("Youth & YA Retreat", addDays(today, -115), { active: true, mode: "retreat" })
  const tonight = await addEvent("Christmas Fellowship", today, {
    active: true,
    description: "Bring a friend and a P100 exchange gift.",
  })
  const newYear = await addEvent("New Year Fellowship", addDays(today, 31), { active: true })

  // ---- Members --------------------------------------------------------------
  const lifelineLeaders = ["Andrea Villanueva", "Paolo Marasigan", "Bea Santiago"]
  // Real data has the same leader typed several ways. The demo does too.
  const typedLeader = (name) => pick([name, name, name.toLowerCase(), `Ate/Kuya ${name.split(" ")[0]}`, `${name} `])

  const members = []
  for (let i = 0; i < PEOPLE.length; i++) {
    const [first, last, nickname, gender, age, pattern] = PEOPLE[i]
    const isAdmin = i === 0
    const isCore = i < 5
    // Spread birthdays, but guarantee a few land within the next weeks.
    const birthdayOffset = i % 7 === 0 ? (i / 7) * 5 : Math.floor(random() * 340) + 20
    const birthday = addDays(today, birthdayOffset)
    const birthdate = new Date(Date.UTC(birthday.getUTCFullYear() - age - (birthdayOffset > 0 ? 1 : 0), birthday.getUTCMonth(), birthday.getUTCDate()))
    const seasoned = i < 24
    // The new faces came with their first event. Everyone else was brought over from the old app, all in one day.
    const joined = pattern === "new" ? past[past.length - 1 - (i % 2)].date : new Date("2026-04-02T00:00:00Z")

    const row = {
      email: isAdmin ? "admin@example.com" : i === 1 ? "core@example.com" : `${first}.${last}`.toLowerCase().normalize("NFD").replace(/[^a-z.]/g, "") + "@example.com",
      first_name: first,
      last_name: last,
      nickname,
      gender,
      birthdate: pattern === "never" ? null : ymd(birthdate),
      contact_number: pattern === "never" && i % 2 ? null : `0917${String(5550100 + i * 37).padStart(7, "0")}`,
      facebook_link: i % 2 === 0 ? `facebook.com/${first.toLowerCase()}.demo` : null,
      address: i % 5 === 4 ? null : `${12 + i} Sampaguita St., ${BARANGAYS[i % BARANGAYS.length]}, Marikina City`,
      occupation: age < 22 ? "Student" : pick(["Teacher", "Designer", "Nurse", "BPO", "Engineer"]),
      discipler_name: seasoned && i > 4 && i % 3 !== 0 ? pick(lifelineLeaders) : null,
      lifeline_leader: seasoned && i > 4 && i % 4 !== 3 ? typedLeader(lifelineLeaders[i % 3]) : null,
      ministry_involvements: i < 14 && i % 2 === 0 ? pick(MINISTRIES) : null,
      emergency_contact_name: age < 18 ? `Mrs. ${last}` : null,
      emergency_contact_number: age < 18 ? `0918${String(5550200 + i * 41).padStart(7, "0")}` : null,
      completed_reach: i < 20 && i % 6 !== 5,
      completed_fresh_start: i < 18 && i % 5 !== 4,
      completed_freedom_day: i < 12 && i % 4 !== 3,
      completed_grand_day: i < 7,
      baptized_in_water: i < 6 && i % 2 === 0,
      is_admin: isAdmin,
      is_youth_ya_core: isCore,
      pin: isAdmin ? "2468" : i === 1 ? "1357" : isCore ? "8642" : i % 4 === 1 ? "4321" : "1234",
      // The first dozen came over from the old app: no consent on record, and
      // birthdays saved a day early, the way the real import did it.
      privacy_consent_at: i >= 5 && i < 12 ? null : joined.toISOString(),
      created_at: joined.toISOString(),
      updated_at: joined.toISOString(),
      photo_url: i % 3 !== 2 && pattern !== "never" ? `photo-demo-${i}.svg` : null,
    }
    const names = Object.keys(row)
    const { rows } = await client.query(
      `insert into public.members (${names.join(", ")}) values (${names.map((_, n) => `$${n + 1}`).join(", ")}) returning id`,
      Object.values(row),
    )
    members.push({ id: rows[0].id, pattern, age, index: i, isCore, ...row })
    if (row.photo_url) shim.putObject("member-photos", row.photo_url, faceSvg(i), "image/svg+xml")
  }

  // ---- Attendance -----------------------------------------------------------
  async function attend(memberId, event, minute, extra = {}) {
    const when = atManila(event.date, 15 + Math.floor(minute / 60), minute % 60)
    await client.query(
      `insert into public.attendance (member_id, event_id, checked_in_at, status, attended_at, category, is_core, guardian_name, guardian_contact, baby_photo_url)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        memberId,
        event.id,
        extra.registeredAt ?? when,
        extra.status ?? "attended",
        extra.status === "registered" ? null : when,
        extra.category ?? null,
        extra.isCore ?? false,
        extra.guardianName ?? null,
        extra.guardianContact ?? null,
        extra.babyPhoto ?? null,
      ],
    )
  }

  for (const member of members) {
    for (let e = 0; e < past.length; e++) {
      const recent = past.length - 1 - e
      const chance =
        member.pattern === "regular" ? 0.88
        : member.pattern === "sometimes" ? 0.5
        : member.pattern === "lapsed" ? (recent >= 3 ? 0.85 : 0)
        : member.pattern === "new" ? (recent === member.index % 2 ? 1 : recent === 0 ? 0.6 : 0)
        : 0
      if (random() < chance) await attend(member.id, past[e], Math.floor(random() * 75))
    }
  }

  for (const member of members.filter((m) => m.pattern !== "new" && m.pattern !== "never" && m.index % 5 !== 3)) {
    const minor = member.age < 18
    const youth = member.age <= 22
    const babyPhoto = !youth || member.isCore ? `baby-demo-${member.index}.svg` : null
    if (babyPhoto) shim.putObject("member-photos", babyPhoto, faceSvg(member.index, true), "image/svg+xml")
    await attend(member.id, retreat, Math.floor(random() * 60), {
      status: member.index % 9 === 4 ? "registered" : "attended",
      registeredAt: addDays(retreat.date, -12).toISOString(),
      category: youth ? "youth" : "ya",
      isCore: member.isCore,
      guardianName: minor ? `Mrs. ${member.last_name}` : null,
      guardianContact: minor ? member.emergency_contact_number : null,
      babyPhoto,
    })
  }

  // A few people are already in at today's event.
  for (const member of members.filter((m) => [0, 1, 4, 6, 9, 13].includes(m.index))) {
    const now = new Date()
    await client.query(
      `insert into public.attendance (member_id, event_id, checked_in_at) values ($1, $2, $3)`,
      [member.id, tonight.id, new Date(now.getTime() - (member.index + 3) * 60_000).toISOString()],
    )
  }

  for (let g = 0; g < GUESTS.length; g++) {
    const event = past[past.length - 1 - (g % 2)]
    const { rows } = await client.query(
      // Typed in by a leader at the door, so nobody has asked them about the privacy policy.
      `insert into public.members (email, first_name, last_name, contact_number, is_guest, created_at)
       values ($1, $2, $3, $4, true, $5) returning id`,
      [`guest-${1760000000000 + g}-demo@guest.local`, ...GUESTS[g], g === 1 ? null : `0919555030${g}`, event.date.toISOString()],
    )
    await attend(rows[0].id, event, 20 + g)
  }

  // ---- Times, headcounts and follow-ups, once their migration has run --------
  const { rows: migrated } = await client.query(
    `select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'events' and column_name = 'headcount'`,
  )
  if (migrated.length > 0) {
    await client.query(`update public.events set start_time = '15:00', location = 'CTJCC Marikina, 2nd floor' where registration_mode = 'checkin'`)
    await client.query(`update public.events set start_time = '08:00', location = 'Camp Sampaguita, Antipolo' where registration_mode = 'retreat'`)
    // Tonight's started this hour, so whenever the demo opens, people are arriving.
    const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", hourCycle: "h23" }).format(new Date())
    await client.query("update public.events set start_time = $2 where id = $1", [tonight.id, `${hour}:00`])
    // Most lists nearly match the room. One doesn't, so nobody who isn't on it
    // can be said to have missed that night. The latest is still open.
    for (const event of [...past.slice(0, -1), retreat]) {
      const missedNames = event.name === "Redirection Night" ? 11 : 1
      await client.query(
        `update public.events e
            set headcount = $2 + (select count(*) from public.attendance a where a.event_id = e.id and a.status = 'attended'),
                door_closed_at = $3, door_closed_by = 'Paolo'
          where id = $1`,
        [event.id, missedNames, atManila(event.date, 18, 10)],
      )
    }
    const newcomers = members.filter((member) => member.pattern === "new")
    for (const [i, member] of newcomers.entries()) {
      const friend = members[(i * 3 + 5) % 12]
      if (i % 3 !== 2) await client.query("update public.members set invited_by = $2 where id = $1", [member.id, friend.first_name])
    }
    const leader = members[1]
    for (const [person, action, hoursAgo] of [[newcomers[0], "messaged", 60], [newcomers[2], "claimed", 20]]) {
      await client.query(
        `insert into public.follow_ups (member_id, leader_id, leader_name, action, created_at) values ($1, $2, $3, $4, $5)`,
        [person.id, leader.id, leader.first_name, action, new Date(Date.now() - hoursAgo * 60 * 60_000).toISOString()],
      )
    }
  }

  await seedDiscipleship(client, { members, today, tonight, newYear })
  await seedPrayers(client, { members, today })

  return { members: members.length + GUESTS.length, events: events.length, todayEventId: tonight.id }
}

/** Lessons in the library, disciplers, three Lifelines and eight weeks of meeting, once their migration has run. */
async function seedDiscipleship(client, { members, today, tonight, newYear }) {
  const { rows: migrated } = await client.query("select to_regclass('public.studies') is not null as ready")
  if (!migrated[0].ready) return
  const random = mulberry32(20261226)
  const idOf = (first) => members.find((member) => member.first_name === first).id
  const day = (weeksAgo, weekday) => {
    // The latest such weekday that has already been.
    const back = (today.getUTCDay() - weekday + 7) % 7 || 7
    return ymd(addDays(today, -back - weeksAgo * 7))
  }

  const lessons = JSON.parse(readFileSync(LESSONS, "utf8"))
  const studyId = new Map()
  const added = lessons.filter(({ series, position }) => series === "First steps" || series === "I am" || (series === "Real life" && position <= 5))
  for (const lesson of added) {
    const { rows } = await client.query(
      `insert into public.studies
         (slug, title, passage, series, position, big_idea, opener, questions, live_it, prayer, memory_verse, leader_notes, starter, is_published, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $1, $13, $14) returning id`,
      [
        lesson.slug, lesson.title, lesson.passage, lesson.series, lesson.position, lesson.bigIdea, lesson.opener, lesson.questions,
        lesson.liveIt, lesson.prayer, lesson.memoryVerse, lesson.leaderNotes,
        // One that a leader is still reading through.
        lesson.slug !== "at-home",
        idOf("Andrea"),
      ],
    )
    studyId.set(lesson.slug, rows[0].id)
  }
  await client.query("update public.studies set featured_at = now() where slug = 'the-vine'")
  await client.query("update public.events set study_id = $2, passage = 'John 15:1-11' where id = $1", [tonight.id, studyId.get("the-vine")])
  await client.query("update public.events set passage = 'Psalm 100' where id = $1", [newYear.id])

  for (const [discipler, disciples, kind] of [
    ["Paolo", ["Joshua", "Gabriel", "Ezekiel"], "disciple"],
    ["Andrea", ["Hannah", "Sofia", "Louise", "Janine", "Angelica"], "disciple"],
    ["Miguel", ["Carl"], "disciple"],
    // Not core leaders, so they see theirs on their own pages.
    ["Hannah", ["Kyla", "Faith"], "disciple"],
    ["Joshua", ["Christian"], "disciple"],
    ["Paolo", ["Timothy"], "prospect"],
    ["Andrea", ["Bianca"], "prospect"],
  ]) {
    for (const disciple of disciples) {
      await client.query("insert into public.disciples (discipler_id, disciple_id, kind, created_by) values ($1, $2, $3, $1)", [
        idOf(discipler), idOf(disciple), kind,
      ])
    }
  }
  // Names people wrote and nobody has connected yet.
  await client.query("update public.members set disciples = $2 where id = $1", [idOf("Miguel"), "Carl D.\nRaf Buenaventura\nKuya Nonoy"])
  await client.query("update public.members set prospect_disciples = $2 where id = $1", [idOf("Bea"), "Aly, Den Aguinaldo"])

  // The first is always tonight, whatever day the demo runs, and the others never are.
  const weekday = (later) => (today.getUTCDay() + later) % 7
  const groups = [
    {
      name: "Concepcion Lifeline",
      weekday: weekday(0),
      time: "19:00",
      place: "Paolo's house, Concepcion Uno",
      leader: "Paolo",
      coLeader: "Joshua",
      people: ["Gabriel", "Nathaniel", "Ezekiel", "Marco", "Elijah"],
    },
    {
      name: "Parang Lifeline",
      weekday: weekday(2),
      time: "18:00",
      place: "Parang covered court",
      leader: "Bea",
      coLeader: "Hannah",
      people: ["Princess", "Kyla", "Faith", "Denise", "Alyssa"],
    },
    { name: "YA Lifeline", weekday: weekday(5), time: "17:30", place: "Online, on Messenger", leader: "Andrea", coLeader: "Miguel", people: ["Tricia", "Rafael", "Vince", "Janine"] },
  ]
  const meet = async ({ lifeline = null, leader, on, lesson, people }) => {
    const { rows } = await client.query(
      `insert into public.meetups (lifeline_id, led_by, met_on, study_id, passage, created_by) values ($1, $2, $3, $4, $5, $2) returning id`,
      [lifeline, idOf(leader), on, lesson ? studyId.get(lesson.slug) : null, lesson?.passage ?? null],
    )
    for (const person of people) {
      await client.query("insert into public.meetup_people (meetup_id, member_id) values ($1, $2)", [rows[0].id, idOf(person)])
    }
  }
  const series = (name) => added.filter((lesson) => lesson.series === name)
  for (const [g, group] of groups.entries()) {
    const { rows } = await client.query(
      "insert into public.lifelines (name, day, start_time, place) values ($1, $2, $3, $4) returning id",
      [group.name, group.weekday, group.time, group.place],
    )
    const lifeline = rows[0].id
    const everyone = [group.leader, group.coLeader, ...group.people]
    for (const [i, person] of everyone.entries()) {
      await client.query("insert into public.lifeline_people (lifeline_id, member_id, role) values ($1, $2, $3)", [
        lifeline, idOf(person), i === 0 ? "leader" : i === 1 ? "co_leader" : "member",
      ])
    }
    const reading = [...series("Real life").filter((lesson) => lesson.slug !== "at-home"), ...series("I am")]
    for (let week = 7; week >= 0; week--) {
      // One rained out, as they are.
      if (week === 3 + g) continue
      await meet({ lifeline, leader: group.leader, on: day(week, group.weekday), lesson: reading[7 - week], people: everyone.filter((_, i) => i === 0 || random() < 0.75) })
    }
  }
  const first = series("First steps")
  for (let i = 0; i < 4; i++) await meet({ leader: "Paolo", on: day(7 - i * 2, 3), lesson: first[i], people: ["Joshua"] })
  for (let i = 0; i < 2; i++) await meet({ leader: "Paolo", on: day(4 - i * 2, 4), lesson: first[i], people: ["Gabriel"] })
  for (let i = 0; i < 3; i++) await meet({ leader: "Hannah", on: day(5 - i * 2, 6), lesson: first[i], people: ["Kyla", "Faith"] })
  await meet({ leader: "Andrea", on: day(1, 2), lesson: null, people: ["Hannah"] })

  // Some they've talked with this week, some it's been a while with, and some not yet.
  for (const [leader, person, daysAgo, how] of [
    ["Paolo", "Joshua", 2, "talked"],
    ["Paolo", "Joshua", 23, "called"],
    ["Paolo", "Gabriel", 30, "messaged"],
    ["Andrea", "Hannah", 4, "called"],
    ["Andrea", "Hannah", 26, "talked"],
    ["Andrea", "Sofia", 24, "messaged"],
    ["Andrea", "Louise", 6, "talked"],
    ["Andrea", "Louise", 33, "messaged"],
    ["Andrea", "Janine", 51, "messaged"],
    ["Miguel", "Carl", 10, "talked"],
    ["Hannah", "Kyla", 1, "messaged"],
    ["Joshua", "Christian", 3, "talked"],
  ]) {
    await client.query("insert into public.talks (member_id, leader_id, talked_on, how) values ($1, $2, $3, $4)", [
      idOf(person), idOf(leader), ymd(addDays(today, -daysAgo)), how,
    ])
  }
}

/** Prayers without names in every state there is, once their migration has run. All made up, like everyone here. */
async function seedPrayers(client, { members, today }) {
  const { rows: migrated } = await client.query("select to_regclass('public.prayers') is not null as ready")
  if (!migrated[0].ready) return
  const reader = members.find((member) => member.first_name === "Andrea").id
  const daysAgo = (n) => addDays(today, -n)

  const prayers = [
    // On the wall
    { ago: 1, words: "For the New Year Fellowship: that we begin the year close to God, and that everyone who comes feels at home.", place: "wall", fromLeaders: true, prayed: 11 },
    { ago: 0, words: "For my lola's operation on Monday. She's scared, and so am I.", place: "wall", prayed: 4 },
    { ago: 1, words: "Sana po makapasa ako sa UPCAT. Kinakabahan na po ako.", place: "wall", prayed: 7 },
    { ago: 1, words: "Nakauwi na po si papa after two years abroad! Thank You, Lord!", kind: "thanks", place: "wall", prayed: 9 },
    {
      ago: 12,
      words: "My dad lost his job. Please pray that he finds a new one before the school year ends.",
      place: "wall",
      prayed: 14,
      updates: [
        { ago: 6, words: "May interview na po siya sa Friday.", place: "wall" },
        { ago: 2, words: "He starts on Monday! Salamat po sa lahat ng nag-pray.", answered: true, place: "wall" },
      ],
    },
    { ago: 3, words: "For my little brother. He has dengue, and he's only five.", place: "wall", prayed: 12, updates: [{ ago: 1, words: "Bumababa na po ang lagnat niya. Please keep praying.", place: "wall" }] },
    {
      ago: 5,
      words: "Things are hard at home. My parents argue about money almost every night, and my sister and I just stay in our room and turn the music up. Please pray that they'll talk to each other like before, and that I'll know what to say to my sister when she cries.",
      place: "wall",
      prayed: 8,
    },
    { ago: 8, words: "For courage to say sorry to my best friend.", place: "wall", prayed: 5, updates: [{ ago: 0, words: "We talked yesterday. Okay na kami!", answered: true }] },
    { ago: 10, words: "Another birthday. Thank You for my life, Lord.", kind: "thanks", place: "wall", prayed: 6 },
    // Nobody has read these yet
    { ago: 0, words: "Nakapasa po ako sa lahat ng subjects ko! Thank You, Lord!", kind: "thanks" },
    { ago: 0, words: "Please pray for my seatmate Trina. Her mom is in the hospital, and she's always crying in class." },
    { ago: 1, words: "Lagi po akong sinasaktan ng kuya ko pag wala sina mama. Hindi ko po alam kung kanino ako magsasabi.", audience: "leaders" },
    // With the leaders
    { ago: 4, words: "I keep going back to something I know is wrong, and I'm ashamed of it. Please pray that I can stop.", audience: "leaders", place: "leaders" },
    { ago: 6, words: "For Jericho from our street and his family. Everyone's talking about what his father did.", place: "leaders", reason: "names" },
    { ago: 2, words: "Ayoko na po. Pagod na pagod na po ako sa lahat.", place: "leaders", reason: "help" },
  ]

  for (const [i, prayer] of prayers.entries()) {
    const { ago, words, kind = "ask", audience = "everyone", place = "waiting", reason = null, fromLeaders = false, prayed = 0, updates = [] } = prayer
    // The same every time, so an answered one keeps its print. The keys are for trying out "Yours".
    const id = `9${String(i * 7919).padStart(7, "0")}-0000-4000-8000-000000000000`
    const key = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`
    const lastWord = daysAgo(Math.min(ago, ...updates.map((update) => update.ago)))
    await client.query(
      `insert into public.prayers (id, kind, words, audience, place, reason, from_leaders, key_hash, prayed, read_by, written_on, last_day)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        id, kind, words, audience, place, reason, fromLeaders, createHash("sha256").update(key).digest("hex"), prayed,
        place === "waiting" ? null : reader, ymd(daysAgo(ago)), ymd(addDays(lastWord, 30)),
      ],
    )
    for (const [n, update] of updates.entries()) {
      const read = update.place === "wall"
      await client.query(
        "insert into public.prayer_updates (prayer_id, nth, words, answered, place, read_by, written_on) values ($1, $2, $3, $4, $5, $6, $7)",
        [id, n + 1, update.words, update.answered ?? false, update.place ?? "waiting", read ? reader : null, ymd(daysAgo(update.ago))],
      )
    }
  }
}

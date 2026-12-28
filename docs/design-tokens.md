# How the app looks, and why

There are two looks, and everybody picks one for their own phone. One idea runs through both: **it's made in Marikina.** Every event and every lesson has a print that comes from its id, every arrival gets a pass like the label on a shoebox, and every sequence is a shoelace. The words do the inviting.

- **Barkada** ("Youth" in the app, and what everyone starts with) is a rubber shoe: warm paper, navy ink, sunshine yellow, 2px outlines, offset shadows. The print is the tread of a sole.
- **Young adult** is what goes with a suit: shirt white, navy, tan, one thin line. The print is the upper of a leather shoe: a piece sewn on another, its stitches, and punched holes.

Either can be light, dark, or like the phone.

Someone who has never thought about shoes should still just see a pattern, a ticket and a progress line. If something needs the idea explained, leave it out. No footprints, no sneakers, no step counts.

The colors and measures live in `lib/look-tokens.ts`, `tailwind.config.ts` makes variables of them, and `lib/look.ts` puts the right ones on the page before it's drawn. This page is about how to use them.

## Rules

1. **Outline carries state.** Dashed means expected, or not yet. Solid means done, or here. It works in daylight, in grayscale and for people who can't tell red from green.
2. **A shadow means you can press it.** Panels are flat. Only the pass has the big shadow.
3. **One loud color per screen**, either sunshine or the event's print. Leaf green means *present* and nothing else.
4. **Type does the work icons usually do.** Each screen opens with one plain heading. No icon in a colored tile, and no sparkles.
5. **Never fade text, borders or disabled buttons with opacity.** It vanishes in sunlight, which is where most of these screens are used. Use the solid tokens.
6. **Nothing under 12px**, and nothing to tap under 44px.
7. **One moving thing per tap**, finished within 600ms. Lists change in place and never slide under a finger.
8. **Still is the default.** Every animation sits inside a `prefers-reduced-motion: no-preference` query, so someone who asked for less motion gets none.
9. **Faith isn't a score.** No points, streaks, percentages, levels or leaderboards, for members or for leaders. Nothing marks what a person hasn't done: "No record yet", never a cross. A reading plan has days to tick and no dates, so nobody can be behind.
10. **Names of minors don't go on public pages**, posters or link previews. The big screen shows first names and an initial, and can hide them.

## Colors

Each look has a set by day and one at night. A class names what a color is for (`bg-card`, `text-muted-foreground`), so a page is right in all four when it uses these names and no color of its own. `tests/lib/look-tokens.test.ts` measures every pair that's read together: 4.5 for text, 3 for outlines and shapes.

| Token | Barkada | At night | Young adult | At night | Used for |
|---|---|---|---|---|---|
| `background` | `#FFFDF6` | `#111A2C` | `#F8FAFC` | `#10141E` | The page |
| `foreground` | `#1F2B4D` | `#FCF6E8` | `#172036` | `#EBEFF4` | Ink: text, and an outline that says something |
| `card` | `#FFFFFF` | `#1B253B` | `#FFFFFF` | `#1B202D` | Panels, fields |
| `action` | `#FFC53D` | `#FFC53D` | `#1C2A4A` | `#ECD3B1` | The main button |
| `primary` | `#FFC53D` | `#FFC53D` | `#ECD3B1` | `#DDC19C` | The current tab, a new tag. A fill only, with `primary-foreground` on it |
| `secondary` | `#FFF3D1` | `#27304E` | `#ECF1F8` | `#252C3C` | A focused field, a gentle highlight |
| `muted-foreground` | `#56618A` | `#AAB3CF` | `#565E71` | `#A1AABA` | Secondary text |
| `accent` | `#B23F17` | `#F7A07E` | `#254C93` | `#92BEF6` | Links, one accent line |
| `edge` | ink | `#546289` | `#D6DDE5` | `#343C4C` | What holds things together: a panel, a picture, a bar |
| `border`, `input` | `#7C84A3`, ink | `#7F88A8`, `#A0A9C6` | `#7B8699` | `#7A8495` | What can be chosen or filled in |
| `leaf`, `leaf-deep` | `#A6DDB0`, `#17633A` | `#2B5F43`, `#9CDDAE` | `#C7E6D4`, `#1A5B3B` | `#285240`, `#99D6B4` | Present, the stamp |
| `river`, `leather` | `#B9DDF0`, `#E7C08D` | `#2F556F`, `#6F5334` | `#CFE0F1`, `#ECD3B1` | `#324A67`, `#645037` | Youth, Young Adults |
| `cord` | `#C74A1F` | `#E77B4B` | `#762E33` | `#D1757B` | The laces |

- **`border-edge` or `border-foreground`?** The first for a panel, the second when the outline says that something is chosen. In the young adults' look the first is a thin gray line.
- **Ink on yellow is `text-primary-foreground`**, never `text-foreground`: at night that one is light.
- **An ink surface is ink at night too.** Give it `on-ink` with `bg-foreground text-background`. What's on it then goes by the day's colors, and the focus ring turns yellow. A chosen chip has no `on-ink`, and turns light at night.
- **What a camera has to read is `by-day`**: a QR code stays dark on white.
- **On paper it's always light**, whatever the phone has on.
- For the few things no token can say there's `ya:`, for the young adults' look, and `night:`.

Don't put sunshine on paper as a line or as text (1.5), or coral text on cream.

## Type

Gabarito, in one 34 KB file that comes with the app, and Instrument Sans (29 KB) for the young adults' look. A phone only gets the second once somebody has picked that look. The weights are tokens as well: `font-black` is 900 in one and 670 in the other. Use `tabular-nums` for counts, times and dates.

| Class | Size | For |
|---|---|---|
| `title-xl` | 32px, 900 | The one heading of a screen |
| `title-lg` | 22px, 800 | A section, a dialog |
| `title-md` | 18px, 800 | A card |
| (default) | 16px, 500 | Everything else |

Gabarito has no peso sign, check mark, cross, star, arrow or non-breaking hyphen. Draw them as small SVGs, or use a word: a missing letter falls back to another font and looks like a mistake.

**When someone's letters are very big**, the letters grow and the room around them doesn't: Tailwind's steps (`p-4`, `gap-3`, `size-11`) are in px here. A label goes on to a second line, never out of its button. Two things side by side are `grid-cols-two`, which puts them under each other when there's no room for both. Letters in something that can't grow, like the tab bar or a small date plate, stop where it ends: `text-[min(0.75rem,15px)]`. The widths where a second column begins go by the letters as well (`lg` is 64em, so write `min-[22.5em]:` and not `min-[360px]:`): a laptop whose browser has its font size at 200% gets the page of a phone. To see it, set the font size of the root to 200% on a page that's 360px wide, and for a laptop set it in the browser's own settings. Nothing may overlap, be cut off, or scroll sideways.

**For reading**, the Bible is set at 19px, or as big as someone likes it, with lines 1.7 apart, small gray verse numbers and real paragraphs (`components/public/bible/passage.tsx`). Poetry gets a line for each verse. Lessons use the same text, so a passage looks the same wherever it's opened. **For leading** a lesson, each question fills the screen: it's read out at arm's length, by someone who is also looking at people.

## Corners

`sm` 6 for tags, `md` 8, `lg` 12 for rows inside a panel, `xl` 14 for fields, `2xl` 20 for panels, `full` for anything round. Buttons are 40, which is round until a label needs a third line. A box inside another has the smaller radius.

## The Marikina pieces

- **Print** (`components/brand/event-print.tsx`). A tread pattern worked out from the event's id, so the same event looks the same on the home page, the pass, the poster and the link preview. A lesson has its own from its address (`the-vine`), and a Lifeline from its id. Under 1 KB, nothing to upload. Text never sits straight on it, only on a solid plate.
- **Pass** (`pass.tsx`). What you get for showing up. Dashed and unstamped when you've only signed up; solid with PRESENT when you've arrived.
- **A prayer that was answered** gets a print of its own. The others don't: on the wall, that's how you see the good news from across the room. White asks, cream gives thanks, ink is from the leaders, and it's the same in the console.
- **Lace** (`lace.tsx`). The four seminars, and steps in a form. A skipped one stays open. Nothing is locked.
- **The map of disciples** (`components/admin/disciples/map`) is made of the same lace. Whoever disciples stands in the middle, and the lace to each person says how long ago somebody last talked with them: thick, thin, or dotted when there's no talk on record in six weeks. The words under the name say the same. It's about the ones who should call, never about the one who hasn't been called, so there's no red, no count beside a name and no ranking.
- **Twelve weeks** (`components/admin/disciples/last-times.tsx`). A stitch for a week in which they talked, read the Bible together or came. A week without is a small dot, and nothing says that something is missing.
- **Year strip** (`year-strip.tsx`). For leaders, turnout at each event, with a dashed top for people who were in the room but not on the list. For a member, the events they came to, and nothing about the ones they didn't.

## Getting around

**Home, Study, Bible, Pray, My page** are along the bottom on a phone and along the top on a laptop, on the pages people wander through. They're gone while someone checks in, signs up, writes a prayer or leads a lesson: there, the only thing to press is the next step. The console has its own five.

## On somebody's phone

The icon is the CTJ disc on ink that goes right to the edge, so whatever shape a phone cuts out of it, there's a ring around the yellow. While the app starts, the same disc is on paper.

An installed app has no address bar and, on an iPhone, no Back button. So every page has its own way back, even the big screen. Files leave through the share sheet there (`lib/save-file.ts`).

**Pictures of a phone** (`components/public/install/pictures.tsx`) show one end of it, because that says where to look. Everything is gray lines, except for the one thing to tap: that's yellow, with the shadow our own buttons have.

**Dragging** is never the only way. On a phone, holding someone lifts them, a swipe still scrolls, and whoever can take them comes up where the thumb is. A tap or Enter opens a sheet that can do the same.

**Without signal**, dashed lines again mean "not there": the bars on `/offline`, and the whole Bible before somebody keeps it.

## On paper

Any page can be printed. It has a margin of 16 mm, because a printer can't reach the edge and a page has to be held, and buttons and bars stay off it. A lesson becomes a handout with lines to write on. Only a poster goes right to the edge, and asks for that itself (`components/admin/events/poster.tsx`).

## Words

Everything is in plain English, short and warm, the way an ate or kuya would say it. Tagalog in an app tends to come out stiff, so there are two exceptions only: "Tara!" on the poster, and "po" in the messages for parents. Buttons say what they do. An error says what to do next. A failed load never looks like an empty list.

Some words are the church's own, so spell them its way: a **discipler** and their **disciples**, a **Lifeline** with a capital L, **We met**. Someone "walks with" someone. People a leader is still praying about are "Hoping to disciple", and only leaders ever see that. A lesson's parts are always **Start, Read, Talk about it, Live it, Pray** and the **memory verse**, in that order.

The Bible that lessons go by is the Berean Bible (BSB). Beside it the reader has the King James and, in Tagalog, Ang Salita ng Diyos. All three are free for everyone. Biblica asks that its notice stays with the Tagalog one: it's at the end of each chapter and lesson, and a short one is on each picture. Tagalog words in a page that's in English say so (`lang="fil"`), for whoever has the phone read to them. The others, like the NIV, belong to their publishers, so they're links to YouVersion or come from the publisher each time, and never copies. In the menu, whatever opens here has a solid line around it, and whatever opens somewhere else a dashed one and an arrow. `content/bible/README.md` says more.

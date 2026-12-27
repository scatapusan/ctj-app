# How the app looks, and why

The theme is **Barkada**: warm paper, navy ink, sunshine yellow, 2px outlines, offset shadows. One idea runs through it: **it's made in Marikina.** Every event and every lesson has a printed shoe-sole tread, every arrival gets a pass like the label on a shoebox, and every sequence is a shoelace. The words do the inviting.

Someone who has never thought about shoes should still just see a pattern, a ticket and a progress line. If something needs the idea explained, leave it out. No footprints, no sneakers, no step counts.

The values live in `app/globals.css` and `tailwind.config.ts`. This page is about how to use them.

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

Contrast is measured with the WCAG 2.1 formula against paper unless it says otherwise. Text needs 4.5, large text and outlines 3.

| Token | Hex | Used for | Contrast |
|---|---|---|---|
| `background` | `#FFFDF6` | Paper, the page | |
| `foreground` | `#1F2B4D` | Ink: text, outlines, focus | 13.7 |
| `card` | `#FFFFFF` | Panels, fields | |
| `primary` | `#FFC53D` | Sunshine: main buttons, the current tab. A fill only, never a line or text on paper | ink on it 8.8 |
| `secondary` | `#FFF3D1` | Cream: a focused field, a gentle highlight | ink on it 12.6 |
| `muted` | `#F5EEDC` | Quiet fills | |
| `muted-foreground` | `#56618A` | Secondary text | 5.9 |
| `accent` | `#B23F17` | Links, one accent line | 5.7 |
| `coral` | `#C74A1F` | The lace, prints | |
| `leaf` / `leaf-deep` | `#A6DDB0` / `#17633A` | Present / the stamp | ink on leaf 9.0 / 7.2 |
| `river` | `#B9DDF0` | Youth | ink on it 9.7 |
| `leather` | `#E7C08D` | Young Adults | ink on it 8.2 |
| `destructive` | `#B3261E` | Errors, deleting | 6.4 |
| `border` | `#7C84A3` | Softer outlines | 3.6 |
| `disabled` | `#EFE8D6` | Disabled fill, skeletons | |
| `on-ink` / `ink-line` | `#C3C9DD` / `#33426E` | Secondary text / rules on an ink surface | 8.4 on ink |

On an ink surface, wrap the area in `on-ink` so the focus ring turns yellow.

Don't put sunshine on paper as a line or as text (1.5), coral text on cream, ink on coral, or slate text on leaf, river or leather.

## Type

Gabarito, in one 34 KB file that comes with the app. Use `tabular-nums` for counts, times and dates.

| Class | Size | For |
|---|---|---|
| `title-xl` | 32px, 900 | The one heading of a screen |
| `title-lg` | 22px, 800 | A section, a dialog |
| `title-md` | 18px, 800 | A card |
| (default) | 16px, 500 | Everything else |

The font has no peso sign, check mark, cross, star, arrow or non-breaking hyphen. Draw them as small SVGs, or use a word: a missing letter falls back to another font and looks like a mistake.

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

The Bible in the app is the Berean Bible (BSB), which is in the public domain. NIV and Tagalog belong to their publishers, so they're links to YouVersion and never copies. `content/bible/README.md` says more.

# The Bible text

This folder is the Berean Bible (BSB), one file per book, named by its USFM code. The publishers dedicated it to the public domain on April 30, 2023: <https://berean.bible/terms.htm>. The wording is untouched. Lessons, plans, the verse of the day and the search all go by this one.

Each chapter holds its verses in order. A verse the oldest manuscripts don't have (such as Matthew 17:21) is an empty string, so the numbers stay right. `p` lists the verses that begin a paragraph, `poem` marks chapters of poetry, and `title` is a psalm's own heading. The paragraph breaks come from the World English Bible, also public domain.

## The others that are in the app

They have the same form, each in a folder of its own.

- **`content/bible-kjv`: the King James Version** in the spelling of 1769, which is in the public domain nearly everywhere. (In the United Kingdom, printing it is up to the Crown.) The words come from the npm package `es-kjv` 1.0.2. They were compared verse by verse with CrossWire's copy, and apart from the spelling of a few names, such as Judaea and Judea, all 31,102 verses are the same. The brackets around added words are gone, because the reader has no italics. The paragraphs are the Berean Bible's, because the marks for them in the edition of 1769 stop at Acts 20.

- **`content/bible-asnd`: Ang Salita ng Diyos**, the Tagalog of today, by Biblica. Everyone may copy its open edition, under the license CC BY-SA 4.0. That license goes for this folder, and not for the rest of the app: [`content/bible-asnd/LICENSE.md`](../bible-asnd/LICENSE.md) has the notice that Biblica wants with it, and says what's different here. The words come from Biblica's own files (USFM, revision 2 of October 28, 2025), downloaded on December 28, 2026 from <https://open.bible/bibles/biblica-open-tagalog-contemporary-bible-2025>. Every verse was compared, word for word, with the other file they have of it (USX), and they're the same but for what `LICENSE.md` says.

In the Tagalog one, `w` says which verses are told together: `{"3": 4}` is "verse 3-4", and all of its words are with 3. There are 185 of those. It also has the verses that the oldest manuscripts don't have, in [brackets], and three of its chapters end at another number than the English ones: 2 Corinthians 13, 3 John and Revelation 12.

To add one, make sure first that its license lets anyone copy it. Then:

1. Put it in a folder beside this one, in the same form.
2. Add it to `OURS` in `lib/bible/versions.ts`, to `FROM` in `lib/bible/text.ts` and to `FILES` in `lib/bible/chapter.ts`.
3. Add its id to `CHAPTER` in `public/sw.js`, so that phones may keep it, and what people call it to `lib/bible/version-named.ts`.
4. Does its license ask for a notice? See where `TagalogRights` is, and `rights` in `app/verse/route.tsx`.
5. Run `npx vitest run tests/lib/bible-versions.test.ts`. It goes through every verse of every one.

Changed the words of one? Give it another number in `FILES`. Phones that keep it then get it again.

## The ones that belong to a publisher

NIV, NLT, ESV, NKJV, NASB, AMP and the Magandang Balita Biblia belong to their publishers, so there's no copy of them here and there never will be. The app opens them on YouVersion. NIV, NASB, AMP and ESV can also open inside the app, straight from their publisher's service, once the church has a key: see `lib/bible/publishers.ts`, and "Open the NIV and the ESV inside the app" in `docs/update-december-2026.md`. What comes from there is shown, with the publisher's own notice under it, and never stored.

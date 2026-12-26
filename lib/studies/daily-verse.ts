import { daysBetween } from "@/lib/manila"

/** Short ones that make sense by themselves. A new one each day, the same for everybody. */
export const DAILY_VERSES = `
Exodus 14:13-14; Numbers 6:24-26; Deuteronomy 31:8; Joshua 1:9; Psalm 16:11; Psalm 19:14; Psalm 23:1; Psalm 27:1;
Psalm 34:8; Psalm 34:18; Psalm 46:1; Psalm 46:10; Psalm 51:10; Psalm 55:22; Psalm 56:3; Psalm 62:1; Psalm 73:26;
Psalm 86:5; Psalm 90:12; Psalm 91:1-2; Psalm 100:5; Psalm 103:8; Psalm 103:12; Psalm 118:24; Psalm 119:105;
Psalm 121:1-2; Psalm 139:14; Psalm 143:8; Psalm 145:18; Psalm 147:3; Proverbs 3:5-6; Proverbs 4:23;
Proverbs 11:25; Proverbs 15:1; Proverbs 16:9; Proverbs 17:17; Proverbs 18:10; Proverbs 27:17;
Ecclesiastes 4:9-10; Isaiah 12:2; Isaiah 26:3; Isaiah 40:31; Isaiah 41:10; Isaiah 43:1; Isaiah 49:15;
Isaiah 53:5; Jeremiah 29:10-11; Lamentations 3:22-23; Micah 6:8; Nahum 1:7; Zephaniah 3:17; Matthew 5:9;
Matthew 5:16; Matthew 6:33; Matthew 7:7; Matthew 11:28; Matthew 28:6; Mark 9:24; Mark 10:45; Mark 12:30;
Luke 6:31; Luke 9:23; Luke 19:10; John 1:5; John 3:16; John 6:35; John 8:12; John 8:36; John 10:10; John 10:11;
John 11:25; John 13:34; John 14:6; John 14:27; John 15:5; John 15:13; John 16:33; John 20:29; Acts 1:8;
Romans 1:16; Romans 5:8; Romans 6:23; Romans 8:1; Romans 8:28; Romans 8:38-39; Romans 12:2; Romans 12:12;
Romans 12:21; Romans 15:13; 1 Corinthians 10:13; 1 Corinthians 13:4; 1 Corinthians 15:58; 1 Corinthians 16:14;
2 Corinthians 4:16; 2 Corinthians 5:7; 2 Corinthians 5:17; 2 Corinthians 9:7; 2 Corinthians 12:9;
Galatians 2:20; Galatians 5:22-23; Galatians 6:2; Galatians 6:9; Ephesians 2:8-9; Ephesians 2:10;
Ephesians 3:20-21; Ephesians 4:29; Ephesians 4:32; Ephesians 6:10; Philippians 2:3; Philippians 4:6-7;
Philippians 4:12-13; Philippians 4:19; Colossians 3:13; Colossians 3:23-24; 1 Thessalonians 5:11;
1 Thessalonians 5:16-18; 1 Timothy 4:12; 2 Timothy 1:7; 2 Timothy 3:16-17; Hebrews 4:16; Hebrews 10:24-25;
Hebrews 11:1; Hebrews 12:1; Hebrews 13:5; Hebrews 13:8; James 1:5; James 1:22; James 1:17; 1 Peter 4:10;
1 Peter 5:7; 1 John 1:9; 1 John 3:1; 1 John 3:18; 1 John 4:9; 1 John 4:19; Revelation 3:20; Revelation 21:4
`
  .split(";")
  .map((ref) => ref.trim())

/** Steps through the list, but not in the Bible's order: 47 has no factor in common with its length. */
export function verseOfTheDay(day: string): string {
  const n = daysBetween("2026-01-01", day)
  const { length } = DAILY_VERSES
  return DAILY_VERSES[(((n * 47) % length) + length) % length]
}

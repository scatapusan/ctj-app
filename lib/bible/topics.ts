import { parseRef, type Ref } from "@/lib/bible/refs"

/**
 * What people here look for most, with a few verses for each, as a leader would
 * suggest them. The first of the 478 verses with "love" is in Genesis 22, and
 * this Bible has no word at all for "Christmas" or "exam".
 */
export const TOPICS: [asked: string, ...refs: string[]][] = [
  ["love, pag ibig, pagibig, pagmamahal, gods love", "1 Corinthians 13:4", "John 3:16", "1 John 4:19", "John 13:34"],
  ["faith, pananampalataya", "Hebrews 11:1", "2 Corinthians 5:7", "Ephesians 2:8", "Romans 10:17"],
  ["hope, pag asa, pagasa", "Romans 15:13", "Jeremiah 29:11", "Hebrews 10:23"],
  ["grace, biyaya", "Ephesians 2:8", "2 Corinthians 12:9", "Hebrews 4:16"],
  ["salvation, saved, how to be saved, kaligtasan", "Romans 10:9", "Ephesians 2:8", "John 3:16", "Acts 16:31"],
  ["forgive, forgiveness, forgiving, how to forgive, patawad, pagpapatawad, magpatawad", "Ephesians 4:32", "1 John 1:9", "Colossians 3:13", "Matthew 6:14"],
  ["strength, strong, lakas, kalakasan", "Isaiah 40:31", "Philippians 4:13", "Isaiah 41:10", "Psalm 46:1"],
  ["fear, afraid, scared, takot, natatakot", "Isaiah 41:10", "Psalm 56:3", "2 Timothy 1:7", "Joshua 1:9"],
  ["worry, worries, worried, worrying, anxiety, anxious, stress, stressed, overthinking, pag aalala, nag aalala", "Philippians 4:6", "1 Peter 5:7", "Matthew 6:34", "Matthew 11:28"],
  ["sad, sadness, crying, broken, broken heart, malungkot, lungkot, kalungkutan", "Psalm 34:18", "Matthew 5:4", "John 16:33", "Revelation 21:4"],
  ["lonely, alone, loneliness, mag isa", "Psalm 25:16", "Isaiah 41:10", "Hebrews 13:5"],
  ["tired, weary, rest, pagod, pahinga", "Matthew 11:28", "Isaiah 40:31", "Galatians 6:9"],
  ["courage, brave, confidence, lakas ng loob", "Joshua 1:9", "Deuteronomy 31:6", "2 Timothy 1:7"],
  ["peace, kapayapaan", "John 14:27", "Philippians 4:7", "Isaiah 26:3"],
  ["joy, happy, happiness, kagalakan, masaya", "Nehemiah 8:10", "Psalm 16:11", "Romans 15:13", "1 Thessalonians 5:16"],
  ["thankful, thanksgiving, gratitude, grateful, thank you, thank you lord, pasasalamat, salamat", "1 Thessalonians 5:18", "Psalm 107:1", "Colossians 3:17"],
  ["trust, trust god, trust in god, tiwala, pagtitiwala", "Proverbs 3:5", "Psalm 56:3", "Isaiah 26:3"],
  ["prayer, pray, how to pray, panalangin, dasal, manalangin", "Matthew 6:6", "Philippians 4:6", "1 Thessalonians 5:17", "Matthew 7:7"],
  ["wisdom, guidance, karunungan", "James 1:5", "Proverbs 3:5", "Proverbs 9:10"],
  ["purpose, gods plan, my future, future, kinabukasan", "Jeremiah 29:11", "Ephesians 2:10", "Proverbs 16:9", "Romans 8:28"],
  ["patience, waiting, wait, paghihintay, pasensya", "Isaiah 40:31", "Psalm 27:14", "Galatians 6:9", "Ecclesiastes 3:1"],
  ["temptation, temptations, tempted, tukso", "1 Corinthians 10:13", "Matthew 26:41", "James 4:7"],
  ["anger, angry, galit", "James 1:19", "Ephesians 4:26", "Proverbs 15:1"],
  ["jealousy, jealous, envy, inggit, selos", "1 Corinthians 13:4", "Proverbs 14:30", "James 3:16"],
  ["gossip, tsismis, chismis, marites", "Ephesians 4:29", "Proverbs 16:28"],
  ["pride, humility, humble, kababaang loob, mapagpakumbaba", "Philippians 2:3", "1 Peter 5:5", "Micah 6:8"],
  ["friend, friends, friendship, kaibigan, pagkakaibigan", "Proverbs 17:17", "Proverbs 27:17", "John 15:13", "Ecclesiastes 4:9"],
  ["family, parents, pamilya, magulang", "Ephesians 6:1", "Exodus 20:12", "Joshua 24:15", "Proverbs 1:8"],
  ["marriage, wedding, kasal", "Genesis 2:24", "Ephesians 5:25", "1 Corinthians 13:4"],
  ["money, pera", "Matthew 6:24", "1 Timothy 6:10", "Hebrews 13:5"],
  ["giving, tithes, ikapu", "2 Corinthians 9:7", "Malachi 3:10", "Luke 6:38"],
  ["serving, serving god, ministry, volunteer, paglilingkod", "1 Peter 4:10", "Mark 10:45", "Galatians 5:13", "Colossians 3:23"],
  ["youth, young people, kabataan", "1 Timothy 4:12", "Ecclesiastes 12:1", "Psalm 119:9"],
  ["success, tagumpay", "Joshua 1:8", "Proverbs 16:3", "Psalm 1:3"],
  ["lazy, laziness, tamad, katamaran, procrastination", "Colossians 3:23", "Proverbs 13:4", "Ephesians 5:16"],
  ["healing, heal, heal me, sick, sickness, sakit, may sakit, kagalingan, cancer", "Jeremiah 17:14", "Psalm 41:3", "James 5:14", "Isaiah 41:10"],
  ["holy spirit, the holy spirit, banal na espiritu, espiritu santo", "John 14:26", "Acts 1:8", "Galatians 5:22"],
  ["bible, reading the bible, word of god, gods word, salita ng diyos", "Psalm 119:105", "2 Timothy 3:16", "Hebrews 4:12", "Psalm 1:2"],
  ["fellowship, church", "Hebrews 10:25", "Acts 2:42", "Matthew 18:20"],
  ["worship, praise, pagsamba, pagpupuri", "John 4:24", "Romans 12:1", "Psalm 95:1"],
  ["christmas, pasko, araw ng pasko", "Luke 2:11", "Isaiah 9:6", "Matthew 1:23", "John 1:14"],
  ["easter, resurrection sunday, pasko ng pagkabuhay, linggo ng pagkabuhay", "Luke 24:6", "1 Corinthians 15:20", "John 11:25"],
  ["communion, holy communion, lords supper, the lords supper, banal na hapunan", "1 Corinthians 11:24", "1 Corinthians 11:26", "Luke 22:19"],
  ["trinity, holy trinity, the trinity", "Matthew 28:19", "2 Corinthians 13:14"],
  ["rapture, the rapture", "1 Thessalonians 4:17", "1 Corinthians 15:52"],
  ["transformation", "Romans 12:2", "2 Corinthians 5:17", "2 Corinthians 3:18"],
  ["discipleship, discipling, making disciples", "Matthew 28:19", "2 Timothy 2:2", "Luke 9:23"],
  ["evangelism, sharing the gospel, share the gospel, missions", "Mark 16:15", "Romans 10:14", "Acts 1:8"],
  ["birthday, happy birthday, kaarawan", "Numbers 6:24", "Psalm 139:14", "Psalm 90:12", "Psalm 118:24"],
  ["exam, exams, school, board exam, studies, studying", "James 1:5", "Philippians 4:6", "Colossians 3:23", "Joshua 1:9"],
  ["graduation, graduate", "Jeremiah 29:11", "Joshua 1:9", "Proverbs 3:6"],
  ["insecurity, insecure, self esteem, selfesteem, self worth", "Psalm 139:14", "1 Samuel 16:7", "Ephesians 2:10"],
  ["dating, courtship, relationship, relationships, boyfriend, girlfriend, ligaw", "1 Corinthians 13:4", "Proverbs 4:23", "2 Corinthians 6:14", "1 Timothy 5:2"],
  ["break up, breakup, moving on, heartbroken, broken hearted", "Psalm 34:18", "Psalm 147:3"],
  ["addiction, bisyo, vices", "1 Corinthians 10:13", "1 Corinthians 6:12", "John 8:36"],
  ["porn, pornography", "1 Corinthians 6:18", "Psalm 119:9", "Matthew 5:28", "1 Corinthians 10:13"],
  ["barkada, bad influence, bad friends, peer pressure", "Proverbs 13:20", "1 Corinthians 15:33", "Romans 12:2", "Proverbs 27:17"],
]

const plain = (text: string) => text.toLowerCase().replace(/['’‘]/g, "").replace(/[^a-z0-9]+/g, " ").trim()
const byWords = new Map(TOPICS.flatMap(([asked, ...refs]) => asked.split(", ").map((words) => [words, refs] as const)))

/** What's around it when somebody says how they are: 'i feel so alone', 'sobrang pagod na ako'. */
const AROUND = new Set(
  "i am im feel feeling so very really always too just still me my help lord god please when na ako ko po lang ang sobrang sobra ng nang parang medyo masyado masyadong lagi laging palagi palaging today now again"
    .split(" "),
)
const itself = (words: string) => words.split(" ").filter((word) => !AROUND.has(word)).join(" ")

/** A few verses about it, when it's something that many look for. `isVerse` is for words that are in the Bible just like that: 'when I am afraid'. */
export function aboutTopic(typed: string, isVerse = false): Ref[] {
  const words = plain(typed)
  return (byWords.get(words) ?? (isVerse ? null : byWords.get(itself(words))) ?? []).map((ref) => parseRef(ref)!)
}

/** Words that are right, though this Bible doesn't have them. The nearest one in it says something else: heresy isn't 'hereby'. */
const RIGHT = new Set(
  "heresy providence adonai gender revilers reviler gay cult cults rosary novena novenas saint denomination barkada tarot gambling vocation"
    .split(" "),
)
export const isRight = (word: string) => RIGHT.has(word) || byWords.has(word)

const ASKING =
  /^(?:(?:(?:a|any|some|the|mga)\s+)?(?:bible\s+)?(?:verses?|scriptures?|passages?|talata|bersikulo)\s+(?:about|on|for|regarding|tungkol\s+(?:sa|kay)|para\s+(?:sa|kay))|what\s+does\s+the\s+bible\s+say\s+about|ano\s+(?:ang\s+)?sabi\s+ng\s+(?:bible|bibliya)\s+tungkol\s+sa)\s+(?=\S)/i

/** 'Bible verses about love' is a question about love. */
export const whatAbout = (typed: string) => typed.trim().replace(ASKING, "").replace(/\?+$/, "")

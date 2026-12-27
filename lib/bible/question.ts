/**
 * What people type around the thing they look for. 'Give me a short Bible verse
 * about love' and 'anong sabi ng Bible tungkol sa pag-ibig' are both about love.
 */

const any = (list: string) => `(?:${list.trim().split(/\s*\|\s*/).join("|").replace(/ /g, "\\s+")})`

const BIBLE = any("bible|bibliya|god|jesus|lord|scripture|scriptures|diyos|dios|panginoon|hesus")
const VERSE = `(?:(?:bible|biblical)\\s+)?${any("verses?|scriptures?|passages?|talata|bersikulo")}`
const SOME = any("a|an|any|some|the|mga|ng|one|short|long|popular|famous|common|known|best|top|good|nice|favou?rite|memory|beautiful|powerful|\\d+")
const ABOUT = any("about|on|for|of|to|regarding|when|if|tungkol sa|tungkol kay|para sa|para kay|pag|kapag|kung|sa")

const FRONT = [
  // 'Top 10 Bible verses about love', and also 'bible verse love'.
  `${any("please give me|give me|show me|send me|find me|i need|i want|looking for|pahingi")}?\\s*(?:${SOME}\\s+)*${VERSE}(?:\\s+${ABOUT})?\\s+(?=\\D)`,
  `what\\s+(?:does|do|did)\\s+(?:the\\s+)?${BIBLE}\\s+(?:say|says|teach)\\s+(?:about|on)\\s+`,
  `ano(?:ng)?\\s+(?:ang\\s+)?(?:sinasabi|sabi|turo)\\s+(?:ng|ni|sa)\\s+${BIBLE}\\s+${ABOUT}\\s+`,
  `(?:a\\s+)?${any("prayers?|dasal|panalangin")}\\s+${any("for|about|para sa|para kay|pag|kapag|when")}\\s+`,
  `sino\\s+si\\s+(?!jesus|hesus)`,
  // 'What is propitiation'. With more behind it, it's rather a verse they half remember.
  `what(?:['’]?s|\\s+is|\\s+are)\\s+(?:the\\s+)?(?:${any("meaning|definition")}\\s+of\\s+)?(?=[\\w-]+(?:\\s+[\\w-]+)?$)`,
  `${any("is it a sin to|is it wrong to|is it okay to|is it ok to|kasalanan ba ang|kasalanan ba")}\\s+`,
].map((front) => new RegExp(`^${front}`, "i"))

/** 'Love bible verses', 'love in the Bible'. */
const END = new RegExp(`\\s+(?:${VERSE}|${any("in the bible|according to the bible|sa bible|sa bibliya")})$`, "i")

const WHAT_IT_MEANS = /^what\s+(?:does|do)\s+(?:the\s+word\s+)?(.+?)\s+means?(?=\s+in\s+the\s+bible$|$)/i

/** Capitals and marks don't matter: 'Mother’s Day' is 'mothers day', and 'pag-ibig' is 'pag ibig'. */
export const plain = (text: string) => text.toLowerCase().replace(/['’‘]/g, "").replace(/[^a-z0-9]+/g, " ").trim()

/** They're in every other sentence, and say nothing about what it's about: 'i feel so', 'sobrang', 'paano ba'. */
const AROUND = new Set(
  ("i im am ive we was were are is it its be been being do does did have has feel feels feeling felt so very really always too just still please " +
    "me my our us you your youre a an the of for about in on at to and or this that some any what whats how when where if can want need get getting today tonight tomorrow now again " +
    "ako akong ko kong kami namin tayo natin ka mo kayo kita po opo lang nalang na pa ba din rin naman talaga ang ng nang sa si ni kay mga yung ung ay may " +
    "sobrang sobra parang medyo masyado masyadong lagi laging palagi palaging paano pano ano sino saan kailan pag kapag kung para tungkol ngayon bukas kanina kagabi mamaya").split(" "),
)
export const saysNothing = (word: string) => AROUND.has(word)
/** Whom they say it to, and what they'd like: 'help me forgive, Lord', 'teach me patience', 'how to overcome fear'. */
const TO_GOD = new Set("god lord jesus father diyos panginoon hesus help teach overcome overcoming stop deal join".split(" "))
/** What they'll do with it: 'birthday message', 'christmas card'. */
const TO_USE = new Set("happy merry maligayang message card greeting greetings invitation caption theme party camp retreat passers".split(" "))
/** Whom it's for: 'for my mom who is sick', 'my sister's birthday', 'for a tired heart'. */
const FOR = new Set(
  ("someone somebody anyone people person family friend classmate man men woman women girl boy who whos with her his their " +
    "mom mommy mama mother nanay dad daddy papa tatay parent sister brother ate kuya kapatid lola lolo grandma grandpa tita tito aunt uncle cousin pinsan wife husband asawa son daughter child children anak " +
    "heart puso life buhay").split(" "),
)

/** '18th birthday', 'new year 2027'. */
const WHICH_ONE = /^(?:\d+(?:st|nd|rd|th)|20\d\d)$/

/** The thing itself, the surest first: without the small words, then without more and more of what's around it. */
export function itself(words: string): string[] {
  const sets = [AROUND, TO_GOD, TO_USE, FOR]
  // 'Sisters' and 'sister's' are a sister.
  const isIn = (set: Set<string>, word: string) => set.has(word) || (set === FOR && set.has(word.replace(/s$/, "")))
  return sets.map((_, i) => words.split(" ").filter((word) => !WHICH_ONE.test(word) && !sets.slice(0, i + 1).some((set) => isIn(set, word))).join(" "))
}

/** 'Short Bible verse' and 'verse of the day' are about nothing in particular. */
const NOTHING_ELSE = new RegExp(`^(?:(?:${SOME}|${any("bible|day|week|month")})(?:\\s+|$))*$`, "i")

/** 'Theme verse for 2027', 'word of the year'. */
const FOR_THE_YEAR = new RegExp(`^(?:(?:${SOME}|our|my|theme|bible)\\s+)*(?:${VERSE}|theme|word)\\s+(?:for|of)\\s+(?:the\\s+)?(?:year|(?:year\\s+)?20\\d\\d)$`, "i")

/** 'Bible verses about love' is a question about love. */
export function whatAbout(typed: string): string {
  const asked = typed.trim().replace(/\?+$/, "").trim()
  if (FOR_THE_YEAR.test(asked)) return "new year"
  const fromTheFront = (words: string) => FRONT.reduce((left, front) => left.replace(front, ""), words)
  const straight = fromTheFront(asked.replace(WHAT_IT_MEANS, "$1"))
  // 'What is grace in the Bible' is only a short question once that's gone.
  const about = fromTheFront(straight.replace(END, ""))
  if (about === asked) return asked
  if (itself(plain(about))[0] && !NOTHING_ELSE.test(about)) return about
  return /\bverses?\b/i.test(asked) ? "bible verse" : asked
}

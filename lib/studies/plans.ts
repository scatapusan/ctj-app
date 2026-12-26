/**
 * Reading plans: a passage a day, and one question to think about. What someone
 * has read is kept on their own phone. No leader can see it, and missing a day
 * means nothing: the next one waits.
 */

export interface PlanDay {
  passage: string
  ask: string
  /** What someone reading this alone should know, where it could hurt or frighten them. */
  note?: string
}

export interface Plan {
  slug: string
  title: string
  about: string
  /** What else to know before they start. Only on its own page, so that a card on the Study page stays short. */
  more?: string
  days: PlanDay[]
  /** Someone who picks this one may be in real trouble, so it says where to get help. */
  hard?: true
}

type Rows = [passage: string, ask: string, note?: string][]
const days = (rows: Rows): PlanDay[] => rows.map(([passage, ask, note]) => ({ passage, ask, note }))

const PROVERBS_ASK = "Which line do you want to remember today? Why that one?"
/** Somebody will read about the rod, alone, who is being hit. */
const THE_ROD = "never makes it okay for anyone to hurt you. If that's happening, tell an adult you trust, or call 1383."
const PROVERBS_NOTES: Record<number, string> = {
  ...Object.fromEntries([10, 13, 14, 18, 19, 20, 22, 26, 29].map((day) => [day, `What it says about a rod or a beating ${THE_ROD}`])),
  23: `Verse 2 is only a picture of saying no to yourself. Never hurt your body. And what it says about a rod ${THE_ROD}`,
  31: "Verses 6 and 7 aren't telling you to drink when life hurts. Proverbs 20:1 says what drinking does to people.",
}

export const PLANS: Plan[] = [
  {
    slug: "start-here",
    title: "Start here",
    about: "New to the Bible? Seven short readings to meet Jesus.",
    days: days([
      ["Mark 4:35-41", "What do you learn about Jesus from what he does here?"],
      ["Luke 15:11-24", "Who are you most like in this story today?"],
      ["Psalm 23", "Which line do you need the most right now?"],
      ["John 3:1-17", "What does Jesus say must happen to us? Who makes it happen?"],
      ["Luke 23:32-47", "What does Jesus say from the cross? Who does he say it to?"],
      ["Romans 8:31-39", "Paul lists things that can't keep us away from God's love. What would you add to his list?"],
      ["John 20:19-31", "Thomas had doubts. How does Jesus treat him? What would you like to ask Jesus?"],
    ]),
  },
  {
    slug: "mark",
    title: "Mark in 16 days",
    about: "The shortest story of Jesus's life. One chapter a day.",
    days: days([
      ["Mark 1", "What does Jesus spend his time on? What does he do early in the morning?"],
      ["Mark 2", "What did the paralyzed man's friends do for him? Who could you do that for?"],
      [
        "Mark 3",
        "Who does Jesus call his family?",
        "Verse 29 worries many people. Verse 30 says why Jesus said it: they were calling the Holy Spirit's work evil. If you're afraid that you've done this, you still care about God, and you can come to him.",
      ],
      ["Mark 4", "Which kind of soil are you like these days?"],
      [
        "Mark 5",
        "Three people meet Jesus here. How are they different after?",
        "The man in verse 5 was hurting himself, and Jesus was kind to him. If you hurt yourself, that doesn't mean that you have a demon. Tell someone you trust, or call 0917 899 8727.",
      ],
      ["Mark 6", "The disciples have five loaves and two fish. What do you have that seems too small?"],
      ["Mark 7", "What does Jesus say really makes a person unclean?"],
      ["Mark 8", "Jesus asks, \"Who do you say I am?\" What is your answer today?"],
      [
        "Mark 9",
        "A father says, \"I do believe; help my unbelief!\" What would you say that about?",
        "Verses 43 to 47 are a picture of how serious sin is. Jesus never wants you to hurt your body.",
      ],
      [
        "Mark 10",
        "Jesus asks a blind man, \"What do you want Me to do for you?\" What would you say?",
        "Verses 2 to 12 can hurt if your parents aren't together. It isn't your fault. Look at what Jesus does with the children in verses 13 to 16.",
      ],
      [
        "Mark 11",
        "What makes Jesus angry in the temple? Why?",
        "Verse 24 isn't a way to get anything we want. Even Jesus prayed, \"Yet not what I will, but what You will\" (Mark 14:36). When God says no, it doesn't mean that your faith was too small.",
      ],
      ["Mark 12", "Which are the two greatest commands? Which is harder for you this week?"],
      ["Mark 13", "What does Jesus want his friends to do while they wait?"],
      ["Mark 14", "Everyone leaves him. What does Jesus pray before that happens?"],
      ["Mark 15", "Imagine that you're standing near the cross. Whose words stay with you?"],
      [
        "Mark 16",
        "The women were afraid at first. What would you have done?",
        "The oldest copies of Mark stop at verse 8. Nobody is asking you to touch snakes or drink poison.",
      ],
    ]),
  },
  {
    slug: "john",
    title: "John in 21 days",
    about: "Written \"so that you may believe.\" One chapter a day.",
    days: days([
      ["John 1", "How many names and titles does Jesus get in this chapter?"],
      ["John 2", "What does his first sign show about him?"],
      ["John 3", "Nicodemus asks, \"How can this be?\" What does Jesus answer in verses 14 to 17?"],
      ["John 4", "What does Jesus know about the woman? How does he talk to her?"],
      [
        "John 5",
        "The sick man says that he has no one to help him. What does Jesus do for him?",
        "In verse 14, Jesus is talking to this one man. It doesn't mean that everyone who is sick did something wrong (John 9:3).",
      ],
      ["John 6", "Many people leave. What does Peter say when Jesus asks if he'll go too?"],
      ["John 7", "What do people in the crowd think of Jesus? What do your friends think of him?"],
      ["John 8", "What does Jesus say to the people with stones, and to the woman?"],
      ["John 9", "The man's answers get braver. What does he say about Jesus at the end?"],
      ["John 10", "How do the sheep know which voice to follow?"],
      ["John 11", "Why does Jesus cry?"],
      [
        "John 12",
        "What did Mary's gift cost her? What would be costly for you?",
        "In verse 25, to \"hate\" your life means that Jesus comes first, even before what you want for yourself. It never means hating yourself.",
      ],
      ["John 13", "How will people know that we follow Jesus?"],
      ["John 14", "What does Jesus promise about the Holy Spirit?"],
      ["John 15", "What does Jesus call his disciples now, instead of servants?"],
      ["John 16", "What does Jesus say we'll have in the world? What has he done about it?"],
      ["John 17", "Jesus prays for you in verse 20. What does he ask for?"],
      ["John 18", "Peter says no three times. Where is it hard for you to say that you know Jesus?"],
      ["John 19", "In John 1:29, Jesus is called the Lamb of God, who takes away the sin of the world. Now he says, \"It is finished.\" What did he finish?"],
      ["John 20", "Jesus says one word, and Mary knows him. What is it?"],
      ["John 21", "What does Jesus ask Peter three times? What does he tell him to do?"],
    ]),
  },
  {
    slug: "psalms-for-hard-days",
    hard: true,
    title: "Psalms for hard days",
    about: "Ten prayers for when you don't have the words.",
    more: "If it's too heavy to carry alone, tell someone you trust, or call 0917 899 8727.",
    days: days([
      ["Psalm 13", "What would you put after \"How long\"?"],
      ["Psalm 23", "Where is the shepherd in the dark valley?"],
      ["Psalm 27", "What is the one thing David asks for?"],
      ["Psalm 34", "Who is the Lord near to?"],
      ["Psalm 42", "What does the writer tell his own soul to do?"],
      ["Psalm 46", "What does God stop in verse 9? What would it look like for you to \"be still\" and let him be God?"],
      ["Psalm 55:1-8; 55:16-22", "What does David wish he could do? What does he do instead?"],
      ["Psalm 62", "What words does David use for God? Which one do you need?"],
      ["Psalm 77", "What changes when the writer starts to remember?"],
      ["Psalm 121", "What does it mean to you that God never sleeps?"],
    ]),
  },
  {
    slug: "letters",
    title: "Three short letters",
    about: "Philippians, James and 1 John, for living it out. Two weeks.",
    days: days([
      [
        "Philippians 1",
        "Paul is in prison. What makes him glad anyway?",
        "In verses 21 to 25, Paul isn't planning to end his life. He knows that God still wants him here, and God wants you here too. If you've been wishing that you were dead, tell someone you trust today, or call 0917 899 8727.",
      ],
      ["Philippians 2", "How low did Jesus go for us in verses 6 to 8? Who could you put first today?"],
      ["Philippians 3", "What does Paul call \"loss\"? What is he running toward?"],
      ["Philippians 4", "What has Paul learned about having a lot and having a little?"],
      ["James 1", "What does James say to do with a problem? What about with God's Word?"],
      [
        "James 2",
        "Who gets the best seat where you go? In verse 18, what do our deeds show?",
        "Verse 24 can sound like being good saves us. James means that real faith shows in what we do. We're saved by God's grace, and not by our works (Ephesians 2:8-9).",
      ],
      ["James 3", "What small things does James compare the tongue to?"],
      ["James 4", "What does God do when we come near to him?"],
      [
        "James 5",
        "Who could you pray for? Who could you ask to pray for you?",
        "Verse 15 isn't a promise that everyone we pray for will get well. If someone you love died, it isn't because your faith was too small. And when you're sick, pray, and see a doctor too.",
      ],
      ["1 John 1", "What happens when we tell God the truth about our sin?"],
      ["1 John 2", "Who speaks up for us when we sin? How can someone tell that they know Jesus?"],
      [
        "1 John 3",
        "What does God call us? What does real love do?",
        "Verses 6 to 10 scare some people. John is talking about people who don't want to stop. If you fall and come back to God, he forgives you (1 John 1:9).",
      ],
      ["1 John 4", "What drives out fear?"],
      ["1 John 5", "What does John want you to be sure of?"],
    ]),
  },
  {
    slug: "the-big-story",
    title: "The big story",
    about: "The Bible's one big story in 30 readings, from the first page to the last.",
    days: days([
      ["Genesis 1:1-2:3", "What does God see, again and again, when he looks at what he made?"],
      [
        "Genesis 3",
        "What do Adam and Eve do after they sin? What does God do?",
        "In verse 16, God says what sin will do to husbands and wives. He isn't telling any man to control his wife.",
      ],
      [
        "Genesis 9:8-17",
        "After the flood, what does God promise? What is the sign?",
        "God promises that a flood will never again destroy all life (verse 15). He doesn't say that there will be no more floods. If one hurt you, he didn't break his promise, and he hasn't left you.",
      ],
      ["Genesis 12:1-9", "What does God ask Abram to leave, and what does he promise him?"],
      ["Genesis 15:1-6", "How does God show Abram what he means? What does Abram do in verse 6?"],
      ["Genesis 37:12-36", "Joseph's own brothers do something terrible, and nobody here talks about God. Where do you think he is?"],
      ["Genesis 50:15-21", "Years later, Joseph rules Egypt, and he has saved many people from hunger. What does he see now that he couldn't see before?"],
      ["Exodus 3:1-15", "What does God see and hear? What two questions does Moses ask him?"],
      ["Exodus 14:10-31", "The sea is in front and the army is behind. What does Moses tell the people?"],
      [
        "Exodus 20:1-21",
        "What does God say he did for them before he gives a single command?",
        "Verse 5 doesn't mean that you're cursed because of what your father or grandfather did. In Ezekiel 18:20, God says that a child doesn't carry the parent's sin.",
      ],
      ["Joshua 1:1-9", "What does God tell Joshua to do again and again? Why can he do it?"],
      ["Ruth 1:1-18", "What does Ruth choose, and what does it cost her?"],
      ["1 Samuel 16:1-13", "What do people look at? What does God look at?"],
      ["1 Samuel 17:32-50", "What does David trust in? What does Goliath trust in?"],
      ["2 Samuel 7:8-16", "What does God promise David? How long will it last?"],
      [
        "1 Kings 18:20-39",
        "Baal's prophets shout all day, and nobody answers. How does Elijah pray, and what happens?",
        "In verse 28, they hurt themselves so that their god would listen. The real God never asks you to do that. He already hears you.",
      ],
      ["Daniel 3:8-28", "What do the three friends say, even if God doesn't save them?"],
      ["Isaiah 53", "This was written hundreds of years before Jesus. What reminds you of him?"],
      ["Jeremiah 31:31-34", "A covenant is a promise that joins two sides. How is the new one different from the old one?"],
      ["Luke 1:26-38", "What does Mary ask? How does she answer in the end?"],
      ["Luke 2:1-20", "Who gets to hear the news first? Who is it for, according to verse 10?"],
      ["Mark 1:9-20", "What does the voice from heaven say about Jesus, before he has healed or taught anyone?"],
      ["Matthew 5:1-16", "Who does Jesus call blessed? Does that surprise you?"],
      ["Mark 2:1-12", "What does Jesus give the man first?"],
      ["Luke 22:7-23", "What does Jesus say about the bread and the cup?"],
      ["Luke 23:32-49", "What does Jesus say to the man beside him?"],
      ["Luke 24:1-12", "Who are the first to hear that he's alive? Does anyone believe them?"],
      ["Acts 2:22-41", "What does Peter tell the people to do? How many of them do it?"],
      ["Romans 8:1-17", "What does the Holy Spirit help us call God?"],
      ["Revelation 21:1-7", "What will be gone? Who will be there?"],
    ]),
  },
  {
    slug: "proverbs",
    title: "A proverb a day",
    about: "Thirty-one chapters, so there's one for every day of the month.",
    more: "They say how life usually goes. Being poor doesn't mean that you did something wrong.",
    days: Array.from({ length: 31 }, (_, i) => ({
      passage: `Proverbs ${i + 1}`,
      ask: PROVERBS_ASK,
      note: PROVERBS_NOTES[i + 1],
    })),
  },
]

export const planBySlug = (slug: string) => PLANS.find((plan) => plan.slug === slug) ?? null

/** What a phone needs to know to show a plan's card. */
export interface PlanBrief {
  slug: string
  title: string
  about: string
  days: number
}

export const planBriefs: PlanBrief[] = PLANS.map(({ days, ...plan }) => ({ ...plan, days: days.length }))

/** One of them, and the others from there on, for whoever finishes it. */
export function briefly(plan: Plan): { plan: PlanBrief; others: PlanBrief[] } {
  const at = PLANS.indexOf(plan)
  return { plan: planBriefs[at], others: [...planBriefs.slice(at + 1), ...planBriefs.slice(0, at)] }
}

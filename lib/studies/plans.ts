/**
 * Reading plans: a passage a day, and one question to think about. What someone
 * has read is kept on their own phone. No leader can see it, and missing a day
 * means nothing: the next one waits.
 */

export interface PlanDay {
  passage: string
  ask: string
}

export interface Plan {
  slug: string
  title: string
  about: string
  days: PlanDay[]
}

type Rows = [passage: string, ask: string][]
const days = (rows: Rows): PlanDay[] => rows.map(([passage, ask]) => ({ passage, ask }))

const PROVERBS_ASK = "Which line do you want to remember today? Why that one?"

export const PLANS: Plan[] = [
  {
    slug: "start-here",
    title: "Start here",
    about: "New to the Bible? Seven short readings to meet Jesus.",
    days: days([
      ["Mark 4:35-41", "What do you learn about Jesus from what he does here?"],
      ["Luke 15:11-24", "Who are you most like in this story today?"],
      ["Psalm 23", "Which line do you need the most right now?"],
      ["John 3:1-17", "What does Jesus say has to happen to a person? Who makes it happen?"],
      ["Matthew 6:25-34", "What does Jesus tell you to look at when you worry?"],
      ["Romans 8:31-39", "Paul makes a long list. What would you add to it?"],
      ["John 20:19-31", "Thomas had doubts. How does Jesus treat him? What would you like to ask Jesus?"],
    ]),
  },
  {
    slug: "mark",
    title: "Mark in 16 days",
    about: "The shortest story of Jesus's life. One chapter a day.",
    days: days([
      ["Mark 1", "What does Jesus spend his time on? What does he do early in the morning?"],
      ["Mark 2", "What did the paralyzed man's friends do for him? Who would do that for you?"],
      ["Mark 3", "Who does Jesus call his family?"],
      ["Mark 4", "Which kind of soil are you like these days?"],
      ["Mark 5", "Three people meet Jesus here. How are they different after?"],
      ["Mark 6", "The disciples have five loaves and two fish. What do you have that seems too small?"],
      ["Mark 7", "What does Jesus say really makes a person unclean?"],
      ["Mark 8", "Jesus asks, \"Who do you say I am?\" What is your answer today?"],
      ["Mark 9", "A father says, \"I do believe; help my unbelief!\" What would you say that about?"],
      ["Mark 10", "Jesus asks a blind man, \"What do you want Me to do for you?\" What would you say?"],
      ["Mark 11", "What makes Jesus angry in the temple? Why?"],
      ["Mark 12", "Which are the two greatest commands? Which is harder for you this week?"],
      ["Mark 13", "What does Jesus want his friends to do while they wait?"],
      ["Mark 14", "Everyone leaves him. What does Jesus pray before that happens?"],
      ["Mark 15", "Imagine that you're standing near the cross. Whose words stay with you?"],
      ["Mark 16", "The women were afraid at first. What would you have done?"],
    ]),
  },
  {
    slug: "john",
    title: "John in 21 days",
    about: "Written \"so that you may believe.\" One chapter a day.",
    days: days([
      ["John 1", "How many names and titles does Jesus get in this chapter?"],
      ["John 2", "What does his first sign show about him?"],
      ["John 3", "Nicodemus comes at night, when nobody can see him. What would you ask Jesus if nobody else could hear?"],
      ["John 4", "What does Jesus know about the woman? How does he talk to her?"],
      ["John 5", "Jesus asks, \"Do you want to get well?\" Why do you think he asks that?"],
      ["John 6", "Many people leave. What does Peter say when Jesus asks if he'll go too?"],
      ["John 7", "What do people in the crowd think of Jesus? What do your friends think of him?"],
      ["John 8", "What does Jesus say to the people with stones, and to the woman?"],
      ["John 9", "The man's answers get braver. What does he say about Jesus at the end?"],
      ["John 10", "How do the sheep know which voice to follow?"],
      ["John 11", "Why does Jesus cry?"],
      ["John 12", "What did Mary's gift cost her? What would be costly for you?"],
      ["John 13", "How will people know that we follow Jesus?"],
      ["John 14", "What does Jesus promise about the Holy Spirit?"],
      ["John 15", "What does Jesus call his disciples now, instead of servants?"],
      ["John 16", "What does Jesus say we'll have in the world? What has he done about it?"],
      ["John 17", "Jesus prays for you in verse 20. What does he ask for?"],
      ["John 18", "Peter says no three times. Where is it hard for you to say that you know Jesus?"],
      ["John 19", "\"It is finished.\" What was finished?"],
      ["John 20", "Jesus says one word, and Mary knows him. What is it?"],
      ["John 21", "What does Jesus ask Peter three times? What does he tell him to do?"],
    ]),
  },
  {
    slug: "psalms-for-hard-days",
    title: "Psalms for hard days",
    about: "Ten prayers for when you don't have the words.",
    days: days([
      ["Psalm 13", "What would you put after \"How long\"?"],
      ["Psalm 23", "Where is the shepherd in the dark valley?"],
      ["Psalm 27", "What is the one thing David asks for?"],
      ["Psalm 34", "Who is the Lord near to?"],
      ["Psalm 42", "What does the writer tell his own soul to do?"],
      ["Psalm 46", "What does \"Be still\" look like for you today?"],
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
      ["Philippians 1", "Paul is in prison. What makes him glad anyway?"],
      ["Philippians 2", "What did Jesus give up? Who could you put first today?"],
      ["Philippians 3", "What does Paul call \"loss\"? What is he running toward?"],
      ["Philippians 4", "What has Paul learned about having a lot and having a little?"],
      ["James 1", "What does James say to do with a problem? What about with God's Word?"],
      ["James 2", "Who gets the best seat where you go? What does James say about that?"],
      ["James 3", "What small things does James compare the tongue to?"],
      ["James 4", "What does God do when we come near to him?"],
      ["James 5", "Who could you pray for? Who could you ask to pray for you?"],
      ["1 John 1", "What happens when we tell God the truth about our sin?"],
      ["1 John 2", "How can someone tell whether they know Jesus?"],
      ["1 John 3", "What does God call us? What does real love do?"],
      ["1 John 4", "What drives out fear?"],
      ["1 John 5", "What does John want you to be sure of?"],
    ]),
  },
  {
    slug: "the-big-story",
    title: "The big story",
    about: "The whole Bible in 30 readings, from the first page to the last.",
    days: days([
      ["Genesis 1:1-2:3", "What does God say again and again about what he made?"],
      ["Genesis 3", "What do Adam and Eve do after they sin? What does God do?"],
      ["Genesis 9:8-17", "After the flood, what does God promise? What is the sign?"],
      ["Genesis 12:1-9", "What does God ask Abram to leave, and what does he promise him?"],
      ["Genesis 15:1-6", "How does God show Abram what he means?"],
      ["Genesis 37:12-36", "Joseph's brothers do something terrible. Where is God in this part of the story?"],
      ["Genesis 50:15-21", "What does Joseph see now that he couldn't see before?"],
      ["Exodus 3:1-15", "What does God see and hear? What reasons does Moses give for saying no?"],
      ["Exodus 14:10-31", "The sea is in front and the army is behind. What does Moses tell the people?"],
      ["Exodus 20:1-21", "What does God say he did for them before he gives a single command?"],
      ["Joshua 1:1-9", "What does God tell Joshua to do again and again? Why can he do it?"],
      ["Ruth 1:1-18", "What does Ruth choose, and what does it cost her?"],
      ["1 Samuel 16:1-13", "What do people look at? What does God look at?"],
      ["1 Samuel 17:32-50", "What does David trust in? What does Goliath trust in?"],
      ["2 Samuel 7:8-16", "What does God promise David? Who is this really about?"],
      ["1 Kings 18:20-39", "Why does Elijah pour water on it?"],
      ["Daniel 3:8-28", "What do the three friends say, even if God doesn't save them?"],
      ["Isaiah 53", "This was written hundreds of years before Jesus. What reminds you of him?"],
      ["Jeremiah 31:31-34", "How is the new promise different from the old one?"],
      ["Luke 1:26-38", "What does Mary ask? How does she answer in the end?"],
      ["Luke 2:1-20", "Who gets to hear the news first? Why them?"],
      ["Mark 1:9-20", "What does the voice from heaven say, before Jesus has done anything big?"],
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
    days: Array.from({ length: 31 }, (_, i) => ({ passage: `Proverbs ${i + 1}`, ask: PROVERBS_ASK })),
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

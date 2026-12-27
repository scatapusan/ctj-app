import { single } from "@/lib/plain-words"

/** The people in the Bible, as they're called in English and in Tagalog. What happened to them can be looked up. */
export const PEOPLE = new Set(
  "adam eve cain abel noah abraham abram sarah sarai hagar isaac jacob esau rachel leah dinah joseph tamar moses pharaoh rahab jephthah samson delilah ruth hannah samuel eli saul david goliath jonathan bathsheba uriah amnon absalom solomon elijah elisha baal jezebel ahab job jeremiah daniel jonah mary elizabeth herod john judas peter paul stephen jailer legion christ jesus israel hudas maria pedro pablo hesus jairus lazarus noemi naomi"
    .split(" ")
    .map(single),
)

/** 'The prodigal son parable' and 'pinalayas sa templo' are about the Bible as well, whoever is in them. */
export const STORIES = new Set("parable parables talinghaga temple templo anointed apostle apostles apostol disciples pharisees samaritan prodigal lions den".split(" ").map(single))

import { itself, plain } from "@/lib/bible/question"
import { parseRef, type Ref } from "@/lib/bible/refs"
import type { Phrases } from "@/lib/phrases"
import { PEOPLE } from "@/lib/bible/people"
import { plainly, single } from "@/lib/plain-words"
import { FAMILY } from "@/lib/serious-phrases"
import { readPhrases } from "@/lib/sounds-serious"

/**
 * What people here look for most, with a few verses for each, as a leader would
 * suggest them. The first of the 478 verses with "love" is in Genesis 22, and
 * this Bible has no word at all for "Christmas" or "exam".
 *
 * Before you add a verse, read it in content/bible: the reader is 13, and may
 * have a hard day. The small words around it don't have to be here ('i am',
 * 'ako', 'paano ba'), nor whom it's for: see question.ts.
 */
export const TOPICS: [asked: string, ...refs: string[]][] = [
  // God, and what we believe
  ["love, mahal, pag ibig, pagibig, pagmamahal, valentine, valentines, valentines day, araw ng mga puso", "1 Corinthians 13:4", "John 3:16", "1 John 4:19", "John 13:34"],
  ["god loves me, does god love me, gods love, love of god, jesus loves me, mahal ako ng diyos, mahal ako ni lord, mahal ako ni jesus, pag ibig ng diyos, pagmamahal ng diyos, does god care, does god care about me", "John 3:16", "Romans 5:8", "Romans 8:39", "Zephaniah 3:17"],
  ["god is with me, jesus is with me, kasama ko ang diyos, kasama ko si lord, i am not alone, hindi ako nag iisa, where is god, nasaan ang diyos", "Isaiah 41:10", "Matthew 28:20", "Joshua 1:9", "Psalm 23:4"],
  ["who is jesus, sino si jesus", "John 14:6", "Matthew 16:16", "Colossians 1:15", "John 1:14"],
  ["is god real, does god exist, totoo ba ang diyos, may diyos ba, creation, evolution", "Genesis 1:1", "Psalm 19:1", "Romans 1:20", "Hebrews 11:6"],
  ["know god, knowing god, knowing jesus, closer to god, seek god, makilala ang diyos, makikilala ang diyos, makilala si jesus, mapalapit sa diyos", "Jeremiah 29:13", "James 4:8", "John 17:3"],
  ["faith, pananampalataya", "Hebrews 11:1", "2 Corinthians 5:7", "Ephesians 2:8", "Romans 10:17"],
  ["believe, maniwala, naniniwala, doubt, doubts, pagdududa", "John 3:16", "Mark 9:24", "John 20:29"],
  ["hope, pag asa, pagasa", "Romans 15:13", "Jeremiah 29:11", "Hebrews 10:23"],
  ["grace, biyaya, grasya, amazing grace", "Ephesians 2:8", "2 Corinthians 12:9", "Hebrews 4:16"],
  ["mercy, awa, habag", "Lamentations 3:22", "Ephesians 2:4", "Hebrews 4:16", "Matthew 5:7"],
  ["salvation, saved, how to be saved, kaligtasan, maligtas, maliligtas", "Romans 10:9", "Ephesians 2:8", "John 3:16", "Acts 16:31"],
  ["assurance of salvation, can i lose my salvation, how do i know if im saved", "1 John 5:13", "John 10:28", "Romans 8:39", "Philippians 1:6"],
  ["gospel, good news, ebanghelyo, mabuting balita, magandang balita, romans road", "John 3:16", "1 Corinthians 15:3", "Romans 5:8", "Romans 1:16"],
  ["sin, sins, kasalanan", "Romans 3:23", "1 John 1:9", "Romans 5:8"],
  ["forgive, forgiveness, forgiving, how to forgive, forgive someone who hurt me, patawad, pagpapatawad, magpatawad", "Ephesians 4:32", "1 John 1:9", "Colossians 3:13", "Matthew 6:14"],
  ["guilt, guilty, shame, ashamed, regret, nagkasala, will god forgive me, mapapatawad ba ako ng diyos, patawad sa mga kasalanan ko, is god mad at me, is god angry with me", "1 John 1:9", "Romans 8:1", "Psalm 103:12", "Psalm 34:5"],
  ["persecution, persecuted", "Matthew 5:10", "John 15:20", "2 Timothy 3:12"],
  ["repentance, repent, pagsisisi, magsisi", "Acts 3:19", "1 John 1:9", "2 Chronicles 7:14"],
  ["heaven, langit, life after death, what happens when we die, where do we go when we die", "John 14:2", "John 14:3", "Philippians 3:20", "Revelation 21:4"],
  ["second coming, end times, jesus is coming back, when is jesus coming back, kailan babalik si jesus", "Acts 1:11", "Matthew 24:36", "John 14:3"],
  ["rapture, the rapture", "1 Thessalonians 4:17", "1 Corinthians 15:52"],
  ["trinity, holy trinity, the trinity", "Matthew 28:19", "2 Corinthians 13:14"],
  ["holy spirit, the holy spirit, banal na espiritu, espiritu santo", "John 14:26", "Acts 1:8", "Galatians 5:22"],
  ["angel, angels, anghel", "Psalm 91:11", "Hebrews 1:14", "Hebrews 13:2"],
  ["spiritual warfare, demon, demons, demonyo, satan, satanas, multo, aswang", "Ephesians 6:11", "James 4:7", "1 John 4:4", "2 Timothy 1:7"],

  // How somebody feels
  ["strength, strong, lakas, malakas, kalakasan", "Isaiah 40:31", "Philippians 4:13", "Isaiah 41:10", "Psalm 46:1"],
  ["weak, weakness, mahina, kahinaan", "2 Corinthians 12:9", "Isaiah 40:29", "Psalm 73:26"],
  ["fear, afraid, scared, takot, natatakot, faith over fear", "Isaiah 41:10", "Psalm 56:3", "2 Timothy 1:7", "Joshua 1:9"],
  ["worry, worries, worried, worrying, anxiety, anxious, stress, stressed, nervous, overthinking, pag aalala, nag aalala, kaba, kinakabahan", "Philippians 4:6", "1 Peter 5:7", "Matthew 6:34", "Matthew 11:28"],
  ["sad, sadness, crying, broken, broken heart, hurting, hurt, malungkot, nalulungkot, lungkot, kalungkutan, umiiyak, nasasaktan, sakit ng puso", "Psalm 34:18", "Matthew 5:4", "John 16:33", "Revelation 21:4"],
  ["depression, depressed, hopeless, nadedepress, suicide, suicidal, pagpapatiwakal, self harm", "Psalm 34:18", "Psalm 42:11", "Matthew 11:28", "Isaiah 41:10"],
  ["mental health, mental breakdown, breakdown, panic attack, panic attacks, burnout, trauma, ptsd, bipolar", "Philippians 4:7", "1 Peter 5:7", "Psalm 94:19", "Matthew 11:28"],
  ["grief, grieving, mourning, died, death, namatay, namatayan, condolence, condolences, funeral, lamay, burol, libing, rip, undas, miscarriage, nakunan", "Psalm 34:18", "John 11:25", "Revelation 21:4", "1 Thessalonians 4:14"],
  ["rejection, rejected, unloved, unwanted, abandoned, iniwan, betrayed, betrayal", "Psalm 27:10", "Isaiah 49:15", "John 6:37", "Deuteronomy 31:8"],
  ["insecurity, insecure, self esteem, selfesteem, self worth, ugly, pangit, dirty, worthless, enough, good enough", "Psalm 139:14", "1 Samuel 16:7", "Matthew 10:31", "Ephesians 2:10"],
  ["identity, identity in christ, child of god, anak ng diyos, who am i, who am i in christ, what does god say about me, what does the bible say about me", "1 Peter 2:9", "John 1:12", "2 Corinthians 5:17", "Ephesians 2:10"],
  ["lonely, alone, loneliness, mag isa, no friends, walang kaibigan, walang friends", "Psalm 25:16", "Isaiah 41:10", "Hebrews 13:5"],
  ["tired, weary, rest, pagod, pahinga", "Matthew 11:28", "Isaiah 40:31", "Galatians 6:9"],
  ["never give up, dont give up, do not give up, giving up, wag sumuko, huwag sumuko", "Galatians 6:9", "2 Corinthians 4:16", "Isaiah 40:31"],
  ["hard times, trials, trial, problem, problems, problema, pagsubok, pagtitiis, suffering, struggle, struggles, struggling, why do bad things happen", "John 16:33", "Romans 8:28", "James 1:2", "2 Corinthians 4:17"],
  ["help, i need help, help me lord, lord help me, tulong, tulungan mo ako, lord tulungan mo ako", "Psalm 121:1", "Psalm 121:2", "Psalm 46:1", "Isaiah 41:10"],
  ["comfort, comforting", "2 Corinthians 1:3", "Psalm 23:4", "Matthew 5:4"],
  ["encouragement, encouraging, inspiration, inspirational, motivation, motivational", "Joshua 1:9", "Isaiah 41:10", "1 Thessalonians 5:11"],
  ["courage, brave, confidence, lakas ng loob, katapangan, matapang", "Joshua 1:9", "Deuteronomy 31:6", "2 Timothy 1:7"],
  ["peace, kapayapaan", "John 14:27", "Philippians 4:7", "Isaiah 26:3"],
  ["joy, happy, happiness, kagalakan, masaya, saya", "Nehemiah 8:10", "Psalm 16:11", "Romans 15:13", "1 Thessalonians 5:16"],
  ["thankful, thanksgiving, gratitude, grateful, thank you, thank you lord, pasasalamat, salamat, nakapasa ako, our food, meals, panalangin bago kumain", "1 Thessalonians 5:18", "Psalm 107:1", "Colossians 3:17"],
  ["failure, failed, i failed, i failed again, nabigo, bumagsak, bumagsak ako, bagsak sa exam", "Psalm 37:24", "Proverbs 24:16", "2 Corinthians 12:9", "Psalm 73:26"],
  ["missing somebody, i miss you, miss na kita, miss ko na siya", "Psalm 34:18", "Philippians 1:3", "Genesis 31:49"],
  ["anger, angry, galit", "James 1:19", "Ephesians 4:26", "Proverbs 15:1"],
  ["jealousy, jealous, envy, inggit, selos", "1 Corinthians 13:4", "Proverbs 14:30", "James 3:16"],
  ["sleep, cant sleep, cannot sleep, insomnia, good night, gabi, magandang gabi, night prayer, evening prayer, bago matulog, panalangin bago matulog", "Psalm 4:8", "Proverbs 3:24", "Psalm 3:5"],
  ["good morning, umaga, magandang umaga, morning prayer", "Lamentations 3:23", "Psalm 118:24", "Psalm 143:8"],
  ["lost, nawawala", "Luke 19:10", "Luke 15:4", "Psalm 32:8"],

  // Walking with God
  ["trust, trust god, trust in god, tiwala, pagtitiwala", "Proverbs 3:5", "Psalm 56:3", "Isaiah 26:3"],
  ["follow jesus, following jesus, follow god, be like jesus, sumunod kay jesus, sumusunod kay jesus, pagsunod kay jesus", "Luke 9:23", "John 10:27", "Matthew 4:19", "John 8:12"],
  ["new believer, new believers, new christian, spiritual growth, grow in faith", "2 Corinthians 5:17", "1 Peter 2:2", "Colossians 2:6", "2 Peter 3:18"],
  ["prayer, pray, how to pray, teach me to pray, opening prayer, closing prayer, panalangin, dasal, manalangin, turuan mo akong manalangin, magdasal", "Matthew 6:6", "Philippians 4:6", "1 Thessalonians 5:17", "Matthew 7:7"],
  ["bible, reading the bible, word of god, gods word, salita ng diyos, bible study, where do i start reading, magbasa ng bible", "Psalm 119:105", "2 Timothy 3:16", "Hebrews 4:12", "Psalm 1:2"],
  ["quiet time, devotion", "Mark 1:35", "Psalm 1:2", "Matthew 6:6"],
  ["fasting, ayuno, pag aayuno", "Matthew 6:17", "Joel 2:12", "Isaiah 58:6"],
  ["wisdom, guidance, karunungan", "James 1:5", "Proverbs 3:5", "Proverbs 9:10"],
  ["purpose, calling, gods plan, gods plan for my life, plano ng diyos, plano ng diyos sa buhay ko, my future, future, kinabukasan, pangarap", "Jeremiah 29:11", "Ephesians 2:10", "Proverbs 16:9", "Romans 8:28"],
  ["gods will, know gods will, will of god, kalooban ng diyos", "Romans 12:2", "Micah 6:8", "Proverbs 3:6"],
  ["patience, waiting, wait, paghihintay, pasensya, tiyaga", "Isaiah 40:31", "Psalm 27:14", "Galatians 6:9", "Ecclesiastes 3:1"],
  ["obedience, obey, pagsunod", "John 14:15", "1 Samuel 15:22", "James 1:22"],
  ["enemies, enemy, love your enemies, kaaway", "Matthew 5:44", "Luke 6:27", "Romans 12:21"],
  ["kindness, kind, kabaitan", "Ephesians 4:32", "Colossians 3:12", "Galatians 5:22"],
  ["pride, humility, humble, kababaang loob, mapagpakumbaba, pagpapakumbaba", "Philippians 2:3", "1 Peter 5:5", "Micah 6:8"],
  ["freedom, kalayaan", "Galatians 5:1", "John 8:36", "2 Corinthians 3:17"],
  ["transformation", "Romans 12:2", "2 Corinthians 5:17", "2 Corinthians 3:18"],
  ["victory, more than conquerors, more than a conqueror", "Romans 8:37", "1 Corinthians 15:57", "1 John 5:4"],
  ["blessing, blessings, blessed, pagpapala", "Numbers 6:24", "Ephesians 1:3", "James 1:17"],
  ["protection, safety, safe travel, safe travels, bagyo, typhoon, baha, lindol", "Psalm 46:1", "Psalm 121:7", "Isaiah 43:2"],
  ["healing, heal, heal me, sick, sickness, sakit, may sakit, kagalingan, pagpapagaling, gumaling, cancer, chemo, dialysis, stroke, dengue, covid, recovery, lagnat, hospital, ospital, surgery, operation, operasyon", "Jeremiah 17:14", "Psalm 41:3", "James 5:14", "Isaiah 41:10"],

  // Family, friends and somebody special
  ["fathers day, araw ng mga ama, araw ng mga tatay, father, dad, daddy, papa, tatay", "Psalm 103:13", "Exodus 20:12", "Proverbs 23:24"],
  ["mothers day, araw ng mga ina, araw ng mga nanay, mother, mom, mommy, mama, nanay", "Proverbs 31:28", "Exodus 20:12", "Isaiah 66:13"],
  ["family, parents, pamilya, magulang, honor your parents, obey your parents", "Ephesians 6:1", "Exodus 20:12", "Joshua 24:15", "Proverbs 1:8"],
  ["siblings, kapatid, mga kapatid, sister, brother, unity, pagkakaisa", "Psalm 133:1", "Proverbs 17:17", "1 John 4:7"],
  ["pregnant, pregnancy, teen pregnancy, teenage pregnancy, unplanned pregnancy, buntis, baby, new baby, newborn, newborn baby, baby boy, baby girl", "Psalm 139:13", "Psalm 127:3", "Jeremiah 1:5", "Isaiah 41:10"],
  ["children, child, kids, son, sons, daughter, daughters, baby dedication, bata, mga bata, anak", "Matthew 19:14", "Psalm 127:3", "Proverbs 22:6"],
  ["friend, friends, friendship, best friend, best friends, bestfriend, kaibigan, pagkakaibigan", "Proverbs 17:17", "Proverbs 27:17", "John 15:13", "Ecclesiastes 4:9"],
  ["barkada, bad influence, bad friends, peer pressure", "Proverbs 13:20", "1 Corinthians 15:33", "Romans 12:2", "Proverbs 27:17"],
  ["women, woman, girls, womens day, babae, kababaihan", "Proverbs 31:25", "Proverbs 31:30", "Luke 1:45", "1 Samuel 16:7"],
  ["men, man, boys, manhood, lalaki, kalalakihan", "1 Corinthians 16:13", "Micah 6:8", "Psalm 119:9", "Joshua 1:9"],
  ["beauty, beautiful, maganda", "1 Samuel 16:7", "Proverbs 31:30", "1 Peter 3:4", "Psalm 139:14"],
  ["widow, widows, orphan, orphans, ulila", "Psalm 68:5", "Psalm 146:9", "James 1:27"],
  ["ofw, abroad, overseas, seaman, seafarer, far from home, homesick, long distance relationship, ldr", "Psalm 139:9", "Psalm 139:10", "Genesis 31:49", "Psalm 121:8"],
  ["single, singleness, single and waiting, walang asawa, walang jowa", "Psalm 84:11", "Psalm 37:4", "Philippians 4:11"],
  ["dating, in love, inlove, is he the one, is she the one, true love waits, courtship, relationship, relationships, boyfriend, girlfriend, jowa, magjowa, pagjojowa, crush, ligaw, love life", "1 Corinthians 13:4", "Proverbs 4:23", "2 Corinthians 6:14", "1 Timothy 5:2"],
  ["break up, breakup, nag break, moving on, move on, mag move on, heartbreak, heartbroken, broken hearted", "Psalm 34:18", "Psalm 147:3", "Isaiah 43:19"],
  ["marriage, wedding, kasal, husband, wife, asawa, anniversary", "Genesis 2:24", "Ephesians 5:25", "1 Corinthians 13:4"],
  ["house blessing, new house, bagong bahay", "Joshua 24:15", "Psalm 127:1", "Numbers 6:24"],
  ["divorce, separated, separation, broken family, hiwalay", "Psalm 34:18", "Psalm 68:5", "Matthew 19:6"],
  ["youth, young people, kabataan", "1 Timothy 4:12", "Ecclesiastes 12:1", "Psalm 119:9"],

  // School, work and money
  ["exam, exams, entrance exam, finals, midterms, interview, school, student, students, estudyante, board exam, thesis, studies, studying, pag aaral, bagong school", "James 1:5", "Philippians 4:6", "Colossians 3:23", "Joshua 1:9"],
  ["work, job, new job, trabaho, career", "Colossians 3:23", "Proverbs 16:3", "1 Corinthians 15:58"],
  ["success, tagumpay", "Joshua 1:8", "Proverbs 16:3", "Psalm 1:3"],
  ["lazy, laziness, tamad, katamaran, procrastination", "Colossians 3:23", "Proverbs 13:4", "Ephesians 5:16"],
  ["sports, basketball, volleyball", "1 Corinthians 9:24", "1 Timothy 4:8", "Philippians 4:13"],
  ["money, pera, gambling, sugal", "Matthew 6:24", "1 Timothy 6:10", "Hebrews 13:5"],
  ["provision, god will provide, jireh, financial problem, financial problems, walang pera, walang trabaho, no job, no money, jobless, utang, debt", "Philippians 4:19", "Matthew 6:33", "Matthew 6:26"],

  ["teacher, teachers, teachers day, guro", "Daniel 12:3", "Galatians 6:9", "Proverbs 9:9", "Colossians 3:23"],
  ["election, elections, politics, government, president, our country, philippines, pilipinas", "1 Timothy 2:1", "1 Timothy 2:2", "2 Chronicles 7:14", "Micah 6:8"],
  ["war, wars, gaza", "Psalm 46:9", "Isaiah 2:4", "Matthew 5:9"],

  // At church
  ["fellowship, church, simbahan, lifeline, small group", "Hebrews 10:25", "Acts 2:42", "Matthew 18:20"],
  ["worship, praise, pagsamba, pagpupuri, music", "John 4:24", "Romans 12:1", "Psalm 95:1"],
  ["giving, offering, tithe, tithes, tithing, ikapu", "2 Corinthians 9:7", "Malachi 3:10", "Luke 6:38"],
  ["serving, serving god, serve god, ministry, volunteer, paglilingkod, maglingkod sa diyos", "1 Peter 4:10", "Mark 10:45", "Galatians 5:13", "Colossians 3:23"],
  ["leadership, leader, leaders", "Matthew 20:26", "1 Timothy 4:12", "1 Peter 5:3"],
  ["discipleship, discipling, discipler, making disciples, how to disciple someone", "Matthew 28:19", "2 Timothy 2:2", "Luke 9:23"],
  ["revival", "2 Chronicles 7:14", "Psalm 85:6"],
  ["spiritual gifts, spiritual gift, talent, talents", "1 Peter 4:10", "Romans 12:6", "1 Corinthians 12:4"],
  ["accountability", "James 5:16", "Proverbs 27:17", "Galatians 6:2"],
  ["evangelism, sharing the gospel, share the gospel, share my faith, missions, great commission", "Mark 16:15", "Matthew 28:19", "Romans 10:14", "Acts 1:8"],
  ["baptism, baptized, bautismo, binyag, magpabautismo", "Matthew 28:19", "Acts 2:38", "Romans 6:4"],
  ["communion, holy communion, lords supper, the lords supper, last supper, banal na hapunan, huling hapunan", "1 Corinthians 11:24", "1 Corinthians 11:26", "Luke 22:19"],

  // Through the year
  ["bible verse, bible verses", "John 3:16", "Psalm 23:1", "Jeremiah 29:11", "Philippians 4:13"],
  ["new year, new years, new years eve, media noche, bagong taon, new beginning, new beginnings, second chance, second chances", "Isaiah 43:19", "Lamentations 3:23", "2 Corinthians 5:17", "Philippians 3:13"],
  ["holy week, semana santa, good friday, mahal na araw, biyernes santo, jesus died for me, namatay si jesus, bakit namatay si jesus, why did jesus die", "Romans 5:8", "Isaiah 53:5", "Galatians 2:20", "John 19:30"],
  ["cross, the cross, krus", "1 Corinthians 1:18", "Galatians 6:14", "1 Peter 2:24", "Luke 9:23"],
  ["easter, easter sunday, resurrection, resurrection sunday, muling pagkabuhay, pasko ng pagkabuhay, linggo ng pagkabuhay", "Luke 24:6", "1 Corinthians 15:20", "John 11:25"],
  ["christmas, christmas eve, noche buena, misa de gallo, pasko, araw ng pasko, simbang gabi, birth of jesus, where was jesus born, kapanganakan ni jesus, ipinanganak si jesus", "Luke 2:11", "Isaiah 9:6", "Matthew 1:23", "John 1:14"],
  ["birthday, debut, kaarawan", "Numbers 6:24", "Psalm 139:14", "Psalm 90:12", "Psalm 118:24"],
  ["graduation, graduate", "Jeremiah 29:11", "Joshua 1:9", "Proverbs 3:6"],

  // What people struggle with
  ["temptation, temptations, tempted, tukso", "1 Corinthians 10:13", "Matthew 26:41", "James 4:7"],
  ["abortion, abort, nagpalaglag, magpalaglag", "Psalm 34:18", "1 John 1:9", "Romans 8:1", "Isaiah 41:10"],
  ["bullying, bullied, bullies, bully, abuse, abused, rape, raped, molested, incest", "Psalm 34:18", "Psalm 22:24", "Psalm 147:3", "Isaiah 41:10"],
  ["honesty, lying, cheating, stealing, sinungaling, pagsisinungaling", "Ephesians 4:25", "Colossians 3:9", "Luke 16:10", "Ephesians 4:28"],
  ["cursing, swearing, bad words, magmura, pagmumura", "Ephesians 4:29", "James 3:10", "Psalm 19:14"],
  ["gossip, tsismis, chismis, marites", "Ephesians 4:29", "Proverbs 16:28"],
  ["drinking, alcohol, inuman, inom, alak, smoking, vape, vaping, yosi", "1 Corinthians 6:19", "1 Corinthians 10:31", "Ephesians 5:18"],
  ["addiction, bisyo, vices, drugs, drug addict, adik", "1 Corinthians 10:13", "1 Corinthians 6:12", "John 8:36"],
  ["porn, pornography, lust, sex, sexting, premarital sex, masturbation", "1 Corinthians 6:18", "Psalm 119:9", "Matthew 5:28", "1 Corinthians 10:13"],
  ["purity", "Psalm 119:9", "Matthew 5:8", "1 Timothy 4:12"],
  ["social media, facebook, tiktok, online games", "Philippians 4:8", "Ephesians 5:16", "1 Corinthians 10:31"],
  ["horoscope, zodiac, tarot, hula, pamahiin", "Psalm 31:15", "Proverbs 3:5", "James 1:5"],

  // Stories and passages that have a name of their own
  ["ten commandments, 10 commandments, sampung utos", "Exodus 20:2", "Exodus 20:3", "Exodus 20:12"],
  ["greatest commandment, greatest commandments", "Matthew 22:37", "Matthew 22:39"],
  ["lords prayer, our father, our father who art in heaven, ama namin", "Matthew 6:9", "Matthew 6:10", "Luke 11:2"],
  ["beatitudes, sermon on the mount, mapalad ang mga dukha", "Matthew 5:3", "Matthew 5:9", "Matthew 5:16"],
  ["golden rule", "Matthew 7:12", "Luke 6:31"],
  ["prodigal son, lost son, alibughang anak", "Luke 15:11", "Luke 15:20", "Luke 15:24"],
  ["lost sheep, the lost sheep", "Luke 15:4", "Luke 15:6"],
  ["good samaritan, mabuting samaritano", "Luke 10:33", "Luke 10:36", "Luke 10:37"],
  ["proverbs 31 woman, virtuous woman", "Proverbs 31:10", "Proverbs 31:26", "Proverbs 31:30"],
  ["noahs ark, arko ni noe", "Genesis 6:14", "Genesis 7:7", "Genesis 9:13"],
  ["tower of babel, tore ng babel", "Genesis 11:4", "Genesis 11:9"],
  ["david and goliath, david at goliath", "1 Samuel 17:45", "1 Samuel 17:47", "1 Samuel 17:50"],
  ["red sea, parting of the red sea", "Exodus 14:16", "Exodus 14:21", "Exodus 14:22"],
  ["jesus calms the storm", "Mark 4:39", "Mark 4:40"],
  ["feeding of the 5000, feeding of the five thousand, jesus feeds the five thousand", "John 6:9", "John 6:11", "Matthew 14:19"],
  ["woman at the well, samaritan woman", "John 4:10", "John 4:14"],
  ["wise men, three wise men, tatlong hari", "Matthew 2:1", "Matthew 2:2", "Matthew 2:11"],
]

const TESTS = "exam/exams/test/quiz/board/boards/bar/upcat/nmat/interview/subject/subjects/driving/audition"

/** Some things are told in a sentence: 'my mom died', 'wala na si papa', 'iniwan kami ni daddy'. In the language of lib/phrases.ts. */
const SOMEBODY = `${FAMILY}/grandmother/grandma/grandfather/grandpa/husband/wife/asawa/friend/bestfriend/classmate/kaibigan/baby/child/son/daughter/anak/dog/aso/cat/pusa`
const TOLD: [topic: string, phrases: string][] = [
  ["thankful", `passed/aced/nakapasa/pumasa .. ${TESTS}\nfound/got a? new? job/work\nnatanggap ako`],
  ["failure", `failed/failing/flunked/bumagsak/bagsak .. ${TESTS}\nbumagsak ako`],
  ["anger", "lost/losing/lose my? temper/patience/cool"],
  ["provision", "lost/losing my? job/work\nnawalan .. trabaho"],
  ["healing", "i am sick/ill $\nmay sakit ako/si\nnasa ospital/hospital\nin the? hospital/icu\nsana gumaling"],
  ["ofw", `${SOMEBODY} .. abroad/overseas/dubai/saudi/qatar/kuwait/hongkong/hong/taiwan/singapore/japan/korea/canada/italy/barko\n${SOMEBODY} .. ibang bansa\nabroad/dubai/saudi/hongkong/japan/canada .. si ${SOMEBODY}`],
  [
    "grief",
    `
      ${SOMEBODY} just/who/has/is/was/recently? died/dead/dying
      my/our/his/her/their .. ${SOMEBODY} just/who/has/is/recently? passed/gone away/on/$
      let my/our .. die
      lost/losing/loss of? my/our/his/her/their/a/someone? best/only/dear/beloved/loved? ${SOMEBODY}/one/ones
      death of my/our/a/the? best/only/dear/beloved/loved? ${SOMEBODY}/one
      namatay/pumanaw/namatayan .. si/ang/yung/ng .. ${SOMEBODY}
      patay/yumao/namatay/pumanaw si/ang/yung? ${SOMEBODY}
      wala na si/ang/yung ${SOMEBODY}
      wala na ako ${SOMEBODY}
    `,
  ],
  ["missing somebody", `miss ko .. si/ang/yung .. ${SOMEBODY}\nmiss my/our .. ${SOMEBODY}`],
  ["abortion", "abortion/abort/nagpalaglag/magpalaglag/pampalaglag/cytotec"],
  [
    "break up",
    `
      broke/break up with me/him/her
      cheated on me
      niloko .. ako
      can not move on
      miss him/her
    `,
  ],
  [
    "rejection",
    `
      ${SOMEBODY}/friends .. left me/us
      iniwan .. ako/kami
      nobody loves/wants/likes me
      no one loves/wants/likes me
      husband/wife/asawa .. girlfriend/boyfriend/jowa/kabit/mistress/affair/cheating/cheated
      jowa/kabit .. asawa
      nambababae/nanlalalaki
      hindi ako .. mahal
      wala .. nagmamahal .. akin
    `,
  ],
]

const byWords = new Map<string, string[]>()
for (const [asked, ...refs] of TOPICS) for (const words of asked.split(", ")) byWords.set(words, refs)
// 'Does God really love me' is 'god love', like the one that's here. One word by itself is too little to go by.
for (const [words, refs] of [...byWords]) {
  const [only] = itself(words)
  if (only.includes(" ") && !byWords.has(only)) byWords.set(only, refs)
}
let told: { refs: string[]; phrases: Phrases }[] | undefined

const IN_THE_BIBLE = new Set([...PEOPLE, "firstborn", "king"])
// Whoever says "Jesus, my mom died" means their own. And a job is mostly work.
for (const name of ["jesus", "christ", "hesus", "job"].map(single)) IN_THE_BIBLE.delete(name)

/** This many words of a verse aren't there by chance. */
const A_VERSE = 4

/** A few verses about it, when it's something that many look for. `isVerse` is for words that are in the Bible just like that: 'when I am afraid'. */
export function aboutTopic(typed: string, isVerse = false): Ref[] {
  const words = plain(typed)
  // 'Son died' stands in 1 Kings 3, and nobody who types it looks for that.
  // Nor is it about somebody of theirs when it has a name from the Bible in it: 'jairus daughter died'.
  const inIt = (names: Set<string>) => plainly(typed).some((word) => names.has(word))
  const isTold = () => ((isVerse && words.split(" ").length >= A_VERSE) || inIt(IN_THE_BIBLE) ? undefined : inASentence(typed))
  const found = byWords.get(words) ?? isTold() ?? (isVerse ? undefined : (itself(words).map((only) => byWords.get(only)).find(Boolean) ?? eachOf(words)))
  return (found ?? []).map((ref) => parseRef(ref)!)
}

/** Whoever is hurt wants comfort first: 'church hurt', 'school bullying', 'my baby is sick'. */
const HURTS = new Set(["grief", "abortion", "bullying", "rejection", "depression", "mental health", "sad", "healing", "break up", "divorce"].map((words) => byWords.get(words)!))

/** 'Sad and lonely', 'prayer and fasting': each is something that many look for. */
function eachOf(words: string): string[] | undefined {
  const each = itself(words)[0].split(" ").map((word) => byWords.get(word))
  return each.every(Boolean) ? (each.find((refs) => HURTS.has(refs!)) ?? each[0]) : undefined
}

function inASentence(typed: string): string[] | undefined {
  told ??= TOLD.map(([topic, phrases]) => ({ refs: byWords.get(topic)!, phrases: readPhrases(phrases) }))
  const words = plainly(typed)
  return told.find(({ phrases }) => phrases.isIn(words))?.refs
}

/** Every word of theirs, for when one of them has a slip in it: 'depresion'. */
export const TOPIC_WORDS = new Set([...byWords.keys()].flatMap((words) => words.split(" ")))

/** Words that are right, though this Bible doesn't have them. The nearest one in it says something else: heresy isn't 'hereby'. */
const RIGHT = new Set(
  ("heresy providence adonai gender revilers reviler gay cult cults rosary novena novenas saint denomination vocation cremation movie movies " +
    "scam scammer scammed reverend ghosts tattoos texting losing winning halloween concert gaming gamers cosplay spotify twitter bashers bashing trending filter influencer therapy counseling " +
    "diabetes stepdad stepmom besties frenemy professor grades allowance enrolment enrollment recitation research employer employee overtime startup savings lottery insurance commute tricycle surgeon " +
    "terrorism terrorist dictator communism election elections pronouns overseas reunion engaged atheist atheism jehovah pentecostal astrology skincare fitness vegetarian")
    .split(" "),
)
export const isRight = (word: string) => RIGHT.has(word) || TOPIC_WORDS.has(word)

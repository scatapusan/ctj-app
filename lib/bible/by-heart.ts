import { parseRef, type Ref } from "@/lib/bible/refs"

/**
 * Verses people here know by heart in other words than our Bible's: in Tagalog,
 * or in another English one. Only a few words of each, as somebody might type
 * them, to find the verse by. They're never shown, so they don't have to be
 * exact, and no one Bible is meant.
 */
export const BY_HEART: [ref: string, ...asTyped: string[]][] = [
  ["Genesis 1:1", "nang pasimula ay nilikha ng Diyos ang langit at ang lupa"],
  ["Exodus 14:14", "ipaglalaban kayo ng Panginoon"],
  ["Exodus 20:12", "igalang mo ang iyong ama at ang iyong ina"],
  ["Exodus 20:13", "you shall not kill", "thou shalt not kill", "huwag kang papatay", "huwag kang pumatay"],
  ["Numbers 6:24", "pagpalain ka nawa ng Panginoon at ingatan ka"],
  ["Joshua 1:9", "magpakatatag ka at lakasan mo ang iyong loob huwag kang matakot", "magpakalakas ka at magpakatapang na mabuti huwag kang matakot", "magpakatatag ka at magpakatapang"],
  ["Joshua 24:15", "ako at ang aking sambahayan ay maglilingkod sa Panginoon"],
  ["1 Samuel 16:7", "ang tao ay tumitingin sa panlabas na anyo ngunit ang Panginoon ay tumitingin sa puso"],
  ["2 Chronicles 7:14", "kung ang aking bayan ay magpapakumbaba at mananalangin"],
  ["Nehemiah 8:10", "ang kagalakan sa Panginoon ang inyong kalakasan"],
  ["Job 1:21", "the Lord gives and the Lord takes away"],
  ["Psalm 1:1", "mapalad ang taong hindi lumalakad sa payo ng masama"],
  ["Psalm 19:1", "ang kalangitan ay nagpapahayag ng kaluwalhatian ng Diyos"],
  ["Psalm 23:1", "ang Panginoon ang aking pastol hindi ako magkukulang", "si Yahweh ang aking pastol", "ang Panginoon ay aking pastor hindi ako mangangailangan"],
  ["Psalm 23:4", "dumaan man ako sa libis ng lilim ng kamatayan wala akong katatakutan", "kahit ako'y dumaan sa madilim na libis ng kamatayan hindi ako matatakot sa anumang kasamaan"],
  ["Psalm 27:1", "ang Panginoon ang aking liwanag at kaligtasan sino ang aking katatakutan"],
  ["Psalm 34:8", "tikman ninyo at tingnan ang Panginoon ay mabuti"],
  ["Psalm 34:18", "malapit ang Panginoon sa mga may wasak na puso", "malapit ang Panginoon sa mga may pusong wasak"],
  ["Psalm 37:4", "sa Panginoon mo hanapin ang kaligayahan at ang pangarap mo ay iyong makakamtan", "ibibigay niya ang nasa ng iyong puso"],
  ["Psalm 37:5", "ihabilin mo ang iyong lakad sa Panginoon", "ang iyong sarili ay sa Panginoon mo italaga"],
  ["Psalm 46:1", "ang Diyos ang ating kanlungan at kalakasan saklolo sa kabagabagan"],
  ["Psalm 46:10", "tumigil kayo at kilalanin na ako ang Diyos", "manahimik kayo at kilalanin ninyo na ako ang Diyos"],
  ["Psalm 51:10", "likhaan mo ako ng isang malinis na puso o Diyos", "isang pusong tapat sa akin likhain"],
  ["Psalm 55:22", "ilagak mo sa Panginoon ang iyong pasanin at aalalayan ka niya", "ilagak kay Yahweh ang iyong suliranin"],
  ["Psalm 56:3", "kapag ako ay natatakot sa iyo ako magtitiwala"],
  ["Psalm 103:1", "purihin ang Panginoon kaluluwa ko"],
  ["Psalm 107:1", "magpasalamat kayo sa Panginoon sapagkat siya ay mabuti ang kanyang pag-ibig ay walang hanggan"],
  ["Psalm 118:6", "ang Panginoon ay kasama ko hindi ako matatakot"],
  ["Psalm 118:17", "hindi ako mamamatay kundi mabubuhay"],
  ["Psalm 118:24", "ito ang araw na ginawa ng Panginoon tayo ay magalak at matuwa"],
  ["Psalm 119:9", "how can a young person stay on the path of purity", "paano mapapanatiling malinis ng kabataan ang kanyang buhay"],
  ["Psalm 119:105", "ang salita mo ay ilawan sa aking mga paa at liwanag sa aking landas", "ang salita mo ay tanglaw sa aking landas", "ang salita mo ay ilaw sa aking landas"],
  ["Psalm 121:1", "titingin ako sa mga bundok saan manggagaling ang aking tulong", "sa mga burol ako ay napatingin ang tulong sa akin saan manggagaling"],
  ["Psalm 121:2", "ang aking tulong ay mula sa Panginoon na gumawa ng langit at lupa"],
  ["Psalm 127:1", "malibang ang Panginoon ang magtayo ng bahay walang kabuluhan ang nagtatayo"],
  ["Psalm 133:1", "kay ganda at kay buti na ang magkakapatid ay magkakasama sa pagkakaisa"],
  ["Psalm 139:14", "kahanga-hanga at kataka-taka ang pagkakalikha sa akin"],
  ["Proverbs 1:7", "ang pagkatakot sa Panginoon ay pasimula ng kaalaman"],
  ["Proverbs 3:5", "magtiwala ka sa Panginoon nang buong puso mo at huwag kang manalig sa sarili mong kaunawaan", "kay Yahweh ka magtiwala buong puso at lubusan", "magtiwala ka kay Yahweh nang buong puso"],
  ["Proverbs 3:6", "kilalanin mo siya sa lahat ng iyong mga lakad at itutuwid niya ang iyong mga landas", "sa lahat ng iyong gagawin siya ay iyong alalahanin"],
  ["Proverbs 4:23", "ingatan mo ang iyong puso higit sa lahat", "ang puso mo ay ingatang mabuti at alagaan"],
  ["Proverbs 9:10", "ang pagkatakot sa Panginoon ay pasimula ng karunungan"],
  ["Proverbs 16:3", "commit to the Lord whatever you do and he will establish your plans", "ipagkatiwala mo sa Panginoon ang iyong mga gawain at magtatagumpay ang iyong mga balak"],
  ["Proverbs 22:6", "turuan mo ang bata sa daan na dapat niyang lakaran", "ituro sa bata ang daang dapat lakaran"],
  ["Proverbs 27:17", "bakal ang nagpapatalas sa bakal"],
  ["Ecclesiastes 1:2", "vanity of vanities all is vanity"],
  ["Ecclesiastes 3:1", "may panahon para sa lahat ng bagay", "may takdang panahon ang lahat", "sa bawat bagay ay may kapanahunan"],
  ["Ecclesiastes 12:1", "alalahanin mo ang lumikha sa iyo sa panahon ng iyong kabataan"],
  ["Isaiah 9:6", "ipinanganak ang isang sanggol sa atin ibinigay ang isang anak na lalaki"],
  ["Isaiah 40:31", "ang umaasa sa Panginoon ay magpapanibagong lakas lilipad silang tulad ng mga agila"],
  ["Isaiah 41:10", "huwag kang matakot sapagkat ako ay sumasaiyo huwag kang mabalisa ako ang iyong Diyos", "huwag kang matakot kasama mo ako"],
  ["Isaiah 53:5", "sa pamamagitan ng kanyang mga sugat ay gumaling tayo", "sa kanyang mga latay ay nagsigaling tayo"],
  ["Jeremiah 29:11", "alam ko ang mga plano ko para sa inyo mga planong para sa inyong ikabubuti kinabukasang puno ng pag-asa", "ako ang nakakaalam ng mga panukala ko para sa inyo"],
  ["Jeremiah 33:3", "tumawag ka sa akin at ako ay sasagot sa iyo"],
  ["Lamentations 3:23", "laging sariwa bawat umaga dakila ang iyong katapatan"],
  ["Micah 6:8", "gumawa ng makatarungan mahalin ang kaawaan at lumakad nang may kababaang-loob kasama ng iyong Diyos"],
  ["Matthew 4:19", "sumunod kayo sa akin at gagawin ko kayong mga mangingisda ng tao"],
  ["Matthew 5:3", "mapalad ang mga dukha sa espiritu", "mapalad ang mga aba sa espiritu", "mapalad ang mga taong walang inaasahan kundi ang Diyos"],
  ["Matthew 5:4", "mapalad ang mga nagdadalamhati sapagkat aaliwin sila ng Diyos", "mapalad ang mga nahahapis"],
  ["Matthew 5:5", "mapalad ang mga mapagpakumbaba sapagkat mamanahin nila ang daigdig", "mapalad ang maaamo"],
  ["Matthew 5:6", "mapalad ang nagugutom at nauuhaw sa katuwiran", "gutom at uhaw sa katuwiran"],
  ["Matthew 5:7", "mapalad ang mga mahabagin"],
  ["Matthew 5:8", "mapalad ang mga may malinis na puso sapagkat makikita nila ang Diyos"],
  ["Matthew 5:9", "mapalad ang mga gumagawa ng kapayapaan sapagkat tatawagin silang mga anak ng Diyos", "mapalad ang mga mapagpayapa"],
  ["Matthew 5:13", "kayo ang asin ng lupa"],
  ["Matthew 5:14", "kayo ang ilaw ng sanlibutan"],
  ["Matthew 5:16", "paliwanagin ninyo ang inyong ilaw sa harap ng mga tao"],
  ["Matthew 5:44", "ibigin ninyo ang inyong mga kaaway at idalangin ninyo ang mga umuusig sa inyo", "mahalin ninyo ang inyong mga kaaway"],
  ["Matthew 6:9", "ama namin na nasa langit sambahin ang pangalan mo", "ama naming sumasalangit ka sambahin ang ngalan mo"],
  ["Matthew 6:10", "mapasaamin ang kaharian mo sundin ang loob mo dito sa lupa para nang sa langit", "dumating nawa ang kaharian mo sundin nawa ang kalooban mo"],
  ["Matthew 6:11", "bigyan mo kami ngayon ng aming kakanin sa araw-araw"],
  ["Matthew 6:12", "patawarin mo kami sa aming mga sala para nang pagpapatawad namin sa mga nagkakasala sa amin"],
  ["Matthew 6:13", "huwag mo kaming ipahintulot sa tukso at iadya mo kami sa lahat ng masama"],
  ["Matthew 6:33", "hanapin muna ninyo ang kaharian ng Diyos at ang kanyang katuwiran", "unahin ninyo ang kaharian ng Diyos", "unahin ninyo ang paghahari ng Diyos"],
  ["Matthew 6:34", "huwag ninyong ikabahala ang araw ng bukas", "huwag kayong mag-alala tungkol sa bukas", "huwag ninyong alalahanin ang bukas"],
  ["Matthew 7:1", "huwag kayong humatol upang hindi kayo hatulan", "huwag kang manghusga"],
  ["Matthew 7:7", "humingi kayo at kayo ay bibigyan humanap kayo at kayo ay makakatagpo kumatok kayo at kayo ay pagbubuksan"],
  ["Matthew 7:12", "gawin ninyo sa inyong kapwa ang nais ninyong gawin nila sa inyo", "huwag mong gawin sa iba ang ayaw mong gawin sa iyo"],
  ["Matthew 11:28", "lumapit kayo sa akin kayong lahat na napapagod at nabibigatan at kayo ay bibigyan ko ng kapahingahan", "kayong nahihirapan at nabibigatan sa inyong pasanin"],
  ["Matthew 16:24", "take up your cross and follow me", "pasanin ang kanyang krus at sumunod sa akin"],
  ["Matthew 18:20", "kung saan may dalawa o tatlong nagkakatipon sa aking pangalan naroon ako sa gitna nila"],
  ["Matthew 19:14", "hayaan ninyong lumapit sa akin ang mga bata"],
  ["Matthew 19:26", "sa Diyos ang lahat ng bagay ay maaaring mangyari", "sa Diyos ay posible ang lahat ng bagay"],
  ["Matthew 22:37", "ibigin mo ang Panginoon mong Diyos nang buong puso buong kaluluwa at buong pag-iisip"],
  ["Matthew 22:39", "ibigin mo ang iyong kapwa gaya ng iyong sarili", "mahalin mo ang iyong kapwa tulad ng iyong sarili"],
  ["Matthew 26:52", "those who live by the sword die by the sword"],
  ["Matthew 27:46", "Diyos ko Diyos ko bakit mo ako pinabayaan"],
  ["Matthew 28:19", "humayo kayo at gawin ninyong alagad ang lahat ng mga bansa bautismuhan ninyo sila", "gawin ninyong alagad ko ang mga tao sa lahat ng bansa"],
  ["Matthew 28:20", "ako ay laging kasama ninyo hanggang sa katapusan ng panahon"],
  ["Mark 16:15", "humayo kayo sa buong mundo at ipangaral ang mabuting balita sa lahat", "ipangaral ninyo ang magandang balita sa lahat ng tao"],
  ["Luke 1:37", "nothing is impossible with God", "for with God nothing shall be impossible", "walang imposible sa Diyos"],
  ["Luke 6:38", "magbigay kayo at kayo ay bibigyan"],
  ["Luke 9:23", "itakwil ang kanyang sarili pasanin ang kanyang krus araw-araw at sumunod sa akin"],
  ["Luke 23:34", "Ama patawarin mo sila hindi nila alam ang kanilang ginagawa"],
  ["John 1:1", "nang pasimula ay naroon na ang Salita ang Salita ay kasama ng Diyos at ang Salita ay Diyos"],
  ["John 1:12", "ang lahat ng tumanggap sa kanya ay binigyan niya ng karapatang maging mga anak ng Diyos"],
  ["John 3:16", "gayon na lamang ang pag-ibig ng Diyos sa sangkatauhan kaya ibinigay niya ang kanyang kaisa-isang Anak", "sapagkat gayon na lamang ang pagmamahal ng Diyos sa mundo sa sanlibutan ibinigay niya ang kanyang bugtong na Anak buhay na walang hanggan"],
  ["John 3:30", "he must increase but I must decrease", "siya ang dapat maging dakila at ako naman ay mababa"],
  ["John 6:35", "ako ang tinapay ng buhay ang lumalapit sa akin ay hindi magugutom"],
  ["John 8:12", "ako ang ilaw ng sanlibutan ang sumusunod sa akin ay hindi lalakad sa kadiliman"],
  ["John 8:32", "ang katotohanan ang magpapalaya sa inyo", "makikilala ninyo ang katotohanan at ang katotohanan ay magpapalaya sa inyo"],
  ["John 10:10", "naparito ako upang sila ay magkaroon ng buhay na masagana at ganap"],
  ["John 10:11", "ako ang mabuting pastol ibinibigay ang buhay para sa mga tupa"],
  ["John 11:25", "ako ang muling pagkabuhay at ang buhay ang nananampalataya sa akin ay mabubuhay"],
  ["John 11:35", "umiyak si Jesus", "tumangis si Jesus"],
  ["John 13:34", "mag-ibigan kayo kung paanong inibig ko kayo", "magmahalan kayo sa isa't isa"],
  ["John 14:1", "huwag mabagabag ang inyong puso manalig kayo sa Diyos"],
  ["John 14:6", "ako ang daan ang katotohanan at ang buhay walang makakapunta sa Ama kundi sa pamamagitan ko"],
  ["John 14:27", "kapayapaan ang iniiwan ko sa inyo ang aking kapayapaan ang ibinibigay ko sa inyo"],
  ["John 15:5", "ako ang puno ng ubas at kayo ang mga sanga wala kayong magagawa kung hiwalay sa akin"],
  ["John 15:13", "walang pag-ibig na hihigit pa sa pag-aalay ng buhay para sa kanyang mga kaibigan"],
  ["John 16:33", "lakasan ninyo ang inyong loob dinaig ko na ang sanlibutan", "sa mundong ito ay daranas kayo ng kapighatian"],
  ["Acts 1:8", "tatanggap kayo ng kapangyarihan pagbaba sa inyo ng Espiritu Santo at kayo ay magiging mga saksi ko"],
  ["Acts 16:31", "manampalataya ka sa Panginoong Jesus at maliligtas ka ikaw at ang iyong sambahayan"],
  ["Romans 1:16", "hindi ko ikinahihiya ang ebanghelyo", "hindi ko ikinahihiya ang magandang balita"],
  ["Romans 3:23", "sapagkat ang lahat ay nagkasala at hindi nakaabot sa kaluwalhatian ng Diyos"],
  ["Romans 5:8", "noong tayo ay makasalanan pa namatay si Cristo para sa atin", "namatay si Jesus para sa atin"],
  ["Romans 6:23", "ang kabayaran ng kasalanan ay kamatayan ngunit ang kaloob ng Diyos ay buhay na walang hanggan"],
  ["Romans 8:28", "sa lahat ng bagay ang Diyos ay gumagawa para sa ikabubuti ng mga umiibig sa kanya", "sa lahat ng bagay gumagawa ang Diyos sa ikabubuti"],
  ["Romans 8:31", "kung ang Diyos ay kakampi natin sino ang laban sa atin", "kung ang Diyos ay para sa atin sino ang makakalaban", "kung ang Diyos ay panig sa atin sinong laban sa atin"],
  ["Romans 8:39", "walang makapaghihiwalay sa atin sa pag-ibig ng Diyos", "nothing can separate us from the love of God"],
  ["Romans 10:9", "kung ipapahayag ng iyong bibig na si Jesus ay Panginoon at mananampalataya ka sa iyong puso maliligtas ka"],
  ["Romans 10:17", "ang pananampalataya ay bunga ng pakikinig"],
  ["Romans 12:1", "ialay ninyo ang inyong sarili bilang handog na buhay banal at kalugud-lugod sa Diyos"],
  ["Romans 12:2", "huwag kayong umayon sa takbo ng mundong ito magbago kayo sa pagbabago ng inyong isip", "huwag kayong makiayon sa sanlibutang ito"],
  ["1 Corinthians 6:19", "ang inyong katawan ay templo ng Espiritu Santo"],
  ["1 Corinthians 10:13", "hindi niya ipapahintulot na kayo ay tuksuhin nang higit sa inyong makakaya"],
  ["1 Corinthians 13:4", "ang pag-ibig ay matiyaga at mabait hindi maiinggitin hindi mayabang", "ang pag-ibig ay mapagpahinuhod at magandang-loob"],
  ["1 Corinthians 13:13", "ang pananampalataya pag-asa at pag-ibig ngunit ang pinakadakila sa mga ito ay ang pag-ibig"],
  ["1 Corinthians 15:3", "namatay siya para sa ating mga kasalanan"],
  ["1 Corinthians 15:31", "I die daily"],
  ["2 Corinthians 5:7", "namumuhay kami sa pananampalataya at hindi sa nakikita"],
  ["2 Corinthians 5:17", "kung ang sinuman ay na kay Cristo siya ay bagong nilalang ang mga dating bagay ay lumipas na"],
  ["2 Corinthians 12:9", "ang aking biyaya ay sapat na sa iyo ang aking kapangyarihan ay nagiging ganap sa kahinaan"],
  ["Galatians 2:20", "ako ay napakong kasama ni Cristo hindi na ako ang nabubuhay kundi si Cristo ang nabubuhay sa akin"],
  ["Galatians 5:22", "ang bunga ng Espiritu ay pag-ibig kagalakan kapayapaan pagtitiyaga kabaitan kabutihan katapatan"],
  ["Galatians 6:7", "you reap what you sow", "a man reaps what he sows", "kung ano ang itinanim ay siya ring aanihin"],
  ["Galatians 6:9", "huwag tayong magsawa sa paggawa ng mabuti"],
  ["Ephesians 2:8", "sa biyaya kayo ay naligtas sa pamamagitan ng pananampalataya ito ay kaloob ng Diyos"],
  ["Ephesians 2:10", "tayo ay nilikha ng Diyos sa pamamagitan ni Cristo Jesus upang gumawa ng mabuti"],
  ["Ephesians 3:20", "makakagawa ng higit pa kaysa sa lahat ng maaari nating hilingin at isipin"],
  ["Ephesians 4:32", "maging mabait at maawain kayo sa isa't isa at magpatawad gaya ng pagpapatawad ng Diyos"],
  ["Ephesians 5:18", "do not be drunk with wine"],
  ["Ephesians 6:1", "mga anak sundin ninyo ang inyong mga magulang"],
  ["Ephesians 6:11", "isuot ninyo ang buong baluti ng Diyos", "isuot ang kasuotang pandigma na kaloob ng Diyos"],
  ["Philippians 1:6", "ang nagpasimula ng mabuting gawa sa inyo ay siyang tatapos nito"],
  ["Philippians 4:4", "magalak kayong lagi sa Panginoon"],
  ["Philippians 4:6", "don't worry about anything instead pray about everything", "huwag kayong mabalisa tungkol sa anumang bagay", "huwag kayong mag-alala sa anumang bagay"],
  ["Philippians 4:7", "ang kapayapaan ng Diyos na hindi kayang maunawaan ng tao ang mag-iingat sa inyong mga puso"],
  ["Philippians 4:8", "whatsoever things are true whatsoever things are honest"],
  ["Philippians 4:13", "lahat ng bagay ay magagawa ko dahil sa lakas na kaloob sa akin ni Cristo", "ang lahat ay aking magagawa sa pamamagitan niya na nagpapalakas sa akin", "kaya kong gawin ang lahat dahil kay Cristo"],
  ["Philippians 4:19", "ibibigay ng aking Diyos ang lahat ng inyong kailangan ayon sa kanyang kayamanan", "pupunan ng Diyos ang bawat kailangan ninyo"],
  ["Colossians 3:23", "anuman ang inyong ginagawa gawin ninyo nang buong puso na parang sa Panginoon"],
  ["1 Thessalonians 5:16", "magalak kayong lagi"],
  ["1 Thessalonians 5:17", "walang tigil kayong manalangin", "palagi kayong manalangin"],
  ["1 Thessalonians 5:18", "magpasalamat kayo sa lahat ng pangyayari", "ipagpasalamat ninyo ang lahat ng bagay"],
  ["1 Timothy 4:12", "don't let anyone look down on you because you are young", "huwag mong hayaang hamakin ka dahil sa iyong kabataan", "huwag mong hayaang maliitin ka dahil bata ka pa"],
  ["2 Timothy 1:7", "hindi espiritu ng takot o kaduwagan ang ibinigay sa atin ng Diyos kundi kapangyarihan pag-ibig at pagpipigil sa sarili"],
  ["2 Timothy 3:16", "ang lahat ng kasulatan ay kinasihan ng Diyos"],
  ["2 Timothy 4:7", "nakipaglaban ako ng mabuting pakikipaglaban natapos ko na ang takbuhin iningatan ko ang pananampalataya"],
  ["Hebrews 4:12", "ang salita ng Diyos ay buhay at mabisa mas matalas kaysa tabak na may dalawang talim"],
  ["Hebrews 10:25", "huwag nating kaligtaan ang pagdalo sa ating mga pagtitipon"],
  ["Hebrews 11:1", "ang pananampalataya ay katiyakan ng mga bagay na inaasahan at katunayan ng mga bagay na hindi nakikita"],
  ["Hebrews 13:5", "I will never leave you nor forsake you", "hindi kita iiwan ni pababayaan man", "hindi niya ako iiwan", "hindi niya tayo iiwan"],
  ["Hebrews 13:8", "si Jesu-Cristo ay siya pa rin kahapon ngayon at magpakailanman"],
  ["James 1:2", "count it all joy when you fall into various trials"],
  ["James 1:5", "kung nagkukulang ng karunungan ang sinuman sa inyo humingi siya sa Diyos"],
  ["James 1:22", "do not merely listen to the word do what it says", "maging tagatupad kayo ng salita at huwag tagapakinig lamang"],
  ["James 2:26", "ang pananampalatayang walang gawa ay patay"],
  ["James 4:7", "labanan ninyo ang diyablo at lalayo siya sa inyo"],
  ["James 4:8", "lumapit kayo sa Diyos at lalapit siya sa inyo"],
  ["1 Peter 5:7", "ipagkatiwala ninyo sa kanya ang lahat ng inyong alalahanin sapagkat siya ay nagmamalasakit sa inyo", "ilagak ninyo sa kanya ang inyong kabalisahan", "ipagkatiwala ninyo sa kanya ang inyong mga kabalisahan"],
  ["1 Peter 5:8", "ang diyablo ang inyong kaaway ay parang leong umuungal na naghahanap ng masisila"],
  ["1 John 1:9", "kung ipapahayag natin ang ating mga kasalanan siya ay tapat at patatawarin tayo"],
  ["1 John 4:4", "greater is he that is in you than he that is in the world", "mas dakila ang nasa inyo kaysa sa nasa sanlibutan"],
  ["1 John 4:8", "ang Diyos ay pag-ibig"],
  ["1 John 4:19", "umiibig tayo sapagkat siya ang unang umibig sa atin"],
  ["Revelation 3:20", "narito nakatayo ako sa pintuan at kumakatok"],
  ["Revelation 21:4", "papahirin niya ang bawat luha sa kanilang mga mata wala nang kamatayan"],
]

/** Words that are in every other sentence, and say little about which verse it is. */
const SMALL = new Set(
  ("ang ng nang sa mga na ay at o si ni kay ka ko mo ako ikaw siya niya kanya kanyang kaniya kaniyang tayo natin ating atin kami namin aming kayo ninyo inyo inyong iyong iyo aking akin sila nila kanilang " +
    "ito nito itong iyan iyon doon dito para kung kundi ngunit sapagkat dahil lamang lang din rin pa po ba man may walang wala hindi huwag kaya upang bawat lahat isang nasa hanggang " +
    "the a an of to and in is it for that you your he his him i my me we us our be are was with on as by at not do what this").split(" "),
)

/** These are in a dozen of them. 'Mahal ka ng Diyos' isn't Micah 6:8 because both words are somewhere in it. */
const COMMON = new Set("diyos panginoon jesus cristo pagibig mahal buhay puso kasama god lord love life heart".split(" "))

interface ByHeart {
  ref: Ref
  /** Each way it's known: all of it, and only its telling words, in order. */
  known: { all: string; telling: string[] }[]
}

/** 'pag-ibig' and 'pagibig' are the same, and so are Dios and Diyos, kapuwa and kapwa, ako'y and ako ay. */
const tidy = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/([aeiou])['’]y\b/g, "$1 ay")
    .replace(/([aeiou])['’]t\b/g, "$1 at")
    .replace(/\b(ako|siya|tayo|kami|kayo|sila|ito|mo|ko)y\b/g, "$1 ay")
    .replace(/\bsa ?['’]?yo\b/g, "sa iyo")
    .replace(/[\u0300-\u036f'’‘-]/g, "")
    .replace(/\bdios\b/g, "diyos")
    .replace(/\bkapuwa\b/g, "kapwa")
    .replace(/\bsanglibutan/g, "sanlibutan")
    .replace(/\bcristo|\bkristo/g, "cristo")
    .replace(/\bhesus|\bjesus/g, "jesus")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
const telling = (text: string) => tidy(text).split(" ").filter((word) => word && !SMALL.has(word))

let verses: ByHeart[] | undefined

/** How much of what they typed is in it: its words, and whether they follow each other. A little more when it's in there just like that, and more when that's all of it. */
function likeness(typed: string, words: string[], known: ByHeart["known"][number]): number {
  const has = (word: string) => known.telling.some((one) => one === word || (word.length > 4 && one.length > 4 && (one.startsWith(word) || word.startsWith(one))))
  const found = words.filter(has)
  const there = found.length
  const pairs = words.slice(1).filter((word, i) => known.telling.some((one, at) => one === words[i] && known.telling[at + 1] === word)).length
  const common = found.filter((word) => COMMON.has(word)).length
  if (pairs < words.length - 1 && common > 0 && (words.length === 2 || common === there)) return 0
  const justLikeThat = known.all === typed ? 0.2 : ` ${known.all} `.includes(` ${typed} `) ? 0.1 : 0
  // 'Pastol' finds the shepherds. But of 'ayaw nila sa akin' only 'ayaw' is in a verse, and it's another sentence.
  if (words.length === 1 && !justLikeThat && typed.split(" ").length > 2) return 0
  return (there + pairs) / (2 * words.length - 1) + justLikeThat
}

/** Which of them somebody may mean, the likeliest first. `sure` is when hardly anything else fits. */
export function byHeart(typed: string): { refs: Ref[]; sure: boolean } {
  const words = telling(typed)
  if (words.length === 0) return { refs: [], sure: false }
  verses ??= BY_HEART.map(([ref, ...asTyped]) => ({ ref: parseRef(ref)!, known: asTyped.map((one) => ({ all: tidy(one), telling: telling(one) })) }))
  const likely = verses
    .map(({ ref, known }) => ({ ref, like: Math.max(...known.map((one) => likeness(tidy(typed), words, one))) }))
    .filter(({ like }) => like >= ENOUGH)
    .sort((a, b) => b.like - a.like)
  // 'Ako ang daan' is in one of them just like that. Another one only has a road in it.
  const found = likely[0]?.like > 1 ? likely.filter(({ like }) => like > 1) : likely
  return { refs: found.map(({ ref }) => ref), sure: words.length > 1 && (found[0]?.like ?? 0) >= SURE }
}
const ENOUGH = 0.6
const SURE = 0.8

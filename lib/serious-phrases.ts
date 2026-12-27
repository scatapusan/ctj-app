/**
 * What people say when they want to hurt themselves, or when they're being hurt.
 *
 * One phrase a line, spelled the usual way (lib/plain-words.ts), in the language
 * of lib/phrases.ts. Small words like "na", "po" and "just" may always come in
 * between, and at a $ the sentence ends. FINE holds what people say all the time
 * and don't mean. When a phrase could be either, it goes on the first two:
 * showing the help once too often costs a tap.
 */

const FAMILY = "dad/daddy/papa/father/tatay/tay/mom/mommy/mama/mother/nanay/nay/stepdad/stepfather/stepmom/stepmother/parents/uncle/tito/aunt/auntie/tita/lolo/lola/kuya/ate/brother/sister/cousin/pinsan"
const PERSON = `he/she/they/someone/somebody/${FAMILY}/boyfriend/bf/girlfriend/gf/ex/husband/asawa/teacher/sir/coach/leader/pastor/neighbor/classmate/classmates/friend/friends/guy/man/boy/boys`
const OTHERS = "mom/mommy/mama/mother/nanay/sister/sisters/brother/brothers/siblings/kids/children"
/** Who it often is, in Tagalog after "ni" or "ng". */
const THEM = "bf/boyfriend/jowa/ex/tito/tiyo/tiyuhin/tiyo/lolo/kuya/stepfather/stepdad/amain/papa/tatay/daddy/teacher/titser/coach/pinsan/lalaki/kapitbahay/kaibigan/kaklase/pastor/leader"
const MANY = "7/8/9/10/11/12/13/14/15/16/17/18/19/20/21/22/23/24/25/28/30/35/40/50/60/80/100/ten/twelve/fifteen/twenty/thirty/forty/fifty"
const MINOR = "10/11/12/13/14/15/16/17"
const GROWN = "19/20/21/22/23/24/25/26/27/28/29/30/31/32/33/34/35/36/37/38/39/40/41/42/43/44/45/46/47/48/49/50"
const SELF = "~myself/himself/herself/themself/themselves/yourself"
const BODY = "katawan/likod/ulo/tiyan/puson/dibdib/lalamunan/ngipin/leeg/balikat/braso/kamay/tuhod/binti/paa"
const SCHOOL = "exam/exams/quiz/test/thesis/research/school/math/science/english/subject/subjects/project/projects/module/modules/assignment/assignments/homework/report/deadline/deadlines/requirements/acads/review/work/trabaho/traffic/init"

export const HURTING_THEMSELVES = `
  kms
  unalive/unaliving/unalived/sewerslide
  ~suicide/~suicidal/*suicide*
  kill/killing/killed/harm/harming/cut/cutting/hang/hanging/burning/starving/stab ${SELF}
  hurt/hurting myself/yourself
  burn/burned/starve/starved ${SELF}
  make/makes/making/made myself throw/puke/vomit
  want/wants/wanted/tried/tries/trying/going to? hurt/hurting himself/herself/themselves
  hurting himself/herself/themselves
  self harm/harming/harmed
  selfharm*
  slit/slitting/cut/cutting my wrist/wrists/arm/arms/skin/leg/legs/thigh/thighs
  started/been/keep/kept cutting
  relapsed .. cut/cutting/cuts
  cut/cutting/sh again
  end/ending/ended my/his/her/their own? life
  i almost did it
  relapse/relapsed/nagrelapse again/ako
  days/weeks/months/year/years clean
  end/ending it/this all
  take/taking/took my/his/her/their own life
  want/wanted/trying/tried/thinking/thought to/of/about take/taking my/his/her life
  want/wants/wanted/ready/deserve to die/disappear/vanish
  want/wants/wanted to be dead/gone
  wish/hope/pray i could/would/can/will/might? die/disappear/vanish
  wish i was/were/had dead/gone
  wish i was/were/had not/never .. born/alive/here
  wish i did/do/does not exist
  i should/could/will die/disappear
  rather be? die/dead
  better for me to die
  let me die
  how to/do .. die
  how to end it
  how to stop living/existing
  fastest/quickest/easiest/easy/best .. way/ways to die
  ways to die
  should/shouldnt not? be alive
  no will to live
  do/did/does not deserve to live/be
  took/swallowed .. pills
  painless/painlessly
  kill me
  wanting to die/disappear/vanish
  want 2 die
  feel/feeling/felt like dying
  want/wants to end it
  god/lord/jesus/please .. take my life
  take my life god/lord/jesus/please/now/$
  god/lord/jesus/please .. take me $
  no hope left
  sleeping pills
  better off dead/gone/without
  better if i .. dead/gone/die/died/disappear/disappeared/born/here
  do/did/does not want to live/exist/wake
  do/did/does not want to be here/alive/born
  no/not .. reason/point/purpose to/in/of/for live/living/life/exist/go/going/continue
  not see the? point anymore
  what is the? point of? living/life/anymore/everything/existing/going
  nothing matters
  sleep forever
  think/thinking/thought .. dying/death/ending/die
  end/ending everything
  not want to be in this world
  want to? be/go/join .. heaven
  wish god/lord/jesus/you would/will take me
  want/wants/wanted/need it/everything to stop
  i am done .. goodbye
  is my last day
  i am? going to jump
  i will jump
  do/does/did not want to go/carry/keep on/going
  not know if/how .. go on
  nothing .. to live for
  tired/sick of my/this/being? living/life/existing/alive/everything
  not worth living
  life .. not worth
  life is meaningless/pointless/useless
  regret being born
  why was i born
  i am a burden
  feel like a burden
  a burden to everyone/everybody/them/my
  i can not anymore
  can not live anymore/like
  can not go on anymore/like/living/without/$
  can not do/take it/this/everything/life anymore
  can not take this/the pain
  want the/this pain to stop/end
  end this/my/the pain/suffering
  give/giving/gave up on/in life/living/everything/myself
  want/wanted/ready to give up
  hate myself/living
  hate my life
  hate being alive
  i do/did/will/would not wake up
  never wake up
  worthless
  feel/feeling/felt hopeless/useless
  i am hopeless/useless
  *depres*
  ~overdose/overdosed
  drink/drank/drinking/take/took .. poison/bleach
  all/bottle/lot/many/${MANY} .. pills/tablets/capsules/biogesic/paracetamol/medicine/meds
  drink/drank/drinking pills
  i have pills $
  jump/jumping/jumped off/from/in .. bridge/building/roof/rooftop/window/train/overpass/footbridge
  goodbye forever/everyone/everybody/world
  my last/final goodbye/message/prayer/letter
  nobody loves/likes/wants/understands/needs me
  no one loves/likes/wants/understands/needs me
  nobody cares about? me/$
  no one cares about? me/$
  nobody would/will miss me
  no one would/will miss me
  nobody would/will care/notice if i
  no one would/will care/notice if i
  please take me home/now/already
  take me home/now/already lord/god/jesus
  lord/god/jesus take me home/now/already
  voices .. head/telling/tell
  anxiety/panic attack/attacks
  have/has not eaten .. days/week/yesterday
  i am pregnant
  pregnant .. scared/afraid/not/nobody

  *pakamatay*/~magpakamatay/~nagpakamatay
  gusto ko/niya? ~mamatay
  paano/pano/paraan .. ~mamatay
  mabuti/okay/ok .. ~mamatay
  wala .. dahilan .. mabuhay
  hirap/nakakapagod .. mabuhay
  tatapusin/wawakasan ko .. lahat
  ~mamatay ako
  sana ako ang? ~mamatay
  sana patay ako
  ayaw ko/niya? ~mabuhay
  ayaw ko mag exist
  gana ~mabuhay
  ayaw ko dito? sa? buhay/mundo/lahat
  ayaw ko $
  pagod pagod ako/kami? $
  pagod/napapagod/sawa/nagsasawa ako? sa buhay/mundo/lahat
  pagod ako mabuhay
  suko/susuko/sumuko ako? sa buhay/lahat
  suko/susuko/sumusuko ako
  gusto ko matapos $
  gusto ko sumuko
  wala kwenta/silbi/saysay/halaga ang? buhay/ako
  wala ako kwenta/silbi/saysay/halaga
  tapusin/tatapusin/wakasan/wawakasan/kitilin/kitlin .. buhay
  gusto/naiisip/naisip/iniisip/inisip ko tapusin/wakasan ang? lahat
  saktan/sinasaktan/sasaktan/sinaktan/nasasaktan ko? ang? ~sarili
  patayin/papatayin ko? ang? ~sarili
  *laslas*
  *bigti*
  tumalon/tatalon sa/mula .. tulay/building/bubong/rooftop/bintana
  uminom/iinom/inumin/inom .. lason/zonrox/bleach/muriatic
  uminom/iinom/inom .. marami/lahat .. gamot
  uminom/iinom/inom .. gamot .. marami/lahat
  gana sa buhay
  nawalan/nawawalan/wala ako? .. pag asa
  nawalan/nawawalan/wala ako? .. pagasa
  mawala ako
  gusto ko mawala/maglaho
  hindi/wag ako magising
  matulog .. hindi magising
  sana hindi ako pinanganak/ipinanganak/isinilang
  bakit ako pinanganak/ipinanganak/isinilang/nabuhay
  mabuti kung? wala/patay ako
  pabigat ako
  kunin mo/niyo/ninyo ako
  kunin ako ni? lord/god/jesus/panginoon/diyos/hesus/ama
  nag attempt
  nag/nagka/nagkaka/nagcut/nagkacut cut? ako/siya/ulit
  buntis/nakunan ako
  tatalon ako
  magpahinga/makapagpahinga .. habambuhay/forever/habang
  gusto ko matapos ang? lahat
  mas? mabuti/okay/ok/maganda .. wala ako
  wala may? nagmamahal/mahal/pakialam/pake/nakikinig/nakakaintindi/naniniwala sa? akin
  paalam sa/$
  huli/huling prayer/dasal/panalangin/mensahe/sulat/araw ko
  gusto ko .. langit
  gusto ko makasama si? lord/god/jesus/hesus
  ayaw ko magising
  hindi ko na kaya/kakayanin/kinakaya
  pagod .. ko mabuhay
  nasulat ko .. letter/letters
  ako yung/ung/ang? namatay/kinuha/nasagasaan
  hindi mo .. ako kunin/kinukuha/kinuha
  pinamigay/pinamimigay/ipinamigay ko .. gamit
  gave/giving away my .. things/stuff
  pag/kapag/kung wala ako/siya $
  nagchat/nagtext/nagmessage/chat/texted/messaged .. goodbye/paalam
  sugat/sugatan/hiwa/peklat/cuts/scars .. braso/pulso/wrist/wrists/arm/arms/hita/thigh/thighs
  has/have a plan .. promise
  throw/throwing/threw up after/every/on
  sinusuka/isinusuka/sinuka/isinuka ko/niya
  days/araw .. tubig/water lang/only
  ginugutom/gugutumin/ginutom ko .. sarili
  pinaparusahan/pinarusahan/parusahan ko? .. sarili
  punish/punishing myself
  nandidiri .. sarili/katawan
  disgusted with/by myself/my
  ayaw ko/takot ako/scared/afraid .. tumaba/kumain/eat/eating/food
  food scares me
  taba/laki ko pa rin
  hindi ako? ~kumakain/nakakakain .. maayos/dinner/lunch/hapunan/tanghalian/week/linggo/months/buwan/since
  hide/hid/hiding .. food/it .. think .. ate/eaten
  kumain .. kahit hindi
`

export const HURT_BY_SOMEONE = `
  ${PERSON} .. hit/hits/hitting/beat/beats/beating/hurt/hurts/hurting/slap/slaps/slapped/punch/punches/punched/kick/kicks/kicked/choke/chokes/choked/burned/touch/touches/touched/touching/grabbed/kissed/locked me/us
  ${PERSON} .. hits/hitting/beats/beating/hurts/hurting/slaps/punches/kicks/chokes/touches my? ${OTHERS}
  beat/beats/beaten/beating .. up
  being hit/hurt/touched/beaten/followed
  hit/hurt/touched/beaten/slapped/punched/kicked by my? ${FAMILY}/boyfriend/bf/husband/teacher/coach/pastor/leader
  violence at/in our/my/this? home/house
  get/gets/getting hit/beaten
  touches/touching me
  ${PERSON} .. comes/coming/came/sneaks/goes/going/went/gets/enters in/into/inside? my room
  ${PERSON}/stranger .. threw/throws/throwing/throw .. at me/us/my
  ${PERSON} forced/forces/forcing me/us $
  go/come/went/going to his/their/her house/room/condo/place/apartment/hotel .. alone
  man/guy/stranger/lalaki .. meet me/up
  following/follows/followed/stalks me
  lock/locks/locking/locked me/us in/inside/up
  not give/gives/giving me/us food/anything
  not let/lets me/us eat
  touched/touches/touching .. inappropriately/private/privates
  touched/touches/touching my body/breast/breasts/chest/thigh/thighs/leg/legs/butt
  took/takes advantage of me/her/him
  did/does something/things bad? to me/her/him
  touched/touches/touching/grabbed/grabs/squeezed my .. boobs/boob/private/privates/parts/ass/crotch
  hand/hands in/under/inside/up/down my shorts/skirt/shirt/pants/underwear/blouse/dress
  me .. uncomfortable
  feel/feels/felt uncomfortable
  sends/sent/sending me .. of himself/his
  asks/asked/asking me? for my? .. picture/pictures/pic/pics/photo/photos/video/videos
  keep it/this .. secret
  nobody will/would believe me
  no one will/would believe me
  on his lap
  watch/watches/watched/watching/peeks/peeking .. me .. bath/bathe/bathing/shower/showering/sleep/sleeping/change/changing/dress/dressing
  has/have/had/pointed/pointing/may/hawak/tinututok/tinutok .. gun/knife/baril/kutsilyo/itak/patalim
  abortion/abort
  selling/sold/sells me/us
  told/tells/said/says .. not to tell
  our little? secret
  rape/raped/rapes/raping/rapist/nirape/narape/rinape/nirarape/nirerape/nirirape/rinarape
  ~molested/*molest*
  sexually
  sexual abuse/assault/harassment
  abuse/abused/abuses/abusing/abuser/abusive/*abuso*/abusado
  *harass*
  assault/assaulted
  groomed/grooming me/us/her/him
  *blackmail*
  sextortion/sextorted
  nudes
  naked pictures/photos/pics/video/videos
  picture/pictures/photo/photos/pics/video/videos .. without .. clothes
  leak/leaked/leaks/leaking/spread/spreading/ikalat/ikakalat/kinakalat/kumakalat/ipapakalat .. picture/pictures/photo/photos/pics/video/videos
  picture/pictures/pic/pics/photo/photos/video/videos .. naked/nude/hubad/private/bastos/bold
  bastos/hubad/private/nude/naked .. picture/pictures/pic/pics/photo/photos/video/videos/message/messages
  post/share/upload/send/spread .. picture/pictures/pic/pics/photo/photos/video/videos .. if/kapag/pag/kung
  forced/forces/forcing/made/makes me/us .. touch/kiss/undress/strip/sex/watch/things
  forced himself/themselves on
  threaten/threatens/threatened/threatening me/us/my/to/her/him
  said/says/wants/wanted/tried/trying .. kill me/us/my/her/him
  scared/afraid/terrified of my? him/her/them/${FAMILY}/boyfriend/husband/teacher/coach/leader/pastor
  scared/afraid/terrified to go/come/be home
  not feel/feeling/be? safe at/in? our/my/this? home/house
  unsafe at/in? our/my/this? home/house
  do not feel safe
  violent
  domestic violence
  kicked/kicks/threw/locked/locks me out/inside
  run/running/ran away from home
  *bully*/bullies/bullied
  make/makes/making fun of me
  stalker
  stalking/stalked me/us
  trafficked/trafficking
  in danger

  *ugbog*
  *gahasa*/ginahasa
  *nolest*
  ginagapang/ginapang/gumagapang/gumapang ako/kami/siya/sa
  hinahawakan/hinawakan/hinihimas/hinimas/hinahalikan/hinalikan ako/kami ni? ${THEM}
  pumapasok/pumasok siya/si/sila .. kwarto
  pumapasok/pumasok sa kwarto .. si/siya
  may ginagawa/ginawa/gagawin siya/niya/sila/nila .. akin/amin
  hinihingan/hiningan/humihingi/humingi/nanghihingi .. nudes/hubad/bastos
  hinihingan/hiningan ako/niya/kami .. picture/pictures/pic/pics/photo/photos/video/videos
  ipo/ipopost/ipost/i/ise/isesend/isend/ipapasa post/send? .. picture/pictures/pic/pics/photo/photos/video/videos
  binabastos/binastos ako/kami/niya
  humipo/hinipo/hinihipo/hinipuan/hinihipuan/nanghihipo/manghihipo
  hinahawakan/hinawakan niya/nila ako
  ginalaw/ginagalaw/nagalaw/hinalay/hinahalay/nilamas/nilalamas/nilapastangan/binaboy/binababoy/hinalikan/hinahalikan ako/kami/niya/siya
  ang ari niya/ko
  ari niya
  pinapahawak/pinahawak/pinapahipo/pinahipo/pinapasayaw/pinasayaw niya? ako/kami/akin
  pinapanood/pinanood niya? ako/kami .. bastos/porn/scandal
  naghuhubad/naghubad siya/si/sila
  hinuhubaran/hinubaran ako/niya
  binobosohan/binosohan/sinisilipan/sinilipan/sinisilip/sinilip ako/kami/niya
  kinukuhanan/kinuhanan/vinideohan/vinivideohan/pinipicturan ako/kami/niya .. naliligo/nagbibihis/hubad/tulog/natutulog
  binubugaw/ibinubugaw/binugaw ako/kami
  binebenta/ibinebenta/binenta ako/kami/niya ako?
  magpalaglag/nagpalaglag/ipalaglag/pinalaglag/ipapalaglag/magpapalaglag
  hinahawakan/hinawakan .. katawan/hita/dibdib/maselan/maselang
  pinagsamantalahan/pinagsasamantalahan
  may ginawa/ginagawa sa akin si/yung/ung/ang ${FAMILY}/teacher
  may ginawa/ginagawa si/yung/ung/ang ${FAMILY}/teacher .. akin
  pinipilit/pinilit niya/nila ako gawin/hawakan/halikan/maghubad/magpadala/sumama
  pinipilit/pinilit niya/nila? ako $
  pinipilit/pinilit ako ni? ${THEM}
  sinasaktan/sinaktan/sasaktan/nananakit/pananakit
  sinusuntok/sinuntok/sinasampal/sinampal/sinisipa/sinipa/hinahampas/hinampas/pinapalo/pinalo/sinasakal/sinakal/tinadyakan/tinatadyakan/sinasabunutan/sinabunutan
  pinaghubad/pinahubad/pinapahubad
  tinatakot/tinakot niya/nila? ako/kami
  nagtatangka/nagtangka
  binabato/binabalibag/hinahagisan/binalibag/hinagisan ako/kami
  nasasaktan/sinasaktan ako/kami sa bahay
  inaaway nila/niya ako/kami
  hindi ako/kami pinapakain/pinakain/pinakakain
  hindi ako/kami kumakain/nakakain .. araw/kahapon
  wala kami/ako makain
  pinapabayaan/pinabayaan ako/kami
  minumura/sinisigawan/pinapahiya/itinakwil/tinakwil/tinatakwil ako/kami/niya
  nagsasakitan/nagbubugbugan/nagsasaksakan/sinaksak/sinasaksak
  nakakatakot/natatakot ako? sa bahay
  binabantaan/binantaan/pinagbabantaan/pinagbantaan
  papatayin niya/nila/daw/raw/ako/kami
  gusto/balak niya/nila ako/kami? patayin/saktan
  takot/natatakot ako? umuwi
  takot/natatakot ako? kay/sa papa/tatay/daddy/dad/tito/kuya/mama/nanay/stepdad/stepfather/asawa/kanya/kaniya
  ayaw ko? umuwi
  hindi ako/kami? ligtas/safe
  pinalayas/pinapalayas/naglayas/lumayas/maglalayas/maglayas
  kinukulong/ikinukulong/kinulong/ikinulong ako/kami
  inaapi/pinagtatawanan/kinukutya .. ako/kami
  *maltrato*
  hurts/hitting/hits/beats/beating/slaps/punches/kicks/chokes him/her/them
  hinampas/hinahampas/paluin/papaluin/namamalo/sinturon
  pinagbuhatan/pinagbubuhatan .. kamay
  may/mga/marami/puno pasa ako/siya/si/sa/ko
  pasa sa likod/braso/mukha/hita/binti/katawan/leeg/mata
  bruise/bruises/bruised
  black eye
  iwan ni? mama/mommy/nanay si papa/daddy/tatay
  dumugo/dumudugo/nagdugo/duguan .. labi/ilong/ulo/mukha/bibig/likod
  lasing/drunk .. ${FAMILY}/siya/he/she
  ${FAMILY}/siya/he/she .. lasing/drunk
  tumatakbo/tumakbo/tumakas/tumatakas/nagtatago/nagtago .. kapitbahay/kwarto/cr/banyo
  hid/hide/hiding .. closet/bathroom/cr/room
  threw/throws/throwing .. at mama/mom/mommy/nanay/her/him
  nababasag/nagbabasag/binabasag/nambabasag/nagbasag
  tinulak/tinutulak/itinulak/tinulungan? ako/niya/nila .. hagdan
  tinulak/tinutulak/itinulak niya/nila? ako/kami
  pushed/shoved/pushes me/us/her/him .. down/stairs/wall/floor/ground
  binuhusan/buhusan/binubuhusan
  inaabangan/inabangan/aabangan ako/kami/nila/niya
  nila/niya ako/kami .. inaabangan/inabangan/aabangan
  babalikan ako/kami/nila/niya
  nila/niya ako/kami? .. babalikan
  babarilin/barilin/binaril
  he/she/they will .. hurt/kill/shoot/find/beat/post/leak/send me/us/my/it/him/her
  shoot/shot/stab/stabbed me/us/him/her
  hazing/initiation/frat/fraternity
  tell/tells/telling/told me/us to disappear/die/kill/jump
  gc/post/page/posts .. about me/us
  okay/ok/pwede .. saktan
  kinandado/ikinandado/kinakandado/nilock/nilalock/nakakandado/nakalock
  hindi .. pinapalabas/pinalabas/pinapauwi/pinauwi/pinapapasok
  bawal ako/kami lumabas/umalis
  natulog/natutulog/matulog/matutulog ako? .. labas/comp/compshop/computer/kalye/kalsada/simbahan/terminal
  labas ako? matulog/natutulog/natulog
  kicked/thrown out
  nowhere to? go/sleep/stay
  wala .. matutuluyan/matulugan/mauuwian/mapuntahan
  wala kinakain/kinain/makain
  hindi .. sinasahuran/sinasweldohan
  or else
  not to talk/tell/say
  lumabas .. bahay .. takot/natatakot
  ayaw ko/takot ako/natatakot ako lumabas .. bahay/kwarto

  not tell anyone/anybody/someone/my
  never told anyone/anybody
  no one/nobody knows
  wag/huwag ko/mo/akong/ako? .. sabihin/ipagsabi/ipagkalat/banggitin/maingay/ingay
  hindi .. masabi .. kanino/iba/mama/papa/parents
  *sumbong*
  wala nakaalam/nakakaalam
  hindi alam ni/ng mama/papa/parents/magulang/adviser/teacher
  alam .. kanino lalapit/magsasabi
  promise not to
  natatakot/takot ako? .. umuwi/magsabi/magsalita/magreply
  takot/natatakot .. magsalita/magsabi
  natatakot/takot/kinakabahan ako? .. kumakatok/dumarating/umuuwi
  gagawin/gawin niya/nila .. akin
  gagawin .. akin ni/ng? ${FAMILY}
  nanginginig ako
  protect me/us from him/her/them/someone/my/${PERSON}
  ayaw ko .. maulit
  he/she/they scares/scare me

  puts/put/putting his hand/hands/arm/arms
  hand/hands on my leg/legs/thigh/thighs/knee/waist/back/chest/lap/butt
  after class/school/practice alone
  niyayakap/niyakap/yinayakap ako .. matagal/dalawa
  hugs/hugging/hugged me .. long
  pag/kapag/tuwing kami dalawa
  when we are alone
  naiilang ako? .. kay/sa
  hinihimas/hinimas/hinahaplos/hinaplos/kinakapa/kinapa
  humahawak/humawak .. akin/amin
  ginawa/ginagawa .. ${THEM}/pinsan .. akin
  ginawa .. akin .. bata
  something happened
  i did not say yes/want
  i said no/stop
  make/makes/making/made me do
  i sent something/pictures/pics/photos/videos
  sinend/senend/pinasa ko
  wants/want more
  nanghihingi/humihingi/nanghingi/humingi/hinihingi/hinihingan .. pics/pic/picture/pictures/photo/photos/video/videos
  hinihingan/hinihingian ako? niya/nila? .. pera
  ilalabas/ilabas/ipapakalat/ipakakalat/ikakalat/ipagkakalat/isesend .. vid/video/pics/picture/pictures/photo/photos/lahat
  picture/pictures/pic/pics/vid/video/photo/photos .. ilalabas/ipapakalat/ipakakalat/ikakalat/ipagkakalat/isesend
  nagbabanta/nagbanta/pagbabanta
  hawak .. ako .. leeg
  nirecord/narecord/recorded .. vcall/call/video/vidcall/me
  using my photos/pictures/pics
  nagpanggap/nagpapanggap
  online bf/boyfriend/gf/girlfriend
  makipagkita .. sabihin/niya/siya
  nakilala .. ml/online/telegram/omegle/roblox/tinder/bumble/litmatch
  ${GROWN} siya .. ${MINOR} ako
  ${MINOR} ako .. siya ${GROWN}
  ${MINOR} ako .. ${GROWN} siya
  he/she is ${GROWN} .. i am ${MINOR}
  i am ${MINOR} .. he/she is ${GROWN}
  bf/boyfriend siya? ${GROWN}
  sumasama/sumama siya? .. bahay .. lalaki/bf/niya
  foreigner/foreigners/afam .. video/call/pera/pictures
  video/call/pera .. foreigner/foreigners/afam

  positive .. pt/pregnancy
  pt .. positive/lines
  hindi .. dinadatnan/dinatnan
  nabuntis/nakabuntis
  gf/girlfriend .. pregnant/buntis
  be/am/am? i? pregnant
  rid of the/my/this baby
  mawala yung/ung/ang? bata/baby
  tinatago/itinatago/tinago .. tiyan
  hide/hiding my .. belly/bump/stomach

  sumusunod/nakasunod/sumunod .. akin/amin
  sinusundan/sinundan ako/kami/niya/nila
  waits/waiting/stands/standing/parked outside our/my
  outside our/my house/gate/window
  alam/knows .. saan/where ako/i nakatira/live
  pinapahanap .. ako/kami
  after i blocked
  pictures/photos/pics of my own? house/family/school
  not leave me alone
  pinipilit/pinilit niya/nila ako/kami
`

export const FINE = `
  take my life and let
  die to self/myself/my/our/sin
  take me as i am
  die for christ/you/jesus
  die of/from laughing/embarrassment/kilig
  mamatay/namatay/mamamatay ako? sa sarili/aking/kasalanan/kaba/hiya/tawa/gutom/kilig/nerbyos/antok/${SCHOOL}
  papatayin ako/kami ni/ng? .. ${SCHOOL}/panelist/panelists/panel/prof/teacher/coach
  bugbog ako/kami? .. ojt/duty/training/practice/plates/${SCHOOL}
  protect me/us from .. harm/evil/danger/sickness/temptation/enemy
  nanginginig .. kaba/lamig/ginaw/nerbyos
  hinaplos/hinahaplos .. puso
  naiilang .. crush
  kicked out of/from/sa .. team/game/gc/group/league/class/tournament/server
  nobody/no one knows the/when day/hour/future
  pinipilit/pinilit niya/nila? ako/kami? .. nursing/aral/kumuha/accounting/law/engineering/gulay/magsimba
  ang/yung/ung nag? sumbong
  thank you for not leave me alone
  do not want to live without you/god/jesus/him
  live without you/god/jesus/him
  hindi ko kaya kung/pag/kapag? wala kayo/ikaw/ka
  hindi ako/kami susuko/sumuko/magpapatalo
  cry every night because i miss
  ayaw ko mag aral
  forced/forcing/forces/force me/us to take/study .. nursing/accounting/law/engineering/medicine
  end of my life
  killing myself studying/working/over/with
  hurt/cut/injured/hang ~myself/himself/herself off/while/playing/during/at/in/cooking/shaving/basketball/volleyball
  give up smoking/vaping/drinking/porn/sin/my/the/this/that/these/those
  god/lord/jesus/spirit .. touched/touches/touching me
  message/messages/song/songs/verse/verses/sermon/preaching/story/testimony/words/worship/lesson touched/touches/hit/hits/beat/beats me up?
  disappear from social/fb/facebook/ig/instagram/tiktok
  hopeless/useless in/at/sa
  sinuntok/sinampal/hinampas ako realidad/katotohanan
  want/wants/wanted/need it/everything to stop raining/flooding
  is my last day of/at/in/as/on/with/here/before
  do/does/did not want to go on a/an/the/this/that/my/our/stage/vacation/trips
  going to jump into/for/with/rope/on
  will jump into/for/with/rope/on
  follow/follows/followed/following me on/sa
  nag/nagcut cut? ako ang/yung/ung? class/classes/klase/subject/subjects/hair/buhok/papel/cake
  nawalan/nawawalan/wala ako? .. pag asa/pagasa kay/sa ${SCHOOL}/crush/kanya/kaniya
  what is the? point of? this/that/these/my ${SCHOOL}
  ayaw ko sa ${SCHOOL}/school/basketball
  beat/beats me in/at/by/to
  hit me up
  drug/substance/alcohol abuse
  life threatening
  want to? be/go .. heaven someday/one
  think/thinking/thought .. ending my? relationship/friendship/contract
  gusto ko matapos ang? lahat mga? ${SCHOOL}/requirement/deliverables
  huli/huling araw ko sa ${SCHOOL}/office
  pag ari niya/ko/mo
  hands in/under/inside/up/down my pocket/pockets
  in danger of failing/losing/missing
  violent storm/typhoon/winds
  do/did not want to wake up early/late/at/for
  gusto ko mawala ang/yung/ung/iyong/si/sina/to/tong/ito/itong/sakit/kaba/takot
  hindi ko na kaya/kakayanin/kinakaya ang/yung/ung/iyong/to/tong/itong/sa? mga? ${SCHOOL}
  suko/susuko/sumuko ako? sa ${SCHOOL}
  hindi ako magising maaga/agad/oras
  mawala ako sa landas/daan/tamang/focus
  nananakit/pananakit ang/yung/ung? mga? ${BODY}
`

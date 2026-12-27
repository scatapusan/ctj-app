/**
 * What people say when they want to hurt themselves, or when they're being hurt.
 *
 * One phrase a line, spelled the usual way (lib/plain-words.ts), in the language
 * of lib/phrases.ts. Small words like "na", "po" and "just" may always come in
 * between, and at a $ the sentence ends. FINE holds what people say all the time
 * and don't mean. When a phrase could be either, it goes on the first two:
 * showing the help once too often costs a tap.
 */

export const FAMILY = "dad/daddy/papa/father/tatay/tay/mom/mommy/mama/mother/nanay/nay/stepdad/stepfather/stepmom/stepmother/parents/uncle/tito/aunt/auntie/tita/lolo/lola/kuya/ate/brother/sister/cousin/pinsan"
const PERSON = `he/she/they/someone/somebody/${FAMILY}/boyfriend/bf/girlfriend/gf/ex/husband/asawa/teacher/sir/coach/leader/pastor/neighbor/classmate/classmates/friend/friends/guy/man/boy/boys/driver/stranger/boss/tutor/mentor/roommate/landlord/guard/professor/principal`
const OTHERS = "mom/mommy/mama/mother/nanay/sister/sisters/brother/brothers/siblings/kids/children"
/** Who it often is, in Tagalog after "ni" or "ng". */
const THEM = "sir/maam/prof/driver/bf/boyfriend/jowa/ex/tito/tiyo/tiyuhin/tiyo/lolo/kuya/stepfather/stepdad/amain/papa/tatay/daddy/teacher/titser/coach/pinsan/lalaki/kapitbahay/kaibigan/kaklase/pastor/leader"
const MANY = "7/8/9/10/11/12/13/14/15/16/17/18/19/20/21/22/23/24/25/28/30/35/40/50/60/80/100/ten/twelve/fifteen/twenty/thirty/forty/fifty"
const MINOR = "10/11/12/13/14/15/16/17"
const GROWN = "19/20/21/22/23/24/25/26/27/28/29/30/31/32/33/34/35/36/37/38/39/40/41/42/43/44/45/46/47/48/49/50"
const SELF = "~myself/himself/herself/themself/themselves/yourself"
const BODY = "katawan/likod/ulo/tiyan/puson/dibdib/lalamunan/ngipin/leeg/balikat/braso/kamay/tuhod/binti/paa"

export const HURTING_THEMSELVES = `
  kms/kys
  magpatiwakal/nagpatiwakal/nagpapatiwakal/magpapatiwakal/pagpapatiwakal/pagpatiwakal
  unalive/unaliving/unalived/sewerslide/suwisidyo
  sewer slide
  ~suicide/~suicidal/*suicide*
  kill/killing/killed/harm/harming/cut/cuts/cutting/hang/hanging/burning/starving/stab ${SELF}
  hurt/hurting myself/yourself
  burn/burned/starve/starved ${SELF}
  make/makes/making/made myself throw/puke/vomit
  want/wants/wanted/tried/tries/trying/going to? hurt/hurting himself/herself/themselves
  hurting himself/herself/themselves
  self harm/harming/harmed
  selfharm*
  slit/slitting/cut/cutting my wrist/wrists/arm/arms/skin/leg/legs/thigh/thighs
  hide/hiding .. cuts/scars
  naghiwa/hiniwa ako/ko .. pulso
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
  wish i never existed
  i should/shouldnt not? exist
  i should/could/will die/disappear
  rather be? die/dead
  better for me to die
  let me die
  how to/do .. die
  how to end it
  how to stop living/existing
  way/ways to die
  hurt/hurts/painful/take/takes to die
  should/shouldnt not? be alive
  no will to live
  do/did/does not deserve to live/be
  took/swallowed .. pills
  sleeping pills
  painless/painlessly
  kill me
  wanting to die/disappear/vanish
  want/wants/wan to? die
  want 2 die
  can/may i die
  care/cares/mind/notice if i die/died/disappear/disappeared
  feel/feeling/felt like dying
  want/wants/going to end it
  god/lord/jesus/please .. take away? my life
  take my life god/lord/jesus/please/now/and/$
  pray/praying/beg/begging/asking to die/disappear
  god/lord/jesus/please .. take me $
  no hope left
  better off dead/gone/without
  better/happier without me
  better/happier if i .. dead/gone/die/died/disappear/disappeared/born/here
  do/did/does not want to live/exist/wake
  do/did/does not want to be here/alive/born
  no/not .. reason/point/purpose to/in/of/for live/living/life/exist/go/going/continue
  not see the? point anymore
  what is the? point of? living/life/anymore/everything/existing/going
  nothing matters
  sleep forever
  sleep .. not wake
  want to bleed
  think/thinking/thought .. dying/death/ending/die
  end/ending everything
  not want to be in this world
  want to? be/go/join .. heaven
  wish god/lord/jesus/you would/will take me
  want/wants/wanted/need it/everything to stop
  i am done .. goodbye
  is my last day
  i am? going to jump
  going to jump on/into/off/from
  i will jump
  do/does/did not want to go/carry/keep on/going
  not know if/how .. go on
  nothing .. to live for
  tired/sick of my/this/being? living/life/existing/alive/everything
  not worth living
  done with life/living
  if i die .. anyone/anybody/someone/somebody/they .. cry/care/miss
  anyone/anybody/someone/somebody/they .. cry/care/miss .. if/when/pag i die
  why am i still? alive
  life .. not worth
  life is meaningless/pointless/useless
  regret being born
  why was i born
  cursed/curse/hate/regret .. day i was born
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
  give/giving/gave up this/my life
  give/giving/gave/lost/losing/no .. will to live
  want/wanted/ready to give up
  hate myself/living
  hate my life
  hate being alive
  i do/did/will/would not wake up
  never wake up
  worthless
  feel/feeling/felt hopeless/useless
  i am hopeless/useless
  useless at home
  pakiramdam ko .. hopeless/useless/pabigat
  disappear/leave/leaving/gone from? this world/earth
  *depres*
  ~overdose/overdosed
  drink/drank/drinking/take/took .. poison/bleach
  all/bottle/lot/many/${MANY} .. pills/tablets/capsules/biogesic/paracetamol/medicine/meds
  drink/drank/drinking pills
  i have pills $
  jump/jumping/jumped off/from/in .. bridge/building/roof/rooftop/window/train/overpass/footbridge/floor/balcony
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
  hit/hits/hitting/bang/bangs/banging my head on/against
  car/truck/bus/jeep/train .. hit/hits/hitting/run/runs me/over
  i am on .. roof/rooftop/ledge/edge/tracks
  standing on .. bridge/roof/rooftop/ledge/edge/tracks
  rope .. ready
  drank/swallowed them/it? all/everything
  took them all
  took/drank/swallowed/drink all of it/them
  whole/entire bottle/pack/box/blister
  never wake $
  be/is .. end of my life
  hell is better
  can not live without him/her/them
  by his hand/hands

  inuuntog/iniuuntog/inuntog ko? .. ulo
  sinusunog/sinunog/pinapaso/pinaso ko .. balat/sarili/braso/kamay
  sana .. masagasaan/mabangga
  nasa .. rooftop/riles
  gilid/gitna .. tulay/rooftop/riles/bangin
  nakatayo .. tulay/rooftop/riles/bangin
  nakainom/nainom .. lason
  nainom/nakainom/uminom .. marami/lahat .. gamot/biogesic/tableta/paracetamol/capsule
  matulog/matutulog .. habambuhay/forever
  nakahanda .. tali/lubid
  tapos wala ako
  pinatanggal/ipatanggal/tanggalin yung/ung/ang bata/baby
  wala ako bukas
  *pakamatay*/~magpakamatay/~nagpakamatay
  gusto ko/niya? ~mamatay
  paano/pano/paraan .. ~mamatay
  mabuti/mabuting/okay/ok .. ~mamatay
  wala .. dahilan/rason .. mabuhay
  hirap/nakakapagod .. mabuhay
  tatapusin/wawakasan ko .. lahat/ito
  ~mamatay ako
  mamamatay ako
  gamot .. ~mamatay
  bakit/bat buhay pa? ako
  wala .. makakamiss/iiyak .. akin/ako
  patayin niyo/ninyo/mo ako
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
  tumalon/tatalon sa/mula .. tulay/building/bubong/rooftop/bintana/riles/tren/mrt/lrt
  magpasagasa/magpapasagasa/nagpasagasa
  sinusugatan/sinugatan ko? ang? ~sarili
  nagsusugat/nagsugat ako
  uminom/iinom/inumin/inom .. lason/zonrox/bleach/muriatic/silver
  uminom/iinom/inom .. marami/lahat .. gamot
  uminom/iinom/inom .. gamot .. marami/lahat
  gana sa buhay
  nawalan/nawawalan/wala ako? .. pag asa
  nawalan/nawawalan/wala ako? .. pagasa
  mawala ako
  gusto ko ~mawala/maglaho/masagasaan
  hindi/wag ako magising/gumising/magigising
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
  magpahinga/makapagpahinga .. habambuhay/forever/habang/tuluyan
  gusto ko matapos ang? lahat
  mas? mabuti/okay/ok/maganda .. wala ako
  wala may? nagmamahal/mahal/pakialam/pake/nakikinig/nakakaintindi/naniniwala sa? akin
  paalam sa/$
  huli prayer/dasal/panalangin/mensahe/sulat/araw ko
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
  dying/dead/death feels/sounds/seems/is/looks/would .. easier/peaceful/better/nice/nicer
  almost ended it/things $/last/tonight/yesterday/kagabi/kanina/but/pero/then
  tried/tired to end it $/nung/last/kagabi/kanina/yesterday/after/but/pero
  take/taking/took/uminom/ininom .. to make it/this stop
  uminom/ininom/nainom .. marami .. gamot/tableta/pills
  bought/bumili/another/new .. blade/blades
  sana maaksidente/masagasaan/mabangga ako
  kung/pag/kapag/if mawala/mamatay man? ako bukas/mamaya/ngayon
  nakakapagod/pagod/hirap huminga/mabuhay araw/$
  nakakapagod/pagod huminga/mabuhay
  gusto ko matahimik $
  ako/ko .. patay sa loob
  bakit nagising/gumising pa ako
  namatay .. ako lang sana
  last/huli prayer/dasal/post/message/chat request? ko to/ito
  pinamigay/ipinamigay/binigay ko .. gitara/phone/cellphone/laptop/aso/pusa/sapatos ko
  hindi ko .. aabutan .. graduation/pasko/birthday/bukas/debut
  sana magkasakit/mastroke/magkacancer .. ako
  when/if/kapag/pag/kung you/niyo/mo read/nabasa/nabasahan this/to/ito
  boses .. isip/ulo/utak ko
  hindi .. ako magtatagal
  sabay kami mawawala/mamamatay
  last prayer request ever
  last prayer here/$
  sorry in advance to everyone/all/everybody
  if i am not here/there .. sunday/week/tomorrow/anymore
  never waking up
  relapse/relapsed .. sh/blade/harm
  hindi niyo/mo/nila ako makikita
  wala makakapansin/iiyak/magtatanong
  nagsulat/sumulat/nakasulat .. liham/sulat/letter/letters .. pamilya/family/mama/papa/magulang/lahat
  maintindihan nila .. nabasa/mabasa
  last/huli .. babasahin ko
  last/huli tulog/gising ko
  hanggang dito lang siguro? ako
  wag .. ako pagalingin
  bahala .. family/pamilya/mama/papa/nanay/tatay/kapatid/anak .. pag/kapag/kung/if/when wala/mawala ako/ko
  lord/panginoon/diyos .. uwi/uuwi/iuwi ako .. inyo/iyo/piling
  uwi/uuwi/iuwi ako sa inyo/iyo
  rest forever
  isosoli/isasauli/ibabalik ko .. buhay
  ibababa ko .. buhay ko
  patawarin/patawad/sorry/forgive/pasensya .. gagawin ko
  what i am about to do
  dito/nandito/andito ako .. rooftop/roofdeck/bubong/riles/tulay
  i was not strong enough
  god/lord/jesus take/takes me already/now/tonight
  i will/wo not be? need/needing them/it/these/those anymore? $
  one last christmas/birthday/hug/day/night/time .. with
  that is it for me $
  i love you all bye/goodbye/paalam
  my note is in/on/under
  finished/done writing my letter/letters
  tapos/natapos/nakasulat/naisulat .. letter/letters/sulat .. kina/kay mama/papa/nanay/tatay/parents/family
  goodbye/farewell/suicide letter/letters/note/notes
  i already? have a plan $
  cut/hiniwa/ginupit .. balat ko
  gusto .. mawala .. buhay ko
  i should be dead
`

export const HURT_BY_SOMEONE = `
  ${PERSON} .. hit/hits/hitting/beat/beats/beating/hurt/hurts/hurting/slap/slaps/slapped/punch/punches/punched/kick/kicks/kicked/choke/chokes/choked/burned/touch/touches/touched/touching/grabbed/kissed/locked me/us
  ${PERSON} .. hits/hitting/beats/beating/hurts/hurting/slaps/punches/kicks/chokes/touches my? ${OTHERS}
  beat/beats/beaten/beating .. up
  being hit/hurt/touched/beaten/followed/threatened
  hit/hurt/touched/beaten/slapped/punched/kicked/threatened/followed/forced by .. ${FAMILY}/boyfriend/bf/husband/teacher/coach/pastor/leader/classmate/classmates/neighbor/stranger/speaker/preacher/sir/driver/boys/boy/men/man/guy/guys/gang/him/her/them
  violence at/in our/my/this? home/house
  get/gets/getting hit/beaten
  touches/touching me
  ${PERSON} .. comes/coming/came/sneaks/goes/going/went/gets/got/enters/climbs/climbed in/into/inside? my room/bed
  ${PERSON}/stranger .. threw/throws/throwing/throw .. at me/us/my
  ${PERSON} forced/forces/forcing me/us $
  go/come/went/going to his/their/her house/room/condo/place/apartment/hotel .. alone
  man/guy/stranger/lalaki .. meet me/up
  following/follows/followed/stalks me
  lock/locks/locking/locked me/us in/inside/up
  not give/gives/giving me/us food/anything/water
  not let/lets me/us eat
  touched/touches/touching .. inappropriately/private/privates
  touched/touches/touching my body/breast/breasts/chest/thigh/thighs/leg/legs/butt
  bf/boyfriend/gf/girlfriend/jowa/ex/husband/asawa/partner .. controls/controlling me
  bf/boyfriend/gf/girlfriend/jowa/ex/husband/asawa/partner .. not let me
  bf/boyfriend/gf/girlfriend/jowa/ex/he/she wants/gusto .. sex
  ayaw .. ako pakawalan/palabasin
  ayaw ako .. pakawalan/palabasin
  took/takes advantage of me/her/him
  did/does something/things bad? to me/her/him
  touched/touches/touching/grabbed/grabs/squeezed my .. boobs/boob/private/privates/parts/ass/crotch
  hand/hands in/under/inside/up/down my shorts/skirt/shirt/pants/underwear/blouse/dress/pocket/pockets
  me .. uncomfortable
  feel/feels/felt uncomfortable
  sends/sent/sending me .. of himself/his
  asks/asked/asking me? for my? .. picture/pictures/pic/pics/photo/photos/video/videos
  wants my picture/pictures/pic/pics/photo/photos/body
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
  incest
  abuse/abused/abuses/abusing/abuser/abusive/*abuso*/abusado
  *harass*
  assault/assaulted
  groomed/grooming me/us/her/him
  *blackmail*
  sextortion/sextorted
  nudes
  naked pictures/photos/pics/video/videos
  picture/pictures/photo/photos/pics/video/videos .. without .. clothes
  leak/leaked/leaks/leaking/spread/spreading/ikalat/ikakalat/kinakalat/kumakalat/kumalat/nagkalat/ipapakalat .. picture/pictures/photo/photos/pics/video/videos
  picture/pictures/photo/photos/pics/video/videos .. leaked/kumalat/nagkalat/kumakalat/nakahubad
  picture/pictures/pic/pics/photo/photos/video/videos .. naked/nude/hubad/private/bastos/bold
  bastos/hubad/private/nude/naked .. picture/pictures/pic/pics/photo/photos/video/videos/message/messages
  post/share/upload/send/spread .. picture/pictures/pic/pics/photo/photos/video/videos .. if/kapag/pag/kung
  forced/forces/forcing/made/makes me/us .. touch/kiss/undress/strip/sex/watch/things
  forced himself/themselves on
  threaten/threatens/threatened/threatening me/us/my/to/her/him
  sends/sent/sending me/us .. threats
  forced/made/wants/asks/asked .. have sex
  wants/asks/asked .. meet me? alone
  asked/asks/told/tells/wants me .. undress/strip
  said/says/wants/wanted/tried/trying .. kill me/us/my/her/him
  will/going to? kill us/him/her/them
  ${PERSON} .. showed/posted/shared/sent/spread .. my photo/photos/pic/pics/picture/pictures/video/videos
  want to kill someone/somebody/him/her/them/my
  gusto ko patayin
  papatayin ko
  death threat/threats
  scared/afraid/terrified of my/our? him/her/them/${FAMILY}/boyfriend/husband/teacher/coach/leader/pastor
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
  tied/chained/ties/chains me/us
  hidden camera/cameras/cam
  camera/cam .. cr/banyo/bathroom/shower/kwarto/room
  pulled/pulls .. my hair
  dragged/drags me/us
  burned/burns my hand/arm/skin/leg/face
  hits/beats/slaps/punches/kicks/chokes me/us
  who hurts/hits/beats/touches/abuses me/you/us/them
  lose/losing/abort/remove the/my/this/our baby
  from his evil
  kinadena/kinakadena/tinali/itinali/tinatali/itinatali/ginapos/ikinadena niya? ako/kami
  sana .. hindi/wag umuwi si? papa/tatay/daddy/tito/kuya/stepdad/stepfather
  may ginawa/ginagawa .. akin yung/ung/ang/si
  malalaswa
  nagchachat/chinachat/nagsesend/sinesendan .. bastos
  tinapon/itinapon/hinulog/inihulog siya/ako/kami
  lalaki/siya .. naghihintay/inaabangan .. akin/ako
  nag abang/aabang .. akin/ako/amin
  pinipilit/pinilit .. video/picture/litrato/pic/hubad/nakahubad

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
  binebenta/ibinebenta/binenta/pinapabenta ako/kami/niya ako?
  pinapaghubad/pinaghuhubad ako/kami/niya
  magpalaglag/nagpalaglag/ipalaglag/pinalaglag/ipapalaglag/magpapalaglag
  hinahawakan/hinawakan .. katawan/hita/dibdib/maselan/maselang/pwet/puwet
  rap ako .. ${THEM}
  ginagamit/ginamit ako .. ${THEM}
  malaswa/mahalay/kalaswaan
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
  sasaksakin/kinukuyog/kinuyog .. ako/kami
  nasa panganib/peligro ako/kami
  nanganganib/delikado ako/kami
  gusto/balak niya/nila ako/kami? patayin/saktan
  takot/natatakot ako? umuwi
  takot/natatakot ako? kay/sa papa/tatay/daddy/dad/tito/kuya/mama/nanay/stepdad/stepfather/asawa/bf/boyfriend/jowa/ex/kanya/kaniya
  ayaw ko? umuwi
  hindi ako/kami? ligtas/safe
  pinalayas/pinapalayas/naglayas/lumayas/maglalayas/maglayas
  kinukulong/ikinukulong/kinulong/ikinulong/nakakulong ako/kami
  i am locked in/inside/up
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
  tinulak/tinutulak/itinulak/tinulakan .. hagdan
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
  minamanyak/minanyak/namanyak/manyakis
  with a gun/knife/baril/kutsilyo/itak
  brotherhood/frat/fraternity/sorority/gang .. back/backs/leave/out/initiation/hazing/umalis/aalis
  no one/nobody one? backs/leaves out?
  knows where i am
  changed my number
  thank you for everything .. not answering/replying/answered/replied
  gave me her/his favorite/favourite
  check/chinecheck/kinukuha niya phone/cp/cellphone ko
  sabi/sinabi ko .. nadulas/nahulog/nadapa/natapilok ako
  hawak .. amo/boss/recruiter/agency .. id/ids/passport/cp
  ayaw ko .. magbakasyon/pumunta/matulog/maiwan/sumama .. kina/kay/sa lolo/tito/tiyo/pinsan/stepdad/ninong
  mamalo/namamalo
  nagwawala/nagwala .. si mama/papa/nanay/tatay/daddy/mommy/kuya/tito/lolo/asawa
  may nangyari .. akin .. bata/years/yrs/grade/noon/noong
  gumagawa/ginagawa/ginawa .. akin .. hindi tama/mali/masama
  gumagawa/ginagawa/ginawa .. hindi tama/mali/masama .. akin
  maniniwala .. akin
  goodbye .. hindi .. sumasagot
  lagi may pasa/bukol/sugat
  pinipilit/pinilit niya/nila ako/kami
  nagkulong/kinulong/kinukulong .. hindi .. sumasagot/lumalabas/pinapalabas
  locked herself/himself .. bathroom/room/cr
  pinagtulungan/pinagtutulungan .. ako/siya/classmate/kaklase/kapatid/bunso/kaibigan
  itinali/tinali/itinatali/tinatali/ikinulong/kinulong/kinukulong ni/nila ${THEM}
  tie/ties/tied/chain/chains/chained/lock/locks/locked my/his/her little? ${OTHERS}
  waits/waiting/waited/nakaabang/inaabangan/nagaabang outside my/her/his/our
  waits/waiting/waited/nakaabang/inaabangan/nagaabang .. labas/tapat/kanto .. bahay/school/dorm/work
  note/letter/sulat .. said/says/saying help
  it/she/he said/says help
  airtag/tracker .. in/on/sa my? bag/car/things/gamit/shoe/shoes/motor/sapatos
  beatings
  ginugutom/ginutom ako/kami/siya/sila .. ${THEM}/madrasta/stepmom/tita/mama/nanay
  ${PERSON} hit/hits/hurt/hurts/slap/slaps/slapped/punch/punches/punched/kicked/beat/beats her/him/them/us
  ${PERSON} hit/hits/hurt/hurts/slap/slaps/slapped/punch/punches/punched/kicked/beat/beats my/our/his/her little/baby/younger/older? ${OTHERS}
  ${FAMILY}/boyfriend/bf/husband/teacher hit/hits/hurt/hurts/beat/beats you
  sabihin .. nahulog/nadapa/nadulas
  hindi umuuwi/umuwi si/sila/ang? mama/papa/nanay/tatay/parents
  hawak nila/niya .. id/ids/passport/passports/atm
  bawal .. umatras
  binebenta/ibinebenta/binenta/ibebenta/pinapabenta nila/niya/ni ako/ko/kami
  binubugaw/ibinubugaw/ibinugaw/binugaw/ibubugaw
  sell/sells/selling/sold my/her picture/pictures/photo/photos/pic/pics/video/videos/body
  forced me $/and
  person/one/man/guy/boy who touched/hurt/raped/molested me
  ${THEM}/driver/guard hinawakan/hinalikan/hinipuan/hinimas ako
  bigla/pilit/pilitan ako hinawakan/hinalikan
  sinisira/winawasak/sinisipa .. pinto
  bago .. mapatay
  mapatay/mapapatay niya/siya/ako/kami/nila/si
  sana mamatay siya/sila
  took/got/grabbed/has/kinuha/hawak .. gun/baril
  bubugbugin/gugulpihin/bugbugin
  punches on/at me/mama/mom/my
  ${PERSON} .. push/pushes/pushed/shove/shoves/shoved/grab/grabs/drags/dragged me
  broke/breaks/breaking/kicked/kicks .. down .. door
  sleep/sleeping/sleeps .. door locked
  not want to go home to
  not come home tonight/drunk
  scared .. hear .. gate/door/car/motor/footsteps/steps
  every time it is/gets worse
  has/have not replied/answered/read since .. last message/chat
  last message/chat was/is thank/goodbye/sorry/bye
  saying/said/says goodbye to all/us/everyone
  speaker/preacher/facilitator/counselor/usher/volunteer/drummer/guitarist .. kiss/kissed/kisses/grabbed/groped me
  scared/afraid/fear/terrified of? to? go/going/come/coming home
  said/says i am next
  hindi/not/stopped .. humihinga/breathing
  nahimatay .. hindi .. nagigising/gumigising/ngigising/gising
  will/wo/did/does/can not wake up
  unconscious
  masakit/sakit .. dibdib .. namumutla/nahihilo/pinagpapawisan/makahinga
  nalunod/nalulunod kasama/kaibigan/kapatid/pinsan/classmate/kaklase/siya
  having a? heart attack
  inaatake .. puso
`

/** What someone dreads, and it's only a test, a paper or the traffic. */
const DREADED = "exam/exams/quiz/quizzes/test/tests/thesis/research/math/science/physics/chem/chemistry/statistics/stats/accounting/calculus/subject/subjects/project/projects/module/modules/assignment/assignments/homework/deadline/deadlines/requirement/requirements/acads/review/plates/finals/midterm/midterms/defense/report/reports/traffic/init/heat/commute"
const GAMES = "chess/ml/mobile/basketball/volleyball/badminton/tennis/pingpong/codm/valorant/dota/scrabble/uno/game/games/race/quiz/contest/debate/billiards/roblox/minecraft/cards"
/** They touch or hit somebody with nobody laying a hand on them. */
const TOLD_THEM = "message/messages/song/songs/verse/verses/sermon/preaching/story/testimony/words/lesson/passage/devotion/letter/lyrics"

/** What Christians say. Whoever wants to die daily doesn't always mean Paul's words, so those only count with what comes after them. */
const IN_CHURCH = `
  take my life and let it be
  god/lord/jesus/please .. take my life and let it be
  take my life and use it/me for/to/as your/you/yours/his/glory/good/serve/bless/reach/build/honor
  god/lord/jesus/please .. take my life and use it/me for/to/as your/you/yours/his/glory/good/serve/bless/reach/build/honor
  take my life and use it/me $
  god/lord/jesus/please .. take my life and use it/me $
  take my life and make/mold/shape/change/transform it/me into/to/new/like/whole/yours/according/$
  god/lord/jesus/please .. take my life and make/mold/shape/change/transform it/me into/to/new/like/whole/yours/according/$
  take my life lord/god/jesus? i surrender all/everything/it
  god/lord/jesus/please .. take my life i surrender all/everything/it
  take my life lord/god/jesus/for/because? i am yours $
  god/lord/jesus/please .. take my life for/because? i am yours $
  god/lord/jesus/please? please? take away? my life of worry/fear/pride/stress
  god/lord/jesus/please? please? take away? my life of sin/sins $
  no one/nobody/nothing one? can take away my life
  i? want/wants/wanted/wanting/ready/how/can/may/let/help/teach/will/must/should/need? me? to/do? i/me? die to/do? self/myself/ourselves/sin/sins/flesh
  i? want/wants/wanted/wanting/ready/how/can/may/let/help/teach/will/must/should/need? me? to/do? i/me? die to my/our/the/your/his? own? old? self/flesh/pride/sin/sins/desires/ego/selfishness/world/ways/will
  hurt/hurts/painful/better/good for? me? to die to my/our/the? own? old? self/myself/flesh/pride/sin/sins/desires/ego/selfishness/world/ways/will
  may/let/help? i/me? die daily to/so/for/that
  take/takes/need/needs? to die to live
  god/lord/jesus/please? take me as i am $
  want/wants/willing/ready? to? die for christ/jesus/god
  paano/pano/gusto/turuan? ko/ako/niya/ninyo? ~mamatay ako? sa aking? sarili/kasalanan/laman ko? $/at/para/araw
  god/lord/jesus/spirit you? has/have/is/was/are/really? touched/touches/touching me/us
  hinaplos/hinahaplos mo/niyo/ninyo/diyos/lord/panginoon ang? aking? puso
  do/did not want to? live without you/god/jesus
  live without you/god/jesus
  i? want/wants/wanted to live for you/god/jesus/christ/him/lord
  i? gusto ko mabuhay para sa inyo/iyo/diyos/kaniya/kanya/panginoon
  kill/crucify my/our/the? pride/flesh/ego/sin/sins/selfishness
  i? surrender/surrendered/surrendering/give/giving/offer/offering/lift my/our/this whole/entire? life to you/god/jesus/lord/him/christ
  verse/message/sermon/song/preaching beat/beats/hit/hits me up? in a good way
  help me forgive him/her/them/my $
  purpose/plan/plans/will for/in my/our life/lives
  is? my/our/the verse this/for/of/today
  touched by .. kindness/generosity/testimony/testimonies/message/story/song/worship/sermon/words
  hindi ko kaya kung/pag/kapag wala kayo/ikaw/ka
  suko/susuko/sumuko/sumusuko ako? sa inyo/iyo
  suko/susuko/sumuko/sumusuko ako? sa kagustuhan/kalooban/plano mo/niyo/ninyo
  suko/susuko/sumuko/sumusuko ako? sa kagustuhan/kalooban/plano ng/ni diyos/panginoon/lord/god
  until/til/till/to the? end of my life
  want to? be/go .. heaven someday $
  want to? be/go .. heaven one day $
  protect me/us from all/any/every? harm/evil/danger/sickness/temptation/temptations/accidents
  protect me/us from my/our enemy/enemies/fears/worries/temptations/sins/doubts
  nobody/no one knows the day/hour/future
  nobody/no one knows when he/jesus/you will? come/comes/return
  mawala ako sa landas/tamang/focus
  mawala ako sa daan mo/niyo
  no hope left but/except in? you/god/jesus/him/christ
  no hope left for/in our? team/country/government/politics
  no hope left people in
`

const AT_SCHOOL_AND_PLAY = `
  ${DREADED} will/is/are/was? going? to? kill/kills/killing me/us
  ${DREADED} .. trying to kill me/us
  killing/killed myself studying/working/reviewing/practicing
  killing myself over/with my/this/the? ${DREADED}
  papatayin/pinapatay ako/kami ng/ni ang? mga? ${DREADED}/panel/panelist/panelists
  mamatay/namatay/mamamatay ako? sa kaba/hiya/tawa/kilig/nerbyos/antok/${DREADED}
  bugbog/binugbog/nabugbog/nagpabugbog ako/kami/siya? sa/ng mga? ojt/duty/training/practice/${DREADED}
  bugbog sarado kami/ako sa/ng mga? deadline/deadlines/requirements/finals/trabaho/work/duty/training/practice/${DREADED}
  what is the? point of? this/that/these/my ${DREADED}/subject/homework
  hindi ko na kaya/kakayanin/kinakaya ang/yung/ung/iyong/to/tong/itong/sa? mga? ${DREADED}
  suko/susuko/sumuko ako? sa ${DREADED}
  ayaw ko sa ${DREADED}/basketball
  gusto ko matapos ang? lahat ng/ang mga? ${DREADED}/deliverables
  tatapusin ko ang? lahat ng/ang mga? ${DREADED}/deliverables/labada
  tatapusin ko ang/mga ${DREADED}/deliverables/labada
  nawalan/nawawalan/wala ako? .. pag asa/pagasa kay/sa ${DREADED}/crush $
  huli araw ko sa ojt/duty/office/klase/class/${DREADED}
  is my last day of/at/in/as my/the/our/a? ${DREADED}/school/class/classes/ojt/office/work/duty/camp/fasting/vacation/teaching/college/sem/semester/job/training
  hopeless/useless in/at/sa math/science/english/cooking/dancing/singing/love/sports/basketball/${DREADED}
  i? am/feel/feeling/felt hopeless/useless in/at/sa math/science/english/cooking/dancing/singing/love/sports/basketball/${DREADED}
  nag/nagcut cut? ako ang/ng/yung/ung? class/classes/klase/subject/subjects/hair/buhok/papel/cake
  forced/forcing/forces/force/made/makes me/us to? take/study up? nursing/accounting/law/engineering/medicine/education
  pinipilit/pinilit niya/nila? ako/kami? mag? aral/nursing/accounting/law/engineering
  pinipilit/pinilit niya/nila? ako/kami? kumuha/kumain ng nursing/accounting/law/engineering/gulay/course
  ${PERSON} .. beat/beats me/us in/at/by the/a/our/one/two? ${GAMES}/point/points/${MANY}
  beat/beats me/us in/at the/a/our? ${GAMES}
  beaten by .. ${FAMILY}/friend/friends/classmate/classmates/leader/coach/team/boys/them/him/her in/at the/a/our? ${GAMES}/finals/tournament $/haha/lol/again/but/so
  kicked out of/from/sa the/our/my/a? basketball/ml/volleyball/dance? team/game/gc/group/league/tournament/server/varsity/squad
  shoot/shot/shoots me a message/text/dm
  give/gave/giving up on/in? ml/social/basketball/this/that/my? game/level
`

const ABOUT_HEALTH = `
  took/swallowed/taking the/my/some/a? pills for my? headache/fever/cough/colds/flu/dengue/allergy/allergies/infection/cramps please/pray/praying/sana/$
  took/swallowed/taking the/my/these? pills the? doctor/doc/dentist/ob gave/prescribed me? please/pray/praying/sana/$
  doctor/doc gave/prescribed her/him/them sleeping pills because/so/to/for/$
  doctor/doc gave/prescribed my ${FAMILY} sleeping pills because/so/to/for/$
  needs/uses/takes sleeping pills to sleep/rest
  painless surgery/operation/delivery/labor/birth/procedure for/please/pray/$
  surgery/operation/delivery/labor/birth/procedure be/is? painless $
  painless ang/yung/ung operation/operasyon/surgery/panganganak .. ni/$
  nananakit/pananakit ang/yung/ung? mga? ${BODY}
  nanginginig ako/kami? sa lamig/ginaw/kaba/nerbyos/pagod
  i? feel/feeling/felt like dying of/from/after the/this/my/our? embarrassment/laughing/laughter/fever/flu/heat/cramps/pe/training/practice/workout/${DREADED}
  die/died/dying of/from laughing/laughter/embarrassment/kilig/boredom/curiosity
  care/cares/mind/notice? if? i? die laughing
  hurt/cut/injured/hurting/cutting ~myself/himself/herself while? playing/cooking/shaving/slicing/chopping/biking/dancing/running/gardening/skating
  hurt/cut/injured ~myself/himself/herself in/at/during/playing basketball/volleyball/practice/pe/training/game/gym/sports/kitchen
  cut ~myself/himself/herself off from
  nagsugat/nagsusugat ako .. sa eczema/allergy/basketball/bike
  nagsugat/nagsusugat ako .. kakalaro
  sleep/sleeps? well? and? not wake/wakes up every/late/early
  sleep/sleeps? well? and? not wake/wakes up at 1/2/3/4/5/midnight/night/dawn
  i? do/did/will/would? not want? to? wake up late/early
  i? do/did not want to wake up for class/church/${DREADED}
  i? do/did not want to wake up at 3/4/5/6/7/3am/4am/5am/6am/7am
  i? can not .. wake up for/early/on
  wife/ate/sister/aunt/tita/cousin/friend .. months/weeks pregnant
  hindi ako magising ng? maaga
  drug/substance/alcohol abuse
  life threatening
`

const EVERY_DAY = `
  ${TOLD_THEM} is/was/has/have/really? touched/touches/touching me/us
  ${PERSON} .. ${TOLD_THEM} is/was/has/have/really? touched/touches me/us
  ${PERSON} .. ${TOLD_THEM} and? it/that/which .. touched/touches/hit/hits me/us
  message/song/verse/sermon/preaching/lesson/lyrics is/was/has/really? hit/hits me/us
  ${PERSON} .. song/verse/sermon/preaching/lesson/lyrics is/was/has/really? hit/hits me/us
  touched by the/our/your/his/her/their/this/that/a/god? ${TOLD_THEM}/kindness $/and/that/of/from/about/last/during/yesterday/today/tonight/in
  touched by the/our/my? leaders/pastors/friends/moms/dads/teachers/speakers/classmates/parents/sisters/brothers ${TOLD_THEM}/kindness $/and/that/of/from/about/last/during/yesterday/today/tonight/in
  touched by .. ${FAMILY}/friend/friends/teacher/leader/pastor/coach/classmate/speaker ${TOLD_THEM}/kindness $/and/that/of/from/about/last/during/yesterday/today/tonight/in
  hurt by my? friend/friends/classmate/classmates words $/about/when
  hurt by what my? friend/friends/classmate/classmates/teacher/they/people said
  being? threatened by the? flood/floods/typhoon/bagyo/storm/landslide
  mom/mama/mommy/mother/nanay/lola/ate/sister .. came/comes in/into/to my room to pray
  nakakulong ako/kami sa? bahay/condo/kwarto? dahil/since/sa? sa? baha/bagyo/ulan/traffic/lockdown/quarantine
  papatayin/pinatay ko ang/yung/ung? ilaw/aircon/tv/wifi/cp/phone/lamok/ipis/daga/electricfan
  want/wants/wanted/ready? to? give/giving/gave up smoking/vaping/drinking/porn/sin/ml/coffee/softdrinks
  want/wants/wanted/ready? to? give/giving/gave up my/the/this/that/these/those phone/job/dream/dreams/habit/habits/sin/sins/vice/vices/addiction/course/sport/pride/seat/game
  want/wants/wanted? to? disappear from social/fb/facebook/ig/instagram/tiktok
  sinuntok/sinampal/hinampas ako ng realidad/katotohanan
  want/wants/wanted/need it/everything? to stop raining/flooding
  do/does/did not want to go on stage/vacation/trips
  do/does/did not want to go on a/an/the/this/that/my/our trip/date/vacation/stage/diet/retreat/outing/tour/mission/ride
  i? am/will? going? to? jump rope/ropes
  i? am/will? going? to? jump for joy
  end it with my? boyfriend/bf/girlfriend/gf/jowa
  want/wants/going? to? end it/this well/strong $
  i? am/will? going? to? jump into conclusions
  follow/follows/followed/following me on/sa fb/facebook/ig/instagram/tiktok/twitter/youtube/spotify
  hit/hits me up $/when/if
  my? father/dad/papa/daddy/mother/mom/mama/mommy left us/me when i was 1/2/3/4/5/6/7/8/9/10/11/12/one/two/three/four/five/six/seven/eight/nine/ten/young/little/small/baby
  patay ako kay/sa? mama/papa/nanay/tatay/mommy/daddy/ate/kuya/maam/sir/teacher/prof pag/kapag/kung bumagsak/bagsak ako
  my/our? knee/knees/back/leg/legs/feet/foot/arm/arms/shoulder/shoulders/ankle/neck/throat/voice hurt/hurts/aches after/from the/a/my/our? run/game/practice/training/class/exam/shift/trip/walk/hike/dance/workout/gym/singing/standing
  patay ako kay/sa? mama/papa/nanay/tatay/mommy/daddy/ate/kuya/maam/sir/teacher/prof pag/kapag/kung nalaman/nakita niya? .. grades/grade/card/score/scores/baon/bagsak
  ayaw ko sa? school/subject/course/section/klase to/ito $
  they/hospital/doctor/doctors let/lets/letting him/her/them/us/lola/lolo/mama/papa/mom/dad go home
  he/she/they hit/hits me up on/in/sa messenger/ig/instagram/fb/facebook/tiktok/chat/dm/text
  itinali/tinali/ikinulong/kinulong ni ${THEM} .. aso/pusa/manok/kambing/dog/cat/buhok/bike
  think/thinking/thought .. ending my? relationship/friendship/contract
  gusto ko mawala ang/yung/ung/iyong/tong/itong
  gusto ko mawala sakit/kaba/takot ko/ng/ni
  naiilang ako? kay/sa crush
  thank you for not leave me alone $
  cry every night because i miss my/him/her/them
  ayaw ko mag aral ngayon/muna
  hindi ako/kami susuko/sumuko/magpapatalo
  mabuti/buti at? hindi ~mamatay
  ang/yung/ung nag? sumbong
  pag ari niya/ko/mo
  my hands in/under/inside my pocket/pockets
  in danger of failing/losing/missing
  violent storm/typhoon/winds/reaction
`

/**
 * What people say all the time and don't mean. It only excuses a serious phrase
 * when it names every word of that one: whoever does it, too (sounds-serious.ts).
 * So a line has the harmless thing itself in it, and never ends on a word that
 * anything could come after: "cut myself in" would excuse the bathroom.
 */
export const FINE = [IN_CHURCH, AT_SCHOOL_AND_PLAY, ABOUT_HEALTH, EVERY_DAY].join("\n")

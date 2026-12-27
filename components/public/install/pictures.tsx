import { OurIcon } from "@/components/public/install/our-icon"

/**
 * What to look for on somebody's screen, drawn the way it looks there. All of it
 * is gray, except for the one thing to tap.
 */
const INK = "#1F2B4D"
const SUN = "#FFC53D"
const GRAY = "#7C84A3"
const SOFT = "#EFE8D6"
const [WIDTH, HEIGHT] = [160, 136]

/** One end of a phone. Which end it is says where to look. */
function Screen({ end, children }: { end: "top" | "bottom"; children: React.ReactNode }) {
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full rounded-xl border-2 border-edge bg-muted" aria-hidden="true">
      <rect x={12} y={end === "top" ? 10 : -40} width={136} height={HEIGHT + 30} rx={18} fill="#fff" stroke={INK} strokeWidth={2.5} />
      {children}
      {end === "bottom" && <path d="M62 121h36" stroke={GRAY} strokeWidth={3} strokeLinecap="round" />}
    </svg>
  )
}

/** The thing to tap: yellow, with the shadow our own buttons have. */
function Press({ x, y, width, height = 22, children }: { x: number; y: number; width: number; height?: number; children: React.ReactNode }) {
  const box = { width, height, rx: Math.min(height / 2, 9) }
  return (
    <>
      <rect x={x + 2} y={y + 2} {...box} fill={INK} />
      <rect x={x} y={y} {...box} fill={SUN} stroke={INK} strokeWidth={2} />
      {children}
    </>
  )
}

/** Something else that's there, without saying what. */
const Line = ({ x, y, width }: { x: number; y: number; width: number }) => (
  <path d={`M${x} ${y}h${width}`} stroke={SOFT} strokeWidth={6} strokeLinecap="round" />
)
const Pill = ({ x, y, width, height = 18 }: { x: number; y: number; width: number; height?: number }) => (
  <rect x={x} y={y} width={width} height={height} rx={height / 2} fill={SOFT} />
)

/** In the one font they were measured in, whatever look the page has. Everybody has it: our icon is in it. */
function Words({ x, y, quiet, children }: { x: number; y: number; quiet?: boolean; children: string }) {
  return (
    <text x={x} y={y} fontSize={11.5} fontWeight={800} fontFamily="var(--font-youth)" fill={quiet ? GRAY : INK}>
      {children}
    </text>
  )
}

/** Drawn around its middle, 16 across. */
function Icon({ x, y, path, quiet, dots }: { x: number; y: number; path?: string; quiet?: boolean; dots?: "row" | "column" }) {
  const color = quiet ? GRAY : INK
  return (
    <g transform={`translate(${x} ${y})`} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {path && <path d={path} />}
      {dots && [-5, 0, 5].map((at) => <circle key={at} cx={dots === "row" ? at : 0} cy={dots === "row" ? 0 : at} r={1.8} fill={color} stroke="none" />)}
    </g>
  )
}
const SHARE = "M-3 -2H-6V7H6V-2H3M0 3V-8M-3.5 -4.5L0 -8L3.5 -4.5"
const BACK = "M2.5 -5L-2.5 0L2.5 5"
const NEXT = "M-2.5 -5L2.5 0L-2.5 5"
const BOOK = "M0 -4C-2 -6 -5 -6 -7 -5V5C-5 4 -2 4 0 6C2 4 5 4 7 5V-5C5 -6 2 -6 0 -4V6"
const TABS = "M-6 -3H3V6H-6ZM-3 -3V-6H6V3H3"
const HOUSE = "M-6 0L0 -6L6 0M-4 -1V6H4V-1"
const LINES = "M-6 -5H6M-6 0H6M-6 5H6"
const CLOSE = "M-4 -4L4 4M4 -4L-4 4"

/** The bar at the bottom of Safari, with Share in the middle of it. */
export const ShareAtTheBottom = () => (
  <Screen end="bottom">
    <Line x={26} y={14} width={84} />
    <Line x={26} y={30} width={104} />
    <Line x={26} y={46} width={60} />
    <Pill x={24} y={62} width={112} />
    <Icon x={33} y={100} path={BACK} quiet />
    <Icon x={56} y={100} path={NEXT} quiet />
    <Press x={66} y={86} width={28} height={27}>
      <Icon x={80} y={100} path={SHARE} />
    </Press>
    <Icon x={106} y={100} path={BOOK} quiet />
    <Icon x={128} y={100} path={TABS} quiet />
  </Screen>
)

/** Safari since iOS 26: three dots, and Share in what they open. */
export const DotsThenShare = () => (
  <Screen end="bottom">
    <rect x={50} y={10} width={88} height={62} rx={12} fill="#fff" stroke={GRAY} strokeWidth={1.5} />
    <Press x={55} y={16} width={76}>
      <Icon x={68} y={27.5} path={SHARE} />
      <Words x={81} y={31}>
        Share
      </Words>
    </Press>
    <Line x={64} y={51} width={52} />
    <Line x={64} y={62} width={38} />
    <circle cx={33} cy={97} r={12} fill={SOFT} />
    <Icon x={33} y={97} path={BACK} quiet />
    <Pill x={50} y={85} width={58} height={24} />
    <Press x={114} y={85} width={25} height={24}>
      <Icon x={126.5} y={97} dots="row" />
    </Press>
  </Screen>
)

/** The bar at the top, with Share beside the address. */
export const ShareAtTheTop = () => (
  <Screen end="top">
    <Pill x={24} y={26} width={86} height={22} />
    <Press x={114} y={23} width={27} height={27}>
      <Icon x={127.5} y={37} path={SHARE} />
    </Press>
    <Line x={28} y={72} width={100} />
    <Line x={28} y={88} width={84} />
    <Line x={28} y={104} width={100} />
    <Line x={28} y={120} width={48} />
  </Screen>
)

/** What Share opens, further down. */
export const AddToHomeScreen = () => (
  <Screen end="bottom">
    <path d="M13.5 24a14 14 0 0 1 14 -14h105a14 14 0 0 1 14 14" fill="none" stroke={GRAY} strokeWidth={1.5} />
    <path d="M70 18h20" stroke={SOFT} strokeWidth={4} strokeLinecap="round" />
    <Line x={28} y={38} width={58} />
    <Icon x={130} y={38} path={BOOK} quiet />
    <Line x={28} y={60} width={74} />
    <Icon x={130} y={60} path={TABS} quiet />
    <Press x={18} y={76} width={123} height={27}>
      <Words x={26} y={93.5}>
        Add to Home Screen
      </Words>
    </Press>
  </Screen>
)

/** The last question on an iPhone. */
export const TapAdd = () => (
  <Screen end="top">
    <Words x={26} y={42} quiet>
      Cancel
    </Words>
    <Press x={97} y={26} width={42} height={24}>
      <Words x={106} y={42}>
        Add
      </Words>
    </Press>
    <path d="M14 62h132" stroke={SOFT} strokeWidth={2} />
    <OurIcon x={26} y={76} size={36} />
    <Words x={72} y={91}>
      CTJ Marikina
    </Words>
    <Line x={74} y={104} width={54} />
  </Screen>
)

/** Android's three dots, beside the address at the top. */
export const DotsAtTheTop = () => (
  <Screen end="top">
    <Icon x={32} y={38} path={HOUSE} quiet />
    <Pill x={46} y={27} width={62} height={22} />
    <Press x={114} y={25} width={26} height={26}>
      <Icon x={127} y={38} dots="column" />
    </Press>
    <Line x={28} y={74} width={100} />
    <Line x={28} y={90} width={84} />
    <Line x={28} y={106} width={100} />
    <Line x={28} y={122} width={48} />
  </Screen>
)

/** The bar at the bottom of Samsung's browser and of Edge, with the menu at the end or in the middle. */
export const MenuAtTheBottom = ({ middle }: { middle?: boolean }) => (
  <Screen end="bottom">
    <Line x={26} y={14} width={84} />
    <Line x={26} y={30} width={104} />
    <Line x={26} y={46} width={60} />
    <Line x={26} y={62} width={92} />
    <path d="M14 80h132" stroke={SOFT} strokeWidth={2} />
    <Icon x={33} y={99} path={BACK} quiet />
    <Icon x={56} y={99} path={NEXT} quiet />
    <Icon x={middle ? 106 : 81} y={99} path={HOUSE} quiet />
    <Icon x={middle ? 128 : 104} y={99} path={TABS} quiet />
    <Press x={middle ? 67 : 114} y={86} width={26} height={26}>
      <Icon x={middle ? 80 : 127} y={99} path={LINES} />
    </Press>
  </Screen>
)

/** A menu with the words to look for. */
export const InTheMenu = ({ words }: { words: string }) => (
  <Screen end="top">
    <rect x={18} y={20} width={124} height={132} rx={10} fill="#fff" stroke={GRAY} strokeWidth={1.5} />
    <Line x={32} y={38} width={56} />
    <Line x={32} y={56} width={76} />
    <Press x={21} y={70} width={116} height={26}>
      <Words x={28} y={87}>
        {words}
      </Words>
    </Press>
    <Line x={32} y={114} width={64} />
    <Line x={32} y={130} width={48} />
  </Screen>
)

/** The last question on Android. */
export const LastQuestion = ({ words }: { words: string }) => (
  <Screen end="bottom">
    <Line x={26} y={10} width={84} />
    <rect x={20} y={28} width={120} height={78} rx={12} fill="#fff" stroke={GRAY} strokeWidth={1.5} />
    <OurIcon x={30} y={36} size={26} />
    <Words x={64} y={53}>
      CTJ Marikina
    </Words>
    <Words x={30} y={91} quiet>
      Cancel
    </Words>
    <Press x={82} y={75} width={50} height={24}>
      <text x={107} y={91} fontSize={11.5} fontWeight={800} fill={INK} textAnchor="middle">
        {words}
      </text>
    </Press>
  </Screen>
)

/** The browser inside Messenger: a way out of it, behind the three dots. */
export const OpenElsewhere = ({ words, apple }: { words: string; apple?: boolean }) => (
  <Screen end="top">
    <Icon x={30} y={37} path={CLOSE} quiet />
    <Line x={48} y={37} width={48} />
    <Press x={114} y={24} width={26} height={26}>
      <Icon x={127} y={37} dots={apple ? "row" : "column"} />
    </Press>
    <rect x={22} y={58} width={118} height={92} rx={10} fill="#fff" stroke={GRAY} strokeWidth={1.5} />
    <Press x={27} y={65} width={106} height={26}>
      <Words x={36} y={82}>
        {words}
      </Words>
    </Press>
    <Line x={38} y={107} width={64} />
    <Line x={38} y={124} width={46} />
  </Screen>
)

/** An address, typed into another browser. */
export const TypeIt = ({ address }: { address: string }) => (
  <Screen end="top">
    <Press x={22} y={28} width={116} height={28}>
      <text x={80} y={46} fontSize={address.length > 22 ? 8.5 : 10.5} fontWeight={800} fill={INK} textAnchor="middle">
        {address}
      </text>
    </Press>
    <Line x={28} y={80} width={100} />
    <Line x={28} y={96} width={84} />
    <Line x={28} y={112} width={100} />
  </Screen>
)

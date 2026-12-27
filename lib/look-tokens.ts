/**
 * The colors and measures of the two looks, by day and at night. This is the
 * place to change one. tailwind.config.ts turns them into the variables that
 * every class goes by, and tests/lib/look-tokens.test.ts measures each pair that
 * is read together with the WCAG 2.1 formula.
 *
 * "Barkada" is a rubber shoe: sunshine, thick outlines, and a sole for every
 * event. "Young adult" is what goes with a suit: navy, tan and a thin line, and
 * an upper with its stitches and punched holes. docs/design-tokens.md says more.
 *
 * A color is "#RRGGBB", or the name of another one.
 */
export type Colors = Record<ColorName, string>
type ColorName = keyof typeof BARKADA_DAY

const INK = "#1F2B4D"
const SUNSHINE = "#FFC53D"

export const BARKADA_DAY = {
  background: "#FFFDF6", // paper
  foreground: INK,
  card: "#FFFFFF",
  "card-foreground": "foreground",
  popover: "card",
  "popover-foreground": "foreground",
  /** A fill only, never a line or text on light. */
  primary: SUNSHINE,
  "primary-foreground": INK,
  "primary-hover": "#FFD166",
  secondary: "#FFF3D1", // cream
  "secondary-foreground": "foreground",
  muted: "#F5EEDC",
  "muted-foreground": "#56618A", // slate
  accent: "#B23F17", // links
  "accent-foreground": "#FFFFFF",
  coral: "#C74A1F",
  destructive: "#B3261E",
  "destructive-foreground": "#FFFFFF",
  /** Softer outlines, and what can be chosen. */
  border: "#7C84A3",
  input: "foreground",
  ring: "foreground",
  /** "Present", and nothing else. */
  leaf: "#A6DDB0",
  "leaf-deep": "#17633A",
  river: "#B9DDF0", // Youth
  leather: "#E7C08D", // Young adults
  sky: "#3D6BD9", // charts
  disabled: "#EFE8D6",
  /** Second in line, and rules, on an ink surface. */
  "on-ink": "#C3C9DD",
  "ink-line": "#33426E",
  /** Second in line on a chip that's chosen. */
  "on-chosen": "on-ink",
  /** What holds things together: a panel, a picture, a bar. An outline that says something is ink. */
  edge: "foreground",
  "button-edge": "foreground",
  /** The main button. */
  action: "primary",
  "action-foreground": "primary-foreground",
  "action-hover": "primary-hover",
  "action-edge": "foreground",
  "destructive-edge": "foreground",
  /** The laces and their holes, and the tick in a box. */
  cord: "coral",
  eyelet: "primary",
  tick: "primary",
  /** The shadow of what can be pressed, and what a sheet lays over the page. */
  pop: "foreground",
  scrim: INK,
}

export const YOUNG_ADULT_DAY: Colors = {
  ...BARKADA_DAY,
  background: "#F8FAFC", // shirt white
  foreground: "#172036",
  primary: "#ECD3B1", // tan: the current tab, a new tag. Never the main button
  "primary-foreground": "#172036",
  "primary-hover": "#F3E0C7",
  secondary: "#ECF1F8", // oxford cloth
  muted: "#E9ECF2",
  "muted-foreground": "#565E71",
  accent: "#254C93", // oxford blue
  coral: "#762E33", // cordovan
  border: "#7B8699",
  input: "border",
  ring: "accent",
  leaf: "#C7E6D4",
  "leaf-deep": "#1A5B3B",
  river: "#CFE0F1",
  leather: "primary",
  sky: "#3B69BA",
  disabled: "#E3E7ED",
  "on-ink": "#BEC6DA",
  "ink-line": "#323F5D",
  edge: "#D6DDE5",
  "button-edge": "#B7BFCD",
  action: "#1C2A4A", // navy
  "action-foreground": "#FFFFFF",
  "action-hover": "#2B3A64",
  "action-edge": "action",
  "destructive-edge": "destructive",
  tick: "#FFFFFF",
  scrim: "#172036",
}

const NIGHT = "#111A2C"
export const BARKADA_NIGHT: Colors = {
  ...BARKADA_DAY,
  background: NIGHT,
  foreground: "#FCF6E8",
  card: "#1B253B",
  secondary: "#27304E",
  muted: "#272E48",
  "muted-foreground": "#AAB3CF",
  accent: "#F7A07E",
  "accent-foreground": NIGHT,
  coral: "#E77B4B",
  destructive: "#FA978A",
  "destructive-foreground": NIGHT,
  border: "#7F88A8",
  input: "#A0A9C6",
  ring: "primary",
  leaf: "#2B5F43",
  "leaf-deep": "#9CDDAE",
  river: "#2F556F",
  leather: "#6F5334",
  sky: "#8FB0FF",
  disabled: "#283043",
  "on-chosen": "#56618A",
  edge: "#546289",
  "button-edge": "#7B87AB",
  "action-edge": "primary",
  "destructive-edge": "destructive",
  tick: NIGHT,
  pop: "#050914",
  scrim: "#040711",
}

const EVENING = "#10141E"
export const YOUNG_ADULT_NIGHT: Colors = {
  ...YOUNG_ADULT_DAY,
  background: EVENING,
  foreground: "#EBEFF4",
  card: "#1B202D",
  primary: "#DDC19C",
  "primary-foreground": "#141B2F",
  "primary-hover": "#E7D2B6",
  secondary: "#252C3C",
  muted: "#282F3E",
  "muted-foreground": "#A1AABA",
  accent: "#92BEF6",
  "accent-foreground": EVENING,
  coral: "#D1757B",
  destructive: "#F79A8F",
  "destructive-foreground": EVENING,
  border: "#7A8495",
  leaf: "#285240",
  "leaf-deep": "#99D6B4",
  river: "#324A67",
  leather: "#645037",
  sky: "#7DAEF2",
  disabled: "#252A37",
  "on-chosen": "#565E71",
  edge: "#343C4C",
  "button-edge": "#566072",
  // A navy button would be gone at night.
  action: "#ECD3B1",
  "action-foreground": "#141B2F",
  "action-hover": "#F3E0C7",
  tick: EVENING,
  pop: "#03060C",
  scrim: "#04060C",
}

/** What's on an ink surface goes by the day's colors at night too. Only the ink itself is darker than the page, with an edge that shows. */
export const INK_AT_NIGHT = {
  barkada: { foreground: "#090F1F", edge: "ink-line" },
  "young adult": { foreground: "#0A0D15", edge: "ink-line" },
}

/** Navy on ink would be gone as well. There the main button is tan. */
export const YOUNG_ADULT_ON_INK = { action: "primary", "action-foreground": "primary-foreground", "action-hover": "primary-hover", "action-edge": "primary" }

export const BARKADA_SHAPE = {
  line: "2px",
  "line-bold": "4px",
  "r-sm": "6px",
  "r-md": "8px",
  "r-lg": "12px",
  "r-xl": "14px",
  "r-2xl": "20px",
  "r-button": "40px",
  press: "3px",
  "press-scale": "1",
  "w-medium": "500",
  "w-semibold": "600",
  "w-bold": "700",
  "w-extrabold": "800",
  "w-black": "900",
}

export const YOUNG_ADULT_SHAPE: typeof BARKADA_SHAPE = {
  line: "1px",
  "line-bold": "2px",
  "r-sm": "5px",
  "r-md": "7px",
  "r-lg": "9px",
  "r-xl": "11px",
  "r-2xl": "14px",
  "r-button": "11px",
  press: "0px",
  "press-scale": "0.985",
  // Instrument Sans is drawn darker than Gabarito, and 700 is its most.
  "w-medium": "430",
  "w-semibold": "540",
  "w-bold": "590",
  "w-extrabold": "620",
  "w-black": "670",
}

/** '#FFC53D' as '42.1 100% 62%', so that a class can still make it see-through. */
export function asHsl(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)]
  const [light, far] = [(max + min) / 2, max - min]
  const strong = far === 0 ? 0 : far / (1 - Math.abs(2 * light - 1))
  const turn = far === 0 ? 0 : max === r ? ((g - b) / far + 6) % 6 : max === g ? (b - r) / far + 2 : (r - g) / far + 4
  const f = (n: number) => String(Math.round(n * 10) / 10)
  return `${f(turn * 60)} ${f(strong * 100)}% ${f(light * 100)}%`
}

/** As CSS: { "--primary": "42.1 100% 62%", "--action": "var(--primary)" } */
export const asVariables = (colors: Record<string, string>) =>
  Object.fromEntries(Object.entries(colors).map(([name, color]) => [`--${name}`, color.startsWith("#") ? asHsl(color) : `var(--${color})`]))
export const asMeasures = (shape: Record<string, string>) => Object.fromEntries(Object.entries(shape).map(([name, size]) => [`--${name}`, size]))

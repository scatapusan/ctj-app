import type { Config } from "tailwindcss"
import defaultTheme from "tailwindcss/defaultTheme"
import plugin from "tailwindcss/plugin"
import {
  asMeasures,
  asVariables,
  BARKADA_DAY,
  BARKADA_NIGHT,
  BARKADA_SHAPE,
  INK_AT_NIGHT,
  YOUNG_ADULT_DAY,
  YOUNG_ADULT_NIGHT,
  YOUNG_ADULT_ON_INK,
  YOUNG_ADULT_SHAPE,
} from "./lib/look-tokens"

const YOUNG_ADULT = '[data-look="young-adult"]'
const DARK = '[data-mode="dark"]'
/** The two looks, by day and at night. Paper stays white, whatever is on the screen. */
const looks = plugin(({ addBase, addUtilities, addVariant }) => {
  addBase({
    ":root": { ...asVariables(BARKADA_DAY), ...asMeasures(BARKADA_SHAPE) },
    [YOUNG_ADULT]: { ...asVariables(YOUNG_ADULT_DAY), ...asMeasures(YOUNG_ADULT_SHAPE) },
    "@media screen": { [DARK]: asVariables(BARKADA_NIGHT), [YOUNG_ADULT + DARK]: asVariables(YOUNG_ADULT_NIGHT) },
  })
  // Classes, so that `max-lg:on-ink` works: the door's bar is only ink on a phone. `by-day` is for what has to stay
  // dark on white, or no camera can read it.
  addUtilities({
    "@media screen": {
      [`${DARK} .by-day`]: asVariables(BARKADA_DAY),
      [`${YOUNG_ADULT}${DARK} .by-day`]: asVariables(YOUNG_ADULT_DAY),
      [`${DARK} .on-ink`]: asVariables({ ...BARKADA_DAY, ...INK_AT_NIGHT.barkada }),
      [`${YOUNG_ADULT}${DARK} .on-ink`]: asVariables({ ...YOUNG_ADULT_DAY, ...INK_AT_NIGHT["young adult"] }),
    },
    [`${YOUNG_ADULT} .on-ink, ${YOUNG_ADULT}${DARK} .on-ink`]: asVariables(YOUNG_ADULT_ON_INK),
  })
  // The app's one focus rule (globals.css), for a card around a radio that nobody sees. In one class, because
  // tailwind-merge takes 'outline outline-[3px]' for two widths, keeps the second, and then there's no line at all.
  addUtilities({ ".focused": { outline: "3px solid hsl(var(--ring))", outlineOffset: "2px" } })
  // For the few things that no variable can say.
  addVariant("ya", `${YOUNG_ADULT} &`)
  addVariant("night", `@media screen { ${DARK} & }`)
  // For the big screen, where everything goes by the screen. The other widths go by the letters, and nobody scrolls a TV down to the code.
  addVariant("tv", "@media (min-width: 1024px)")
  addVariant("max-tv", "@media not all and (min-width: 1024px)")
})

const token = (name: string) => `hsl(var(--${name}))`
/** Phones that stopped at Chrome 107 don't know dvh, and use the first of the two. Tailwind takes a list; its types don't say so. */
const height = (percent: number) => [`${percent}vh`, `${percent}dvh`] as unknown as string

/**
 * Tailwind's own steps, in px instead of rem. For whoever has very big letters
 * the letters grow, and the room around them doesn't: with that twice as big as
 * well, a phone had almost no room left for the letters.
 */
const spacing = Object.fromEntries(
  Object.entries(defaultTheme.spacing).map(([step, size]) => [step, size.endsWith("rem") ? `${parseFloat(size) * 16}px` : size]),
)

const config: Config = {
  content: ["./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}"],
  theme: {
    // Where there's room for a second column. The usual widths, by the size of the letters: whoever has theirs twice as
    // big in the browser's settings gets the page of a narrower screen, and not two columns with half a word in each.
    screens: { sm: "40em", md: "48em", lg: "64em", xl: "80em", "2xl": "96em" },
    spacing,
    // The whole radius scale, smallest to largest. It used to run backwards
    // (lg was rounder than xl), so boxes inside a card were rounder than the
    // card. Rule of thumb: inner radius = outer radius minus the gap.
    // Each look has its own: lib/look-tokens.ts.
    borderRadius: {
      none: "0",
      sm: "var(--r-sm)", // checkbox, tags
      md: "var(--r-md)",
      lg: "var(--r-lg)", // rows inside a panel
      xl: "var(--r-xl)", // fields, list rows
      "2xl": "var(--r-2xl)", // panels, the pass
      button: "var(--r-button)",
      full: "9999px",
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      fontSize: {
        // The floor. Nothing smaller: it is unreadable on the phones people use.
        xs: ["0.75rem", { lineHeight: "1rem" }],
      },
      fontWeight: {
        medium: "var(--w-medium)",
        semibold: "var(--w-semibold)",
        bold: "var(--w-bold)",
        extrabold: "var(--w-extrabold)",
        black: "var(--w-black)",
      },
      borderWidth: { 2: "var(--line)", 4: "var(--line-bold)" },
      /** How far a button goes down when it's pressed, and how much smaller it gets. */
      translate: { press: "var(--press)" },
      scale: { press: "var(--press-scale)" },
      borderColor: {
        /** What holds something together: a panel, a picture, a bar. An outline that says something is in `foreground`. */
        edge: token("edge"),
        "action-edge": token("action-edge"),
        "destructive-edge": token("destructive-edge"),
        "button-edge": token("button-edge"),
      },
      colors: {
        /** The main button. */
        action: { DEFAULT: token("action"), foreground: token("action-foreground"), hover: token("action-hover") },
        border: token("border"),
        input: token("input"),
        ring: token("ring"),
        background: token("background"),
        foreground: token("foreground"),
        primary: {
          DEFAULT: token("primary"),
          foreground: token("primary-foreground"),
          hover: token("primary-hover"),
        },
        secondary: {
          DEFAULT: token("secondary"),
          foreground: token("secondary-foreground"),
        },
        destructive: {
          DEFAULT: token("destructive"),
          foreground: token("destructive-foreground"),
        },
        muted: {
          DEFAULT: token("muted"),
          foreground: token("muted-foreground"),
        },
        accent: {
          DEFAULT: token("accent"),
          foreground: token("accent-foreground"),
        },
        popover: {
          DEFAULT: token("popover"),
          foreground: token("popover-foreground"),
        },
        card: {
          DEFAULT: token("card"),
          foreground: token("card-foreground"),
        },
        coral: token("coral"),
        leaf: { DEFAULT: token("leaf"), deep: token("leaf-deep") },
        river: token("river"),
        leather: token("leather"),
        sky: token("sky"),
        disabled: token("disabled"),
        "on-ink": token("on-ink"),
        "on-chosen": token("on-chosen"),
        "ink-line": token("ink-line"),
        tick: token("tick"),
        scrim: token("scrim"),
      },
      gridTemplateColumns: {
        /** Two side by side, also on a small phone. One below the other when someone's letters are too big for that. */
        two: "repeat(auto-fit, minmax(min(100%, max(7.5rem, 50% - 8px)), 1fr))",
      },
      height: { dvh: height(100) },
      minHeight: { dvh: height(100) },
      maxHeight: { sheet: height(92), "sheet-desk": height(86), photo: height(70) },
      transitionDuration: {
        press: "var(--t-press)",
        ui: "var(--t-ui)",
      },
    },
  },
  plugins: [looks],
}
export default config

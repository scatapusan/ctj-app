import type { Config } from "tailwindcss"
import defaultTheme from "tailwindcss/defaultTheme"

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
    borderRadius: {
      none: "0",
      sm: "6px", // checkbox, tags
      md: "8px",
      lg: "12px", // rows inside a panel
      xl: "14px", // fields, list rows
      "2xl": "20px", // panels, the pass
      full: "9999px", // buttons
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      fontSize: {
        // The floor. Nothing smaller: it is unreadable on the phones people use.
        xs: ["0.75rem", { lineHeight: "1rem" }],
      },
      colors: {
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
        "ink-line": token("ink-line"),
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
}
export default config

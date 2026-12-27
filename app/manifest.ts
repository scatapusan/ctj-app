import type { MetadataRoute } from "next"

const png = (src: string, size: number) => ({ src, sizes: `${size}x${size}`, type: "image/png" })
/** Under a long press on the icon. Phones show three or four, from the top. */
const shortcut = (name: string, url: string, icon: string) => ({ name, url, icons: [png(`/shortcut-${icon}.png`, 192)] })
/** Shown by Android while it asks whether to install. Made in the demo: nobody in them is real. */
const picture = (file: string, label: string) => ({
  src: `/pictures/${file}.png`,
  sizes: "720x1440",
  type: "image/png",
  form_factor: "narrow" as const,
  label,
})

/** What makes it an app: its own icon and name, and no browser around it. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    // Phones know the app by this. Another one would be another app beside the old one.
    id: "/",
    name: "CTJCC Marikina Youth & Young Adults",
    short_name: "CTJ Marikina",
    description: "What's on, this week's lesson, the whole Bible and your own page. The app of the youth and young adults of CTJCC Marikina.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FFFDF6",
    theme_color: "#FFFDF6",
    lang: "en-PH",
    categories: ["education", "lifestyle", "books"],
    icons: [
      png("/icon-192.png", 192),
      png("/icon-512.png", 512),
      // These two go to the edge, so that phones can cut any shape out of them.
      { ...png("/icon-maskable-192.png", 192), purpose: "maskable" },
      { ...png("/icon-maskable-512.png", 512), purpose: "maskable" },
      // Only its shape, for phones that give every icon the same color.
      { ...png("/icon-one-color-512.png", 512), purpose: "monochrome" },
    ],
    shortcuts: [
      shortcut("I'm here", "/attend?here=1", "here"),
      shortcut("Bible", "/bible", "bible"),
      shortcut("This week's lesson", "/study", "lesson"),
      shortcut("The door (leaders)", "/admin/checkin", "door"),
    ],
    screenshots: [
      picture("home", "What's on, and coming up"),
      picture("lesson", "This week's lesson"),
      picture("bible", "The whole Bible, without signal too"),
      picture("study", "Lessons and reading plans"),
    ],
    // Never a second one beside the one that's open. in-the-app.tsx takes a shortcut to its page.
    launch_handler: { client_mode: ["focus-existing", "auto"] },
  }
}

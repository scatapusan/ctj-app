import type { MetadataRoute } from "next"

/** "Add to Home Screen" gives the app its own icon and no browser bar. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CTJCC Marikina Youth & Young Adults",
    short_name: "CTJ Marikina",
    description: "Check in, see what's coming up, and sign up for retreats.",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFDF6",
    theme_color: "#FFFDF6",
    lang: "en-PH",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Check in", url: "/attend" },
      { name: "The door (leaders)", url: "/admin/checkin" },
    ],
  }
}

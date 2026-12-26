import type { Metadata } from "next"

/** A page's title and a line about it, in the browser's tab and in the group chat. */
export const linkPreview = (title: string, description: string): Metadata => ({
  title,
  description,
  // Naming any of these replaces the front page's, all of them at once.
  openGraph: { type: "website", siteName: "CTJCC Marikina", locale: "en_PH", title, description },
})

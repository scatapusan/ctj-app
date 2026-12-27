import type { Metadata, Viewport } from "next"
import localFont from "next/font/local"
import { catchInstallPrompt } from "@/components/public/install/catch-prompt"
import { InTheApp } from "@/components/public/install/in-the-app"
import { LostFilesBar, watchForLostFiles } from "@/components/public/lost-files"
import { KeepPages } from "@/components/public/offline/keep-pages"
import { bearTranslating } from "@/components/public/translated"
import { Toaster } from "@/components/ui/toaster"
import { siteUrl } from "@/lib/site"
import "./globals.css"

// Self-hosted (34 KB variable woff2) — no Google Fonts request at build or
// runtime, which matters on weak connections.
const gabarito = localFont({
  src: "./fonts/Gabarito-Variable.woff2",
  variable: "--font-sans",
  weight: "400 900",
  display: "swap",
})

const description = "Check in, see what's coming up, and sign up for retreats. Youth and Young Adults of Come To Jesus Community Church of Marikina."

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: "CTJCC Marikina · Youth & Young Adults", template: "%s · CTJCC Marikina" },
  description,
  applicationName: "CTJ Marikina",
  appleWebApp: { capable: true, title: "CTJ Marikina", statusBarStyle: "default" },
  // Next only writes the new name for this. An iPhone needs the old one before it shows our picture while the app starts.
  other: { "apple-mobile-web-app-capable": "yes" },
  formatDetection: { telephone: false },
  openGraph: {
    type: "website",
    siteName: "CTJCC Marikina",
    locale: "en_PH",
    title: "CTJCC Marikina · Youth & Young Adults",
    description,
  },
  twitter: { card: "summary_large_image" },
}

export const viewport: Viewport = {
  themeColor: "#FFFDF6",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-PH">
      <head>
        <script dangerouslySetInnerHTML={{ __html: `${watchForLostFiles};${catchInstallPrompt};${bearTranslating}` }} />
      </head>
      <body className={`${gabarito.variable} font-sans`}>
        <LostFilesBar />
        {children}
        <Toaster />
        <KeepPages />
        <InTheApp />
      </body>
    </html>
  )
}

import {
  AddToHomeScreen,
  DotsAtTheTop,
  DotsThenShare,
  InTheMenu,
  LastQuestion,
  MenuAtTheBottom,
  OpenElsewhere,
  ShareAtTheBottom,
  ShareAtTheTop,
  TapAdd,
  TypeIt,
} from "@/components/public/install/pictures"
import type { Phone } from "@/components/public/install/this-phone"

interface Step {
  picture: React.ReactNode
  words: React.ReactNode
  /** For when it looks a little different. */
  or?: string
}
export interface Way {
  /** How people would say what they're holding, to choose it from a list. */
  name: string
  steps: Step[]
  /** It can't be done in this browser, or not for sure, and the address helps to get to another one. */
  elsewhere?: "opens there" | "copy the address"
}

const B = ({ children }: { children: string }) => <strong className="font-black">{children}</strong>

const ADD_ON_AN_IPHONE: Step[] = [
  {
    picture: <AddToHomeScreen />,
    words: (
      <>
        Scroll down, and tap <B>Add to Home Screen</B>.
      </>
    ),
  },
  {
    picture: <TapAdd />,
    words: (
      <>
        Tap <B>Add</B>, at the top.
      </>
    ),
    // Since iOS 26. Without it, the icon only opens Safari.
    or: "Do you see Open as Web App? Leave it on.",
  },
]

const ask = (words: string): Step => ({
  picture: <LastQuestion words={words} />,
  words: (
    <>
      Tap <B>{words}</B>.
    </>
  ),
})

const inTheMenu = (words: string, or?: string): Step => ({
  picture: <InTheMenu words={words} />,
  words: (
    <>
      Tap <B>{words}</B>.
    </>
  ),
  or,
})

/** Every phone and browser we know, in the order people have them. */
export const waysFor = (address: string): Record<Exclude<Phone, "laptop">, Way> => ({
  "android-chrome": {
    name: "Android phone, in Chrome",
    steps: [
      { picture: <DotsAtTheTop />, words: "Tap the three dots, at the top." },
      inTheMenu("Add to Home screen", "It can also say Install app."),
      ask("Install"),
    ],
  },
  "iphone-safari": {
    name: "iPhone, in Safari",
    steps: [
      {
        picture: <ShareAtTheBottom />,
        words: (
          <>
            Tap <B>Share</B>, at the bottom.
          </>
        ),
        or: "No bar there? Scroll up a little.",
      },
      ...ADD_ON_AN_IPHONE,
    ],
  },
  "iphone-safari-26": {
    name: "iPhone, in Safari (with three dots at the bottom)",
    steps: [
      {
        picture: <DotsThenShare />,
        words: (
          <>
            Tap the three dots, then <B>Share</B>.
          </>
        ),
        or: "Do you see Share right away? Tap that.",
      },
      { ...ADD_ON_AN_IPHONE[0], or: "Not there? Tap View More first." },
      ADD_ON_AN_IPHONE[1],
    ],
  },
  "android-samsung": {
    name: "Android phone, in Samsung's own browser",
    steps: [
      { picture: <MenuAtTheBottom />, words: "Tap the three lines, at the bottom." },
      {
        picture: <InTheMenu words="Add page to" />,
        words: (
          <>
            Tap <B>Add page to</B>, then <B>Home screen</B>.
          </>
        ),
      },
      ask("Add"),
    ],
  },
  "iphone-other": {
    name: "iPhone, in Chrome or another browser",
    steps: [
      {
        picture: <ShareAtTheTop />,
        words: (
          <>
            Tap <B>Share</B>, beside the address.
          </>
        ),
        or: "Not there? It's in the menu.",
      },
      ...ADD_ON_AN_IPHONE,
    ],
  },
  "android-inside": {
    name: "Android phone, in Messenger, Facebook or Instagram",
    elsewhere: "opens there",
    steps: [
      {
        picture: <OpenElsewhere words="Open in Chrome" />,
        words: (
          <>
            First leave this app. Tap the three dots, then <B>Open in Chrome</B>.
          </>
        ),
        or: "It can also say Open in browser.",
      },
    ],
  },
  "iphone-inside": {
    name: "iPhone, in Messenger, Facebook or Instagram",
    elsewhere: "opens there",
    steps: [
      {
        picture: <OpenElsewhere words="Open in Safari" apple />,
        words: (
          <>
            First leave this app. Tap the three dots, then <B>Open in Safari</B>.
          </>
        ),
        or: "It can also say Open in browser.",
      },
    ],
  },
  "iphone-old": {
    name: "iPhone, in Chrome (iOS 16.3 or older)",
    elsewhere: "copy the address",
    steps: [{ picture: <TypeIt address={address} />, words: "On this iPhone only Safari can do it. Open Safari, and go to this same address there." }],
  },
  ipad: {
    name: "iPad, in Safari",
    steps: [
      {
        picture: <ShareAtTheTop />,
        words: (
          <>
            Tap <B>Share</B>, at the top.
          </>
        ),
      },
      ...ADD_ON_AN_IPHONE,
    ],
  },
  "android-firefox": {
    name: "Android phone, in Firefox",
    steps: [
      { picture: <DotsAtTheTop />, words: "Tap the three dots, beside the address." },
      inTheMenu("Add to Home screen", "It can also say Install."),
      ask("Add"),
    ],
  },
  "android-edge": {
    name: "Android phone, in Edge",
    steps: [{ picture: <MenuAtTheBottom middle />, words: "Tap the menu, at the bottom." }, inTheMenu("Add to phone"), ask("Install")],
  },
  "android-other": {
    name: "Android phone, in another browser",
    elsewhere: "copy the address",
    steps: [
      { ...inTheMenu("Add to Home screen"), words: "Open the menu of this browser, and look for Add to Home screen.", or: "Can't find it? Open this page in Chrome instead." },
    ],
  },
})

import { publisherPage } from "@/app/bible/publisher-page"

/** The Amplified Bible, from its publisher. A page of its own, because what's in [version] is made once and kept. */
export const dynamic = "force-dynamic"

const { Page, generateMetadata } = publisherPage("amp")
export { generateMetadata }
export default Page

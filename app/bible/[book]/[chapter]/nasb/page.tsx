import { publisherPage } from "@/app/bible/publisher-page"

/** The NASB, from its publisher. A page of its own, because what's in [version] is made once and kept. */
export const dynamic = "force-dynamic"

const { Page, generateMetadata } = publisherPage("nasb")
export { generateMetadata }
export default Page

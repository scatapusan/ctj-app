const LICENSE = "https://creativecommons.org/licenses/by-sa/4.0"

const Site = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="link">
    {children}
  </a>
)

/**
 * What goes with the words of the Tagalog Bible. Biblica lets everyone copy it,
 * and asks for this: whose it is, the license, what's different here, and their
 * notice word for word. content/README.md says more.
 */
export function TagalogRights() {
  return (
    <>
      <p className="mt-1">
        Copyright © 2009, 2011, 2014, 2025 by Biblica, Inc. You may share it under <Site href={LICENSE}>CC BY-SA 4.0</Site>.
      </p>
      <details className="print:hidden">
        <summary className="flex min-h-11 cursor-pointer items-center">
          <span className="link">About this text</span>
        </summary>
        <div className="space-y-3 pb-3">
          <p lang="fil">
            Biblica® Open Ang Salita ng Diyos™
            <br />
            Karapatang-sipi © 2009, 2011, 2014, 2025 ng Biblica, Inc.
          </p>
          <p>
            Biblica® Open Tagalog Contemporary Bible™
            <br />
            Copyright © 2009, 2011, 2014, 2025 by Biblica, Inc.
          </p>
          <p lang="fil">Ang “Biblica” ay ang tatak-pangkalakal na nakarehistro sa Biblica, Inc. sa United States Patent at Trademark Office. Ginamit nang may pahintulot.</p>
          <p>“Biblica” is a trademark registered in the United States Patent and Trademark Office by Biblica, Inc. Used with permission.</p>
          <p>
            The original work by Biblica, Inc. is available for free at <Site href="https://www.biblica.com">www.biblica.com</Site> and <Site href="https://open.bible">open.bible</Site>.
          </p>
          <p>
            Here it&apos;s without its headings, footnotes and references to other verses. The words are the same. Where print has small capitals, there are capitals, and in 18 verses with a list there&apos;s a comma
            where print begins a new line. This text may be shared under the same license.
          </p>
        </div>
      </details>
    </>
  )
}

// @vitest-environment jsdom
import { render } from "@testing-library/react"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { bearTranslating } from "@/components/public/translated"

/** What Chrome does to a page: every bit of text gives its place to a <font> in a <font>. */
function translate(page: HTMLElement) {
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT)
  const words: Text[] = []
  while (walker.nextNode()) words.push(walker.currentNode as Text)
  for (const one of words) {
    const [outer, inner] = [document.createElement("font"), document.createElement("font")]
    inner.textContent = `<${one.data}>`
    outer.append(inner)
    one.replaceWith(outer)
  }
}

describe("a page that the phone has translated", () => {
  const own = { removeChild: Node.prototype.removeChild, insertBefore: Node.prototype.insertBefore }
  beforeAll(() => new Function(bearTranslating)())
  afterAll(() => void Object.assign(Node.prototype, own))

  function Words({ hidden = false, more = false, step = 1 }) {
    return (
      <div>
        <p data-testid="verse">
          {!hidden && "I am the vine"}
          <b>John</b>
        </p>
        <p data-testid="count">
          {more && <i>new</i>}
          {step === 1 ? "one" : <em>two</em>}
        </p>
      </div>
    )
  }

  it("can still take words out and put others in", () => {
    const { container, getByTestId, rerender, unmount } = render(<Words />)
    translate(container)
    expect(getByTestId("verse")).toHaveTextContent("<I am the vine><John>")
    rerender(<Words hidden />)
    expect(getByTestId("verse")).toHaveTextContent(/^<John>$/)
    rerender(<Words hidden more />)
    expect(getByTestId("count")).toHaveTextContent("new<one>")
    rerender(<Words hidden more step={2} />)
    expect(getByTestId("count")).toHaveTextContent(/^newtwo$/)
    unmount()
    expect(container).toBeEmptyDOMElement()
  })

  it("is like any other page until then", () => {
    const { container, rerender } = render(<Words />)
    rerender(<Words more hidden step={2} />)
    expect(container).toHaveTextContent(/^Johnnewtwo$/)
    const [one, two] = [document.createElement("i"), document.createElement("b")]
    container.insertBefore(one, null)
    container.insertBefore(two, one)
    expect([...container.children].slice(-2)).toEqual([two, one])
    expect(container.removeChild(two)).toBe(two)
    expect(() => container.removeChild(null as never)).toThrow()
  })
})

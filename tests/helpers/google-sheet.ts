/**
 * A small Google Sheets, kept in memory: tabs with a size, the calls this app
 * makes, and a way to refuse one. Like the real one it won't touch anything
 * past the edge of a tab, and it keeps notes that are pinned to a cell apart
 * from what the cell says.
 *
 *   const { google, GoogleAuth } = await vi.hoisted(() => import("../helpers/google-sheet"))
 *   vi.mock("google-auth-library", () => ({ GoogleAuth }))
 */
interface Cell {
  value: string
  note: string
}
interface FakeTab {
  id: number
  rows: number
  columns: number
  cells: Cell[][]
}
interface GridRange {
  sheetId: number
  startRowIndex?: number
  startColumnIndex?: number
}
interface Change {
  addSheet?: { properties: { title: string } }
  deleteDimension?: { range: { sheetId: number; dimension: "ROWS"; startIndex: number; endIndex: number } }
  updateCells?: { range: GridRange; fields: string }
  findReplace?: { sheetId: number; find: string; replacement: string; matchEntireCell: boolean }
}

const tabs = new Map<string, FakeTab>()
const sent: string[] = []
let refuse: (call: string) => boolean = () => false
let silent = false
let slow: (call: string) => number = () => 0

const cellAt = (tab: FakeTab, row: number, column: number): Cell => {
  tab.cells[row] ??= []
  return (tab.cells[row][column] ??= { value: "", note: "" })
}
const newTab = (): FakeTab => ({ id: tabs.size * 100 + 7, rows: 1000, columns: 26, cells: [] })
/** 'C' is 2, 'AE' is 30. */
const columnOf = (letters: string) => [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1

export const google = {
  sent,
  reset() {
    tabs.clear()
    sent.length = 0
    refuse = () => false
    silent = false
    slow = () => 0
  },
  /** How long it takes for a call like this one, in ms. What it does, it does at the end of that. */
  takesFor: (rule: typeof slow) => void (slow = rule),
  /** Answer calls like this one with an error. */
  refuseWhen: (rule: typeof refuse) => void (refuse = rule),
  /** Stop answering at all. */
  goSilent: () => void (silent = true),
  /** What a person looking at the tab sees, row by row, without the empty end of each. */
  see: (title: string) =>
    (tabs.get(title)?.cells ?? [])
      .map((row) => Array.from(row, (cell) => cell?.value ?? "").join("|").replace(/\|+$/, ""))
      .join("\n")
      .trimEnd()
      .split("\n"),
  notes: (title: string) => (tabs.get(title)?.cells ?? []).flatMap((row) => row.flatMap((cell) => cell.note || [])),
  /** Type something in, the way a leader would. */
  type(title: string, row: number, column: string, value: string) {
    cellAt(tabs.get(title)!, row - 1, columnOf(column)).value = value
  },
  pin(title: string, row: number, column: string, note: string) {
    cellAt(tabs.get(title)!, row - 1, columnOf(column)).note = note
  },
  /** Cut the tab down to this size. */
  trim(title: string, rows: number, columns: number) {
    Object.assign(tabs.get(title)!, { rows, columns })
  },
}

function change(request: Change) {
  if (request.addSheet) return void tabs.set(request.addSheet.properties.title, newTab())
  const id = (request.deleteDimension?.range ?? request.updateCells?.range ?? request.findReplace)!.sheetId
  const tab = [...tabs.values()].find((one) => one.id === id)
  if (!tab) throw new Error(`No sheet with id: ${id}`)
  if (request.deleteDimension) {
    const { startIndex, endIndex } = request.deleteDimension.range
    tab.cells.splice(startIndex, endIndex - startIndex)
    tab.rows -= endIndex - startIndex
  }
  if (request.updateCells) {
    const { range, fields } = request.updateCells
    const [fromRow, fromColumn] = [range.startRowIndex ?? 0, range.startColumnIndex ?? 0]
    if (fromRow >= tab.rows || fromColumn >= tab.columns) throw new Error("Range exceeds grid limits")
    tab.cells.forEach((row, i) =>
      row.forEach((cell, j) => {
        if (i >= fromRow && j >= fromColumn) cell[fields === "note" ? "note" : "value"] = ""
      }),
    )
  }
  if (request.findReplace) {
    const { find, replacement } = request.findReplace
    for (const cell of tab.cells.flat()) if (cell.value.toLowerCase() === find.toLowerCase()) cell.value = replacement
  }
}

/** 'Members'!A5, 'Members'!C:C, 'Members'!A:AE */
const placeOf = (range: string) => {
  const [, title, column, row, last = column] = range.match(/^'(.+)'!([A-Z]+)(\d*)(?::([A-Z]+))?$/)!
  const tab = tabs.get(title)
  if (!tab) throw new Error(`Unable to parse range: '${title}'`)
  return { tab, column: columnOf(column), last: columnOf(last), row: Number(row) - 1 }
}
function write(tab: FakeTab, from: number, column: number, rows: string[][]) {
  rows.forEach((values, i) => values.forEach((value, j) => void (cellAt(tab, from + i, column + j).value = value)))
  // Writing past the edge makes the tab bigger. Clearing past it is what's refused.
  tab.rows = Math.max(tab.rows, tab.cells.length)
  tab.columns = Math.max(tab.columns, ...tab.cells.map((one) => one.length))
}

interface Sent {
  values?: string[][]
  requests?: Change[]
  data?: { range: string; values: string[][] }[]
}

export class GoogleAuth {
  async request({ url, method, data }: { url: string; method: string; data?: Sent }) {
    const path = decodeURIComponent(url).replace(/^.*\/v4\/spreadsheets\/[^/?:]+/, "")
    const what = data?.requests?.map((request) => Object.keys(request)[0]).join(" ")
    const call = `${method} ${path.replace(/\?.*/, "")}${what ? ` ${what}` : ""}`.trim()
    sent.push(call)
    if (silent) await new Promise(() => {})
    if (slow(call)) await new Promise((resolve) => setTimeout(resolve, slow(call)))
    // As Google's own library does it, with the whole request in the error.
    if (refuse(call)) throw Object.assign(new Error(`no to ${call}`), { config: { url, method, body: JSON.stringify(data) } })

    if (path.startsWith("?fields=")) {
      const properties = [...tabs].map(([title, { id, rows, columns }]) => ({ sheetId: id, title, gridProperties: { rowCount: rows, columnCount: columns } }))
      return { data: { sheets: [...properties.map((one) => ({ properties: one })), { properties: { sheetId: 999, title: "A chart" } }] } }
    }
    if (path === ":batchUpdate") {
      data!.requests!.forEach(change)
      return { data: {} }
    }
    if (path === "/values:batchUpdate") {
      for (const { range, values } of data!.data!) {
        const { tab, column, row } = placeOf(range)
        write(tab, row, column, values)
      }
      return { data: {} }
    }

    const [, range, verb] = path.match(/^\/values\/([^?]+?)(:append)?(?:\?.*)?$/)!
    const { tab, column, last, row } = placeOf(range)
    if (method === "GET") {
      const cells = tab.cells.map((one) => Array.from(one.slice(column, last + 1), (cell) => cell?.value ?? ""))
      // Without the empty end of each row, as Google does it.
      return { data: { values: cells.map((values) => values.slice(0, values.findLastIndex((value) => value !== "") + 1)) } }
    }
    const filled = tab.cells.findLastIndex((one) => one.some((cell) => cell.value))
    write(tab, verb ? filled + 1 : row, column, data!.values!)
    return { data: {} }
  }
}

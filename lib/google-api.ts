/**
 * The few Google Sheets and Drive calls this app makes, signed as the service
 * account in the environment.
 *
 * Not the `googleapis` package: that is 196 MB covering every product Google
 * has, and the first check-in of the day would wait for it to load. Only
 * Google's sign-in library is loaded, and only when there is a sheet.
 */
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets"
const DRIVE = "https://www.googleapis.com/drive/v3/files"

type Method = "GET" | "POST" | "PUT"

/** `again` is for a POST that does no harm twice. Google is asked again when it's busy, as with everything that isn't a POST. */
async function call<T>(scopes: string[], url: string, method: Method, data?: unknown, { again = false } = {}): Promise<T> {
  const { GoogleAuth } = await import("google-auth-library")
  const auth = new GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      // Environment settings keep the key on one line.
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    },
    scopes,
  })
  try {
    const response = await auth.request<T>({ url, method, data, retry: true, ...(again && { retryConfig: { httpMethodsToRetry: [method] } }) })
    return response.data
  } catch (error) {
    // The library's own error has the whole request in it: names, addresses, numbers. Whoever logs this one mustn't log those.
    throw new Error(`Google said: ${(error as Error).message}`)
  }
}

const SHEETS_ONLY = ["https://www.googleapis.com/auth/spreadsheets"]
const range = (text: string) => encodeURIComponent(text)

export interface Tab {
  /** Google's number for it. Changes to a tab go by this, not by its name. */
  id: number
  title: string
  rows: number
  columns: number
}

interface TabProperties {
  sheetId: number
  title: string
  /** A chart on a tab of its own has none. */
  gridProperties?: { rowCount: number; columnCount: number }
}

/** One spreadsheet. */
export function spreadsheet(id: string) {
  const at = `${SHEETS}/${encodeURIComponent(id)}`
  return {
    async tabs(): Promise<Tab[]> {
      const { sheets } = await call<{ sheets: { properties: TabProperties }[] }>(
        SHEETS_ONLY,
        `${at}?fields=sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))`,
        "GET",
      )
      return sheets.map(({ properties: { sheetId, title, gridProperties } }) => ({
        id: sheetId,
        title,
        rows: gridProperties?.rowCount ?? 0,
        columns: gridProperties?.columnCount ?? 0,
      }))
    },
    async read(cells: string): Promise<string[][]> {
      return (await call<{ values?: string[][] }>(SHEETS_ONLY, `${at}/values/${range(cells)}`, "GET")).values ?? []
    },
    write: (cells: string, values: string[][]) =>
      call(SHEETS_ONLY, `${at}/values/${range(cells)}?valueInputOption=RAW`, "PUT", { values }),
    /** Several places at once. */
    writeAll: (data: { range: string; values: string[][] }[]) =>
      call(SHEETS_ONLY, `${at}/values:batchUpdate`, "POST", { valueInputOption: "RAW", data }, { again: true }),
    append: (cells: string, values: string[][]) =>
      call(SHEETS_ONLY, `${at}/values/${range(cells)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, "POST", { values }),
    /** Changes to the tabs themselves, in Google's own words. All of them happen, or none do. */
    change: (requests: object[]) => call(SHEETS_ONLY, `${at}:batchUpdate`, "POST", { requests }),
  }
}

/** Make a new spreadsheet with these tabs, and say what its id is. */
export async function createSpreadsheet(title: string, tabs: string[]): Promise<string> {
  const { spreadsheetId } = await call<{ spreadsheetId: string }>(SHEETS_ONLY, SHEETS, "POST", {
    properties: { title },
    sheets: tabs.map((tab) => ({ properties: { title: tab } })),
  })
  return spreadsheetId
}

export function shareWith(fileId: string, email: string) {
  return call(
    ["https://www.googleapis.com/auth/drive"],
    `${DRIVE}/${encodeURIComponent(fileId)}/permissions`,
    "POST",
    { type: "user", role: "writer", emailAddress: email },
  )
}

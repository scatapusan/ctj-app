/**
 * The few Google Sheets and Drive calls this app makes, signed as the service
 * account in the environment.
 *
 * It used to go through the `googleapis` package: 196 MB covering every product
 * Google has, loaded before the first check-in of the day could be answered.
 * Now only Google's sign-in library is loaded, and only when there is a sheet.
 */
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets"
const DRIVE = "https://www.googleapis.com/drive/v3/files"

type Method = "GET" | "POST" | "PUT"

async function call<T>(scopes: string[], url: string, method: Method, data?: unknown): Promise<T> {
  const { GoogleAuth } = await import("google-auth-library")
  const auth = new GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      // Environment settings keep the key on one line.
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    },
    scopes,
  })
  const response = await auth.request<T>({ url, method, data, retry: true })
  return response.data
}

const SHEETS_ONLY = ["https://www.googleapis.com/auth/spreadsheets"]
const range = (text: string) => encodeURIComponent(text)

/** One spreadsheet. */
export function spreadsheet(id: string) {
  const at = `${SHEETS}/${encodeURIComponent(id)}`
  return {
    async tabNames(): Promise<string[]> {
      const { sheets } = await call<{ sheets?: { properties?: { title?: string } }[] }>(
        SHEETS_ONLY,
        `${at}?fields=sheets.properties.title`,
        "GET",
      )
      return (sheets ?? []).map((sheet) => sheet.properties?.title ?? "")
    },
    addTab: (title: string) =>
      call(SHEETS_ONLY, `${at}:batchUpdate`, "POST", { requests: [{ addSheet: { properties: { title } } }] }),
    async read(cells: string): Promise<string[][]> {
      return (await call<{ values?: string[][] }>(SHEETS_ONLY, `${at}/values/${range(cells)}`, "GET")).values ?? []
    },
    write: (cells: string, values: string[][]) =>
      call(SHEETS_ONLY, `${at}/values/${range(cells)}?valueInputOption=RAW`, "PUT", { values }),
    append: (cells: string, values: string[][]) =>
      call(SHEETS_ONLY, `${at}/values/${range(cells)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, "POST", { values }),
    clear: (cells: string) => call(SHEETS_ONLY, `${at}/values/${range(cells)}:clear`, "POST", {}),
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

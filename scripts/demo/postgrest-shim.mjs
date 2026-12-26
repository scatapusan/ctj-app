/**
 * A small stand-in for the parts of Supabase this app talks to, so the whole
 * app can run on a laptop with no internet, no Docker and no production access.
 *
 * It is NOT a general PostgREST. It implements the filters, writes, RPC calls
 * and storage endpoints the app uses, on top of a real PostgreSQL that has the
 * real migrations applied. Requests run under the same roles as production
 * (`anon` or `service_role`), so RLS and column grants are exercised for real.
 *
 * Three production behaviors are copied on purpose, because they hide bugs when
 * they are missing:
 *   - reads are capped at 1000 rows, exactly like Supabase's default;
 *   - unknown tables and functions return PGRST205 / PGRST202, which is how the
 *     app detects that a migration has not been applied yet;
 *   - a link to a photo is a new one each time it's asked for, and it expires.
 */
import http from "node:http"
import crypto from "node:crypto"

export const DEMO_ANON_KEY = "demo-anon-key"
export const DEMO_SERVICE_KEY = "demo-service-role-key"

const MAX_ROWS = 1000

const OPERATORS = {
  eq: "=",
  neq: "<>",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
  like: "like",
  ilike: "ilike",
}

function ident(name) {
  return `"${String(name).replace(/"/g, '""')}"`
}

class HttpError extends Error {
  constructor(status, body) {
    super(body.message)
    this.status = status
    this.body = body
  }
}

/** Split on commas that are not inside quotes or parentheses. */
function splitTopLevel(text) {
  const parts = []
  let depth = 0
  let quoted = false
  let current = ""
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === "\\" && quoted) {
      current += ch + (text[++i] ?? "")
      continue
    }
    if (ch === '"') quoted = !quoted
    if (!quoted && ch === "(") depth++
    if (!quoted && ch === ")") depth--
    if (!quoted && depth === 0 && ch === ",") {
      parts.push(current)
      current = ""
    } else {
      current += ch
    }
  }
  if (current !== "") parts.push(current)
  return parts
}

function unquote(value) {
  return value.startsWith('"') && value.endsWith('"') && value.length > 1
    ? value.slice(1, -1).replace(/\\(.)/g, "$1")
    : value
}

/** One `column=operator.value` condition, as SQL with bound parameters. */
function condition(columns, column, expression, params) {
  const type = columns.get(column)
  if (!type) {
    throw new HttpError(400, {
      code: "42703",
      message: `column ${column} does not exist`,
      details: null,
      hint: null,
    })
  }
  const dot = expression.indexOf(".")
  const operator = dot === -1 ? expression : expression.slice(0, dot)
  const value = dot === -1 ? "" : expression.slice(dot + 1)

  if (operator === "not") return `not (${condition(columns, column, value, params)})`

  if (operator === "is") {
    if (!["null", "true", "false"].includes(value)) {
      throw new HttpError(400, { code: "PGRST100", message: `unsupported is.${value}` })
    }
    return `${ident(column)} is ${value}`
  }

  if (operator === "in") {
    const values = splitTopLevel(value.replace(/^\(/, "").replace(/\)$/, "")).map(unquote)
    params.push(values)
    return `${ident(column)} = any($${params.length}::${type}[])`
  }

  const sql = OPERATORS[operator]
  if (!sql) throw new HttpError(400, { code: "PGRST100", message: `unsupported operator ${operator}` })
  const pattern = operator === "like" || operator === "ilike"
  params.push(pattern ? value.replace(/\*/g, "%") : value)
  return pattern
    ? `${ident(column)}::text ${sql} $${params.length}`
    : `${ident(column)} ${sql} $${params.length}::${type}`
}

/** `or=(a.eq.1,and(b.is.null,c.gt.2))` */
function logicTree(columns, joiner, body, params) {
  const parts = splitTopLevel(body.replace(/^\(/, "").replace(/\)$/, "")).map((part) => {
    const nested = part.match(/^(or|and)(\(.*\))$/s)
    if (nested) return logicTree(columns, nested[1], nested[2], params)
    const dot = part.indexOf(".")
    return condition(columns, part.slice(0, dot), part.slice(dot + 1), params)
  })
  return `(${parts.join(` ${joiner} `)})`
}

/** A list goes to a list column as one, and to a JSON column as text. */
const toParam = (value, type) =>
  value !== null && typeof value === "object" && !(Array.isArray(value) && type.endsWith("[]")) ? JSON.stringify(value) : value

const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns", "or", "and"])

function whereClause(columns, query, params) {
  const clauses = []
  for (const [key, value] of query.entries()) {
    if (key === "or" || key === "and") clauses.push(logicTree(columns, key, value, params))
    else if (!RESERVED.has(key)) clauses.push(condition(columns, key, value, params))
  }
  return clauses.length ? ` where ${clauses.join(" and ")}` : ""
}

function orderClause(columns, query) {
  const order = query.get("order")
  if (!order) return ""
  const parts = order.split(",").map((part) => {
    const [column, ...modifiers] = part.split(".")
    if (!columns.has(column)) {
      throw new HttpError(400, { code: "42703", message: `column ${column} does not exist` })
    }
    const direction = modifiers.includes("desc") ? "desc" : "asc"
    const nulls = modifiers.includes("nullsfirst")
      ? " nulls first"
      : modifiers.includes("nullslast")
        ? " nulls last"
        : ""
    return `${ident(column)} ${direction}${nulls}`
  })
  return ` order by ${parts.join(", ")}`
}

function selectList(columns, query) {
  const select = query.get("select")
  if (!select || select === "*") return "*"
  return splitTopLevel(select.replace(/\s+/g, ""))
    .map((column) => {
      if (column === "*") return "*"
      if (!columns.has(column)) {
        throw new HttpError(400, {
          code: "42703",
          message: `column ${column} does not exist`,
          details: null,
          hint: null,
        })
      }
      return ident(column)
    })
    .join(", ")
}

const STATUS_BY_CODE = {
  "23505": 409,
  "23503": 409,
  "42501": 403,
  "42P01": 404,
  "42883": 404,
}

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...headers })
  res.end(typeof body === "string" ? body : JSON.stringify(body))
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on("data", (chunk) => chunks.push(chunk))
    req.on("end", () => resolve(Buffer.concat(chunks)))
    req.on("error", reject)
  })
}

/** Pull the first file out of a multipart body (what supabase-js uploads). */
function parseMultipart(buffer, contentType) {
  const boundary = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/)
  if (!boundary) return null
  const marker = Buffer.from(`--${boundary[1] ?? boundary[2]}`)
  let best = null
  let start = buffer.indexOf(marker)
  while (start !== -1) {
    const next = buffer.indexOf(marker, start + marker.length)
    if (next === -1) break
    const part = buffer.subarray(start + marker.length + 2, next - 2)
    const split = part.indexOf("\r\n\r\n")
    if (split !== -1) {
      const head = part.subarray(0, split).toString("utf8")
      const data = part.subarray(split + 4)
      if (/filename=|content-type:/i.test(head)) {
        best = { data, contentType: head.match(/content-type:\s*([^\r\n]+)/i)?.[1] ?? null }
      }
    }
    start = next
  }
  return best
}

/** `mailbox` is shown at /mail, on the same address (mail.mjs). */
export async function startShim({ pool, port = 0, quiet = true, mailbox = null }) {
  /** bucket/path -> { data, contentType } */
  const objects = new Map()
  const secret = crypto.randomBytes(16).toString("hex")
  const signature = (text) => crypto.createHmac("sha256", secret).update(text).digest("hex").slice(0, 32)
  const signedLink = (key, seconds) => {
    const [made, until] = [Date.now(), Date.now() + seconds * 1000]
    return `/object/sign/${key}?token=${made}.${until}.${signature(`${key} ${made} ${until}`)}`
  }
  const isGoodToken = (key, token) => {
    const [made, until, signed] = (token ?? "").split(".")
    return signed === signature(`${key} ${made} ${until}`) && Date.now() < Number(until)
  }

  const tableCache = new Map()
  async function columnsOf(client, table) {
    if (tableCache.has(table)) return tableCache.get(table)
    const { rows } = await client.query(
      `select a.attname as name, format_type(a.atttypid, a.atttypmod) as type
         from pg_attribute a
        where a.attrelid = to_regclass($1) and a.attnum > 0 and not a.attisdropped`,
      [`public.${ident(table)}`],
    )
    if (rows.length === 0) {
      throw new HttpError(404, {
        code: "PGRST205",
        message: `Could not find the table 'public.${table}' in the schema cache`,
        details: null,
        hint: null,
      })
    }
    const columns = new Map(rows.map((row) => [row.name, row.type]))
    tableCache.set(table, columns)
    return columns
  }

  /** Run one request in a transaction under the caller's role. */
  async function asCaller(req, work) {
    const token = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "") || req.headers.apikey
    const role = token === DEMO_SERVICE_KEY ? "service_role" : "anon"
    const client = await pool.connect()
    try {
      const columnsFor = (table) => columnsOf(client, table)
      await client.query("begin")
      // Column discovery needs the owner's view of the catalog; do it first.
      const prepared = await work.prepare(columnsFor, client)
      await client.query(`set local role ${role}`)
      const result = await work.run(client, prepared)
      await client.query("commit")
      return result
    } catch (error) {
      await client.query("rollback").catch(() => {})
      throw error
    } finally {
      client.release()
    }
  }

  async function handleTable(req, res, table, query, body) {
    const prefer = String(req.headers.prefer ?? "")
    const wantsObject = String(req.headers.accept ?? "").includes("vnd.pgrst.object")
    const wantsRows = req.method === "GET" || req.method === "HEAD" || prefer.includes("return=representation")

    const result = await asCaller(req, {
      prepare: (columnsFor) => columnsFor(table),
      run: async (client, columns) => {
        const params = []
        const target = `public.${ident(table)}`

        if (req.method === "GET" || req.method === "HEAD") {
          const list = selectList(columns, query)
          const where = whereClause(columns, query, params)
          let total = null
          if (prefer.includes("count=exact")) {
            const counted = await client.query(`select count(*)::int as n from ${target}${where}`, params)
            total = counted.rows[0].n
          }
          const range = String(req.headers.range ?? "").match(/^(\d+)-(\d+)?$/)
          const offset = Number(query.get("offset") ?? (range ? range[1] : 0))
          const asked = query.get("limit") ?? (range?.[2] ? Number(range[2]) - Number(range[1]) + 1 : null)
          const limit = Math.min(asked === null ? MAX_ROWS : Number(asked), MAX_ROWS)
          if (req.method === "HEAD") return { rows: [], total, offset, count: total ?? 0 }
          const { rows } = await client.query(
            `select coalesce(json_agg(t), '[]'::json)::text as body, count(*)::int as n from (
               select ${list} from ${target}${where}${orderClause(columns, query)} limit ${limit} offset ${offset}
             ) t`,
            params,
          )
          return { json: rows[0].body, count: rows[0].n, total, offset }
        }

        const returning = `returning ${selectList(columns, query)}`

        if (req.method === "POST") {
          const input = JSON.parse(body.toString("utf8") || "[]")
          const records = Array.isArray(input) ? input : [input]
          if (records.length === 0) return { json: "[]", count: 0 }
          const names = [...new Set(records.flatMap((record) => Object.keys(record)))]
          for (const name of names) {
            if (!columns.has(name)) {
              throw new HttpError(400, {
                code: "PGRST204",
                message: `Could not find the '${name}' column of '${table}' in the schema cache`,
              })
            }
          }
          const tuples = records.map((record) => {
            const cells = names.map((name) => {
              if (record[name] === undefined) return "default"
              params.push(toParam(record[name], columns.get(name)))
              return `$${params.length}::${columns.get(name)}`
            })
            return `(${cells.join(", ")})`
          })
          let conflict = ""
          if (prefer.includes("resolution=")) {
            const keys = (query.get("on_conflict") ?? "id").split(",").map(ident).join(", ")
            const updates = names.map((name) => `${ident(name)} = excluded.${ident(name)}`).join(", ")
            conflict = prefer.includes("ignore-duplicates")
              ? ` on conflict (${keys}) do nothing`
              : ` on conflict (${keys}) do update set ${updates}`
          }
          const { rows } = await client.query(
            `with changed as (
               insert into ${target} (${names.map(ident).join(", ")}) values ${tuples.join(", ")}${conflict} ${returning}
             ) select coalesce(json_agg(changed), '[]'::json)::text as body, count(*)::int as n from changed`,
            params,
          )
          return { json: rows[0].body, count: rows[0].n }
        }

        if (req.method === "PATCH") {
          const patch = JSON.parse(body.toString("utf8") || "{}")
          const sets = Object.entries(patch).map(([name, value]) => {
            if (!columns.has(name)) {
              throw new HttpError(400, {
                code: "PGRST204",
                message: `Could not find the '${name}' column of '${table}' in the schema cache`,
              })
            }
            params.push(toParam(value, columns.get(name)))
            return `${ident(name)} = $${params.length}::${columns.get(name)}`
          })
          const where = whereClause(columns, query, params)
          const { rows } = await client.query(
            `with changed as (update ${target} set ${sets.join(", ")}${where} ${returning})
             select coalesce(json_agg(changed), '[]'::json)::text as body, count(*)::int as n from changed`,
            params,
          )
          return { json: rows[0].body, count: rows[0].n }
        }

        if (req.method === "DELETE") {
          const where = whereClause(columns, query, params)
          const { rows } = await client.query(
            `with changed as (delete from ${target}${where} ${returning})
             select coalesce(json_agg(changed), '[]'::json)::text as body, count(*)::int as n from changed`,
            params,
          )
          return { json: rows[0].body, count: rows[0].n }
        }

        throw new HttpError(405, { code: "PGRST117", message: "Unsupported method" })
      },
    })

    const headers = {}
    if (req.method === "GET" || req.method === "HEAD") {
      const last = result.count ? `${result.offset}-${result.offset + result.count - 1}` : "*"
      headers["content-range"] = `${last}/${result.total ?? "*"}`
    }
    if (req.method === "HEAD") {
      res.writeHead(200, headers)
      return res.end()
    }
    if (!wantsRows) {
      res.writeHead(req.method === "POST" ? 201 : 204, headers)
      return res.end()
    }
    if (wantsObject) {
      if (result.count !== 1) {
        return sendJson(res, 406, {
          code: "PGRST116",
          message: "JSON object requested, multiple (or no) rows returned",
          details: `The result contains ${result.count} rows`,
          hint: null,
        })
      }
      return sendJson(res, req.method === "POST" ? 201 : 200, JSON.stringify(JSON.parse(result.json)[0]), headers)
    }
    return sendJson(res, req.method === "POST" ? 201 : 200, result.json, headers)
  }

  async function handleRpc(req, res, name, query, body) {
    const args =
      req.method === "POST"
        ? JSON.parse(body.toString("utf8") || "{}")
        : Object.fromEntries(query.entries())

    const json = await asCaller(req, {
      prepare: async (_columnsFor, client) => {
        const { rows } = await client.query(
          `select p.proretset as is_set, t.typtype as kind,
                  coalesce(p.proargnames, '{}') as names,
                  array(select format_type(u, null) from unnest(p.proargtypes) u) as types
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype
            where n.nspname = 'public' and p.proname = $1`,
          [name],
        )
        const match = rows.find((row) => Object.keys(args).every((arg) => row.names.includes(arg)))
        if (!match) {
          throw new HttpError(404, {
            code: "PGRST202",
            message: `Could not find the function public.${name} in the schema cache`,
            details: null,
            hint: null,
          })
        }
        return match
      },
      run: async (client, fn) => {
        const params = []
        const call = Object.entries(args)
          .map(([arg, value]) => {
            const type = fn.types[fn.names.indexOf(arg)]
            params.push(toParam(value, type))
            return `${ident(arg)} => $${params.length}::${type}`
          })
          .join(", ")
        const { rows } = await client.query(
          fn.is_set
            ? `select coalesce(json_agg(t), '[]'::json)::text as body from public.${ident(name)}(${call}) t`
            : `select coalesce(to_json(public.${ident(name)}(${call})), 'null'::json)::text as body`,
          params,
        )
        return rows[0].body
      },
    })

    if (String(req.headers.accept ?? "").includes("vnd.pgrst.object")) {
      const parsed = JSON.parse(json)
      return sendJson(res, 200, JSON.stringify(Array.isArray(parsed) ? parsed[0] ?? null : parsed))
    }
    return sendJson(res, 200, json)
  }

  async function handleStorage(req, res, path, query, body) {
    const isService =
      ((req.headers.authorization ?? "").replace(/^Bearer\s+/i, "") || req.headers.apikey) === DEMO_SERVICE_KEY

    if (path.startsWith("object/sign/") && req.method === "GET") {
      const key = decodeURIComponent(path.slice("object/sign/".length))
      const object = objects.get(key)
      if (!object || !isGoodToken(key, query.get("token"))) {
        return sendJson(res, 400, { statusCode: "400", error: "InvalidJWT", message: "the link has expired, or was never good" })
      }
      res.writeHead(200, { "content-type": object.contentType, "cache-control": "max-age=3600" })
      return res.end(object.data)
    }

    // The bucket is private: nothing below works without the service role.
    if (!isService) {
      return sendJson(res, 403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" })
    }

    if (path.startsWith("object/sign/") && req.method === "POST") {
      const key = decodeURIComponent(path.slice("object/sign/".length))
      const input = JSON.parse(body.toString("utf8") || "{}")
      if (Array.isArray(input.paths)) {
        return sendJson(
          res,
          200,
          input.paths.map((item) =>
            objects.has(`${key}/${item}`)
              ? { path: item, error: null, signedURL: signedLink(`${key}/${item}`, input.expiresIn) }
              : { path: item, error: "Either the object does not exist or you do not have access to it", signedURL: null },
          ),
        )
      }
      if (!objects.has(key)) {
        return sendJson(res, 400, { statusCode: "404", error: "not_found", message: "Object not found" })
      }
      return sendJson(res, 200, { signedURL: signedLink(key, input.expiresIn) })
    }

    if (path.startsWith("object/list/") && req.method === "POST") {
      const bucket = path.slice("object/list/".length)
      const input = JSON.parse(body.toString("utf8") || "{}")
      const names = [...objects.keys()].filter((key) => key.startsWith(`${bucket}/`)).map((key) => key.slice(bucket.length + 1))
      return sendJson(res, 200, names.slice(input.offset ?? 0, (input.offset ?? 0) + (input.limit ?? 100)).map((name) => ({ name, id: name })))
    }

    if (path.startsWith("object/")) {
      const key = decodeURIComponent(path.slice("object/".length)).replace(/^authenticated\//, "")
      if (req.method === "POST" || req.method === "PUT") {
        const contentType = String(req.headers["content-type"] ?? "application/octet-stream")
        const file = contentType.startsWith("multipart/form-data")
          ? parseMultipart(body, contentType)
          : { data: body, contentType }
        if (!file) return sendJson(res, 400, { statusCode: "400", error: "InvalidRequest", message: "no file" })
        objects.set(key, { data: Buffer.from(file.data), contentType: file.contentType ?? "application/octet-stream" })
        return sendJson(res, 200, { Key: key, Id: key })
      }
      if (req.method === "DELETE") {
        const input = JSON.parse(body.toString("utf8") || "{}")
        const removed = (input.prefixes ?? []).filter((name) => objects.delete(`${key}/${name}`))
        return sendJson(res, 200, removed.map((name) => ({ name })))
      }
      const object = objects.get(key)
      if (!object) return sendJson(res, 400, { statusCode: "404", error: "not_found", message: "Object not found" })
      res.writeHead(200, { "content-type": object.contentType })
      return res.end(object.data)
    }

    return sendJson(res, 404, { statusCode: "404", error: "not_found", message: "not found" })
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1")
    const cors = {
      "access-control-allow-origin": req.headers.origin ?? "*",
      "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*",
      "access-control-allow-methods": "GET,HEAD,POST,PATCH,PUT,DELETE,OPTIONS",
      "access-control-expose-headers": "content-range",
    }
    for (const [key, value] of Object.entries(cors)) res.setHeader(key, value)
    if (req.method === "OPTIONS") {
      res.writeHead(204)
      return res.end()
    }

    try {
      const body = await readBody(req)
      if (url.pathname.startsWith("/rest/v1/rpc/")) {
        await handleRpc(req, res, url.pathname.slice("/rest/v1/rpc/".length), url.searchParams, body)
      } else if (url.pathname.startsWith("/rest/v1/")) {
        await handleTable(req, res, url.pathname.slice("/rest/v1/".length), url.searchParams, body)
      } else if (url.pathname.startsWith("/storage/v1/")) {
        await handleStorage(req, res, url.pathname.slice("/storage/v1/".length), url.searchParams, body)
      } else if (url.pathname === "/mail" && mailbox) {
        mailbox.show(req, res)
      } else {
        sendJson(res, 404, { message: "not found" })
      }
      if (!quiet) console.log(`${req.method} ${url.pathname}${url.search} -> ${res.statusCode}`)
    } catch (error) {
      const status = error.status ?? STATUS_BY_CODE[error.code] ?? 400
      const payload = error.body ?? {
        code: error.code ?? "XX000",
        message: error.message,
        details: error.detail ?? null,
        hint: error.hint ?? null,
      }
      if (!quiet) console.log(`${req.method} ${url.pathname}${url.search} -> ${status} ${payload.message}`)
      if (!res.headersSent) sendJson(res, status, payload)
      else res.end()
    }
  })

  // Node hangs up after five quiet seconds. The app might be sending something on
  // that line at the same moment, and see it fail.
  server.keepAliveTimeout = 0

  await new Promise((resolve, reject) => {
    server.once("error", reject)
    server.listen(port, "127.0.0.1", resolve)
  })

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    putObject: (bucket, name, data, contentType) =>
      objects.set(`${bucket}/${name}`, { data: Buffer.from(data), contentType }),
    /** Forget cached columns after a schema change (used when testing migrations). */
    refreshSchema: () => tableCache.clear(),
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}

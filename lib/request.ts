/** Unauthenticated MCP discovery remains bounded. Authenticated workspace files have no app-level byte cap. */
export const anonymousBodyLimit = 400 * 1024
export const requestBodyDeadlineMs = 10000
export const isJSON = (r: Request) => r.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'application/json'

class RequestBodyError extends Error {
  readonly status: 400 | 408
  constructor(status: 400 | 408) {
    super(status === 408 ? 'Request body timed out.' : 'Invalid request body.')
    this.status = status
  }
}

// Never expose a stream/decoder exception: it may contain raw request data.
export function bodyErrorResponse(error: unknown): Response | undefined {
  if (!(error instanceof RequestBodyError)) return
  return Response.json({ error: error.message }, {
    status: error.status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
  })
}

export async function readBody(r: Request, limit = Infinity): Promise<string | null> {
  if (Number(r.headers.get('content-length')) > limit) {
    void r.body?.cancel().catch(() => {})
    return null
  }
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    reader = r.body?.getReader()
    if (!reader) return ''
    const body = reader
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new RequestBodyError(408))
        void body.cancel().catch(() => {})
      }, requestBodyDeadlineMs)
    })
    const read = async () => {
      let size = 0
      const decoder = new TextDecoder('utf-8', { fatal: true })
      const parts: string[] = []
      for (;;) {
        const { value, done } = await body.read()
        if (done) { parts.push(decoder.decode()); return parts.join('') }
        if (size + value.byteLength > limit) return null
        size += value.byteLength
        parts.push(decoder.decode(value, { stream: true }))
      }
    }
    return await Promise.race([read(), deadline])
  } catch (error) {
    throw error instanceof RequestBodyError ? error : new RequestBodyError(400)
  } finally {
    if (timer !== undefined) clearTimeout(timer)
    void reader?.cancel().catch(() => {})
    try { reader?.releaseLock() } catch { /* The read was already cancelled. */ }
  }
}

function validOrigin(origin: string) {
  // Browser Origin is a serialized scheme/host/port, not an opaque origin,
  // URL path, credentials, or whitespace-separated list.
  try {
    const parsed = new URL(origin)
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.origin === origin
  } catch { return false }
}

export function sameOrigin(req: Request) {
  // A hosted reverse proxy may rewrite the internal URL. Fetch metadata is set
  // by browsers and can't be supplied by a cross-origin page.
  const site = req.headers.get('sec-fetch-site')
  const origin = req.headers.get('origin')
  if (origin !== null && !validOrigin(origin)) return false
  if (site) return site === 'same-origin'
  return origin === new URL(req.url).origin
}

export function mcpOrigin(req: Request) {
  // MCP connector calls may be server-to-server, without a browser Origin.
  // Reject unexpected Origins before processing even JSON-RPC discovery.
  // Sites handles authentication at its trusted gateway; this is a browser
  // origin check, not authentication for a directly exposed Worker.
  const site = req.headers.get('sec-fetch-site')
  const origin = req.headers.get('origin')
  if (site && site !== 'same-origin' && site !== 'none') return false
  if (origin === null) return true
  return validOrigin(origin) && (site === 'same-origin' || origin === new URL(req.url).origin)
}

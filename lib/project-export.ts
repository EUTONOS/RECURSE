import {validateWorkspacePaths, type WorkspaceDocument} from "./workspace-contract.ts"

type Source = Pick<WorkspaceDocument, "path" | "content">
const encoder = new TextEncoder()

function checksum(bytes: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

// Store exact UTF-8 bytes without compression. Reject only actual classic ZIP format limits.
export function projectZip(files: WorkspaceDocument[]) {
  if (!files.length) throw Error("No files to export.")
  if (files.length >= 0xffff) throw Error("This project exceeds the classic ZIP entry-count limit; export requires ZIP64.")
  validateWorkspacePaths(files.map(f => f.path))
  const entries = files.map(({path, content, updated}) => {
    const name = encoder.encode(path), bytes = encoder.encode(content)
    if (bytes.length >= 0xffffffff) throw Error(`${path} exceeds the classic ZIP size limit.`)
    // DOS timestamps have no time zone. Encode UTC so repeat exports of
    // the same ordered snapshot have identical bytes on different devices.
    const minimum = Date.UTC(1980, 0, 1), maximum = Date.UTC(2107, 11, 31, 23, 59, 58)
    const d = new Date(Number.isFinite(updated) ? Math.min(maximum, Math.max(minimum, updated)) : minimum)
    const date = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate()
    const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1)
    return {name, bytes, date, time, crc: checksum(bytes), offset: 0}
  })


  const size = entries.reduce((n, e) => n + 30 + 46 + e.name.length * 2 + e.bytes.length, 22)
  if (size >= 0xffffffff) throw Error("This project exceeds the classic ZIP size limit; export requires ZIP64.")
  const out = new Uint8Array(size), view = new DataView(out.buffer)
  let pos = 0
  function u16(n: number) { view.setUint16(pos, n, true); pos += 2 }
  function u32(n: number) { view.setUint32(pos, n, true); pos += 4 }
  function put(data: Uint8Array) { out.set(data, pos); pos += data.length }
  function metadata(e: typeof entries[number]) {
    u16(20); u16(0x800); u16(0); u16(e.time); u16(e.date); u32(e.crc)
    u32(e.bytes.length); u32(e.bytes.length); u16(e.name.length); u16(0)
  }
  for (const entry of entries) {
    entry.offset = pos
    u32(0x04034b50); metadata(entry); put(entry.name); put(entry.bytes)
  }
  const start = pos
  for (const entry of entries) {
    u32(0x02014b50); u16(20); metadata(entry)
    u16(0); u16(0); u16(0); u32(0); u32(entry.offset); put(entry.name)
  }
  const length = pos - start
  u32(0x06054b50); u16(0); u16(0); u16(entries.length); u16(entries.length)
  u32(length); u32(start); u16(0)
  return out
}

const allowedTags = new Set((
  "a abbr address article aside b bdi bdo blockquote br button caption cite code col colgroup data dd del " +
  "details dfn div dl dt em fieldset figcaption figure footer h1 h2 h3 h4 h5 h6 header hgroup hr i img " +
  "input ins kbd label legend li main mark menu meter nav ol optgroup option output p pre progress q rp rt " +
  "ruby s samp section select small span strong sub summary sup table tbody td textarea tfoot th thead time " +
  "tr u ul var wbr"
).split(" "))
const voidTags = new Set(["br","col","hr","img","input","wbr"])
const disabledTags = new Set(["button","input","select","textarea","fieldset"])
const allowedAttrs = new Set((
  "alt checked class colspan cols dir height hidden id lang max min multiple open placeholder role rows " +
  "rowspan selected size start style title type value width"
).split(" "))
const policy = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
function escapeHTML(value: string) {
  return value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")
}
function stylesheet(css: string) {
  // A literal less-than sign in raw style text could break out into markup.
  return "<style>" + css.replaceAll("<", "\\3c ") + "</style>"
}
function localCSS(base: string, href: string) {
  try {
    const url = new URL(href, "https://project.invalid/" + base.split("/").map(encodeURIComponent).join("/"))
    if (url.origin === "https://project.invalid" && /\.css$/i.test(url.pathname)) {
      return decodeURIComponent(url.pathname.slice(1)).normalize()
    }
  } catch { /* Ignore malformed links. */ }
}

// Rebuild only static content. Never attach the input fragment to a browsing context.
export function renderStatic(root: DocumentFragment, entry: string, files: Source[]) {
  const styles = new Map(files.filter(f => /\.css$/i.test(f.path)).map(f => [f.path, f.content]))
  function render(node: Node): string {
    if (node.nodeType === 3) return escapeHTML(node.textContent || "")
    if (node.nodeType !== 1) return ""
    const el = node as Element
    if (el.namespaceURI !== "http://www.w3.org/1999/xhtml") return ""
    const tag = el.localName
    if (tag === "style") return stylesheet(el.textContent || "")
    if (tag === "link" && /(?:^|\s)stylesheet(?:\s|$)/i.test(el.getAttribute("rel") || "")) {
      const path = localCSS(entry, el.getAttribute("href") || "")
      if (!path || !styles.has(path)) return ""
      const css = styles.get(path)!
      styles.delete(path) // Bound output even when one large stylesheet is linked repeatedly.
      return stylesheet(css)
    }
    if (tag === "form") return Array.from(el.childNodes, render).join("")
    if (!allowedTags.has(tag)) return ""
    let start = "<" + tag
    for (const {name,value} of Array.from(el.attributes)) {
      if (allowedAttrs.has(name) || /^(aria|data)-[a-z0-9_-]+$/.test(name)) start += ` ${name}="${escapeHTML(value)}"`
    }
    if (disabledTags.has(tag)) start += " disabled"
    start += ">"
    if (voidTags.has(tag)) return start
    return start + Array.from(el.childNodes, render).join("") + "</" + tag + ">"
  }
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${policy}">` +
    '<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    "</head><body>" + Array.from(root.childNodes, render).join("") + "</body></html>"
}

export function staticPreview(files: Source[], selected: string) {
  const pages = files.filter(f => /\.html?$/i.test(f.path))
  const page = pages.find(f => f.path === selected) || pages.find(f => /^index\.html?$/i.test(f.path)) || pages[0]
  if (!page) throw Error("Add an HTML file to preview. Link CSS files with a relative path.")
  // An inert template in a detached document avoids even preloading remote images or frames.
  const template = document.implementation.createHTMLDocument().createElement("template")
  template.innerHTML = page.content
  return {path: page.path, html: renderStatic(template.content, page.path, files)}
}

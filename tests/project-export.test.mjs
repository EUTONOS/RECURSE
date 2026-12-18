import {test} from "node:test"
import assert from "node:assert/strict"
import {crc32} from "node:zlib"
import {projectZip, renderStatic, staticPreview} from "../lib/project-export.ts"

const source = (path, content = "") => ({path, content, updated: 1700000000000})

test("stored ZIP central directory and local headers preserve nested UTF-8 names, contents and CRCs", () => {
  const files = [
    source("src/Été 🍃.js", "const price = '€12'\r\n"),
    source("empty.txt"), source("limit.txt", "a".repeat(65536))
  ]
  const zip = Buffer.from(projectZip(files))
  const end = zip.length - 22
  assert.equal(zip.readUInt32LE(end), 0x06054b50)
  assert.equal(zip.readUInt16LE(end + 10), files.length)
  const start = zip.readUInt32LE(end + 16)
  assert.equal(start + zip.readUInt32LE(end + 12), end)
  let pos = start, offset = 0
  for (const {path, content} of files) {
    const bytes = Buffer.from(content)
    assert.equal(zip.readUInt32LE(pos), 0x02014b50)
    assert.equal(zip.readUInt32LE(pos + 42), offset)
    assert.equal(zip.readUInt32LE(offset), 0x04034b50)
    assert.equal(zip.readUInt16LE(offset + 6), 0x800)
    assert.equal(zip.readUInt16LE(offset + 8), 0)
    assert.equal(zip.readUInt32LE(offset + 14), crc32(bytes))
    assert.equal(zip.readUInt32LE(pos + 16), crc32(bytes))
    assert.equal(zip.readUInt32LE(pos + 24), bytes.length)
    const nameLength = zip.readUInt16LE(pos + 28)
    assert.equal(zip.readUInt16LE(offset + 26), nameLength)
    assert.equal(zip.toString("utf8", pos + 46, pos + 46 + nameLength), path)
    const dataStart = offset + 30 + nameLength
    assert.equal(zip.toString("utf8", offset + 30, dataStart), path)
    offset = dataStart + bytes.length
    assert.deepEqual(zip.subarray(dataStart, offset), bytes)
    pos += 46 + nameLength
  }
  assert.equal(pos, end)
  assert.equal(offset, start)
})

test("ZIP blocks unsafe paths and file/folder conflicts in either order", () => {
  for (const path of ["/abs", "../bad", "ok/../bad", "c:drive", "x\\y", "a//b", "NUL.txt"]) {
    assert.throws(() => projectZip([source(path)]), /Invalid file path/)
  }
  for (const [a,b] of [["a", "A"], ["e\u0301","é"], ["dir","DIR/file"], ["dir/a","dir"]]) {
    assert.throws(() => projectZip([source(a), source(b)]), /Duplicate|folder/)
  }
  assert.throws(() => projectZip([source("large", "é".repeat(32769))]), /64 KiB/)
})

const text = textContent => ({nodeType: 3, textContent})
function el(localName, attr = {}, ...childNodes) {
  return {
    localName, nodeType: 1, namespaceURI: "http://www.w3.org/1999/xhtml", childNodes,
    textContent: childNodes.map(node => node.textContent).join(""),
    attributes: Object.entries(attr).map(([name, value]) => ({name, value})),
    getAttribute: name => attr[name] ?? null
  }
}

test("static markup excludes navigation, resource attributes, active content and handlers", () => {
  const html = renderStatic({childNodes: [
    el("base", {href:"/"}), el("meta",{ "http-equiv":"refresh", content:"0;url=bad"}),
    el("img", {src:"//example.org", srcset:"//example.org", onerror:"alert()", alt:"picture"}),
    el("a", {href:"javascript:alert()", ping:"https://example.org"}, text("link")),
    el("form", {action:"/"}, el("input", {onfocus:"alert()"}), el("button", {formaction:"/"})),
    el("script", {}, text("alert()")), el("iframe", {srcdoc:"bad"}),
    el("svg", {}, el("a", {href:"/"})), el("object", {data:"bad"}),
    el("h1", {class:'safe" onclick="bad', "aria-label":"title"}, text("<b>hello & bye</b>"))
  ]}, "index.html", [])
  assert.match(html, /default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'/)
  assert.doesNotMatch(html, /<script|<iframe|<object|<svg|<form|refresh|alert|example.org|href=|onclick="/)
  assert.match(html, /<img alt="picture"><a>link<\/a><input disabled><button disabled>/)
  assert.match(html, /class="safe&quot; onclick=&quot;bad" aria-label="title">&lt;b&gt;hello &amp; bye&lt;\/b&gt;/)
})

test("preview resolves linked local CSS and prevents style breakouts", () => {
  const link = href => el("link", {rel:"stylesheet", href})
  const html = renderStatic({childNodes: [
    link("../styles/a%20b.css?v=1"), link("/styles/a%20b.css"), link("//remote.example/remote.css"),
    el("style", {}, text("span {color:blue}"))
  ]}, "pages/index.html", [
    source("styles/a b.css", "h1 {color:red} /* </style><script>alert()</script> */"),
    source("remote.css", "REMOTE")
  ])
  assert.equal(html.match(/color:red/g)?.length, 1)
  assert.match(html, /color:blue/)
  assert.doesNotMatch(html, /<script|REMOTE|remote.example/)
  assert.throws(() => staticPreview([source("app.js")], "app.js"), /HTML file/)
})


test("the same ordered snapshot produces identical ZIP bytes across time zones; old/future DOS timestamps clamp", () => {
  const previous = process.env.TZ
  try {
    process.env.TZ = "UTC"
    const files = [source("a.txt", "unchanged")]
    const utc = projectZip(files)
    process.env.TZ = "America/Los_Angeles"
    assert.deepEqual(projectZip(files), utc)
    const zip = Buffer.from(projectZip([{...source("a"), updated: 0}]))
    assert.equal(zip.readUInt16LE(10), 0)
    assert.equal(zip.readUInt16LE(12), 33)
    const future = Buffer.from(projectZip([{...source("a"), updated: Date.UTC(2200, 0, 1)}]))
    assert.equal(future.readUInt16LE(12), (127 << 9) | (12 << 5) | 31)
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})

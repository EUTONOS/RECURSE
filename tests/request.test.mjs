import test from 'node:test'
import assert from 'node:assert/strict'
import { readBody, bodyErrorResponse, requestBodyDeadlineMs, sameOrigin, mcpOrigin, isJSON } from '../lib/request.ts'
import { route } from '../lib/reviews.ts'

function request(path = '/mcp', headers = {}, body) {
  return new Request('https://private.example' + path, {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body, duplex: 'half'
  })
}

test('request bodies bound both declared and actual bytes, cancel on overflow and decode split Unicode', async () => {
  let cancelled = false
  const oversized = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(10)) }, cancel() { cancelled = true } })
  assert.equal(await readBody(request('/mcp', {}, oversized), 30), null)
  assert.equal(cancelled, true)
  cancelled = false
  const declared = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(4)) }, cancel() { cancelled = true } })
  assert.equal(await readBody(request('/mcp', { 'content-length': '31' }, declared), 30), null)
  assert.equal(cancelled, true)
  const encoded = new TextEncoder().encode('{"text":"𝄞é"}')
  const split = new ReadableStream({ start(c) { for (const byte of encoded) c.enqueue(Uint8Array.of(byte)); c.close() } })
  assert.equal(await readBody(request('/mcp', {}, split), encoded.byteLength), '{"text":"𝄞é"}')
})

test('invalid UTF-8 and stream failures become fixed sanitized errors, not replacement text or leaked exceptions', async () => {
  const broken = new ReadableStream({ pull(c) { c.error(Error('sensitive request fragment')) } })
  for (const body of [Uint8Array.from([0x22, 0xc0, 0xaf, 0x22]), broken]) {
    let captured
    await assert.rejects(readBody(request('/mcp', {}, body), 128), error => { captured = bodyErrorResponse(error); return !!captured })
    assert.equal(captured.status, 400)
    assert.match(captured.headers.get('cache-control'), /no-store/)
    assert.deepEqual(await captured.json(), { error: 'Invalid request body.' })
  }
  assert.equal(bodyErrorResponse(new Error('secret')), undefined)
})

test('a stalled request stream has a fixed deadline and is cancelled', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let cancelled = false
  const stream = new ReadableStream({ pull() { return new Promise(() => {}) }, cancel() { cancelled = true } })
  const promise = readBody(request('/mcp', {}, stream), 128)
  let response
  const assertion = assert.rejects(promise, error => { response = bodyErrorResponse(error); return !!response })
  t.mock.timers.tick(requestBodyDeadlineMs)
  await assertion
  assert.equal(response.status, 408)
  assert.deepEqual(await response.json(), { error: 'Request body timed out.' })
  assert.equal(cancelled, true)
})

test('dashboard and MCP distinguish server-to-server requests, hosted proxy rewrites and cross-origin browsers', () => {
  for (const [headers, dashboard, mcp] of [
    [{}, false, true],
    [{ origin: 'https://private.example' }, true, true],
    [{ origin: 'https://other.example' }, false, false],
    [{ origin: 'null' }, false, false],
    [{ origin: 'https://private.example/path', 'sec-fetch-site': 'same-origin' }, false, false],
    [{ origin: 'https://visible.example', 'sec-fetch-site': 'same-origin' }, true, true],
    [{ origin: 'null', 'sec-fetch-site': 'same-origin' }, false, false],
    [{ 'sec-fetch-site': 'cross-site' }, false, false],
    [{ origin: 'https://private.example', 'sec-fetch-site': 'same-site' }, false, false],
    [{ 'sec-fetch-site': 'none' }, false, true],
    [{ 'sec-fetch-site': 'none', origin: 'https://unrelated.example' }, false, false],
  ]) {
    const r = request('/mcp', headers)
    assert.equal(sameOrigin(r), dashboard, JSON.stringify(headers))
    assert.equal(mcpOrigin(r), mcp, JSON.stringify(headers))
  }
  assert.equal(isJSON(request('/mcp', { 'content-type': 'Application/JSON; charset=UTF-8' })), true)
  assert.equal(isJSON(request('/mcp', { 'content-type': 'text/plain' })), false)
})

test('MCP cross-origin discovery is denied before body reading', async () => {
  const response = await route(request('/mcp', { origin: 'https://foreign.example' }, JSON.stringify({
    jsonrpc: '2.0', method: 'tools/list', id: 1
  })), undefined)
  assert.equal(response.status, 403)
  assert.match(response.headers.get('cache-control'), /no-store/)
})

test('invalid UTF-8 is rejected safely by MCP and dashboard API routes', async () => {
  const body = Uint8Array.from([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x22, 0xc0, 0xaf, 0x22, 0x7d])
  for (const path of ['/mcp', '/api/references', '/api/workspace']) {
    const response = await route(request(path, { origin: 'https://private.example', 'oai-authenticated-user-id': 'test' }, body), {})
    assert.equal(response.status, 400, path)
    assert.match(response.headers.get('cache-control'), /no-store/, path)
    assert.deepEqual(await response.json(), { error: 'Invalid request body.' }, path)
  }
})

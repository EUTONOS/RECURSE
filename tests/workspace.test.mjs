import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { route } from '../lib/reviews.ts'
import { workspaceCall, workspaceTools } from '../lib/workspace.ts'
import { validWorkspacePath, validateWorkspacePaths, validateWorkspaceImportPaths, portableArchiveName } from '../lib/workspace-contract.ts'

function storage(t) {
  const sql = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true })
  t.after(() => sql.close())
  const migrations = new URL('../drizzle/', import.meta.url)
  for (const file of readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()) {
    sql.exec(readFileSync(new URL(file, migrations), 'utf8'))
  }
  const wrap = (q, args = []) => ({
    bind: (...params) => wrap(q, params),
    run: async () => ({ meta: q.run(...args) }),
    first: async () => q.get(...args),
    all: async () => ({ results: q.all(...args) })
  })
  return { sql, prepare: text => wrap(sql.prepare(text)) }
}

const origin = 'https://recurse.invalid'
function client(db, owner = 'alice') {
  const headers = { 'content-type': 'application/json', origin }
  if (owner) headers['oai-authenticated-user-id'] = owner
  const post = (body, extraHeaders = {}, path = '/api/workspace') => route(new Request(origin + path, {
    headers: { ...headers, ...extraHeaders }, method: 'POST', body
  }), db)
  const web = async (name, args = {}, status = 200) => {
    const res = await post(JSON.stringify({ name, arguments: args }))
    assert.equal(res.status, status)
    assert.match(res.headers.get('cache-control'), /no-store/)
    return res.json()
  }
  const mcp = async (name, args = {}, failure = false) => {
    const res = await post(JSON.stringify({
      id: 1, jsonrpc: '2.0', method: 'tools/call', params: { name, arguments: args }
    }), {}, '/mcp')
    const { result } = await res.json()
    assert.equal(!!result.isError, failure)
    assert.equal(result.content.length, 1)
    return failure ? result.content[0].text : JSON.parse(result.content[0].text)
  }
  const call = (name, args = {}) => workspaceCall(db, owner, name, args)
  const create = async (name = 'Sample') => (await call('workspace_create', { name })).project.project_id
  const write = (project_id, path, content = '', expected_revision = 0) =>
    call('workspace_write', { project_id, path, content, expected_revision })
  return { post, web, mcp, call, create, write }
}

test('MCP and dashboard share private files across sessions without exposing content or writing review history', async t => {
  const db = storage(t)
  const { mcp } = client(db)
  const { web } = client(db)
  assert.deepEqual(workspaceTools.map(tool => tool.name), ['workspace_create', 'workspace_update', 'workspace_list', 'workspace_read', 'workspace_write', 'workspace_preview', 'workspace_publish', 'workspace_deploy_status', 'workspace_rollback'])
  assert.ok(workspaceTools.every(tool => !tool.inputSchema.additionalProperties))
  assert.ok(workspaceTools.find(tool => tool.name === 'workspace_write').inputSchema.required.includes('expected_revision'))
  const { project } = await mcp('workspace_create', { name: " Alice's demo " })
  assert.equal(project.name, "Alice's demo")
  const { project_id } = project
  assert.deepEqual(await web('workspace_list', { project_id }), { project, files: [] })
  const path = 'src/app.ts'
  const content = "const x = 'UTF-8 🌿'\r\n  "
  const { file } = await web('workspace_write', { project_id, path, content, expected_revision: 0 })
  assert.deepEqual(file, { path, revision: 1, updated: file.updated, bytes: Buffer.byteLength(content) })
  const other = await mcp('workspace_write', { project_id, path: 'notes.md', content: 'private', expected_revision: 0 })
  const summary = await mcp('workspace_list', { project_id })
  assert.deepEqual(summary.files, [other.file, file])
  assert.equal(summary.project.file_count, 2)
  assert.equal(summary.project.bytes, file.bytes + 7)
  assert.deepEqual(await web('workspace_list'), { projects: [summary.project] })
  assert.deepEqual(await mcp('workspace_read', { project_id, path }), { file: { ...file, content } })
  assert.match(await mcp('workspace_list', { project_id, include_content: true }, true), /unexpected fields/)
  assert.equal(db.sql.prepare('SELECT count(*) AS n FROM reviews').get().n, 0)
})

test('account isolation includes list, file reads, writes, export and deletion', async t => {
  const db = storage(t), a = client(db), b = client(db, 'bob')
  const project_id = await a.create()
  const path = 'secret.txt'
  await a.write(project_id, path, 'private')
  assert.deepEqual(await b.web('workspace_list'), { projects: [] })
  for (const [name, args] of [
    ['workspace_list', {}],
    ['workspace_read', { path }],
    ['workspace_write', { path, content: 'replaced', expected_revision: 1 }],
    ['workspace_write', { path: 'other', content: 'new', expected_revision: 0 }],
    ['workspace_export', {}],
    ['workspace_delete', { confirmation: 'Sample' }]
  ]) {
    const { error } = await b.web(name, { project_id, ...args }, 404)
    assert.match(error, /not found/)
  }
  assert.match(await b.mcp('workspace_list', { owner: 'alice' }, true), /unexpected fields/)
  const own = await b.create()
  assert.notEqual(own, project_id)
  await b.write(own, path, 'other')
  assert.equal((await a.web('workspace_read', { project_id, path })).file.content, 'private')
  await assert.rejects(client(db, '').call('workspace_list'), { status: 401 })
  await client(db, '').web('workspace_list', {}, 401)
})

test('only one writer wins each revision, and updates never create a missing path', async t => {
  const u = client(storage(t))
  const id = await u.create()
  const path = 'a'
  for (const revision of [0, 1]) {
    const outcomes = await Promise.allSettled(['left', 'right'].map(text => u.write(id, path, text, revision)))
    assert.equal(outcomes.filter(x => x.status === 'fulfilled').length, 1)
    const conflict = outcomes.find(x => x.status === 'rejected')
    assert.equal(conflict.reason.status, 409)
    assert.match(conflict.reason.message, /revision conflict/)
    const { file } = await u.web('workspace_read', { project_id: id, path })
    assert.equal(file.content, outcomes[0].status === 'fulfilled' ? 'left' : 'right')
    assert.equal(file.revision, revision + 1)
  }
  await assert.rejects(u.write(id, 'missing', 'x', 1), { status: 404 })
  for (const expected_revision of [undefined, null, -1, 0.5, '2', false, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(u.call('workspace_write', { project_id: id, path, content: '', expected_revision }), { status: 400 })
  }
  assert.equal((await u.write(id, path, '', 2)).file.bytes, 0)
})

test('paths are portable, normalized and never overlap a folder or another ZIP entry', async t => {
  const u = client(storage(t)), id = await u.create()
  for (const path of [null, '', '/', '../file', 'a/../b', './x', 'a//b', '/a', 'a/', '\\root', 'C:/x',
    'a:b', 'a\n', 'a\0', 'a\u202e.txt', '\ud800', 'a.', 'x /a', 'con', 'NUL.txt', 'x/COM2.txt', 'x'.repeat(201), '界'.repeat(86)]) {
    assert.equal(validWorkspacePath(path), false)
    await assert.rejects(u.write(id, path), { status: 400 })
  }
  await u.write(id, '.config/cafe\u0301.js')
  assert.equal((await u.web('workspace_read', { project_id: id, path: '.config/café.js' })).file.path, '.config/café.js')
  for (const path of ['.CONFIG/CAFÉ.js', '.config', '.config/café.js/more']) {
    await assert.rejects(u.write(id, path), { status: 409 })
  }
  await u.write(id, 'x'.repeat(200))
})

test('large UTF-8 text survives both dashboard and MCP, malformed and binary data leave no changes', async t => {
  const u = client(storage(t)), project_id = await u.create()
  const input = { project_id, path: 'test', expected_revision: 0 }
  const content = '🌿'.repeat(320000) // 1.28 MB: larger than the old 64 KiB and 400 KiB caps.
  const { file } = await u.mcp('workspace_write', { ...input, content })
  assert.equal(file.bytes, Buffer.byteLength(content))
  const read = () => u.web('workspace_read', { project_id, path: 'test' })
  assert.equal((await read()).file.content, content)
  const replacement = content + '"\\'.repeat(10000)
  await u.web('workspace_write', { ...input, expected_revision: 1, content: replacement })
  assert.equal((await u.mcp('workspace_read', { project_id, path: 'test' })).file.content, replacement)
  for (const content of ['\0', '\ud800', null, [], 42]) {
    await u.web('workspace_write', { ...input, expected_revision: 2, content }, 400)
  }
  assert.equal((await read()).file.revision, 2)
  assert.equal((await u.post('x'.repeat(410000))).status, 400)
  const tool = workspaceTools.find(t => t.name === 'workspace_write')
  assert.equal(tool.inputSchema.properties.content.maxLength, undefined)
})

test('workspace permits more than 50 projects and 100 files and retains name and revision checks', async t => {
  const db = storage(t), u = client(db)
  for (const name of ['', '  ', 'a'.repeat(81), 'with\0nul', 'bad\nname', false]) {
    await assert.rejects(u.create(name), { status: 400 })
  }
  const id = await u.create()
  await assert.rejects(u.create(' Sample '), /already exists/)
  for (let i = 1; i < 55; i++) await u.create('project ' + i)
  assert.equal((await u.web('workspace_list')).projects.length, 55)
  await client(db, 'other').create('one more')
  for (let i = 0; i < 125; i++) await u.write(id, String(i))
  assert.equal((await u.write(id, '0', 'ok', 1)).file.revision, 2)
  assert.equal((await u.web('workspace_list', { project_id: id })).files.length, 125)
})

test('known provider size failures produce a sanitized explicit error', async t => {
  const db = storage(t), u = client(db), id = await u.create()
  db.prepare = () => { throw new Error('SQLITE_TOOBIG: sensitive bound text') }
  const {error} = await u.web('workspace_write', {project_id:id,path:'x',content:'x',expected_revision:0},413)
  assert.match(error, /storage provider’s size limit/)
  assert.doesNotMatch(error, /sensitive|SQLITE/)
})

test('export and deletion are dashboard-only, removal requires exact confirmation and cascades atomically', async t => {
  const db = storage(t), u = client(db)
  const project_id = await u.create(), keep = await u.create('Other')
  const { file } = await u.write(project_id, 'app.js', 'demo')
  await u.write(keep, 'keep', 'untouched')
  const del = { project_id, confirmation: 'Sample' }
  for (const name of ['workspace_delete', 'workspace_export']) {
    await assert.rejects(u.call(name, { project_id }), /not supported/)
    await u.mcp(name, del, true)
  }
  for (const confirmation of [undefined, 'sample', 'Sample ']) {
    await u.web('workspace_delete', { project_id, confirmation }, 400)
  }
  assert.deepEqual((await u.web('workspace_export', { project_id })).files, [{ ...file, content: 'demo' }])
  db.sql.exec("CREATE TRIGGER refuse BEFORE DELETE ON workspace_files BEGIN SELECT RAISE(ABORT, 'sensitive failure'); END")
  const failed = await u.web('workspace_delete', del, 503)
  assert.doesNotMatch(failed.error, /sensitive failure|SQL/)
  assert.equal((await u.web('workspace_list', { project_id })).project.file_count, 1)
  db.sql.exec('DROP TRIGGER refuse')
  assert.deepEqual(await u.web('workspace_delete', del), { deleted: true, project_id })
  await u.web('workspace_list', { project_id }, 404)
  assert.deepEqual(db.sql.prepare('SELECT path FROM workspace_files').all().map(f => f.path), ['keep'])
})

test('dashboard rejects cross-origin and malformed requests, storage errors cannot leak via MCP', async t => {
  const db = storage(t), u = client(db)
  const body = JSON.stringify({ name: 'workspace_create', arguments: { name: 'test' } })
  assert.equal((await u.post(body, { origin: 'https://elsewhere.invalid' })).status, 403)
  assert.equal((await u.post(body, { 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal((await u.post(body, { 'content-type': 'text/plain' })).status, 415)
  for (const raw of ['{', 'null', '[]', '{"name":"workspace_list","arguments":[]}']) {
    assert.equal((await u.post(raw)).status, 400)
  }
  assert.deepEqual(await u.web('workspace_list'), { projects: [] })
  db.prepare = () => { throw new Error('Workspace secret values, SQL and bound content') }
  const error = await u.mcp('workspace_list', {}, true)
  assert.match(error, /storage is unavailable/)
  assert.doesNotMatch(error, /secret|SQL|bound content/)
})


test('lost acknowledgement retry returns only the matching saved revision and exact content', async t => {
  const db = storage(t), alice = client(db), bob = client(db, 'bob')
  const id = await alice.create()
  const first = await alice.write(id, 'café.txt', 'hello 🌿', 0)
  assert.deepEqual(await alice.write(id, 'cafe\u0301.txt', 'hello 🌿', 0), first)
  await assert.rejects(alice.write(id, 'café.txt', 'other', 0), {status: 409})
  await assert.rejects(bob.write(id, 'café.txt', 'hello 🌿', 0), {status: 404})
  const second = await alice.write(id, 'café.txt', 'new', 1)
  assert.deepEqual(await alice.write(id, 'café.txt', 'new', 1), second)
  await assert.rejects(alice.write(id, 'café.txt', 'hello 🌿', 0), {status: 409})
  await assert.rejects(alice.write(id, 'café.txt', 'different', 1), {status: 409})
})

test('batch path validation catches existing and within-batch portable conflicts', () => {
  validateWorkspacePaths(['src/a', 'src/b', 'docs/readme'])
  for (const paths of [['a', 'A'], ['é', 'e\u0301'], ['src', 'SRC/a'], ['dir/a', 'DIR'], ['ok', '../bad']]) {
    assert.throws(() => validateWorkspacePaths(paths))
  }
})


test('browser import preflight blocks conventional credentials and repository internals without blocking templates', () => {
  validateWorkspaceImportPaths(['app/index.html', 'app/.env.example', 'app/.env.local.sample', 'app/.dev.vars.template', 'docs/key.pub', '.gitignore', '.npmrc'])
  for (const path of ['app/.env', 'app/.ENV.local', '.git/config', 'repo/.git', 'repo/.HG/store', 'app/.dev.vars', 'home/.ssh/id_rsa', 'id_ed25519', '.aws/credentials', '.kube/config', '_netrc', 'my.p12']) {
    assert.throws(() => validateWorkspaceImportPaths(['app/index.html', path]), /Potential credential or repository metadata/)
  }
  assert.throws(() => validateWorkspaceImportPaths(['../bad']), /Invalid file path/)
  assert.equal(portableArchiveName('Demo / App'), 'Demo _ App.zip')
  assert.equal(portableArchiveName('CON'), 'project.zip')
  assert.equal(portableArchiveName('..'), 'project.zip')
  assert.equal(portableArchiveName('a'), 'a.zip')
})

test('registry descriptions are listed across dashboard and MCP, owner-scoped and editable without changing files', async t => {
  const db = storage(t), alice = client(db), bob = client(db, 'bob')
  const {project} = await alice.mcp('workspace_create', {name: 'Neon Rival III', description: 'Mobile arcade fighter'})
  const project_id = project.project_id
  await alice.write(project_id, 'src/index.html', 'game')
  assert.equal((await alice.web('workspace_list')).projects[0].description, 'Mobile arcade fighter')
  const {project:updated} = await alice.mcp('workspace_update', {project_id, description:'Fighting game — playable HTML'})
  assert.equal(updated.description, 'Fighting game — playable HTML')
  assert.equal(updated.project_id, project_id)
  assert.equal(updated.file_count, 1)
  assert.equal((await alice.web('workspace_list',{project_id})).project.description, updated.description)
  assert.equal((await alice.web('workspace_read',{project_id,path:'src/index.html'})).file.content,'game')
  await bob.web('workspace_update',{project_id,description:'not mine'},404)
  assert.deepEqual((await bob.web('workspace_list')).projects, [])
  await alice.web('workspace_update',{project_id,description:null},400)
  assert.equal((await alice.web('workspace_update',{project_id,description:''})).project.description,'')
})

test('description migration keeps legacy project IDs and text files intact', () => {
  const sql = new DatabaseSync(':memory:', {enableForeignKeyConstraints:true})
  try {
    for(const file of ['0000_aberrant_gunslinger.sql','0001_workspace.sql'])sql.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'))
    sql.prepare("INSERT INTO workspace_projects (id,owner,name,created) VALUES (?,?,?,?)").run('old','alice','Legacy',123)
    sql.prepare("INSERT INTO workspace_files (project_id,path,portable_path,revision,bytes,updated,content) VALUES (?,?,?,?,?,?,?)").run('old','a','A',3,4,456,'game')
    sql.exec(readFileSync(new URL('../drizzle/0002_clammy_bastion.sql',import.meta.url),'utf8'))
    assert.deepEqual({...sql.prepare('SELECT id,name,description,metadata_updated FROM workspace_projects').get()},{id:'old',name:'Legacy',description:'',metadata_updated:0})
    assert.equal(sql.prepare('SELECT content FROM workspace_files WHERE project_id=?').get('old').content,'game')
    assert.equal(sql.prepare('SELECT revision FROM workspace_files WHERE project_id=?').get('old').revision,3)
  } finally { sql.close() }
})

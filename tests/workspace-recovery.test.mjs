import test from 'node:test'
import assert from 'node:assert/strict'
import { parseRecovery, recoveryKey } from '../lib/workspace-recovery.ts'

test('recovery is scoped to a project and records a coherent base revision', () => {
  const draft = {projectId: 'p1', basePath: 'a.txt', baseRevision: 2, path: 'a.txt', content: 'unsaved 🌿'}
  assert.equal(recoveryKey('p1'), 'recurse-draft:p1')
  assert.deepEqual(parseRecovery(JSON.stringify(draft), 'p1'), draft)
  assert.equal(parseRecovery(JSON.stringify(draft), 'p2'), undefined)
  for (const bad of [null, '{', '{}', JSON.stringify({...draft, baseRevision: -1}),
    JSON.stringify({...draft, baseRevision: 1.5}), JSON.stringify({...draft, path: 'other'}),
    JSON.stringify({...draft, baseRevision: 0}), JSON.stringify({...draft, content: 1})]) {
    assert.equal(parseRecovery(bad, 'p1'), undefined)
  }
  const newFile = {...draft, basePath: '', baseRevision: 0, path: ''}
  assert.deepEqual(parseRecovery(JSON.stringify(newFile), 'p1'), newFile)
})

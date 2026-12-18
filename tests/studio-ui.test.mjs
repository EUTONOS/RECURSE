import test from 'node:test'
import assert from 'node:assert/strict'
import {studioHtml,studioUri} from '../tools/studio-ui.ts'
test('studio resource includes bridge and explicit Done',()=>{
 assert.equal(studioUri,'ui://recurse/studio')
 for(const x of ['ui/initialize','ui/notifications/initialized','tools/call','workspace_write','ui/message','Done & submit','expected_revision'])assert.ok(studioHtml.includes(x))
 const m=studioHtml.match(/<script>([\s\S]*?)<\/script>/)
 assert.ok(m)
 assert.doesNotThrow(()=>new Function(m[1]))
 assert.doesNotMatch(studioHtml,/<script[^>]+src=/)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {afterSelection,previewLane} from '../lib/review-profiles.ts'

test('resume is a distinct strict route',()=>{
 const id='0123456789abcdef0123456789ABCDEF'
 assert.equal(afterSelection(-2,id).prompt,'resume '+id)
 for(const value of ['', 'abc', id+' extra', id+'0', 'g'.repeat(32)]) assert.equal(afterSelection(-2,value).prompt,'')
 assert.equal(afterSelection(0,'resume the work').prompt,'auto resume the work')
})
test('lane previews cover common tasks and remain local',()=>{
 for(const [text,lane] of [['debug this error','debugging'],['review this invoice','review'],['review this code','review'],['plan to fix a bug','planning'],['review and fix this bug','debugging'],['plan a release','planning'],['say hello','general'],['find official sources','research'],['build a stopwatch','coding']]) assert.equal(previewLane(text),lane)
})

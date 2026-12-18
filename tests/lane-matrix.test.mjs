import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lanes,isLane,laneFromKind,reviewStages,assignmentFor} from '../lib/review-lanes.ts'

test('lane matrix has exactly the requested actionable stages',()=>{
 for(const lane of lanes) for(const total of [2,3,4,5]){
  const stages=reviewStages(lane,total)
  assert.equal(stages.length,total)
  assert.ok(stages.every(s=>s.title && s.detail))
  for(let n=1;n<=total;n++)assert.match(assignmentFor(lane,total,n),new RegExp(stages[n-1].title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')))
  assert.throws(()=>assignmentFor(lane,total,total+1))
 }
 assert.equal(isLane('finance'),false)
 assert.equal(laneFromKind('lane:coding'),'coding')
 for(const kind of [null,'coding','review','finance','lane:general:private','lane:unknown'])assert.equal(laneFromKind(kind),'general')
 assert.throws(()=>reviewStages('coding',1))
 assert.throws(()=>reviewStages('invalid',3))
})

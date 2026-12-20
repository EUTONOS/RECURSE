import assert from 'node:assert/strict'
import {test} from 'node:test'
import {assignmentFor,reviewStages,lanes} from '../lib/review-lanes.ts'
import {activityProgress,describeHandoff} from '../lib/activity.ts'
import {passCount,afterSelection} from '../lib/review-profiles.ts'
test('Ultra adds breadth and verification without a premature final answer',()=>{
 for(const lane of lanes){
  const pro=reviewStages(lane,5),ultra=reviewStages(lane,7,true)
  assert.deepEqual(ultra[0],pro[0])
  if(lane==='coding')assert.notDeepEqual(ultra.slice(1,5),pro.slice(1))
  else assert.deepEqual(ultra.slice(1,5),pro.slice(1))
  assert.equal(ultra.length,7)
  for(let i=1;i<=5;i++){
   assert.match(assignmentFor(lane,7,i,true),/6–15/)
   assert.match(assignmentFor(lane,5,i),/5–10/)
  }
  assert.match(assignmentFor(lane,7,5,true),/Do not give the final answer yet/)
  assert.match(assignmentFor(lane,7,6,true),/never invent claims/)
  assert.match(assignmentFor(lane,7,7,true),/^Final pass/)
  assert.throws(()=>reviewStages(lane,5,true))
  assert.throws(()=>reviewStages(lane,7))
 }
})
test('Ultra dashboard distinguishes prompt handoff from verification',()=>{
 assert.equal(passCount('Ultra'),7)
 assert.equal(passCount('PRO'),5)
 const row={id:'a',profile:'Ultra',state:'final',step:6,started:0,updated:100,checkpoints:[0,20,30,50,80,100]}
 assert.deepEqual(activityProgress(row),{total:7,recorded:6,instructed:7,status:'Final prompt sent'})
 assert.match(describeHandoff(row),/No further check-in expected/)
 assert.equal(afterSelection(5,'Review a claim').prompt,'ultra Review a claim')
 assert.equal(afterSelection(0,'Ultra wide monitors').prompt,'auto Ultra wide monitors')
})

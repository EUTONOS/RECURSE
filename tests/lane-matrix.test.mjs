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

test('each workflow applies the requested breadth and evidence checks through the final pass',()=>{
 const scenarios={
  research:/rival/,coding:/state changes/,debugging:/reproduction/,review:/counterexample/,planning:/downstream impact/,general:/interpretation/
 }
 for(const lane of lanes)for(const [n,range] of [[2,'2–5'],[3,'2–5'],[4,'2–5'],[5,'3–10'],[7,'4–15']]){
  for(let i=1;i<=n;i++){
   const prompt=assignmentFor(lane,n,i,n===7)
   assert.deepEqual(prompt.match(/\d+–\d+/g),[range])
   assert.match(prompt,/Investigate every question, including follow-ups/)
   assert.match(prompt,/Choose depth per question/)
   assert.match(prompt,/Follow relevant tangents/)
   assert.match(prompt,/thought experiment for each material finding/)
   assert.match(prompt,scenarios[lane])
   assert.match(prompt,/Separate predictions from observations/)
   assert.match(prompt,/specific gap after attempting/)
   assert.doesNotMatch(prompt,/do not broaden|pursue the most consequential|target the most consequential unresolved/i)
   assert.equal(prompt.startsWith('Final pass.'),i===n)
  }
 }
})

test('coding compares before edits, retains implementation, testing and review even at medium',()=>{
 for(const n of [2,3,4,5,7]){
  const stages=reviewStages('coding',n,n===7)
  const sent=stages.slice(1).map(s=>s.detail).join(' ')
  assert.match(stages[0].detail,/baseline behavior/)
  assert.doesNotMatch(stages[0].detail,/initial patch/)
  assert.match(sent,/Before editing, .*compare.*implement.*test.*review the diff/i)
  assert.match(sent,/unrun checks|unrun tests/)
  if(n>=4)assert.match(stages[1].detail,/interfaces.*rollback/)
  if(n>=5)assert.match(stages[3].detail,/regressions and recovery/)
  if(n===7){
   assert.match(stages[1].detail,/competing designs/)
   assert.match(stages[3].detail,/interrupted writes/)
   assert.match(stages[5].detail,/Try to disprove each/)
  }
 }
})

test('short modes keep every post-registration objective in the assignments actually delivered',()=>{
 for(const lane of lanes.filter(l=>l!=='coding')){
  const required=reviewStages(lane,5).slice(1)
  for(const count of [2,3,4]){
   const sent=reviewStages(lane,count).slice(1).map(s=>s.detail).join(' ')
   assert.equal(sent,required.map(s=>s.detail).join(' '))
  }
 }
})

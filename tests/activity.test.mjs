import {test} from 'node:test'
import assert from 'node:assert/strict'
import {activityProgress,finished} from '../lib/activity.ts'
test('PRO final dispatch preserves its actual recorded count',()=>{
 const r={profile:'PRO',step:4,state:'final'}
 assert.deepEqual(activityProgress(r),{total:5,recorded:4,instructed:5,status:'Final prompt sent'})
 assert.equal(finished(r),true)
})
test('High awaiting check-in remains 1/3',()=>{
 assert.deepEqual(activityProgress({profile:'High',step:1,state:'pending'}),{total:3,recorded:1,instructed:1,status:'Awaiting check-in'})
})
test('all modes and historical completion, blocked and expired',()=>{
 for(const [i,profile] of ['Medium','High','Extra High','PRO'].entries()){
  const total=i+2
  for(const state of ['pending','blocked','expired','complete','final']){
   const step=state==='complete'?total:state==='final'?total-1:1
   const r={profile,step,state},p=activityProgress(r)
   assert.equal(p.recorded,step)
   assert.equal(p.total,total)
   assert.equal(p.instructed,state==='final'?total:step)
   assert.equal(finished(r),['final','complete'].includes(state))
  }
 }
})

import {describeHandoff,diagnosticsCounts} from '../lib/activity.ts'
test('diagnostics separate requests, elapsed runs, missing check-ins and delivery',()=>{
 const r={profile:'PRO',state:'pending',step:1}
 assert.match(describeHandoff(r),/pass 2 check-in/)
 assert.match(describeHandoff({...r,state:'expired'}),/No check-in for pass 2/)
 assert.match(describeHandoff({...r,state:'final',step:4}),/No further check-in/)
 assert.equal(diagnosticsCounts(r),null)
 assert.deepEqual(diagnosticsCounts({...r,diagnostics:{retry:2,stale:1,conflict:1,resume:3}}),{retries:2,rejected:2,resumes:3})
})
import {diagnostics} from '../lib/diagnostics.ts'
test('dashboard reads versioned diagnostic records and omits free text',()=>{
 assert.deepEqual(diagnostics('{"schema":1,"version":"1.5.9","retry":1,"description":"redact"}'),{version:'1.5.9',retry:1})
 assert.equal(diagnostics('{"schema":1,"version":"unrecognized"}'),undefined)
})

import {formatActivityTime,recoveryAvailable} from '../lib/activity.ts'
test('recovery supports legacy and final rows only within their window',()=>{
 const now=100000000
 assert.equal(recoveryAvailable({state:'pending',updated:now-1},now),true)
 assert.equal(recoveryAvailable({state:'final',updated:now-1},now),true)
 assert.equal(recoveryAvailable({state:'final',updated:now-86400000},now),false)
 assert.equal(recoveryAvailable({state:'complete',updated:now-1},now),false)
 assert.equal(recoveryAvailable({state:'pending',updated:NaN},now),false)
 assert.equal(formatActivityTime(NaN),'Time unavailable')
 assert.equal(formatActivityTime(1e100),'Time unavailable')
})

test('unknown review state never displays an instructed final pass',()=>{
 const r={profile:'PRO',step:8,state:'unknown'}
 assert.deepEqual(activityProgress(r),{total:5,recorded:0,instructed:0,status:'Unknown'})
 assert.equal(finished(r),false)
 assert.match(describeHandoff(r),/status is unavailable/)
})

import {runTimeline,trackerTime} from '../lib/activity.ts'

test('each pass freezes at the next check-in, including after missing several polls',()=>{
 const run={profile:'Ultra',state:'pending',step:1,started:1000,updated:1000,checkpoints:[1000]}
 assert.equal(runTimeline(run,7000).passes[1].ms,6000)
 const next={...run,step:3,updated:24000,checkpoints:[1000,9000,24000]}
 const track=runTimeline(next,30000)
 assert.deepEqual(track.passes.map(p=>p.state),['start','recorded','recorded','active','waiting','waiting','waiting'])
 assert.deepEqual(track.passes.map(p=>p.ms),[null,8000,15000,6000,null,null,null])
 assert.equal(track.elapsed,29000)
 assert.deepEqual(runTimeline(next,42000).passes.map(p=>p.ms),[null,8000,15000,18000,null,null,null])
 const final={...run,state:'final',step:6,updated:85000,checkpoints:[1000,9000,24000,33000,60000,85000]}
 const end=runTimeline(final,90000)
 assert.equal(end.elapsed,84000)
 assert.deepEqual(end.passes[6],{state:'sent',ms:null})
 assert.deepEqual(runTimeline(final,10**10),end)
 assert.equal(trackerTime(61000),'1:01')
 assert.equal(trackerTime(3690000),'1h01')
})

test('no fabricated durations on immediate handoff, stopped reviews or incomplete history',()=>{
 const r={profile:'Medium',state:'final',step:1,started:1000,updated:1000,checkpoints:[1000]}
 assert.deepEqual(runTimeline(r,2000),{passes:[{state:'start',ms:null},{state:'sent',ms:null}],elapsed:null})
 const high={...r,profile:'High'}
 const blocked={...high,state:'blocked',updated:31000}
 assert.deepEqual(runTimeline(blocked,90000).passes[1],{state:'blocked',ms:30000})
 assert.equal(runTimeline({...high,state:'expired'},86402000).elapsed,null)
 assert.equal(runTimeline({...high,state:'unknown'},3500).elapsed,null)
 assert.equal(runTimeline({...high,state:'pending'},0).elapsed,null)
 for(const checkpoints of [[1000],[1000,5],[],[1000,NaN]]){
  assert.equal(runTimeline({...high,step:2,checkpoints},33000).elapsed,null)
 }
 const old=runTimeline({...r,state:'complete',step:2,updated:2700,checkpoints:[1000,2700]},4000)
 assert.equal(old.elapsed,1700)
 assert.deepEqual(old.passes[1],{state:'recorded',ms:1700})
})

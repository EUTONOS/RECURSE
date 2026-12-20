import appPackage from '../package.json' with {type:'json'}
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {modeQuestions,lanes,assignmentFor,persistentAssignment} from '../lib/review-lanes.ts'
import {passCount,persistentProfile} from '../lib/review-profiles.ts'
import {activityProgress,blockerDisplay,blockerPausedPass,describeHandoff,finished,runTimeline} from '../lib/activity.ts'
import {route} from '../lib/reviews.ts'

test('shared mode guidance describes exact normal pass counts, question ranges and closing follow-ups',()=>{
 for(const [name,passes,base,followups] of [
   ['Medium',2,'2–5',0],['High',3,'2–5',0],['Extra High',4,'2–5',0],
   ['PRO',5,'5–10',0],['Ultra',7,'6–15',0],[persistentProfile,0,'5–10',2]
 ]){
  assert.equal(passCount(name),passes)
  assert.deepEqual(modeQuestions(name),{base,followups})
  for(const lane of lanes){
   if(passes)assert.match(assignmentFor(lane,passes,passes,name==='Ultra'),new RegExp('Generate '+base+' distinct'))
   else for(const closing of [false,true]){
    const value=persistentAssignment(lane,closing)
    assert.match(value,/Generate 5–10 distinct/)
    assert.match(value,/Generate at least 2 follow-up questions/)
   }
  }
 }
})

function fixture(t){
 const sql=new DatabaseSync(':memory:')
 t.after(()=>sql.close())
 sql.exec(readFileSync(new URL('../drizzle/0000_aberrant_gunslinger.sql',import.meta.url),'utf8'))
 const wrap=(q,a=[])=>({bind:(...b)=>wrap(q,b),run:async()=>({meta:q.run(...a)}),first:async()=>q.get(...a),all:async()=>({results:q.all(...a)})})
 const db={prepare:s=>wrap(sql.prepare(s)),batch:async qs=>Promise.all(qs.map(q=>q.run()))}
 const header=owner=>owner?{'oai-authenticated-user-id':owner}:{}
 const at=10000
 const get=(owner='owner',view='dashboard',now=at)=>route(new Request('https://synthetic.invalid/api/reviews?view='+view,{headers:header(owner)}),db,now)
 async function tool(name,args,now=at){
  const req=new Request('https://synthetic.invalid/mcp',{method:'POST',headers:{...header('owner'),'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})})
  const result=(await(await route(req,db,now)).json()).result
  assert.equal(result.isError??false,false,JSON.stringify(result))
  return result.structuredContent
 }
 const submit=(r,action)=>tool('submit_review',{run_id:r.run_id,ticket:r.ticket,...(action?{action}:{})})
 const resume=r=>tool('submit_review',{run_id:r.run_id,action:'resume',command:'resume'})
 const start=()=>tool('start_review',{mode:'persistent',lane:'coding'})
 const row=async(r,now=at)=>(await(await get('owner','dashboard',now)).json()).runs.find(s=>s.id===r.run_id)
 return {at,get,tool,submit,resume,start,row}
}

test('owner dashboard separates blocker reports, final and held phases from a frozen ordinary pass',async t=>{
 const f=fixture(t),run=await f.start(),initial=await f.row(run)
 const initialize=await route(new Request('https://synthetic.invalid/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize'})}),undefined)
 assert.equal((await initialize.json()).result.serverInfo.version,appPackage.version)
 assert.equal(initial.diagnostics.version,appPackage.version)
 assert.equal(blockerDisplay(initial),null)
 let r=await f.submit(run,'blocked')
 const phases=['diagnose','compare','verify','alternative','final_check','evidence_hold']
 for(const [i,phase] of phases.entries()){
  const row=await f.row(run)
  assert.deepEqual(row.blocker,{phase,reported:Math.min(i,4),limit:4,closing:false})
  assert.match(blockerPausedPass(row),new RegExp('^Pass '+(initial.step+1)+' · Work paused$'))
  assert.equal(blockerDisplay(row).attempts,Math.min(i,4)+' of 4 attempts reported')
  assert.equal(row.step,initial.step);assert.deepEqual(row.checkpoints,initial.checkpoints)
  assert.equal(row.updated,initial.updated);assert.equal(row.recovering,true);assert.equal(finished(row),false)
  const timing=runTimeline(row,f.at+8000)
  assert.deepEqual(timing.passes.at(-1),{state:'blocked',ms:null})
  assert.equal(timing.elapsed,8000)
  assert.doesNotMatch(JSON.stringify(row),/fingerprint|cause_found|waiting_evidence|synthetic\.invalid|ticket/)
  if(i===0){
   const before=r
   r=await f.submit(r);assert.deepEqual(r,before)
   assert.deepEqual(await f.resume(r),before)
   assert.equal((await(await f.get('owner','')).json())[0].blocker,undefined)
   assert.equal((await f.get('')).status,401)
   assert.deepEqual((await(await f.get('other')).json()).runs,[])
  }
  if(i<phases.length-1){
   const spent=r;r=await f.submit(r,'still_blocked');assert.deepEqual(await f.submit(spent,'still_blocked'),r)
  }
 }
 assert.equal(blockerDisplay(await f.row(run)).title,'Held: evidence missing')
 r=await f.submit(r,'cause_found')
 const hold=await f.row(run)
 assert.equal(blockerDisplay(hold).title,'Held: cause reported')
 assert.match(describeHandoff(hold),/waiting for the lead/)
 const expired=await f.row(run,f.at+86400000)
 assert.equal(expired.state,'expired');assert.equal(blockerDisplay(expired).title,'Recovery window expired')
 assert.match(describeHandoff(expired),/still unfinished/)
 r=await f.submit(r,'solved')
 const recovered=await f.row(run)
 assert.equal(r.next_pass,run.next_pass);assert.equal(r.assignment,run.assignment)
 assert.deepEqual(recovered.blocker,{phase:'cleared',closing:false})
 assert.match(blockerDisplay(recovered).detail,/agent reported recovery.*same pass/)
 assert.equal(blockerPausedPass(recovered),null)
 const moved=await f.submit(r);const next=await f.row(run)
 assert.equal(moved.passes_recorded,run.passes_recorded+1)
 assert.equal(next.blocker,undefined)
})

test('closing recovery retains its exact assignment, but legacy pause and fixed depth have no guided stage',async t=>{
 const f=fixture(t),run=await f.start()
 const pause=await f.submit(run,'pause')
 const legacy=await f.row(run)
 assert.equal(legacy.recovering,true)
 assert.equal(legacy.blocker,undefined)
 assert.match(activityProgress(legacy).status,/Troubleshooting/)
 const progressed=await f.submit(pause)
 const closing=await f.tool('final_review',{run_id:progressed.run_id,ticket:progressed.ticket})
 const blocked=await f.submit(closing,'blocked')
 const closedHold=await f.row(run)
 assert.deepEqual(closedHold.blocker,{phase:'diagnose',reported:0,limit:4,closing:true})
 assert.match(blockerPausedPass(closedHold),/Closing review paused/)
 const resumed=await f.submit(blocked,'unblocked')
 const restored=await f.row(run)
 assert.equal(resumed.assignment,closing.assignment);assert.equal(resumed.next_pass,closing.next_pass)
 assert.deepEqual(restored.blocker,{phase:'cleared',closing:true})
 assert.match(blockerDisplay(restored).detail,/same closing review/)
 const ultra=await f.tool('start_review',{mode:'ultra',lane:'coding'})
 await f.submit(ultra,'blocked')
 assert.equal((await f.row(ultra)).blocker,undefined)
})

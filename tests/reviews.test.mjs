import {test} from "node:test"
import assert from "node:assert/strict"
import {DatabaseSync} from "node:sqlite"
import {readFileSync} from "node:fs"
import {route} from "../lib/reviews.ts"
import {levels,afterSelection} from "../lib/review-profiles.ts"
function storage(workspace=false){
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../drizzle/0000_aberrant_gunslinger.sql',import.meta.url),'utf8'))
 if(workspace)sql.exec(readFileSync(new URL('../drizzle/0001_workspace.sql',import.meta.url),'utf8'))
 const wrap=(q,a=[])=>({bind:(...b)=>wrap(q,b),run:async()=>({meta:q.run(...a)}),first:async()=>q.get(...a),all:async()=>({results:q.all(...a)})})
 return {prepare:s=>wrap(sql.prepare(s)),batch:async qs=>Promise.all(qs.map(q=>q.run())),sql}
}
const start={mode:'auto_med',lane:'general'}
const pass=r=>({run_id:r.run_id,ticket:r.ticket})
function connect(db,owner='person1',time=10000){
 const h=owner?{'oai-authenticated-user-id':owner}:{}
 const rpc=async(method,params={})=>{
 const r=await route(new Request('https://example.invalid/mcp',{method:'POST',headers:{...h,'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:9,method,params})}),db,time)
 return (await r.json()).result
 }
 const invoke=async(name,args)=>{const r=await rpc('tools/call',{name,arguments:args});assert.ok(!r.isError,JSON.stringify(r));return r.structuredContent}
 const error=async(name,args)=>{const r=await rpc('tools/call',{name,arguments:args});assert.equal(r.isError,true);return r.content[0].text}
 const log=async()=>route(new Request('https://example.invalid/api/reviews',{headers:h}),db,time)
 return {rpc,invoke,error,log,submit:a=>invoke('submit_review',a)}
}
test('discovery, tool descriptions and session isolation',async()=>{
 const db=storage(), u=connect(db),v=connect(db,'person2'), anon=connect(db,'')
 assert.deepEqual((await u.rpc('server/discover')).supportedVersions,['2026-07-28'])
 assert.deepEqual((await u.rpc('tools/list')).tools.map(t=>t.name).sort(),['start_review','submit_review','workspace_list','workspace_read','workspace_write','workspace_create','check_references'].sort())
 assert.ok((await u.rpc('initialize')).capabilities.tools)
 const r=await u.invoke('start_review',start)
 assert.match(await v.error('submit_review',pass(r,1)),/not found/)
 assert.deepEqual(await (await v.log()).json(),[])
 assert.equal((await anon.log()).status,401)
 await anon.error('start_review',start)
 assert.equal(r.lane,'general')

})
for (const [i,name] of levels.entries())test(name+' ordered sequence and receipts',async()=>{
 const db=storage(),u=connect(db)
 let r=await u.invoke("start_review",{...start,mode:name})
 for(let n=1;n<i+1;n++){
   assert.equal(r.passes_recorded,n)
   assert.equal(r.next_pass,n+1)
   assert.ok(r.assignment.length>0)
   assert.match(r.next,/call submit_review exactly once/)
   assert.ok(r.ticket)
   const a=pass(r,n)
   await u.error('submit_review',{run_id:r.run_id})
   await u.error('submit_review',{...a,ticket:'f'.repeat(32)})
   r=await u.submit(a)
   assert.deepEqual(await u.submit(a),r)
   assert.equal(r.passes_recorded,n+1)
 }
 assert.equal(r.status,'final')
 assert.equal(r.passes_recorded,i+1)
 assert.equal(r.next_pass,i+2)
 assert.equal(r.ticket,undefined)
 assert.match(r.assignment,/Final pass/)
 assert.match(r.next,/answer the user directly/i)
 assert.doesNotMatch(JSON.stringify(r),/submit_review|call RECURSE/)
 const closed=await u.submit({run_id:r.run_id,action:'resume',command:'resume'})
 assert.equal(closed.status,'final')
 assert.equal(closed.assignment,r.assignment)
 assert.equal(closed.ticket,undefined)
 const [row]=await (await u.log()).json()
 assert.equal(row.checkpoints.length,i+1)
 assert.equal(row.state,'final')
 assert.equal(row.token,undefined)
 assert.ok(!JSON.stringify(db.sql.prepare('SELECT * FROM reviews').all()).includes('transient'))
})
test('concurrent submission, interruption, blocking and expiry',async()=>{
 const db=storage(),u=connect(db)
 let r=await u.invoke('start_review',{...start,mode:'pro'})
 const actions=await Promise.allSettled([u.submit(pass(r,1)),u.submit(pass(r,2))])
 assert.equal(actions.filter(t=>t.status==='fulfilled').length,2)
 assert.deepEqual(actions[0].value,actions[1].value)
 r=await u.submit({run_id:r.run_id,action:'resume',command:'resume'})
 assert.equal(r.passes_recorded,2)
 const end=await u.submit({action:'blocked',run_id:r.run_id,ticket:r.ticket})
 assert.equal(end.status,'blocked')
 assert.equal(end.passes_recorded,2)
 r=await u.invoke('start_review',{...start,mode:'high'})
 const later=connect(db,'person1',90000000)
 assert.equal((await later.submit({action:'resume',command:'resume',run_id:r.run_id})).status,'expired')
 await later.error('submit_review',pass(r,1))
})
test('retired shortcuts and old start tools cannot create runs',async()=>{
 const db=storage(), u=connect(db)
 for(const tool of ['recurse_medium','recurse_high','recurse_extra_high','recurse_pro','start_review']){
   for(const command of ['&','&med','&high','&xhigh','&pro'])await u.error(tool,{command})
 }
 await u.error('start_review',{mode:'&high',lane:'general'})
 assert.equal(db.sql.prepare('select count(*) n from reviews').get().n,0)
})
test('discovery requests only command and sequencing metadata',async()=>{
 const {tools}=await connect(storage()).rpc('tools/list')
 const [start,submit]=tools
 assert.equal(start.name,'start_review')
 assert.deepEqual(Object.keys(start.inputSchema.properties),['mode','lane'])
 assert.deepEqual(start.inputSchema.required,['mode','lane'])
 assert.match(start.description,/selected.*@/)
 assert.equal(submit.name,'submit_review')
 assert.deepEqual(Object.keys(submit.inputSchema.properties).sort(),['action','command','run_id','ticket'])
})

test('picker messages copy only the task or leading mode and disambiguate common words',()=>{
 assert.equal(afterSelection(0,'Check a plan').prompt,'Check a plan')
 assert.equal(afterSelection(0,'High school costs').prompt,'auto High school costs')
 for(const [i,word] of ['med','high','xhigh','pro'].entries())
   assert.equal(afterSelection(i+1,'Check a plan').prompt,word+' Check a plan')
 assert.equal(afterSelection(-2,'bad ID').prompt,'')
 assert.equal(afterSelection(-2,'a'.repeat(32)).prompt,'resume '+'a'.repeat(32))
})

test('selected plugin supports automatic and fixed depths across all lanes, including recovery',async()=>{
 const schema=(await connect(storage()).rpc('tools/list')).tools[0].inputSchema.properties
 assert.deepEqual(schema.mode.enum,['med','high','xhigh','pro','auto_med','auto_high','auto_xhigh','auto_pro'])
 for(const lane of schema.lane.enum)for(const [i,mode] of schema.mode.enum.entries()){
   const u=connect(storage()),total=i%4+2
   let row=await u.invoke('start_review',{lane,mode})
   assert.equal(row.lane,lane)
   assert.equal(row.passes_required,total)
   const run_id=row.run_id
   assert.equal((await u.submit({action:'resume',command:'resume',run_id})).status,row.status)
   for(let passNumber=2;passNumber<total;passNumber++){
     assert.equal(row.status,'pending')
     assert.equal(row.next_pass,passNumber)
     row=await u.submit(pass(row))
   }
   assert.equal(row.status,'final')
   assert.equal(row.ticket,undefined)
   assert.equal(row.next_pass,total)
   assert.equal(row.run_id,run_id)
   const [log]=await (await u.log()).json()
   assert.equal(log.diagnostics.automatic,i>=4)
   assert.equal(log.diagnostics.unified,true)
   assert.equal(log.profile,['Medium','High','Extra High','PRO'][i%4])
 }
})
test('new starts reject extra content, missing selection metadata, invalid lanes and anonymous requests',async()=>{
 const db=storage(), u=connect(db), ok={mode:'high',lane:'general'}
 for(const args of [{},{mode:'high'},{lane:'review'},{...ok,mode:'auto'},{...ok,mode:'highly'},{...ok,lane:'other'},{...ok,prompt:'private'}])
   await u.error('start_review',args)
 await connect(db,'').error('start_review',ok)
 assert.equal(db.sql.prepare('select count(*) n from reviews').get().n,0)
})
test('no research data is required and extra task fields are rejected',async()=>{
 const db=storage(),u=connect(db)
 await u.error('start_review',{...start,task_type:'finance',candidate:'My preliminary revised Nvidia outlook.'})
 let r=await u.invoke('start_review',{mode:'high',lane:'research'})
 assert.equal(r.next_pass,2)
 r=await u.submit({...pass(r),check:'legacy text',finding:'legacy text',evidence:'legacy text'})
 assert.match(r.assignment,/Final pass/)
 assert.equal(r.status,'final')
 assert.equal(r.next_pass,3)
 assert.equal(r.ticket,undefined)
 assert.doesNotMatch(JSON.stringify(db.sql.prepare("SELECT * FROM reviews").all()),/finance|Nvidia|legacy text/)
})
test('existing 1.2 runs resume without any earlier evidence',async()=>{
 const db=storage(),u=connect(db)
 const r=await u.invoke('start_review',{mode:'high',lane:'general'})
 db.sql.prepare("UPDATE reviews SET checkpoints=?,kind='finance'").run(JSON.stringify({times:[10000],trail:{urls:['old']}}))
 assert.deepEqual((await (await u.log()).json())[0].checkpoints,[10000])
 const next=await u.submit({run_id:r.run_id,action:'resume',command:'resume'})
 assert.equal((await u.submit(pass(next))).passes_recorded,2)
})
test('activity returns exactly the newest 10 requests by start time, excludes other owners and does not expose tickets',async()=>{
 const db=storage(), ids=[]
 for(let i=0;i<12;i++){
  const r=await connect(db,'person1',10000+i*1000).invoke('start_review',{mode:'pro',lane:'general'})
  ids.push(r.run_id)
 }
 await connect(db,'person2',25000).invoke('start_review',{mode:'high',lane:'general'})
 // A late update to an old run must not displace a newer request.
 db.sql.prepare('UPDATE reviews SET updated=26000 WHERE id=?').run(ids[0])
 const rows=await (await connect(db,'person1',27000).log()).json()
 assert.deepEqual(rows.map(r=>r.id),ids.slice(2).reverse())
 assert.ok(rows.every(r=>!('token' in r)&&!('owner' in r)))
})
test('same handoff guidance on modern discovery and legacy initialization',async()=>{
 const u=connect(storage())
 const discovery=await u.rpc('server/discover')
 const init=await u.rpc('initialize')
 assert.match(discovery.instructions,/pending.*submit.*final/i)
 assert.equal(init.instructions,discovery.instructions)
 assert.equal(discovery.serverInfo.title,'RECURSE')
 assert.equal(init.serverInfo.title,'RECURSE')
 assert.equal(discovery.serverInfo.name,'eutonos-recurse')
 assert.ok(init.instructions.length<512)
})
test('dashboard-only diagnostics count retries, bad tickets, conflicting actions and resume without extending expiry',async()=>{
 const db=storage(),u=connect(db),v=connect(db,'person2')
 const start=await u.invoke('start_review',{mode:'pro',lane:'general'})
 assert.doesNotMatch(JSON.stringify(start),/diagnostics|retry|automatic/)
 const step=await u.submit(pass(start))
 assert.deepEqual(await u.submit(pass(start)),step)
 await u.error('submit_review',{...pass(start),action:'blocked'})
 await u.error('submit_review',{...pass(start),ticket:'a'.repeat(32)})
 await u.error('submit_review',{run_id:start.run_id})
 await v.error('submit_review',pass(start))
 const late=connect(db,'person1',70000000)
 assert.deepEqual(await late.submit({action:'resume',command:'resume',run_id:start.run_id}),step)
 const [row]=await (await late.log()).json()
 assert.equal(row.diagnostics.version,'2.2.3')
 assert.equal(row.diagnostics.automatic,false)
 for(const key of ['retry','missing','conflict','stale','resume'])assert.equal(row.diagnostics[key],1)
 assert.equal(row.diagnostics.last,'resume')
 assert.equal(row.updated,10000)
 assert.equal(row.step,2)
 assert.equal(row.signal,undefined)
 assert.ok(!JSON.stringify(row).includes(step.ticket))
 assert.equal((await (await connect(db,'person1',90000000).log()).json())[0].state,'expired')
 const third=await u.submit(pass(step))
 assert.equal(third.next_pass,4)
 assert.equal((await (await u.log()).json())[0].diagnostics.retry,1)
})
test('legacy data is safe and diagnostic storage failures never block a retry',async()=>{
 const db=storage(),u=connect(db)
 const r=await u.invoke('start_review',{...start,mode:'high'})
 db.sql.exec("UPDATE reviews SET signal='old signal'")
 const [old]=await (await u.log()).json()
 assert.equal(old.diagnostics,undefined)
 assert.equal(old.signal,undefined)
 const done=await u.submit(pass(r))
 db.sql.exec("CREATE TRIGGER no_diag BEFORE UPDATE OF signal ON reviews BEGIN SELECT RAISE(ABORT,'failed'); END")
 assert.deepEqual(await u.submit(pass(r)),done)
})

test('every lane and profile provides distinct assignments',async()=>{
 const u=connect(storage())
 for(const lane of ['research','coding','debugging','review','planning','general'])for(const name of levels){
  let r=await u.invoke("start_review",{mode:name,lane})
  const prompts=new Set()
  for(;;){
   assert.equal(r.lane,lane)
   assert.ok(!prompts.has(r.assignment));prompts.add(r.assignment)
   if(r.status==='final')break
   r=await u.submit(pass(r))
  }
  assert.equal(prompts.size,r.passes_required-1)
 }
})
test('lane validation, private legacy kinds and final recovery expiry',async()=>{
 const db=storage(),u=connect(db)
 await u.error('start_review',{mode:'high',lane:'finance'})
 const r=await u.invoke('start_review',{mode:'high',lane:'coding'})
 const final=await u.submit(pass(r))
 const resumed=await u.submit({run_id:r.run_id,action:'resume',command:'resume'})
 assert.equal(resumed.assignment,final.assignment)
 assert.match(resumed.next,/interrupted.*do not repeat/i)
 assert.equal(resumed.ticket,undefined)
 await u.error('submit_review',{run_id:r.run_id,ticket:'a'.repeat(32)})
 assert.equal((await connect(db,'person1',10000+86400000).submit({run_id:r.run_id,action:'resume',command:'resume'})).status,'expired')
 for(const kind of ['finance','review','lane:unknown','secret private text']){
  db.sql.prepare('UPDATE reviews SET kind=? WHERE id=?').run(kind,r.run_id)
  const result=await u.submit({run_id:r.run_id,action:'resume',command:'resume'})
  assert.equal(result.lane,'general')
  const rows=await (await u.log()).json()
  assert.equal(rows[0].lane,'general')
  assert.ok(!JSON.stringify(rows).includes(kind))
 }
})
test('final recovery expires exactly at 24 hours and legacy completed stays closed',async()=>{
 const db=storage(),u=connect(db),r=await u.invoke('start_review',{mode:'med',lane:'research'})
 const resume={run_id:r.run_id,action:'resume',command:'resume'}
 const before=await connect(db,'person1',10000+86400000-1).submit(resume)
 assert.equal(before.status,'final');assert.equal(before.assignment,r.assignment)
 const at=await connect(db,'person1',10000+86400000).submit(resume)
 assert.equal(at.status,'expired');assert.equal(at.assignment,undefined)
 assert.equal(db.sql.prepare('SELECT updated FROM reviews WHERE id=?').get(r.run_id).updated,10000)
 db.sql.prepare("UPDATE reviews SET state='complete',step=2,kind='review' WHERE id=?").run(r.run_id)
 const closed=await u.submit(resume)
 assert.equal(closed.status,'complete');assert.equal(closed.assignment,undefined);assert.equal(closed.ticket,undefined)
})
test('legacy pending at penultimate step returns final and cannot advance',async()=>{
 const db=storage(),u=connect(db)
 const r=await u.invoke('start_review',{mode:'high',lane:'general'})
 db.sql.prepare("UPDATE reviews SET step=2,state='pending',kind='review' WHERE id=?").run(r.run_id)
 const resumed=await u.submit({run_id:r.run_id,action:'resume',command:'resume'})
 assert.equal(resumed.status,'final');assert.equal(resumed.ticket,undefined)
 await u.error('submit_review',pass(r))
 assert.equal(db.sql.prepare('SELECT step FROM reviews WHERE id=?').get(r.run_id).step,2)
})

const web=(db,name,args,headers={})=>route(new Request('https://example.invalid/api/workspace',{
 method:'POST',headers:{'oai-authenticated-user-id':'person1','content-type':'application/json',origin:'https://example.invalid',...headers},body:JSON.stringify({name,arguments:args})
}),db)

test('dashboard and MCP share owner-scoped documents without sharing review contents',async()=>{
 const db=storage(true),u=connect(db),v=connect(db,'other')
 const invoke=async(name,args)=>{
   const response=await u.rpc('tools/call',{name,arguments:args})
   assert.ok(!response.isError)
   assert.equal(response.content.length,1)
   assert.equal(response.structuredContent,undefined)
   return JSON.parse(response.content[0].text)
 }
 const r=await u.invoke('start_review',{mode:'pro',lane:'general'})
 const {project}=await invoke('workspace_create',{name:'private draft'})
 const file={project_id:project.project_id,path:'test/source.ts'}
 const content='// draft code\n'+'𝄞'.repeat(16000)
 const write=await invoke('workspace_write',{...file,content,expected_revision:0})
 assert.equal(write.file.revision,1)
 assert.ok(!JSON.stringify(write).includes('draft code'))
 assert.deepEqual((await (await web(db,'workspace_read',file)).json()).file.content,content)
 await v.error('workspace_read',file)
 await u.error('workspace_write',{...file,content:'overwriting',expected_revision:0})
 const changed=await web(db,'workspace_write',{...file,content:'next draft',expected_revision:1})
 assert.equal(changed.status,200)
 assert.equal(changed.headers.get('cache-control'),'private, no-store')
 assert.equal((await invoke('workspace_read',file)).file.content,'next draft')
 assert.match(await u.error('workspace_delete',{project_id:file.project_id,confirmation:project.name}),/Unknown/)
 assert.match(await u.error('workspace_export',{project_id:file.project_id}),/Unknown/)
 const [row]=await (await u.log()).json()
 assert.equal(row.id,r.run_id)
 assert.equal(row.step,1)
 assert.doesNotMatch(JSON.stringify(row),/draft|source.ts/)
 assert.equal((await u.submit(pass(r))).passes_recorded,2)
})

test('project writes reject anonymous, cross-origin, oversized, and non-JSON requests',async()=>{
 const db=storage(true),name='workspace_create',args={name:'protected'}
 for(const [h,status] of [
  [{'oai-authenticated-user-id':''},401],
  [{origin:'https://other.invalid'},403],
  [{'sec-fetch-site':'same-site'},403],
  [{'content-type':'text/plain;application/json'},415],
  [{'content-length':'1000000'},413],
 ]){
  assert.equal((await web(db,name,args,h)).status,status)
 }
 assert.equal((await web(db,name,{name:'a'.repeat(420000)})).status,413)
 await connect(db,'').error(name,args)
 assert.equal(db.sql.prepare('SELECT count(*) n FROM workspace_projects').get().n,0)
})


test('missing or invalid JSON-RPC IDs and malformed params cannot create ghost runs',async()=>{
 const db=storage(),u=connect(db)
 const request=async body=>route(new Request('https://example.invalid/mcp',{
  method:'POST',headers:{'oai-authenticated-user-id':'person1','content-type':'application/json'},
  body:JSON.stringify(body)
 }),db,10000)
 const message={jsonrpc:'2.0',method:'tools/call',params:{name:'start_review',arguments:{mode:'high',lane:'general'}}}
 const notification=await request(message)
 assert.equal(notification.status,202)
 assert.equal(await notification.text(),'')
 assert.equal((await request({jsonrpc:'2.0',method:'notifications/initialized'})).status,202)
 const init=await (await request({jsonrpc:'2.0',id:5,method:'initialize',params:{protocolVersion:{toString:0,valueOf:0}}})).json()
 assert.equal(init.result.protocolVersion,'2025-11-25')
 for(const id of [null,true,{},[],1.5]){
  const body=await (await request({...message,id})).json()
  assert.equal(body.error.code,-32600)
  assert.equal(body.id,null)
 }
 for(const params of [null,[],true,'invalid']){
  const body=await (await request({...message,id:1,params})).json()
  assert.equal(body.error.code,-32602)
  assert.equal(body.id,1)
 }
 assert.deepEqual(await (await u.log()).json(),[])
 // 0 and string IDs are valid. Missing-ID submit must not advance a run.
 const r=(await (await request({...message,id:0})).json()).result.structuredContent
 assert.equal(r.status,'pending')
 assert.equal((await request({jsonrpc:'2.0',method:'tools/call',params:{name:'submit_review',arguments:pass(r)}})).status,202)
 assert.equal((await (await u.log()).json())[0].step,1)
 const completed=(await (await request({jsonrpc:'2.0',id:'step-2',method:'tools/call',params:{name:'submit_review',arguments:pass(r)}})).json())
 assert.equal(completed.id,'step-2')
 assert.equal(completed.result.structuredContent.status,'final')
})

test('storage failures are controlled and never expose underlying SQL or metadata',async()=>{
 const db={prepare(){throw new Error('Unknown private SQL details')}}
 const u=connect(db)
 const response=await u.log()
 assert.equal(response.status,503)
 assert.equal(response.headers.get('cache-control'),'private, no-store')
 assert.deepEqual(await response.json(),{error:'Review storage unavailable.'})
 assert.match(await u.error('start_review',{mode:'high',lane:'general'}),/start could not be confirmed/)
 assert.doesNotMatch(await u.error('submit_review',{run_id:'0'.repeat(32),ticket:'a'.repeat(32)}),/SQL details/)
})

test('expired recovery retains prior final dispatch status, including legacy pending rows',async()=>{
 const db=storage(),t=10000,u=connect(db,'person1',t)
 const r=await u.invoke('start_review',{mode:'high',lane:'general'})
 await u.submit(pass(r))
 db.sql.prepare("UPDATE reviews SET state='pending' WHERE id=?").run(r.run_id)
 const after=connect(db,'person1',t+86400000)
 const row=(await (await after.log()).json())[0]
 assert.equal(row.state,'final')
 assert.equal(row.step,2)
 const recovered=await after.submit({run_id:r.run_id,action:'resume',command:'resume'})
 assert.equal(recovered.status,'expired')
 assert.equal(recovered.ticket,undefined)
 // Malformed old data must not falsely show a final dispatch or advance.
 db.sql.prepare("UPDATE reviews SET step=3,state='pending' WHERE id=?").run(r.run_id)
 const [unknown]=await (await u.log()).json()
 assert.equal(unknown.state,'unknown')
 await u.error('submit_review',{run_id:r.run_id,ticket:'0'.repeat(32)})
})

test('conflicting concurrent submit and blocked calls produce one winner without duplicate checkpoints',async()=>{
 for(const first of ['submit','blocked']){
  const db=storage(),u=connect(db),r=await u.invoke('start_review',{...start,mode:'pro'})
  const other=first==='submit'?'blocked':'submit'
  const calls=await Promise.all([u.rpc('tools/call',{name:'submit_review',arguments:{...pass(r),action:first}}),u.rpc('tools/call',{name:'submit_review',arguments:{...pass(r),action:other}})])
  assert.ok(!calls[0].isError)
  assert.equal(calls[1].isError,true)
  const [row]=await (await u.log()).json()
  assert.equal(row.step,first==='submit'?2:1)
  assert.equal(row.checkpoints.length,row.step)
  assert.equal(row.state,first==='submit'?'pending':'blocked')
  assert.equal(row.diagnostics.conflict,1)
 }
})

test('a committed start with a lost response can be located without making a duplicate',async()=>{
 const db=storage()
 const lost={...db,batch:async qs=>{await db.batch(qs);throw new Error('Lost acknowledgement')}}
 const u=connect(lost)
 assert.match(await u.error('start_review',{mode:'high',lane:'research'}),/Check Recent activity/)
 const recovered=connect(db)
 const rows=await (await recovered.log()).json()
 assert.equal(rows.length,1)
 assert.equal(rows[0].lane,'research')
 const next=await recovered.submit({run_id:rows[0].id,action:'resume',command:'resume'})
 assert.equal(next.next_pass,2)
 assert.equal((await recovered.submit(pass(next))).status,'final')
})

test('30-day cleanup is owner-scoped and does not remove runs at the exact boundary',async()=>{
 const db=storage(),old=10000,age=30*86400000
 const a=await connect(db,'person1',old).invoke('start_review',{mode:'med',lane:'general'})
 const b=await connect(db,'person2',old).invoke('start_review',{mode:'med',lane:'general'})
 await connect(db,'person1',old+age).invoke('start_review',{mode:'high',lane:'general'})
 assert.ok(db.sql.prepare('SELECT id FROM reviews WHERE id=?').get(a.run_id))
 const now=old+age+1,u=connect(db,'person1',now)
 assert.ok(!(await (await u.log()).json()).some(r=>r.id===a.run_id))
 await u.invoke('start_review',{mode:'high',lane:'general'})
 assert.equal(db.sql.prepare('SELECT id FROM reviews WHERE id=?').get(a.run_id),undefined)
 assert.ok(db.sql.prepare('SELECT id FROM reviews WHERE id=?').get(b.run_id))
})

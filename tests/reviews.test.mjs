import appPackage from '../package.json' with {type:'json'}
import {test} from "node:test"
import assert from "node:assert/strict"
import {DatabaseSync} from "node:sqlite"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {readFileSync,mkdtempSync,rmSync} from "node:fs"
import {route} from "../lib/reviews.ts"
import {levels,afterSelection} from "../lib/review-profiles.ts"
function storage(workspace=false,path=':memory:',initialize=true){
 const sql=new DatabaseSync(path)
 if(initialize)sql.exec(readFileSync(new URL('../drizzle/0000_aberrant_gunslinger.sql',import.meta.url),'utf8'))
 if(workspace)for(const file of ['0001_workspace.sql','0002_clammy_bastion.sql','0003_fair_jackpot.sql'])sql.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'))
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
 const log=async(view='')=>route(new Request('https://example.invalid/api/reviews?view='+view,{headers:h}),db,time)
 return {rpc,invoke,error,log,submit:a=>invoke('submit_review',a)}
}
test('discovery, tool descriptions and session isolation',async()=>{
 const db=storage(), u=connect(db),v=connect(db,'person2'), anon=connect(db,'')
 assert.deepEqual((await u.rpc('server/discover')).supportedVersions,['2026-07-28'])
 assert.deepEqual((await u.rpc('tools/list')).tools.map(t=>t.name).sort(),['start_review','submit_review','final_review','workspace_list','workspace_read','workspace_write','workspace_create','workspace_update','workspace_preview','workspace_publish','workspace_deploy_status','workspace_rollback','check_references','lab_analyze_flow','lab_compare_text','studio_open'].sort())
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
 assert.deepEqual(Object.keys(start.inputSchema.properties),['mode','lane','pass_evidence','start_key'])
 assert.deepEqual(start.inputSchema.required,['mode','lane','start_key'])
 assert.match(start.description,/direct or delegated work/)
 assert.match(start.description,/@RECURSE selection is optional/)
 assert.equal(submit.name,'submit_review')
 assert.deepEqual(Object.keys(submit.inputSchema.properties).sort(),['action','command','pass_evidence','run_id','ticket'])
})

test('shared first-pass search is discovered before registration in every lane, without adding a pass',async()=>{
 const db=storage(),u=connect(db)
 const {tools}=await u.rpc('tools/list')
 const startTool=tools.find(t=>t.name==='start_review')
 const expected='Before committing, ask “What else could I discover that would improve my conclusion or solution?” Explore alternatives, research unfamiliar areas, challenge assumptions and follow promising leads. Check relevant authorized records through available connectors. For coding and troubleshooting, look beyond the first viable solution when further investigation could materially improve it. Reuse prior checks and proceed directly for self-contained tasks.'
 assert.equal(firstPassSearchGuide,expected)
 assert.equal(startTool.description.split(expected).length,2)
 assert.deepEqual(startTool.inputSchema.properties.lane.enum,lanes)
 assert.equal(db.sql.prepare('select count(*) n from reviews').get().n,0)
 assert.ok(!tools.filter(t=>t.name!=='start_review').some(t=>t.description.includes(expected)))
 for(const lane of lanes)for(const [mode,total] of [['auto_med',2],['high',3],['xhigh',4],['pro',5],['ultra',7],['persistent',null]]){
  const {passes_recorded,passes_required,next_pass,assignment}=await u.invoke('start_review',{mode,lane})
  assert.deepEqual([passes_recorded,passes_required,next_pass],[1,total,2])
  assert.ok(!assignment.includes(expected))
 }
})

test('Pro uses the same authenticated handshake for direct and delegated work, without a selector or provenance field',async()=>{
 const db=storage(),owner=connect(db),other=connect(db,'person2'),anon=connect(db,'')
 const [tool]=(await owner.rpc('tools/list')).tools
 assert.match(tool.inputSchema.properties.mode.description,/user or delegated brief/)
 assert.doesNotMatch(JSON.stringify(tool),/after @ selection|user selected @RECURSE/i)
 const args={mode:'pro',lane:'review',start_key:'1'.repeat(32)}
 await anon.error('start_review',args)
 await owner.error('start_review',{...args,selected:true})
 await owner.error('start_review',{...args,delegated:true})
 assert.equal(db.sql.prepare('select count(*) n from reviews').get().n,0)
 const direct=await owner.invoke('start_review',args)
 const delegatedArgs={...args,start_key:'2'.repeat(32)}
 let receipt=await owner.invoke('start_review',delegatedArgs)
 assert.notEqual(receipt.run_id,direct.run_id)
 assert.deepEqual({lane:direct.lane,next:direct.next_pass,assignment:direct.assignment,total:direct.passes_required},
                 {lane:receipt.lane,next:receipt.next_pass,assignment:receipt.assignment,total:receipt.passes_required})
 assert.deepEqual(await owner.invoke('start_review',delegatedArgs),receipt)
 await other.error('submit_review',pass(receipt))
 while(receipt.status==='pending')receipt=await owner.submit(pass(receipt))
 assert.equal(receipt.status,'final')
 assert.equal(receipt.next_pass,5)
 assert.equal(receipt.passes_required,5)
 assert.equal(receipt.passes_recorded,4)
 assert.equal((await (await owner.log()).json()).length,2)
 assert.deepEqual(await (await other.log()).json(),[])
})

test('picker messages copy only the task or leading mode and disambiguate common words',()=>{
 assert.equal(afterSelection(0,'Check a plan').prompt,'Check a plan')
 assert.equal(afterSelection(0,'High school costs').prompt,'auto High school costs')
 for(const [i,word] of ['med','high','xhigh','pro'].entries())
   assert.equal(afterSelection(i+1,'Check a plan').prompt,word+' Check a plan')
 assert.equal(afterSelection(-2,'bad ID').prompt,'')
 assert.equal(afterSelection(-2,'a'.repeat(32)).prompt,'resume '+'a'.repeat(32))
})

test('connected plugin supports automatic and fixed depths across all lanes, including recovery',async()=>{
 const schema=(await connect(storage()).rpc('tools/list')).tools[0].inputSchema.properties
 assert.deepEqual(schema.mode.enum,['med','high','xhigh','pro','auto_med','auto_high','auto_xhigh','auto_pro','ultra','per','pers','persistent','persistence'])
 for(const lane of schema.lane.enum)for(const [i,mode] of schema.mode.enum.slice(0,8).entries()){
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
test('new starts reject extra content, missing required arguments, invalid lanes and anonymous requests',async()=>{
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
 assert.match(discovery.instructions,/direct or delegated work; @RECURSE is optional/)
 assert.doesNotMatch(discovery.instructions,/only when @RECURSE selected/i)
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
 assert.equal(row.diagnostics.version,appPackage.version)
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

test('project writes reject anonymous, cross-origin, invalid names and non-JSON requests',async()=>{
 const db=storage(true),name='workspace_create',args={name:'protected'}
 for(const [h,status] of [
  [{'oai-authenticated-user-id':''},401],
  [{origin:'https://other.invalid'},403],
  [{'sec-fetch-site':'same-site'},403],
  [{'content-type':'text/plain;application/json'},415],
 ]){
  assert.equal((await web(db,name,args,h)).status,status)
 }
 assert.equal((await web(db,name,{name:'a'.repeat(420000)})).status,400)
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

test('Ultra explicitly schedules seven stages and preserves every check-in for all lanes',async()=>{
 for(const lane of ['research','coding','debugging','review','planning','general']){
  const db=storage(),u=connect(db),other=connect(db,'person2')
  const modes=(await u.rpc('tools/list')).tools[0].inputSchema.properties.mode.enum
  assert.ok(modes.includes('ultra'))
  assert.ok(!modes.includes('auto_ultra'))
  await u.error('start_review',{mode:'auto_ultra',lane})
  await u.error('start_review',{mode:'ultra',lane,claim:'private'})
  let r=await u.invoke('start_review',{mode:'ultra',lane})
  const pro=await u.invoke('start_review',{mode:'pro',lane})
  assert.equal(r.passes_required,7)
  assert.notEqual(r.assignment,pro.assignment)
  assert.match(r.assignment,/6–15/)
  assert.match(pro.assignment,/5–10/)
  await other.error('submit_review',pass(r))
  const run_id=r.run_id
  for(let n=2;n<=6;n++){
   assert.equal(r.status,'pending')
   assert.equal(r.next_pass,n)
   assert.equal(r.passes_recorded,n-1)
   assert.ok(r.ticket)
   assert.doesNotMatch(r.assignment,/^Final pass/)
   if(n===5)assert.match(r.assignment,/preliminary result/)
   if(n===6){
    assert.match(r.assignment,/Falsify two load-bearing claims/)
    assert.match(r.assignment,/not the candidate answer or conclusion/)
    assert.match(r.assignment,/second pass, not an independent review/)
    assert.match(r.assignment,/not tested/)
   }
   const old=pass(r)
   const result=await u.submit(old)
   assert.deepEqual(await u.submit(old),result)
   r=result
   assert.equal((await u.submit({run_id,action:'resume',command:'resume'})).assignment,r.assignment)
  }
  assert.equal(r.passes_recorded,6)
  assert.equal(r.passes_required,7)
  assert.equal(r.next_pass,7)
  assert.equal(r.status,'final')
  assert.equal(r.ticket,undefined)
  assert.match(r.assignment,/survived that test, changed, or could not be tested/)
  assert.match(r.assignment,/Never claim a test ran/)
  assert.doesNotMatch(JSON.stringify(r),/submit_review/)
  const [row]=(await (await u.log()).json()).filter(row=>row.id===run_id)
  assert.deepEqual({profile:row.profile,state:row.state,step:row.step,checkins:row.checkpoints.length,auto:row.diagnostics.automatic},{profile:'Ultra',state:'final',step:6,checkins:6,auto:false})
  assert.ok(!JSON.stringify(db.sql.prepare('SELECT * FROM reviews').all()).includes('private'))
 }
})
test('Ultra resumes or blocks without losing its fifth/sixth check-in',async()=>{
 const db=storage(),u=connect(db)
 let r=await u.invoke('start_review',{mode:'ultra',lane:'coding'})
 while(r.next_pass<6)r=await u.submit(pass(r))
 assert.equal(r.passes_recorded,5)
 const blocked=await u.submit({...pass(r),action:'blocked'})
 assert.equal(blocked.status,'blocked')
 const [row]=await (await u.log()).json()
 assert.equal(row.checkpoints.length,5)
 assert.equal(row.step,5)
})

test('the discovery and first-call instructions run before registration',async()=>{
 const u=connect(storage())
 const info=await u.rpc('server/discover')
 const [start,submit]=(await u.rpc('tools/list')).tools
 for(const text of [info.instructions,start.description]){
  assert.match(text,/med\/high\/xhigh 2–5, pro 5–10, ultra 6–15/)
  assert.match(text,/pass 1/i)
  assert.match(text,/Investigate (every question|all)/)
 }
 assert.ok(start.description.length<=1024)
 assert.match(start.description,/without editing yet/)
 assert.match(start.description,/thought experiment/)
 assert.match(start.description,/Design and run a new check/)
 assert.match(submit.description,/every question/)
 assert.deepEqual(start.inputSchema.required,['mode','lane','start_key'])
})

test('all 54 explicit and Auto combinations send the correct question ranges over MCP and recover the same instruction',async()=>{
 const schema=(await connect(storage()).rpc('tools/list')).tools[0].inputSchema.properties
 let cases=0,delivered=0
 for(const lane of schema.lane.enum)for(const mode of schema.mode.enum.slice(0,9)){
  const u=connect(storage())
  const expected=mode==='ultra'?'6–15':mode.endsWith('pro')?'5–10':'2–5'
  let r=await u.invoke('start_review',{mode,lane})
  for(let i=2;i<=r.passes_required;i++){
   assert.equal(r.next_pass,i)
   assert.deepEqual(r.assignment.match(/\d+–\d+/g),[expected])
   assert.match(r.assignment,/Investigate every question/)
   assert.match(r.assignment,/thought experiment/)
   assert.match(r.assignment,/Separate predictions from observations/)
   assert.match(r.assignment,/Design and run a new check/)
   assert.match(r.assignment,/Investigate unexpected results/)
   assert.equal((await u.submit({action:'resume',command:'resume',run_id:r.run_id})).assignment,r.assignment)
   delivered++
   if(i<r.passes_required)r=await u.submit(pass(r))
  }
  assert.equal(r.status,'final')
  cases++
 }
 assert.equal(cases,54)
 assert.equal(delivered,156)
})

test('usage covers a month of starts including runs outside recent history, without exposing tickets or counting retries',async()=>{
 const db=storage(),user=(t)=>connect(db,'user',t)
 const usage=async t=>(await user(t).log('usage')).json()
 assert.equal((await connect(db,'').log('usage')).status,401)
 assert.equal((await connect(db,'').log('dashboard')).status,401)
 assert.deepEqual(await usage(10000),{runs:0,reached:0,topMode:null,averageMs:null})
 for(let i=0;i<11;i++)await user(10000+i).invoke('start_review',start)
 assert.deepEqual(await usage(12000),{runs:11,reached:11,topMode:'Medium',averageMs:null})
 await connect(db,'someoneElse',13000).invoke('start_review',{...start,mode:'ultra'})
 const p=await user(14000).invoke('start_review',{...start,mode:'high'})
 const open=await user(15000).invoke('start_review',{...start,mode:'pro'})
 await user(18000).submit(pass(p))
 await user(19000).submit(pass(p))
 assert.deepEqual(await usage(21000),{runs:13,reached:12,topMode:'Medium',averageMs:4000})
 const response=await user(21000).log('dashboard')
 assert.match(response.headers.get('cache-control'),/private, no-store/)
 const data=await response.json()
 assert.equal(data.now,21000)
 assert.equal(data.runs.length,10)
 assert.equal(data.runs[0].id,open.run_id)
 assert.equal(data.pinned,null)
 assert.doesNotMatch(JSON.stringify(data),/token|owner|ticket|fingerprint/)
})

test('tracker persists when history ages out and resets on the next start, even with tied timestamps',async()=>{
 const db=storage(),earlier=connect(db)
 await earlier.invoke('start_review',start)
 const last=await earlier.invoke('start_review',{...start,mode:'ultra'})
 assert.equal((await (await earlier.log('dashboard')).json()).runs[0].id,last.run_id)
 const later=connect(db,'person1',31*86400000)
 const before=await (await later.log('dashboard')).json()
 assert.deepEqual(before.runs,[])
 assert.equal(before.pinned.id,last.run_id)
 assert.equal(before.pinned.state,'expired')
 assert.deepEqual(await (await later.log('usage')).json(),{runs:0,reached:0,topMode:null,averageMs:null})
 const first=await later.invoke('start_review',start)
 const after=await (await later.log('dashboard')).json()
 assert.equal(after.runs[0].id,first.run_id)
 assert.equal(after.pinned,null)
})

import {activityProgress,runTimeline} from '../lib/activity.ts'
import {reviewStages,lanes,firstPassSearchGuide} from '../lib/review-lanes.ts'
const aliases=['per','pers','persistent','persistence']
const continuing='After this check, if the task or goal is not complete, call submit_review exactly once with run_id and ticket above. Wait for its response.'
const closing='If the goal or task is complete, call final_review exactly once with run_id and ticket above. Wait for its response.'
const persistentStart={mode:'persistent',lane:'coding'}
const recover=r=>({action:'resume',command:'resume',run_id:r.run_id})

test('Persistent activation is explicit and uses two minimal calls across all four aliases and six workflows',async()=>{
 const u=connect(storage())
 const list=(await u.rpc('tools/list')).tools
 const final=list.find(t=>t.name==='final_review')
 assert.deepEqual(final.inputSchema.required,['run_id','ticket'])
 assert.deepEqual(Object.keys(final.inputSchema.properties),['run_id','ticket','pass_evidence'])
 assert.equal(final.inputSchema.additionalProperties,false)
 assert.equal(afterSelection(6,'Fix it').prompt,'persistent Fix it')
 for(const mode of aliases){
  assert.ok(list[0].inputSchema.properties.mode.enum.includes(mode))
  assert.equal(afterSelection(0,mode.toUpperCase()+' task').prompt,'auto '+mode.toUpperCase()+' task')
  for(const lane of lanes){
   const r=await u.invoke('start_review',{mode,lane})
   assert.equal(r.mode,'persistent')
   assert.equal(r.next_pass,2)
   assert.equal(r.passes_required,null)
   assert.equal(r.status,'pending')
   assert.match(r.assignment,/5–10/)
   assert.match(r.assignment,/original goal/)
   assert.equal(r.next,continuing+' '+closing)
   const advanced=await u.submit(pass(r))
   assert.equal(advanced.next,r.next)
   assert.notEqual(advanced.ticket,r.ticket)
   const check=await u.invoke('final_review',pass(advanced))
   assert.ok(check.assignment.includes(reviewStages(lane,5)[4].detail))
   assert.equal(check.status,'final')
   assert.match(check.next,/submit_review.*Otherwise give/)
   assert.equal(check.run_id,r.run_id)
  }
 }
 for(const task of ['personal choice','Perform an audit','perspective','persistentStorage','persistenceLayer']){
  assert.equal(afterSelection(0,task).prompt,task)
  await u.error('start_review',{...persistentStart,mode:task.split(' ')[0]})
 }
 await u.error('start_review',{...persistentStart,mode:'auto_persistent'})
})

test('Persistent carries follow-up investigation, evidence coverage and skeptical completion through every lane',async()=>{
 const u=connect(storage())
 const info=await u.rpc('server/discover')
 const start=(await u.rpc('tools/list')).tools[0]
 for(const text of [info.instructions,start.description]){
  assert.match(text,/Persistent.*at least 2 follow-up questions/)
  assert.match(text,/research and investigate them/)
  assert.match(text,/unexpected discoveries/)
 }
 const inquiry=assignment=>{
  assert.match(assignment,/Generate 5–10 distinct questions internally/)
  assert.match(assignment,/Investigate every question/)
  assert.match(assignment,/at least 2 follow-up questions from findings/)
  assert.match(assignment,/research and investigate them/)
  assert.match(assignment,/unexpected discoveries/)
  assert.match(assignment,/For each material finding, run a thought experiment/)
  assert.match(assignment,/Separate predictions from observations/)
  assert.match(assignment,/internal coverage checklist/)
  assert.match(assignment,/supported result or a specific unresolved gap/)
  assert.match(assignment,/Design and run a new check/)
  assert.match(assignment,/any available authorized investigation, implementation or verification/)
 }
 for(const lane of lanes){
  const start=await u.invoke('start_review',{mode:'persistent',lane})
  inquiry(start.assignment)
  const continued=await u.submit(pass(start))
  inquiry(continued.assignment)
  const final=await u.invoke('final_review',pass(continued))
  inquiry(final.assignment)
  assert.match(final.assignment,/skeptical reviewer/)
  assert.match(final.assignment,/weakest-covered requirement/)
  assert.match(final.assignment,/try to disprove the most consequential/)
  const reopened=await u.submit(pass(final))
  inquiry(reopened.assignment)
  const recovery=await u.submit({...pass(reopened),action:'pause'})
  assert.match(recovery.assignment,/at least 2 follow-up questions/)
  assert.match(recovery.assignment,/alternative recovery paths/)
  assert.match(recovery.assignment,/Design and run a new check/)
  assert.equal(recovery.passes_recorded,reopened.passes_recorded)
  assert.equal(recovery.next_pass,reopened.next_pass)
  const fixed=await u.invoke('start_review',{mode:'pro',lane})
  assert.doesNotMatch(fixed.assignment,/at least 2 follow-up questions/)
 }
})

test('Persistent has no fixed limit, survives timing rollover and can repair a failed closing check',async()=>{
 const db=storage(),at=n=>connect(db,'person1',10000+n*1000)
 let r=await at(0).invoke('start_review',persistentStart)
 for(let n=1;n<=140;n++){
  r=await at(n).submit(pass(r))
  assert.equal(r.next_pass,n+2)
  assert.equal(r.status,'pending')
  assert.equal(r.next,continuing+' '+closing)
 }
 const first=await at(141).invoke('final_review',pass(r))
 assert.deepEqual(await at(142).invoke('final_review',pass(r)),first)
 assert.deepEqual(await at(142).submit(recover(r)),first)
 assert.deepEqual(await (await at(142).log('usage')).json(),{runs:1,reached:1,topMode:'Persistent',averageMs:141000})
 await at(142).error('final_review',pass(first))
 const repair=await at(143).submit(pass(first))
 assert.deepEqual(await at(144).submit(pass(first)),repair)
 assert.deepEqual(await at(144).submit(recover(first)),repair)
 assert.equal(repair.run_id,first.run_id)
 assert.match(repair.assignment,/gap found in the closing review/)
 assert.equal(repair.status,'pending')
 assert.equal(repair.next_pass,144)
 assert.equal((await (await at(144).log('usage')).json()).reached,0)
 const [row]=await (await at(144).log()).json()
 assert.equal(row.step,143)
 assert.equal(row.checkpoints.length,128)
 assert.deepEqual(row.closingPasses,[143])
 assert.equal(activityProgress(row).total,null)
 const time=runTimeline(row,154000)
 assert.equal(time.startIndex,137)
 assert.equal(time.elapsed,144000)
 assert.deepEqual(time.passes.map(p=>p.ms),[1000,1000,1000,1000,1000,2000,1000])
 assert.equal(time.passes.at(-1).state,'active')
 const last=await at(145).invoke('final_review',pass(repair))
 assert.equal(last.status,'final')
 const end=(await (await at(146).log('dashboard')).json()).runs[0]
 assert.equal(runTimeline(end,999999).elapsed,145000)
 assert.equal(runTimeline(end,999999).passes.at(-1).state,'sent')
 assert.doesNotMatch(JSON.stringify(end),/ticket|token|fingerprint|owner/)
})

test('Persistent prevents false exits, conflicting retries, stale tickets, extra payloads and cross-run advances',async()=>{
 const db=storage(),u=connect(db),v=connect(db,'another')
 const r=await u.invoke('start_review',persistentStart)
 for(const action of ['stop','complete','final','cancel'])await u.error('submit_review',{...pass(r),action})
 await u.error('submit_review',{...pass(r),finding:'private'})
 await u.error('submit_review',{...recover(r),finding:'private'})
 await u.error('final_review',{...pass(r),finding:'private'})
 await u.error('final_review',{...pass(r),action:'resume',command:'resume'})
 await v.error('final_review',pass(r))
 await u.error('final_review',{run_id:r.run_id})
 const fixed=await u.invoke('start_review',{...persistentStart,mode:'pro'})
 await u.error('final_review',pass(fixed))
 await u.error('final_review',{...pass(r),ticket:fixed.ticket})
 assert.deepEqual(await u.submit(recover(r)),r)
 const advanced=await u.submit(pass(r))
 assert.match(await u.error('final_review',pass(r)),/different action/)
 const final=await u.invoke('final_review',pass(advanced))
 assert.match(await u.error('submit_review',pass(advanced)),/different action/)
 await u.error('submit_review',pass(r))
 assert.deepEqual(await u.submit(recover(r)),final)
 assert.doesNotMatch(JSON.stringify(db.sql.prepare('SELECT * FROM reviews').all()),/private/)
 const later=connect(db,'person1',10000+86400000)
 assert.equal((await later.submit(recover(final))).status,'expired')
 await later.error('submit_review',pass(final))
 await later.error('final_review',pass(advanced))
})

test('Persistent serializes simultaneous continue and completion decisions without counting a second pass',async()=>{
 for(const first of ['submit_review','final_review']){
  const u=connect(storage()),r=await u.invoke('start_review',persistentStart)
  const second=first==='submit_review'?'final_review':'submit_review'
  const replies=await Promise.all([first,second].map(name=>u.rpc('tools/call',{name,arguments:pass(r)})))
  assert.equal(replies.filter(result=>result.isError).length,1)
  const row=(await (await u.log()).json())[0]
  assert.equal(row.step,2)
  assert.equal(row.checkpoints.length,2)
  assert.equal(row.state,replies.find(result=>!result.isError).structuredContent.status)
 }
})

test('Explicit pauses preserve the original recoverable assignment on the current pass',async()=>{
 for(const action of ['pause','paused']){
  const db=storage(),at=ms=>connect(db,'person1',10000+ms)
  const spec=(await at(0).rpc('tools/list')).tools.find(t=>t.name==='submit_review')
  assert.ok(spec.inputSchema.properties.action.enum.includes(action))
  const r=await at(0).invoke('start_review',persistentStart)
  const report={...pass(r),action}
  const raw=await at(1000).rpc('tools/call',{name:'submit_review',arguments:report})
  assert.ok(!raw.isError)
  const fix=raw.structuredContent
  assert.deepEqual(JSON.parse(raw.content[0].text),fix)
  assert.equal(fix.status,'pending')
  assert.equal(fix.run_id,r.run_id)
  assert.equal(fix.next_pass,r.next_pass)
  assert.equal(fix.passes_recorded,r.passes_recorded)
  assert.notEqual(fix.ticket,r.ticket)
  assert.match(fix.assignment,/Research and understand.*cause.*fix or workaround.*Retry.*verify.*different approach/)
  assert.match(fix.next,/only after you have verified the fix.*Omit the action field/)
  assert.ok(fix.next.endsWith(continuing+' '+closing))
  assert.deepEqual(await at(2000).submit(report),fix)
  assert.deepEqual(await at(3000).submit({...pass(fix),action}),fix)
  assert.deepEqual(await at(4000).submit(recover(r)),fix)
  const row=(await (await at(5000).log('dashboard')).json()).runs[0]
  assert.equal(row.state,'pending')
  assert.equal(activityProgress(row).status,'Troubleshooting prompt sent')
  assert.equal(row.updated,10000)
  assert.deepEqual(row.checkpoints,[10000])
  assert.deepEqual(runTimeline(row,15000).passes.at(-1),{state:'active',ms:5000})
  assert.match(await at(5000).error('submit_review',pass(r)),/different action/)
  assert.match(await at(5000).error('final_review',pass(r)),/different action/)
  const next=await at(6000).submit(pass(fix))
  assert.equal(next.next_pass,r.next_pass+1)
  assert.equal(next.next,r.next)
  assert.equal(next.assignment,r.assignment)
  assert.match(await at(7000).error('submit_review',{...pass(fix),action}),/different action/)
  const [done]=await (await at(7000).log()).json()
  assert.deepEqual(done.checkpoints,[10000,16000])
  assert.equal(done.recovering,undefined)
  assert.equal(activityProgress(done).status,'Awaiting check-in')
 }
})

test('An obstacle during the closing review reopens work until the verified fix is checked in',async()=>{
 const u=connect(storage())
 const r=await u.invoke('start_review',persistentStart)
 const check=await u.invoke('final_review',pass(r))
 const fix=await u.submit({...pass(check),action:'paused'})
 assert.equal(fix.status,'pending')
 assert.equal(fix.next_pass,check.next_pass)
 assert.equal((await (await u.log('usage')).json()).reached,0)
 assert.deepEqual(await u.submit(recover(check)),fix)
 const final=await u.invoke('final_review',pass(fix))
 assert.equal(final.status,'final')
 assert.equal(final.assignment,check.assignment)
 assert.equal(final.passes_recorded,check.passes_recorded+1)
 assert.deepEqual(await u.invoke('final_review',pass(fix)),final)
 assert.equal((await (await u.log('usage')).json()).reached,1)
 const [row]=await (await u.log()).json()
 assert.equal(row.recovering,undefined)
 assert.equal(row.checkpoints.length,3)
 assert.deepEqual(row.closingPasses,[])
})

test('Troubleshooting preserves ownership, input restrictions, original expiry and fixed review behavior',async()=>{
 const db=storage(),u=connect(db)
 const r=await u.invoke('start_review',persistentStart)
 const report={...pass(r),action:'blocked'}
 await connect(db,'other').error('submit_review',report)
 await u.error('submit_review',{...report,reason:'private details'})
 await u.error('submit_review',{run_id:r.run_id,action:'paused'})
 await u.error('final_review',report)
 assert.deepEqual(await u.submit(recover(r)),r)
 const fix=await connect(db,'person1',10000+86400000-1).submit(report)
 const late=connect(db,'person1',10000+86400000)
 assert.equal((await late.submit(recover(r))).status,'expired')
 await late.error('submit_review',{...pass(fix),action:'pause'})
 await late.error('submit_review',pass(fix))
 const [expired]=await (await late.log()).json()
 assert.equal(expired.state,'expired')
 assert.equal(expired.recovering,undefined)
 const normal=await u.invoke('start_review',{mode:'pro',lane:'coding'})
 for(const action of ['pause','paused'])await u.error('submit_review',{...pass(normal),action})
 assert.equal((await u.submit({...pass(normal),action:'blocked'})).status,'blocked')
 assert.doesNotMatch(JSON.stringify(db.sql.prepare('SELECT * FROM reviews').all()),/private details/)
})

test('A simultaneous obstacle and progress report cannot both use the same ticket',async()=>{
 for(const name of ['submit_review','final_review'])for(const reportFirst of [true,false]){
  const u=connect(storage()),r=await u.invoke('start_review',persistentStart)
  const actions=[{name:'submit_review',arguments:{...pass(r),action:'blocked'}},{name,arguments:pass(r)}]
  if(!reportFirst)actions.reverse()
  const replies=await Promise.all(actions.map(args=>u.rpc('tools/call',args)))
  assert.equal(replies.filter(x=>x.isError).length,1)
  const winner=replies.find(x=>!x.isError).structuredContent
  const [row]=await (await u.log()).json()
  assert.equal(row.step,row.recovering?1:2)
  assert.equal(row.step,winner.passes_recorded)
  assert.equal(row.checkpoints.length,row.step)
  assert.deepEqual(await u.submit(recover(r)),winner)
 }
})

test('keyed starts survive concurrent duplicates and return current progress on delayed retries',async()=>{
 const db=storage(),u=connect(db),key=crypto.randomUUID().replaceAll('-','')
 const args={mode:'persistent',lane:'review',start_key:key}
 const schema=(await u.rpc('tools/list')).tools[0].inputSchema
 assert.ok(schema.required.includes('start_key'))
 const [a,b]=await Promise.all([u.invoke('start_review',args),u.invoke('start_review',args)])
 assert.deepEqual(a,b)
 assert.equal((await (await u.log()).json()).length,1)
 const advanced=await u.submit(pass(a))
 const later=connect(db,'person1',15000)
 assert.deepEqual(await later.invoke('start_review',{...args,mode:'per',start_key:key.toUpperCase()}),advanced)
 const [row]=await (await later.log()).json()
 assert.equal(row.updated,10000)
 assert.equal(row.step,2)
 assert.equal(row.diagnostics.retry,2)
 assert.doesNotMatch(JSON.stringify(row),new RegExp(key,'i'))
 assert.equal(row.id,a.run_id)
 const other=await connect(db,'person2').invoke('start_review',args)
 assert.notEqual(other.run_id,a.run_id)
 const distinct=await later.invoke('start_review',{...args,start_key:crypto.randomUUID().replaceAll('-','')})
 assert.notEqual(distinct.run_id,a.run_id)
 const final=await later.invoke('final_review',pass(advanced))
 assert.deepEqual(await later.invoke('start_review',args),final)
 assert.match(await u.error('start_review',{...args,lane:'general'}),/different review/)
 assert.match(await u.error('start_review',{...args,mode:'pro'}),/different review/)
})

test('keyed starts recover a committed lost acknowledgement and leave expiry unchanged',async()=>{
 const db=storage(),args={mode:'auto_pro',lane:'coding',start_key:'a'.repeat(32)}
 const lost={...db,batch:async qs=>{await db.batch(qs);throw new Error('Lost acknowledgement')}}
 assert.match(await connect(lost).error('start_review',args),/exact same mode, lane and start_key/)
 const u=connect(db,'person1',11000),r=await u.invoke('start_review',args)
 const [row]=await (await u.log()).json()
 assert.equal(row.id,r.run_id)
 assert.equal(row.updated,10000)
 assert.equal(row.step,1)
 assert.equal(row.diagnostics.retry,1)
 assert.match(await u.error('start_review',{...args,mode:'pro'}),/different review/)
 const late=connect(db,'person1',10000+86400000)
 const expired=await late.invoke('start_review',args)
 assert.equal(expired.run_id,r.run_id)
 assert.equal(expired.status,'expired')
 assert.equal(expired.ticket,undefined)
 assert.equal((await (await late.log()).json()).length,1)
 for(const start_key of ['','not a key','0'.repeat(31),'z'.repeat(32),null,true,{},'0'.repeat(33),'0'.repeat(32)+'\n'])
  await u.error('start_review',{...args,start_key})
 assert.equal((await (await u.log()).json()).length,1)
})

test('each workflow receives a concrete way to challenge a passing result',async()=>{
 const probes={coding:/execute targeted tests/,review:/overlooked path/,debugging:/event order/,research:/contrary result/,planning:/failed dependency/,general:/realistic case where/}
 for(const lane of lanes){
  const u=connect(storage())
  for(const mode of ['med','persistent']){
   const r=await u.invoke('start_review',{mode,lane})
   assert.match(r.assignment,probes[lane])
   if(mode==='persistent'){
    const check=await u.invoke('final_review',pass(r))
    assert.match(check.assignment,probes[lane])
    assert.match((await u.submit(pass(check))).assignment,probes[lane])
   }
  }
 }
})

test('Lab MCP functions and Studio resource can be discovered without adding a model turn',async()=>{
 const db=storage(true),u=connect(db)
 const list=(await u.rpc('tools/list')).tools
 assert.ok(list.find(t=>t.name==='studio_open')._meta.ui.resourceUri==='ui://recurse/studio')
 const resources=await u.rpc('resources/list')
 assert.equal(resources.resources[0].mimeType,'text/html;profile=mcp-app')
 const resource=await u.rpc('resources/read',{uri:'ui://recurse/studio'})
 assert.match(resource.contents[0].text,/Done & submit/)
 const flow=await u.rpc('tools/call',{name:'lab_analyze_flow',arguments:{states:['start','done','lost'],start:'start',transitions:[{from:'start',to:'done',event:'go'}],required:['lost']}})
 assert.equal(JSON.parse(flow.content[0].text).uncovered[0],'lost')
 const diff=await u.rpc('tools/call',{name:'lab_compare_text',arguments:{before:'a',after:'b'}})
 assert.equal(JSON.parse(diff.content[0].text).added,1)
 const p=await u.rpc('tools/call',{name:'workspace_create',arguments:{name:'Studio test'}})
 const projectId=JSON.parse(p.content[0].text).project.project_id
 const studio=await u.invoke('studio_open',{project_id:projectId})
 assert.equal(studio.project_id,projectId)
 assert.equal(studio.revision,0)
 assert.equal(studio.path,'tools/studio.json')
 const written=await u.rpc('tools/call',{name:'workspace_write',arguments:{project_id:projectId,path:studio.path,expected_revision:0,content:JSON.stringify({...studio.document,comment:'Review saved'})}})
 assert.equal(JSON.parse(written.content[0].text).file.revision,1)
 const reopened=await u.invoke('studio_open',{project_id:projectId})
 assert.equal(reopened.revision,1)
 assert.equal(reopened.document.comment,'Review saved')
})
test('Lab route requires owner, origin and bounded inputs',async()=>{
 const db=storage()
 const send=(headers,body)=>route(new Request('https://example.invalid/api/tools',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)}),db)
 const args={name:'lab_compare_text',arguments:{before:'before',after:'after'}}
 assert.equal((await send({},args)).status,401)
 assert.equal((await send({'oai-authenticated-user-id':'person1',origin:'https://other.invalid'},args)).status,403)
 const good=await send({'oai-authenticated-user-id':'person1',origin:'https://example.invalid'},args)
 assert.equal(good.status,200)
 assert.equal((await good.json()).added,1)
})

const withAction=(r,action)=>({...pass(r),action})
const angles=['diagnose','compare','verify','alternative']
const sideStates=[...angles,'evidence']
const rowCore=(db,id)=>db.sql.prepare('SELECT step,state,token,prev,fingerprint,started,updated,checkpoints FROM reviews WHERE id=?').get(id)
const attempt=(u,r)=>u.submit(withAction(r,'still_blocked'))
test('Four explicit different investigations, then one final check: known and missing evidence both park; original pass stays put',async()=>{
 for(const proved of [false,true]){
 const db=storage(),u=connect(db),r=await u.invoke('start_review',persistentStart)
 const original=rowCore(db,r.run_id);let q=await u.submit(withAction(r,'blocked'))
 for(const [i,stage] of sideStates.entries()){
   assert.equal(q.blocker,stage);assert.equal(q.blocker_attempts,i)
   assert.equal(q.status,'pending');assert.equal(q.passes_recorded,r.passes_recorded);assert.equal(q.next_pass,r.next_pass)
   assert.equal(q.mode,r.mode);assert.equal(q.lane,r.lane);assert.equal(q.run_id,r.run_id)
   const before=rowCore(db,r.run_id)
   assert.equal(before.checkpoints,original.checkpoints);assert.equal(before.updated,original.updated)
   // Every reply gives concrete privacy, evidence and boundary guidance, not a one-time banner.
   for(const word of [/Online research is mandatory/,/public primary source/,/redacted/,/authorized local source/,/never contact outsiders/,/never.*host paths/,/Respect refusals/,/missing internet/,/Never invent or count unavailable checks/])assert.match(q.assignment,word)
   assert.match(q.next,/successful retry of the original authorized operation/);assert.match(q.next,/refresh the plugin/)
   assert.match(await u.error('final_review',pass(q)),/pending/)
   if(i<4){
     assert.match(q.assignment,new RegExp((i+1)+'/4:'))
     assert.match(await u.error('submit_review',withAction(q,'cause_found')),/pending/)
   }else{
     assert.match(q.assignment,/Final investigation.*four attempts/i);assert.match(q.assignment,/strongest remaining alternative/);assert.match(q.next,/still unproved/)
   }
   for(const action of ['submit','blocked','pause','paused'])assert.deepEqual(await u.submit(withAction(q,action)),q)
   assert.deepEqual(await u.submit(pass(q)),q);assert.deepEqual(await u.submit(recover(q)),q)
   assert.deepEqual(rowCore(db,r.run_id),before)
   const request=withAction(q,stage==='evidence'&&proved?'cause_found':'still_blocked')
   const next=await u.submit(request);assert.deepEqual(await u.submit(request),next)
   assert.match(await u.error('submit_review',withAction(q,'unblocked')),/different action/)
   q=next
 }
 assert.equal(q.blocker,proved?'waiting':'waiting_evidence');assert.equal(q.blocker_attempts,4)
 assert.equal(q.status,'pending');assert.match(q.assignment,/Do not poll/);assert.match(q.assignment,/Online research is mandatory/);assert.match(q.next,/never in the RECURSE payload/)
 if(!proved){assert.match(q.assignment,/did not prove/);assert.match(q.next,/new evidence/)}
 assert.deepEqual(await u.submit(pass(q)),q);assert.deepEqual(await attempt(u,q),q)
 assert.match(await u.error('final_review',pass(q)),/pending/)
 assert.equal((await (await u.log('usage')).json()).reached,0)
 const dashboard=(await (await u.log('dashboard')).json()).runs.find(x=>x.id===r.run_id)
 assert.equal(dashboard.state,'pending');assert.equal(dashboard.recovering,true);assert.doesNotMatch(JSON.stringify(dashboard),/fingerprint|waiting_evidence|cause_found/)
 if(!proved){q=await u.submit(withAction(q,'cause_found'));assert.equal(q.blocker,'waiting')}
 const after=await u.submit(withAction(q,'unblocked'))
 assert.deepEqual({...after,ticket:r.ticket},r);assert.equal((await u.submit(pass(after))).passes_recorded,r.passes_recorded+1)
 }
})
test('All six lanes, early pass zero and cached pass one: verified early recovery restores the exact interrupted assignment at every point',async()=>{
 let serial=0;const db=storage(),u=connect(db)
 for(const lane of lanes)for(const early of [false])for(let rung=0;rung<5;rung++){
   const args={mode:'pers',lane,start_key:(++serial).toString(16).padStart(32,'0'),...(early?{phase:'begin'}:{})}
   const r=await u.invoke('start_review',args);const orig=rowCore(db,r.run_id)
   let q=await u.submit(withAction(r,'blocked'))
   for(let i=0;i<rung;i++)q=await attempt(u,q)
   assert.equal(q.blocker,sideStates[rung]);assert.equal(q.passes_recorded,early?0:1)
   assert.deepEqual(await u.invoke('start_review',args),q)
   const restored=await u.submit(withAction(q,'solved'))
   assert.deepEqual(await u.submit(withAction(q,'unblocked')),restored)
   assert.deepEqual({...restored,ticket:r.ticket},r)
   assert.equal(rowCore(db,r.run_id).updated,orig.updated);assert.equal(rowCore(db,r.run_id).checkpoints,orig.checkpoints)
   assert.match(await u.error('submit_review',withAction(restored,'still_blocked')),/No active blocker/)
   assert.match(await u.error('submit_review',withAction(restored,'cause_found')),/No active blocker/)
   const first=await u.submit(pass(restored));assert.equal(first.passes_recorded,(early?0:1)+1);assert.match(first.assignment,/5–10/)
 }
})
test('Concurrent duplicate reports and competing decisions cannot spend two troubleshooting attempts with one ticket',async()=>{
 for(const order of [['still_blocked','still_blocked'],['still_blocked','unblocked'],['unblocked','still_blocked']]){
   const u=connect(storage()),r=await u.invoke('start_review',persistentStart),q=await u.submit(withAction(r,'blocked'))
   const result=await Promise.all(order.map(action=>u.rpc('tools/call',{name:'submit_review',arguments:withAction(q,action)})))
   if(order[0]===order[1]){
     assert.deepEqual(result[0].structuredContent,result[1].structuredContent);assert.equal(result[0].structuredContent.blocker_attempts,1)
   }else assert.equal(result.filter(x=>x.isError).length,1)
   const winner=result.find(x=>!x.isError).structuredContent;assert.equal(winner.passes_recorded,r.passes_recorded)
   assert.deepEqual(await u.submit(recover(r)),winner)
 }
})
test('Closing gaps, stale tickets, typed schema, ownership, private proof and SQLite close/reopen', async t=>{
 const dir=mkdtempSync(join(tmpdir(),'recurse-blocker-resume-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
 let db=storage(false,join(dir,'workflow.db')),u=connect(db)
 const key={...persistentStart,start_key:'3'.repeat(32)},r=await u.invoke('start_review',key)
 const c=await u.invoke('final_review',pass(r)),q=await u.submit(withAction(c,'blocked'))
 const next=await attempt(u,q);db.sql.close();db=storage(false,join(dir,'workflow.db'),false);t.after(()=>db.sql.close());u=connect(db)
 assert.deepEqual(await u.submit(recover(next)),next);assert.deepEqual(await u.invoke('start_review',key),next)
 assert.match(await connect(db,'other').error('submit_review',withAction(next,'solved')),/not found/)
 assert.match(await u.error('submit_review',{...withAction(next,'still_blocked'),reason:'sample-private-proof'}),/Send run_id and ticket/)
 assert.ok(!JSON.stringify(db.sql.prepare('SELECT * FROM reviews').all()).includes('sample-private-proof'))
 const spec=(await u.rpc('tools/list')).tools[1].inputSchema
 for(const a of ['still_blocked','unblocked','solved','cause_found'])assert.ok(spec.properties.action.enum.includes(a))
 assert.deepEqual(Object.keys(spec.properties).sort(),['action','command','pass_evidence','run_id','ticket'])
 assert.match(await u.error('submit_review',pass(c)),/Stale ticket/)
 assert.match(await u.error('final_review',pass(next)),/pending/)
 const op=await u.submit(withAction(next,'unblocked'));assert.deepEqual({...op,ticket:c.ticket,evidence_ticket:c.evidence_ticket},c)
 assert.match(await u.error('final_review',pass(op)),/closed/)
 const repairs=await u.submit(pass(op));assert.match(repairs.assignment,/gap found in the closing review/)
 assert.match((await u.invoke('final_review',pass(repairs))).assignment,/closing/i)
})
test('Legacy paused runs stay pauses; historical blind submits get no credit; unrecognised side metadata fails closed', async()=>{
 const db=storage(),u=connect(db),r=await u.invoke('start_review',persistentStart)
 let q=await u.submit(withAction(r,'pause'));db.sql.prepare("UPDATE reviews SET fingerprint='' WHERE id=?").run(r.run_id)
 q=await u.submit(recover(r));assert.equal(q.blocker,undefined);assert.match(q.assignment,/Research and understand/)
 const legacy=await u.submit(pass(q));assert.equal(legacy.passes_recorded,r.passes_recorded+1)
 q=await u.submit(withAction(legacy,'pause'));db.sql.prepare("UPDATE reviews SET fingerprint='blocker/evidence/submit' WHERE id=?").run(r.run_id)
 q=await u.submit(recover(q));assert.equal(q.blocker,'diagnose');assert.equal(q.blocker_attempts,0)
 assert.match(await u.error('submit_review',withAction(q,'cause_found')),/pending/)
 q=await attempt(u,q);assert.equal(q.blocker_attempts,1)
 db.sql.prepare("UPDATE reviews SET fingerprint='blocker/unknown/submit' WHERE id=?").run(r.run_id)
 const unknown=await u.submit(recover(q));assert.equal(unknown.status,'pending');assert.match(unknown.next,/compatible handler/)
 for(const action of [undefined,'blocked','pause','unblocked','still_blocked','cause_found'])assert.match(await u.error('submit_review',{...pass(unknown),...(action?{action}:{})}),/Incompatible/)
 assert.match(await u.error('final_review',pass(unknown)),/Incompatible/)
})
test('Investigating and held tasks cannot renew finite expiry or storage retention',async()=>{
 for(const end of ['evidence','waiting','waiting_evidence']){
 const db=storage(),u=connect(db),r=await u.invoke('start_review',persistentStart),day=86400000
 let q=await u.submit(withAction(r,'blocked'));for(let i=0;i<4;i++)q=await attempt(u,q)
 if(end!=='evidence')q=await u.submit(withAction(q,end==='waiting'?'cause_found':'still_blocked'))
 assert.deepEqual(await connect(db,'person1',10000+day-1).submit(recover(r)),q)
 const late=connect(db,'person1',10000+day),expired=await late.submit(recover(r))
 assert.equal(expired.status,'expired');assert.equal(expired.blocker,end);assert.match(expired.next,/original task is not complete/);assert.equal(expired.ticket,undefined)
 assert.match(await late.error('submit_review',withAction(q,'unblocked')),/expired/)
 const prune=connect(db,'person1',10000+31*day);await prune.invoke('start_review',persistentStart);assert.match(await prune.error('submit_review',recover(r)),/not found/)
 }
})
test('Passives never accrue attempts even when repeated, and progress requires a current ticket; expired is never final',async()=>{
 const db=storage(),u=connect(db),r=await u.invoke('start_review',{...persistentStart,start_key:'e'.repeat(32)})
 let q=await u.submit(withAction(r,'blocked'))
 const snap=rowCore(db,r.run_id)
 for(let i=0;i<6;i++){
    for(const action of ['submit','blocked','paused','pause'])assert.deepEqual(await u.submit(withAction(q,action)),q)
    assert.deepEqual(await u.submit(pass(q)),q)
    assert.deepEqual(await u.submit(recover(q)),q)
 }
 assert.deepEqual(rowCore(db,r.run_id),snap)
 for(const payload of [{action:'still_blocked',run_id:r.run_id},{...pass(q),action:'still_blocked',source:'private'},{...pass(q),action:'blocked_again'}]){
    await u.error('submit_review',payload);assert.deepEqual(rowCore(db,r.run_id),snap)
 }
 assert.equal((await attempt(u,q)).blocker_attempts,1)
 const late=connect(db,'person1',10000+24*3600*1000);assert.equal((await late.submit(recover(q))).status,'expired')
})
test('New action codes do not change any fixed-depth run; blocked still uses its existing terminal receipt',async()=>{
 for(const mode of ['med','high','pro','auto_pro','ultra']){
  const db=storage(),u=connect(db),r=await u.invoke('start_review',{mode,lane:'debugging',start_key:'0'.repeat(32)})
  const snap=rowCore(db,r.run_id)
  for(const a of ['still_blocked','cause_found','unblocked','solved','paused'])await u.error('submit_review',withAction(r,a))
  assert.deepEqual(rowCore(db,r.run_id),snap)
  if(r.status==='final'){assert.equal(mode,'med');assert.equal(r.ticket,undefined);continue}
  const q=await u.submit(withAction(r,'blocked'));assert.equal(q.status,'blocked');assert.equal(q.blocker,undefined)
 }
})

test('evidence records a delta, explicit none, and an optional final note without advancing the pass', async()=>{
 const db=storage(),u=connect(db),v=connect(db,'other'),anon=connect(db,'')
 const first={pass_evidence:'Synthetic fixture confirmed a missing control.'}
 const r=await u.invoke('start_review',{mode:'high',lane:'research',...first})
 await u.error('submit_review',{...pass(r),pass_evidence:'x'.repeat(241)})
 await u.error('submit_review',{...pass(r),action:'blocked',pass_evidence:'synthetic draft'})
 const final=await u.submit({...pass(r),pass_evidence:'none'})
 assert.deepEqual(await u.submit({...pass(r),pass_evidence:'none'}),final)
 const fin={run_id:r.run_id,ticket:final.evidence_ticket,action:'record_evidence',pass_evidence:'Synthetic final check ruled out stale data.'}
 assert.equal(final.passes_recorded,2);assert.equal(final.passes_required,3)
 await anon.error('submit_review',fin)
 await v.error('submit_review',fin)
 await u.error('submit_review',{...fin,ticket:r.ticket})
 const a=await u.submit(fin);assert.deepEqual(await u.submit(fin),a)
 assert.equal(a.pass,3);assert.equal(a.passes_recorded,2);assert.equal(a.status,'evidence_recorded')
 await u.error('submit_review',{...fin,pass_evidence:'A different content draft'})
 const {runs}=await (await u.log('dashboard')).json()
 assert.deepEqual(runs[0].evidence,{1:first.pass_evidence,2:'none',3:fin.pass_evidence})
 assert.equal(runs[0].step,2);assert.equal(runs[0].checkpoints.length,2)
 assert.equal(runs[0].evidence_ticket,undefined)
 assert.equal((await (await u.log()).json())[0].evidence,undefined)
 assert.deepEqual((await (await v.log('dashboard')).json()).runs,[])
 const same=await u.submit({run_id:r.run_id,action:'resume',command:'resume'})
 assert.equal(same.evidence_ticket,undefined);assert.equal(same.status,'final')
})
test('Persistent records work and final evidence without storing blocker notes or losing old-client state',async()=>{
 const db=storage(),u=connect(db)
 const next=await u.invoke('start_review',{mode:'persistent',lane:'debugging',pass_evidence:'Verified synthetic reproduction.'})
 const closing=await u.invoke('final_review',{...pass(next),pass_evidence:'Initial fix confirmed in fixture.'})
 await u.submit({run_id:next.run_id,ticket:closing.evidence_ticket,action:'record_evidence',pass_evidence:'none'})
 const {runs}=await (await u.log('dashboard')).json()
 assert.deepEqual(runs[0].evidence,{1:'Verified synthetic reproduction.',2:'Initial fix confirmed in fixture.',3:'none'})
 assert.equal(runs[0].step,2)
 const again=await u.submit(pass(closing))
 assert.equal(again.passes_recorded,3)
})

test('strict discovered tool schemas admit every supported evidence route', async()=>{
 const db=storage(),u=connect(db)
 const {tools}=await u.rpc('tools/list')
 const strict=(name,args)=>{
   const {inputSchema:s}=tools.find(t=>t.name===name)
   assert.equal(s.additionalProperties,false)
   for(const key of Object.keys(args))assert.ok(Object.hasOwn(s.properties,key),name+': '+key)
   for(const key of s.required)assert.ok(Object.hasOwn(args,key),name+': missing '+key)
   if(args.action)assert.ok(s.properties.action.enum.includes(args.action))
   if(args.pass_evidence){
     assert.equal(s.properties.pass_evidence.maxLength,240)
     assert.ok(!s.required.includes('pass_evidence'))
   }
   return u.invoke(name,args)
 }
 const key='7'.repeat(32)
 const p=await strict('start_review',{mode:'persistent',lane:'research',start_key:key,pass_evidence:'First finding.'})
 const q=await strict('submit_review',{...pass(p),pass_evidence:'Normal pass finding.'})
 const f=await strict('final_review',{...pass(q),pass_evidence:'Pre-close finding.'})
 const done=await strict('submit_review',{run_id:p.run_id,ticket:f.evidence_ticket,action:'record_evidence',pass_evidence:'none'})
 const row=(await (await u.log('dashboard')).json()).runs[0]
 assert.equal(row.step,f.passes_recorded)
 assert.equal(done.passes_recorded,f.passes_recorded)
 assert.equal(done.pass,f.next_pass)
 assert.deepEqual(row.evidence,{1:'First finding.',2:'Normal pass finding.',3:'Pre-close finding.',4:'none'})
})

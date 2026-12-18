import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {workspaceCall} from '../lib/workspace.ts'
import {route} from '../lib/reviews.ts'
import {runtimePolicy} from '../lib/workspace-publish.ts'
const origin='https://recurse.invalid'
function setup(t){
 const sql=new DatabaseSync(':memory:',{enableForeignKeyConstraints:true})
 t.after(()=>sql.close())
 for(const f of readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync(new URL('../drizzle/'+f,import.meta.url),'utf8'))
 const wrap=(q,args=[])=>({bind:(...params)=>wrap(q,params),run:async()=>({meta:q.run(...args)}),first:async()=>q.get(...args),all:async()=>({results:q.all(...args)})})
 const db={prepare:q=>wrap(sql.prepare(q)),batch:async statements=>{sql.exec('BEGIN');try{const results=await Promise.all(statements.map(s=>s.run()));sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}}
 const call=(name,args,owner='alice')=>workspaceCall(db,owner,'workspace_'+name,args,origin)
 const get=(path,owner='alice',method='GET')=>route(new Request(origin+path,{method,headers:owner?{'oai-authenticated-user-id':owner}:{}}),db)
 const create=async(name='App')=>(await call('create',{name})).project.project_id
 const write=(project_id,content,expected_revision=0,path='index.html')=>call('write',{project_id,path,content,expected_revision})
 const preview=(project_id,expected_revision,path='index.html')=>call('preview',{project_id,path,expected_revision})
 return {db,sql,call,get,create,write,preview}
}
test('large standalone game preview, verified publish, immutable versions, retry and rollback',async t=>{
 const u=setup(t),project_id=await u.create('Game & <script>'),original='<!doctype html><title>Game</title><script>/*'+'x'.repeat(1200000)+'*/</script>'
 await u.write(project_id,original)
 const a=await u.preview(project_id,1),{deployment_id:first,preview_path}=a.deployment
 assert.equal(a.deployment.sha256,createHash('sha256').update(original).digest('hex'))
 assert.equal((await u.preview(project_id,1)).deployment.deployment_id,first)
 assert.equal((await u.get('/play/'+project_id)).status,404)
 const shell=await u.get(preview_path)
 assert.equal(shell.status,200)
 assert.match(await shell.text(),/sandbox="allow-scripts".*src="\/preview\/[a-f0-9]+\/content"/)
 const raw=await u.get(preview_path+'/content')
 assert.equal(await raw.text(),original)
 assert.equal(raw.headers.get('content-security-policy'),runtimePolicy)
 assert.match(runtimePolicy,/sandbox allow-scripts;/)
 assert.doesNotMatch(runtimePolicy,/allow-same-origin|allow-top-navigation|allow-popups/)
 assert.match(runtimePolicy,/connect-src 'none'/)
 const publish=await u.call('publish',{project_id,deployment_id:first,expected_active:''})
 assert.equal(publish.status,'published')
 assert.equal(publish.live_url,origin+'/play/'+project_id)
 assert.equal((await u.call('publish',{project_id,deployment_id:first,expected_active:''})).active_deployment,first)
 const published=await u.get(publish.live_path)
 assert.match(await published.text(),new RegExp(first))
 await u.write(project_id,'<!doctype html><title>Version 2</title>',1)
 await assert.rejects(u.preview(project_id,1),{status:409})
 const {deployment:b}=await u.preview(project_id,2)
 assert.equal(await (await u.get(preview_path+'/content')).text(),original)
 assert.match(await (await u.get(publish.live_path)).text(),new RegExp(first))
 await assert.rejects(u.call('rollback',{project_id,deployment_id:b.deployment_id,expected_active:first}),{status:404})
 await assert.rejects(u.call('publish',{project_id,deployment_id:b.deployment_id,expected_active:''}),{status:409})
 assert.equal((await u.call('publish',{project_id,deployment_id:b.deployment_id,expected_active:first})).active_deployment,b.deployment_id)
 assert.match(await (await u.get(publish.live_path)).text(),new RegExp(b.deployment_id))
 const rolled=await u.call('rollback',{project_id,deployment_id:first,expected_active:b.deployment_id})
 assert.equal(rolled.active_deployment,first)
 assert.equal(rolled.live_url,publish.live_url)
 assert.match(await (await u.get(publish.live_path)).text(),new RegExp(first))
 assert.equal(rolled.deployments.length,2)
})
test('owner isolation, no status side effects, only HTML, and safe deletion',async t=>{
 const u=setup(t),project_id=await u.create()
 await u.write(project_id,'<script>window.foo=1</script>')
 const {deployment}=await u.preview(project_id,1)
 const {deployment_id,preview_path}=deployment
 for(const name of ['preview','deploy_status','publish','rollback']){
  const args=name==='preview'?{project_id,path:'index.html',expected_revision:1}:name==='deploy_status'?{project_id}:{project_id,deployment_id,expected_active:''}
  await assert.rejects(u.call(name,args,'bob'),{status:404})
 }
 assert.equal((await u.get(preview_path,'bob')).status,404)
 assert.equal((await u.get(preview_path+'/content','bob')).status,404)
 assert.equal((await u.get(preview_path,'')).status,401)
 assert.equal((await u.get(preview_path,'alice','POST')).status,405)
 assert.equal((await u.get('/play/'+project_id+'/content')).status,404)
 await u.write(project_id,'const a=1',0,'file.js')
 await assert.rejects(u.preview(project_id,1,'file.js'),{status:400})
 await u.call('publish',{project_id,deployment_id,expected_active:''})
 const res=await route(new Request(origin+'/api/workspace',{method:'POST',headers:{origin,'Content-Type':'application/json','oai-authenticated-user-id':'alice'},body:JSON.stringify({name:'workspace_delete',arguments:{project_id,confirmation:'App'}})}),u.db)
 assert.equal(res.status,200)
 assert.equal((await u.get(preview_path)).status,404)
 assert.equal(u.sql.prepare('SELECT count(*) AS n FROM workspace_releases').get().n,0)
})
test('document is never inserted into main player HTML, hostile metadata encoded, raw response no credentials',async t=>{
 const u=setup(t),project_id=await u.create('x"><img src=x onerror=alert(1)>')
 await u.write(project_id,'<script>parent.document.body.innerHTML="bad"; fetch("/api/workspace")</script>')
 const {deployment:{preview_path}}=await u.preview(project_id,1)
 const page=await u.get(preview_path),html=await page.text()
 assert.doesNotMatch(html,/<img src|parent\.document|<script>/)
 assert.match(html,/&lt;img/)
 assert.match(page.headers.get('content-security-policy'),/frame-src 'self'/)
 const doc=await u.get(preview_path+'/content')
 assert.match(doc.headers.get('content-security-policy'),/form-action 'none'/)
 assert.match(doc.headers.get('cache-control'),/no-store/)
 assert.match(doc.headers.get('permissions-policy'),/camera=\(\)/)
})

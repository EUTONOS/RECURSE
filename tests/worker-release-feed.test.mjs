import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {Miniflare,convertV4MiniflareOptions} from 'miniflare'

// Exercise the production request initializer in workerd itself: a Node mock accepts options this runtime rejects.
test('packaged Worker compatibility supports anonymous pinned checks and rejects redirects without following',async()=>{
 const body=stripTypeScriptTypes(readFileSync(new URL('../lib/release-feed.ts',import.meta.url),'utf8'))+
  "export default {async fetch(){try{return Response.json(await publicReceipt())}catch(e){return Response.json({code:e.code}, {status:502})}}}"
 const trace=[],head='f'.repeat(40),channel={version:1,hash:'e'.repeat(64)};let redirect=false
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:body,compatibilityDate:'2026-12-10',compatibilityFlags:['nodejs_compat'],outboundService:(req)=>{
  trace.push(req.url);assert.equal(new URL(req.url).origin,'https://api.github.com');assert.equal(req.headers.has('Authorization')||req.headers.has('Cookie'),false)
  if(redirect)return new Response(null,{status:302,headers:{location:'https://other.invalid/'}})
  return Response.json(req.url.includes('/git/ref/')?{ref:'refs/heads/main',object:{type:'commit',sha:head}}:{plugin:channel,instructions:{...channel,version:0}})
 }}))
 try{const good=await mf.dispatchFetch('http://localhost/');assert.deepEqual(await good.json(),{head,plugin:1,instructions:0});assert.equal(trace.length,2);assert.ok(trace[1].endsWith('?ref='+head))
  redirect=true;const bad=await mf.dispatchFetch('http://localhost/');assert.deepEqual(await bad.json(),{code:'ref_http_302'});assert.equal(trace.length,3)
 }finally{await mf.dispose()}
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {publicReceipt,refreshFeed,readFeed} from '../lib/release-feed.ts'
import {annotateReview,auxiliaryNotices} from '../lib/update-notices.ts'
const ttl=15*60_000,head='0123456789abcdef0123456789abcdef01234567',hash='b'.repeat(64)
const manifest={plugin:{version:3,hash},instructions:{version:2,hash}}
const ref={ref:'refs/heads/main',object:{type:'commit',sha:head}}
function source(tip=ref,body=manifest,opts={}){
 const calls=[];const f=async(url,init)=>{calls.push([url,init]);return new Response(JSON.stringify(url.endsWith('/git/ref/heads/main')?tip:body),opts)}
 return {f,calls}
}
function storage(){const s=new DatabaseSync(':memory:');for(const p of ['0000_aberrant_gunslinger','0004_review_notice_delivery','0005_tool_notice_delivery','0006_release_feed_cache'])s.exec(readFileSync(new URL('../drizzle/'+p+'.sql',import.meta.url),'utf8'))
 const wrap=(q,b=[])=>({bind:(...v)=>wrap(q,v),first:async()=>q.get(...b),run:async()=>({meta:q.run(...b)})})
 return {s,db:{prepare:q=>wrap(s.prepare(q))}}}
test('two fixed, anonymous GETs pin public release JSON to exact GitHub ref; no messages/code imported',async()=>{const {f,calls}=source()
 assert.deepEqual(await publicReceipt(f),{head,plugin:3,instructions:2})
 assert.deepEqual(calls.map(c=>c[0]),['https://api.github.com/repos/EUTONOS/RECURSE/git/ref/heads/main','https://api.github.com/repos/EUTONOS/RECURSE/contents/docs/release-contract-baseline.json?ref='+head]);for(const [,i] of calls){assert.deepEqual(Object.keys(i.headers).sort(),['Accept','User-Agent','X-GitHub-Api-Version']);assert.equal(i.credentials,'omit');assert.equal(i.redirect,'manual');assert.ok(i.signal)} })
test('ref identity, bounds, malformed metadata, and unavailable upstream fail closed on observation only',async()=>{
 for(const [t,m,o] of [[{...ref,ref:'refs/tags/main'},manifest], [{...ref,object:{type:'blob',sha:head}},manifest],[{...ref,object:{type:'commit',sha:'0'.repeat(40)}},manifest],
 [ref,{...manifest,note:'not a supported field'}],[ref,{...manifest,plugin:{version:-1,hash}}],[ref,{...manifest,instructions:{version:2,hash:'not-a-hash'}}],[ref,{...manifest,plugin:{version:7,hash,extra:true}}],[ref,manifest,{status:429}],[ref,manifest,{headers:{'content-length':'50000'}}]])await assert.rejects(()=>publicReceipt(source(t,m,o).f))
 const huge='x'.repeat(5000);await assert.rejects(()=>publicReceipt(source(ref,{...manifest,padding:huge}).f))
})
test('concurrent/throttled reads make one GitHub pair; failure keeps last-good, next eligible request recovers',async()=>{const {db}=storage(),ok=source()
 assert.equal((await readFeed(db)).status,'not_checked');await Promise.all([refreshFeed(db,2500000,ok.f),refreshFeed(db,2500001,ok.f)])
 assert.equal(ok.calls.length,2);let r=await readFeed(db);assert.deepEqual(r.candidate,{head,plugin:3,instructions:2})
 let count=0;await refreshFeed(db,2500000+ttl-1,async()=>{count++;throw Error()});assert.equal(count,0)
 await refreshFeed(db,2500001+ttl,async()=>{count++;throw Error()});r=await readFeed(db);assert.equal(r.status,'unavailable');assert.equal(r.last_good,2500000);assert.equal(r.candidate.head,head)
 const next=source({...ref,object:{type:'commit',sha:'c'.repeat(40)}});await refreshFeed(db,2500002+2*ttl,next.f);assert.equal((await readFeed(db)).candidate.head,'c'.repeat(40))
})
test('old delayed check cannot overwrite later claimed observation; absent storage never calls network',async()=>{const {db}=storage();let entered,finish;const hit=new Promise(a=>entered=a),gate=new Promise(a=>finish=a);const src=source();const pending=refreshFeed(db,2500000,async(u,i)=>{if(u.endsWith('main')){entered();await gate}return src.f(u,i)});await hit
 const next=source({...ref,object:{type:'commit',sha:'e'.repeat(40)}});await refreshFeed(db,2500000+ttl+1,next.f);finish();await pending;assert.equal((await readFeed(db)).candidate.head,'e'.repeat(40))
 let calls=0;await refreshFeed(undefined,1,async()=>{calls++});assert.equal(calls,0);assert.equal((await readFeed(undefined)).candidate,null)
})
test('known-current or newer reported component suppresses that notice; unknown is never called installed or stale',async()=>{const {db,s}=storage();s.exec("INSERT INTO reviews VALUES('run','a','Ultra','lane:coding',1,'pending','fake','','','',1,1,'[]')")
 const earned={run_id:'run',status:'pending',passes_recorded:1,ticket:'synthetic-ticket'}
 const both=await annotateReview(db,'a',earned,{plugin:4,instructions:2},undefined)
 assert.deepEqual(both.update_notices.map(x=>x.installed_version),['unknown','unknown']);assert.equal(both.ticket,earned.ticket);assert.equal(s.prepare('SELECT count(*) n FROM review_notice_delivery WHERE receipt LIKE ?').get('%synthetic-ticket%').n,0)
 assert.deepEqual(await annotateReview(db,'a',earned,{plugin:4,instructions:2},{plugin:5,instructions:2}),earned)
 const older=await auxiliaryNotices(db,'a',{plugin:4,instructions:2},{plugin:1,instructions:2});assert.equal(older.length,1);assert.equal(older[0].installed_version,'client_reported_older')
})

test('a stalled transport or body is bounded even if it ignores the supplied signal',async()=>{
 let signal,cancelled=false
 await assert.rejects(()=>publicReceipt(async(_url,i)=>{signal=i.signal;return new Promise(()=>{})},25),/Timed out/);assert.equal(signal.aborted,true)
 await assert.rejects(()=>publicReceipt(async()=>new Response(new ReadableStream({pull(){return new Promise(()=>{})},cancel(){cancelled=true}})),25),/Timed out/);assert.equal(cancelled,true)
})
test('a version regression is visibly stale, does not replace last-good, and accepts a later non-regressing publication',async()=>{const {db}=storage();await refreshFeed(db,1000000,source().f)
 await refreshFeed(db,1000000+ttl,source({...ref,object:{type:'commit',sha:'c'.repeat(40)}},{plugin:{version:2,hash},instructions:{version:9,hash}}).f)
 let r=await readFeed(db);assert.equal(r.status,'regressed');assert.equal(r.candidate.head,head);assert.equal(r.last_good,1000000)
 await refreshFeed(db,1000000+2*ttl,source({...ref,object:{type:'commit',sha:'d'.repeat(40)}},{plugin:{version:4,hash},instructions:{version:2,hash}}).f);r=await readFeed(db);assert.equal(r.status,'observed');assert.equal(r.candidate.plugin,4)
})

test('HTTP failure class is sanitized; no redirect is followed and the candidate is not replaced',async()=>{const {db}=storage(),f=source();await refreshFeed(db,1000000,f.f);let n=0;await refreshFeed(db,1000000+ttl,async()=>{n++;return new Response(null,{status:302,headers:{Location:'https://other.invalid/'}})});const r=await readFeed(db);assert.equal(n,1);assert.equal(r.failure,'ref_http_302');assert.equal(r.status,'unavailable');assert.equal(r.candidate.head,head);assert.doesNotMatch(JSON.stringify(r),/other\.invalid/);})

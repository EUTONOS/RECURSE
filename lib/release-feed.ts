// GitHub observations are candidate metadata, not authority to install code or instructions.
// Use a fixed anonymous public origin only. No request/owner headers, commit text, or remote URLs cross this boundary.
const root='https://api.github.com/repos/EUTONOS/RECURSE'
const fifteenMinutes=15*60*1000
const sha=/^(?!0{40}$)[a-f0-9]{40}$/
const hash=/^[a-f0-9]{64}$/
class FeedIssue extends Error {
 code:string
 constructor(code:string,message:string){super(message);this.code=code}
}
type PublicReceipt={head:string;plugin:number;instructions:number}
const isRecord=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const integer=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=2147483647
function channel(v:unknown):number{
 if(!isRecord(v)||Object.keys(v).length!==2||!integer(v.version)||typeof v.hash!=='string'||!hash.test(v.hash))throw Error('Malformed contract')
 return v.version
}
async function boundedJSON(r:Response,max:number,signal:AbortSignal){
 if(!r.ok||!r.body||Number(r.headers.get('content-length'))>max){void r.body?.cancel().catch(()=>{});throw Error('Unavailable')}
 if(signal.aborted){void r.body.cancel().catch(()=>{});throw Error('Timed out')}
 const reader=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true}); let n=0,s=''
 const cancel=()=>{void reader.cancel().catch(()=>{})};signal.addEventListener('abort',cancel,{once:true})
 try{for(;;){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>max)throw Error('Oversize');s+=decoder.decode(value,{stream:true})}return JSON.parse(s+decoder.decode())}
 finally{signal.removeEventListener('abort',cancel);cancel();reader.releaseLock()}
}
export async function publicReceipt(fetcher:typeof fetch=fetch,timeoutMs=3800):Promise<PublicReceipt>{
 const limit=Math.max(1,Math.min(3800,timeoutMs)),controller=new AbortController(),signal=controller.signal
 let timer:ReturnType<typeof setTimeout>|undefined
 const deadline=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{reject(Error('Timed out'));controller.abort()},limit)})
 let stage:'ref'|'manifest'='ref',http=0,gotResponse=false
 const read=async()=>{
 // Older workerd compatibility dates reject redirect:'error' before network I/O. Manual never follows; boundedJSON rejects every non-2xx response.
 const get=async(path:string,accept:string)=>{const res=await fetcher(root+path,{headers:{'Accept':accept,'X-GitHub-Api-Version':'2022-11-28','User-Agent':'RECURSE-release-check'},redirect:'manual',credentials:'omit',signal});http=res.status;gotResponse=true;return res}
 const ref=await boundedJSON(await get('/git/ref/heads/main','application/vnd.github+json'),4096,signal)
 if(!isRecord(ref)||ref.ref!=='refs/heads/main'||!isRecord(ref.object)||ref.object.type!=='commit'||typeof ref.object.sha!=='string'||!sha.test(ref.object.sha))throw Error('Unusable tip')
 const head=ref.object.sha
 // GitHub resolves the contract at this exact Git object, never another read of moving main.
 stage='manifest';http=0;gotResponse=false
 const b=await boundedJSON(await get('/contents/docs/release-contract-baseline.json?ref='+head,'application/vnd.github.raw+json'),2048,signal)
 if(!isRecord(b)||Object.keys(b).length!==2)throw Error('Malformed receipt')
 return {head,plugin:channel(b.plugin),instructions:channel(b.instructions)}
 }
 try{return await Promise.race([read(),deadline])}
 catch{const reason=signal.aborted?'timeout':http>=300&&http<=599?'http_'+http:gotResponse?'invalid':'transport';throw new FeedIssue(stage+'_'+reason,signal.aborted?'Timed out':'Unavailable')}
 finally{clearTimeout(timer)}
}
type CacheRow={attempt:number; last_good:number|null;head:string|null;plugin:number|null;instructions:number|null;state:string}
export async function refreshFeed(db:D1Database|undefined,now=Date.now(),fetcher:typeof fetch=fetch){
 if(!db)return
 try{
  // A conditional singleton claim both throttles all clients and bounds concurrent writes. A slow, older request cannot overwrite a newer observation.
  const claimed=await db.prepare("INSERT INTO release_feed_cache (slot,attempt,state) VALUES (1,?,'checking') ON CONFLICT(slot) DO UPDATE SET attempt=excluded.attempt,state='checking' WHERE release_feed_cache.attempt<=? RETURNING attempt").bind(now,now-fifteenMinutes).first()
  if(!claimed)return
  try{const r=await publicReceipt(fetcher)
   const accepted=await db.prepare("UPDATE release_feed_cache SET last_good=?,head=?,plugin=?,instructions=?,state='observed' WHERE slot=1 AND attempt=? AND (plugin IS NULL OR plugin<=?) AND (instructions IS NULL OR instructions<=?) RETURNING attempt").bind(now,r.head,r.plugin,r.instructions,now,r.plugin,r.instructions).first()
   if(!accepted)await db.prepare("UPDATE release_feed_cache SET state='regressed' WHERE slot=1 AND attempt=?").bind(now).run()
  }
  catch(e){const reason=e instanceof FeedIssue?e.code:'store';await db.prepare("UPDATE release_feed_cache SET state=? WHERE slot=1 AND attempt=?").bind('unavailable:'+reason,now).run()}
 }catch{/* Release checks must not block normal review or its ticket. */}
}
export async function readFeed(db:D1Database|undefined){
 try{const v=await db?.prepare('SELECT attempt,last_good,head,plugin,instructions,state FROM release_feed_cache WHERE slot=1').first<CacheRow>()
  if(!v)return {status:'not_checked',last_checked:null,last_good:null,candidate:null}
  const candidate=typeof v.head==='string'&&sha.test(v.head)&&integer(v.plugin)&&integer(v.instructions)?{head:v.head,plugin:v.plugin,instructions:v.instructions}:null
  const failure=/^unavailable:(store|(?:ref|manifest)_(?:timeout|transport|invalid|http_[3-5][0-9]{2}))$/.exec(v.state)?.[1]??null
  return {failure,status:v.state==='observed'?'observed':v.state==='checking'?'checking':v.state==='regressed'?'regressed':'unavailable',last_checked:v.attempt,last_good:v.last_good,candidate}
 }catch{return {status:'unavailable',last_checked:null,last_good:null,candidate:null}}
}

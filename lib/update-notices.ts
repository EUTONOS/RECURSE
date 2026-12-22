// Only audited local release constants may enable a notice. No remote text or URL.
export type ReleaseNotices = Readonly<{ plugin: number; instructions: number }>
export const released: ReleaseNotices = Object.freeze({plugin:2,instructions:0})
const messages = {
  plugin: 'A revised RECURSE plugin contract is available. If your installed connection is older, ask its owner to refresh it; continue the current review with its existing ticket.',
  instructions: 'A revised optional RECURSE instruction template is available in Set Up Dot. Show the owner the diff before changing any personal instructions. Continue the current review.'
}
const current=(v:unknown,n:number)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=n
function hint(kind:'plugin'|'instructions',version:number,v:unknown){
 const reported=typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=2147483647
 return {type:kind,version,advisory:true,installed_version:reported?'client_reported_older':'unknown',message:messages[kind]}
}
export async function annotateReview(db:D1Database,owner:string,result:Record<string,unknown>,versions:ReleaseNotices, capability:unknown){
  if(typeof result.run_id!=='string')return result
  const scope=result.run_id // clients need no new required MCP arguments
  let receipt:string
  try{const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([result.status,result.passes_recorded,result.ticket??null])))
  receipt=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}catch{return result}
  const client=capability && typeof capability==='object' ? capability as Record<string,unknown> : {}
  const notices=[]
  for(const kind of ['plugin','instructions'] as const){
    const version=versions[kind]
    if(!Number.isSafeInteger(version)||version<1||current(client[kind],version))continue
    try{
      // Single atomic statement: duplicate/concurrent/lost response of same receipt replays the same notice.
      const r=await db.prepare('INSERT INTO review_notice_delivery(owner,run,kind,version,receipt) VALUES(?,?,?,?,?) ON CONFLICT(owner,run,kind,version) DO UPDATE SET receipt=receipt WHERE receipt=excluded.receipt RETURNING receipt').bind(owner,scope,kind,version,receipt).first()
      if(r)notices.push(hint(kind,version,client[kind]))
    }catch{ /* Supplemental service failure must never lose the earned review ticket. */ }
  }
  return notices.length?{...result,update_notices:notices}:result
}

export async function auxiliaryNotices(db:D1Database|undefined,owner:string,versions:ReleaseNotices,capability:unknown){
 const client=capability&&typeof capability==='object'?capability as Record<string,unknown>:{}
 const scope=typeof client.id==='string'&&/^[a-f0-9]{32}$/.test(client.id)?client.id:'owner-default'
 const notices:{type:string;version:number;advisory:boolean;message:string}[]=[]
 if(!db)return notices
 for(const kind of ['plugin','instructions'] as const){
  const version=versions[kind];if(!Number.isSafeInteger(version)||version<1||current(client[kind],version))continue
  try{const delivered=await db.prepare('INSERT INTO tool_notice_delivery(owner,client,kind,version) VALUES(?,?,?,?) ON CONFLICT(owner,client,kind) DO UPDATE SET version=excluded.version WHERE version<excluded.version RETURNING version').bind(owner,scope,kind,version).first()
   if(delivered)notices.push(hint(kind,version,client[kind]))
  }catch{/* Advisory store must not fail an unrelated tool. */}
 }
 return notices
}

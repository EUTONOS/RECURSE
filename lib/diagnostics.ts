import appPackage from '../package.json' with {type:'json'}

// The server owns these counters. No user text, tickets, prompts or HTTP headers.
export const release=appPackage.version
const counters=['retry','stale','missing','conflict','resume','invalid','closed'] as const
export type Counter=typeof counters[number]
export type Diagnostics={version:string;automatic?:boolean;unified?:boolean;last?:Counter;at?:number}&Partial<Record<Counter,number>>
export function initialDiagnostics(automatic:boolean){
  return JSON.stringify({schema:1,version:release,automatic,unified:true})
}
// The signal column used to hold a single classification. Never expose its raw contents.
export function diagnostics(raw:string):Diagnostics|undefined{
  if(!raw?.startsWith('{'))return
  try{
    const data=JSON.parse(raw)
    if(data.version!=='legacy'&&(data.schema!==1||typeof data.version!=='string'||!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(data.version)))return
    const result:Diagnostics={version:data.version}
    if(typeof data.automatic==='boolean')result.automatic=data.automatic
    if(data.unified===true)result.unified=true
    for(const key of counters)if(Number.isSafeInteger(data[key])&&data[key]>0)result[key]=data[key]
    if(counters.includes(data.last)&&Number.isSafeInteger(data.at)){result.last=data.last;result.at=data.at}
    return result
  }catch{return}
}
// Only exceptional events and manual resumes need an extra write. Atomic SQL avoids
// losing increments during a concurrent step. Never change the review expiry clock.
export async function note(db:D1Database,owner:string,id:string,key:Counter,now:number){
  const path='$.'+key
  try{
    await db.prepare(`UPDATE reviews SET signal=json_set(
      CASE WHEN json_valid(signal) THEN signal ELSE '{"version":"legacy"}' END,
      ?,coalesce(json_extract(CASE WHEN json_valid(signal) THEN signal ELSE '{}' END,?),0)+1,
      '$.last',?,'$.at',?) WHERE owner=? AND id=?`).bind(path,path,key,now,owner,id).run()
  }catch{console.warn('RECURSE diagnostic write unavailable')}
}

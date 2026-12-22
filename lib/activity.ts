import type { DashboardBlocker } from './blocker.ts'
import type { Diagnostics } from './diagnostics.ts'
import { passCount, persistentProfile } from './review-profiles.ts'

export type ActivityRun={lane?:import('./review-lanes.ts').Lane;id:string;profile:string;step:number;state:string;started:number;updated:number;checkpoints:number[];recovering?:boolean;blocker?:DashboardBlocker;closingPasses?:number[];evidence?:Record<string,string>;diagnostics?:Diagnostics}
export const finished=(r:ActivityRun)=>r.state==='complete'||r.state==='final'
export function activityProgress(r:ActivityRun){
 if(r.profile===persistentProfile){
  const recorded=Number.isSafeInteger(r.step)&&r.step>0?r.step:0
  const status=r.state==='pending'?(r.recovering?'Troubleshooting prompt sent':'Awaiting check-in'):r.state==='final'?'Closing review sent':r.state==='expired'?'Expired':'Unknown'
  return {total:null,recorded,instructed:recorded+(r.state==='final'?1:0),status}
 }
 const total=passCount(r.profile)
 const recorded=Number.isInteger(r.step)&&r.step>=1&&r.step<=total?r.step:0
 const instructed=r.state==='unknown'?0:r.state==='final'?total:recorded
 const status=({pending:'Awaiting check-in',final:'Final prompt sent',complete:'All check-ins recorded',blocked:'Blocked',expired:'Expired'} as Record<string,string>)[r.state]??'Unknown'
 return {total,recorded,instructed,status}
}

const blockerLabels={
 diagnose:'Identify what failed',compare:'Compare another explanation',verify:'Trace the failing layer',
 alternative:'Check a safe alternative',final_check:'Final investigation',
 lead_hold:'Held: cause reported',evidence_hold:'Held: evidence missing'
} as const
export function blockerDisplay(r:ActivityRun){
 const b=r.profile===persistentProfile?r.blocker:undefined
 if(!b)return null
 if(b.phase==='cleared')return r.state==='expired'?null:{
  kind:'cleared',title:'Cleared',detail:b.closing?'The agent reported recovery. The same closing review was restored.':'The agent reported recovery. The same pass was restored.'
 }
 if(!Object.hasOwn(blockerLabels,b.phase)||!Number.isInteger(b.reported)||!Number.isInteger(b.limit)||b.limit<1||b.reported<0||b.reported>b.limit)return null
 const attempts=b.reported+' of '+b.limit+' attempts reported'
 const kind=r.state==='expired'?'expired':b.phase
 const title=r.state==='expired'?'Recovery window expired':blockerLabels[b.phase]
 const detail=r.state==='expired'?'The original task is still unfinished.':
  b.phase==='lead_hold'?'The agent reported a cause and is waiting for the lead.':
  b.phase==='evidence_hold'?'The cause is still unconfirmed. The agent is waiting for new evidence.':
  b.phase==='final_check'?'One final investigation before any unresolved handoff.':
  'Step '+(b.reported+1)+' of '+b.limit+'. Research the finding and check it against local evidence.'
 return {kind,title,attempts,detail}
}

export function blockerPausedPass(r:ActivityRun){
 const b=blockerDisplay(r)
 return r.state==='pending'&&b&&b.kind!=='cleared'
  ? 'Pass '+(r.step+1)+' · '+(r.blocker?.closing?'Closing review paused':'Work paused')
  : null
}

export function describeHandoff(r:ActivityRun) {
 const {total}=activityProgress(r)
 const blocker=blockerDisplay(r)
 if(blocker&&blocker.kind!=='cleared')return blocker.detail
 if(total===null&&r.state==='pending'&&r.recovering)return 'Waiting for the agent to verify the fix and check back in on pass '+(r.step+1)+'.'
 if(total===null&&r.state==='final')return 'Closing review sent for pass '+(r.step+1)+'. A gap can reopen this run. No reply is needed if the check passes.'
 if(r.state==='final')return 'Final prompt sent for pass '+total+'. No further check-in expected.'
 if(r.state==='complete')return 'All check-ins recorded by the earlier protocol.'
 if(r.state==='blocked')return 'The client reported a blocker before pass '+(r.step+1)+' was recorded.'
 if(r.state==='unknown')return 'Stored review status is unavailable. Start a new review if needed.'
 if(r.state==='expired')return 'No check-in for pass '+(r.step+1)+' arrived within 24 hours.'
 return 'Waiting for the pass '+(r.step+1)+' check-in. Resume in the original chat.'
}
export function diagnosticsCounts(r:ActivityRun){
 const d=r.diagnostics
 if(!d)return null
 return {retries:d.retry??0,resumes:d.resume??0,rejected:(d.missing??0)+(d.stale??0)+(d.invalid??0)+(d.closed??0)+(d.conflict??0)}
}

export function recoveryAvailable(r:ActivityRun,now=Date.now()){
 return (r.state==='pending'||r.state==='final') && Number.isFinite(r.updated) && now>=r.updated && now-r.updated<24*60*60*1000
}
export function formatActivityTime(stamp:number){
 if(!Number.isFinite(stamp))return 'Time unavailable'
 const date=new Date(stamp)
 return Number.isNaN(date.getTime())?'Time unavailable':date.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'})
}

export type UsageStats={runs:number;reached:number;topMode:string|null;averageMs:number|null}

type PassState='start'|'recorded'|'active'|'sent'|'blocked'|'expired'|'waiting'
type PassTime={state:PassState;ms:number|null}
function interval(start:number,end:number){
 return Number.isFinite(start)&&Number.isFinite(end)&&end>=start?end-start:null
}

// Use a rolling strip for Persistent. Absolute numbering survives truncation.
function persistentTimeline(r:ActivityRun,now:number){
 const {recorded}=activityProgress(r)
 const stamps=r.checkpoints
 const offset=recorded-stamps.length
 const valid=recorded>0&&r.state!=='unknown'&&offset>=0&&stamps.length>0&&
   (offset>0||stamps[0]===r.started)&&stamps.every((t,i)=>Number.isFinite(t)&&t>=r.started&&(!i||t>=stamps[i-1]))
 const startIndex=Math.max(0,recorded+1-7)
 const passes=Array.from({length:recorded?recorded+1-startIndex:0},(_,i):PassTime=>{
  const index=startIndex+i
  if(!index)return {state:'start',ms:null}
  const from=stamps[index-1-offset]
  if(index<recorded)return {state:'recorded',ms:valid?interval(from,stamps[index-offset]):null}
  if(r.state==='pending')return blockerPausedPass(r)?{state:'blocked',ms:null}:{state:'active',ms:valid?interval(from,now):null}
  return {state:r.state==='final'?'sent':r.state==='expired'?'expired':'waiting',ms:null}
 })
 const end=r.state==='pending'?now:stamps.at(-1)
 return {passes,startIndex,elapsed:valid&&end!==undefined&&(recorded>1||r.state==='pending')?interval(r.started,end):null}
}

// Pass 1 registers the run. The last assignment normally has no return trip.
// Only a pending interval uses the live clock. All other times come from the server.
export function runTimeline(run:ActivityRun,now:number){
 const {total,recorded}=activityProgress(run)
 if(total===null)return persistentTimeline(run,now)
 const stamps=run.checkpoints
 const valid=recorded>0 && run.state!=='unknown' && stamps.length===recorded &&
  stamps[0]===run.started && stamps.every((t,i)=>Number.isFinite(t)&&(!i||t>=stamps[i-1]))
 const passes=Array.from({length:total},(_,i):PassTime=>{
  if(run.state==='unknown'||!recorded)return {state:'waiting',ms:null}
  if(i===0)return {state:'start',ms:null}
  if(i<recorded)return {state:'recorded',ms:valid?interval(stamps[i-1],stamps[i]):null}
  if(i===recorded){
   if(run.state==='final')return {state:'sent',ms:null}
   if(run.state==='pending')return {state:'active',ms:valid?interval(stamps[i-1],now):null}
   if(run.state==='blocked')return {state:'blocked',ms:valid?interval(stamps[i-1],run.updated):null}
   if(run.state==='expired')return {state:'expired',ms:null}
  }
  return {state:'waiting',ms:null}
 })
 const end=run.state==='pending'?now:run.state==='blocked'?run.updated:stamps[recorded-1]
 const elapsed=valid&&passes.some(p=>p.ms!==null)?interval(stamps[0],end):null
 return {passes,elapsed}
}

export function trackerTime(ms:number){
 const seconds=Math.floor(ms/1000)
 const two=(n:number)=>String(n).padStart(2,'0')
 return seconds>=3600?Math.floor(seconds/3600)+'h'+two(Math.floor(seconds/60)%60):Math.floor(seconds/60)+':'+two(seconds%60)
}

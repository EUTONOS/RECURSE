import type { Diagnostics } from './diagnostics.ts'
import { passCount } from './review-profiles.ts'

export type ActivityRun={lane?:import('./review-lanes.ts').Lane;id:string;profile:string;step:number;state:string;started:number;updated:number;checkpoints:number[];diagnostics?:Diagnostics}
export const finished=(r:ActivityRun)=>r.state==='complete'||r.state==='final'
export function activityProgress(r:ActivityRun){
 const total=passCount(r.profile)
 const recorded=Number.isInteger(r.step)&&r.step>=1&&r.step<=total?r.step:0
 const instructed=r.state==='unknown'?0:r.state==='final'?total:recorded
 const status=({pending:'Awaiting check-in',final:'Final prompt sent',complete:'All check-ins recorded',blocked:'Blocked',expired:'Expired'} as Record<string,string>)[r.state]??'Unknown'
 return {total,recorded,instructed,status}
}

export function describeHandoff(r:ActivityRun) {
 const {total}=activityProgress(r)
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

// Pass 1 registers the run. The last assignment normally has no return trip.
// Only a pending interval uses the live clock. All other times come from the server.
export function runTimeline(run:ActivityRun,now:number){
 const {total,recorded}=activityProgress(run)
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

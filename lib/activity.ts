import type { Diagnostics } from './diagnostics.ts'
import { names } from './review-profiles.ts'

export type ActivityRun={lane?:import('./review-lanes.ts').Lane;id:string;profile:string;step:number;state:string;started:number;updated:number;checkpoints:number[];diagnostics?:Diagnostics}
export const finished=(r:ActivityRun)=>r.state==='complete'||r.state==='final'
export function activityProgress(r:ActivityRun){
 const total=names.findIndex(name=>name===r.profile)+2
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

"use client"
import {useEffect,useState} from "react"
import {ChartNoAxesColumn,Check,Clock3,Send} from "lucide-react"
import {activityProgress,blockerDisplay,blockerPausedPass,formatActivityTime,runTimeline,trackerTime,type ActivityRun,type UsageStats} from "../lib/activity"
import {isLane,reviewStages} from "../lib/review-lanes"
import "./tracker.css"

function clock(ms:number,live=false,compact=false){
 if(ms>=3600000&&!compact)return Math.floor(ms/3600000)+':'+trackerTime(ms%3600000).padStart(5,'0')
 return ms<1000&&!live?'<1s':trackerTime(ms)
}

function Usage({stats}:{stats:UsageStats}){
 const {runs,reached,topMode,averageMs}=stats
 return <section className="usage-strip" aria-label="Usage in the past 30 days">
  <h2><ChartNoAxesColumn aria-hidden="true"/>Usage <span>Last 30 days</span></h2>
  <dl>
   <div><dt>Runs</dt><dd>{runs.toLocaleString()}</dd></div>
   <div><dt>Top mode</dt><dd>{topMode??'—'}</dd></div>
   <div title="Average time between first and last check-in for runs that reached the final prompt with at least two check-ins"><dt>Avg. tracked</dt><dd>{averageMs===null?'—':clock(averageMs)}</dd></div>
   <div title={reached+' of '+runs+' runs reached the final prompt'}><dt>Final sent</dt><dd>{runs?Math.round(reached/runs*100)+'%':'—'}</dd></div>
  </dl>
 </section>
}

type Timing={run:ActivityRun;offset:number;pausedAt:number|null}
function Timeline({run,offset,pausedAt,compact=false}:Timing&{compact?:boolean}){
 const {total,recorded,status}=activityProgress(run)
 const timingLive=run.state==='pending'&&pausedAt===null
 const blockerPaused=blockerPausedPass(run)
 const live=timingLive&&!blockerPaused
 const [tick,setTick]=useState(Date.now)
 useEffect(()=>{
  if(!timingLive)return
  const timer=setInterval(()=>{if(!document.hidden)setTick(Date.now())},1000)
  return ()=>clearInterval(timer)
 },[timingLive])
 const time=runTimeline(run,pausedAt??Math.max(tick+offset,run.updated))
 const {passes,elapsed}=time
 const startIndex='startIndex' in time?time.startIndex:0
 const lane=isLane(run.lane)?run.lane:'general'
 const stages=total?reviewStages(lane,total,run.profile==='Ultra'):[]
 const current=stages[recorded]
 const repeating=total===null
 const gap=run.closingPasses?.includes(recorded)
 const blocker=blockerDisplay(run)
 const activeLabel=repeating?blockerPaused??('Pass '+(recorded+1)+' · '+(run.recovering?status:gap?'Recheck the fix':'Working toward the goal'))
   :'Pass '+(recorded+1)+' of '+total+' · '+current?.title
 const label=run.state==='pending'?activeLabel:status
 return <div className={'timeline'+(compact?' compact':'')+(pausedAt!==null?' paused':'')}>
  {!compact&&<div className="track-top">
   <div>
    <div className="track-meta">Latest run <span>·</span> {formatActivityTime(run.started)}</div>
    <h1>{run.profile} <span>·</span> <span>{lane}</span></h1>
   </div>
   {elapsed!==null&&<div className="track-total">
    <span><Clock3 aria-hidden="true"/>{blockerPaused?'Run elapsed':'Tracked'}</span>
    <strong>{clock(elapsed,timingLive)}</strong>
   </div>}
  </div>}
  <div className="track-status" role="status">{live&&<i aria-hidden="true"/>}{label}{pausedAt!==null&&' · Refresh paused'}</div>
  {passes.length>0&&<ol className="pass-strip" aria-label="Pass timeline">
   {passes.map(({state,ms},i)=>{
    const pausedChip=!!blockerPaused&&state==='blocked'
    const caption=pausedChip?'Paused':state==='start'?'Start':state==='sent'?'Sent':ms!==null?clock(ms,state==='active',true):state==='expired'?'End':'—'
    const number=startIndex+i+1
    const name=repeating?(state==='sent'||(pausedChip&&run.blocker?.closing)?'Closing review':run.closingPasses?.includes(number)?'Closing review reopened':number===1?'Start':'Work'):stages[i].title
    const title=['Pass '+number,name,pausedChip?'Paused for blocker':state,ms!==null?caption:null].filter(Boolean).join(' · ')
    return <li key={number} className={'pass-'+state} aria-current={state==='active'||pausedChip?'step':undefined} title={title} aria-label={title}>
     <div className="pass-bar">
      {(state==='start'||state==='recorded')&&<Check aria-hidden="true"/>}
      {state==='sent'&&<Send aria-hidden="true"/>}
      <span>Pass </span>{number}
     </div>
     <strong>{caption}</strong>
    </li>
   })}
  </ol>}
  {blocker&&<section className="blocker-panel" aria-label="Blocker troubleshooting" role="status">
   <span className="blocker-kicker">Blocker troubleshooting</span>
   <strong>{blocker.title}</strong>
   {blocker.attempts&&<span className="blocker-count">{blocker.attempts}</span>}
   <p>{blocker.detail}</p>
  </section>}
  {run.evidence&&Object.keys(run.evidence).length>0&&<details className="track-evidence">
   <summary>Pass evidence</summary>
   <ul>{Object.entries(run.evidence).sort(([a],[b])=>Number(a)-Number(b)).map(([pass,note])=>
    <li key={pass}><strong>Pass {pass}:</strong> {note.toLowerCase()==='none'?'No material change reported.':note}</li>
   )}</ul>
  </details>}

  {!compact&&<p className="track-note">{repeating?<>{startIndex>0?'Latest seven passes. ':''}{run.state==='final'?'The closing check can send work back if it finds a gap.':'Persistent continues until the model requests a closing review.'}</>:run.state==='complete'?'Times between recorded check-ins.':total===2?'Medium sends its final prompt at the first check-in. No timed interval.':'Timing starts at the first check-in and stops when the final prompt is sent.'}</p>}
 </div>
}

export function HistoryTimeline(props:Timing){
 return <Timeline {...props} compact/>
}
export default function Tracker({run,stats,offset,pausedAt}:{run?:ActivityRun;stats:UsageStats|null;offset:number;pausedAt:number|null}){
 if(!run&&!stats)return null
 return <section className="panel run-tracker" aria-label="Run tracker">
  {run?<Timeline key={run.id} run={run} offset={offset} pausedAt={pausedAt}/>:<p className="tracker-empty">Your first run will appear here at its first check-in.</p>}
  {stats&&<Usage stats={stats}/>}
 </section>
}

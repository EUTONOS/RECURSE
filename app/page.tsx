"use client"
import {useEffect,useRef,useState,type CSSProperties} from "react"
import References from "./references"
import Workspace from "./workspace"
import { FolderOpen, BookOpenCheck, Activity, BookOpen, Check, ChevronDown, ChevronRight, Clipboard, ClipboardCheck, Copy, ExternalLink, FileText, History, Home as HomeIcon, LockKeyhole, Menu, RefreshCw, ScanSearch, SearchCheck, ShieldCheck, Sparkles, X } from "lucide-react"
import {activityProgress,describeHandoff,diagnosticsCounts,finished,formatActivityTime,recoveryAvailable,type ActivityRun as Run} from "../lib/activity"
import {afterSelection,names,previewLane} from "../lib/review-profiles"
import {isLane,lanes,reviewStages} from "../lib/review-lanes"

const profiles=["Auto",...names]
const hues=["#5a4bdf","#068b89","#2171d0","#994ac7","#db6224"]
const pale=["#f0eeff","#e9f9f5","#edf5ff","#f8edff","#fff1e8"]
const labels=["2–5 passes","2 passes","3 passes","4 passes","5 passes"]
const depthUse=["Not sure? Let the agent choose.","Quick checks, small edits and simple questions.","Multi-step questions, plans and follow-up checks.","Difficult investigations or complex coding work.","Thorough review of complex, consequential work."]
const shortcuts=["Just your task","med or medium","high","xhigh, extra or extra high","pro"]
const navigation=[
 {page:"reviews",label:"Home",Icon:HomeIcon},
 {page:"setup",label:"Setup",Icon:BookOpen},
 {page:"test",label:"Test prompt",Icon:Clipboard},
 {page:"research",label:"Reference checker",Icon:BookOpenCheck},
 {page:"projects",label:"Project files",Icon:FolderOpen}
] as const
type Page=typeof navigation[number]['page']
function readPage(hash:string):Page{
 const page=hash.slice(1)
 return navigation.find(item=>item.page===page)?.page??'reviews'
}
const examples=[
  ["Planning","Review this release plan for an app update. We back up the database, install the new version, and restart the app. What could go wrong, and how should we recover?"],
  ["Research","Find the latest official guidance on hosting an MCP plugin in ChatGPT Sites. Trace any important limitations back to the source and link it."],
  ["Debugging","A job sometimes runs twice when a client retries a timed-out request. Explain the most likely causes, propose a fix and give me a regression test."],
  ["Build & save","Build a small single-file HTML stopwatch with laps and keyboard controls. Run the tests you can in the VM. Save the finished index.html to a new RECURSE project named Lap timer."],
  ["Verify sources","Use RECURSE to compare the latest releases of github:facebook/react and github:microsoft/TypeScript. Open the official release notes and check for changes that would affect an upgrade."],
  ["Quick check","Check this invoice. Three items at $19.95 and one at $11.25, plus 8% tax. Verify the total."],
  ["Writing","Rewrite this for a customer in under 35 words, retaining the deadline and the reason. “We urgently need to ask that you send the signed checklist by Friday so we can activate your account.”"]
]
const autoNotes=depthUse.slice(1)
const firstTest="Check this invoice. Three items at $19.95 and one at $11.25, plus 8% tax. Verify the total."
const firstTestPrompt="high "+firstTest
const stageIcons=[FileText,ScanSearch,SearchCheck,ClipboardCheck,ShieldCheck]
function art(i:number){
  const curves=[]
  for(let j=0;j<30;j++){
    const s=j/29, twist=s*Math.PI
    let d=""
    for(let a=0;a<=144;a++){
      const t=a/144*2*Math.PI
      let x=0,y=0
      if(i===0){
        const r=28+9*Math.cos(3*t+.7+twist*1.8)
        x=Math.cos(t)*r+9*Math.sin(2*t+twist)
        y=Math.sin(t)*r-7*Math.cos(2*t+twist)
      }else if(i===1){
        x=29*Math.cos(t)-14+28*s
        y=18*Math.sin(t)-16+32*s+8*Math.cos(t)
      }else if(i===2){
        const angle=-.7+s*2.6
        x=39*Math.cos(t)*Math.cos(angle)-21*Math.sin(t)*Math.sin(angle)
        y=39*Math.cos(t)*Math.sin(angle)+21*Math.sin(t)*Math.cos(angle)
      }else if(i===3){
        const r=31+9*Math.sin(4*t+twist*1.6)
        x=r*Math.cos(t)*(.84+.16*s)+4*Math.cos(3*t-twist)
        y=r*Math.sin(t)*(.84+.16*s)+4*Math.sin(3*t-twist)
      }else{
        const r=28+12*Math.sin(7*t+twist*1.25)
        x=r*Math.cos(t)+3*Math.sin(2*t+twist)
        y=r*Math.sin(t)+3*Math.cos(2*t+twist)
      }
      d+=(a?"L":"M")+x.toFixed(2)+" "+y.toFixed(2)
    }
    curves.push(d+"Z")
  }
  return curves
}
const shapes=profiles.map((_,i)=>art(i))
function Glyph({i}:{i:number}){
 return <svg aria-hidden="true" className="glyph" viewBox="-47 -47 94 94" fill="none" stroke="currentColor" strokeWidth={.64} strokeLinejoin="round">
 {shapes[i].map((d,j)=><path d={d} key={j} opacity={.52+.47*j/29}/>)}</svg>
}
function styleOf(i:number){return {'--tone':hues[i],'--pale':pale[i]} as CSSProperties}
function CopyButton({value,caption='Copy prompt',compact=false}:{value:string;caption?:string;compact?:boolean}){
 const [status,change]=useState(""), timer=useRef<ReturnType<typeof setTimeout>|null>(null)
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[])
 async function copy(){
  try{
    if(!navigator.clipboard)throw Error()
    await navigator.clipboard.writeText(value)
    change('Copied')
  }catch{
    const t=document.createElement('textarea');t.value=value
    const parent=document.querySelector("dialog[open]")||document.body
    parent.appendChild(t);t.select()
    let ok=false
    try{ok=document.execCommand("copy")}catch{}
    t.remove()
    if(ok)change('Copied')
    else{change('Copy manually');window.prompt('Select and copy',value)}
  }
  if(timer.current)clearTimeout(timer.current)
  timer.current=setTimeout(()=>change(""),2100)
 }
 return <button className={compact?'thin':'primary'} onClick={copy} disabled={!value.trim()} aria-live="polite">{status==='Copied'?<Check/>:<Copy/>}{status||caption}</button>
}
function duration(ms:number){
 if(!Number.isFinite(ms)||ms<0)return '—'
 const s=Math.round(ms/1000)
 return s<1?'<1s':s<60?s+'s':s<3600?Math.floor(s/60)+'m '+s%60+'s':Math.floor(s/3600)+'h '+Math.floor((s%3600)/60)+'m'
}
const eventNames={retry:'Duplicate call ignored',resume:'Resume requested',stale:'Old or mismatched ticket',missing:'Missing or malformed ticket',invalid:'Invalid action',conflict:'Conflicting retry',closed:'Closed run'}
function RunDiagnostics({run:r}:{run:Run}){
 const d=r.diagnostics,counts=diagnosticsCounts(r)
 const time=(t:number)=>Number.isFinite(t)&&Math.abs(t)<=8640000000000000?new Date(t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',second:'2-digit'}):'Time unavailable'
 const waiting=r.state==='pending'
 const elapsed=Math.max(0,(waiting?Date.now():r.updated)-(waiting?r.updated:r.started))
 return <section className="diagnostics" aria-label="Run diagnostics">
  <div className="diag-head"><strong>Diagnostics</strong><span>{d&&d.version!=='legacy'?'v'+d.version+' · '+(d.automatic?'Auto':'Explicit')+(d.unified?' · New start tool':''):'Earlier run'}</span></div>
  <p>{describeHandoff(r)} {r.state==='final'&&'Execution of the final pass is not verified.'}</p>
  <ol>{r.checkpoints.map((stamp,j)=><li key={j}>
   <time dateTime={Number.isFinite(stamp)&&Math.abs(stamp)<=8640000000000000?new Date(stamp).toISOString():undefined}>{time(stamp)}</time>
   <span>{j===0?'Start received':'Pass '+(j+1)+' checked in'}{r.state==='final'&&j===r.checkpoints.length-1?' · Final prompt issued':''}</span>
   <strong>{j===0?'': '+'+duration(stamp-r.checkpoints[j-1])}</strong>
  </li>)}</ol>
  <div className="diag-stats">
   <span>{waiting?'Waiting':'Start to last step'} <b>{duration(elapsed)}</b></span>
   {counts&&<><span>Retries <b>{counts.retries}</b></span><span>Resumes <b>{counts.resumes}</b></span><span>Rejected <b>{counts.rejected}</b></span></>}
  </div>
  {d?.last&&d.at!==undefined&&<p>Latest event · {eventNames[d.last]} · {time(d.at)}</p>}
  {(!d||d.version==='legacy')&&<small>Earlier check-ins are available. Retry and error tracking began with v1.5.</small>}
 </section>
}
function LogRow({row:r}:{row:Run}){
 const i=Math.max(0,profiles.indexOf(r.profile)),[open,toggle]=useState(false)
 const {total,instructed,status}=activityProgress(r)
 const date=formatActivityTime(r.started)
 const canResume=recoveryAvailable(r)
 return <div className="record" style={styleOf(i)}>
   <button className="row" onClick={()=>toggle(!open)} aria-expanded={open}>
    <span className="activity-glyph"><Glyph i={i}/></span>
    <span className="activity-info"><strong>{r.diagnostics?.automatic?'Auto · ':''}{r.profile}</strong><span className={'activity-status '+(finished(r)?'reached':r.state)}>{status}</span><span className="activity-meta">{date}{isLane(r.lane)?' · '+r.lane:''}</span></span>
    <span className="meter" aria-label={`${instructed} of ${total} passes; ${status}`}><span className="meter-bars">{Array.from({length:total},(_,j)=><b key={j} className={j<instructed?'done':''}/>)}</span><span>{instructed}/{total}</span></span>
    <ChevronRight className={open?'rotated':''}/>
   </button>
   {open&&<div className="detail"><div className="runid"><span>Run <code>{r.id}</code></span><CopyButton compact caption="Copy ID" value={r.id}/></div>
   <RunDiagnostics run={r}/>
   {canResume?<><p>In the original chat, select RECURSE with @ and paste the resume prompt. {r.state==='final'&&'It restores the final assignment; no final check-in is expected.'}</p><CopyButton compact caption="Copy resume prompt" value={'resume '+r.id}/></>:<p>{(r.state==='final'||r.state==='pending'||r.state==='expired')?'The 24-hour recovery window has expired or its timing is unavailable.':'This run cannot be resumed.'}</p>}</div>}
 </div>
}
function ActivityLog(){
 const [runs,setRuns]=useState<Run[]|null>(null),[err,setErr]=useState(''),[loading,busy]=useState(false)
 const [filter,filterBy]=useState('all')
 const lock=useRef(false)
 async function refresh(){
  if(lock.current)return
  lock.current=true;busy(true)
  try{
    const res=await fetch('/api/reviews',{cache:'no-store'})
    if(!res.ok)throw Error(res.status===401?'Sign in to see your review history.':'Could not load activity. Try refreshing.')
    const data=await res.json()
    if(!Array.isArray(data))throw Error()
    setRuns(data);setErr('')
  }catch(e){setErr((e as Error).message||'Could not load activity.')}
  finally{busy(false);lock.current=false}
 }
 useEffect(()=>{refresh();const timer=setInterval(()=>{if(!document.hidden)refresh()},15000);window.addEventListener('focus',refresh);return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh)}},[])
 const shown=(runs||[]).filter(r=>filter==='all'||(filter==='open'?!finished(r):finished(r)))
 return <section className="log panel" id="activity" aria-labelledby="activity-title">
  <div className="line">
   <h2 id="activity-title"><Activity/>Recent activity</h2>
   <div className="line tools">
    {!!runs?.length&&<label className="chooser"><select aria-label="Filter activity" value={filter} onChange={e=>{filterBy(e.target.value)}}><option value="all">All runs</option><option value="complete">Final prompt sent</option><option value="open">Incomplete</option></select><ChevronDown/></label>}
    <button className="icon" title="Refresh activity" aria-label="Refresh activity" onClick={refresh} disabled={loading}><RefreshCw className={loading?'spin':''}/></button>
   </div>
  </div>
  {err&&<p className="error" role="status">{err}</p>}
  {runs&&runs.length>0&&<div className="summary"><span>Last {runs.length} requests</span><span>{runs.filter(finished).length} reached final</span><span>{runs.reduce((n,r)=>n+r.checkpoints.length,0)} check-ins</span></div>}
  <p className="activity-note">A full bar means RECURSE sent the last prompt. Expand a run to check the selected depth or resume it.</p>
  {shown.length?<div className="records">{shown.map(r=><LogRow key={r.id} row={r}/>)}</div>:!err&&<div className="empty"><History/><strong>{!runs?'Loading activity…':filter==='all'?'No reviews yet':'No matching reviews'}</strong>{runs&&filter==='all'&&<span>Select RECURSE with @ in ChatGPT and send a task, then return here to see its progress.</span>}</div>}
 </section>
}
function CommandGuide(){
 return <details className="panel command-guide">
  <summary className="guide-toggle"><span><BookOpen aria-hidden="true"/>How to use RECURSE</span><ChevronDown className="guide-chevron" aria-hidden="true"/></summary>
  <div className="guide-content">
  <p className="guide-intro">Type <strong>@</strong> in ChatGPT and select <strong>RECURSE</strong> from the menu. Then type your task and hit send. Auto picks the depth. To choose a specific depth, type one of these words before your task. No separate setup instructions are needed once the plugin is connected.</p>
  <ol className="command-list" role="list">
   {profiles.map((name,i)=><li className="command-module" role="listitem" key={name} style={styleOf(i)}>
    <span className="command-index" aria-hidden="true">{i+1}.</span>
    <span className="command-glyph"><Glyph i={i}/></span>
    <div className="command-info"><strong>{name}</strong><code>{shortcuts[i]}</code><span className="command-use">{depthUse[i]}</span></div>
    <span className="pass-label">{labels[i]}</span>
   </li>)}
   <li className="command-resume" role="listitem"><span className="command-index" aria-hidden="true">6.</span><div><code>resume RUN_ID</code><span>Resume an interrupted review in its original chat within 24 hours. Find its resume prompt in Recent activity.</span></div></li>
  </ol>
  <p className="guide-example">After selecting the plugin, try <code>high Check my code for bugs.</code></p>
  <p className="guide-help">Select the plugin for each request. If your task starts with a mode word, put <code>auto</code> first. <a href="#setup">Try a quick test</a>.</p>
  </div>
 </details>
}
export default function Home(){
 const [view,setView]=useState<Page>("reviews")
 const [opened,openProjects]=useState(false)
 const [draft,setDraft]=useState(firstTest)
 const [opt,changeExample]=useState('5')
 const [mode,select]=useState(2)
 const [menuOpen,setMenuOpen]=useState(false)
 const menuArea=useRef<HTMLDivElement>(null)
 const menuButton=useRef<HTMLButtonElement>(null)
 const recovery=/^\s*resume\s+([a-f0-9]{32})\s*$/i.exec(draft)
 const resume=!!recovery
 const picked=mode
 const {command,prompt}=afterSelection(resume?-2:picked,recovery?.[1]??draft)
 const suggestedLane=previewLane(draft)
 const [previewLaneChoice,setPreviewLaneChoice]=useState<import('../lib/review-lanes').Lane|'auto'>('auto')
 const lane=previewLaneChoice==='auto'?suggestedLane:previewLaneChoice
 function chooseMode(value:number){
   if(resume)setDraft("")
   select(value)
 }
 useEffect(()=>{
  function navigate(){
   const page=readPage(location.hash)
   if(page==='projects')openProjects(true)
   setView(page)
   setMenuOpen(false)
  }
  function hashChanged(){navigate();if(location.hash==='#activity'){requestAnimationFrame(()=>document.getElementById('activity')?.scrollIntoView({block:'start'}))}else{window.scrollTo({top:0,behavior:'instant'})}}
  navigate()
  window.addEventListener('hashchange',hashChanged)
  return ()=>window.removeEventListener('hashchange',hashChanged)
 },[])
 useEffect(()=>{if(view==='reviews'&&location.hash==='#activity')document.getElementById('activity')?.scrollIntoView({block:'start'})},[view])
 useEffect(()=>{
  if(!menuOpen)return
  function outside(event:PointerEvent){if(event.target instanceof Node&&!menuArea.current?.contains(event.target))setMenuOpen(false)}
  function escape(event:KeyboardEvent){if(event.key==='Escape'){setMenuOpen(false);menuButton.current?.focus()}}
  document.addEventListener('pointerdown',outside)
  document.addEventListener('keydown',escape)
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
 },[menuOpen])
 function editDraft(value:string){
  setDraft(value)
  changeExample('custom')
 }
 return <>
 <header><div className="wrap line header-content">
  <a className="brand" href="#reviews" aria-label="EUTONOS RECURSE home" onClick={()=>setMenuOpen(false)}><img alt="" src="/eutonos-logo-medium.png" width="35" height="35"/>EUTONOS <span>RECURSE</span></a>
  <div ref={menuArea} className="navigation">
   <button ref={menuButton} className="menu-toggle" aria-label={menuOpen?'Close navigation':'Open navigation'} aria-expanded={menuOpen} aria-controls="site-navigation" onClick={()=>setMenuOpen(open=>!open)}>{menuOpen?<X/>:<Menu/>}</button>
   <nav id="site-navigation" className="nav-popover" aria-label="RECURSE pages" hidden={!menuOpen}>
    {navigation.map(({page,label,Icon})=><a key={page} href={'#'+page} aria-current={view===page?'page':undefined} onClick={()=>{setMenuOpen(false);menuButton.current?.focus()}}><Icon/>{label}</a>)}
   </nav>
  </div>
 </div></header>
 <main className="wrap">
  {view==='reviews'&&<div className="home-view"><CommandGuide/><ActivityLog/>
   <footer><LockKeyhole/>Up to 10 runs updated in the past 30 days; older records are cleaned up when a new run starts. Activity records progress and timing, never prompt or draft text.</footer>
  </div>}
  <div hidden={view!=='test'}>
  <div className="heading"><h1>Try a RECURSE prompt</h1><p>Choose a depth and copy the prompt. In ChatGPT, type @, pick RECURSE and paste the prompt after it.</p></div>
  <div className="profiles" role="group" aria-label="Review depth">{profiles.map((p,i)=><button key={p} className={'profile '+(!resume&&picked===i?'selected':'')} style={styleOf(i)} aria-pressed={!resume&&picked===i} onClick={()=>chooseMode(i)}>
   <span className="pname">{p}</span><span className="radio">{!resume&&i===picked&&<Check/>}</span>
   <Glyph i={i}/><span className="description">{labels[i]}</span></button>)}</div>
  <div className="columns">
   <section className="panel bench">
    <div className="line"><h2><Clipboard/>Test prompt</h2><label className="chooser">
    <select aria-label="Example prompt" value={opt} onChange={e=>{const v=e.target.value;changeExample(v);setDraft(v==='custom'?'':examples[+v][1])}}>
     {examples.map(([name],n)=><option key={name} value={n}>{name}</option>)}<option value="custom">Custom</option>
    </select><ChevronDown/></label></div>
    <div className="editor">
     <div className="prefix" style={styleOf(picked)}><code>{command||'Auto'}</code><span>{command?'Included when you copy':'Copies just your task'}</span></div>
     <textarea aria-label="Prompt text" placeholder="Enter a task to review…" value={draft} onChange={e=>editDraft(e.target.value)}/>
    </div>
    {resume&&<p className="hint">{prompt?'Resume this run in its original chat.':'Enter the 32-character run ID after resume.'}</p>}
    <div className="actions"><CopyButton value={prompt}/><a className="secondary" target="_blank" rel="noreferrer" href="https://chatgpt.com/">Open ChatGPT<ExternalLink/></a></div>
    <p className="hint">Select the plugin from the @ menu before pasting. <a className="link" href="#setup">Set up the plugin</a></p>
   </section>
   <section className="panel sequence" style={styleOf(picked)}>
    <div className="line"><h2>{picked?<ScanSearch/>:<Sparkles/>}{resume?'Resume a run':picked?'Pass sequence':'How Auto chooses'}</h2>{!resume&&picked>0&&<span className="tag">{profiles[picked]}</span>}</div>
    <p className="note">{resume?'Resume restores the next assignment for this run in its original chat.':<>This is an illustration only. Changing the preview does not modify the copied prompt. The agent selects the actual workflow based on your task.</>}</p>
    {!resume&&<label className="lane-preview"><span>Example workflow</span><select aria-label="Workflow preview" value={previewLaneChoice} onChange={e=>{const value=e.target.value;if(value==='auto'||isLane(value))setPreviewLaneChoice(value)}}><option value="auto">Auto · {suggestedLane}</option>{lanes.map(l=><option key={l} value={l}>{l[0].toUpperCase()+l.slice(1)}</option>)}</select></label>}
    {resume?null:picked>0?<div className="steps">{reviewStages(lane,picked+1).map((stage,i)=>{const Icon=stageIcons[i];return <div key={i} className="step"><div className="node"><Icon/></div><div><strong>{stage.title}</strong><span>{stage.detail}</span></div></div>})}</div>:
    <><div className="choices">{names.map((n,i)=><button key={n} onClick={()=>chooseMode(i+1)} style={styleOf(i+1)}><span><i/>{n}</span><small>{autoNotes[i]}</small></button>)}</div><p className="note">Auto chooses a depth for this message only.</p></>}
   </section>
  </div>
  </div>
  <div hidden={view!=='research'}><References/></div>
  {opened&&<div hidden={view!=='projects'}><Workspace/></div>}
  <div hidden={view!=='setup'} className="setup-view">
   <div className="heading"><h1>Test RECURSE in Instant</h1><p>This test uses the plugin picker alone. No custom instruction is required.</p></div>
   <section className="panel inside">
   <h3>1. Select the plugin</h3>
   <p>Open a new ChatGPT chat and choose Instant. Type <b>@</b> and tap <b>RECURSE</b> in the menu. Look for the selected plugin in the message box.</p>
   <p className="setup-help">Missing from the picker? Check that your private plugin is installed and connected in <a href="https://chatgpt.com/plugins" target="_blank" rel="noreferrer">ChatGPT Plugins</a>.</p>
   <h3>2. Paste this message and send</h3>
   <div className="setup-example"><code>{firstTestPrompt}</code><CopyButton compact caption="Copy test message" value={firstTestPrompt}/></div>
   <h3>3. Check the result</h3>
   <p>Look for <strong>$76.79</strong> in the answer. Refresh <a href="#activity">Recent activity</a> and match the time to a new <strong>High 3/3</strong> run. Expand it to check for <strong>Explicit · New start tool</strong>. Full bars mean the final prompt was sent.</p>
   <h3>Try Auto</h3><p>In a fresh Instant chat, select the plugin again and send just the question. Look for a new row marked <b>Auto</b>. The agent chooses between two and five passes.</p>
   <div className="setup-example"><code>{firstTest}</code><CopyButton compact caption="Copy Auto test" value={firstTest}/></div>
   <p>For a fixed depth, start with <code>med</code>, <code>high</code>, <code>xhigh</code> or <code>pro</code>. For Auto, omit the depth.</p>
   <h3>Optional tools</h3>
   <p><a href="#research"><b>Reference checker</b></a> checks public DOI, PubMed or GitHub identifiers against their registries. It is not a full web search; open original sources to verify claims.</p>
   <p><a href="#projects"><b>Project files</b></a> keeps text files across chats. Ask explicitly to save a file, or edit it here. Download a ZIP to hand off for publishing in a chat with Sites access.</p>
   <p>Review calls send only the depth choice and workflow, then progress identifiers. Reference checks and project files travel separately.</p>
   <p className="note">Reviews depend on ChatGPT calling the tools. A final prompt sent confirms issuance, not execution or internal reasoning. Within 24 hours, find the matching run in its original chat, then copy its resume prompt from Activity. A final run restores the final assignment. No new Site or plugin is needed for each chat.</p>
   <p className="setup-help">Building your own copy? See the <a href="https://github.com/EUTONOS/RECURSE" target="_blank" rel="noreferrer">RECURSE source and setup guide on GitHub</a>. Create a new private Site, rather than connecting to another person’s copy.</p>
   </section>
  </div>
 </main>
 </>
}

"use client"
import {useRef,useState} from "react"
import {BookOpenCheck, ClipboardList, ExternalLink, Fingerprint, RefreshCw} from "lucide-react"
import type {researchCall} from "../lib/research"

type Report=Awaited<ReturnType<typeof researchCall>>
const example="github:facebook/react\nhttps://github.com/facebook/react\ngithub:microsoft/TypeScript"
const messages:Record<string,string>={
 found:"Record found",not_found:"No record found",unavailable:"Provider unavailable",rate_limited:"Rate limited",timeout:"Timed out",
 too_large:"Record too large",invalid_response:"Unrecognized record",redirect_blocked:"Redirect blocked"
}
export default function References(){
 const [text,setText]=useState(''),[report,setReport]=useState<Report|null>(null)
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const pending=useRef(false)
 const refs=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 function change(s:string){setText(s);setError('');setReport(null)}
 async function check(){
   if(!refs.length||refs.length>6||pending.current)return
   pending.current=true;setBusy(true);setError('');setReport(null)
   try{
     const response=await fetch('/api/references',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({references:refs}),cache:'no-store'})
     const result=await response.json() as Report & {error?:string}
     if(!response.ok||!Array.isArray(result?.results))setError(result?.error||'Could not check those references.')
     else setReport(result)
   }catch{setError('Could not reach the reference checker. Try again.')}
   finally{pending.current=false;setBusy(false)}
 }
 return <>
  <div className="heading"><h1>Reference checks</h1><p>Compare publication dates, spot duplicate citations and check the latest release of a public repository.</p></div>
  <div className="ref-grid">
   <section className="panel ref-entry">
    <div className="line"><h2><ClipboardList/>References</h2><button className="link" disabled={busy} onClick={()=>change(example)}>Use example</button></div>
    <label htmlFor="sources">Enter up to six public references, one per line.</label>
    <textarea id="sources" value={text} spellCheck={false} maxLength={3200} disabled={busy} placeholder={"10.…/…\nPMID:…\ngithub:owner/repository"} onChange={e=>change(e.target.value)}/>
    <div className="line"><button className="primary" onClick={check} disabled={busy||!refs.length||refs.length>6}>{busy?<RefreshCw className="spin"/>:<BookOpenCheck/>}{busy?'Checking…':'Check references'}</button><span className={refs.length>6?'error':''}>{refs.length} / 6</span></div>
    <div role="status">{error&&<p className="error">{error}</p>}</div>
    <div className="ref-help">
     <h3>Supported sources</h3>
     <p>Crossref for DOIs, PubMed for PMIDs and GitHub for repository releases. Direct links to the matching records also work.</p>
     <p>Only public identifiers go to these services. RECURSE keeps no lookup history. Open each source to see whether it supports the claim.</p>
    </div>
   </section>
   <section className="panel ref-output" aria-live="polite" aria-busy={busy}>
    <div className="line"><h2><Fingerprint/>Comparison</h2>{report&&<time dateTime={report.checked_at}>{new Date(report.checked_at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}</time>}</div>
    {!report?<div className="empty"><BookOpenCheck/><strong>{busy?'Looking up records…':'No references checked yet'}</strong><span>{busy?'Checking the original registries.':'Matching identifiers and shared DOIs will appear here.'}</span></div>:
     <>
      {report.duplicates.length>0&&<p className="ref-warning">{report.duplicates.length} duplicate {report.duplicates.length===1?'reference':'references'}. Count each original source once.</p>}
      <ol>{report.results.map((record,i)=>{
       const dup=report.duplicates.find(d=>d.duplicate===i+1)
       return <li key={i}>
        <span>{i+1} · {record.provider} · {messages[record.status]||record.status}</span>
        <a href={record.url} target="_blank" rel="noreferrer">{record.title||record.id}<ExternalLink/></a>
        {record.title&&<p>{record.id}</p>}
        <p>{[record.source,record.tag,record.published&&'Published '+record.published,record.online&&'Online '+record.online].filter(Boolean).join(' · ')}</p>
        {record.doi&&record.doi!==record.id&&<p>DOI {record.doi}</p>}
        {dup&&<strong>Matches #{dup.first} · {dup.reason==='shared_doi'?'Shared DOI':'Same identifier'}</strong>}
        {record.notices?.map((notice,j)=><p key={j}>{notice}</p>)}
       </li>
      })}</ol>
      <p>Missing records or notices are inconclusive. Open the original for context.</p>
      {report.results.some(record=>record.provider==='PubMed')&&<p><a className="link" href="https://www.ncbi.nlm.nih.gov/home/about/policies/" rel="noreferrer" target="_blank">NCBI disclaimer and copyright notice</a></p>}
     </>}
   </section>
  </div>
 </>
}

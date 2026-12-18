"use client"
import {useState} from "react"

const sample=JSON.stringify({
 states:["start","editing","saved","closed","corrupt"],
 start:"start",
 transitions:[
  {from:"start",to:"editing",event:"open"},
  {from:"editing",to:"saved",event:"save"},
  {from:"saved",to:"closed",event:"close"},
  {from:"closed",to:"editing",event:"resume"}
 ],
 unsafe:["corrupt"],required:["saved","editing"]
},null,2)

export default function ToolsPage(){
 const [mode,setMode]=useState<"flow"|"diff">("flow")
 const [flow,setFlow]=useState(sample)
 const [before,setBefore]=useState("Tour step 3: Continue unlocked too soon")
 const [after,setAfter]=useState("Tour step 3: Continue unlocks after action")
 const [result,setResult]=useState("")
 const [status,setStatus]=useState("")
 const [busy,setBusy]=useState(false)
 async function run(){
  setBusy(true);setStatus("Running deterministic check…")
  try{
   const request=mode==="flow"?{name:"lab_analyze_flow",arguments:JSON.parse(flow)}:{name:"lab_compare_text",arguments:{before,after}}
   const response=await fetch("/api/tools",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request),cache:"no-store"})
   const body=await response.json()
   if(!response.ok)throw Error(body && typeof body==="object" && "error" in body && typeof body.error==="string" ? body.error : "Unable to run tool")
   setResult(JSON.stringify(body,null,2));setStatus("Finished. These results describe only the supplied inputs.")
  }catch(e){setResult("");setStatus(e instanceof Error?e.message:"Unable to run tool")}
  finally{setBusy(false)}
 }
 const bg="#111b29",text="#e4ecf5",muted="#a8b9ca",border="#32485a"
 const input={width:"100%",background:"#19283b",color:text,border:"1px solid "+border,borderRadius:10,padding:12,font:"13px ui-monospace,monospace",lineHeight:1.55} as const
 const button={background:"#116b85",border:0,color:"#fff",borderRadius:10,padding:"12px 17px",cursor:"pointer"} as const
 return <main style={{minHeight:"100vh",background:bg,color:text,padding:"clamp(16px,4vw,40px)",fontFamily:"system-ui"}}>
   <div style={{maxWidth:940,margin:"auto"}}>
    <a href="/" style={{color:"#80e2f0",textDecoration:"none"}}>← RECURSE Home</a>
    <h1 style={{fontSize:32,marginBottom:3}}>Tools Lab</h1>
    <p style={{color:muted,marginTop:5}}>Actual deterministic experiments — not simulated AI model tests. No code execution or external services.</p>
    <div style={{display:"flex",gap:8,margin:"25px 0 16px",flexWrap:"wrap"}}>
      <button style={{...button,background:mode==="flow"?"#116b85":"#30445a"}} onClick={()=>{setMode("flow");setResult("");setStatus("")}}>Workflow Analyzer</button>
      <button style={{...button,background:mode==="diff"?"#116b85":"#30445a"}} onClick={()=>{setMode("diff");setResult("");setStatus("")}}>Artifact Comparison</button>
    </div>
    {mode==="flow"?<section>
       <h2 style={{fontSize:19}}>Find missing states and unsafe paths</h2>
       <p style={{color:muted}}>Enter a finite state graph with named events. The tool checks reachability, dead ends, ambiguous transitions, and shortest traces to declared unsafe states. It does not execute your application.</p>
       <textarea aria-label="Workflow JSON" rows={17} style={input} value={flow} onChange={e=>setFlow(e.target.value)}/>
      </section>
      :<section>
       <h2 style={{fontSize:19}}>Compare two revisions</h2>
       <p style={{color:muted}}>Exact line-level changes for code, writing, or specifications. Both texts remain in this private request.</p>
       <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))",gap:12}}>
        <div><label htmlFor="before">Before</label><textarea id="before" rows={12} style={input} value={before} onChange={e=>setBefore(e.target.value)}/></div>
        <div><label htmlFor="after">After</label><textarea id="after" rows={12} style={input} value={after} onChange={e=>setAfter(e.target.value)}/></div>
       </div></section>}
     <button disabled={busy} onClick={run} style={{...button,marginTop:14,opacity:busy ? 0.6 : 1}}>Run check</button>
     <span style={{color:muted,marginLeft:12}} aria-live="polite">{status}</span>
     {result&&<pre style={{...input,whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:580,overflow:"auto",marginTop:18}}>{result}</pre>}
     <section style={{marginTop:26,borderTop:"1px solid "+border,paddingTop:16}}>
      <h2 style={{fontSize:19}}>Collaborate inside ChatGPT</h2>
      <p style={{color:muted}}>Ask RECURSE to create or use a private workspace and call <code>studio_open</code>. You can select an option, write feedback, and press Done &amp; submit. The changes save to the workspace at <code>tools/studio.json</code> before the app asks ChatGPT to continue. Client support must be tested; a tool call never suspends the current model turn.</p>
     </section>
    </div>
   </main>
}

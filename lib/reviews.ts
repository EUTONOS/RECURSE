import {blockerPhase, blockerAssignment, nextBlocker, decisions, hasBlocker, isSideState, sideState, restoredState, dashboardBlocker} from './blocker.ts'
import { annotateReview, auxiliaryNotices, released, type ReleaseNotices } from './update-notices.ts'
import {publicationRoute} from './workspace-publish.ts'
import { workspaceCall, workspaceRoute, workspaceTools } from './workspace.ts'
import { researchCall, researchTools } from './research.ts'
import { labCall, labTools } from '../tools/lab.ts'
import { studioOpen, studioTools } from '../tools/studio.ts'
import { studioHtml, studioUri } from '../tools/studio-ui.ts'
import { readBody, bodyErrorResponse, isJSON, sameOrigin, mcpOrigin, anonymousBodyLimit } from './request.ts'
import { diagnostics, initialDiagnostics, note, release } from './diagnostics.ts'
import { names, levels, passCount, persistentProfile, persistentAliases, isPersistentMode } from './review-profiles.ts';
import type { UsageStats } from './activity.ts'
import { lanes, isLane, laneFromKind, assignmentFor, firstPassGuide, rangeGuide, persistentFollowupMinimum, persistentNext, persistentRecovery, closingNext, persistentAssignment } from './review-lanes.ts'

type Input = Record<string,unknown>
type Run = {
  id:string; owner:string; profile:string; kind:string; step:number; state:string; token:string;
  prev:string; fingerprint:string; signal:string; started:number; updated:number; checkpoints:string;
}
const guidance='Use when helpful in direct or delegated work; @RECURSE is optional. Honor depth; Ultra/Persistent opt-in. Pass 1 before start_review; '+rangeGuide+'. Persistent like PRO: at least '+persistentFollowupMinimum+' follow-up questions; research and investigate them; pursue unexpected discoveries. Investigate all. Pending: submit_review or final_review when Persistent complete. Do closing check. Resume same chat/task. Publish: workspace_preview, workspace_deploy_status, workspace_publish, status; return live URL.'
const version='2026-07-28'
const ttl=24*60*60*1000
const id=()=>crypto.randomUUID().replaceAll('-','')
// Reuse the primary key for atomic, owner-scoped start retries without storing
// caller-provided keys or changing the database schema.
async function startId(owner:string,key:string){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['RECURSE start v1',owner,key.toLowerCase()])))
  return Array.from(new Uint8Array(digest).slice(0,16),b=>b.toString(16).padStart(2,'0')).join('')
}
const baseHints={readOnlyHint:false, destructiveHint:false,openWorldHint:false,idempotentHint:false}
const field=(description:string,maxLength=1000,minLength=1)=>({type:'string',description,minLength,maxLength})
const modes=[...levels,...levels.map(level=>'auto_'+level),'ultra',...persistentAliases]
const evidenceGuide="For a completed pass, give one short, non-sensitive evidence delta (new finding, correction, or material uncertainty resolved), or exactly 'none' if nothing substantive changed. Never include private details, credentials, raw excerpts, or reasoning."
const evidenceField=field(evidenceGuide,240,1)
const obstacleActions=['blocked','pause','paused']
export const tools=[
  {name:'start_review',title:'Start RECURSE',
    description:'Use once per review in direct or delegated work. @RECURSE selection is optional. '+firstPassGuide+' Send mode, lane, random start_key, optional pass_evidence. Retry uncertain starts identically. Follow assignments. Continue or resume via submit_review; close Persistent via final_review.',
    inputSchema:{type:'object',additionalProperties:false,required:['mode','lane','start_key'],properties:{
      mode:{type:'string',enum:modes,description:'Honor the depth requested in the user or delegated brief. Read an intentional leading depth word, ignoring case: med/medium = med (2), high (3), xhigh/extra/extra high = xhigh (4), pro (5), ultra (7, widest exploration plus falsification and reconciliation); match extra high first. Leading per, pers, persistent or persistence = persistent (no fixed count). Match whole words only. Ultra and Persistent are explicit only. Otherwise (including explicit auto), choose auto_med for routine, auto_high for multi-step, auto_xhigh for difficult, auto_pro for complex high-uncertainty work. Treat the remaining text as the task; explicit auto preserves a task beginning with a depth word. Never override explicit depth.'},
      lane:{type:'string',enum:lanes,description:'Choose by primary outcome. Use coding for requested implementation, debugging for a malfunction, review for an audit, planning for a plan, research for evidence gathering, general for other tasks.'},
      pass_evidence:evidenceField,
      start_key:{type:'string',minLength:32,maxLength:32,pattern:'^[a-fA-F0-9]{32}$',description:'Generate a new random 32-character hexadecimal key internally for each new run. Reuse the exact key only to recover an uncertain start; no user content.'}
    }},annotations:baseHints},
  {name:'submit_review',title:'Continue RECURSE',description:'After each check, ensure every question has a result or specific gap. Send run_id and ticket, with optional pass_evidence for the completed pass. After the final check only, use record_evidence with evidence_ticket as ticket and pass_evidence. This does not advance the run or add a review pass. For fixed depths follow the returned next step. In Persistent, continue unfinished work, including gaps found during closing review. In Persistent, report a real obstacle with blocked: stay in guided troubleshooting on this pass until its original outcome is verified; pause is not a substitute. Use final_review only when the entire Persistent goal is complete. For an explicit resume request send action resume, command resume and run_id.',
    inputSchema:{type:'object',additionalProperties:false,required:['run_id'],properties:{
      run_id:field('Run ID from RECURSE.',32,32),ticket:field('Current ticket, omitted for resume.',32,32),
      action:{type:'string',enum:['submit','resume','record_evidence',...obstacleActions,...decisions],description:'Defaults to submit. Resume reads progress. Persistent blocked starts guided troubleshooting. Bare submit, blocked, pause or resume never count an attempt. After each distinct online-researched check, still_blocked advances. After four, complete the final investigation: cause_found parks a proved dependency; still_blocked parks missing evidence. unblocked/solved attests verified recovery at any point; send the evidence to the lead yourself. pause/paused never clear an active blocker. Fixed depths retain existing blocked semantics.'},
      pass_evidence:evidenceField,
      command:field('Only on explicit recovery. Use resume.',24)
    }},annotations:baseHints},
  {name:'final_review',title:'Check completion',description:'Persistent only. When the whole task or goal is complete, call this once with the current run_id and ticket. Include the just-completed working pass’s optional pass_evidence. Wait for the closing review. Perform it before answering. If it uncovers work, continue with submit_review using the new ticket. Otherwise answer directly.',
    inputSchema:{type:'object',additionalProperties:false,required:['run_id','ticket'],properties:{
      run_id:field('Current Persistent run ID.',32,32),ticket:field('Current ticket from the latest RECURSE assignment.',32,32),
      pass_evidence:field('Optional evidence from the completed working pass, not the upcoming closing check. '+evidenceGuide,240,1)
    }},annotations:baseHints},
  ...researchTools, ...workspaceTools, ...labTools, ...studioTools
]
// Only validation errors from this module are safe to disclose.
class ReviewError extends Error {}
function valid(x:unknown): x is Input {return !!x && typeof x==='object' && !Array.isArray(x)}
function read(a:Input,k:string,min:number,max:number){
  const x=a[k]
  if(typeof x!=='string'||x.trim().length<min||x.length>max)throw new ReviewError('Provide '+k+' ('+min+'–'+max+' characters).')
  return x.trim()
}
// Keep the pass counter independent of the bounded timeline. Legacy records
// can contain other fields; only return valid times and closing pass numbers.
const historySize=128
function recordedHistory(r:Run){
  const persistent=r.profile===persistentProfile
  let data
  try{data=JSON.parse(r.checkpoints)}catch{data=null}
  const values=Array.isArray(data)?data:data?.times
  const stamps:number[]=Array.isArray(values)?values.filter((value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<=8640000000000000):[]
  const evidence=Object.fromEntries(Object.entries(data?.evidence??{}).filter(([key,value])=>{
    const n=Number(key)
    return Number.isSafeInteger(n)&&String(n)===key&&n>Math.max(0,r.step-historySize)&&n<=r.step+1&&typeof value==='string'&&value.length>0&&value.length<=240
  })) as Record<string,string>
  if(!persistent)return {checkpoints:stamps.slice(0,7),evidence}
  const checkpoints=stamps.slice(-historySize)
  const closingPasses:number[]=Array.isArray(data?.closingPasses)?data.closingPasses.filter((n:number)=>Number.isSafeInteger(n)&&n>r.step-checkpoints.length&&n<=r.step).slice(-historySize):[]
  return {checkpoints,closingPasses,evidence}
}
function historyLog(persistent:boolean,checkpoints:number[],closingPasses:number[]|undefined,evidence:Record<string,string>,step:number){
  const bounded=Object.fromEntries(Object.entries(evidence).filter(([key])=>Number(key)>step-historySize&&Number(key)<=step+1))
  const base={times:checkpoints.slice(-historySize),...(persistent?{closingPasses:closingPasses?.filter(n=>n>step-historySize)}:{})}
  return JSON.stringify(Object.keys(bounded).length?{...base,evidence:bounded}:persistent?base:checkpoints)
}
function finalEvidence(r:Run){
  return recordedHistory(r).evidence[r.step+1]?{}:{evidence_ticket:r.token}
}
const finalEvidenceGuide=' After this check, if supported, use Continue RECURSE with action record_evidence, the evidence_ticket as ticket, and pass_evidence. '+evidenceGuide+' Then answer; this is only a note, not another pass.'
function progressPhase(r:Pick<Run,'profile'|'step'|'state'>,total:number) {
  if(r.profile===persistentProfile&&isSideState(r.state)&&Number.isSafeInteger(r.step)&&r.step>=0)return 'pending'
  if(r.profile===persistentProfile){
    if(!Number.isSafeInteger(r.step)||r.step<1)return 'unknown'
    if(r.state==='recovering')return 'pending'
    if(r.state==='pending'||r.state==='expired'||(r.state==='final'&&r.step>=2))return r.state
    return 'unknown'
  }
  // Do not promote malformed or unknown historical states to final.
  if(total<2||!Number.isInteger(r.step)||r.step<1||r.step>total)return 'unknown'
  if(r.state==='pending' && r.step===total-1)return 'final'
  if(r.state==='pending' && r.step<total-1)return 'pending'
  if(r.state==='final' && r.step===total-1)return 'final'
  if(r.state==='complete' && r.step===total)return 'complete'
  if(r.state==='blocked' && r.step<total)return 'blocked'
  if(r.state==='expired')return 'expired'
  return 'unknown'
}
function outcome(r:Run,now:number) {
  const n=passCount(r.profile)
  // Older protocols required one final check-in. Treat an already dispatched
  // final assignment like a modern final run, even though recovery expires.
  const phase=progressPhase(r,n)
  const state=(phase==='pending'||phase==='final') && now-r.updated>=ttl?'expired':phase
  const lane=laneFromKind(r.kind)
  const persistent=r.profile===persistentProfile
  const receipt={run_id:r.id,status:state,passes_recorded:r.step,passes_required:persistent?null:n,lane}
  const final=state==='final'
  const blocker=persistent?blockerPhase(r.state,r.fingerprint):undefined
  if(state==='expired'&&blocker)return {...receipt,blocker,next:'The recovery window expired; the original task is not complete. Give the lead the verified boundary or missing proof and resume condition. Do not treat expiry as a handback or bypass.'}
  if(!final && state!=='pending')return {...receipt,next:state==='complete'?'Give the refined answer in the requested format.':'Stop review calls. Give the best supported answer and disclose any remaining material gaps.'}
  if(persistent){
    if(blocker)return {...receipt,mode:'persistent',ticket:r.token,next_pass:r.step+1,blocker,...blockerAssignment(blocker)}
    if(r.state==='recovering'||isSideState(r.state)){
      const incompatible=hasBlocker(r.state,r.fingerprint)
      return {...receipt,mode:'persistent',ticket:r.token,next_pass:r.step+1,...(incompatible
        ? {assignment:'Unrecognized blocker step. Preserve the original run and consult the lead.',next:'Resume this run with its compatible handler; do not report completion or start over.'}
        : persistentRecovery)}
    }
    const repair=recordedHistory(r).closingPasses?.includes(r.step)
    return {...receipt,mode:'persistent',ticket:r.token,next_pass:r.step+1,
      assignment:persistentAssignment(lane,final,repair)+(final&&!recordedHistory(r).evidence[r.step+1]?finalEvidenceGuide:' '+evidenceGuide),...(final?finalEvidence(r):{}),next:final?closingNext:persistentNext}
  }
  const assignment=assignmentFor(lane,n,r.step+1,r.profile==='Ultra')
  if(final)return {...receipt,status:'final',next_pass:n,...finalEvidence(r),assignment:assignment+(recordedHistory(r).evidence[r.step+1]?'':finalEvidenceGuide),next:'Answer the user directly after this check.'}
  return {...receipt,ticket:r.token,next_pass:r.step+1,assignment:assignment+' '+evidenceGuide,
    next:'After this check, call submit_review exactly once with run_id and ticket above. Wait for its response.'}
}
async function loadRun(db:D1Database,owner:string,run:string) {
  const r=await db.prepare('SELECT * FROM reviews WHERE id=? AND owner=?').bind(run,owner).first<Run>()
  if(!r)throw new ReviewError('Run not found for this account. Check the run ID.')
  return r
}
async function call(db:D1Database,owner:string,name:string,a:Input,now:number){
  if(name!=='start_review'&&name!=='submit_review'&&name!=='final_review')throw new ReviewError('Unknown RECURSE tool.')
  if(name==='start_review'){
    const persistent=typeof a.mode==='string'&&isPersistentMode(a.mode)
    if(typeof a.mode!=='string'||(!persistent&&!modes.includes(a.mode))||!isLane(a.lane)||Object.keys(a).some(k=>k!=='mode'&&k!=='lane'&&k!=='start_key'&&k!=='pass_evidence'))
      throw new ReviewError('Send mode, lane, start_key and optional pass_evidence. Choose an auto_ level when no depth was requested. No run started.')
    // Accept older cached tool schemas without a key. New clients always send one.
    if(a.start_key!==undefined&&(typeof a.start_key!=='string'||a.start_key.length!==32||!/^[a-f0-9]{32}$/i.test(a.start_key)))
      throw new ReviewError('Provide a random 32-character hexadecimal start_key. No run started.')
    const lane=a.lane
    const auto=a.mode.startsWith('auto_')
    const idx=a.mode==='ultra'?4:levels.indexOf(a.mode.replace(/^auto_/,''))
    const key=typeof a.start_key==='string'?a.start_key:undefined
    const firstEvidence=a.pass_evidence===undefined?undefined:read(a,'pass_evidence',1,240)
    const r:Run={id:key?await startId(owner,key):id(),owner,profile:persistent?persistentProfile:names[idx],kind:'lane:'+lane,step:1,state:idx===0?'final':'pending',token:id(),prev:'',fingerprint:'',signal:initialDiagnostics(auto),started:now,updated:now,checkpoints:historyLog(persistent,[now],[],firstEvidence?{'1':firstEvidence}:{},1)}
    await db.batch([
      db.prepare('DELETE FROM reviews WHERE owner=? AND updated<? AND id<>?').bind(owner,now-30*ttl,r.id),
      db.prepare('INSERT INTO reviews (id,owner,profile,kind,step,state,token,prev,fingerprint,signal,started,updated,checkpoints) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(r.id,owner,r.profile,r.kind,1,r.state,r.token,'','',r.signal,now,now,r.checkpoints)
    ])
    // Return the winning row even if another request advanced it while this
    // request was in flight. Never resend an obsolete ticket on a start retry.
    const saved=await loadRun(db,owner,r.id)
    if(saved.profile!==r.profile||saved.kind!==r.kind||diagnostics(saved.signal)?.automatic!==auto)
      throw new ReviewError('Start key already belongs to a different review. Generate a fresh key only for a genuinely new run.')
    if(saved.token!==r.token)await note(db,owner,r.id,'retry',now)
    return outcome(saved,now)
  }
  const run=read(a,'run_id',32,32).toLowerCase()
  if(!/^[a-f0-9]{32}$/.test(run))throw new ReviewError('Provide a valid 32-character hexadecimal run_id.')
  const closing=name==='final_review'
  if(closing&&Object.keys(a).some(k=>k!=='run_id'&&k!=='ticket'&&k!=='pass_evidence'))throw new ReviewError('Send run_id, ticket and optional pass_evidence to final_review.')
  const action=a.action==='solved'?'unblocked':a.action===undefined?'submit':a.action
  if(action==='resume' && !(typeof a.command==='string' && /^resume$/i.test(a.command.trim())))throw new ReviewError('Use resume and the original run ID to resume a review.')
  const r=await loadRun(db,owner,run)
  const persistent=r.profile===persistentProfile
  if(action==='record_evidence'){
    if(closing||Object.keys(a).some(k=>!['run_id','ticket','action','pass_evidence'].includes(k)))
      throw new ReviewError('Send run_id, evidence ticket and pass_evidence for the final note.')
    const token=read(a,'ticket',32,32)
    const value=read(a,'pass_evidence',1,240)
    if(progressPhase(r,passCount(r.profile))!=='final'||r.token!==token||now-r.updated>=ttl)
      throw new ReviewError('This review is not waiting for a final evidence note.')
    const {checkpoints,closingPasses,evidence}=recordedHistory(r)
    const key=r.step+1
    if(evidence[key]&&evidence[key]!==value)throw new ReviewError('The final evidence note was already recorded.')
    if(!evidence[key]){
      evidence[key]=value
      const log=historyLog(persistent,checkpoints,closingPasses,evidence,r.step)
      const change=await db.prepare('UPDATE reviews SET checkpoints=? WHERE owner=? AND id=? AND token=? AND state=? AND checkpoints=?')
        .bind(log,owner,r.id,token,r.state,r.checkpoints).run()
      if(change.meta.changes!==1){
        const latest=await loadRun(db,owner,r.id)
        if(latest.token!==token||recordedHistory(latest).evidence[key]!==value)
          throw new ReviewError('Review advanced elsewhere. The final note was not recorded.')
      }
    }
    return {run_id:r.id,status:'evidence_recorded',pass:key,passes_recorded:r.step,passes_required:persistent?null:passCount(r.profile)}
  }
  if(a.pass_evidence!==undefined&&action!=='submit')throw new ReviewError('Add pass_evidence only to a completed pass.')
  const submittedEvidence=a.pass_evidence===undefined?undefined:read(a,'pass_evidence',1,240)
  const recovery=persistent&&typeof action==='string'&&obstacleActions.includes(action)
  const decision=persistent&&(action==='unblocked'||action==='cause_found'||action==='still_blocked')
  const event=closing?'final':action==='paused'?'pause':String(action)
  if(closing&&!persistent)throw new ReviewError('final_review is only for Persistent. Follow the current assignment.')
  if(persistent&&action==='resume'&&Object.keys(a).some(k=>k!=='run_id'&&k!=='action'&&k!=='command'))
    throw new ReviewError('Resume with run_id, action and command only.')
  if(persistent&&action!=='resume'&&((action!=='submit'&&!recovery&&!decision)||Object.keys(a).some(k=>k!=='run_id'&&k!=='ticket'&&k!=='action'&&k!=='pass_evidence'))){
    await note(db,owner,run,'invalid',now)
    throw new ReviewError('Persistent: follow the current assignment. Send run_id and ticket, plus a listed action if needed. Troubleshooting actions do not accept pass evidence. Use resume for the current step.')
  }
  if(action==='resume'){
    await note(db,owner,run,'resume',now)
    // The note can race with an advance; use a fresh owner-scoped row.
    const fresh=await loadRun(db,owner,run)
    const receipt=outcome(fresh,now)
    if(!persistent&&receipt.status==='final')return {...receipt,next:'If interrupted before this final assignment, do it now; do not repeat completed work. An evidence note is optional and does not advance the run. Then answer directly.'}
    return receipt
  }
  if(action!=='submit'&&action!=='blocked'&&!recovery&&!decision){
    await note(db,owner,run,'invalid',now)
    throw new ReviewError('Use submit, resume or blocked.')
  }
  let token:string
  try{token=read(a,'ticket',32,32)}catch(e){await note(db,owner,run,'missing',now);throw e}
  async function replay(saved:Run){
    // Legacy rows retain their prior replay contract. New receipts remember only a fixed action code; no evidence or reason is stored.
    const tracked=saved.fingerprint.startsWith('blocker/')||saved.fingerprint.startsWith('event/')
    const conflict=tracked?saved.fingerprint.split('/').at(-1)!==event:persistent
      ? decision||closing!==(saved.state==='final')||recovery!==(saved.state==='recovering')
      : (action==='blocked')!==(saved.state==='blocked')
    if(conflict){
      await note(db,owner,run,'conflict',now)
      throw new ReviewError('Stale ticket. A different action already used this ticket.')
    }
    await note(db,owner,run,'retry',now)
    return outcome(saved,now)
  }
  if(now-r.updated>=ttl){
    await note(db,owner,run,'closed',now)
    throw new ReviewError('Review is closed or expired.')
  }
  if(r.prev===token)return replay(r)
  const total=passCount(r.profile)
  const phase=progressPhase(r,total)
  // A clean closing check needs no callback. Only the new ticket can reopen
  // work if that check found a gap. Retrying the old call replays its reply.
  if(phase!=='pending'&&!(persistent&&phase==='final'&&!closing)){
    await note(db,owner,run,'closed',now)
    throw new ReviewError('Review is closed or expired.')
  }
  if(token!==r.token){
    await note(db,owner,run,'stale',now)
    throw new ReviewError('Stale ticket. Use the latest ticket from this run.')
  }
  const side=persistent?blockerPhase(r.state,r.fingerprint):undefined
  if(persistent&&hasBlocker(r.state,r.fingerprint)&&!side)throw new ReviewError('Incompatible blocker step. Preserve this run and resume with a compatible handler.')
  const sideChange=!!side||decision||(persistent&&action==='blocked')
  const target=sideChange?nextBlocker(side,event):undefined
  if(sideChange&&!target)throw new ReviewError(side
    ? 'Keep the original run pending. Follow this troubleshooting step; final review is unavailable until verified recovery. Use resume for its current instructions. If your connector lacks still_blocked, cause_found or unblocked, refresh the plugin; do not start over.'
    : 'No active blocker. Continue the original run, or report a real obstacle with action blocked.')
  if((sideChange&&target===side)||(!sideChange&&recovery&&r.state==='recovering'))return outcome(r,now)
  const step=!sideChange&&action==='submit'?r.step+1:r.step
  const state=target?(target==='unblocked'?restoredState(r.state,r.step):sideState(r.state)):persistent
    ? (recovery?'recovering':closing?'final':'pending')
    : action==='blocked'?'blocked':step===total-1?'final':step===total?'complete':'pending'
  const {checkpoints,closingPasses,evidence}=recordedHistory(r)
  if(submittedEvidence!==undefined){
    if(sideChange||recovery)throw new ReviewError('Add pass_evidence only to a completed pass.')
    if(evidence[step]&&evidence[step]!==submittedEvidence)throw new ReviewError('Evidence for this pass was already recorded.')
    evidence[step]=submittedEvidence
  }
  if(!sideChange&&action==='submit')checkpoints.push(now)
  if(persistent&&!sideChange&&r.state==='final'&&!recovery)closingPasses?.push(step)
  const log=historyLog(persistent,checkpoints,closingPasses,evidence,step)
  const next={...r,step,state,token:id(),prev:r.token,fingerprint:target?'blocker/'+target+'/'+event:persistent?'event/'+event:'',updated:sideChange||recovery?r.updated:now,checkpoints:sideChange?r.checkpoints:log}
  const change=await db.prepare('UPDATE reviews SET step=?,state=?,token=?,prev=?,fingerprint=?,updated=?,checkpoints=? WHERE owner=? AND id=? AND token=? AND state=? AND checkpoints=?')
    .bind(step,state,next.token,next.prev,next.fingerprint,next.updated,next.checkpoints,owner,run,token,r.state,r.checkpoints).run()
  if(change.meta.changes===1)return outcome(next,now)
  const latest=await loadRun(db,owner,run)
  if(latest.prev===token)return replay(latest)
  await note(db,owner,run,'stale',now)
  throw new ReviewError('Review advanced elsewhere. Use resume to inspect progress.')
}
// Aggregate the full month separately, without loading run IDs or checkpoint logs.
async function usage(db:D1Database,owner:string,since:number):Promise<UsageStats>{
  const {results}=await db.prepare(`SELECT profile,state,step,COUNT(*) AS n,
    SUM(CASE WHEN updated>=started THEN updated-started END) AS elapsed,
    COUNT(CASE WHEN updated>=started THEN 1 END) AS timed
    FROM reviews WHERE owner=? AND updated>=? AND started>=? GROUP BY profile,state,step`)
    .bind(owner,since,since).all<Pick<Run,'profile'|'state'|'step'>&{n:number,elapsed:number|null,timed:number}>()
  const counts=new Map<string,number>()
  let runs=0,reached=0,elapsed=0,timed=0
  for(const row of results){
    runs+=row.n
    const total=passCount(row.profile)
    if(total||row.profile===persistentProfile)counts.set(row.profile,(counts.get(row.profile)??0)+row.n)
    const phase=progressPhase(row,total)
    if(phase!=='final'&&phase!=='complete')continue
    reached+=row.n
    // Medium sends its last prompt at registration. There is no measured duration.
    if(row.step>1){elapsed+=row.elapsed??0;timed+=row.timed}
  }
  const modes=[...counts].sort((a,b)=>b[1]-a[1])
  const topMode=!modes.length?null:modes[0][1]===modes[1]?.[1]?'Tie':modes[0][0]
  return {runs,reached,topMode,averageMs:timed?elapsed/timed:null}
}
function json(x:unknown,status=200){return Response.json(x,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})}
export async function route(req:Request,db:D1Database|undefined,now=Date.now(), advisory:ReleaseNotices=released){
  const url=new URL(req.url), owner=req.headers.get('oai-authenticated-user-id')
  if(url.pathname.startsWith('/play/')||url.pathname.startsWith('/preview/'))return publicationRoute(req,db,owner)
  if(url.pathname==='/api/tools') {
    if(!owner)return json({error:'Sign in to use RECURSE.'},401)
    if(req.method!=='POST')return json({error:'Method not allowed.'},405)
    if(!sameOrigin(req))return json({error:'Same-origin requests only.'},403)
    if(!isJSON(req))return json({error:'JSON required.'},415)
    let raw:string|null
    try{raw=await readBody(req,80000)}catch(e){return bodyErrorResponse(e)??json({error:'Invalid request.'},400)}
    if(raw===null)return json({error:'Request too large.'},413)
    try{
      const body=JSON.parse(raw)
      if(!valid(body)||typeof body.name!=='string'||!valid(body.arguments)||Object.keys(body).some(k=>k!=='name'&&k!=='arguments')||!labTools.some(t=>t.name===body.name))return json({error:'Unknown tool or arguments.'},400)
      return json(labCall(body.name,body.arguments))
    }catch(e){return json({error:e instanceof Error&&e.message.length<150?e.message:'Tool request failed.'},400)}
  }
  if(url.pathname==='/api/workspace'||url.pathname==='/api/references'){
    if(!owner)return json({error:'Sign in to use RECURSE.'},401)
    if(req.method!=='POST')return json({error:'Method not allowed.'},405)
    if(!sameOrigin(req))return json({error:'Same-origin requests only.'},403)
    if(!isJSON(req))return json({error:'JSON required.'},415)
    if(url.pathname==='/api/workspace'){
      if(!db)return json({error:'Project storage is unavailable.'},503)
      return workspaceRoute(req,db,owner)
    }
    let raw:string|null
    try{raw=await readBody(req,8192)}catch(e){return bodyErrorResponse(e)??json({error:'Request could not be read.'},400)}
    if(raw===null)return json({error:'Request too large.'},413)
    try{
      const a=JSON.parse(raw)
      if(!valid(a))return json({error:'Provide public references.'},400)
      return json(await researchCall('check_references',a))
    }catch(e){
      if(e instanceof SyntaxError)return json({error:'Invalid JSON.'},400)
      if(e instanceof Error && e.message.startsWith('Provide '))return json({error:e.message},400)
      return json({error:'Reference check unavailable.'},503)
    }
  }
  if(url.pathname==='/api/reviews'){
    if(!owner)return json({error:'Sign in to view your runs.'},401)
    if(!db)return json({error:'Review storage unavailable.'},503)
    if(req.method!=='GET')return json({error:'Method not allowed.'},405)
    try{
      const since=now-30*ttl
      if(url.searchParams.get('view')==='usage')return json(await usage(db,owner,since))
      const dashboard=url.searchParams.get('view')==='dashboard'
      const fields='SELECT id,profile,kind,step,state,started,updated,checkpoints,signal'+(dashboard?',fingerprint':'')+' FROM reviews WHERE owner=?'
      const order=' ORDER BY started DESC, rowid DESC LIMIT 10'
      // The most recent run stays on the tracker even if history has aged out.
      // Only a new start can displace it. This does not change retention.
      const history=dashboard?db.prepare(fields+order).bind(owner):db.prepare(fields+' AND updated>=?'+order).bind(owner,since)
      const {results}=await history.all<Run>()
      const rows=results.map(r=>{
        const {signal,kind,fingerprint,...row}=r
        const {evidence,...history}=recordedHistory(r)
        const phase=progressPhase(r,passCount(r.profile))
        const state=phase==='pending'&&now-r.updated>=ttl?'expired':phase
        const recovering=(r.state==='recovering'||isSideState(r.state))&&state==='pending'
        const blocker=dashboard&&r.profile===persistentProfile&&state!=='unknown'?dashboardBlocker(r.state,fingerprint):undefined
        return {...row,lane:laneFromKind(kind),diagnostics:diagnostics(signal),...history,...(dashboard&&Object.keys(evidence).length?{evidence}:{}),state,...(recovering?{recovering:true}:{}),...(blocker?{blocker}:{})}
      })
      if(!dashboard)return json(rows)
      return json({now,runs:rows.filter(r=>r.updated>=since),pinned:rows[0]?.updated<since?rows[0]:null})
    }catch{return json({error:'Review storage unavailable.'},503)}
  }
  if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}})
  if(!mcpOrigin(req))return json({error:'Same-origin requests only.'},403)
  if(!isJSON(req))return json({error:'JSON required.'},415)
  let raw:string|null
  try{raw=await readBody(req,owner ? undefined : anonymousBodyLimit)}catch(e){return bodyErrorResponse(e)??json({error:'Request could not be read.'},400)}
  if(raw===null)return json({error:'Request too large.'},413)
  let msg:Input
  try{msg=JSON.parse(raw)}catch{return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON'}})}
  if(!valid(msg)||msg.jsonrpc!=='2.0'||typeof msg.method!=='string')return json({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid request'}})
  // MCP notifications have no request ID. A fire-and-forget tools/call must
  // never create a run or advance progress that no client can acknowledge.
  if(!Object.hasOwn(msg,'id'))return new Response(null,{status:202,headers:{'Cache-Control':'no-store'}})
  if(typeof msg.id!=='string' && (typeof msg.id!=='number'||!Number.isSafeInteger(msg.id)))return json({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid request'}})
  if(msg.params!==undefined&&!valid(msg.params))return json({jsonrpc:'2.0',id:msg.id,error:{code:-32602,message:'Invalid params'}})
  const rpc=(result:unknown)=>json({jsonrpc:'2.0',id:msg.id,result})
  const info={name:'eutonos-recurse',title:'RECURSE',version:release}
  const params=valid(msg.params)?msg.params:{}
  if(msg.method==='server/discover')return rpc({supportedVersions:[version],capabilities:{tools:{},resources:{}},serverInfo:info,instructions:guidance})
  if(msg.method==='initialize'){
    const requested=params.protocolVersion
    return rpc({protocolVersion:typeof requested==='string'&&['2025-11-25','2025-06-18','2025-03-26',version].includes(requested)?requested:'2025-11-25',capabilities:{tools:{},resources:{}},serverInfo:info,instructions:guidance})
  }
  if(msg.method==='ping')return rpc({})
  if(msg.method==='tools/list')return rpc({tools})
  if(msg.method==='resources/list')return rpc({resources:[{uri:studioUri,name:'RECURSE Studio',mimeType:'text/html;profile=mcp-app'}]})
  if(msg.method==='resources/read')return params.uri===studioUri?rpc({contents:[{uri:studioUri,mimeType:'text/html;profile=mcp-app',text:studioHtml}]}):json({jsonrpc:'2.0',id:msg.id,error:{code:-32602,message:'Unknown resource URI'}})
  if(msg.method!=='tools/call')return json({jsonrpc:'2.0',id:msg.id??null,error:{code:-32601,message:'Method not found'}})
  const error=(text:string)=>rpc({isError:true,content:[{type:'text',text}]})
  if(!owner)return error('Connect your private RECURSE plugin with ChatGPT.')
  if(!valid(params.arguments)||typeof params.name!=='string')return error('Expected a tool name and arguments object.')
  const name=params.name, args=params.arguments
  const research=researchTools.some(t=>t.name===name)
  const project=workspaceTools.some(t=>t.name===name)
  const lab=labTools.some(t=>t.name===name)
  const studio=studioTools.some(t=>t.name===name)
  if(!['workspace_write','lab_analyze_flow','lab_compare_text'].includes(name)&&raw.length>32768)return error('Request too large.')
  if((lab||studio)&&raw.length>80000)return error('Request too large.')
  if(research||project||lab||studio){
    // A single JSON content block avoids echoing file contents twice. These calls
    // never change review progress. Export and removal are dashboard-only.
    if((project||studio)&&!db)return error('Project storage is unavailable.')
    try{
      const result=research?await researchCall(name,args):project?await workspaceCall(db!,owner,name,args,url.origin):lab?labCall(name,args):await studioOpen(db!,owner,args)
      const hints=await auxiliaryNotices(db,owner,advisory,valid(params._meta)?params._meta['com.eutonos/recurse-versions']:undefined)
      const extra=hints.length&&(lab||studio)?[{type:'text',text:hints.map(n=>n.message).join(' ')}]:[]
      const meta=hints.length?{_meta:{'com.eutonos/update-notices':hints}}:{}
      if(studio){const opened=result as Awaited<ReturnType<typeof studioOpen>>;return rpc({content:[{type:'text',text:'RECURSE Studio opened for project '+opened.project_id+'. The user can submit a saved decision in the interactive UI. If no UI appears, use workspace_read on '+opened.path+' after the user edits it.'},...extra],structuredContent:opened,...meta})}
      return rpc({content:[{type:'text',text:JSON.stringify(result)},...extra],...meta})
    }catch(e){
      if(e instanceof Error && (/^(Provide |Workspace |Invalid Studio|Unknown |States |A transition|Each text|Text-only|Unexpected |Invalid transition|Unknown flow)/.test(e.message)))return error(e.message)
      return error(research?'Reference check unavailable.':lab?'Lab analysis failed.':studio?'Studio could not be opened; verify your project.':'Project operation unavailable. Reload the project before retrying.')
    }
  }
  if(!db)return error('Review storage is unavailable. No pass was recorded.')
  try{
    const earned=await call(db,owner,name,args,now)
    const result=await annotateReview(db,owner,earned,advisory,valid(params._meta)?params._meta['com.eutonos/recurse-versions']:undefined)
    return rpc({content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result})
  }catch(e){
    return error(e instanceof ReviewError?e.message:(name==='start_review'?(typeof args.start_key==='string'?'Review start could not be confirmed. Retry start_review with the exact same mode, lane and start_key.':'Review start could not be confirmed. Check Recent activity for the matching run before attempting another start.'):'Review could not be confirmed. Recover the same run before retrying.'))
  }
}

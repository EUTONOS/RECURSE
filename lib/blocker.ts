// Fixed phase + last event in private metadata, never case details. Old binaries
// refuse transitions from SIDE; rolling back cannot turn an open blocker into a pass.
const SIDE='troubleshooting-v2', SIDE_CLOSING='troubleshooting-v2-final'
export function isSideState(state:string){return state===SIDE||state===SIDE_CLOSING}
export function sideState(state:string){return state==='final'||state===SIDE_CLOSING?SIDE_CLOSING:SIDE}
export function restoredState(state:string,step:number){return state===SIDE_CLOSING?'final':step===0?'starting':'pending'}
const attempts=['diagnose','compare','verify','alternative'] as const
const phases=[...attempts,'evidence','waiting','waiting_evidence'] as const
const count=(phase:Phase)=>{const n=attempts.findIndex(p=>p===phase);return n<0?attempts.length:n}
const dashboardPhase={diagnose:'diagnose',compare:'compare',verify:'verify',alternative:'alternative',
  evidence:'final_check',waiting:'lead_hold',waiting_evidence:'evidence_hold'} as const
export type DashboardBlocker={phase:typeof dashboardPhase[Phase];reported:number;limit:number;closing:boolean}
  | {phase:'cleared';closing:boolean}
type Phase=typeof phases[number]
export const decisions=['unblocked','solved','cause_found','still_blocked'] as const
export function blockerPhase(state:string,fingerprint:string):Phase|undefined{
  if(!fingerprint.startsWith('blocker/'))return
  const [,key]=fingerprint.split('/')
  if(isSideState(state))return phases.find(p=>p===key)
  // The unpublished prototype advanced on bare submits. Never count those as
  // researched attempts. A v36 pause has no blocker fingerprint and is unchanged.
  if(state==='recovering'&&['diagnose','compare','verify','evidence','waiting'].includes(key))return 'diagnose'
}
export function hasBlocker(state:string,fingerprint:string){
  return isSideState(state)||(state==='recovering'&&fingerprint.startsWith('blocker/'))
}
// Dashboard-only projection. Never expose fingerprints, tickets, research or event payloads.
export function dashboardBlocker(state:string,fingerprint:string):DashboardBlocker|undefined{
  if(fingerprint==='blocker/unblocked/unblocked'&&['starting','pending','final'].includes(state))
    return {phase:'cleared',closing:state==='final'}
  if(!isSideState(state))return
  const phase=blockerPhase(state,fingerprint)
  if(phase)return {phase:dashboardPhase[phase],reported:count(phase),limit:attempts.length,closing:state===SIDE_CLOSING}
}

const tasks:Record<Phase,string>={
  diagnose:'1/4: Identify the exact operation, target and failing layer. An error code alone is a symptom. Check the expected behavior against what actually happened before choosing a fix.',
  compare:'2/4: Test a genuinely different explanation. Compare a known-good control, configuration or independent record. Which observation distinguishes the two causes?',
  verify:'3/4: Trace the failure to the layer that produced it using authorized local source, logs or a representative safe test. Challenge your leading explanation; a matching error string is not proof.',
  alternative:'4/4: Test a distinct safe alternative against the original success condition. Check a different dependency or independently documented supported approach, not the same failed action again.',
  evidence:'Final investigation (after four attempts): challenge the exact cause with one more independent source or discriminating observation. Verify the boundary, rule out the strongest remaining alternative, and check the smallest viable remedy. Distinguish proven facts from missing evidence.',
  waiting:'The proved dependency is with the lead. The original task is pending, not complete. Do not poll. After a material change, verify it and resume only if the original outcome now works.',
  waiting_evidence:'The final investigation did not prove the exact cause. The lead has the missing observation and smallest authorized way to obtain it. Stay pending; never call a guess a cause. Do not poll. Investigate again when new evidence arrives.'
}
const research='Online research is mandatory for each new finding: consult a relevant public primary source with generic, redacted queries; never send private names, host paths, logs, secrets or case identifiers, and never contact outsiders. Cross-check it against authorized local source, configuration, logs or a safe observation: a public reference alone cannot establish your local cause.'
const boundary='Respect refusals. Do not repeat a denied operation or use another identity or route. Investigate other safe evidence and keep unaffected authorized work moving. If a boundary or missing internet prevents this check, tell the lead precisely which safe observation or public reference is needed and stay on this step. Never invent or count unavailable checks.'
const recovered='After research and a successful retry of the original authorized operation, or independent verification of the exact original outcome, send action unblocked (solved is an alias) now; no remaining attempts are needed.'
const privateCase='Use this run_id and current ticket. If a required action is missing, refresh the plugin and resume this same run. Keep the proof with the worker and lead, never in the RECURSE payload.'
export function blockerAssignment(phase:Phase){
  const n=attempts.findIndex(p=>p===phase)
  const waiting=phase==='waiting'||phase==='waiting_evidence'
  const reportKnown='If the exact cause is proved but external action is needed, tell the lead the minimal proof, smallest unblock action and observable resume condition, then send cause_found.'
  const next=n>=0?'Only after actually completing this distinct researched attempt without a verified fix, send action still_blocked. A plain submit, blocked or pause only re-reads this step. Do not hand back or request final_review.':
    phase==='evidence'?reportKnown+' If still unproved after that final investigation, tell the lead what is known, the specific missing evidence and smallest authorized next step, then send still_blocked. Neither result completes the original task.':
    phase==='waiting_evidence'?'If new evidence proves the exact cause, give the lead the minimal proof and unblock action, then send cause_found. Otherwise wait without repeated check-ins.':
    'Wait without repeated check-ins; do not request final_review.'
  return {blocker_attempts:count(phase),assignment:tasks[phase]+' '+(waiting?'When new evidence arrives: ':'')+research+' '+boundary,next:recovered+' '+next+' '+privateCase}
}
// No default submit counts an attempt. Only ticketed attestations may advance.
export function nextBlocker(phase:Phase|undefined,event:string):Phase|'unblocked'|undefined{
  if(!phase)return event==='blocked'?'diagnose':undefined
  if(event==='unblocked')return 'unblocked'
  if(event==='blocked'||event==='pause'||event==='submit')return phase
  if(event==='cause_found')return ['evidence','waiting','waiting_evidence'].includes(phase)?'waiting':undefined
  if(event!=='still_blocked')return
  const n=attempts.findIndex(p=>p===phase)
  return n>=0?(attempts[n+1]??'evidence'):phase==='evidence'?'waiting_evidence':phase
}

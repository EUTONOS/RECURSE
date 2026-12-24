import {passCount,persistentProfile} from './review-profiles.ts'

export const lanes = ['research','coding','debugging','review','planning','general'] as const
export type Lane = typeof lanes[number]

export function isLane(x:unknown): x is Lane {
  return typeof x === 'string' && (lanes as readonly string[]).includes(x)
}
export function laneFromKind(kind:unknown):Lane {
  if(typeof kind !== 'string' || !kind.startsWith('lane:')) return 'general'
  const lane=kind.slice(5)
  return isLane(lane)?lane:'general'
}

// Auto uses the chosen pass count. The range controls breadth, never depth.
export function questionRange(total:number):string {
  if(total===7)return '6–15'
  if(total===5)return '5–10'
  if(total===2||total===3||total===4)return '2–5'
  throw new Error('Invalid pass count.')
}
export const persistentFollowupMinimum=2
export function modeQuestions(profile:string){
 const persistent=profile===persistentProfile
 return {base:questionRange(passCount(persistent?'PRO':profile)),followups:persistent?persistentFollowupMinimum:0}
}
export const rangeGuide='med/high/xhigh '+modeQuestions('Medium').base+', pro '+modeQuestions('PRO').base+', ultra '+modeQuestions('Ultra').base
type Stage={title:string;detail:string}
const stage=(title:string,detail:string):Stage=>({title,detail})

const baseline:Record<Lane,Stage>={
  research:stage('Map the evidence','Map the requested outcomes and constraints. Collect initial evidence across relevant fields. Flag uncertain assumptions and surprising findings.'),
  coding:stage('Inspect the system','Read the request, existing code, callers and tests. Establish baseline behavior and acceptance criteria. Identify design constraints and alternatives before editing.'),
  debugging:stage('Reproduce the problem','Gather symptoms, minimize the reproduction and establish what should happen. Keep competing causes open.'),
  review:stage('Inspect the work','Compare the material with its requirements. Identify possible defects, unstated assumptions and ways the current behavior could be correct.'),
  planning:stage('Define success','Identify outcomes, constraints, resources and assumptions. Determine how success could be measured.'),
  general:stage('Establish a baseline','Identify the goal, audience and constraints. Prepare an initial answer or example and flag its assumptions.')
}

// Included before start_review, which records pass 1 and returns pass 2.
const persistentFollowups='Generate at least '+persistentFollowupMinimum+' follow-up questions from findings and research and investigate them. Pursue unexpected discoveries.'
const challenge='Ask what could still be wrong despite passing checks. Design and run a new check that could expose it when authorized and feasible.'
export const firstPassSearchGuide='Before committing, ask “What else could I discover that would improve my conclusion or solution?” Explore alternatives, research unfamiliar areas, challenge assumptions and follow promising leads. Check relevant authorized records through available connectors. For coding and troubleshooting, look beyond the first viable solution when further investigation could materially improve it. Reuse prior checks and proceed directly for self-contained tasks.'
export const firstPassGuide='Pass 1 ('+rangeGuide+', Auto by depth): choose the lane and generate questions internally. Investigate every question and follow-up. Persistent like PRO: at least '+persistentFollowupMinimum+' follow-up questions; research and investigate them; pursue unexpected discoveries. Review evidence without editing yet. '+firstPassSearchGuide+' Per finding run a thought experiment; compare predictions to evidence. Design and run a new check if authorized and feasible. Note gaps.'

const probes:Record<Lane,string>={
  coding:'For each passing test, inspect its assertions for missed paths, boundaries, interactions and failure states. Group related gaps and execute targeted tests, including recovery where relevant.',
  debugging:'Vary a trigger or event order that could distinguish the suspected cause from a rival. Retry the original failure and an adjacent case.',
  research:'Seek a contrary result or exception. Check original methods, exclusions and whether corroborating sources reuse the same evidence.',
  review:'Verify the exact version. Trace what each passing test covers and exercise an overlooked path or counterexample without unauthorized edits.',
  planning:'Rehearse a failed dependency or changed constraint. Verify the fallback against available resources and deadlines.',
  general:'Try a realistic case where the result could fail despite meeting the obvious criteria. Compare the outcome with the original request.'
}
function verifyBeyond(lane:Lane){
  return [challenge,probes[lane],
    'For each material conclusion, identify an untested assumption and predict what would disprove it. Compare that prediction with the observed outcome. Investigate unexpected results, trace their cause and impact, revise and recheck affected conclusions. If a check cannot run, explain the specific gap without claiming verification.'
  ].join(' ')
}

const work:Record<Exclude<Lane,'coding'>,Stage[]>={
  research:[
    stage('Follow the leads','Trace every lead to evidence using fresh searches or source checks when permitted. Explore relevant adjacent fields and unexpected connections. Prefer original studies, data or documentation.'),
    stage('Trace the evidence','Use discovered terms, exceptions and methods to ask more precise questions. Check who, when, exclusions, comparison, outcomes and source dates. Identify shared data and seek independent evidence.'),
    stage('Test explanations','Look for counterexamples, including to familiar advice. Compare competing explanations and investigate discrepancies. Revisit overlooked branches and check what transfers to this case.'),
    stage('Reconcile findings','Check coverage against the request. Resolve remaining gaps where possible, cite decisive evidence and qualify uncertainty. Show how a useful follow-up changed or supported the answer when relevant.')
  ],
  debugging:[
    stage('Separate causes','Predict a distinguishing observation for each hypothesis. Vary inputs or event order and check traces, state or logs to isolate the cause.'),
    stage('Test the fix','If requested, fix the supported cause and rerun the original reproduction. Otherwise propose the fix and how to check it.'),
    stage('Look for regressions','Exercise adjacent paths, recovery, boundary inputs and repeat failures. Revise the authorized fix if needed.'),
    stage('Verify the result','Compare before and after against the original symptom. State evidence, remaining uncertainty and tests that could not run.')
  ],
  review:[
    stage('Validate concerns','Trace each concern to the actual behavior, evidence and requirements. Check affected users and dependencies.'),
    stage('Challenge findings','Seek a counterexample to each finding. Test a valid case and a failure case. Discard false positives.'),
    stage('Evaluate impact','Check consequences, severity and remedies. Consider side effects of the proposed fixes.'),
    stage('Report findings','Prioritize supported findings with locations, impact, remedies and coverage gaps. Make changes only when requested.')
  ],
  planning:[
    stage('Compare options','Explore different approaches, including reuse or a simpler option. Assess each against the same goals and constraints.'),
    stage('Check dependencies','Verify prerequisites, ownership, effort, sequencing and bottlenecks. Look for hidden dependencies.'),
    stage('Rehearse failures','Walk through a delay or failed assumption. Check feasibility, fallback triggers and recovery costs.'),
    stage('Choose a sequence','Select a feasible plan based on the comparisons. State tradeoffs, milestones, checks and when to change course.')
  ],
  general:[
    stage('Explore alternatives','Try different approaches. Check assumptions, constraints and likely misunderstandings against the request.'),
    stage('Carry out the task','Use the findings to perform the requested work. Check the result against concrete examples.'),
    stage('Refine the result','Exercise edge cases and alternative interpretations, then revise where warranted.'),
    stage('Check the outcome','Verify completeness, accuracy, usability and requested format. Resolve issues and disclose material limits.')
  ]
}

const design=stage('Compare designs','Before editing, compare viable designs including reuse or a minimal change. Trace callers, state and interfaces. Check failure handling, compatibility, cost and testability against the same criteria. Choose after checking the tradeoffs. Plan tests and rollback.')
const implement=stage('Implement and test','Implement the requested change in testable steps. Check assumptions against real behavior, run relevant tests and revise on discrepancies.')
const probe=stage('Probe failures','Exercise boundary cases, integration, regressions and recovery. Check the build and revisit architecture if observations invalidate the design.')
const audit=stage('Review the change','Review the diff against each requirement and affected caller. Look for unintended changes and missing tests. Correct issues within the request, rerun affected checks and report unrun tests.')

function codingWork(total:number):Stage[]{
  if(total===2)return [stage('Choose, build and review','Before editing, investigate the design questions and compare a minimal change with alternatives against the local contract and likely failures. Then implement the requested change, test normal and edge cases and review the diff. Correct defects and report unrun checks.')]
  if(total===3)return [stage('Choose and implement','Before editing, compare designs for compatibility, failure handling and testability. Choose after checking the tradeoffs. '+implement.detail),audit]
  if(total===4)return [design,implement,audit]
  if(total===5)return [design,implement,probe,audit]
  return [
    stage('Challenge the architecture',design.detail+' Stress competing designs with the same load, migration or partial failure. Check a decisive assumption with existing code, a small isolated experiment or documentation.'),
    stage('Implement incrementally',implement.detail+' Verify contracts at each boundary and check compatibility with existing data and callers.'),
    stage('Exercise recovery',probe.detail+' Check interactions such as retries, stale state, concurrency or interrupted writes where relevant.'),
    stage('Review end to end',audit.detail+' Trace the complete user path and check the strongest alternative against the resulting implementation.')
  ]
}

const simulation:Record<Lane,string>={
  research:'Compare the leading explanation with a rival. Change a condition such as timing or population and check which predicted result the evidence supports.',
  coding:'Walk one input through calls and state changes, then vary a boundary or failure. Turn a differing prediction into a concrete test where feasible.',
  debugging:'Replay events under rival causes, change one condition and check the predicted difference against a trace or reproduction.',
  review:'Walk through a realistic use case and a counterexample. Check whether the suspected defect actually occurs.',
  planning:'Play out the plan in sequence. Change one constraint and check the downstream impact and recovery path.',
  general:'Try a realistic example, then change an assumption or interpretation. Check which result still meets the goal.'
}

const ultraChallenge=stage('Falsify two load-bearing claims','Choose the two concrete claims or design assumptions whose failure would most change the result, favoring uncertain ones (one if only one is meaningful, never invent claims). Try to disprove each. If an independent reviewer is available and authorized, provide the task and original evidence, not the candidate answer or conclusion. Have it choose challenges first. Test any gaps yourself and label mixed coverage. Without one, label this a second pass, not an independent review. Use actual tests, recalculation from original inputs or primary evidence. Record each result and limitation. A missing or inconclusive test is not tested.')
const ultraFinal=stage('Reconcile verification results','Revise the result using the evidence. Give the requested answer and a brief verification note for each claim with the check, evidence, limitations and whether it survived that test, changed, or could not be tested. Distinguish independent, mixed and self-review. Never claim a test ran or a reviewer participated without evidence.')

export function reviewStages(lane:Lane,total:number,ultra=false):readonly Stage[] {
  if(!isLane(lane)||!Number.isInteger(total)||total<2||(!ultra&&total>5)||(ultra&&total!==7))throw new Error('Invalid lane or pass count.')
  const stages=[baseline[lane]]
  if(lane==='coding')stages.push(...codingWork(total))
  else {
    // Only merge stages after registration. No follow-up work is lost in pass 1.
    const count=ultra?4:total-1
    for(let i=0;i<count;i++){
      const group=work[lane].slice(Math.floor(i*4/count),Math.floor((i+1)*4/count))
      const title=count===1?'Investigate and verify':group.map(s=>s.title).join(' / ')
      stages.push(stage(title,group.map(s=>s.detail).join(' ')))
    }
  }
  if(ultra)stages.push(ultraChallenge,ultraFinal)
  return stages
}

export function assignmentFor(lane:Lane,total:number,nextPass:number,ultra=false):string {
  const current=reviewStages(lane,total,ultra)[nextPass-1]
  if(!Number.isInteger(nextPass)||!current)throw new Error('Invalid pass.')
  const final=nextPass===total
  return [
    final?'Final pass.':'',
    current.title+'.',
    'Generate '+questionRange(total)+' distinct questions internally for this pass using the task and prior findings. Investigate every question, including follow-ups. Choose depth per question. Follow relevant tangents, exceptions and unexpected discoveries. Avoid filler and duplicate work.',
    current.detail,
    'Before deciding, run a thought experiment for each material finding. Predict the outcome, change an assumption and compare. '+simulation[lane],
    'Separate predictions from observations. Check where predictions differ using evidence or tools. Work autonomously toward the requested outcome. Apply what you learn, adapt to new evidence and verify the result. Respect user constraints, browsing preferences, privacy and permissions.',
    verifyBeyond(lane),
    nextPass===2?'Cover any gaps from the initial pass.':'',
    ultra&&nextPass===5?'Retain the preliminary result for verification. Do not give the final answer yet.':'',
    'Account for every question with a supported result or a specific gap after attempting the check.',
    final?'Review the result independently against the original request. What did you overlook? What could improve it? What would prove you wrong? Investigate and correct material gaps within scope. Report material gaps and decisive checks in the requested format.':''
  ].filter(Boolean).join(' ')
}

// Persistent has no pass budget. The same two choices apply after every work
// assignment. A closing check that uncovers a gap can return to the same run.
export const persistentNext='After this check, if the task or goal is not complete, call submit_review exactly once with run_id and ticket above. Wait for its response. If the goal or task is complete, call final_review exactly once with run_id and ticket above. Wait for its response.'
export const persistentRecovery={
  assignment:[
    'Research and understand the blocker or reason for the pause. Use the available evidence, tests, logs or documentation to identify the cause.',
    'Apply an authorized fix or workaround. Retry the interrupted step and verify the result against the original goal.',
    'If it still fails, use what you learned to try a different approach. Respect permissions and user stop requests.',
    challenge+' Test whether the workaround also survives a different failure condition. Investigate surprises and recheck the fix.',
    persistentFollowups+' Focus on the blocker, its cause and alternative recovery paths.'
  ].join(' '),
  next:'Check back in only after you have verified the fix. Omit the action field on your next call. '+persistentNext
}
export const closingNext='If this closing check reveals unfinished work, call submit_review exactly once with run_id and ticket above. Wait for its response. Otherwise give the user the verified result and any material limitations directly. Do not call final_review again for this check.'

const advance:Record<Lane,string>={
  coding:'Inspect the current code and diff. Before editing, compare viable designs. Implement the next missing behavior and exercise it with a focused test. For a failure, trace the cause, fix it and rerun the check. Check integration and regressions before declaring completion.',
  debugging:'Reproduce the remaining failure or narrow it with a discriminating test. Compare causes, make the authorized fix and rerun the failing case and related checks.',
  research:'Pursue the most consequential unanswered question with fresh evidence. Trace leads, test a competing explanation and reconcile contradictions. Assess coverage and follow relevant new leads, exceptions and adjacent discoveries.',
  review:'Inspect the least-tested requirement or remaining concern. Try to reproduce it, check counterexamples, and separate confirmed findings from uncertainty. Only edit when asked.',
  planning:'Resolve the next missing decision, dependency or failure case. Walk through the plan against the constraints and refine it until it answers the requested decisions.',
  general:'Complete the next missing part of the deliverable. Exercise a concrete example and an edge case, compare with the request and correct any mismatch.'
}

export function persistentStages(lane:Lane){
  return [
    baseline[lane],
    stage('Continue the work',advance[lane]),
    stage('Check completion','Compare the result with the original goal. If anything remains, keep working. Otherwise request the closing review.'),
    stage('Closing review',reviewStages(lane,5)[4].detail+' Return to the work if this check finds a gap.')
  ]
}

// Each full Persistent work/closing pass has the same investigation contract.
// This is in-chat guidance, not a new submission field or server-side pass quota.
function persistentInquiry(lane:Lane){
  return [
    'Generate '+modeQuestions(persistentProfile).base+' distinct questions internally for this pass, based on the goal, prior findings and verification gaps. Investigate every question. Choose the depth of investigation per question.',
    persistentFollowups+' Trace relevant leads, contradictions, exceptions and alternative explanations; use what you discover to guide the next investigation.',
    'For each material finding, run a thought experiment: predict the outcome, change an assumption and compare. '+simulation[lane],
    'Separate predictions from observations. Test claims against actual evidence or tools when available. Revise conclusions when the evidence changes.',
    verifyBeyond(lane),
    'Keep an internal coverage checklist of the exact target, requirements, questions, findings and necessary verification. Account for every question with a supported result or a specific unresolved gap after attempting the check.'
  ].join(' ')
}
const persistentCompletion='Before requesting completion, compare actual work and evidence with every requested outcome. If any available authorized investigation, implementation or verification could materially improve the result or resolve a required gap, do it and continue. Do not treat a proposed step, a different target or version, an assumption, an unavailable check or a disclosed limitation as proof of completion.'
export function persistentAssignment(lane:Lane,closing:boolean,repair=false){
  const scope='Respect the user’s scope, constraints, browsing preferences, privacy, permissions and stop requests. Avoid filler and repeated unchanged work.'
  if(closing){
    const pro=reviewStages(lane,5)[4]
    return [
      'Closing review. '+pro.title+'.',pro.detail,
      persistentInquiry(lane),
      'Act as an independent, skeptical reviewer. What did you overlook? What could improve the result? What would prove you wrong? Revisit the weakest-covered requirement and try to disprove the most consequential findings or assumptions. Compare the actual deliverable with each requirement, including delivery and verification. Try a realistic failure case. Check the results of any corrections.',
      persistentCompletion,
      'Never claim an unperformed check. If a gap remains, return to work using the same run.',scope
    ].join(' ')
  }
  return [
    repair?'Resolve the gap found in the closing review and verify the correction.':'Recheck the original goal against the actual work so far. Choose the most important unfinished part and do it now.',
    advance[lane],
    persistentInquiry(lane),
    'Work autonomously toward the requested outcome. Apply what you learn and adapt to new evidence. If work stalls, investigate the cause, try an authorized fix or alternative and verify the result before checking in.',
    persistentCompletion,scope
  ].join(' ')
}

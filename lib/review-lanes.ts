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
  if(total===7)return '4–15'
  if(total===5)return '3–10'
  if(total===2||total===3||total===4)return '2–5'
  throw new Error('Invalid pass count.')
}
export const rangeGuide='med/high/xhigh '+questionRange(2)+', pro '+questionRange(5)+', ultra '+questionRange(7)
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
export const firstPassGuide='Before calling, choose the requested mode and workflow. In pass 1 generate questions internally ('+rangeGuide+', Auto follows its chosen mode). Investigate every question, including follow-ups. Choose depth per question. Gather initial evidence, inspect code and design options without editing yet, reproduce bugs, inspect review material, map planning constraints or make a draft as appropriate. For each material finding, predict the outcome, vary one assumption in a thought experiment and check against available evidence. Separate predictions from observations. Account for every question before advancing.'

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
    'Separate predictions from observations. Check where predictions differ using evidence or tools. Revise the answer, design or next check accordingly. Respect user constraints, browsing preferences, privacy and permissions.',
    nextPass===2?'Cover any gaps from the initial pass.':'',
    ultra&&nextPass===5?'Retain the preliminary result for verification. Do not give the final answer yet.':'',
    'Account for every question with a supported result or a specific gap after attempting the check.',
    final?'Reconcile with the original request. Report material gaps and decisive checks in the requested format.':''
  ].filter(Boolean).join(' ')
}

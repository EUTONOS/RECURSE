export const lanes = ['research','coding','debugging','review','planning','general'] as const
export type Lane = typeof lanes[number]
export function isLane(x:unknown): x is Lane { return typeof x === 'string' && (lanes as readonly string[]).includes(x) }
export function laneFromKind(kind:unknown):Lane {
  if(typeof kind !== 'string' || !kind.startsWith('lane:')) return 'general'
  const lane=kind.slice(5)
  return isLane(lane)?lane:'general'
}
type Stage={title:string;detail:string}
const stages:Record<Lane,readonly Stage[]>={
 coding:[
  {title:'Baseline and scope',detail:'Inspect requirements and relevant code; establish a baseline and make any authorized initial patch.'},
  {title:'Inspect and plan',detail:'Inspect the runtime and contracts; plan the authorized implementation.'},
  {title:'Challenge design',detail:'Before editing, challenge the design, contracts, failure modes, test and rollback plans.'},
  {title:'Build and test',detail:'Implement the authorized change and run relevant tests. Probe edge cases and regressions; revise as needed.'},
  {title:'Audit',detail:'Inspect the diff and test results against the request; resolve material issues and report unrun checks.'}
 ],
 research:[
  {title:'Map evidence',detail:'Map the question and available evidence. For substantial research, derive 3–10 follow-up questions privately and prioritize them.'},
  {title:'Follow a lead',detail:'Follow a new consequential lead to a primary source when available.'},
  {title:'Check independence',detail:'Check independent sources, dates and the scope of claims.'},
  {title:'Challenge evidence',detail:'Look for contrary evidence and shared source origins; resolve discrepancies.'},
  {title:'Audit',detail:'Reconcile evidence with the question, qualify uncertainty and cite supporting sources.'}
 ],
 debugging:[
  {title:'Reproduce',detail:'Reproduce and minimize the issue, using available evidence.'},
  {title:'Discriminate causes',detail:'Test competing explanations and identify the likely cause.'},
  {title:'Fix and reproduce',detail:'Fix only if requested and rerun the original reproduction; otherwise propose the fix.'},
  {title:'Regression',detail:'Check relevant edge cases and regressions; revise if necessary.'},
  {title:'Verify',detail:'Verify the outcome against the original issue and report limitations and unrun checks.'}
 ],
 review:[
  {title:'Inspect',detail:'Inspect the requested material and scope.'},
  {title:'Validate',detail:'Validate potential issues against the actual behavior and requirements.'},
  {title:'Disprove',detail:'Actively check whether apparent findings are false positives.'},
  {title:'Prioritize',detail:'Prioritize supported findings with evidence, impact and remedies.'},
  {title:'Findings',detail:'Present actionable findings and remaining review limitations. Make changes only if requested.'}
 ],
 planning:[
  {title:'Constraints',detail:'Identify the objective, constraints and assumptions.'},
  {title:'Options',detail:'Compare plausible options and tradeoffs.'},
  {title:'Dependencies',detail:'Identify resources, dependencies and sequencing constraints.'},
  {title:'Risks',detail:'Simulate consequential risks and identify practical fallback options.'},
  {title:'Sequence',detail:'Provide a feasible sequence with clear acceptance criteria.'}
 ],
 general:[
  {title:'Scope and draft',detail:'Understand the request and produce a substantive first draft or baseline.'},
  {title:'Plan and challenge',detail:'Challenge the approach and resolve consequential assumptions.'},
  {title:'Execute and check',detail:'Carry out the task and check the result against the request.'},
  {title:'Refine',detail:'Check relevant edge cases and refine the result.'},
  {title:'Audit',detail:'Reconcile the result with the request and disclose material gaps.'}
 ]
}
// Merge adjacent stages to retain the whole lane when the user chooses fewer passes.
export function reviewStages(lane:Lane,total:number):readonly Stage[] {
  if(!isLane(lane)||!Number.isInteger(total)||total<2||total>5)throw new Error('Invalid lane or pass count.')
  const src=stages[lane]
  if(lane==='coding' && total===2) return [src[0],{title:'Test and diff',detail:'Complete any requested implementation not yet done. Test it against the request and inspect the diff; report unrun checks.'}]
  if(lane==='coding' && total===3) return [{title:'Inspect and plan',detail:'Inspect the requirements and code, establish a baseline and plan the authorized change.'},src[3],src[4]]
  if(lane==='coding' && total===4) return [{title:'Map baseline',detail:'Map requirements, runtime and baseline.'},src[2],src[3],src[4]]
  if(lane==='coding' && total===5) return [{title:'Map baseline',detail:'Map requirements, runtime and baseline.'},src[2],{title:'Build and test',detail:'Implement the authorized change and run relevant tests.'},{title:'Probe and revise',detail:'Probe edge cases, regressions and builds; revise as needed.'},src[4]]
  const result:Stage[]=[]
  for(let i=0;i<total;i++){
    const start=Math.floor(i*5/total),end=Math.floor((i+1)*5/total)
    const group=src.slice(start,end)
    result.push({title:group.map(x=>x.title).join(' / '),detail:group.map(x=>x.detail).join(' ')})
  }
  return result
}
export function assignmentFor(lane:Lane,total:number,nextPass:number):string {
  const stage=reviewStages(lane,total)[nextPass-1]
  if(!Number.isInteger(nextPass)||!stage)throw new Error('Invalid pass.')
  const focus=lane==='research'
    ? 'From prior findings derive 3–10 follow-up questions privately; pursue the most consequential via fresh searches or source checks when permitted.'
    : 'Use prior findings to target the most consequential unresolved issue.'
  return [nextPass===total?'Final pass.':'',stage.title+': '+stage.detail,
    nextPass>1?focus:'',
    'Challenge a plausible alternative or failure scenario with a thought experiment. Respect user scope and browsing preferences; do not repeat completed actions.',
    nextPass===total?'Reconcile the result with the original request and state material gaps.':''
  ].filter(Boolean).join(' ')
}

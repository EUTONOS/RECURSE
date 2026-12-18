/** Deterministic, sandbox-free RECURSE Lab functions. No code execution, file access or network. */
type Plain = Record<string, unknown>
type Transition = { from: string; to: string; event: string }
const sane = (x: unknown): x is Plain => !!x && typeof x === 'object' && !Array.isArray(x)
const own = (x: Plain, fields: string[]) => {if (Object.keys(x).some(k => !fields.includes(k))) throw Error('Unexpected field.')}
const tag = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 80 && /^[\p{L}\p{N} _./:-]+$/u.test(x)
const arr = (x: unknown, max: number): x is unknown[] => Array.isArray(x) && x.length <= max

export function analyzeFlow(input: unknown) {
  if (!sane(input)) throw Error('Provide a flow object.')
  own(input, ['states', 'start', 'transitions', 'unsafe', 'required'])
  if (!arr(input.states, 70) || !input.states.length || !input.states.every(tag) || !tag(input.start)) throw Error('Provide 1–70 named states and a start state.')
  const states = input.states as string[], names = new Set(states)
  if (names.size !== states.length || !names.has(input.start as string)) throw Error('States must be unique and include start.')
  if (!arr(input.transitions, 250)) throw Error('Provide up to 250 transitions.')
  const edges: Transition[] = input.transitions.map(value => {
    if (!sane(value)) throw Error('Invalid transition.')
    own(value, ['from','to','event'])
    if (!tag(value.from) || !tag(value.to) || !tag(value.event) || !names.has(value.from) || !names.has(value.to)) throw Error('A transition references an unknown state or event.')
    return { from: value.from, to: value.to, event: value.event }
  })
  for (const kind of ['unsafe', 'required'] as const) {
    const values=input[kind] ?? []
    if (!arr(values, 70) || !values.every((s: unknown) => tag(s) && names.has(s))) throw Error('Unknown '+kind+' state.')
  }
  const outgoing = new Map(states.map(s => [s, [] as Transition[]]))
  for (const e of edges) outgoing.get(e.from)!.push(e)
  const start = input.start as string
  const reached = new Map<string, {from: string | null; event: string | null}>([[start, {from:null,event:null}]])
  const queue=[start]
  for (let i=0; i<queue.length; i++) for(const e of outgoing.get(queue[i])!) if (!reached.has(e.to)) {
    reached.set(e.to,{from:e.from,event:e.event});queue.push(e.to)
  }
  function routeTo(target: string) {
    if (!reached.has(target)) return null
    const path: Transition[]=[]
    let current=target
    while (current !== start) {const step=reached.get(current)!;path.push({from:step.from!,to:current,event:step.event!});current=step.from!}
    return path.reverse()
  }
  const unreachable=states.filter(s=>!reached.has(s))
  const deadEnds=states.filter(s=>reached.has(s) && !outgoing.get(s)!.length)
  const conflicts = new Map<string, Set<string>>()
  for (const e of edges) {
    const k=JSON.stringify([e.from,e.event]); if(!conflicts.has(k))conflicts.set(k,new Set()); conflicts.get(k)!.add(e.to)
  }
  const ambiguous=[...conflicts].filter(([,targets])=>targets.size>1).map(([key,targets])=>({from:JSON.parse(key)[0],event:JSON.parse(key)[1],targets:[...targets]}))
  const unsafe=(input.unsafe as string[]|undefined ?? []).filter(s=>reached.has(s)).map(state=>({state,trace:routeTo(state)}))
  const uncovered=(input.required as string[]|undefined ?? []).filter(s=>!reached.has(s))
  const transitionTests=edges.slice(0,60).map(e=>({given:e.from,when:e.event,expect:e.to,reachable:reached.has(e.from),trace:routeTo(e.from)?.slice(0,12)??null}))
  return { states:states.length,transitions:edges.length,reached:queue,unreachable,deadEnds,ambiguous,unsafe,uncovered,transitionTests,transitionTestsOmitted:Math.max(0,edges.length-transitionTests.length),
    caution:'Graph coverage verifies only the supplied state model, not real software, guards, timing or side effects.' }
}

export function compareText(input: unknown) {
  if (!sane(input)) throw Error('Provide two texts.')
  own(input, ['before','after'])
  if (typeof input.before !== 'string' || typeof input.after !== 'string' || input.before.length>25000 || input.after.length>25000) throw Error('Each text must be at most 25,000 characters.')
  const a=input.before.split('\n'),b=input.after.split('\n')
  if(a.length>450||b.length>450)throw Error('Each text may contain at most 450 lines.')
  const n=a.length,m=b.length
  // Bottom-up LCS. Small bounded inputs make this predictable on Workers.
  const dp=Array.from({length:n+1},()=>new Uint16Array(m+1))
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i][j]=a[i]===b[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1])
  let i=0,j=0,add=0,del=0
  const edits:{kind:'+'|'-';oldLine?:number;newLine?:number;text:string}[]=[]
  while(i<n||j<m){
    if(i<n&&j<m&&a[i]===b[j]){i++;j++;continue}
    if(j<m&&(i===n||dp[i][j+1]>=dp[i+1][j])){add++;edits.push({kind:'+',newLine:j+1,text:b[j++]})}
    else {del++;edits.push({kind:'-',oldLine:i+1,text:a[i++]})}
  }
  return {identical:!add&&!del,added:add,removed:del,shown:edits.slice(0,100),omitted:Math.max(0,edits.length-100),
    caution:'Text-only line comparison; not a build, semantic code review, or visual/layout test.'}
}

const reader = {readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true}
export const labTools = [
  {name:'lab_analyze_flow',title:'Analyze a workflow',description:'Analyze a supplied finite state graph. Return reachable/unsafe/dead-end states, conflicting events and concrete transition test cases. Does not run the application.',inputSchema:{type:'object',additionalProperties:false,required:['states','start','transitions'],properties:{states:{type:'array',items:{type:'string'},maxItems:70},start:{type:'string'},transitions:{type:'array',maxItems:250,items:{type:'object',additionalProperties:false,required:['from','to','event'],properties:{from:{type:'string'},to:{type:'string'},event:{type:'string'}}}},unsafe:{type:'array',items:{type:'string'}},required:{type:'array',items:{type:'string'}}}},annotations:reader},
  {name:'lab_compare_text',title:'Compare text or code',description:'Exact bounded line comparison of two supplied text revisions. Reports added/removed lines without claiming that either version is correct.',inputSchema:{type:'object',additionalProperties:false,required:['before','after'],properties:{before:{type:'string',maxLength:25000},after:{type:'string',maxLength:25000}}},annotations:reader}
]
export function labCall(name: string, args: unknown) {
  if(name==='lab_analyze_flow')return analyzeFlow(args)
  if(name==='lab_compare_text')return compareText(args)
  throw Error('Unknown Lab tool.')
}

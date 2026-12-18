export const names = ["Medium", "High", "Extra High", "PRO", "Ultra"] as const;
export const standardNames=names.slice(0,4)
// Ultra is explicit and ends with two verification stages.
export function passCount(profile:unknown):number {
 const i=names.findIndex(name=>name===profile)
 return i<0?0:profile==='Ultra'?7:i+2
}
export const levels=['med','high','xhigh','pro']
export const fixedLevels=[...levels,'ultra']
export const persistentProfile='Persistent'
export const persistentAliases=['per','pers','persistent','persistence']
export const isPersistentMode=(mode:string)=>persistentAliases.includes(mode.toLowerCase())
export const stages = ["Draft", "Challenge", "Verify", "Stress test", "Final audit"];

// The picker is a ChatGPT control. Copy only the text to type after selection.
// Explicit auto disambiguates tasks such as "High school admissions".
const reserved=/^(auto|medium|med|high|xhigh|extra|pro|ultra|per|pers|persistent|persistence|resume)(?=$|[\s:,–—]|-\s)/i
export function afterSelection(mode:number,input:string){
  const body=input.trim()
  if(mode===-2)return {command:'resume',prompt:/^[a-f0-9]{32}$/i.test(body)?'resume '+body:''}
  const command=mode===0?(reserved.test(body)?'auto':''):mode===fixedLevels.length+1?'persistent':fixedLevels[mode-1]
  return {command,prompt:body?[command,body].filter(Boolean).join(' '):''}
}

// A local preview only; the reviewing agent determines the actual lane.
export function previewLane(input:string):import('./review-lanes.ts').Lane {
 const text=input.toLowerCase().trim()
 // Prioritize clearly stated primary outcomes over the subject of the request.
 if (/^(?:please\s+)?(?:review|audit|assess|evaluate|inspect)\b/.test(text) && !/\b(?:then|and)\s+(?:fix|implement|build|change|edit)\b/.test(text))return 'review'
 if (/^(?:please\s+)?(?:plan|design a plan|outline|propose a plan)\b/.test(text))return 'planning'
 if (/\b(debug|bug|error|crash|fails?|regression|timed.out|reproduce)\b/.test(text))return 'debugging'
 if (/\b(plan|strategy|schedule|roadmap|recover)\b/.test(text))return 'planning'
 if (/\b(research|sources?|guidance|latest|release notes|find)\b/.test(text))return 'research'
 if (/\b(build|code|implement|program|app|html)\b/.test(text))return 'coding'
 if (/\b(review|audit|check|verify|compare)\b/.test(text))return 'review'
 return 'general'
}

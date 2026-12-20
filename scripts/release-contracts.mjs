import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {route} from '../lib/reviews.ts'
import {dotDefaultInstruction} from '../lib/dot-default.ts'
import {released} from '../lib/update-notices.ts'
export const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
export async function inspect(){
 const call=async method=>(await(await route(new Request('https://synthetic.invalid/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method})}),undefined)).json()).result
 const d=await call('server/discover')
 return {plugin:{version:released.plugin,hash:digest([(await call('tools/list')).tools,d.instructions])},instructions:{version:released.instructions,hash:digest(dotDefaultInstruction)}}
}
export function requireBump(prior,now){
 if(!prior||!now)throw Error('Missing pinned baseline')
 for(const k of ['plugin','instructions']){
  if(!/^[a-f0-9]{64}$/.test(prior[k].hash)||!Number.isSafeInteger(prior[k].version)||prior[k].version<0||!Number.isSafeInteger(now[k].version))throw Error('Invalid release contract')
  if(now[k].hash!==prior[k].hash?now[k].version<=prior[k].version:now[k].version!==prior[k].version)throw Error('Release metadata mismatch: '+k)
 }
}
if(process.argv[1]?.endsWith('/release-contracts.mjs')){
 const now=await inspect()
 if(process.argv[2])requireBump(JSON.parse(readFileSync(process.argv[2],'utf8')),now)
 process.stdout.write(JSON.stringify(now,null,2)+'\n')
}

import {workspaceCall} from '../lib/workspace.ts'
import {studioUri} from './studio-ui.ts'
const reader={readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true}
const path='tools/studio.json'
export const studioTools=[{name:'studio_open',title:'Open RECURSE Studio',description:'Open a persistent, interactive design-review surface inside ChatGPT. The human may select a variant and edit notes, then press Done to save one versioned workspace file and request a new ChatGPT turn. The model does not wait inside this tool call. Requires an existing private RECURSE workspace project.',inputSchema:{type:'object',additionalProperties:false,required:['project_id'],properties:{project_id:{type:'string',pattern:'^[a-f0-9]{32}$',description:'ID of an existing owner-private RECURSE workspace project.'}}},_meta:{ui:{resourceUri:studioUri}},annotations:reader}]
export async function studioOpen(db:D1Database,owner:string,args:Record<string,unknown>){
 if(Object.keys(args).some(k=>k!=='project_id')||typeof args.project_id!=='string'||!/^[a-f0-9]{32}$/.test(args.project_id))throw Error('Invalid Studio project_id.')
 const id=args.project_id
 const {project}=await workspaceCall(db,owner,'workspace_list',{project_id:id}) as {project:{name:string}}
 let revision=0
 let document={version:1,title:project.name,variants:[{id:'A',title:'Option A',summary:'Keep the current approach'},{id:'B',title:'Option B',summary:'Explore an alternative'}],selected:'A',comment:''}
 try{
  const x=await workspaceCall(db,owner,'workspace_read',{project_id:id,path})
  if(!('file' in x)||!x.file||!('content' in x.file)||typeof x.file.content!=='string'||typeof x.file.revision!=='number')throw Error('Studio document could not be read.')
  const parsed=JSON.parse(x.file.content)
  if(parsed && parsed.version===1 && typeof parsed.title==='string' && parsed.title.length<=120 && Array.isArray(parsed.variants) && parsed.variants.length<=12 && parsed.variants.every((v:unknown)=>!!v&&typeof v==='object'&&typeof (v as any).id==='string'&&typeof (v as any).title==='string'&&typeof (v as any).summary==='string') && typeof parsed.selected==='string' && typeof parsed.comment==='string' && parsed.comment.length<=3000){
   document=parsed;revision=x.file.revision
  }else throw Error('Studio document has an unsupported schema; preserve and repair it rather than overwriting.')
 }catch(e){if(!(e instanceof Error)||!e.message.includes('file not found'))throw e}
 return {project_id:id,path,revision,document}
}

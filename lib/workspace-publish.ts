import {validWorkspacePath} from './workspace-contract.ts'

type Input = Record<string, unknown>
const identifier = {type:'string', pattern:'^[a-f0-9]{32}$'}
const project_id = {...identifier, description:'Project ID from workspace_list.'}
const deployment_id = {...identifier, description:'Immutable deployment ID from workspace_preview or workspace_deploy_status.'}
const expected_active = {type:'string', pattern:'^(?:[a-f0-9]{32})?$', description:'Current active deployment ID from status, or empty string when nothing has been published.'}
const schema = (properties:Input,required:string[])=>({type:'object',additionalProperties:false,properties,required})
const hints = {readOnlyHint:false,destructiveHint:false,openWorldHint:false,idempotentHint:true}
export const publicationTools = [
  {name:'workspace_preview',title:'Create runnable private preview',description:'For an explicit preview or publishing request, snapshot one saved self-contained HTML file at its exact revision. Returns an isolated, JavaScript-enabled private HTTPS preview URL. Inline CSS/JS and data assets only; no server code, external requests or same-origin storage. This creates a snapshot, not a publication or a gameplay test.',
   inputSchema:schema({project_id,path:{type:'string',description:'Saved HTML entry file, usually index.html.'},expected_revision:{type:'integer',minimum:1,description:'Exact file revision from workspace_list or workspace_read.'}},['project_id','path','expected_revision']),annotations:hints},
  {name:'workspace_publish',title:'Publish a private runnable project',description:'When the user explicitly asks to publish/play a workspace app, first create and validate its preview, then activate that exact deployment. Read workspace_deploy_status for expected_active, call this tool, check status again and return the verified live URL. Does not update another ChatGPT Site or make it public.',
   inputSchema:schema({project_id,deployment_id,expected_active},['project_id','deployment_id','expected_active']),annotations:{...hints,destructiveHint:true}},
  {name:'workspace_deploy_status',title:'Check private project deployments',description:'List exact saved preview/published versions and current live URL. Confirms the active snapshot in storage, not that browser interaction or app logic was tested. Use after publication and rollback.',
   inputSchema:schema({project_id},['project_id']),annotations:{...hints,readOnlyHint:true}},
  {name:'workspace_rollback',title:'Restore previously published version',description:'Only on an explicit rollback request, restore a previously published deployment of the same project. Read status first; pass its current active deployment ID. Retains all snapshots and preserves the stable live URL.',
   inputSchema:schema({project_id,deployment_id,expected_active},['project_id','deployment_id','expected_active']),annotations:{...hints,destructiveHint:true}}
]
export class PublishError extends Error {
  status:number
  constructor(message:string,status=400){super('Workspace '+message);this.status=status}
}
type ReleaseRow = {id:string,path:string,source_revision:number,bytes:number,sha256:string,created:number,published_at:number|null}
export type DeploymentVersion = {deployment_id:string,path:string,revision:number,bytes:number,sha256:string,created:number,published_at:number|null,preview_path:string,preview_url:string}
export type DeploymentStatus = {project_id:string,active_deployment:string|null,status:'not_published'|'published',live_path:string|null,live_url:string|null,deployments:DeploymentVersion[]}
function id(value:unknown){if(typeof value!=='string'||!/^[a-f0-9]{32}$/.test(value))throw new PublishError('requires a valid ID.');return value}
function fields(args:Input,...keys:string[]){if(Object.keys(args).some(k=>!keys.includes(k)))throw new PublishError('request has unexpected fields.')}
function link(origin:string,path:string){return origin?new URL(path,origin).href:path}
function version(row:ReleaseRow,origin:string):DeploymentVersion{
 const preview_path='/preview/'+row.id
 return {deployment_id:row.id,path:row.path,revision:row.source_revision,bytes:row.bytes,sha256:row.sha256,created:row.created,published_at:row.published_at,preview_path,preview_url:link(origin,preview_path)}
}
export async function deploymentStatus(db:D1Database,owner:string,project:string,origin:string):Promise<DeploymentStatus>{
 type Row={active_release:string|null}&(ReleaseRow|{id:null})
 const {results}=await db.prepare(`SELECT p.active_release,r.id,r.path,r.source_revision,r.bytes,r.sha256,r.created,r.published_at
  FROM workspace_projects p LEFT JOIN workspace_releases r ON p.id=r.project_id
  WHERE p.id=? AND p.owner=? ORDER BY r.created DESC,r.id`).bind(project,owner).all<Row>()
 if(!results.length)throw new PublishError('project not found.',404)
 const active=results[0].active_release
 const deployments=results.flatMap(r=>r.id===null?[]:[version(r as ReleaseRow,origin)])
 if(active&&!deployments.some(d=>d.deployment_id===active&&d.published_at!==null))throw new PublishError('publication record is inconsistent.',503)
 const live_path=active?'/play/'+project:null
 return {project_id:project,active_deployment:active,status:active?'published':'not_published',live_path,live_url:live_path?link(origin,live_path):null,deployments}
}
async function preview(db:D1Database,owner:string,args:Input,origin:string){
 fields(args,'project_id','path','expected_revision')
 const project=id(args.project_id),path=typeof args.path==='string'?args.path.normalize('NFC'):null,revision=args.expected_revision
 if(!validWorkspacePath(path)||!/\.html?$/i.test(path)||typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<1)throw new PublishError('requires a saved HTML entry path and positive expected_revision.')
 const saved=await db.prepare(`SELECT f.content,f.bytes,f.revision FROM workspace_files f JOIN workspace_projects p ON p.id=f.project_id
 WHERE p.id=? AND p.owner=? AND f.path=?`).bind(project,owner,path).first<{content:string,bytes:number,revision:number}>()
 if(!saved)throw new PublishError('file not found.',404)
 if(saved.revision!==revision)throw new PublishError('file revision changed. Read the latest file and retry.',409)
 if(!saved.content.trim())throw new PublishError('HTML entry is empty.')
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(saved.content))),x=>x.toString(16).padStart(2,'0')).join('')
 const deployment=crypto.randomUUID().replaceAll('-','')
 // Copy the actual stored revision atomically, with a unique snapshot per source revision.
 await db.prepare(`INSERT INTO workspace_releases (id,project_id,path,source_revision,bytes,sha256,created,content)
 SELECT ?,p.id,f.path,f.revision,f.bytes,?,?,f.content FROM workspace_files f JOIN workspace_projects p ON p.id=f.project_id
 WHERE p.id=? AND p.owner=? AND f.path=? AND f.revision=?
 ON CONFLICT(project_id,path,source_revision) DO NOTHING`).bind(deployment,hash,Date.now(),project,owner,path,revision).run()
 const snapshot=await db.prepare(`SELECT r.id,r.path,r.source_revision,r.bytes,r.sha256,r.created,r.published_at FROM workspace_releases r JOIN workspace_projects p ON p.id=r.project_id
 WHERE p.id=? AND p.owner=? AND r.path=? AND r.source_revision=?`).bind(project,owner,path,revision).first<ReleaseRow>()
 if(!snapshot||snapshot.sha256!==hash)throw new PublishError('source changed during preview; retry with the current revision.',409)
 return {deployment:version(snapshot,origin),status:'preview_ready',scope:'private_recurse',execution:'not_tested'}
}
async function activate(db:D1Database,owner:string,args:Input,origin:string,rollback:boolean){
 fields(args,'project_id','deployment_id','expected_active')
 const project=id(args.project_id),deployment=id(args.deployment_id),expected=args.expected_active===''?null:id(args.expected_active)
 const current=await deploymentStatus(db,owner,project,origin)
 const target=current.deployments.find(x=>x.deployment_id===deployment)
 if(!target||rollback&&target.published_at===null)throw new PublishError(rollback?'previously published version not found.':'preview not found.',404)
 if(current.active_deployment===deployment)return current
 if(current.active_deployment!==expected)throw new PublishError('active version changed. Check deployment status before retrying.',409)
 // D1 batch is transactional. A stale caller cannot overwrite a newer active version.
 const now=Date.now()
 const results=await db.batch([
   db.prepare(`UPDATE workspace_projects SET active_release=?,metadata_updated=? WHERE id=? AND owner=? AND active_release IS ?
     AND EXISTS(SELECT 1 FROM workspace_releases WHERE id=? AND project_id=? ${rollback?'AND published_at IS NOT NULL':''})`).bind(deployment,now,project,owner,expected,deployment,project),
   db.prepare(`UPDATE workspace_releases SET published_at=coalesce(published_at,?) WHERE id=? AND project_id=?
     AND EXISTS(SELECT 1 FROM workspace_projects WHERE id=? AND owner=? AND active_release=?)`).bind(now,deployment,project,project,owner,deployment)
 ])
 const result=await deploymentStatus(db,owner,project,origin)
 if(!results[0].meta.changes&&result.active_deployment!==deployment)throw new PublishError('active version changed. Check deployment status before retrying.',409)
 if(result.active_deployment!==deployment)throw new PublishError('active version changed after publication. Check deployment status.',409)
 return result
}
export async function publicationCall(db:D1Database,owner:string,name:string,args:Input,origin:string){
 if(!owner?.trim())throw new PublishError('requires sign-in.',401)
 switch(name){
 case 'workspace_preview':return preview(db,owner,args,origin)
 case 'workspace_publish':return activate(db,owner,args,origin,false)
 case 'workspace_rollback':return activate(db,owner,args,origin,true)
 case 'workspace_deploy_status':fields(args,'project_id');return deploymentStatus(db,owner,id(args.project_id),origin)
 default:throw new PublishError('operation not supported.')
 }
}

// The application runs with an opaque origin, no network APIs, no external resources,
// no form submission, no popups/top navigation, and no access to RECURSE's DOM or cookies.
// Browser sandbox does not make intentionally hostile code safe: only run reviewed files.
export const runtimePolicy="sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
const wrapperPolicy="default-src 'none'; frame-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
function web(body:string,status:number,policy=wrapperPolicy){
 return new Response(body,{status,headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':policy,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()'}})
}
function escaped(s:string){return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')}
export async function publicationRoute(req:Request,db:D1Database|undefined,owner:string|null){
 const path=new URL(req.url).pathname,m=path.match(/^\/(play|preview)\/([a-f0-9]{32})(\/content)?$/)
 if(req.method!=='GET')return web('Method not allowed.',405)
 if(!owner)return web('Sign in to open this private project.',401)
 if(!m)return web('Project not found.',404)
 if(!db)return web('Project storage unavailable.',503)
 try{
  const [_,kind,key,content]=m
  // Stable links are resolved to an immutable release before a frame is rendered;
  // no race can change the content between loading the wrapper and the iframe.
  const row=kind==='play'
   ?await db.prepare(`SELECT r.id,p.name FROM workspace_projects p JOIN workspace_releases r ON p.active_release=r.id AND r.project_id=p.id
    WHERE p.owner=? AND p.id=? AND r.published_at IS NOT NULL`).bind(owner,key).first<{id:string,name:string}>()
   :await db.prepare(`SELECT r.id,p.name FROM workspace_releases r JOIN workspace_projects p ON p.id=r.project_id
    WHERE p.owner=? AND r.id=?`).bind(owner,key).first<{id:string,name:string}>()
  if(!row)return web('Project or deployment not found.',404)
  if(content){
   // Content is served only via its immutable preview ID (including direct visits).
   if(kind!=='preview')return web('Use the project player URL.',404)
   const file=await db.prepare(`SELECT r.content FROM workspace_releases r JOIN workspace_projects p ON p.id=r.project_id
    WHERE p.owner=? AND r.id=?`).bind(owner,row.id).first<{content:string}>()
   if(!file)return web('Deployment not found.',404)
   return web(file.content,200,runtimePolicy)
  }
  return web(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${escaped(row.name)}</title><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#050910}iframe{display:block;width:100%;height:100%;border:0}</style></head><body><iframe title="${escaped(row.name)}" sandbox="allow-scripts" referrerpolicy="no-referrer" allow="autoplay; fullscreen" src="/preview/${row.id}/content"></iframe></body></html>`,200)
 }catch{return web('Project storage unavailable.',503)}
}

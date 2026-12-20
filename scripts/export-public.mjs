/**
 * Create a source-only release from the exact committed tree.
 * No .git history, runtime state, credentials or deployed project ID.
 * This is intentionally conservative; inspect the output before sharing.
 */
import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync,rmSync,realpathSync} from 'node:fs'
import {dirname,resolve,relative,isAbsolute,sep} from 'node:path'
import {fileURLToPath} from 'node:url'

const rootFiles=new Set(['.gitignore','.npmrc','README.md','SECURITY.md','LICENSE','LICENSE.md','NOTICE','TRADEMARKS.md','package.json','package-lock.json','components.json','cloudflare-env.d.ts','drizzle.config.ts','eslint.config.mjs','next.config.ts','postcss.config.mjs','tsconfig.json','vite.config.ts'])
const folders=new Set(['app','components','db','docs','drizzle','examples','hooks','lib','public','scripts','tests','tools','vendor','worker'])
const sensitivePath=/(?:^|\/)(?:\.git|\.env[^/]*|\.dev\.vars[^/]*|\.wrangler|\.sites-runtime|node_modules|\.next|\.vinext|\.codex|\.agents|outputs|credentials(?:\.json)?|secrets(?:\.json)?)(?:\/|$)|\.(?:pem|key|p12|pfx|sqlite3?|db|log)$/i
const privateValue=/(?:appg(?:prj|ver)_[a-z0-9]{24,}|plugin_asdk_app_sites_[a-z0-9]{24,}|https?:\/\/[a-z0-9.-]+\.chatgpt\.site(?:[\/:?#\s]|$)|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{35,}|sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{30,}|(?:_authToken|api[_-]?key|client[_-]?secret)\s*[=:]\s*["']?[A-Za-z0-9_-]{24,})/i
export function publicPath(path){
 if(typeof path!=='string'||isAbsolute(path)||path.includes('\\')||path.split('/').some(part=>!part||part==='.'||part==='..')||sensitivePath.test(path))throw new Error('Unexpected or sensitive tracked path: '+path)
 if(path==='.github/workflows/release-candidate.yml'||path==='.openai/hosting.json'||rootFiles.has(path)||folders.has(path.split('/')[0])&&path.includes('/'))return path
 throw new Error('Track or review this path explicitly before export: '+path)
}
export function publicManifest(input){
 const config=JSON.parse(input)
 if(!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).some(key=>!['project_id','d1','r2','capabilities'].includes(key))||config.d1!=='DB'||config.r2!==null||JSON.stringify(config.capabilities)!=='["mcp"]')throw new Error('Unexpected hosting manifest. Review the deployment binding before release.')
 return JSON.stringify({d1:'DB',r2:null,capabilities:['mcp']},null,2)+'\n'
}
export function scanPublicFile(path,bytes){
 publicPath(path)
 if(privateValue.test(Buffer.from(bytes).toString('utf8')))throw new Error('Potential private deployment identifier or credential in '+path)
}
function git(root,args){return execFileSync('git',['-C',root,...args],{maxBuffer:32*1024*1024})}
export function exportPublic(destination,from=process.cwd()){
 if(!destination)throw new Error('Provide a new destination directory outside the source checkout.')
 const root=realpathSync(git(from,['rev-parse','--show-toplevel']).toString().trim())
 const requested=resolve(destination)
 const target=resolve(realpathSync(dirname(requested)),requested.split(sep).at(-1))
 const rel=relative(root,target)
 if(!rel||(!rel.startsWith('..'+sep)&&rel!=='..'&&!isAbsolute(rel)))throw new Error('Destination must be outside the source checkout.')
 if(git(root,['status','--porcelain']).length)throw new Error('Commit the reviewed release candidate before exporting.')
 const files=[]
 for(const record of git(root,['ls-tree','-r','-z','HEAD']).toString('utf8').split('\0').filter(Boolean)){
  const match=/^(100644|100755) blob ([0-9a-f]+)\t(.+)$/.exec(record)
  if(!match)throw new Error('Release tree contains a non-regular file or unusual path.')
  const [,mode,object,path]=match
  publicPath(path)
  let bytes=git(root,['cat-file','blob',object])
  if(path==='.openai/hosting.json')bytes=Buffer.from(publicManifest(bytes.toString('utf8')))
  scanPublicFile(path,bytes)
  files.push({path,bytes,mode:mode==='100755'?0o755:0o644})
 }
 if(!files.some(f=>f.path==='.openai/hosting.json')||!files.some(f=>f.path==='README.md'))throw new Error('Source template is incomplete.')
 mkdirSync(target) // Must be a NEW folder; never overwrite a previous release.
 try{
  for(const {path,bytes,mode} of files){const file=resolve(target,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,bytes,{mode,flag:'wx'})}
 }catch(error){rmSync(target,{recursive:true,force:true});throw error}
 return {path:target,files:files.length}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const result=exportPublic(process.argv[2]);console.log('Public candidate prepared:',result.path,'('+result.files+' files). Review it, confirm licensing and test a fresh private installation before sharing.')}
 catch(error){console.error('Public export stopped:',error.message);process.exitCode=1}
}

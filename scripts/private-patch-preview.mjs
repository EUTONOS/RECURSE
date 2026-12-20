// Offline, read-only. Never copies a repo, applies a patch, or publishes.
import {execFileSync,spawnSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
const sha=x=>/^[a-f0-9]{40}$/.test(x)
const permitted=x=>/^(lib|tools|app|components|worker|hooks|tests)\/[a-zA-Z0-9_./-]+\.(ts|tsx|mts|mjs|css)$/.test(x)&&!x.split('/').some(v=>v==='..'||v==='.')
export function preview(pub,site,from,to,siteBase){
 if(![from,to,siteBase].every(sha))throw Error('Full pinned SHA required')
 const git=(cwd,...args)=>execFileSync('git',['-C',cwd,...args],{maxBuffer:24*1024*1024,stdio:['ignore','pipe','pipe']})
 if(git(site,'rev-parse','HEAD').toString().trim()!==siteBase||git(site,'status','--porcelain','--untracked-files=all').length)throw Error('Private target moved or is dirty')
 git(pub,'merge-base','--is-ancestor',from,to)
 const blob=(repo,commit,path)=>git(repo,'ls-tree','-z',commit,'--',path).toString().split('\t')[0]
 const paths=git(pub,'diff','--no-renames','--name-only','-z',from,to,'--').toString().split('\0').filter(Boolean)
 const included=[],manual=[]
 for(const p of paths){
  if(!permitted(p)){manual.push(p);continue}
  const source=blob(pub,from,p),latest=blob(pub,to,p),target=blob(site,siteBase,p)
  if(source!==target||!/^100644 blob [a-f0-9]{40}$/.test(latest)){manual.push(p);continue}
  included.push(p)
 }
 const patch=included.length?git(pub,'diff','--no-ext-diff','--no-textconv','--full-index','--no-renames',from,to,'--',...included).toString():''
 if(patch){const r=spawnSync('git',['-C',site,'apply','--check','--index','-'],{input:patch,encoding:'utf8'});if(r.status!==0)throw Error('Patch failed dry run')}
 return {from,to,siteBase,included,manual,patch}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const [pub,site,from,to,siteBase]=process.argv.slice(2);process.stdout.write(JSON.stringify(preview(pub,site,from,to,siteBase),null,2)+'\n')}

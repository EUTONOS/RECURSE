// Producer: native GitHub Actions push event, not an internet-facing receiver. No token or deploy action.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s)&&!/^0+$/.test(s);
export function candidate(c,event,git){
 if(c.repo!=='EUTONOS/RECURSE'||c.event!=='push'||c.ref!=='refs/heads/main'||c.protected!=='true'||event.ref!==c.ref||event.repository?.full_name!==c.repo||event.repository?.default_branch!=='main'||event.forced!==false||event.deleted!==false||!sha(event.before)||!sha(event.after)||event.after!==c.sha||git('head')!==c.sha)throw Error('Untrusted or stale source');
 git('ancestor',event.before,event.after)
 const files=git('files',event.before,event.after).filter(Boolean);
 const permitted=p=>/^(lib|tools|app|components|worker|hooks|tests)\/[a-zA-Z0-9_./-]+\.(ts|tsx|mts|mjs|css)$/.test(p)&&!p.split('/').some(x=>x==='..'||x==='.');
 return {format:1,source:c.repo,ref:c.ref,base:event.before,head:c.sha,mode:'review-only',files:files.map(path=>{
   if(!permitted(path))return {path,review:'manual-only'};
   const blob=git('blob',event.after,path);return blob===null?{path,review:'manual-only'}:{path,review:'candidate',sha256:createHash('sha256').update(blob).digest('hex')};
 })};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 const env=process.env;
 const run=(...a)=>execFileSync('git',a,{maxBuffer:16*1024*1024});
 const out=candidate({repo:env.GITHUB_REPOSITORY,event:env.GITHUB_EVENT_NAME,ref:env.GITHUB_REF,protected:env.GITHUB_REF_PROTECTED,sha:env.GITHUB_SHA},JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8')),(op,a,b)=>{
   if(op==='head')return run('rev-parse','HEAD').toString().trim();
   if(op==='ancestor')return run('merge-base','--is-ancestor',a,b);
   if(op==='files')return run('diff','--name-only','--no-renames','-z',a,b,'--').toString().split('\0');
   if(!run('ls-tree','-z',a,'--',b).toString().startsWith('100644 blob '))return null;
   return run('show',a+':'+b);
 });
 writeFileSync('recurse-candidate.json',JSON.stringify(out,null,2)+'\n',{flag:'wx'});
}

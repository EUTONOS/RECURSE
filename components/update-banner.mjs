import {createElement as h,useEffect,useState} from 'react'
export function UpdateBanner({versions}){
 const [feed,setFeed]=useState(null)
 useEffect(()=>{const c=new AbortController();fetch('/api/release-status',{signal:c.signal,credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(v=>{if(v&&!c.signal.aborted)setFeed(v)}).catch(()=>{});return()=>c.abort()},[])
 const parts=[]
 if(versions.plugin>0)parts.push('Plugin contract v'+versions.plugin+' is active on this server. Your client version is not visible here. If it is older, refresh the RECURSE plugin.')
 if(versions.instructions>0)parts.push('Optional instruction template v'+versions.instructions+' is available. Compare it with your own instructions before changing anything.')
 const c=feed?.candidate,valid=c&&typeof c.head==='string'&&/^[0-9a-f]{40}$/.test(c.head)
 if(feed){
   if(valid){const newer=c.plugin>versions.plugin||c.instructions>versions.instructions
   parts.push((feed.status==='observed'?'Last GitHub check: ':feed.status==='regressed'?'GitHub release numbers moved backward. Keeping the last accepted check: ':'GitHub check unavailable or in progress. Last successful check: ')+c.head.slice(0,9)+' (plugin v'+c.plugin+', template v'+c.instructions+'). '+(newer?'Newer contract detected; not installed here.':'This compares contract versions, not installed code or client versions.'))}
   else parts.push('No verified GitHub release metadata yet. RECURSE still works on the installed release.')}
 if(!parts.length)return null
 return h('aside',{className:'panel inside','aria-label':'RECURSE release updates'},h('strong',null,'RECURSE updates'),...parts.map(x=>h('p',{key:x},x)),h('a',{href:'#setup'},'Review setup and instructions'))
}

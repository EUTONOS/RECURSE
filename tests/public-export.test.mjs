import {test} from 'node:test'
import assert from 'node:assert/strict'
import {publicManifest,publicPath,scanPublicFile} from '../scripts/export-public.mjs'

test('source release manifest omits existing Site identity',()=>{
 const result=JSON.parse(publicManifest(JSON.stringify({project_id:'synthetic-source',d1:'DB',r2:null,capabilities:['mcp']})))
 assert.deepEqual(result,{d1:'DB',r2:null,capabilities:['mcp']})
 assert.throws(()=>publicManifest(JSON.stringify({...result,custom:'unknown'})),/Unexpected/)
 assert.throws(()=>publicManifest(JSON.stringify({...result,d1:'wrong'})),/Unexpected/)
})
test('public source allowlist rejects runtime and sensitive paths',()=>{
 for(const path of ['.env','app/.env.local','../../tmp/secret','app\\unsafe','docs/secret.pem','lib/.wrangler/state/config','node_modules/anything','unknown/extra.txt','public/database.sqlite','skills/eutonos-recurse/SKILL.md'])assert.throws(()=>publicPath(path),/Unexpected|Track/)
 for(const path of ['.openai/hosting.json','README.md','app/page.tsx','public/logo.png','docs/SETUP.md','tools/lab.ts','tools/studio-ui.ts'])assert.equal(publicPath(path),path)
})
test('guard detects synthetic deployment IDs, private hosts and credential patterns',()=>{
 const candidates=['appg'+'prj_'+'a'.repeat(32),'https://'+'private-example'+'.chatgpt'+'.site/','gh'+'p_'+'x'.repeat(36)]
 for(const candidate of candidates)assert.throws(()=>scanPublicFile('docs/notes.md',Buffer.from(candidate)),/Potential private/)
 assert.doesNotThrow(()=>scanPublicFile('docs/SETUP.md',Buffer.from('https://chatgpt.com/')))
})

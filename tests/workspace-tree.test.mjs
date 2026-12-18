import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceTree} from '../lib/workspace-tree.ts'
test('folder tree preserves exact paths, groups nested files and sorts folders first', () => {
 const file = path => ({path,revision:1,updated:1,bytes:0})
 const files = ['src/a.js','assets/icon.txt','README.md','src/ui/menu.ts','src/ui/b.ts','src/z.js'].map(file)
 const tree = workspaceTree(files)
 assert.deepEqual(tree.folders.map(f=>f.name),['assets','src'])
 assert.deepEqual(tree.files.map(f=>f.path),['README.md'])
 assert.equal(tree.folders[1].folders[0].path,'src/ui')
 assert.deepEqual(tree.folders[1].folders[0].files.map(f=>f.path), ['src/ui/b.ts','src/ui/menu.ts'])
 assert.deepEqual(tree.folders[1].files.map(f=>f.path), ['src/a.js','src/z.js'])
 assert.deepEqual(workspaceTree([]),{name:'',path:'',folders:[],files:[]})
})

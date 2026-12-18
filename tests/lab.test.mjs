import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeFlow, compareText } from '../tools/lab.ts'
const flow={states:['start','saved','done','unreachable'],start:'start',transitions:[{from:'start',to:'saved',event:'save'},{from:'saved',to:'done',event:'finish'}],unsafe:['done'],required:['unreachable']}
test('flow finds dead ends, unreachable requirements and shortest trace',()=>{const x=analyzeFlow(flow);assert.deepEqual(x.unreachable,['unreachable']);assert.deepEqual(x.uncovered,['unreachable']);assert.deepEqual(x.deadEnds,['done']);assert.deepEqual(x.unsafe[0].trace.map(t=>t.event),['save','finish']);assert.equal(x.transitionTests.length,2)})
test('flow rejects invented states and ambiguous events are reported',()=>{assert.throws(()=>analyzeFlow({...flow,start:'bad'}));const x=analyzeFlow({...flow,transitions:[...flow.transitions,{from:'start',to:'done',event:'save'}]});assert.equal(x.ambiguous[0].event,'save')})
test('text diff has exact bounded edits',()=>{const x=compareText({before:'one\ntwo\nthree',after:'one\n2\nthree'});assert.equal(x.added,1);assert.equal(x.removed,1);assert.equal(x.identical,false);assert.equal(compareText({before:'a',after:'a'}).identical,true)})
test('rejects oversized and untrusted structures',()=>{assert.throws(()=>compareText({before:'x'.repeat(25001),after:''}));assert.throws(()=>analyzeFlow({...flow,extra:'inject'}));assert.throws(()=>compareText({before:'a',after:'b',unknown:true}))})

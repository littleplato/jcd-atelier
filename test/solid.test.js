import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluateGroups} from '../src/solid.js'

// Simple extrusions keep the Boolean tests independent of proprietary files.
function block(id,left,right,width=1,height=1){
  const vertices=[]
  for(const z of [0,height])for(const [x,y] of [[left,0],[right,0],[right,width],[left,width]])vertices.push(x,y,z)
  return {id,offset:id+10,layout:0,source:'Gold',parents:[1],nu:2,nv:4,u:2,v:4,cu:0,cv:1,
    position:new Float32Array(vertices),index:new Uint16Array()}
}
function group(offset,op,children=2){return {offset,op,children,layer:0,flags:0}}
test('ordered solid operations respect overlapping stock and cap planar ends',async()=>{
  for(const [op,volume] of [[2,4],[3,1],[4,2]]){
    const a=block(0,0,3),b=block(1,2,4)
    const groups=[group(1,op)]
    // Pure collections stay separate. Exercise union inside a cut.
    const surfaces=[a,b]
    if(op===2){
      groups.push(group(2,4))
      a.parents.push(2);b.parents.push(2)
      surfaces.push(block(2,5,7))
    }
    const {failed,solids:[result]}=await evaluateGroups({groups,surfaces})
    assert.deepEqual(failed,[])
    assert.ok(Math.abs(result.volume-volume)<1e-6)
    assert.equal(result.normal.length,result.position.length)
    assert.ok(result.index.every(i=>i<result.position.length/3))
    assert.ok(surfaces.every(s=>s.consumed))
  }
})
test('overlapping copies in different operations do not erase the cut',async()=>{
  const surfaces=[block(0,0,4),block(1,1,2),block(2,1,2)]
  surfaces[1].parents.push(2)
  surfaces[2].parents.push(2)
  const {solids:[result]}=await evaluateGroups({groups:[group(1,4),group(2,2)],surfaces})
  assert.equal(result.volume,3)
})
test('incomplete groups, open sheets and distinct components preserve their grids',async()=>{
  for(const g of [group(1,4,3),group(1,2),group(1,4),group(1,7)]){
    const surfaces=[block(0,0,3),block(1,2,4)]
    if(g.op===4&&g.children===2)surfaces[1].cv=0
    const {solids,failed}=await evaluateGroups({groups:[g],surfaces})
    assert.equal(solids.length,0)
    assert.equal(failed.length,g.op===4&&g.children===2?1:0)
    assert.ok(surfaces.every(s=>!s.consumed))
  }
})

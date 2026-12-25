import test from 'node:test'
import assert from 'node:assert/strict'
import {fitFacets,previewFacets} from '../src/facets.js'
import {opticsStudio} from '../src/optics.js'

// Elliptical sections around a horizontal axis, offset from world origin.
function stone(scale=1){
  const nu=32,nv=9,position=new Float32Array(3*nu*nv)
  for(let i=0;i<nu;i++){
    const a=2*Math.PI*i/nu
    for(let j=0;j<nv;j++){
      const r=[0,.58,.96,1,.97,.74,.5,.25,0][j]
      position.set([120+scale*(1-j/8),10+scale*r*Math.sin(a),-20+scale*r*1.35*Math.cos(a)],3*(i*nv+j))
    }
  }
  return {position,nu,nv,cu:1,cv:0}
}

test('optics fit the stone in local units and leave the grid intact',()=>{
  for(const scale of [.5,2,8]){
    const s=stone(scale), copy=s.position.slice()
    const {planes,depth,origin}=fitFacets(s)
    assert.deepEqual(s.position,copy)
    assert.ok(Math.abs(depth-scale)<1e-6)
    assert.ok(Math.hypot(origin.x-120-scale*5/8,origin.y-10,origin.z+20)<1e-6)
    assert.equal(planes.length,73)
    for(const {x,y,z,w} of planes){
      assert.ok(Math.abs(Math.hypot(x,y,z)-1)<1e-6)
      assert.ok(Number.isFinite(w)&&w>0)
    }
  }
  assert.equal(previewFacets().planes.length,73)
})

test('incomplete and degenerate grids use ordinary materials',()=>{
  const s=stone()
  for(const partial of [{cu:0},{cv:1},{nv:5},{position:s.position.slice(1)},{position:new Float32Array(s.position.length)}])
    assert.equal(fitFacets({...s,...partial}),null)
  s.position[1]+=2
  assert.equal(fitFacets(s),null)
})

test('changing a stone updates its optics independently and onyx stays opaque',()=>{
  const studio=opticsStudio(null)
  const s={...stone(),finish:'Diamond',id:1}
  const a=studio.get(s,2.42), b=studio.get({...s,id:2},2.42)
  s.finish='Emerald'
  assert.equal(studio.get(s,1.58),a)
  assert.equal(a.uniforms.eta.value,1.58)
  assert.equal(b.uniforms.eta.value,2.42)
  assert.ok(a.uniforms.gain.value<b.uniforms.gain.value)
  assert.ok(a.uniforms.spread.value<b.uniforms.spread.value)
  assert.equal(studio.get({...s,finish:'Onyx'}),null)
  studio.strength(0)
  assert.equal(studio.get(s,1.58),null)
  studio.clear()
})

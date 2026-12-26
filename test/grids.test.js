import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {decode} from '../src/decode.js'
import {convert} from '../src/convert.js'
import {basis} from '../src/spline.js'
import {fitFacets} from '../src/facets.js'
import {isStone} from '../src/targets.js'
import {Box3,Vector3,Mesh,MeshBasicMaterial,DoubleSide,BufferGeometry,BufferAttribute,Raycaster} from 'three'

const folder = process.env.JCD_DIR || 'fixtures'
const files = existsSync(folder) ? readdirSync(folder) : []
const read = f=>Uint8Array.from(readFileSync(f)).buffer
function quad() {
  const b=new ArrayBuffer(16+145+4+64+58+1), bytes=new Uint8Array(b), v=new DataView(b)
  bytes.set(new TextEncoder().encode('SILKIDEASIGN0100:'))
  v.setUint32(17,3,true); v.setUint32(161,4,true)
  for(let i=0;i<4;i++) {
    v.setFloat32(165+i*16,i>>1,true)
    v.setFloat32(169+i*16,i%2,true)
  }
  v.setUint32(229,2,true); v.setUint32(233,2,true)
  bytes[bytes.length-1]=35
  return b
}
test('open bilinear patch is evaluated from its own controls', async()=>{
  const b=quad()
  new DataView(b).setFloat32(165,4.125,true)
  const {surfaces:[s]}=await convert(b)
  assert.equal(s.position[0],4.125)
  assert.equal(s.position.at(-1),-1)
  assert.equal(s.cu+s.cv,0)
})
test('periodic and clamped bases sum to one',()=>{
  for (const n of [2,3,7,23]) for(const c of [0,1]) for(const row of basis(n,c,53))
    assert.ok(Math.abs(row.reduce((s,[,x])=>s+x,0)-1)<1e-12)
})
test('bad input never falls back to a sample or partial geometry',async()=>{
  assert.throws(()=>decode(new ArrayBuffer(0)),/Unsupported/)
  for(let i=16;i<quad().byteLength;i++) assert.throws(()=>decode(quad().slice(0,i)))
  for(const [p,v] of [[17,82],[157,5000],[161,0xffffffff],[165,0x7fc00000],[177,2],[229,3],[245,3]]) {
    const b=quad();new DataView(b).setUint32(p,v,true)
    assert.throws(()=>decode(b))
  }
  await assert.rejects(convert(quad().slice(0,100)),/Truncated/)
})
for(const [prefix,n,controls,tris,count] of [
  ['onyx',13,1440,126464,2],['earring',2388,105434,2982870,6],['ring',2388,106226,3056202,6]
]) {
  const name=files.find(f=>f===prefix+'.jcd')
  test(prefix,{skip:!name},async()=>{
    const doc=await convert(read(folder+'/'+name))
    assert.equal(doc.surfaces.length,n);assert.equal(doc.controls,controls)
    assert.equal(doc.triangles,tris);assert.equal(doc.ranges.length,count)
    for(const s of doc.surfaces){
      assert.ok(s.position.every(Number.isFinite))
      assert.ok(s.index.length>0 && s.index.every(x=>x<s.position.length/3))
    }
    if(n===13) assert.deepEqual(doc.surfaces.filter(s=>s.preview).map(s=>s.offset),[0x1e5f,0x2b19,0x397a,0x464d])
    else {
      assert.deepEqual(doc.ignored,{'5':35,'99':484})
      assert.equal(doc.surfaces.filter(s=>s.auxiliary).length,1936)
      const stones=doc.surfaces.filter(isStone)
      assert.equal(stones.length,6)
      for(const s of stones)assert.equal(fitFacets(s)?.planes.length,73)
      assert.deepEqual(doc.failed,[])
      assert.equal(doc.solids.length,30)
      for(const s of doc.solids){
        assert.ok(s.inputs.every(i=>doc.surfaces[i].consumed))
        assert.ok(s.position.every(Number.isFinite)&&s.normal.every(Number.isFinite))
        assert.ok(s.index.every(i=>i<s.position.length/3))
      }
      const bezels=doc.solids.filter(s=>s.role==='Bezel').sort((a,b)=>a.layout-b.layout)
      assert.equal(bezels.length,6)
      for(const [i,s] of bezels.entries()){
        const bounds=new Box3().setFromArray(s.position),size=bounds.getSize(new Vector3())
        const stone=new Box3().setFromArray(stones.find(x=>x.layout===i).position)
        assert.ok(size.x>stone.max.x-stone.min.x && size.z>stone.max.z-stone.min.z)
        const raw=s.inputs.map(id=>doc.surfaces[id]).find(x=>x.cu&&x.cv)
        const original=new Box3().setFromArray(raw.position)
        assert.ok(original.getSize(new Vector3()).distanceTo(size)<.01)
      }
      // Check through an opening and through a post in the same gallery.
      const bezel=bezels[0],geometry=new BufferGeometry()
      geometry.setAttribute('position',new BufferAttribute(bezel.position,3))
      geometry.setIndex(new BufferAttribute(bezel.index,1))
      const mesh=new Mesh(geometry,new MeshBasicMaterial({side:DoubleSide}))
      const ray=x=>new Raycaster(new Vector3(x,12.5,20),new Vector3(0,0,-1)).intersectObject(mesh).length
      assert.equal(ray(1.5),0)
      assert.ok(ray(0)>0)
      if(prefix==='ring'){
        const [width,thickness]=doc.surfaces.find(s=>s.section).section
        assert.ok(Math.abs(width-1.8)<.02&&Math.abs(thickness-1.5)<.01)
      }
    }
  })
}
const prev=process.env.REFERENCE_GLB
test('compare every source surface to prior onyx GLB in metres',{skip:!prev}, async()=>{
  const bin=readFileSync(prev),len=bin.readUInt32LE(12), json=JSON.parse(bin.toString('utf8',20,20+len))
  const doc=await convert(read(folder+'/onyx.jcd'))
  let error=0
  for(const [i,s] of doc.surfaces.entries()){
    const prim=json.meshes[i].primitives[0]
    assert.equal(json.nodes[i].extras.sourceOffset,s.offset)
    const start=a=>28+len+json.bufferViews[json.accessors[a].bufferView].byteOffset
    const p=start(prim.attributes.POSITION), f=start(prim.indices)
    assert.equal(json.accessors[prim.attributes.POSITION].count*3,s.position.length)
    assert.equal(json.accessors[prim.indices].count,s.index.length)
    s.index.forEach((v,j)=>assert.equal(v,bin.readUInt32LE(f+j*4)))
    s.position.forEach((v,j)=>error=Math.max(error,Math.abs(v/1000-bin.readFloatLE(p+j*4))))
  }
  console.log('Max absolute coordinate delta (mm)',error*1000)
  assert.ok(error<4e-9)
})
test('nested group, separate layer, duplicate and second layout',async()=>{
  const header=new Uint8Array(quad()).slice(0,16)
  const group=Buffer.alloc(211)
  group[0]=58;group.writeUInt32LE(32,1);group.writeUInt16LE(2,209)
  const surface=Buffer.from(quad()).subarray(16,-1)
  surface.writeUInt16LE(9,7)
  const moved=Buffer.from(surface)
  for(let i=0;i<4;i++)moved.writeFloatLE(20+(i>>1),149+16*i)
  const data=Buffer.concat([header,group,surface,surface,Buffer.from('%'),moved,Buffer.from('#')])
  const d=await convert(Uint8Array.from(data).buffer)
  assert.equal(d.surfaces.length,3)
  assert.equal(d.ranges.length,2)
  assert.deepEqual(d.surfaces.map(s=>s.preview),[true,false,true])
  assert.equal(d.surfaces[1].layer,9)
  assert.deepEqual(d.surfaces[0].parents,[16])
  assert.equal(d.onyx,false)
})
test('periodicity follows stored flags for grids unrelated to the ring',async()=>{
  for(const [u,v,cu,cv] of [[5,7,0,1],[9,5,1,0],[6,7,1,1]]){
    const fixture=Buffer.alloc(165+u*v*16+59)
    Buffer.from(quad()).copy(fixture,0,0,165)
    fixture.writeUInt32LE(u*v,161)
    let p=165
    for(let i=0;i<u;i++)for(let j=0;j<v;j++){
      fixture.writeFloatLE(i,p);fixture.writeFloatLE(j,p+4);fixture.writeFloatLE(i*j*.1,p+8);p+=16
    }
    for(const [off,x] of [[0,u],[4,v],[16,cu],[36,cv]])fixture.writeUInt32LE(x,p+off)
    fixture[p+58]=35
    const {surfaces:[s]}=await convert(Uint8Array.from(fixture).buffer)
    assert.equal(s.cu,cu);assert.equal(s.cv,cv)
    assert.ok(s.position.every(Number.isFinite))
    assert.ok(s.index.every(k=>k<s.position.length/3))
  }
})

import init from 'manifold-3d'
import {isStone} from './targets.js'

let engine
export async function geometryEngine(){
  if(!engine)engine=init().then(m=>{m.setup();return m})
  return engine
}

// Form a solid only from periodic grids. Close planar end loops using
// their own boundary samples. A loop folded back on itself is a seam.
export function solid(m,s){
  const {nu,nv,cu,cv,position}=s
  if(!cu&&!cv)throw Error('Open patch')
  const vertices=[],ids=[],tri=[],seen=new Map()
  // Two control rows define straight rulings. Keep both caps and avoid
  // generating interior strips for these extrusions.
  const rows=s.u===2&&!cu?[0,nu-1]:Array.from({length:nu},(_,i)=>i)
  const n=rows.length
  for(const i of rows)for(let j=0;j<nv;j++){
    const k=3*(i*nv+j)
    const p=[position[k],position[k+1],position[k+2]]
    const key=p.map(x=>Math.round(x*1e5)).join(',')
    if(!seen.has(key)){seen.set(key,vertices.length/3);vertices.push(...p)}
    ids.push(seen.get(key))
  }
  function triangle(a,b,c){
    if(a!==b&&b!==c&&a!==c)tri.push(a,b,c)
  }
  const id=(i,j)=>ids[i%n*nv+j%nv]
  for(let i=0;i<n-1+cu;i++) for(let j=0;j<nv-1+cv;j++){
    triangle(id(i,j),id(i+1,j),id(i+1,j+1))
    triangle(id(i,j),id(i+1,j+1),id(i,j+1))
  }
  function cap(loop){
    const ring=loop.filter((v,i)=>v!==loop[(i+1)%loop.length])
    if(ring.length<3)return
    const xyz=(v,d)=>vertices[3*v+d%3]-vertices[3*ring[0]+d%3]
    const normal=[0,1,2].map(d=>ring.reduce((sum,a,i)=>{
      const b=ring[(i+1)%ring.length]
      return sum+xyz(a,d+1)*xyz(b,d+2)-xyz(a,d+2)*xyz(b,d+1)
    },0))
    const d=normal.reduce((k,x,i)=>Math.abs(x)>Math.abs(normal[k])?i:k,0)
    if(Math.abs(normal[d])<1e-9)return
    const length=Math.hypot(...normal)
    for(const v of ring){
      const offset=normal.reduce((a,x,i)=>a+x*xyz(v,i),0)/length
      if(Math.abs(offset)>.001)throw Error('Non-planar end')
    }
    const coords=ring.map(v=>[xyz(v,d+1),xyz(v,d+2)*Math.sign(normal[d])])
    for(const [a,b,c] of m.triangulate([coords]))triangle(ring[a],ring[b],ring[c])
  }
  if(!cu){
    cap(ids.slice(0,nv))
    cap(ids.slice(-nv).reverse())
  }
  if(!cv){
    cap(rows.map((_,i)=>id(i,0)).reverse())
    cap(rows.map((_,i)=>id(i,nv-1)))
  }
  let volume=0
  for(let i=0;i<tri.length;i+=3){
    const a=tri[i]*3,b=tri[i+1]*3,c=tri[i+2]*3,p=vertices
    for(let d=0;d<3;d++){
      const e=(d+1)%3,f=(d+2)%3
      volume+=p[a+d]*(p[b+e]*p[c+f]-p[b+f]*p[c+e])
    }
  }
  if(volume<0)tri.reverse()
  if(Math.abs(volume)<1e-8)throw Error('No volume')
  const mesh=new m.Mesh({numProp:3,vertProperties:new Float32Array(vertices),triVerts:new Uint32Array(tri)})
  return new m.Manifold(mesh)
}

// A group owns either another group or a surface at each child offset.
// Preserve stream order: in a difference the first child is the stock.
function trees(doc){
  const groups=new Map(doc.groups.map(g=>[g.offset,{...g,nodes:new Map()}]))
  const roots=new Map()
  for(const s of doc.surfaces){
    if(!s.parents.length)continue
    let nodes=roots
    for(const p of s.parents){
      const g=groups.get(p)
      nodes.set(p,g)
      nodes=g.nodes
    }
    nodes.set(s.offset,s)
  }
  return roots.values()
}

export async function evaluateGroups(doc){
  const solids=[],failed=[]
  if(doc.onyx)return {solids,failed}
  for(const root of trees(doc)){
    if(root.layer===-1)continue
    const members=[]
    let hasCut=false
    function complete(node){
      if(!node.nodes){
        members.push(node)
        return !node.auxiliary
      }
      if(node.op===3||node.op===4)hasCut=true
      return [2,3,4].includes(node.op)&&node.children===node.nodes.size&&[...node.nodes.values()].every(complete)
    }
    // Keep ordinary collections and gemstones independent. Missing
    // references can change the meaning of an entire expression.
    if(!complete(root)||!hasCut||members.length<2||members.some(s=>s.layout!==members[0].layout||isStone(s)))continue
    if(members.length>256||members.reduce((n,s)=>n+s.index.length/3,0)>500000){
      failed.push([root.offset,'Solid group exceeds preview budget'])
      continue
    }
    const owned=[]
    function keep(x){owned.push(x);return x}
    let m
    function evaluate(node){
      if(!node.nodes)return keep(solid(m,node))
      const inputs=[...node.nodes.values()]
      // Repeated stock is common. Deduplicate identical siblings only in
      // unions and intersections. In a difference X minus X is empty.
      const unique=node.op===4?inputs:inputs.filter((a,i)=>a.nodes||!inputs.slice(0,i).some(b=>
        !b.nodes&&a.nu===b.nu&&a.nv===b.nv&&a.cu===b.cu&&a.cv===b.cv&&
        a.position.every((x,j)=>x===b.position[j])))
      const children=unique.map(evaluate)
      if(children.length===1)return children[0]
      if(node.op===2)return keep(m.Manifold.union(children))
      if(node.op===3)return keep(m.Manifold.intersection(children))
      return keep(m.Manifold.difference(children))
    }
    try{
      m=await geometryEngine()
      const body=evaluate(root)
      if(body.status()!=='NoError'||body.isEmpty())throw Error('Empty or invalid result')
      const mesh=keep(body.calculateNormals(40)).getMesh()
      if(!mesh.triVerts.length||!mesh.vertProperties.every(Number.isFinite))throw Error('Invalid solid mesh')
      const position=new Float32Array(mesh.numVert*3),normal=new Float32Array(position.length)
      for(let i=0;i<mesh.numVert;i++)for(let d=0;d<3;d++){
        position[i*3+d]=mesh.vertProperties[i*mesh.numProp+d]
        normal[i*3+d]=mesh.vertProperties[i*mesh.numProp+3+d]
      }
      const s=members[0]
      solids.push({id:doc.surfaces.length+solids.length,source:s.source,layer:root.layer,flags:root.flags,
        offset:root.offset,parents:[],layout:s.layout,preview:true,position,normal,index:mesh.triVerts,
        inputs:members.map(x=>x.id),volume:body.volume()})
      for(const s of members)s.consumed=true
    }catch(error){failed.push([root.offset,error.message])}
    finally{for(const x of owned.reverse())x.delete()}
  }
  return {solids,failed}
}

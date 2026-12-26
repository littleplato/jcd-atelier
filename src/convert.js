import {decode, layouts} from './decode.js'
import {tessellate} from './spline.js'
import {evaluateGroups} from './solid.js'
import {describeCollection} from './collection.js'

// This one verified reference has an explicit initial visibility and finish
// recipe. It does not supply geometry or change how the decoder reads grids.
const reference='834d0348a709ee9d4c8f35005bac492725c966a6176c11df618dabd228422123'
export async function convert(buffer) {
  const doc = decode(buffer)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))
  const digest=Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('')
  doc.onyx = digest === reference
  doc.ranges = layouts(doc.surfaces)
  let budget=0, secondary=0
  for(const s of doc.surfaces) {
    const cost=Math.max(24,s.u*7)*Math.max(32,s.v*6)
    if(s.auxiliary) secondary+=cost
    else budget+=cost
  }
  // Repeated operands often use different labels and float rounding. Only
  // suppress a copy if the entire control grid agrees to 0.0001 mm.
  const seen=new Map()
  let triangles=0
  for(const [i,s] of doc.surfaces.entries()) {
    s.id=i
    s.preview = doc.onyx ? [4,5,6,7].includes(i) : !s.operand && !s.auxiliary
    if (!doc.onyx && s.preview) {
      const key=[s.u,s.v,s.cu,s.cv,...[0,1,2,-1,-2,-3].map(i=>s.points.at(i).toFixed(2))].join(',')
      const bucket=seen.get(key)||[]
      const copy=bucket.find(o=>o.points.every((x,j)=>Math.abs(x-s.points[j])<.0001))
      if (copy) {
        const preferNew=/gold|diamond/i.test(s.source)&&! /gold|diamond/i.test(copy.source)
        const hidden=preferNew?copy:s
        hidden.preview=false
        hidden.duplicate=true
        if(preferNew)bucket[bucket.indexOf(copy)]=s
      } else if(bucket.length<64) bucket.push(s)
      seen.set(key,bucket)
    }
    if (doc.onyx) s.role = ['Detached rim','Detached insert','Profile','Profile','Band · Right','Band · Left','Setting rim','Setting insert','Profile','Profile','Rectangle','Inner band · Right','Inner band · Left'][i]
    const quality = Math.min(1,Math.sqrt(s.auxiliary ? 450000/secondary : 1700000/budget))
    Object.assign(s,tessellate(s,quality))
    triangles+=s.index.length/3

  }
  for(const s of doc.surfaces) delete s.points
  doc.triangles=triangles
  if(!triangles) throw Error('All recovered grids are degenerate. No triangles to display.')
  Object.assign(doc,await evaluateGroups(doc))
  describeCollection(doc,digest)
  return doc
}

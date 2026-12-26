import {convert} from './convert.js'
self.onmessage = async ({data})=>{
  try {
    const doc = await convert(data)
    const buffers=[...doc.surfaces,...doc.solids].flatMap(s=>[s.position.buffer,s.index.buffer,...(s.normal?[s.normal.buffer]:[])])
    self.postMessage(doc,buffers)
  } catch(e) { self.postMessage({error:e.message}) }
}

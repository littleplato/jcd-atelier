import {convert} from './convert.js'
self.onmessage = async ({data})=>{
  try {
    const doc = await convert(data)
    self.postMessage(doc,doc.surfaces.flatMap(s=>[s.position.buffer,s.index.buffer]))
  } catch(e) { self.postMessage({error:e.message}) }
}

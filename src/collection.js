import {isStone} from './targets.js'

// The supplied sheets identify finishes, design order and hardware for
// these two revisions. Dimensions and vertices always come from the file.
const collections=new Map([
  ['b1fb988c1f512ea55ea706be4b344a9a4ac69342a8991ad9cd02f7f70a182fa3','Ring'],
  ['9419774496a723d9da60d7ba8416407efd9585943df973c68d031a29c9958a71','Stud']
])

export function describeCollection(doc,digest){
  const kind=collections.get(digest)
  if(!kind)return
  doc.collection=kind
  const labels=['Pear · 1 ct','Pear · 2 ct','Oval · 1 ct','Oval · 2 ct','Octagon · 2 ct','Octagon · 1 ct']
  doc.ranges.forEach((range,i)=>range.label=labels[i])
  for(const s of [...doc.surfaces,...doc.solids]){
    if(s.auxiliary||s.consumed||s.operand)continue
    s.presentation='Yellow gold'
    if(isStone(s)){
      s.role='Centre stone'
      s.presentation='Diamond'
    }else if(s.source==='M_Orange'){
      s.attachment=true
      s.role=kind==='Stud'?'Stud post':s.inputs?'Band mount':'Ring band'
      if(s.role==='Ring band'){
        // The first cross-section of each half is at the bottom seam.
        const row=s.position.subarray(0,s.nv*3)
        const span=d=>{
          const a=row.filter((_,i)=>i%3===d)
          return Math.max(...a)-Math.min(...a)
        }
        s.section=[span(2),span(1)]
      }
    }else if(s.source==='M_BLACK-1'){
      s.role='Backing'
    }else if(s.source==='M_RED'){
      if(s.inputs){s.role='Latch';s.presentation='CAD colour'}
      else if(s.u===2&&s.v===8){
        // A loose, untrimmed pin extends through the outline in the source.
        // Leave it inspectable rather than guessing its final length.
        s.role='Untrimmed pin'
        s.preview=false
        s.presentation='CAD colour'
      }else s.role='Crossbar'
    }else if(s.inputs){
      const large=s.inputs.some(id=>doc.surfaces[id].cu&&doc.surfaces[id].cv)
      s.role=large&&doc.groups.find(g=>g.offset===s.offset).op===4?'Bezel':'Hinge'
    }else s.role='Catch'
  }
}

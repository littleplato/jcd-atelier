import {Vector3,Vector4} from 'three'

// Fit a convex optical shell to the table, widest section and tip of a
// rotational grid. This never replaces the mesh, indices or picking surface.
export function fitFacets({position,nu,nv,cu,cv}) {
  if(!cu || cv || nu<16 || nv<8 || nu*nv*3!==position.length) return null
  const point=(i,j)=>new Vector3().fromArray(position,3*((i%nu)*nv+j))
  const table=point(0,0), tip=point(0,nv-1)
  const span=table.distanceTo(tip)
  if(span<1e-5)return null
  // Only fully formed, single-grid stones with two closed poles qualify.
  const profile=Math.max(1,Math.floor(nv*.06))
  const axis=new Vector3()
  for(let i=0;i<nu;i++){
    if(point(i,0).distanceTo(table)>.01*span || point(i,nv-1).distanceTo(tip)>.01*span)return null
    axis.add(point(i,profile).sub(table).cross(point(i+1,profile).sub(table)))
  }
  axis.normalize()
  if(axis.dot(table.clone().sub(tip))<0)axis.negate()
  const depth=axis.dot(table.clone().sub(tip))
  if(depth<span*.75)return null
  const widths=[]
  for(let j=0;j<nv;j++){
    let circumference=0
    for(let i=0;i<nu;i++)circumference+=point(i,j).distanceTo(point(i+1,j))
    widths.push(circumference)
  }
  const widest=widths.reduce((a,b)=>Math.max(a,b),0)
  const top=widths.findIndex(w=>w>=.996*widest)
  const bottom=widths.findLastIndex(w=>w>=.996*widest)
  const rim=Math.round((top+bottom)/2)
  const height=j=>axis.dot(point(0,j).sub(tip))/depth
  const upper=height(top), lower=height(bottom)
  if(!(lower>.12 && upper<.98 && lower<=upper+.001))return null

  // Work in units of stone depth, centered inside the girdle. A normalized
  // frame keeps intersection precision consistent far from the scene origin.
  const mid=(upper+lower)*.5
  const origin=tip.clone().addScaledVector(axis,mid*depth)
  const contour=Array.from({length:nu},(_,i)=>point(i,rim).sub(origin).projectOnPlane(axis).divideScalar(depth))
  const distance=[0]
  let start=0
  for(let i=0;i<nu;i++){
    if(contour[i].lengthSq()>contour[start].lengthSq())start=i
    distance.push(distance[i]+contour[i].distanceTo(contour[(i+1)%nu]))
  }
  const length=distance[nu]
  if(!Number.isFinite(length)||length<1||length>35)return null
  const ring=Array.from({length:16},(_,k)=>{
    const d=(distance[start]+k*length/16)%length
    const i=distance.findIndex(x=>x>d)-1
    return contour[i].clone().lerp(contour[(i+1)%nu],(d-distance[i])/(distance[i+1]-distance[i]))
  })
  const planes=cutPlanes(ring,axis,upper,lower)
  return planes?{origin,depth,planes}:null
}

// Brilliant-style optical facets inspired by the Mille clasp. The 16-point
// outline, depth and crown height vary with the source stone. Intermediate
// star and pavilion facets are a shading approximation, not recovered CAD.
function cutPlanes(ring,axis,upper,lower) {
  const mid=(upper+lower)*.5
  const at=(i,r,z)=>ring[i%16].clone().multiplyScalar(r).addScaledVector(axis,z-mid)
  const planes=[new Vector4(axis.x,axis.y,axis.z,1-mid)]
  function facet(a,b,c) {
    const n=b.sub(a).cross(c.sub(a)).normalize()
    if(n.dot(a)<0)n.negate()
    planes.push(new Vector4(n.x,n.y,n.z,n.dot(a)))
  }
  const star=1-(1-upper)*.43
  for(let i=0;i<16;i+=2){
    const t=()=>at(i,.56,1)
    const s=()=>at(i+1,.80,star)
    const p=()=>at(i+1,.24,lower*.218)
    facet(t(),at(i,1,upper),s())
    facet(t(),s(),at(i+2,.56,1))
    facet(at(0,0,0),at(i,1,lower),p())
    for(const j of [i,i+2]){
      facet(s(),at(i+1,1,upper),at(j,1,upper))
      facet(p(),at(i+1,1,lower),at(j,1,lower))
      facet(at(j,1,upper),at(i+1,1,upper),at(j,1,upper-.1))
    }
  }
  if(planes.some(p=>!Number.isFinite(p.w)||p.w<.015))return null
  return planes
}

// A round UI sample for the swatch palette only. No sample geometry enters
// the viewer scene or the exported mesh list.
export function previewFacets() {
  const ring=Array.from({length:16},(_,i)=>{
    const a=2*Math.PI*i/16+.18
    return new Vector3(Math.cos(a),Math.sin(a),0)
  })
  return {origin:new Vector3(),depth:1,planes:cutPlanes(ring,new Vector3(0,0,1),.73,.69)}
}

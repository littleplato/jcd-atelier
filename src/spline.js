// Non-zero entries of the B-spline basis via Cox-de Boor.
// Clamped open knots or uniform knots wrapped back to the control polygon.
export function basis(n, closed, samples, degree=3) {
  const d = Math.min(n-1,degree)
  const knot = i => closed ? i : Math.min(n-d, Math.max(0, i-d))
  return Array.from({length:samples}, (_,k)=>{
    const x = closed ? d+n*k/samples : (n-d)*k/(samples-1)
    const span = closed ? Math.floor(x) : Math.min(n-1,Math.floor(x)+d)
    const b = [1]
    for (let j=1;j<=d;j++) {
      let save = 0
      for (let r=0;r<j;r++) {
        const lo = knot(span+1-j+r), hi = knot(span+r+1)
        const t = b[r]/(hi-lo)
        b[r] = save+(hi-x)*t
        save = (x-lo)*t
      }
      b[j] = save
    }
    return b.map((w,i)=>[(span-d+i)%n,w])
  })
}

export function tessellate({points,u,v,cu,cv},quality=1) {
  const nu = Math.max(u,Math.ceil(Math.max(24,u*7)*quality))
  const nv = Math.max(v,Math.ceil(Math.max(32,v*6)*quality))
  const bu = basis(u,cu,nu), bv = basis(v,cv,nv,v===4?1:3)
  const xyz = new Float64Array(3*nu*nv)
  const row = new Float64Array(3*v)
  for(let i=0;i<nu;i++) {
    row.fill(0)
    for (const [a,w] of bu[i])
      for(let j=0;j<v*3;j++) row[j] += w*points[a*v*3+j]
    for(let j=0;j<nv;j++) {
      const k=(i*nv+j)*3
      for(const [a,w] of bv[j]) {
        xyz[k] += row[3*a]*w
        xyz[k+1] += row[3*a+2]*w
        xyz[k+2] -= row[3*a+1]*w
      }
    }
  }
  const indices = new (nu*nv>65535?Uint32Array:Uint16Array)(nu*nv*6)
  let count=0, volume=0
  function triangle(i,j,k){
    const a=3*i,b=3*j,c=3*k
    const x=xyz[b]-xyz[a], y=xyz[b+1]-xyz[a+1], z=xyz[b+2]-xyz[a+2]
    const X=xyz[c]-xyz[a], Y=xyz[c+1]-xyz[a+1], Z=xyz[c+2]-xyz[a+2]
    const nx=y*Z-z*Y, ny=z*X-x*Z, nz=x*Y-y*X
    if(nx*nx+ny*ny+nz*nz<=1e-20) return
    volume+=nx*xyz[a]+ny*xyz[a+1]+nz*xyz[a+2]
    indices[count++]=i; indices[count++]=j; indices[count++]=k
  }
  for(let i=0;i<nu-1+cu;i++) for(let j=0;j<nv-1+cv;j++) {
    const a=i*nv, b=((i+1)%nu)*nv, next=(j+1)%nv
    triangle(a+j,b+j,b+next)
    triangle(a+j,b+next,a+next)
  }
  if (volume<0) for(let i=0;i<count;i+=3) {
    const a=indices[i+1]; indices[i+1]=indices[i+2]; indices[i+2]=a
  }
  return {nu,nv,position:new Float32Array(xyz), index:indices.slice(0,count)}
}

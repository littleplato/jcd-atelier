// Experimental reader for the observed SILKIDEASIGN0100 record stream.
// All offsets are bytes. Grids contain world-space controls in row-major order.
export const maxBytes = 48 * 1024 * 1024
export function decode(buffer) {
  if (buffer.byteLength > maxBytes) throw Error('This viewer supports files up to 48 MB.')
  const b = new Uint8Array(buffer), view = new DataView(buffer)
  const uint = p => view.getUint32(p, true)
  const short = p => view.getInt16(p, true)
  const float = p => view.getFloat32(p, true)
  const text = new TextDecoder()
  if (text.decode(b.subarray(0,16)) !== 'SILKIDEASIGN0100')
    throw Error('Unsupported file. Expected a JewelCAD .jcd with a SILKIDEASIGN0100 header.')
  const surfaces = [], groups = [], stack = [], ignored = {}
  let p = 16, controls = 0, records = 0
  function fail(reason) { throw Error(reason + ' at byte 0x' + p.toString(16).toUpperCase() + '.') }
  function need(n) { if (p+n > b.length) fail('Truncated JCD data') }
  while (p < b.length && b[p] !== 35) {
    if (b[p] === 37) {
      if (!stack.pop()) fail('Unexpected end of group')
      p++; continue
    }
    if (b[p] !== 58) fail('Unsupported record boundary')
    need(145)
    const offset = p, type = uint(p+1), flags = short(p+5), layer = short(p+7)
    if (++records > 30000) fail('Too many records')
    const length = uint(p+141)
    if (length > 4096) fail('Invalid material label')
    p += 145
    need(length)
    const source = text.decode(b.subarray(p,p+length)).replaceAll('\0','')
    p += length
    if (type === 32) {
      need(66)
      if (stack.length > 64) fail('Excessive group nesting')
      const group = { offset, layer, source, flags, op:short(p+64), children:0 }
      if (stack.length) stack.at(-1).children++
      groups.push(group)
      stack.push(group)
      p += 66
      continue
    }
    const parents = stack.map(g=>g.offset)
    // Operation 4 behaves like difference in observed groups. Preserve operands.
    const operand = stack.some(g=>g.op === 4 && g.children > 1) ||
      (stack.at(-1)?.op === 4 && stack.at(-1).children > 0)
    if (stack.length) stack.at(-1).children++
    if (type === 3) {
      need(4)
      const n = uint(p)
      if (!n || n > 200000 || (controls += n) > 650000) fail('Invalid or excessive control count')
      p += 4
      need(n*16+58)
      const end = p+n*16
      const u = uint(end), v = uint(end+4)
      if (u*v !== n || u<2 || v<2) fail('Invalid surface grid dimensions')
      const cu = uint(end+16), cv = uint(end+36)
      if (cu>1 || cv>1) fail('Unsupported spline closure flags')
      const points = new Float64Array(3*n)
      let left = Infinity, right = -Infinity
      for (let i=0; i<n; i++, p+=16) {
        for (let j=0; j<3; j++) {
          const x = float(p+j*4)
          if (!Number.isFinite(x) || Math.abs(x)>1e6) fail('Invalid control coordinate')
          points[3*i+j] = x
        }
        if (uint(p+12) !== 0) fail('Unsupported control point flags or weights')
        left = Math.min(points[3*i],left)
        right = Math.max(points[3*i],right)
      }
      surfaces.push({offset, source, layer, flags, parents, operand, points, u,v,cu,cv,left,right,
        auxiliary:stack.some(g=>g.layer === -1), root:parents[0] ?? offset})
      p += 58
    } else {
      ignored[type] = (ignored[type]||0)+1
      if (type === 2) { need(4); p += 4 + uint(p)*16 + 18 }
      else if (type === 99) p += 68
      else if (type === 5) {
        need(96)
        const contours = uint(p+64)
        need(96+8*contours)
        let count = 0
        for(let i=0;i<contours;i++) count+=uint(p+96+i*8)
        p += 96+8*contours+count*12
      } else fail('Unsupported JewelCAD record type ' + type)
      need(0)
    }
  }
  if (stack.length || b[p]!==35) fail('Incomplete JCD stream')
  if (p+1 !== b.length) fail('Unsupported trailing data')
  if (!surfaces.length) throw Error('No supported type-3 surface grids in this JCD.')
  return {surfaces, groups, ignored, controls}
}

// Split only along real gaps in the source X range. Never reposition parts.
export function layouts(surfaces) {
  const ranges = []
  const primary = surfaces.filter(s=>!s.auxiliary)
  for (const s of (primary.length ? primary : [...surfaces]).sort((a,b)=>a.left-b.left)) {
    if (!ranges.length || s.left > ranges.at(-1).end+2) ranges.push({start:s.left,end:s.right})
    const part = ranges.at(-1)
    part.end = Math.max(s.right,part.end)
    s.layout = ranges.length-1
  }
  return ranges
}

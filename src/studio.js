import * as T from 'three'
import {opticsStudio} from './optics.js'
import {gemPreview} from './gem-preview.js'
import {isStone} from './targets.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'

export const finishes = {
  'Yellow gold':['#ffcf78',1,.18], 'White gold':['#e6e2d9',1,.16],
  'Rose gold':['#ffae8b',1,.2], Platinum:['#bac1cf',1,.27], Silver:['#f5f7ff',1,.115],
  Onyx:['#0b0c11',.08,.14], Diamond:['#d4ebff',.05,.05,2.42],
  Emerald:['#00884e',.16,.11,1.58], Ruby:['#c00c37',.18,.1,1.77],
  Sapphire:['#1646cc',.18,.1,1.77], Amethyst:['#9c50d0',.18,.11,1.55],
  Topaz:['#20bcde',.12,.1,1.62]
}
export function defaultFinish(s,onyx) {
  if(s.presentation)return s.presentation
  if(onyx && s.source.startsWith('M_YELLOW')) return 'Onyx'
  const label=s.source.toLowerCase()
  if(label.includes('diamond')) return 'Diamond'
  if(label.startsWith('d_blue')) return 'Sapphire'
  if(label.includes('gold')) return 'Yellow gold'
  if(label.includes('silver')) return 'Silver'
  if(label.includes('black')) return 'Onyx'
  if(label.startsWith('m_')) return 'CAD colour'
  return 'Platinum'
}
const colors={red:'#d4584e',green:'#56a876',cyan:'#48beca',yellow:'#ffd353',orange:'#f99739',magent:'#cf58ba',white:'#eeeeee',blue:'#3c68dc'}

// Linear HDR studio with strip lights, an overhead diffuser and black flags.
function environment(renderer) {
  const w=1024,h=w/2, data=new Uint16Array(w*h*4)
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const a=2*Math.PI*(i/w-.5), b=Math.PI*(j/h-.5)
    const x=Math.cos(a)*Math.cos(b), y=Math.sin(b), z=Math.sin(a)*Math.cos(b)
    let e=.035+.17*Math.max(0,y)
    if(y<-.24) e=.14+1.6*(-y-.24)
    if(y>.76 && Math.abs(x)<.57) e=5+3*x
    if(x<-.58 && Math.abs(z+.16)<.39 && y>-.45 && y<.75) e=6+5*y
    if(z>.52 && y>.23+x*.26 && y<.42+x*.26) e=7
    if(z<-.65 && y>-.15 && y<.56) e=3.8+3*y
    if(x>.65 && Math.abs(z-.16)<.12 && y>-.54) e=12
    if(x>.5 && z<-.35 && y>-.26) e=1.6
    if(y<-.35 && y>-.43) e=2.2
    const off=4*(j*w+i)
    for(let k=0;k<3;k++) data[off+k]=T.DataUtils.toHalfFloat(.54*e*(1+.045*x*(k-1)))
    data[off+3]=0x3c00
  }
  const hdr=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType)
  hdr.mapping=T.EquirectangularReflectionMapping
  hdr.wrapS=T.RepeatWrapping
  hdr.minFilter=hdr.magFilter=T.LinearFilter
  hdr.needsUpdate=true
  const pmrem=new T.PMREMGenerator(renderer)
  const target=pmrem.fromEquirectangular(hdr)
  pmrem.dispose()
  // Dedicated gemstone cards give the refracted rays brighter pin lights
  // and dark flags, without brightening the metal or the background.
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const a=2*Math.PI*(i/w-.5), b=Math.PI*(j/h-.5)
    const x=Math.cos(a)*Math.cos(b), y=Math.sin(b), z=Math.sin(a)*Math.cos(b)
    const off=4*(j*w+i)
    let e=T.DataUtils.fromHalfFloat(data[off])*.82+.16+.11*x+.08*y
    if(Math.abs(y+.19*x-.03*z)<.11 || Math.abs(z-.38*y)<.10)e=.012
    if(z>.52 && y>.15 && x<-.11 && x>-.52)e=.05
    if(y<-.56 && Math.abs(z-.55*x)<.37)e=2.6
    if(x<-.58 && Math.abs(y+.12-z*.17)<.065)e=9
    if(z>.6 && Math.abs(x-.29-y*.23)<.048)e=13
    if(z<-.34 && Math.abs(y+.36+.25*x)<.045)e=11
    if(y>.44 && Math.abs(z-.49+.42*x)<.034)e=14
    for(let k=0;k<3;k++)data[off+k]=T.DataUtils.toHalfFloat(e*(1+.09*(k-1)*x))
  }
  hdr.needsUpdate=true
  return {metal:target.texture,gem:hdr}
}
export function studio(host,onChange) {
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
  const canvas=renderer.domElement
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.04
  const scene=new T.Scene(), perspective=new T.PerspectiveCamera(32,1,.01,10000)
  const parallel=new T.OrthographicCamera(-1,1,1,-1,.01,10000)
  let camera=perspective
  const tent=environment(renderer)
  scene.environment=tent.metal
  const gemstones=opticsStudio(tent.gem)
  const preview=gemPreview(renderer,scene,gemstones)
  scene.environmentRotation.y=.5
  const materials=new Map()
  function material(name,label=''){
    const key=name==='CAD colour'?'cad:'+label:name
    if(!materials.has(key)) {
      const [color,metalness,roughness,ior]=finishes[name]||[colors[label.toLowerCase().split('_')[1]?.split('-')[0]]||'#aaaaaa',.36,.28]
      const mat=new T.MeshPhysicalMaterial({color,metalness,roughness,side:T.DoubleSide,
        clearcoat:metalness===1?0:.14,clearcoatRoughness:.085,ior:ior||1.5,
        transmission:ior?(name==='Diamond'?.55:.32):0,thickness:ior?1.5:0,
        attenuationColor:new T.Color(color),attenuationDistance:ior?3:Infinity})
      // Prefer named finishes where a CAD-colour tool and a setting
      // occupy exactly the same plane. This changes only raster depth.
      if(name==='CAD colour'){
        mat.polygonOffset=true
        mat.polygonOffsetFactor=1
        mat.polygonOffsetUnits=4
      }
      mat.name=name==='CAD colour'?label:key
      materials.set(key,mat)
    }
    return materials.get(key)
  }
  // Palette previews are separate UI objects and are never in the design scene.
  const swatches={}
  renderer.setSize(144,144,false)
  const previewCamera=new T.OrthographicCamera(-1.04,1.04,1.04,-1.04,.01,10)
  previewCamera.position.z=4
  const ball=new T.SphereGeometry(1,64,48), gem=new T.CircleGeometry(1,16,.18)
  for(const [name,params] of Object.entries(finishes)){
    const mat=params[3]?gemstones.get({id:-1,finish:name},params[3]):material(name).clone()
    const mesh=new T.Mesh(params[3]?gem:ball,mat)
    if(!params[3])mesh.rotation.set(.2,.6,.35)
    scene.add(mesh); renderer.render(scene,previewCamera);swatches[name]=canvas.toDataURL()
    scene.remove(mesh); if(!params[3])mat.dispose()
  }
  gemstones.clear();ball.dispose();gem.dispose()
  host.prepend(canvas)
  const model=new T.Group()
  scene.add(model)
  camera.position.set(.49,.39,.78).normalize()
  const controls=new OrbitControls(camera,canvas)
  controls.enableDamping=true;controls.dampingFactor=.28
  controls.zoomToCursor=true
  controls.screenSpacePanning=true
  const wire=new T.MeshBasicMaterial({wireframe:true,color:0xdfc79c,transparent:true,opacity:.48})
  // Highlight by temporarily replacing materials, keeping the source
  // meshes, exports and the user's chosen finish untouched.
  const highlightMat=new T.MeshStandardMaterial({color:0xffcb81,emissive:0x704410,metalness:.6,roughness:.36,side:T.DoubleSide})
  const highlighted=new Map()
  function highlight(ids=[]) {
    for(const [obj,mat] of highlighted) obj.material=mat
    highlighted.clear()
    for(const id of ids) {
      const obj=list[id]
      if(!obj?.visible)continue
      highlighted.set(obj,obj.material)
      obj.material=highlightMat
    }
    refresh()
  }
  const raycaster=new T.Raycaster()
  let frame=0, home=1, list=[], fitted=false, refineTimer, detail='auto', lastTime=0
  function displayRatio(fast){
    const ratio=Math.min(window.devicePixelRatio,fast?1:2)
    if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio)
  }
  function refine(){
    gemstones.supersample(true)
    try {renderer.render(scene,camera)}
    finally {gemstones.supersample(false)}
  }
  function settle(){
    displayRatio(false)
    if(detail==='high')refine()
    else renderer.render(scene,camera)
  }
  function render(time){
    frame=0
    // Let slow frames consume more of the remaining pan/orbit motion.
    const elapsed=lastTime?Math.min(150,time-lastTime):1000/60
    controls.dampingFactor=1-Math.pow(.72,elapsed*.06)
    controls.update(elapsed*.001)
    const stones=list.filter(m=>m.visible && m.material.isShaderMaterial)
    const fast=stones.length>0 && detail!=='high'
    displayRatio(fast)
    if(fast)preview(stones,camera)
    else renderer.render(scene,camera)
    onChange(camera, Math.round(100*(camera===parallel?camera.zoom:home/camera.position.distanceTo(controls.target))))
    if(controls.autoRotate) refresh()
    lastTime=frame?time:0
    // Let sustained input, damping and auto-rotate finish before refining.
    if(!frame && stones.length && detail!=='low')
      refineTimer=setTimeout(settle,320)
  }
  function refresh(){
    clearTimeout(refineTimer)
    if(!frame) frame=requestAnimationFrame(render)
  }
  controls.addEventListener('change',refresh)
  controls.addEventListener('start',()=>{fitted=false})
  const resize=()=>{
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h) return
    const adjust=fitted && Math.abs(camera.aspect-w/h)>.001
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
    renderer.setSize(w,h,false);camera.aspect=w/h
    if(camera===parallel){
      camera.right=camera.top*camera.aspect
      camera.left=-camera.right
    }
    camera.updateProjectionMatrix()
    if(adjust)fit()
    refresh()
  }
  new ResizeObserver(resize).observe(host)
  resize()
  function load(doc) {
    highlight()
    for(const obj of list) obj.geometry.dispose()
    gemstones.clear()
    model.clear()
    list=doc.surfaces.map(s=>{
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.BufferAttribute(s.position,3))
      g.setIndex(new T.BufferAttribute(s.index,1))
      if(s.normal)g.setAttribute('normal',new T.BufferAttribute(s.normal,3))
      else g.computeVertexNormals()
      g.computeBoundingBox()
      const m=new T.Mesh(g,material(s.finish,s.source))
      m.name=s.role||s.source+' · '+(s.id+1)
      const source=s.inputs?{operandOffsets:s.inputs.map(i=>doc.surfaces[i].offset)}:{grid:[s.u,s.v],closure:[s.cu,s.cv]}
      m.userData={id:s.id,stone:isStone(s),sourceOffset:s.offset,sourceMaterial:s.source,layer:s.layer,flags:s.flags,groupOffsets:s.parents,...source}
      m.visible=false
      model.add(m)
      return m
    })
    if(doc.onyx) {
      // Average boundary normals at coincident samples of the mirrored band.
      // Keep vertices and meshes separate for independent selection and export.
      const halves=list.filter(m=>m.name.startsWith('Band ·'))
      const seam=new Map(),normal=new T.Vector3(),other=new T.Vector3()
      for(const m of halves){
        const {position:p,normal:n}=m.geometry.attributes
        for(let i=0;i<p.count;i++){
          if(Math.abs(p.getX(i))>1e-6)continue
          const key=p.getY(i).toFixed(4)+'/'+p.getZ(i).toFixed(4)
          if(!seam.has(key)){seam.set(key,[n,i]);continue}
          const [old,j]=seam.get(key)
          if(n===old)continue
          normal.fromBufferAttribute(n,i)
          other.fromBufferAttribute(old,j)
          if(normal.dot(other)<.8)continue
          normal.add(other).normalize()
          n.setXYZ(i,normal.x,normal.y,normal.z)
          old.setXYZ(j,normal.x,normal.y,normal.z)
        }
      }
    }
    controls.autoRotate=false
  }
  const directions={Perspective:[.7,.58,1], Front:[0,0,1], Right:[1,0,0], Top:[0,1,.00001],Bottom:[0,-1,-.00001],Back:[0,0,-1],Left:[-1,0,0]}
  function fit(view,ids) {
    const box=new T.Box3()
    for(const obj of list) if(obj.visible && (!ids||ids.has(obj.userData.id))) box.union(obj.geometry.boundingBox)
    if(box.isEmpty())return
    if(view){
      const aspect=camera.aspect
      camera=view==='Perspective'?perspective:parallel
      camera.aspect=aspect
      controls.object=camera
      // Flush any remaining orbit inertia before snapping to an axis.
      controls.enableDamping=false
      controls.update()
      controls.enableDamping=true
    }
    const dir=view?new T.Vector3(...directions[view]):camera.position.clone().sub(controls.target)
    // Raise the initial view enough to see the stone over the setting.
    if(view==='Perspective'&&list.some(obj=>obj.visible&&obj.userData.stone))dir.y=1.35
    // Find the closest camera distance that leaves a margin in both
    // dimensions, including the depth of points near the camera.
    dir.normalize()
    box.getCenter(controls.target)
    const right=new T.Vector3().crossVectors(camera.up,dir).normalize()
    const up=new T.Vector3().crossVectors(dir,right)
    const cot=1/Math.tan(T.MathUtils.degToRad(perspective.fov/2))
    const pt=new T.Vector3()
    home=.001
    for(const obj of list) {
      if(!obj.visible || (ids&&!ids.has(obj.userData.id)))continue
      const position=obj.geometry.attributes.position
      for(let i=0;i<position.count;i++){
        pt.fromBufferAttribute(position,i).sub(controls.target)
        const bound=Math.max(Math.abs(pt.dot(right))/camera.aspect,Math.abs(pt.dot(up)))
        home=Math.max(home,(camera===parallel?0:pt.dot(dir))+cot*bound*1.38)
      }
    }
    fitted=!ids
    if(camera===parallel){
      camera.zoom=1
      camera.top=home/cot
      camera.bottom=-camera.top
      camera.right=camera.top*camera.aspect
      camera.left=-camera.right
      home=Math.max(home,box.getSize(pt).length())
      controls.minZoom=1/35; controls.maxZoom=80
    }
    camera.near=home*.003;camera.far=home*200;camera.updateProjectionMatrix()
    controls.minDistance=home*.012;controls.maxDistance=home*35
    camera.position.copy(controls.target).addScaledVector(dir,home)
    controls.update(); refresh()
  }
  function update(surfaces,style){
    highlight()
    const mode=style
    for(const s of surfaces){
      const obj=list[s.id]
      obj.visible=s.visible
      const gem=mode!=='wire' && s.visible && isStone(s) && gemstones.get(s,finishes[s.finish]?.[3])
      obj.material=mode==='wire'?wire:gem||material(s.finish,s.source)
    }
    refresh()
  }
  function pick(e) {
    const rect=canvas.getBoundingClientRect()
    raycaster.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera)
    return raycaster.intersectObjects(list.filter(m=>m.visible),false)[0]?.object.userData.id
  }
  function setTool(t) {
    controls.mouseButtons.LEFT=t==='pan'?T.MOUSE.PAN:t==='zoom'?T.MOUSE.DOLLY:T.MOUSE.ROTATE
    canvas.style.cursor={pan:'grab',zoom:'zoom-in',select:'default',orbit:'move'}[t]
  }
  function zoom(factor) {
    fitted=false
    if(camera===parallel){
      camera.zoom=T.MathUtils.clamp(camera.zoom/factor,controls.minZoom,controls.maxZoom)
      camera.updateProjectionMatrix()
      controls.update(); refresh();return
    }
    const v=camera.position.sub(controls.target).multiplyScalar(factor)
    camera.position.copy(v.add(controls.target)); controls.update();refresh()
  }
  async function glb(surfaces,doc) {

    const group=new T.Group()
    group.scale.setScalar(.001)
    group.userData={conversion:'Approximate spline preview. Group cuts are inferred where operand offsets are present.',ignored:doc.ignored,sourceGroups:doc.groups}
    for(const s of surfaces) if(s.visible) {
      const m=list[s.id].clone()
      m.material=material(s.finish,s.source).clone()
      if(m.material.transmission) { m.material.thickness*=.001; m.material.attenuationDistance*=.001 }
      group.add(m)
    }
    const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js')
    return new Blob([await new GLTFExporter().parseAsync(group,{binary:true})],{type:'model/gltf-binary'})
  }
  function png(transparent) {
    highlight()
    const out=document.createElement('canvas'), ctx=out.getContext('2d')
    const k=2400/Math.max(camera.aspect,1)
    out.height=Math.round(k);out.width=Math.round(k*camera.aspect)
    const bg=ctx.createRadialGradient(out.width/2,out.height/2,0,out.width/2,out.height/2,Math.max(out.width,out.height)*.68)
    bg.addColorStop(0,'#383c43');bg.addColorStop(1,'#202328')
    if(!transparent) {ctx.fillStyle=bg;ctx.fillRect(0,0,out.width,out.height)}
    try {
      renderer.setPixelRatio(1);renderer.setSize(out.width,out.height,false)
      refine();ctx.drawImage(canvas,0,0)
    } finally {resize()}
    return new Promise(resolve=>out.toBlob(resolve))
  }
  return {swatches,highlight,load,fit,update,pick,setTool,zoom,glb,png,canvas,
    dimensions:surfaces=>{
      const box=new T.Box3()
      for(const s of surfaces)box.union(list[s.id].geometry.boundingBox)
      const {x,y,z}=box.getSize(new T.Vector3())
      return [x,z,y]
    },
    setGemDetail(value){detail=value;refresh()},
    lights:(angle,exposure,brilliance)=>{
      scene.environmentRotation.y=angle*Math.PI/180
      gemstones.rotate(scene.environmentRotation.y)
      gemstones.strength(brilliance)
      renderer.toneMappingExposure=exposure
      refresh()
    },
    spin:value=>{controls.autoRotate=value;refresh()}}
}

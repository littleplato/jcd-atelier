import {createElement,Ruler,FolderOpen,Undo2,Redo2,Box,PanelRight,Download,ChevronDown,Image,Blend,
  MousePointer2,Orbit,Hand,ZoomIn,Scan,RotateCcw,Grid3X3,Play,CircleHelp,LockKeyhole,
  Boxes,Layers,Search,Info,SwatchBook,Sun,ShieldCheck,TriangleAlert,Minus,Plus,X,
  Eye,EyeOff,ChevronRight,Pause} from 'lucide'
import {studio,defaultFinish,finishes} from './studio.js'
import {illustration,axes} from './art.js'
import {scopes,automaticTarget,isGemFinish} from './targets.js'
import {maxBytes} from './decode.js'

const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)]
const icons={Ruler,FolderOpen,Undo2,Redo2,Box,PanelRight,Download,ChevronDown,Image,Blend,MousePointer2,
  Orbit,Hand,ZoomIn,Scan,RotateCcw,Grid3X3,Play,CircleHelp,LockKeyhole,Boxes,Layers,Search,
  Info,SwatchBook,Sun,ShieldCheck,TriangleAlert,Minus,Plus,X,Eye,EyeOff,ChevronRight,Pause}
for(const i of $$('i[data-icon]')) i.replaceWith(createElement(icons[i.dataset.icon]))
for(const b of $$('button[title]')) if(!b.textContent.trim()) b.setAttribute('aria-label',b.title)
const mobile=matchMedia('(max-width:760px)')
function collapse(hide) {
  document.body.classList.toggle('hide',hide)
  $('#toggle').classList.toggle('active',!hide)
  $('#toggle').setAttribute('aria-expanded',!hide)
}
collapse(mobile.matches)
mobile.onchange=()=>collapse(mobile.matches)
$('#toggle').onclick=()=>collapse(!document.body.classList.contains('hide'))
illustration($('#drawing'))
let messageTimer
function toast(message,persistent=false){
  clearTimeout(messageTimer)
  $('#toast').textContent=message
  $('#toast').hidden=!message
  if(!persistent) messageTimer=setTimeout(()=>$('#toast').hidden=true,3600)
}
function modal(title,paragraphs,rows=[]){
  $('#modalTitle').textContent=title
  const content=$('#content')
  content.replaceChildren()
  for(const text of paragraphs) content.append(el('p',text))
  for(const [left,right] of rows){
    const row=el('div',left);row.append(el('b',right));content.append(row)
  }
  $('#modal').showModal()
}
function el(tag,text=''){const e=document.createElement(tag);e.textContent=text;return e}
$('#close').onclick=()=>$('#modal').close()
$('#modal').onclick=e=>{if(e.target===$('#modal')) $('#modal').close()}
$('#help').onclick=()=>modal('Using Mille Atelier',[
  'Open or drop a .jcd file to replace the current scene. Processing stays in this browser. Export changes before switching files.',
  'Click a surface to select it. Hover over a row to locate it in the model. Shift-click to combine selections. Double-click a component to frame it. On touch screens use two fingers to zoom and pan.',
  'Auto sends gemstone swatches to visible stones and metal swatches to the body. Selecting a part or choosing a target overrides Auto. Choose Auto again to resume it. Swatches preview on their own before opening a file.',
  'Under Studio lighting, Gem detail controls preview speed. Auto sharpens after movement. Low stays fast when zoomed in. High uses full resolution and may slow down navigation. PNG exports always use High.',
  'Use the design menu to see separated pieces or all source grids. The import report explains what was recovered.'
], [['Orbit','Drag'],['Pan','Right drag or Shift + drag'],['Zoom','Scroll or pinch'],['Select / Orbit / Pan / Zoom','V / O / H / Z'],['Fit / Reset camera','F / R'],['Wireframe / Grid','W / G'],['Auto rotate','Space'],['Inspector','I'],['Undo / Redo','⌘ Z / ⌘ Shift Z']])
let app
try {
  app=studio($('#view'),(camera,percent)=>{
    $('#percent').textContent=percent+'%'
    axes($('#axis svg'),camera)
  })
} catch(error) {
  console.error(error)
  modal('3D rendering unavailable',['WebGL 2 could not start. Enable hardware acceleration or try a current browser with WebGL 2 support.'])
  $$('.open').forEach(b=>b.disabled=true)
  throw error
}
let doc,items=[],selected=new Set(),expanded=new Set(),history=[],future=[],mode='shaded',tool='select',filename=''
let worker,request=0,spin=false,automatic=false
const fmt=n=>n.toLocaleString('en-US')
function report(){
  const {ignored,groups,controls,onyx,ranges}=doc
  const lines=[
    'This is an approximate preview. Splines, end conditions, millimetres and Z-up orientation are inferred. Complete solid groups use inferred unions, intersections and cuts with planar end caps. Other trims, overlaps and open edges may remain.',
    onyx?'The starting view matches the earlier onyx preview. Onyx is inferred from the file identity. Gold comes from the source labels.':
    'Finishes are inferred from source labels. CAD colours are approximate. Group and layer fields are experimental. Grids use recorded coordinates without applying nested transforms.',
    'Designs are split at gaps along X. Initial views hide likely cutters, repeated control grids and auxiliary geometry. Choose All source grids to inspect every recovered surface, including overlapping copies.'
  ]
  if(doc.collection)lines.push('Design labels and starting colours follow the supplied sheets. The loose pin extends beyond the setting and starts hidden. Show it in Components to see its full source length. Dimensions come from the file. The carat labels are design names.')
  if(doc.failed.length)lines.push('Some solid groups could not be evaluated. Their preview uses individual surfaces instead. Check the original CAD before relying on any dimensions.')
  lines.push('Brilliance simulates internal facets on compatible stone grids. Set it to zero for standard shading. PNG captures this effect. GLB keeps the source mesh with a standard physical material.')
  if(ignored[99]) lines.push('Type 99 references, including Diamond labels, are not reconstructed. Repeated layer −1 groups stay at their stored coordinates in All source grids. These may overlap. Dense files use adaptive tessellation.')
  if(ignored[5]) lines.push('Type 5 contours, including possible lettering, are omitted.')
  if(ignored[2]) lines.push('Standalone type 2 curves are omitted.')
  const rows=[['Design positions',ranges.length],['Surface grids',fmt(doc.gridCount)],['Control points',fmt(controls)],['Source groups',fmt(groups.length)],['Evaluated solids',fmt(doc.solids.length)],['Failed solids',fmt(doc.failed.length)],['Source triangles',fmt(doc.triangles)],['Visible now',fmt(items.filter(s=>s.visible).length)]]
  for(const [t,n] of Object.entries(ignored))rows.push(['Skipped type '+t,fmt(n)])
  modal('Import report',lines,rows)
}
$('#info').onclick=$('#filename').onclick=$('#report').onclick=report
$('#size').onclick=()=>{
  const rows=[]
  function add(name,arr){
    if(arr.length)rows.push([name,app.dimensions(arr).map(x=>x.toFixed(2)).join(' × ')+' mm'])
  }
  add('Visible',items.filter(s=>s.visible))
  add('Selection',active())
  for(const name of ['Bezel','Centre stone','Ring band','Stud post']){
    const arr=items.filter(s=>s.role===name)
    if(arr.length&&arr.every(s=>s.layout===arr[0].layout))add(name,arr)
  }
  const band=items.find(s=>s.section)
  if(band)rows.push(['Band at base · width × thickness',band.section.map(x=>x.toFixed(2)).join(' × ')+' mm'])
  modal('Model dimensions',[
    'Width × length × depth in the original CAD axes (X, Y, Z). In Top view, length runs from bottom to top. Front and side views show depth vertically.',
    'These are approximate outer bounds of the decoded meshes. They may differ from nominal sizes. Check in native CAD before manufacturing.'
  ],rows)
}
function iconButton(icon,title,fn) {
  const b=el('button');b.title=title;b.setAttribute('aria-label',title)
  b.append(createElement(icon));b.onclick=fn
  return b
}
function chip(finish) {
  if(app.swatches[finish]){
    const img=el('img');img.src=app.swatches[finish];img.alt='';return img
  }
  const dot=el('span');dot.className='dot';return dot
}
for(const [i,name] of Object.keys(finishes).entries()){
  const b=el('button')
  b.title=name;b.dataset.finish=name;b.append(chip(name),name)
  b.onclick=()=>applyFinish(name)
  $(i<6?'#metals':'#gems').append(b)
}
function active() {return items.filter(s=>selected.has(s.id))}
function targets() {return scopes(items,doc.onyx)}
function targetMenu(chosen) {
  const menu=$('#target')
  menu.replaceChildren()
  if(!doc.onyx)menu.add(new Option('Auto · metal / stone','auto'))
  let match
  for(const [key,arr] of Object.entries(targets())){
    if(!arr.length)continue
    menu.add(new Option(key+' ('+arr.length+')',key))
    if(!match&&chosen.length===arr.length&&arr.every(s=>selected.has(s.id)))match=key
  }
  if(automatic)menu.value='auto'
  else if(match)menu.value=match
  else{
    const label=!chosen.length?'Select a component':chosen.length===1?chosen[0].role||chosen[0].source+' #'+(chosen[0].id+1):chosen.length+' selected'
    const custom=new Option(label,'custom')
    custom.disabled=true
    menu.add(custom,0)
    menu.value='custom'
  }
}
$('#target').onchange=e=>{
  if(e.target.value==='auto'){
    automatic=true
    selected.clear()
    refresh()
  } else select(targets()[e.target.value])
}
function preview(name) {
  $('#drawing').hidden=!!name
  $('#sample').hidden=!name
  $('#welcome h1').textContent=name?name+' preview':'Open a JewelCAD file'
  $('#welcome p').textContent=name?'Open a .jcd file to apply materials to your design.':'Drop a .jcd file here or browse your device'
  if(name)$('#sample img').src=app.swatches[name]
  for(const b of $$('[data-finish]')){
    const checked=b.dataset.finish===name
    b.classList.toggle('active',checked)
    b.setAttribute('aria-pressed',checked)
  }
  if(mobile.matches)collapse(true)
}
$('#sample button').onclick=()=>preview(null)
function refresh() {
  const visible=items.filter(s=>s.visible)
  if(doc) app.update(items,mode)
  $('#export').disabled=!visible.length
  $('#undo').disabled=!history.length
  $('#redo').disabled=!future.length
  $('#count').textContent=fmt(items.length)
  $('#stats').textContent=doc?fmt(visible.length)+' visible · '+fmt(visible.reduce((n,s)=>n+s.index.length/3,0))+' triangles':''
  const chosen=active()
  if(doc)targetMenu(chosen)
  $('#original').disabled=$('#isolate').disabled=!chosen.length
  for(const b of $$('[data-finish]')){
    const name=b.dataset.finish
    b.title=!doc?'Preview '+name:automatic?name+' · '+(isGemFinish(name)?'Stones':'Body'):name
    const checked=chosen.length>0&&chosen.every(s=>s.finish===b.dataset.finish)
    b.classList.toggle('active',checked);b.setAttribute('aria-pressed',checked)
  }
  for(const b of $$('nav [data-tool],#fit,#spin,#reset,#angle,[data-mode],#minus,#plus,#percent'))b.disabled=!doc
  if(doc) drawList()
  $('#status').title=chosen.length?chosen.length+' selected':'Local processing'
}
function select(arr,add=false,reveal=false){
  automatic=!doc.onyx&&!arr.length
  const remove=arr.every(s=>selected.has(s.id))
  if(!add) selected.clear()
  for(const s of arr) if(add&&remove) selected.delete(s.id);else selected.add(s.id)
  if(reveal) {
    $('#search').value=''
    for(const s of arr) expanded.add(keyOf(s))
  }
  refresh()
  if(reveal) $('#list .row.active')?.scrollIntoView({block:'nearest'})
}
function keyOf(s){
  if(doc.onyx && s.role.startsWith('Band')) return 'Ring band'
  if(doc.onyx)return s.role+' #'+(s.id+1)
  if(s.role)return s.role
  return (s.source||'Unnamed')+' · L'+s.layer+(s.auxiliary?' · Aux':'')
}
function drawList(){
  const list=$('#list'),scroll=list.scrollTop,filter=$('#search').value.trim().toLowerCase()
  const grouped=new Map()
  for(const s of items) {
    const key=keyOf(s)
    if(filter&&!(key+' '+s.source+' '+(s.id+1)+' layer '+s.layer+' '+s.finish).toLowerCase().includes(filter))continue
    if(!grouped.has(key)) grouped.set(key,[])
    grouped.get(key).push(s)
  }
  list.replaceChildren()
  function row(arr,group=false,child=false) {
    const s=arr[0],name=keyOf(s),open=expanded.has(name)||filter
    const div=el('div')
    div.className=group?'group':'row'
    if(child)div.style.paddingLeft='19px'
    const checked=arr.every(x=>selected.has(x.id)),visible=arr.some(x=>x.visible)
    if(group&&!checked&&arr.some(x=>selected.has(x.id)))div.classList.add('partial')
    div.classList.toggle('active',checked);div.classList.toggle('off',!visible)
    if(group) div.append(iconButton(open?ChevronDown:ChevronRight,open?'Collapse':'Expand',()=>{
      if(open) expanded.delete(name);else expanded.add(name);drawList()
    }))
    const b=el('button')
    const label=group?name:s.role||((s.source||'Surface')+' #'+(s.id+1))
    b.title=group?'Select '+arr.length+' surfaces · '+label:
      [label,s.source,'Layer '+s.layer,s.inputs?s.inputs.length+' input grids':s.u+' × '+s.v+' controls','0x'+s.offset.toString(16),s.duplicate?'Repeated grid':s.operand?'Possible cutter':''].filter(Boolean).join(' · ')
    const finish=arr.every(x=>x.finish===s.finish)?s.finish:'Mixed'
    b.append(chip(finish),el('span',label),el('small',group?fmt(arr.length):finish))
    b.setAttribute('aria-pressed',checked)
    const ids=arr.map(x=>x.id)
    b.onpointerenter=e=>{if(e.pointerType==='mouse')app.highlight(ids)}
    b.onpointerleave=()=>app.highlight()
    b.onclick=e=>{
      select(arr,e.shiftKey||e.ctrlKey||e.metaKey)
      if(e.detail===2)app.fit(null,new Set(ids))
    }
    div.append(b,iconButton(visible?Eye:EyeOff,(visible?'Hide ':'Show ')+label,()=>change(arr,'visible',()=>!visible)))
    list.append(div)
  }
  for(const [key,arr] of grouped){
    if(arr.length>1) row(arr,true)
    if(arr.length===1||expanded.has(key)||filter) for(const s of arr)row([s],false,arr.length>1)
  }
  if(!grouped.size) list.append(el('small','No matching components'))
  list.scrollTop=scroll
}
function change(arr,key,value){
  const edits=arr.map(s=>[s,key,s[key],value(s)]).filter(x=>x[2]!==x[3])
  if(!edits.length)return
  history.push(edits);if(history.length>80)history.shift()
  future=[]
  for(const [s,k,,v] of edits)s[k]=v
  refresh()
}
function replay(undo){
  const edits=(undo?history:future).pop()
  if(!edits)return
  for(const [s,k,before,after] of edits)s[k]=undo?before:after
  ;(undo?future:history).push(edits)
  refresh()
}
$('#undo').onclick=()=>replay(true)
$('#redo').onclick=()=>replay(false)
function applyFinish(name){
  if(!doc)return preview(name)
  if(automatic&&name) {
    const group=automaticTarget(items,name)
    if(!group.length){
      toast((isGemFinish(name)?'No visible stone recognized.':'No visible body recognized.')+' Select a component to apply '+name+'.')
      return
    }
    selected=new Set(group.map(s=>s.id))
    refresh()
  }
  const chosen=active()
  if(!chosen.length) {
    toast('Select a component or choose a target under Materials.')
    $('#target').focus()
    return
  }
  if(mode==='wire') setMode('shaded')
  const visible=chosen.filter(s=>s.visible)
  const changed=visible.filter(s=>s.finish!==(name||s.initial))
  change(chosen,'finish',s=>name||s.initial)
  if(mobile.matches)collapse(true)
  if(!visible.length)toast('Material set on hidden surfaces. Use the eye icon to show them.')
  else if(!changed.length)toast((name||'Original material')+' already applied')
  else toast((name||'Original material')+(automatic&&name?(isGemFinish(name)?' on stones':' on body'):'')+' · '+changed.length+' visible surface'+(changed.length===1?'':'s')+' updated')
}
$('#original').onclick=()=>applyFinish()
$('#searchBtn').onclick=()=>{
  const input=$('#search')
  input.hidden=!input.hidden;input.value='';drawList()
  if(!input.hidden)input.focus()
}
$('#search').oninput=drawList
$('#all').onclick=()=>select(items.filter(s=>s.visible))
$('#isolate').onclick=()=>{change(items,'visible',s=>selected.has(s.id));app.fit()}
$('#restore').onclick=()=>{change(items,'visible',s=>s.start);setAngle('Perspective')}
function layout(value,angle){
  const all=value==='source',together=value==='together'
  $('#parts').hidden=!doc.collection||all
  const part=$('#parts').hidden?'all':$('#part').value
  items=doc.surfaces.filter(s=>all?!s.inputs:!s.auxiliary&&!s.consumed&&(together||s.layout===Number(value))&&
    (part==='all'||(part==='base')===!!s.attachment))
  if(!items.length)items=doc.surfaces
  const hasPreview=items.some(s=>s.preview)
  for(const s of doc.surfaces)s.visible=false
  for(const s of items)s.visible=s.start=all||!hasPreview||s.preview
  app.update(doc.surfaces,mode)
  $('#search').value='';$('#list').scrollTop=0
  expanded.clear();selected.clear();history=[];future=[]
  automatic=!doc.onyx
  if(!automatic){
    const choices=targets()
    const band=choices['Ring band']
    for(const s of band.length?band:choices['All visible'])selected.add(s.id)
  }
  refresh()
  setAngle(angle||(together||all&&doc.ranges.length>2?'Front':'Perspective'))
}
$('#layout').onchange=e=>layout(e.target.value,doc.collection&&/^\d+$/.test(e.target.value)?$('#angle').value:null)
$('#part').onchange=()=>layout($('#layout').value,$('#angle').value)
function opened(result,name){
  // Discard the previous scene's IDs before setMode can touch new meshes.
  items=[];selected.clear();expanded.clear()
  filename=name;doc=result
  doc.gridCount=doc.surfaces.length
  doc.surfaces.push(...doc.solids)
  $('#size').hidden=false
  $('#part').value='all'
  $('#part').options[2].textContent=doc.collection==='Ring'?'Band only':'Post only'
  for(const s of doc.surfaces)s.finish=s.initial=defaultFinish(s,doc.onyx)
  app.load(doc)
  $('#welcome').hidden=true
  $('#filename span').textContent=name
  $('#filename').title=name+' · Import report'
  for(const q of ['#filename','#info','#searchBtn']) $(q).disabled=false
  for(const q of ['#actions','#report','#layouts','#targetRow']) $(q).hidden=false
  $('#empty').hidden=$('#search').hidden=true
  const menu=$('#layout')
  menu.replaceChildren()
  doc.ranges.forEach((range,i)=>menu.add(new Option(range.label||(doc.onyx?['Ring','Detached setting'][i]:'Design '+(i+1)+' / '+doc.ranges.length),i)))
  if(doc.ranges.length>1)menu.add(new Option('All designs','together'))
  menu.add(new Option('All source grids','source'))
  setSpin(false);setTool('select');setMode('shaded');layout('0')
  if(mobile.matches)collapse(true)
  toast(fmt(doc.gridCount)+' grids recovered · '+(doc.solids.length?doc.solids.length+' solids evaluated':'See import report for limitations'))
}
async function load(file){
  if(!file)return
  const ticket=++request
  worker?.terminate()
  if(!/\.jcd$/i.test(file.name))return toast('Choose a JewelCAD file with the .jcd extension.')
  if(file.size>maxBytes)return toast('This viewer supports files up to 48 MB.')
  toast('Reading geometry and evaluating cuts…',true)
  try {
    const buffer=await file.arrayBuffer()
    if(ticket!==request)return
    worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>{
      if(ticket!==request)return
      worker.terminate()
      if(data.error) {toast('');modal('Could not open file',[data.error,'The current scene was left unchanged.']);return}
      opened(data,file.name)
    }
    worker.onerror=()=>{worker.terminate();toast('Conversion stopped. Try a smaller file or reload the viewer.')}
    worker.postMessage(buffer,[buffer])
  }catch(e){toast(e.message)}
}
$$('.open').forEach(b=>b.onclick=()=>$('#file').click())
$('#file').onchange=e=>{load(e.target.files[0]);e.target.value=''}
window.ondragover=e=>{e.preventDefault();$('#drag').hidden=false}
window.ondragleave=e=>{if(!e.relatedTarget)$('#drag').hidden=true}
window.ondrop=e=>{e.preventDefault();$('#drag').hidden=true;load(e.dataTransfer.files[0])}
function setAngle(name){
  $('#angle').value=name
  app.fit(name)
}
$('#angle').onchange=e=>setAngle(e.target.value)
$('#axis').onclick=e=>{const view=e.target.closest('g')?.dataset.view;if(view&&doc)setAngle(view)}
function setMode(m){
  mode=m
  $$('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode))
  if(doc)app.update(items,mode)
}
$$('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode))
function setTool(t){
  tool=t;app.setTool(t)
  $$('[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===t))
}
$$('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool))
function setSpin(value){
  spin=value;app.spin(value)
  $('#spin').classList.toggle('active',spin)
  $('#spin').replaceChildren(createElement(spin?Pause:Play))
}
$('#spin').onclick=()=>setSpin(!spin)
$('#fit').onclick=$('#percent').onclick=()=>app.fit()
$('#reset').onclick=()=>{setSpin(false);setAngle('Perspective')}
$('#plus').onclick=()=>app.zoom(.8)
$('#minus').onclick=()=>app.zoom(1.25)
$('#grid').onclick=()=>$('#grid').classList.toggle('active',$('#stage').classList.toggle('grid'))
let start
app.canvas.addEventListener('pointerdown',e=>{
  if(mobile.matches)collapse(true)
  start=e.isPrimary&&e.button===0?[e.clientX,e.clientY]:null
})
app.canvas.addEventListener('pointerup',e=>{
  if(!doc||tool!=='select'||!start||Math.hypot(start[0]-e.clientX,start[1]-e.clientY)>5)return
  const id=app.pick(e),s=doc.surfaces[id]
  if(!s)return select([])
  const band=doc.onyx&&keyOf(s)==='Ring band'&&!e.altKey
  const hits=band?items.filter(x=>keyOf(x)==='Ring band'):[s]
  select(hits,e.shiftKey||e.ctrlKey||e.metaKey,true)
  toast(band?'Ring band · Alt-click for one half':(s.role||s.source+' #'+(s.id+1))+' · '+s.finish)
})
app.canvas.ondblclick=e=>{
  if(!doc)return
  const id=app.pick(e)
  if(id!==undefined)app.fit(null,new Set([id]))
}
const detail=$('#gemDetail')
const detailKey='atelier.gemDetail'
try {
  const saved=localStorage.getItem(detailKey)
  if(['auto','low','high'].includes(saved))detail.value=saved
} catch { /* Storage is optional in private windows. */ }
app.setGemDetail(detail.value)
detail.onchange=()=>{
  app.setGemDetail(detail.value)
  try {localStorage.setItem(detailKey,detail.value)} catch { /* Session only. */ }
}
let standardShading=false
function lights() {
  const x=Number($('#exposure').value)/100,r=Number($('#rotation').value)
  $('#exposure').nextElementSibling.value=x.toFixed(2)
  $('#rotation').nextElementSibling.value=r+'°'
  const brilliance=Number($('#brilliance').value)
  $('#brilliance').nextElementSibling.value=brilliance+'%'
  app.lights(r,x,brilliance/100)
  if(doc && standardShading!==(brilliance===0))app.update(items,mode)
  standardShading=brilliance===0
}
$('#brilliance').oninput=$('#exposure').oninput=$('#rotation').oninput=lights
$('#lightReset').onclick=()=>{$('#brilliance').value=100;$('#exposure').value=104;$('#rotation').value=29;lights()}
$('#export').onclick=()=>$('#exportMenu').hidden=!$('#exportMenu').hidden
document.addEventListener('click',e=>{if(!e.target.closest('#export')) $('#exportMenu').hidden=true})
for(const id of ['glb','png','clearPng']) $('#'+id).onclick=async()=>{
  const name=filename.replace(/\.jcd$/i,id==='glb'?'.glb':'.png')
  try {
    toast('Preparing export…',true)
    const blob=id==='glb'?await app.glb(items,doc):await app.png(id==='clearPng')
    const link=el('a')
    link.href=URL.createObjectURL(blob);link.download=name;link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    toast('Exported '+name)
  } catch(e){toast('Export failed. '+e.message)}
}
window.addEventListener('keydown',e=>{
  const k=e.key.toLowerCase()
  if($('#modal').open||e.target.matches('input[type=search],select'))return
  if(k==='escape'){$('#exportMenu').hidden=true;if(doc)select([]);return}
  if(e.metaKey||e.ctrlKey){
    if(k==='o'){e.preventDefault();$('#file').click()}
    if(k==='z'){e.preventDefault();replay(!e.shiftKey)}
    return
  }
  if(k==='i'){$('#toggle').click();return}
  if(k===' '&&e.target!==document.body)return
  const q={v:'[data-tool=select]',o:'[data-tool=orbit]',h:'[data-tool=pan]',z:'[data-tool=zoom]',
    f:'#fit',r:'#reset',g:'#grid',' ':'#spin','?':'#help',w:mode==='wire'?'[data-mode=shaded]':'[data-mode=wire]'}[k]
  if(q){e.preventDefault();$(q).click()}
})
refresh()

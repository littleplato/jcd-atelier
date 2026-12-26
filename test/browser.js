import {chromium} from 'playwright'
import {readFileSync,mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
const dir=mkdtempSync(tmpdir()+'/atelier-')
console.log(dir)
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1376,height:858},acceptDownloads:true})
  const errors=[]
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>{errors.push(e);console.log(e)})
  page.on('console',e=>{if(['warning','error'].includes(e.type()))console.log(e.text().slice(0,200))})
  const url=process.env.APP_URL||'http://127.0.0.1:5173/'
  if(process.env.APP_URL) {
    await page.route('**/*',route=>{
      const req=route.request(), u=new URL(req.url())
      if(u.origin===new URL(url).origin && req.method()==='GET' && !u.search &&
        (u.pathname==='/' || u.pathname==='/mark.svg' || /^\/assets\/[A-Za-z0-9_-]+\.(css|js|wasm)$/.test(u.pathname)))return route.continue()
      errors.push('Unexpected request blocked')
      return route.abort()
    })
  }
  await page.goto(url)
  const wait=ms=>page.waitForTimeout(ms)
  const shot=async label=>{await wait(600);await page.screenshot({path:dir+'/'+label+'.png'})}
  const click=q=>page.locator(q).first().click()
  const load=async file=>{
    const path=(process.env.JCD_DIR||'fixtures')+'/'+file+'.jcd'
    if(file==='earring'){
      await page.evaluate(({data,name})=>{
        const dt=new DataTransfer()
        dt.items.add(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name))
        window.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,cancelable:true}))
      },{data:readFileSync(path).toString('base64'),name:file+'.jcd'})
    }else await page.setInputFiles('#file',path)
    await page.waitForFunction(f=>document.querySelector('#filename span').textContent===f+'.jcd',file)
    await wait(400)
    console.log(file,await page.textContent('#stats'))
  }
  await page.waitForSelector('[data-finish]')
  await shot('welcome')
  await load('onyx')
  await shot('onyx')
  await click('.group button:first-child')
  await click('[data-finish="Rose gold"]')
  assert.equal(await page.locator('.row.active small').first().textContent(),'Rose gold')
  await click('#undo');assert.equal(await page.locator('.row.active small').first().textContent(),'Onyx')
  await click('#redo')
  await page.waitForSelector('#toast',{state:'hidden'})
  await shot('rose')
  const download=async kind=>{
    await click('#export')
    const downloaded=page.waitForEvent('download')
    await click('#'+kind)
    const file=await downloaded
    const bytes=readFileSync(await file.path())
    console.log(kind,bytes.length)
    return bytes
  }
  const bytes=await download('glb')
  assert.equal(bytes.toString('ascii',0,4),'glTF')
  const json=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
  assert.equal(json.meshes.length,4)
  assert.equal(json.materials[json.meshes[0].primitives[0].material].name,'Rose gold')
  await click('.row button:first-child')
  await click('[data-finish="Emerald"]')
  const changed=await download('glb')
  const model=JSON.parse(changed.toString('utf8',20,20+changed.readUInt32LE(12)))
  assert.deepEqual(model.meshes.slice(0,2).map(m=>model.materials[m.primitives[0].material].name),['Emerald','Rose gold'])
  await click('#undo')
  const png=await download('png')
  assert.equal(png.readUInt32BE(16),2400)
  await click('[data-mode=wire]');await shot('wire')
  await click('[data-mode=shaded]')
  await page.selectOption('#angle','Bottom')
  await click('#reset')
  await click('#plus')
  await click('#fit')
  await page.setInputFiles('#file',{name:'bad.jcd',mimeType:'application/octet-stream',buffer:Buffer.from('bad')})
  await page.waitForSelector('#modal[open]');await click('#close')
  assert.equal(await page.textContent('#count'),'9')
  for(const tag of ['R','E']){
    await load(tag==='R'?'ring':'earring')
    assert.equal(await page.locator('#layout option').count(),8)
    await shot(tag)
    await page.selectOption('#angle','Front')
    await page.selectOption('#part','head')
    assert.equal(await page.inputValue('#angle'),'Front')
    await click('#size')
    assert.match(await page.textContent('#content'),/Bezel7\.38 × 11\.01 × 5\.99 mm/)
    await click('#close')
    await shot(tag+'-basket')
    await page.selectOption('#part','base')
    assert.equal(await page.locator('#list .row, #list .group').count(),tag==='R'?2:1)
    assert.match(await page.textContent('#list'),tag==='R'?/Ring band/:/Stud post/)
    await click('#plus')
    await page.waitForFunction(()=>document.querySelector('#percent').textContent==='125%')
    await page.selectOption('#part','all')
    await page.selectOption('#angle','Perspective')
    await page.selectOption('#layout','5')
    await shot(tag+'6')
    await page.selectOption('#layout','together')
    await shot(tag+'all')
    await page.selectOption('#layout','source')
    assert.equal((await page.textContent('#count')).replaceAll(',',''),'2388')
    await page.selectOption('#layout','0')
  }
  await page.setViewportSize({width:390,height:844})
  await shot('mobile');await click('#toggle');await shot('mobile-panel')
  assert.deepEqual(errors,[])
  console.log('Passed')
} finally {await browser.close()}

import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1250,height:840}})
  const url=process.env.APP_URL||'http://127.0.0.1:5173/'
  const errors=[]
  if(process.env.APP_URL) await page.route('**/*',route=>{
    const req=route.request(),u=new URL(req.url())
    if(u.origin===new URL(url).origin && req.method()==='GET'&&!u.search&&
      (u.pathname==='/'||u.pathname==='/mark.svg'||/^\/assets\/[A-Za-z0-9_-]+\.(css|js|wasm)$/.test(u.pathname)))return route.continue()
    errors.push('Unexpected request blocked')
    return route.abort()
  })
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-800))})
  await page.goto(url)
  await page.waitForSelector('[data-finish]')
  assert.equal(await page.inputValue('#gemDetail'),'auto')
  await page.selectOption('#gemDetail','low')
  await page.reload()
  await page.waitForSelector('[data-finish]')
  assert.equal(await page.inputValue('#gemDetail'),'low')
  console.log('Disabled before opening:',await page.locator('[data-finish]:disabled').count())
  const click=name=>page.locator('[data-finish="'+name+'"]').click()
  await click('Ruby')
  assert.equal(await page.textContent('#welcome h1'),'Ruby preview')
  await click('Onyx')
  assert.equal(await page.textContent('#welcome h1'),'Onyx preview')
  const capture=async()=>{
    await page.waitForTimeout(300)
    const rect=await page.locator('#view').boundingBox()
    const png=await page.screenshot({clip:{x:rect.x+10,y:rect.y+67,width:rect.width-20,height:rect.height-205}})
    return page.evaluate(async data=>{
      const image=await createImageBitmap(new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))]))
      const ctx=new OffscreenCanvas(image.width,image.height).getContext('2d')
      ctx.drawImage(image,0,0)
      const now=ctx.getImageData(0,0,image.width,image.height).data
      let pixels=0
      if(window.last)for(let i=0;i<now.length;i+=4) if(Math.abs(now[i]-last[i])+Math.abs(now[i+1]-last[i+1])+Math.abs(now[i+2]-last[i+2])>30)pixels++
      window.last=now
      return pixels
    },png.toString('base64'))
  }
  async function exported(){
    const download=page.waitForEvent('download')
    await page.click('#export')
    await page.click('#glb')
    const data=readFileSync(await (await download).path())
    const glb=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)))
    return glb.nodes.filter(n=>n.mesh!==undefined).map(n=>({
      source:n.extras.sourceMaterial,
      finish:glb.materials[glb.meshes[n.mesh].primitives[0].material].name
    }))
  }
  for(const file of ['ring','earring','onyx']){
    await page.setInputFiles('#file',(process.env.JCD_DIR||'fixtures')+'/'+file+'.jcd')
    await page.waitForFunction(f=>document.querySelector('#filename span').textContent===f+'.jcd',file)
    if(file!=='onyx'){
      assert.equal(await page.inputValue('#target'),'auto')
      const before=await exported()
      await click('Emerald')
      const after=await exported()
      assert.equal(before.filter(m=>m.source==='Diamond').length,1)
      assert.deepEqual(after,before.map(m=>m.source==='Diamond'?{...m,finish:'Emerald'}:m))
      // The export menu closes over the component list. Move off the list
      // so its temporary hover highlight doesn't mask the gemstone.
      await page.mouse.move(300,300)
      await page.selectOption('#angle','Top')
      await capture()
      if(file==='ring'){
        await page.selectOption('#gemDetail','high')
        await page.waitForTimeout(600)
        assert.ok(await capture()>300,'High detail did not refine the stone')
        await page.selectOption('#gemDetail','low')
        assert.ok(await capture()>300,'Low detail did not restore the fast preview')
        await page.selectOption('#gemDetail','auto')
        await page.waitForTimeout(600)
        assert.ok(await capture()>300,'Auto did not sharpen the idle preview')
        await page.selectOption('#gemDetail','low')
        await capture()
      }
      const brilliance=page.locator('#brilliance')
      await brilliance.press('Home')
      assert.equal(await brilliance.inputValue(),'0')
      assert.ok(await capture()>300,'Disabling brilliance did not change the stone')
      await brilliance.press('End')
      assert.ok(await capture()>300,'Restoring brilliance did not change the stone')
      await page.click('#lightReset')
      assert.equal(await page.inputValue('#gemDetail'),'low')
      assert.equal(await brilliance.inputValue(),'100')
      assert.ok(await capture()>300,'Reset did not change gemstone highlights')
      if(file==='ring'){
        const download=page.waitForEvent('download')
        await page.click('#export')
        await page.click('#png')
        const bytes=readFileSync(await (await download).path())
        assert.equal(Math.max(bytes.readUInt32BE(16),bytes.readUInt32BE(20)),2400)
        assert.ok(bytes.length>100000,'Unexpectedly small emerald render')
        await page.selectOption('#gemDetail','high')
        const second=page.waitForEvent('download')
        await page.click('#export')
        await page.click('#png')
        const high=readFileSync(await (await second).path())
        assert.ok(bytes.equals(high),'Gem detail changed the PNG export')
        await page.selectOption('#gemDetail','low')
      }
      const rect=await page.locator('#view').boundingBox()
      await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2)
      assert.equal(await page.inputValue('#target'),'Stones')
      await click('Ruby')
      assert.deepEqual(await exported(),before.map(m=>m.source==='Diamond'?{...m,finish:'Ruby'}:m))
      await page.selectOption('#target','auto')
      await page.click('#reset')
    }
    await capture()
    for(const name of (process.env.FULL&&file==='onyx'?await page.locator('[data-finish]').allTextContents():['Sapphire','Silver','Emerald'])){
      await click(name)
      const pixels=await capture()
      console.log(file.slice(0,12),name,pixels)
      assert.ok(pixels>(file==='onyx'||name==='Silver'?5000:300),'Too few viewport pixels changed')
    }
    const secondary=file==='onyx'?'Setting':'Stones'
    await page.selectOption('#target',secondary)
    await click('Sapphire')
    const delta=await capture()
    console.log(secondary,delta)
    assert.ok(delta>300,'Secondary selection did not change')
    await page.locator('#undo').click()
    assert.ok(await capture()>300,'Undo did not change the preview')
  }
  assert.deepEqual(errors,[])
} finally{await browser.close()}

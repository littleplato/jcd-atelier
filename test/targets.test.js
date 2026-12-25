import test from 'node:test'
import assert from 'node:assert/strict'
import {automaticTarget,scopes} from '../src/targets.js'
import {finishes} from '../src/studio.js'

const part=(source,visible=true)=>({source,visible})
test('gem swatches leave the band, CAD colours and settings untouched',()=>{
  const stones=[part('Diamond'),part('D_Blue')]
  const body=[part('GOLD'),part('Gold'),part('M_Orange'),part('M_BLACK-1')]
  const items=[...stones,...body,part('Diamond',false),part('Gold',false)]
  for(const name of Object.keys(finishes)) {
    const metal=['Yellow gold','White gold','Rose gold','Silver','Platinum'].includes(name)
    assert.deepEqual(automaticTarget(items,name),metal?body:stones,name)
    for(const surface of automaticTarget(items,name))surface.finish=name
  }
  assert.deepEqual(scopes(items,false).Stones,stones)
})
test('missing or hidden stones never redirect a gem to a band',()=>{
  assert.deepEqual(automaticTarget([part('Diamond',false),part('Gold')],'Emerald'),[])
  assert.deepEqual(automaticTarget([part('Diamond')],'Silver'),[])
})

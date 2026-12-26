import {execFileSync} from 'node:child_process'
import {readdirSync,writeFileSync} from 'node:fs'

// Only the expected application assets may leave this checkout.
for (const path of readdirSync('dist',{recursive:true})) {
  if (!['assets','index.html','mark.svg','_headers','manifold-license.txt'].includes(path) &&
      !/^assets\/manifold-[\w-]+\.wasm$/.test(path) &&
      !/^assets\/[\w-]+\.(js|css)$/.test(path)) {
    throw Error('Unexpected public asset: '+path)
  }
}
const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
if(!/^[a-f0-9]{40}$/.test(commit))throw Error('Missing source revision')
writeFileSync('dist/revision.json',JSON.stringify({commit})+'\n')

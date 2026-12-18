import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {isChristmas} from '../src/character/season.mjs'
for(const year of [2026,2027,2028]){
 for(const [month,day,hour,active] of [[11,30,23,false],[12,1,0,true],[12,31,23,true],[1,1,0,true],[1,6,23,true],[1,7,0,false],[7,1,12,false]])
  assert.equal(isChristmas(new Date(year,month-1,day,hour,59)),active)
}
function rig(file){
 const bytes=readFileSync('public/louis/'+file)
 const glb=file.endsWith('.bin')?gunzipSync(bytes):bytes
 const end=20+glb.readUInt32LE(12)
 const doc=JSON.parse(glb.subarray(20,end))
 function data(i){
  const accessor=doc.accessors[i],view=doc.bufferViews[accessor.bufferView]
  const start=end+8+(view.byteOffset||0)
  return glb.subarray(start,start+view.byteLength)
 }
 return {doc,data}
}
const original=rig('LUCID-v12-lite.bin'),master=rig('xmas/LUCID.glb'),web=rig('xmas/LUCID-lite.bin')
const names=rig=>rig.doc.animations.map(a=>a.name).sort()
assert.equal(names(web).length,23)
assert.deepEqual(names(web),names(original))
const hat=web.doc.nodes.findIndex(n=>n.name==='LUCID_SantaHat')
assert(web.doc.nodes.some(n=>n.name==='head'&&n.children.includes(hat)))
for(const [i,a] of web.doc.animations.entries()){
 assert(a.channels.some(c=>c.target.node===hat&&c.target.path==='weights'),a.name)
 assert.deepEqual(a,master.doc.animations[i])
 for(const {input,output} of a.samplers){
  assert(web.data(input).equals(master.data(input)),a.name)
  assert(web.data(output).equals(master.data(output)),a.name)
 }
}
console.log('21 date checks, 23 clips including hat weights and all animation buffers passed')

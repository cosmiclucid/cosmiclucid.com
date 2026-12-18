// Offline derivative of the v12 rig. Run with meshoptimizer@0.22.0 on NODE_PATH
// and ffmpeg on PATH (or set FFMPEG). The original GLB is never overwritten.
const {MeshoptSimplifier: meshopt}=require('meshoptimizer');
const {readFileSync,writeFileSync}=require('node:fs');
const {execFileSync}=require('node:child_process');
// Run again with --lite to reuse the web textures for the smaller interactive rig.
const lite=process.argv.includes('--lite');
const {gzipSync,gunzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');

const christmas=process.argv.includes('--christmas');
if(christmas && !lite) throw Error('Use --christmas with --lite');
const raw=readFileSync(christmas?'public/louis/xmas/LUCID.glb':'public/louis/LUCID-v12.glb');
const length=raw.readUInt32LE(12);
const doc=JSON.parse(raw.subarray(20,20+length));
const views=doc.bufferViews.map(v=>{
  assert(!v.byteStride);
  const start=28+length+v.byteOffset;
  return raw.subarray(start,start+v.byteLength);
});
const types={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const width={VEC2:2,VEC3:3,VEC4:4,SCALAR:1};
function array(info){
  const view=views[info.bufferView];
  assert(!info.byteOffset);
  return new types[info.componentType](view.buffer,view.byteOffset,view.length/types[info.componentType].BYTES_PER_ELEMENT);
}
function store(info,data){
  views[info.bufferView]=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
}
// Remap skin, normals, custom shading attributes and sparse facial morphs together.
function remap(id,map,count){
  const a=doc.accessors[id],stride=width[a.type];
  assert(a.count>=map.length);
  a.count=count;
  if(a.sparse){
    const s=a.sparse,idx=array(s.indices),values=array({...s.values,componentType:a.componentType});
    const kept=Array.from(idx.keys()).filter(i=>map[idx[i]]<count).sort((i,j)=>map[idx[i]]-map[idx[j]]);
    assert(kept.length);
    s.count=kept.length;
    store(s.indices,idx.constructor.from(kept,i=>map[idx[i]]));
    const data=new values.constructor(kept.length*stride);
    kept.forEach((old,k)=>data.set(values.subarray(old*stride,(old+1)*stride),k*stride));
    store(s.values,data);
  }else{
    const src=array(a),out=new src.constructor(count*stride);
    for(let i=0;i<map.length;i++)if(map[i]<count){
      for(let j=0;j<stride;j++)out[map[i]*stride+j]=src[i*stride+j];
    }
    store(a,out);
  }
  if(a.min){
    const src=array(a.sparse?{...a.sparse.values,componentType:a.componentType}:a);
    a.min=Array(stride).fill(a.sparse?0:Infinity);
    a.max=Array(stride).fill(a.sparse?0:-Infinity);
    for(let i=0;i<src.length;i++){
      const j=i%stride;
      a.min[j]=Math.min(a.min[j],src[i]);a.max[j]=Math.max(a.max[j],src[i]);
    }
  }
}
async function pack(){
  await meshopt.ready;
  meshopt.useExperimentalFeatures=true;
  for(const mesh of doc.meshes){
    const ratio=lite ? {LUCID_Body:.28,LUCID_Head:.20,LUCID_Hand_L:.26,LUCID_Hand_R:.26,LUCID_Jewelry:.32,LUCID_Sunglasses:.38,Himmelsplanet:.25}[mesh.name]
      : {LUCID_Body:.46,LUCID_Head:.32,LUCID_Hand_L:.38,LUCID_Hand_R:.38,LUCID_Jewelry:.52,LUCID_Sunglasses:.6,Himmelsplanet:.45}[mesh.name];
    if(!ratio)continue;
    for(const p of mesh.primitives){
      const index=doc.accessors[p.indices];
      if(index.count<9000)continue;
      const pos=array(doc.accessors[p.attributes.POSITION]);
      const normals=array(doc.accessors[p.attributes.NORMAL]);
      const [reduced]=meshopt.simplifyWithAttributes(new Uint32Array(array(index)),pos,3,normals,3,[.02,.02,.02],null,3*Math.floor(index.count*ratio/3),lite ? .0035 : .002,['LockBorder']);
      const [map,count]=meshopt.compactMesh(reduced);
      console.log(mesh.name,index.count/3,'->',reduced.length/3);
      assert(map.length<=pos.length/3);
      index.count=reduced.length;
      index.componentType=count<65535?5123:5125;
      store(index,new types[index.componentType](reduced));
      if(index.max){index.max=[count-1];index.min=[0];}
      for(const attr of [p.attributes,...(p.targets||[])])for(const id of Object.values(attr))remap(id,map,count);
    }
  }
  if(lite){
    const web=gunzipSync(readFileSync('public/louis/LUCID-v12-web.bin'));
    const offset=web.readUInt32LE(12);
    const old=JSON.parse(web.subarray(20,20+offset));
    doc.images.forEach((img,i)=>{
      const source=old.images[i];
      assert.equal(source.name,img.name);
      assert.equal(source.mimeType,img.mimeType);
      const v=old.bufferViews[source.bufferView],start=28+offset+v.byteOffset;
      views[img.bufferView]=web.subarray(start,start+v.byteLength);
    });
    // Keep the glTF attribute format, 11 fractional bits for shading and 16 for UV.
    for(const mesh of doc.meshes)for(const p of mesh.primitives){
      for(const [name,scale] of [['NORMAL',2048],['_LUCID',2048],['TEXCOORD_0',65536]]){
        const attr=doc.accessors[p.attributes[name]];
        if(!attr||attr.componentType!==5126||attr.sparse)continue;
        assert(!attr.min&&!attr.max);
        const data=array(attr);
        for(let i=0;i<data.length;i++)data[i]=Math.round(data[i]*scale)/scale;
      }
    }
  } else for(const [i,size] of [[0,2048],[1,1024],[5,256],[6,1024],[7,1024]]){
    const img=doc.images[i];
    const args=['-loglevel','error','-i','pipe:0','-vf','scale='+size+':'+size+':force_original_aspect_ratio=decrease:flags=lanczos','-frames:v','1','-f','image2pipe'];
    views[img.bufferView]=execFileSync(process.env.FFMPEG||'ffmpeg',[...args,...(img.mimeType==='image/jpeg'?['-c:v','mjpeg','-q:v','3']:['-c:v','png']),'pipe:1'],{input:views[img.bufferView],maxBuffer:20<<20});
  }
  const chunks=[];
  // Keep every accessor and view intact, sharing only exact binary duplicates.
  const firstView=new Map();
  let bytes=0;
  views.forEach((data,i)=>{
    const hash=createHash('sha256').update(data).digest('hex');
    const original=firstView.get(hash);
    if(original!==undefined && views[original].equals(data)){
      Object.assign(doc.bufferViews[i],{byteOffset:doc.bufferViews[original].byteOffset,byteLength:data.length});
      return;
    }
    firstView.set(hash,i);
    const pad=(-data.length)&3;
    Object.assign(doc.bufferViews[i],{byteOffset:bytes,byteLength:data.length});
    chunks.push(data,Buffer.alloc(pad));bytes+=data.length+pad;
  });
  doc.buffers[0].byteLength=bytes;
  const json=Buffer.from(JSON.stringify(doc));
  const size=(json.length+3)&~3;
  const head=Buffer.alloc(20+size+8,32);
  [0x46546c67,2,head.length+bytes,size,0x4e4f534a].forEach((v,i)=>head.writeUInt32LE(v,4*i));
  json.copy(head,20);
  head.writeUInt32LE(bytes,20+size);head.writeUInt32LE(0x004e4942,24+size);
  const result=gzipSync(Buffer.concat([head,...chunks]),{level:9});
  console.log(raw.length,'->',result.length);
  writeFileSync(christmas ? 'public/louis/xmas/LUCID-lite.bin' : lite ? 'public/louis/LUCID-v12-lite.bin' : 'public/louis/LUCID-v12-web.bin',result);
}
pack().catch(e=>{console.error(e);process.exitCode=1;});

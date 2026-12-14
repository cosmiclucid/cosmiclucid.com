import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, AdditiveBlending } from 'three';

// Eight sampled cross-sections per Blender strand, in the character's space.
export function blueAura(buffer) {
  const view = new DataView(buffer);
  const strands = view.getUint16(0,true), frames = view.getUint16(2,true), fps = view.getUint16(4,true)/3;
  const samples = new Int16Array(buffer,6+strands*3);
  const stride = samples.length/frames;
  const colors = [], ends = [];
  let point = 0;
  const palette = [[.025,.12,1],[.035,.4,1],[.23,.75,1]];
  for(let i=0;i<strands;i++) {
    const count=view.getUint16(6+i*3,true), rgb=palette[view.getUint8(8+i*3)];
    for(let n=0;n<count-1;n++) for(const j of [n,n+1]) {
      ends.push((point+j)*3);
      colors.push(...rgb.map(channel=>channel*(1-.83*j/(count-1))));
    }
    point+=count;
  }
  const geo=new BufferGeometry();
  const positions=new Float32BufferAttribute(new Float32Array(ends.length*3),3);
  geo.setAttribute('position',positions);
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  const mat=new LineBasicMaterial({vertexColors:true,transparent:true,opacity:.85,blending:AdditiveBlending,depthWrite:false});
  const mesh=new LineSegments(geo,mat);
  mesh.frustumCulled=false;
  return {mesh,update(time,x,y) {
    const frame=time*fps%frames, mix=frame%1;
    const a=Math.floor(frame)*stride,b=((Math.floor(frame)+1)%frames)*stride;
    for(let i=0;i<ends.length;i++){
      const n=ends[i];
      for(let k=0;k<3;k++)positions.array[i*3+k]=(samples[a+n+k]*(1-mix)+samples[b+n+k]*mix)/8000;
      const height=positions.array[i*3+1];
      positions.array[i*3]+=x*.055*Math.sin(height*2.7+time);
      positions.array[i*3+2]+=y*.035*Math.cos(height*3-time);
    }
    positions.needsUpdate=true;
  },dispose(){geo.dispose();mat.dispose();}};
}

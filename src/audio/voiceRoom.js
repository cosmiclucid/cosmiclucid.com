// Keep the direct speech at unity and add a short, dark room return.
const impulses = new WeakMap();
export function connectVoiceRoom(source, destination) {
  const ctx = source.context;
  let impulse = impulses.get(ctx);
  if (!impulse) {
    const duration = .19;
    impulse = ctx.createBuffer(2, Math.ceil(ctx.sampleRate*duration), ctx.sampleRate);
    for (let channel=0;channel<2;channel++) {
      const samples=impulse.getChannelData(channel);
      let low=0;
      for(let i=Math.ceil(ctx.sampleRate*.012);i<samples.length;i++){
        low=.78*low+.22*(Math.random()*2-1);
        samples[i]=low*Math.exp(-6*i/samples.length);
      }
    }
    impulses.set(ctx,impulse);
  }
  const room=ctx.createConvolver(), wet=ctx.createGain();
  room.buffer=impulse;
  wet.gain.value=.065;
  source.connect(destination);
  source.connect(room).connect(wet).connect(destination);
  return ()=>{room.disconnect();wet.disconnect();};
}

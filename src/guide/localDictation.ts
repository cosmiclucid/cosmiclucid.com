// One utterance at a time. Stop capturing before decoding or playing the reply.
export async function recordUtterance(signal:AbortSignal, listening:(finish:()=>void)=>void, meter:(rms:number)=>void):Promise<Float32Array> {
  const stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
  const stopTracks = ()=>stream.getTracks().forEach(track=>track.stop());
  if(signal.aborted){stopTracks();throw new DOMException('Stopped','AbortError');}
  let ctx:AudioContext|undefined;
  try {
    ctx = new AudioContext();
    const recorder = new MediaRecorder(stream);
    const analyser = ctx.createAnalyser();
    ctx.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const chunks: Blob[] = [];
    let heard = false;
    const blob = await new Promise<Blob>((resolve,reject)=>{
      const start = performance.now();

      const finish = ()=>{ if(recorder.state!=='inactive') recorder.stop(); };
      const tick = window.setInterval(()=>{
        analyser.getFloatTimeDomainData(samples);
        let energy=0;
        for(const v of samples)energy+=v*v;
        const now=performance.now();
        const rms=Math.sqrt(energy/samples.length);
        meter(rms);
        if(rms>.003)heard=true;
        if(now-start>=90000)finish();
      },70);
      function cleanup(){clearInterval(tick);signal.removeEventListener('abort',finish);}
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      recorder.onstop=()=>{cleanup();resolve(new Blob(chunks,{type:recorder.mimeType}));};
      recorder.onerror=()=>{cleanup();reject(new Error('Microphone recording failed.'));};
      signal.addEventListener('abort',finish,{once:true});
      try {recorder.start();listening(finish);void ctx!.resume().catch(finish);}
      catch(e){cleanup();reject(e);}
    });
    stopTracks();
    signal.throwIfAborted();
    if(!heard)throw new Error('No speech detected. Tap the microphone to try again.');
    const decoder=new OfflineAudioContext(1,1,16000);
    const decoded=await decoder.decodeAudioData(await blob.arrayBuffer());
    // Explicitly render mono at Whisper's input rate, including stereo devices and
    // browsers that decoded the recording at the device rate.
    const mono=new OfflineAudioContext(1,Math.ceil(decoded.duration*16000),16000);
    const source=mono.createBufferSource();
    source.buffer=decoded;source.connect(mono.destination);source.start();
    const pcm=(await mono.startRendering()).getChannelData(0);
    const block=320;
    const levels:number[]=[];
    for(let i=0;i<pcm.length;i+=block){
      const end=Math.min(i+block,pcm.length);let power=0;
      for(let j=i;j<end;j++)power+=pcm[j]*pcm[j];
      levels.push(Math.sqrt(power/(end-i)));
    }
    const sorted=[...levels].sort((a,b)=>a-b);
    const floor=sorted[Math.floor(sorted.length*.12)] ?? 0;
    const upper=sorted[Math.floor(sorted.length*.9)] ?? 0;
    const threshold=Math.max(.002,floor*1.55);
    const first=levels.findIndex(level=>level>threshold);
    let last=levels.length-1;
    while(last>first && levels[last]<=threshold)last--;
    if(first<0 || (floor>.002 && upper<floor*1.35) || levels.filter(level=>level>threshold).length<5)
      throw new Error('No speech detected. Tap the microphone to try again.');
    // Preserve quiet consonants around speech, omit long ambient lead-ins/tails.
    return pcm.slice(Math.max(0,first*block-4800),(last+1)*block+6400);
  } finally {stopTracks();if(ctx)void ctx.close().catch(()=>{});}
}

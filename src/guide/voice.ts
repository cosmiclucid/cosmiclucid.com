export interface VoiceAdapter { synthesize(text: string, options: {signal: AbortSignal}): Promise<ArrayBuffer> }
let adapter: VoiceAdapter | undefined, audio: AudioContext | undefined;
let job: AbortController | undefined, source: AudioBufferSourceNode | undefined, frame = 0;
export function setGuideVoice(voice: VoiceAdapter) { adapter = voice; }
export function unlockVoice() {
  if (adapter) { audio ??= new AudioContext(); void audio.resume().catch(() => {}); }
}
function playback(type: string, rms = 0, elapsed = 0) {
  window.dispatchEvent(new CustomEvent('lucid-guide-playback',{detail:{type,rms,elapsed}}));
}
export function silence() {
  job?.abort(); job = undefined; cancelAnimationFrame(frame);
  if (source) { source.onended = null; source.stop(); source.disconnect(); source = undefined; playback('stop'); }
}
export async function speak(text: string) {
  if (!adapter || !audio || audio.state !== 'running') return;
  silence(); const task = new AbortController(); job = task;
  const buffer = await adapter.synthesize(text,{signal:task.signal});
  const decoded = await audio.decodeAudioData(buffer); task.signal.throwIfAborted();
  const node = audio.createBufferSource(), meter = audio.createAnalyser();
  node.buffer = decoded; node.connect(meter).connect(audio.destination); source = node;
  const start = audio.currentTime, samples = new Float32Array(meter.fftSize);
  function tick() {
    meter.getFloatTimeDomainData(samples);
    playback('frame', Math.sqrt(samples.reduce((sum,v)=>sum+v*v,0)/samples.length),audio!.currentTime-start);
    frame = requestAnimationFrame(tick);
  }
  node.onended = () => { cancelAnimationFrame(frame); node.disconnect(); meter.disconnect(); source = undefined; playback('end'); };
  node.start(); playback('start'); tick();
}

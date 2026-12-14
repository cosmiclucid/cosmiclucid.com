// PCM16LE decoder also accepts packets ending halfway through a sample.
export class Pcm16Decoder {
 constructor(){this.carry=null}
 decode(bytes){
  const count=Math.floor((bytes.length+(this.carry===null?0:1))/2),out=new Float32Array(count);let i=0,n=0;
  if(this.carry!==null&&bytes.length){let value=this.carry|(bytes[i++]<<8);if(value&32768)value-=65536;out[n++]=value/32768;this.carry=null}
  for(;i+1<bytes.length;i+=2){let value=bytes[i]|(bytes[i+1]<<8);if(value&32768)value-=65536;out[n++]=value/32768}
  if(i<bytes.length)this.carry=bytes[i];return out;
 }
}

if(typeof AudioWorkletProcessor!=='undefined'){
 class LucidPcm extends AudioWorkletProcessor {
  constructor(options){
   super();const o=options.processorOptions||{};this.rate=o.sampleRate||24000;this.target=Math.ceil(this.rate*(o.startBufferMs||400)/1000);
   this.ring=new Float32Array(this.rate*120);this.read=0;this.write=0;this.count=0;this.phase=0;this.started=false;this.complete=false;this.stopped=false;this.waiting=false;this.underruns=0;this.ticks=0;this.heard=false;this.above=0;
   this.port.onmessage=e=>{
    if(e.data.type==='clear'){this.count=0;this.stopped=true;this.port.postMessage({type:'stopped'});return}
    if(e.data.type==='done'){this.complete=true;return}
    if(e.data.type==='pcm'){
     const samples=e.data.samples;if(this.count+samples.length>this.ring.length){this.stopped=true;this.port.postMessage({type:'error',message:'Audio buffer overflow'});return}
     for(let i=0;i<samples.length;i++){this.ring[this.write]=samples[i];this.write=(this.write+1)%this.ring.length}this.count+=samples.length;
    }
   };
  }
  process(inputs,outputs){
   const out=outputs[0][0];out.fill(0);if(this.stopped)return false;
   if(!this.started||this.waiting){
    if(this.count>=this.target||(this.complete&&this.count>0)){
     this.port.postMessage({type:this.started?'resume':'start',time:currentTime,bufferMs:this.count/this.rate*1000});this.started=true;this.waiting=false;
    }else if(this.complete&&this.count===0){this.port.postMessage({type:'end',time:currentTime,underruns:this.underruns});return false}else return true;
   }
   let sum=0;
   for(let i=0;i<out.length;i++){
    if(this.count===0){
     if(this.complete){this.port.postMessage({type:'end',time:currentTime+i/sampleRate,underruns:this.underruns});return false}
     if(!this.waiting){this.waiting=true;this.underruns++;this.port.postMessage({type:'underrun',time:currentTime+i/sampleRate,underruns:this.underruns})}break;
    }
    const a=this.ring[this.read],b=this.count>1?this.ring[(this.read+1)%this.ring.length]:a;
    const value=a+(b-a)*this.phase;out[i]=value;sum+=value*value;this.phase+=this.rate/sampleRate;
    while(this.phase>=1&&this.count){this.phase--;this.read=(this.read+1)%this.ring.length;this.count--}
   }
   const rms=Math.sqrt(sum/out.length);this.above=rms>.003?this.above+1:0;
   if(!this.heard&&this.above>=2){this.heard=true;this.port.postMessage({type:'audible',time:currentTime,rms})}
   if(++this.ticks%12===0)this.port.postMessage({type:'frame',time:currentTime,rms,bufferMs:this.count/this.rate*1000,underruns:this.underruns});
   return true;
  }
 }
 registerProcessor('lucid-pcm',LucidPcm);
}

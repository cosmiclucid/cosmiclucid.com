import {useEffect, useRef, useState} from 'react';
import {focusAudioPreview} from '../components/experienceSound';
import {recordUtterance} from './localDictation';

export function useVoiceInput(open:boolean,path:string,language:string,append:(text:string,submit:boolean)=>void,report:(error:string)=>void) {
  const [mode,setMode]=useState<'off'|'permission'|'recording'|'processing'>('off');
  const sendAfter=useRef(false);
  const [queued,setQueued]=useState(false);
  const meter=useRef<HTMLMeterElement>(null);
  const capture=useRef<AbortController|null>(null);
  const worker=useRef<Worker|null>(null);
  const finish=useRef<(()=>void)|null>(null);

  function stop(){
    capture.current?.abort(); capture.current=null;
    finish.current=null;sendAfter.current=false;setQueued(false);
    worker.current?.terminate(); worker.current=null;
    setMode('off');
  }
  useEffect(()=>{
    const hide=()=>{if(document.hidden)stop();};
    document.addEventListener('visibilitychange',hide);
    window.addEventListener('pagehide',stop);
    return ()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',stop);stop();};
  },[open,path,language]);

  async function start(){
    if(capture.current)return;
    if(!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder==='undefined'){
      report('Open this page in Safari or Chrome to use the microphone.');return;
    }
    const controller=new AbortController();
    capture.current=controller;
    setMode('permission');
    function fail(message:string){
      if(controller.signal.aborted)return;
      stop();report(message);
    }
    try {
      const recognizer=new Worker('/dictation/recognize.js',{type:'module'});
      worker.current=recognizer;
      recognizer.onerror=()=>fail('The dictation model could not be loaded. Try again.');
      recognizer.onmessage=({data})=>{
        if(controller.signal.aborted || data.ready)return;
        if(data.error){fail('The dictation model could not be loaded. Try again.');return;}
        if(!data.text){fail('No speech detected. Tap the microphone to try again.');return;}
        const submit=sendAfter.current;stop();append(data.text,submit);
      };
      const restore=focusAudioPreview();
      controller.signal.addEventListener('abort',restore,{once:true});
      const samples=await recordUtterance(controller.signal,done=>{
        finish.current=done;setMode('recording');recognizer.postMessage({});
      },rms=>{if(meter.current)meter.current.value=Math.min(1,Math.sqrt(rms)*3);}).finally(()=>{restore();controller.signal.removeEventListener('abort',restore);});
      if(controller.signal.aborted)return;
      finish.current=null;
      setMode('processing');
      recognizer.postMessage({samples,language},[samples.buffer]);
    } catch(error){
      const e=error as Error;
      fail(e.name==='NotAllowedError'?'Microphone access was denied.':
        e.name==='NotFoundError'?'No microphone was found.':e.message.startsWith('No speech')?e.message:'Microphone recording failed.');
    }
  }
  function finishRecording(submit=false){
    if(submit){sendAfter.current=true;setQueued(true);}
    finish.current?.();finish.current=null;setMode('processing');
  }
  return {mode,start,stop,finish:finishRecording,meter,queued};
}

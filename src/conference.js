import { Room, RoomEvent, Track, LocalVideoTrack } from 'livekit-client';

// Membership and display names are controlled by the account socket.
export function conference(stream, disconnected) {
  const room=new Room({dynacast:true,adaptiveStream:true});
  const camera=new LocalVideoTrack(stream.getVideoTracks()[0],undefined,true);
  const entries=new Map();
  let stopped=false,demo;
  const encoder=new TextEncoder(), decoder=new TextDecoder();
  function attach(track,participant){
    const entry=entries.get(participant.identity);
    if(!entry)return;
    const element=track.kind==='video'?entry.video:entry.audio;
    track.attach(element);
    element.play().catch(()=>entry.blocked());
  }
  room.on(RoomEvent.TrackSubscribed,(track,_,participant)=>attach(track,participant));
  room.on(RoomEvent.TrackUnsubscribed,track=>track.detach());
  room.on(RoomEvent.Disconnected,()=>{if(!stopped)disconnected()});
  room.on(RoomEvent.DataReceived,(bytes,from,_,topic)=>{
    const channel=entries.get(from?.identity)?.channel;
    if(!channel || bytes.length>15000)return;
    if(topic==='chat')channel.onmessage({data:decoder.decode(bytes)});
    if(topic==='file')channel.onmessage({data:bytes.slice().buffer});
  });
  return {
    watchDemo(render){
      const update=(track,p,live)=>{
        if(/^demo-([1-9]|10)$/.test(p.identity) && track.kind==='video'){
          if(!stopped)render(p.identity,live?track:null);
        }
      };
      room.on(RoomEvent.TrackSubscribed,(track,_,p)=>update(track,p,true));
      room.on(RoomEvent.TrackUnsubscribed,(track,_,p)=>update(track,p,false));
      room.remoteParticipants.forEach(p=>p.trackPublications.forEach(pub=>{
        if(pub.track)update(pub.track,p,true);
      }));
    },
    startDemo(tokens){
      demo=demoPublishers();
      return demo.start(tokens);
    },
    async start(token){
      await room.connect('wss://'+location.host+'/livekit',token);
      if(stopped)return room.disconnect();
      await Promise.all([
        room.localParticipant.publishTrack(camera,{source:Track.Source.Camera,simulcast:true,
          videoEncoding:{maxBitrate:500000,maxFramerate:20}}),
        room.localParticipant.publishTrack(stream.getAudioTracks()[0],{source:Track.Source.Microphone})
      ]);
    },
    replace:track=>camera.replaceTrack(track,true),
    add(id,video,blocked){
      const identity='member-'+id;
      const audio=document.createElement('audio');
      audio.autoplay=true;
      video.muted=true;
      video.after(audio);
      const channel={label:'chat',readyState:'open',bufferedAmount:0,
        close(){this.readyState='closed';entries.delete(identity);audio.remove()},
        send(data){
          if(this.readyState!=='open')throw Error('closed');
          const text=typeof data==='string';
          return room.localParticipant.publishData(text?encoder.encode(data):new Uint8Array(data),
            {reliable:true,topic:text?'chat':'file',destinationIdentities:[identity]});
        }};
      entries.set(identity,{audio,video,channel,blocked});
      const participant=room.remoteParticipants.get(identity);
      participant?.trackPublications.forEach(pub=>{if(pub.track)attach(pub.track,participant)});
      return {channel,level:()=>room.remoteParticipants.get(identity)?.audioLevel??0,
        resume:()=>Promise.all([room.startAudio(),video.play(),audio.play()])};
    },
    close(){stopped=true;demo?.stop();entries.clear();void room.disconnect();}
  };
}

// A single silent source feeds ten independent, publish-only WebRTC connections.
function demoPublishers(){
  const bots=new Set();
  const clip=document.createElement('video');
  clip.loop=clip.muted=clip.playsInline=true;
  const canvas=document.createElement('canvas');
  canvas.width=320;
  canvas.height=180;
  let frames,deadline,source,closed=false;
  function stop(){
    closed=true;
    clearTimeout(deadline);
    clearInterval(frames);
    clip.pause();
    clip.removeAttribute('src');
    clip.load();
    source?.stop();
    for(const bot of bots)void bot.disconnect();
    bots.clear();
  }
  async function start(tokens){
    deadline=setTimeout(stop,600000);
    clip.src='/fitness-galaxy/galaxy.mp4';
    await clip.play();
    if(closed)return;
    const ctx=canvas.getContext('2d',{alpha:false});
    const scale=Math.min(320/clip.videoWidth,180/clip.videoHeight);
    const w=clip.videoWidth*scale,h=clip.videoHeight*scale;
    frames=setInterval(()=>ctx.drawImage(clip,(320-w)/2,(180-h)/2,w,h),100);
    source=canvas.captureStream(10).getVideoTracks()[0];
    const publish=async token=>{
      const bot=new Room({dynacast:false});
      bots.add(bot);
      await bot.connect('wss://'+location.host+'/livekit',token,{autoSubscribe:false});
      if(closed)return bot.disconnect();
      await bot.localParticipant.publishTrack(source.clone(),{source:Track.Source.Camera,
        simulcast:false,videoEncoding:{maxBitrate:150000,maxFramerate:10}});
    };
    const results=[];
    for(let i=0;i<tokens.length && !closed;i+=2){
      results.push(...await Promise.allSettled(tokens.slice(i,i+2).map(publish)));
    }
    if(results.some(r=>r.status==='rejected'))throw Error('Demo incomplete');
  }
  return {start,stop};
}

import { Room, RoomEvent, Track, LocalVideoTrack } from 'livekit-client';

// Membership and display names are controlled by the account socket.
export function conference(stream, disconnected) {
  const room=new Room({dynacast:true,adaptiveStream:true});
  const camera=new LocalVideoTrack(stream.getVideoTracks()[0],undefined,true);
  const entries=new Map();
  let stopped=false;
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
    async reports(){
      const participants=[[0,room.localParticipant],...[...entries.keys()].map(key=>
        [Number(key.slice(7)),room.remoteParticipants.get(key)])];
      return Promise.all(participants.map(async ([id,person])=>{
        const tracks=[...person?.trackPublications.values()??[]].filter(pub=>pub.track&&!pub.isMuted);
        const reports=await Promise.allSettled(tracks.map(pub=>pub.track.getRTCStatsReport()));
        return {id,reports:reports.map(r=>r.value).filter(Boolean)};
      }));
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
    close(){stopped=true;entries.clear();void room.disconnect();}
  };
}

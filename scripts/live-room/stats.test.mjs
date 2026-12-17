import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from '../../public/live-room/stats.js';

test('inbound frames, bitrate, jitter, loss and RTT use report time',()=>{
  const read=(n,prev,next)=>summarize([new Map([
    ['v',{id:'v',type:'inbound-rtp',kind:'video',timestamp:n*1500,framesDecoded:n*27,bytesReceived:n*75000,frameWidth:640,frameHeight:360}],
    ['a',{id:'a',type:'inbound-rtp',kind:'audio',timestamp:n*1500,packetsReceived:n*99,packetsLost:n,jitter:.009}],
    ['c',{type:'candidate-pair',nominated:true,state:'succeeded',currentRoundTripTime:.046}]
  ])],false,prev,next);
  const prev=new Map();
  assert.ok(!Number.isFinite(read(1,new Map(),prev).video.fps));
  const result=read(2,prev,new Map());
  assert.equal(result.video.fps,18);
  assert.equal(result.total,400);
  assert.equal(result.audio.loss,1);
  assert.equal(result.audio.jitter,9);
  assert.equal(result.rtt,46);
});
test('simulcast adds layer bitrates and uses the largest active layer',()=>{
  const read=(n,prev,next)=>summarize([new Map([320,640].map(w=>[w,{id:w,type:'outbound-rtp',kind:'video',timestamp:1000*n,framesEncoded:n*w/32,bytesSent:n*10000,frameWidth:w,frameHeight:w*9/16}]))],true,prev,next);
  const prev=new Map();
  read(1,new Map(),prev);
  const result=read(2,prev,new Map());
  assert.equal(result.total,160);
  assert.equal(result.video.size,'640×360');
  assert.equal(result.video.fps,20);
});

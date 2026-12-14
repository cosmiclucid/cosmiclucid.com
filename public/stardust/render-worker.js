// Generate the point clouds and compile the HDR passes away from the loading UI.
import {initLogo} from './engine.js';

let draw;
self.onmessage=async ({data})=>{
  try {
    if(data.canvas){
      data.canvas.addEventListener('webglcontextlost',()=>self.postMessage('fallback'));
      draw=await initLogo(data.canvas,{lite:data.lite});
      self.postMessage('ready');
    }else{
      draw(data.phase,data.size,data.size);
      self.postMessage('frame');
    }
  }catch{
    self.postMessage('fallback');
  }
};

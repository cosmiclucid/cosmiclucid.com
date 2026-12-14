import { ramp, type flightFrame } from './solarLagoon';

// Both renditions keep the same 60 fps clock and frame alignment.
const fps=60, frames=365;
const clipStart=4.24, clipEnd=6.71;
export const diveLaunch=clipStart;
export const diveScrollPerSecond=(clipEnd-clipStart)*fps/frames;
const dissolveIn=clipStart+26/fps*diveScrollPerSecond;
const dissolveOut=clipEnd-42/fps*diveScrollPerSecond;
export const diveHandoff=(dissolveOut+clipEnd)/2;
export const diveEnd=clipEnd;

function clipFraction(scroll:number){
  return Math.max(0,Math.min(1,(scroll-clipStart)/(clipEnd-clipStart)));
}

// Centre of the sphere in each overlap, in normalized video coordinates.
function sphereAnchor(scroll:number){
  const n=clipFraction(scroll)*(frames-1);
  if(n<36) return .468+.00019*n+.0001*n*n;
  return .604-.044*ramp(36,305,n);
}

// Bring the live sphere onto the projected first and last video silhouettes
// before crossfading. The cover crop changes their size on narrow screens.
export function matchDiveSphere(flight: ReturnType<typeof flightFrame>, width: number, height: number, scroll: number) {
  // Keep the final video projection throughout the underwater journey.
  const weight = ramp(3.84,clipStart,scroll);
  const frameHeight = Math.max(height, width * 9 / 16);
  const anchor = sphereAnchor(scroll);
  const top = (height-frameHeight)/2;
  return { ...flight, y: flight.y + weight * (top + frameHeight * anchor - flight.y),
    radius: flight.radius + weight * (frameHeight * .113 - flight.radius) };
}

export function createGoldDive(onSplash: () => void) {
  const film = document.createElement('video');
  const frameBuffer = document.createElement('canvas');
  const buffer = frameBuffer.getContext('2d');
  let drawnTime = -1, cachedTime=-1;
  let starting = false;
  let splashArmed = true;
  let previousProgress = -1;
  film.playsInline = true;
  film.muted = true;

  function paint(ctx: CanvasRenderingContext2D, width: number, height: number, progress: number,
    guided: boolean) {
    const advancing = previousProgress >= 0 && progress >= previousProgress;
    previousProgress = progress;
    if (progress < clipStart + .02) splashArmed = true;
    // Keep the full approach for buffering, but avoid the video request on
    // deep links to the lower cards. Leave a runway for reverse scrolling.
    if (progress > .8 && progress < clipEnd + 1 && !film.hasAttribute('src')) {
      film.preload = 'auto';
      const connection=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
      const ultraHD = ctx.canvas.width>2560 && !connection?.saveData &&
        !['slow-2g','2g','3g'].includes(connection?.effectiveType ?? '');
      film.src = ultraHD?'/lucidverse/underwater-4k60.mp4':'/lucidverse/underwater-hd60.mp4';
    }
    const alpha=ramp(clipStart,dissolveIn,progress)*(1-ramp(dissolveOut,clipEnd,progress));
    if(!guided || progress<clipStart || progress>=clipEnd){
      if(!film.paused)film.pause();
      // Prime the nearest edge for reverse entry, including jumps via the scrollbar.
      if(film.readyState>=2 && !film.seeking && !film.error){
        if(progress<clipStart && film.currentTime>.02)film.currentTime=0;
        if(progress>=clipEnd && film.currentTime<(frames-2)/fps)film.currentTime=(frames-1)/fps;
      }
    }
    if(progress<clipStart || progress>=clipEnd)return;
    const time=Math.min(clipFraction(progress)*frames/fps,(frames-1)/fps);
    if(!film.videoWidth || !Number.isFinite(film.duration) || film.error){
      if(splashArmed && advancing && time>=.52){splashArmed=false;onSplash();}
      return;
    }
    // Snapshot the displayed frame BEFORE seeking. Keep it through decoder gaps,
    // including the first reverse scroll after continuous playback.
    const ready=!film.seeking && film.readyState>=2;
    const seek=ready && Math.abs(time-film.currentTime)>(guided ? .28 : .5/fps);
    if(ready && buffer && (seek || !guided) && cachedTime!==film.currentTime){
      const scale=Math.min(1,Math.max(ctx.canvas.width/film.videoWidth,ctx.canvas.height/film.videoHeight));
      const w=Math.round(film.videoWidth*scale),h=Math.round(film.videoHeight*scale);
      if(frameBuffer.width!==w||frameBuffer.height!==h){frameBuffer.width=w;frameBuffer.height=h;}
      buffer.drawImage(film,0,0,w,h);
      cachedTime=film.currentTime;
    }
    const direct=ready && !seek && guided;
    drawnTime=direct?film.currentTime:cachedTime;
    if(seek)film.currentTime=time;
    if(guided && film.paused && !film.ended && !starting){
      starting=true;
      void film.play().catch(()=>{}).finally(()=>{starting=false;});
    }
    if(!alpha || drawnTime<0)return;
    const image=direct?film:frameBuffer;
    const scale = Math.max(width / film.videoWidth, height / film.videoHeight);
    const w = film.videoWidth * scale, h = film.videoHeight * scale;
    // Register the decoded frame, which can trail scroll by several frames.
    const decoded=clipStart+drawnTime*diveScrollPerSecond;
    const anchor = sphereAnchor(decoded);
    const top = (height-h)/2;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, (width - w) / 2, top, w, h);
    // Keep the landscape dissolve long, but replace the moving silhouette once.
    // Feather the circular patch outside the gold rim.
    if(alpha<1 && alpha>.04){
      const cy=top+h*anchor;
      // Only resample the small patch around the sphere, not the entire 4K frame.
      const sourceWidth=direct?film.videoWidth:frameBuffer.width;
      const sourceHeight=direct?film.videoHeight:frameBuffer.height;
      for(let i=4;i>=0;i--){
        const radius=h*(.12+i*.012);
        const sx=sourceWidth*radius/w, sy=sourceHeight*radius/h;
        ctx.save();
        ctx.beginPath();
        ctx.arc(width/2,cy,radius,0,Math.PI*2);
        ctx.clip();
        ctx.globalAlpha=ramp(.04,.31,alpha)/(1+i);
        ctx.drawImage(image,sourceWidth/2-sx,anchor*sourceHeight-sy,2*sx,2*sy,
          width/2-radius,cy-radius,2*radius,2*radius);
        ctx.restore();
      }
    }
    ctx.restore();
    // Start the sample on the approach so its transient meets the first spray (~frame 36).
    if (splashArmed && advancing && drawnTime >= 31 / fps) {
      splashArmed = false;
      if (drawnTime < 1) onSplash();
    }
  }

  return { paint,
    pause(){if(!film.paused)film.pause();},
    follow(next:number){
      if(next<clipStart || film.paused || film.ended || film.error || film.seeking)return next;
      const actual=clipStart+film.currentTime*diveScrollPerSecond;
      return Math.abs(next-actual)<.25?actual:next;
    },
    opaque(progress:number){
      return progress>=dissolveIn && progress<=dissolveOut && (cachedTime>=0 || (!film.seeking && film.readyState>=2)) && !film.error;
    },
    dispose() { film.pause(); film.removeAttribute('src'); film.load(); } };
}

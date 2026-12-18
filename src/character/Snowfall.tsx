import {useEffect, useRef} from 'react'
import {useLocation} from 'react-router-dom'
import {christmas} from './season.mjs'

export function Snowfall({strength}:{strength:number}) {
  const ref=useRef<HTMLCanvasElement>(null)
  const {pathname}=useLocation()
  const enabled=christmas && strength>0 && !/^\/about\/live\/?$/.test(pathname)
  useEffect(()=>{
    const canvas=ref.current
    const ctx=canvas?.getContext('2d')
    if(!canvas || !ctx) return
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    const flakes=Array.from({length:126},()=>({
      x:Math.random(),y:Math.random(),depth:Math.random(),phase:Math.random()*6.28
    }))
    let frame=0,last=0,width=0,height=0
    function render(now:number){
      frame=requestAnimationFrame(render)
      if(now-last<33)return
      const dt=Math.min(.07,(now-last)/1000)
      last=now
      if(width!==innerWidth || height!==innerHeight){
        width=innerWidth
        height=innerHeight
        const scale=Math.min(1.5,devicePixelRatio,1600/Math.max(width,height))
        canvas!.width=Math.round(width*scale)
        canvas!.height=Math.round(height*scale)
        ctx!.setTransform(scale,0,0,scale,0,0)
      }
      ctx!.clearRect(0,0,width,height)
      ctx!.fillStyle='#e6f4ff'
      const count=Math.min(flakes.length,Math.max(42,width*height/11700))*strength
      for(let i=0;i<count;i++){
        const f=flakes[i]
        f.y=(f.y+dt*(22+42*f.depth)/(height+8))%1
        const drift=16*Math.sin(now*.00075+f.phase)+9*Math.sin(now*.00038)
        ctx!.globalAlpha=.19+.42*f.depth
        ctx!.beginPath()
        ctx!.arc(f.x*width+drift,f.y*(height+8)-4,.65+1.35*f.depth,0,Math.PI*2)
        ctx!.fill()
      }
    }
    function sync(){
      cancelAnimationFrame(frame)
      if(!document.hidden&&!reduced.matches)frame=requestAnimationFrame(render)
      else ctx!.clearRect(0,0,width,height)
    }
    sync()
    document.addEventListener('visibilitychange',sync)
    reduced.addEventListener('change',sync)
    return ()=>{
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange',sync)
      reduced.removeEventListener('change',sync)
    }
  },[enabled,strength])
  return enabled?<canvas ref={ref} aria-hidden="true" data-snow="" style={{position:'fixed',inset:0,width:'100%',height:'100%',pointerEvents:'none',zIndex:40}}/>:null
}

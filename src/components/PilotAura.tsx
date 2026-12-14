import { useEffect, useRef } from 'react';

// Emit from the boots, hips, hands and shoulders, in the pilot's local frame.
export function PilotAura({ still }: { still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const sparks = Array.from({ length: 112 }, (_, i) => ({
      side: i % 2 ? 1 : -1,
      height: .19 + Math.random() * .65,
      phase: Math.random(), speed: .32 + Math.random() * .48,
      curl: Math.random() * 6.28, wide: i % 7 === 0,
    }));
    let frame = 0, visible = true;
    function draw(ms: number) {
      frame = 0;
      if (!ctx || !visible || document.hidden) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const scale = Math.min(devicePixelRatio, 2);
      if (canvas.width !== Math.round(w*scale) || canvas.height !== Math.round(h*scale)) {
        canvas.width = Math.round(w*scale); canvas.height = Math.round(h*scale);
      }
      ctx.setTransform(scale,0,0,scale,0,0);
      ctx.clearRect(0,0,w,h);
      ctx.globalCompositeOperation = 'lighter';
      for (const p of sparks) {
        const t = (ms*.001*p.speed + p.phase) % 1;
        const shoulder = Math.exp(-Math.pow((p.height-.37)/.19,2));
        const point = (u: number) => [
          w*(.5+p.side*(.05+.095*shoulder+.094*u+.021*Math.sin(p.curl+u*5))),
          h*(p.height-.14*u-.028*u*u)
        ];
        const [x,y] = point(t), [tx,ty] = point(t-.19), [mx,my] = point(t-.095);
        const alpha = Math.sin(Math.PI*t);
        const tail = ctx.createLinearGradient(tx,ty,x,y);
        tail.addColorStop(0,'transparent'); tail.addColorStop(.64,'#325cff'); tail.addColorStop(1,'#b3eeff');
        ctx.globalAlpha = alpha*(p.wide?.28:.78);
        ctx.strokeStyle = tail; ctx.lineWidth = p.wide ? w*.014 : Math.max(.85,w*.0038);
        ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(tx,ty);ctx.quadraticCurveTo(mx,my,x,y);ctx.stroke();
        ctx.fillStyle='#cef5ff';ctx.beginPath();ctx.arc(x,y,Math.max(.7,w*.003),0,Math.PI*2);ctx.fill();
      }
      ctx.globalAlpha=1;
      if (!still) frame=requestAnimationFrame(draw);
    }
    function refresh() { cancelAnimationFrame(frame); frame=requestAnimationFrame(draw); }
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh();});
    observer.observe(canvas);
    const resize=new ResizeObserver(refresh);resize.observe(canvas);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();document.removeEventListener('visibilitychange',refresh);};
  }, [still]);
  return <canvas className="lv-particle-field" ref={ref} aria-hidden="true"/>;
}

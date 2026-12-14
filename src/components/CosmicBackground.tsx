import { useEffect, useRef } from 'react';

export function CosmicBackground({ pointerLight = 0 }: { pointerLight?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const glimmer = useRef({ x: 0, y: 0, lastMove: -Infinity, gain: 0 });

  useEffect(() => {
    if (!pointerLight) {glimmer.current.gain=0;return;}
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const point = glimmer.current;
    function clear() { point.lastMove = -Infinity; }
    function track(event: PointerEvent) {
      if (motion.matches || event.pointerType === 'touch') {
        clear();
        return;
      }
      point.x = event.clientX;
      point.y = event.clientY;
      point.gain = pointerLight;
      point.lastMove = performance.now();
    }
    const events = new AbortController();
    const options = { signal: events.signal, passive: true };
    window.addEventListener('pointermove', track, options);
    document.documentElement.addEventListener('pointerleave', clear, options);
    window.addEventListener('blur', clear, options);
    motion.addEventListener('change', clear, options);
    return () => { events.abort(); clear(); };
  }, [pointerLight]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    // Create stars - more stars, smaller size for Milky Way effect
    interface Star {
      x: number;
      y: number;
      size: number;
      speed: number;
      opacity: number;
      hue: number;
      color: string;
    }

    const stars: Star[] = [];
    const starCount = Math.min(140, Math.max(100, Math.round((canvas.width * canvas.height) / 12000)));

    for (let i = 0; i < starCount; i++) {
      const x = Math.random() * canvas.width;
      const y = Math.random() * canvas.height;
      const opacity = Math.random() * .4 + .3;
      const hue = Math.random() * 40 + 200;
      stars.push({
        x,
        y,
        size: Math.random() * 0.8 + 0.3, // Smaller stars (0.3-1.1px)
        speed: (Math.random() * 0.15 + 0.05) * 0.7, // Reduced speed by 30%
        opacity,hue,color:`hsla(${hue}, 80%, 88%, ${opacity})`,
      });
    }

    function receiveArrivalStars(event: Event) {
      const positions = (event as CustomEvent<{x:number;y:number}[]>).detail;
      // Replace four regular stars so replays preserve the field density.
      positions.forEach(({x,y}, i) => Object.assign(stars[i], {
        x, y, size:1.35, hue:252, opacity:.58, color:'hsla(252,80%,88%,.58)',
      }));
    }
    window.addEventListener('arrival-stars', receiveArrivalStars);

    // Animation loop
    let animationFrame = 0;
    let lastFrameTime = 0;
    const frameInterval = 1000 / 30;

    const animate = (timestamp: number) => {
      if (document.hidden) {
        animationFrame = 0;
        return;
      }

      animationFrame = requestAnimationFrame(animate);
      if (timestamp - lastFrameTime < frameInterval) return;

      lastFrameTime = timestamp - ((timestamp - lastFrameTime) % frameInterval);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const point = glimmer.current;
      const light = point.gain * Math.max(0, 1 - Math.max(0, timestamp - point.lastMove) / 850);
      // Illuminate the existing stars briefly as the pointer passes them.
      stars.forEach((star) => {
        // Draw star point
        const proximity = light > 0
          ? Math.max(0, 1 - ((star.x - point.x) ** 2 + (star.y - point.y) ** 2) / 140 ** 2)
          : 0;
        const glow = light * proximity ** 2;
        ctx.fillStyle = glow ? `hsla(${star.hue}, 80%, 88%, ${star.opacity + glow * .22})` : star.color;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.size + glow * .48, 0, Math.PI * 2);
        ctx.fill();

        // Move star
        star.y += star.speed;
        star.x += Math.sin(star.y * 0.01) * 0.1; // Slight horizontal drift
        
        // Reset star position if it goes off screen
        if (star.y > canvas.height + 10) {
          star.y = -10;
          star.x = Math.random() * canvas.width;
        }
      });

    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        cancelAnimationFrame(animationFrame);
        animationFrame = 0;
        return;
      }

      lastFrameTime = performance.now();
      if (animationFrame === 0) {
        animationFrame = requestAnimationFrame(animate);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    animationFrame = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('arrival-stars', receiveArrivalStars);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      cancelAnimationFrame(animationFrame);
    };
  }, []);

  return (
    <div data-starfield="" className="fixed inset-0 -z-10 overflow-hidden">
      {/* Gradient overlay */}
      <div className="absolute inset-0 bg-gradient-radial from-purple-900/20 via-transparent to-transparent opacity-50" />
      
      {/* Solid base behind the stars so blur has something to act on */}
      <div className="absolute inset-0 bg-black" />

      {/* Animated stars canvas (transparent) */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0"
      />
      
      {/* Aurora glow effect */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-gradient-radial from-[#182E6F]/30 via-[#51158C]/10 to-transparent blur-3xl opacity-60" />

      {/* Lightweight depth overlay; avoids live backdrop blur over the moving canvas. */}
      <div
        className="absolute left-0 right-0 bottom-0 block md:hidden pointer-events-none"
        style={{
          top: '60vh',            // approximate position of the explore indicator on small screens
          zIndex: 1,
          WebkitMaskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.6) 75%, rgba(0,0,0,1) 100%)',
          maskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.6) 75%, rgba(0,0,0,1) 100%)',
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/20 to-black/50" />
      </div>

      <div
        className="absolute left-0 right-0 bottom-0 hidden md:block pointer-events-none"
        style={{
          top: '53vh',            // desktop placement around the explore indicator, slightly raised
          zIndex: 1,
          WebkitMaskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.55) 65%, rgba(0,0,0,1) 100%)',
          maskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.55) 65%, rgba(0,0,0,1) 100%)',
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/20 to-black/50" />
      </div>
    </div>
  );
}

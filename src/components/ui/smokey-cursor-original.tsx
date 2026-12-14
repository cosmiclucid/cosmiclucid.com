"use client";
import { useEffect, useRef } from "react";
import { attachFluidInk, type FluidOptions } from "../lightswind/fluidInk";

interface SmokeyCursorProps extends FluidOptions {
  className?: string;
  disabled?: boolean;
  intensity?: number;
  followMouse?: boolean;
  autoColors?: boolean;
}

export default function SmokeyCursor({
  className = "", disabled = false, intensity = 1, ...options
}: SmokeyCursorProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (disabled || !ref.current) return;
    const canvas = document.createElement('canvas');
    canvas.id = 'fluid';
    canvas.className = 'w-full h-full block';
    ref.current.append(canvas);
    const stop = attachFluidInk(canvas, window, options);
    return () => { stop?.(); canvas.remove(); };
  }, [disabled, options.simulationResolution, options.dyeResolution, options.captureResolution,
      options.densityDissipation, options.velocityDissipation, options.pressure, options.pressureIterations,
      options.curl, options.splatRadius, options.splatForce, options.enableShading, options.colorUpdateSpeed,
      options.backgroundColor, options.transparent]);
  if (disabled) return null;
  return (
    <div ref={ref} className={`fixed inset-0 pointer-events-none ${className}`} style={{
      mixBlendMode: options.transparent !== false ? "screen" : undefined,
      opacity: Math.min(1, Math.max(0, intensity)),
    }} />
  );
}

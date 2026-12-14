import { useLanguage, translate } from "../../i18n/LanguageProvider";
"use client";

import { cn } from "../lib/utils";
import React, { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { motion, HTMLMotionProps } from "framer-motion";
import AuroraLogo from "./AuroraLogo";

export interface VideoTextProps {
  src: string;
  className?: string;
  autoPlay?: boolean;
  muted?: boolean;
  loop?: boolean;
  preload?: "auto" | "metadata" | "none";
  children: ReactNode;
  fontSize?: string | number;
  fontWeight?: string | number;
  textAnchor?: React.SVGAttributes<SVGTextElement>["textAnchor"];
  dominantBaseline?: React.SVGAttributes<SVGTextElement>["dominantBaseline"];
  fontFamily?: string;
  as?: "div" | "span" | "section" | "article" | "p" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
}

export function VideoText({
  src,
  children,
  className = "",
  autoPlay = true,
  muted = true,
  loop = true,
  preload = "auto",
  fontSize = 20,
  fontWeight = "bold",
  textAnchor = "middle",
  dominantBaseline = "middle",
  fontFamily = "sans-serif",
  as = "div",
  ...motionProps
}: VideoTextProps & HTMLMotionProps<"div">) {
  const { language } = useLanguage();
  const content = translate(React.Children.toArray(children).join(""), language);

  const [useVideoMask, setUseVideoMask] = useState(false);
  const title = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    // Safari frequently fails to render <foreignObject><video/></foreignObject> inside SVG masks.
    // Use the Aurora fallback on Safari to avoid "missing text".
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const isSafari = /Safari\//.test(ua) && !/Chrome\//.test(ua) && !/Chromium\//.test(ua) && !/Edg\//.test(ua);

    // Also guard against environments that lack SVGForeignObjectElement.
    if (isSafari || !window.SVGForeignObjectElement || !window.IntersectionObserver) return;
    const fallback = matchMedia('(max-width: 768px), (prefers-reduced-motion: reduce)');
    const update = () => setUseVideoMask(!fallback.matches);
    update();
    fallback.addEventListener('change', update);
    return () => fallback.removeEventListener('change', update);
  }, []);

  // The title can sit several screens below the gallery. Never start the
  // film for a CSS-hidden mask, and pause decoding when the user leaves it.
  useEffect(() => {
    const el = video.current;
    if (!useVideoMask || !el || !title.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        el.pause();
        return;
      }
      if (el.getAttribute('src') !== src) el.src = src;
      if (autoPlay) el.play().catch(error => {
        if (el.isConnected && error.name !== 'AbortError') setUseVideoMask(false);
      });
    }, {rootMargin:'150px 0px'});
    observer.observe(title.current);
    return () => {
      observer.disconnect();
      el.pause();
    };
  }, [src, autoPlay, useVideoMask]);

  const validTags = ["div", "span", "section", "article", "p", "h1", "h2", "h3", "h4", "h5", "h6"] as const;
  type ValidTag = (typeof validTags)[number];

  const MotionComponent = motion[validTags.includes(as) ? as : "div"] as React.ElementType;

  const maskId = useMemo(() => `video-text-mask-${Math.random().toString(36).slice(2, 9)}`, []);

  return (
    <MotionComponent ref={title} className={cn("relative overflow-hidden video-text", className)} {...motionProps}>
      {useVideoMask ? (
        <svg className="w-full h-full" viewBox="0 0 1000 200" preserveAspectRatio="xMidYMid meet">
          <defs>
            <mask
              id={maskId}
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              width="1000"
              height="200"
              maskContentUnits="userSpaceOnUse"
            >
              <rect x="0" y="0" width="1000" height="200" fill="black" />
              <text
                x="50%"
                y="50%"
                fontSize={fontSize}
                fontWeight={fontWeight}
                textAnchor={textAnchor}
                dominantBaseline={dominantBaseline}
                fontFamily={fontFamily}
                fill="white"
              >
                {content}
              </text>
            </mask>
          </defs>

          <g mask={`url(#${maskId})`}>
            <foreignObject width="100%" height="100%">
              <video
                className="w-full h-full object-cover video-text__video"
                ref={video}
                muted={muted}
                loop={loop}
                preload={preload}
                playsInline
              />
            </foreignObject>
          </g>
        </svg>
      ) : (
        <span className="flex items-center justify-center w-full h-full">
          <AuroraLogo text={content} />
        </span>
      )}
    </MotionComponent>
  );
}

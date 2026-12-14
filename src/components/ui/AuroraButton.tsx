"use client";

import { MouseEvent, CSSProperties } from "react";


interface AuroraButtonProps {
  label: string;
  className?: string;
  href?: string;
  target?: string;
  rel?: string;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  style?: CSSProperties;
}

export default function AuroraButton({
  label,
  className = "",
  href,
  target,
  rel,
  onClick,
  style,
}: AuroraButtonProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (onClick) {
      onClick(event);
      return;
    }
    if (!href) return;

    if (target === "_blank") {
      window.open(href, "_blank", rel ?? "noopener,noreferrer");
      return;
    }

    if (href.startsWith("#")) {
      event.preventDefault();
      const el = document.querySelector(href);
      el?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    window.location.href = href;
  };

  return (
    <button
      type="button"
      className={`lucid-action contact-submit-btn ${className}`}
      onClick={handleClick}
      style={style}
    >
      <span>{label}</span>
    </button>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

interface ConfettiProps {
  active: boolean;
}

/**
 * Restrained Heritage Gold confetti burst (< 60 particles, 1.5s).
 * Disabled cleanly when prefers-reduced-motion is set.
 */
export function Confetti({ active }: ConfettiProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!active || reduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = (canvas.width = window.innerWidth);
    const height = (canvas.height = window.innerHeight);

    const colors = ["#D4A843", "#E8C872", "#F3EEE3", "#C5A059"];
    const count = 48;
    const particles = Array.from({ length: count }).map((_, i) => ({
      x: width * 0.5 + (Math.random() - 0.5) * width * 0.45,
      y: height * 0.25 + (Math.random() - 0.5) * 60,
      vx: (Math.random() - 0.5) * 7,
      vy: -3.5 - Math.random() * 5,
      w: 5 + Math.random() * 6,
      h: 4 + Math.random() * 5,
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.22,
      color: colors[i % colors.length],
    }));

    const start = performance.now();
    const duration = 1500;
    let raf = 0;

    const render = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      ctx.clearRect(0, 0, width, height);

      const alpha = progress > 0.7 ? Math.max(0, 1 - (progress - 0.7) / 0.3) : 1;
      ctx.globalAlpha = alpha;

      for (const p of particles) {
        p.x += p.vx;
        p.vy += 0.22;
        p.y += p.vy;
        p.rotation += p.vr;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (progress < 1) {
        raf = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [active, reduced]);

  if (!active || reduced) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-50"
    />
  );
}

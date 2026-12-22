import React, { useEffect, useRef } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion';

/**
 * Optical Darkroom cursor-reactive light field.
 * - Zero decorative two-axis background grid.
 * - Zero React state updates on pointer move.
 * - Automatically pauses its rAF loop when the tab is hidden or pointer is inactive.
 * - Respects prefers-reduced-motion cleanly.
 */
export default function CursorBackground() {
  const canvasRef = useRef(null);
  const pointerRef = useRef({ x: -1000, y: -1000, active: false });

  const mouseX = useMotionValue(-600);
  const mouseY = useMotionValue(-600);
  const smoothX = useSpring(mouseX, { stiffness: 140, damping: 28, mass: 0.35 });
  const smoothY = useSpring(mouseY, { stiffness: 140, damping: 28, mass: 0.35 });

  const opticalCone = useMotionTemplate`radial-gradient(420px circle at ${smoothX}px ${smoothY}px, rgba(232, 168, 56, 0.075), rgba(242, 240, 235, 0.02) 44%, transparent 72%)`;

  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const onMove = (e) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
      pointerRef.current = { x: e.clientX, y: e.clientY, active: true };
    };
    const onLeave = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    // pointerleave never fires on window, only on elements
    const root = document.documentElement;
    root.addEventListener('pointerleave', onLeave);

    if (prefersReduced) {
      return () => {
        window.removeEventListener('pointermove', onMove);
        root.removeEventListener('pointerleave', onLeave);
      };
    }

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let sx = -1000;
    let sy = -1000;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const step = 64;
    const radius = 210;

    const frame = () => {
      rafId = 0;
      if (document.hidden) return;

      ctx.clearRect(0, 0, width, height);

      const p = pointerRef.current;
      if (p.active) {
        if (sx < -500) {
          sx = p.x;
          sy = p.y;
        } else {
          sx += (p.x - sx) * 0.16;
          sy += (p.y - sy) * 0.16;
        }

        const c0 = Math.max(0, Math.floor((sx - radius) / step));
        const c1 = Math.min(Math.ceil(width / step), Math.ceil((sx + radius) / step));
        const r0 = Math.max(0, Math.floor((sy - radius) / step));
        const r1 = Math.min(Math.ceil(height / step), Math.ceil((sy + radius) / step));

        ctx.lineWidth = 1;
        for (let r = r0; r <= r1; r += 1) {
          const y = r * step;
          for (let c = c0; c <= c1; c += 1) {
            const x = c * step;
            const dist = Math.hypot(x - sx, y - sy);
            if (dist > radius) continue;

            const t = 1 - dist / radius;
            const eased = t * t;
            const bit = ((c * 13 + r * 29) ^ (c + r)) & 1;
            const arm = 2 + eased * 3.2;

            ctx.strokeStyle =
              bit === 1 && dist < radius * 0.55
                ? `rgba(232, 168, 56, ${eased * 0.36})`
                : `rgba(242, 240, 235, ${eased * 0.14})`;

            ctx.beginPath();
            ctx.moveTo(x - arm, y);
            ctx.lineTo(x + arm, y);
            ctx.moveTo(x, y - arm);
            ctx.lineTo(x, y + arm);
            ctx.stroke();
          }
        }
      }

      // Sleep once the light has caught up with a resting pointer
      if (p.active && Math.hypot(p.x - sx, p.y - sy) > 0.25) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    const wake = () => {
      if (!rafId && !document.hidden) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    const onVisibility = () => {
      if (document.hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden && pointerRef.current.active) {
        wake();
      }
    };

    window.addEventListener('pointermove', wake, { passive: true });
    window.addEventListener('resize', wake);
    root.addEventListener('pointerleave', wake);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointermove', wake);
      root.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('resize', resize);
      window.removeEventListener('resize', wake);
      root.removeEventListener('pointerleave', wake);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [mouseX, mouseY]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_65%_38%_at_50%_-10%,rgba(232,168,56,0.055),transparent_70%)]" />
      <motion.div className="absolute inset-0" style={{ background: opticalCone }} />
      <canvas ref={canvasRef} className="absolute inset-0" />
    </div>
  );
}

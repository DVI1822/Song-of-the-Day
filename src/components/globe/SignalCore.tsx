"use client";

import { useEffect, useRef } from "react";
import { CORAL, GREEN, INK, CHALK, inkRing } from "./ink";
import { corePoints, nearFar } from "./signal";

// The core as a small picture, drawn the way the Globe's own core is drawn:
// the same rings, as plain ink lines (one coral, one green, the rest ink)
// that boil a few times a second, slowly turning. For core buttons, the save
// button, the Key and anywhere else the core stands for someone. No glow.
// `rings` thins it out for tiny sizes; `mono` draws every ring in the
// element's own text colour (the save button before a song is saved);
// `night` draws the ink rings in chalk, for dark backgrounds.
// `moving` keeps it turning even when the phone asks for less motion, and
// `speed` turns it faster.
export function SignalCore({
  className,
  rings,
  still,
  moving,
  speed = 1,
  weight = 1,
  mono,
  night,
}: {
  className?: string;
  rings?: number;
  still?: boolean;
  moving?: boolean;
  speed?: number;
  weight?: number; // line thickness, times
  mono?: boolean;
  night?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const calm = still || (!moving && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    let raf = 0;
    const t0 = performance.now() - Math.random() * 20000;
    const seed = Math.random() * 100;
    // the song buttons' own ink, so a plain core matches the icons beside it
    const own = mono ? getComputedStyle(cv).color : null;
    const hash = (n: number) => {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    const paint = (now: number) => {
      const size = cv.clientWidth || 16;
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const W = Math.round(size * dpr);
      if (cv.width !== W) cv.width = cv.height = W;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, W);
      ctx.setTransform(dpr, 0, 0, dpr, (size / 2) * dpr, (size / 2) * dpr);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      const t = ((now - t0) / 1000) * speed;
      const n = rings ?? (size < 24 ? 5 : size < 60 ? 8 : 13);
      const Rc = size * 0.42;
      // like the real core: the turn is smooth, the drawing boils (redrawn
      // four times a second, each time a little off)
      const b = Math.floor(t * 4);
      const all = corePoints(n, Rc, { yaw: t * 0.35, pitch: -0.35, roll: 0 }, b / 4, size < 24 ? 0.08 : 0.13, size < 24 ? 48 : size < 60 ? 72 : 120);
      const jit = Math.max(0.15, size / 220);
      const w = Math.max(1.25, size / 75) * weight;
      for (const front of [false, true])
        all.forEach((pts, i) => {
          // with few rings, keep a coral and a green one, as on the Globe
          const c = mono ? null : n < 13 ? (i === Math.floor(n / 2) ? CORAL : i === n - 2 ? GREEN : night ? CHALK : INK) : inkRing(i, !!night);
          for (const run of nearFar(pts, front)) {
            if (run.length < 2) continue;
            ctx.beginPath();
            run.forEach(([x, y], j) => {
              const o = (hash(j * 3.1 + i * 17 + (b % 3) * 101 + seed) - 0.5) * jit;
              if (j) ctx.lineTo(x + o, y - o);
              else ctx.moveTo(x + o, y - o);
            });
            ctx.globalAlpha = front ? 0.95 : 0.28;
            ctx.strokeStyle = own ?? `rgb(${c!.join(",")})`;
            ctx.lineWidth = front ? w : w * 0.7;
            ctx.stroke();
          }
        });
      ctx.globalAlpha = 1;
      if (!calm) raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [rings, still, moving, speed, weight, mono, night]);
  return <canvas ref={ref} aria-hidden className={className} />;
}

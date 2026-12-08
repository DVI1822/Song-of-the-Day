"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// The photo on the back of a song card. Pinch it with two fingers and it
// comes up off the card and grows right where it is, following your fingers
// (you can drag it around while it's big). Let go and it springs back into
// its spot on the card. Nothing opens: it's only a closer look while you hold.
// Two fingers anywhere on the back start it. One finger still swipes the
// card and a tap still flips it (Feature).

type Pt = { x: number; y: number };
type View = { s: number; tx: number; ty: number };

const MAX = 5;
const MIN = 0.85;
const SNAP_MS = 320;

// Feature puts `onPointerDown` on the whole cover, so the pinch can start
// anywhere on the back, and `photo` where the photo sits.
export function usePinchPhoto({
  src,
  enabled,
  onPinch,
}: {
  src: string | null;
  // only on the back, facing you, with a photo
  enabled: boolean;
  // two fingers are down: the card stops whatever swipe it started
  onPinch(on: boolean): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null); // the photo's spot while it's up
  const big = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLDivElement>(null);
  const g = useRef({
    pts: new Map<number, Pt>(),
    on: false, // pinching (or still holding after one finger lifted)
    view: { s: 1, tx: 0, ty: 0 } as View,
    base: { s: 1, tx: 0, ty: 0 } as View,
    mid0: { x: 0, y: 0 } as Pt,
    dist0: 0,
    o: { x: 0, y: 0 } as Pt, // the photo's top left on screen
    snap: null as Animation | null,
  });
  const live = useRef({ enabled, onPinch });
  useEffect(() => {
    live.current = { enabled, onPinch };
  });

  const paint = () => {
    const { s, tx, ty } = g.current.view;
    if (big.current) big.current.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    if (dim.current) dim.current.style.opacity = String(Math.max(0, Math.min(1, (s - 1) * 1.4)));
  };

  // where the fingers are now; a new start point whenever one lands or lifts,
  // so the photo never jumps
  const rebase = () => {
    const st = g.current;
    const p = Array.from(st.pts.values());
    if (!p.length) return;
    st.base = { ...st.view };
    st.mid0 = mid(p);
    st.dist0 = p.length > 1 ? dist(p[0], p[1]) : 0;
  };

  const detach = useRef<() => void>(() => {});

  useEffect(() => () => detach.current(), []);

  const end = () => {
    const st = g.current;
    detach.current();
    if (!st.on) return;
    st.on = false;
    live.current.onPinch(false);
    const el = big.current,
      d = dim.current;
    const from = el?.style.transform || "none";
    if (!el?.animate) return setRect(null);
    const ease = "cubic-bezier(.2,.8,.25,1)";
    d?.animate([{ opacity: d.style.opacity || "0" }, { opacity: 0 }], { duration: SNAP_MS, easing: ease, fill: "forwards" });
    const a = el.animate([{ transform: from }, { transform: "none" }], { duration: SNAP_MS, easing: ease, fill: "forwards" });
    st.snap = a;
    a.onfinish = () => {
      if (st.snap !== a) return;
      st.snap = null;
      setRect(null);
    };
  };

  const start = () => {
    const st = g.current;
    const el = box.current;
    if (!el) return;
    st.snap?.cancel();
    st.snap = null;
    const r = el.getBoundingClientRect();
    st.on = true;
    st.o = { x: r.left, y: r.top };
    st.view = { s: 1, tx: 0, ty: 0 };
    rebase();
    setRect(r);
    live.current.onPinch(true);
  };

  const onDown = (e: React.PointerEvent) => {
    const st = g.current;
    if (!live.current.enabled || !src || e.pointerType === "mouse") return;
    if (st.pts.size) return; // the window listener takes the rest
    st.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const down = (ev: PointerEvent) => {
      if (st.pts.has(ev.pointerId)) return;
      st.pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (!st.on && st.pts.size >= 2 && live.current.enabled) start();
      else if (st.on) rebase();
    };
    const move = (ev: PointerEvent) => {
      if (!st.pts.has(ev.pointerId)) return;
      st.pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (!st.on) return;
      ev.preventDefault();
      const p = Array.from(st.pts.values());
      const m = mid(p);
      let s = st.base.s;
      if (p.length > 1 && st.dist0 > 0) s = clamp(st.base.s * (dist(p[0], p[1]) / st.dist0), MIN, MAX);
      // keep the bit of photo that was under your fingers under them
      const k = s / st.base.s;
      st.view = {
        s,
        tx: m.x - st.o.x - k * (st.mid0.x - st.o.x - st.base.tx),
        ty: m.y - st.o.y - k * (st.mid0.y - st.o.y - st.base.ty),
      };
      paint();
    };
    const up = (ev: PointerEvent) => {
      if (!st.pts.delete(ev.pointerId)) return;
      if (!st.pts.size) return st.on ? end() : detach.current();
      if (st.on) rebase();
    };
    // Safari's own pinch, in case it slips past touch-action
    const gesture = (ev: Event) => ev.preventDefault();
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, { capture: true, passive: false });
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    document.addEventListener("gesturestart", gesture);
    detach.current = () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      document.removeEventListener("gesturestart", gesture);
      detach.current = () => {};
      st.pts.clear();
    };
  };

  // the moment it's up, put it where the fingers already have it
  useEffect(() => {
    if (rect) paint();
  }, [rect]);

  const photo = src ? (
    <div ref={box} className="relative flex-1 overflow-hidden rounded-[18px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        draggable={false}
        className="absolute inset-0 h-full w-full select-none object-cover"
        style={{ visibility: rect ? "hidden" : undefined }}
      />
      {rect &&
        createPortal(
          <div data-motion className="pointer-events-none fixed inset-0 z-[950]" aria-hidden>
            <div ref={dim} className="absolute inset-0" style={{ background: "rgba(8,14,26,0.55)", opacity: 0 }} />
            <div
              ref={big}
              className="absolute overflow-hidden rounded-[18px]"
              style={{
                left: rect.left,
                top: rect.top,
                width: rect.width,
                height: rect.height,
                transformOrigin: "0 0",
                boxShadow: "0 30px 80px -20px rgba(0,0,0,0.55)",
                willChange: "transform",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" draggable={false} className="h-full w-full select-none object-cover" />
            </div>
          </div>,
          document.body,
        )}
    </div>
  ) : null;

  return { onPointerDown: onDown, photo };
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (p: Pt[]) => {
  let x = 0,
    y = 0;
  for (const q of p) {
    x += q.x;
    y += q.y;
  }
  return { x: x / p.length, y: y / p.length };
};

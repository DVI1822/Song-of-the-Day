"use client";

import { useEffect, useRef, useState } from "react";
import { GoldCrown } from "./Ranks";
import { CloseIcon } from "./ui";

// The crown reminder (Derek's design). The Leaderboard says up top whether
// you still have today's crown to give (Ranks.tsx). From 7 PM where you live,
// when the push goes out too (the crown_nudge migration), a gold crown pops
// up in a white square low on the left with a "!" over it, and jingles with
// confetti now and then. Tapping it, or the 7 PM push, grows the square
// into a bigger one: "Crown your TopTrack for the day".
// Once you've crowned a song the crown goes away.

const GOLD = "#ffc94a";
export const LATE_HOUR = 19;

// the hour where you live, checked once a minute
export function useLocalHour(timeZone: string) {
  const read = () => {
    try {
      return Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(new Date()));
    } catch {
      return new Date().getHours();
    }
  };
  const [hr, setHr] = useState<number | null>(null);
  useEffect(() => {
    queueMicrotask(() => setHr(read()));
    const id = setInterval(() => setHr(read()), 60_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeZone]);
  return hr;
}

// The crown itself, pinned low on the left: a little white square with the
// gold crown in it and a red "!" bouncing above it (hey, over here). Every few
// seconds the crown jingles and a burst of confetti pops out. It moves even
// with Reduce Motion on, since catching your eye is the whole point of it
// ([data-motion], globals.css).
// `big` is its side once opened: it stays in the bottom-left quarter of the screen.
// Swiped away while small, it's put away (onDismiss) until the app is next opened.
export function CrownNudge({
  open,
  big,
  onOpen,
  onClose,
  onDismiss,
}: {
  open: boolean;
  big: number;
  onOpen(): void;
  onClose(): void;
  onDismiss(): void;
}) {
  const [jingle, setJingle] = useState(0);
  useEffect(() => {
    let t = setTimeout(function tick() {
      setJingle((j) => j + 1);
      t = setTimeout(tick, 6000);
    }, 1800);
    return () => clearTimeout(t);
  }, []);
  // opened, it's swiped away any way
  const start = useRef<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const moved = useRef(false); // a swipe, not a tap
  const end = () => {
    const d = Math.hypot(drag.x, drag.y);
    moved.current = d > 8;
    if (d > 50) (open ? onClose : onDismiss)();
    start.current = null;
    setDrag({ x: 0, y: 0 });
  };
  const small = 66;
  const box = open ? big : small;
  return (
    <>
      {/* tap anywhere else to close it */}
      {open && <button type="button" aria-label="Close" onClick={onClose} className="fixed inset-0 z-[539] bg-[rgba(13,42,63,0.22)]" />}
      <div
        data-motion
        className="pointer-events-none absolute left-[max(16px,env(safe-area-inset-left))]"
        style={{
          zIndex: open ? 540 : 20,
          bottom: "calc(46px + env(safe-area-inset-bottom))",
          width: box,
          height: box,
          transform: `translate(${drag.x}px, ${drag.y}px)`,
          opacity: 1 - Math.min(0.6, Math.hypot(drag.x, drag.y) / 300),
          transition: drag.x || drag.y ? "none" : "width .38s cubic-bezier(.2,.9,.3,1.15), height .38s cubic-bezier(.2,.9,.3,1.15), transform .3s, opacity .3s",
        }}
      >
        {jingle > 0 && !open && (
          <span className="absolute left-1/2 top-1/2">
            <Burst key={jingle} seed={jingle} />
          </span>
        )}
        <div
          role={open ? "dialog" : undefined}
          aria-label={open ? "Crown your TopTrack for the day" : undefined}
          onPointerDown={(e) => void (start.current = { x: e.clientX, y: e.clientY })}
          onPointerMove={(e) => {
            if (!start.current) return;
            const x = e.clientX - start.current.x,
              y = e.clientY - start.current.y;
            // a swipe: keep following the finger once it leaves the square
            if (Math.hypot(x, y) > 8 && !e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.setPointerCapture?.(e.pointerId);
            setDrag({ x, y });
          }}
          onPointerUp={end}
          onPointerCancel={end}
          className="pointer-events-auto absolute inset-0 touch-none overflow-hidden border-2 border-card-ink bg-white transition-[border-radius] duration-300"
          style={{ borderRadius: open ? 24 : 18, boxShadow: "3px 4px 0 rgba(13,42,63,0.3)", animation: "crown-pop-in .6s cubic-bezier(.2,.9,.3,1.4) both" }}
        >
          {!open && <button type="button" onClick={() => !moved.current && onOpen()} aria-label="Crown a track before the day is over" className="absolute inset-0 z-[2]" />}
          {open && (
            <button type="button" onClick={onClose} aria-label="Close" className="absolute right-0.5 top-0.5 z-[2] flex h-10 w-10 items-center justify-center">
              <CloseIcon size={15} />
            </button>
          )}
          <div className="flex h-full w-full flex-col items-center justify-center">
            <span
              key={jingle}
              className="flex transition-[margin] duration-300"
              style={{ marginTop: open ? 0 : 8, transformOrigin: "50% 80%", animation: jingle && !open ? "crown-jingle 1.1s ease-in-out both" : undefined }}
            >
              <span className="flex transition-transform duration-300" style={{ transform: `scale(${open ? 1.15 : 1})`, transformOrigin: "50% 60%" }}>
                <GoldCrown width={46} />
              </span>
            </span>
            {open && (
              <div className="mt-3 px-2.5 text-center" style={{ animation: "fade-up .3s .15s ease-out both" }}>
                <h2 className="display text-[16px] leading-[1.15]">
                  Crown your TopTrack
                  <br />
                  for the day
                </h2>
                <p className="mt-1.5 text-[11.5px] leading-snug text-muted">
                  Who has the best track on the globe?
                  <br />
                  (other than you)
                </p>
              </div>
            )}
          </div>
        </div>
        {/* the "!" over the crown, bouncing */}
        {!open && (
          <span aria-hidden className="absolute -top-[40px] left-1/2 flex h-[38px] w-[24px] -translate-x-1/2 items-end justify-center">
            <svg
              width="18"
              height="36"
              viewBox="0 0 18 36"
              className="block overflow-visible drop-shadow-[2px_2px_0_rgba(13,42,63,0.3)]"
              style={{ animation: "bang-bounce 1s cubic-bezier(.3,0,.5,1) infinite" }}
            >
              <path d="M3.5 3.2Q9 0.6 14.5 3.2L12 22.5Q9 24 6 22.5Z" fill="#ff5e57" stroke="#0D2A3F" strokeWidth="2" strokeLinejoin="round" />
              <circle cx="9" cy="30.5" r="3.8" fill="#ff5e57" stroke="#0D2A3F" strokeWidth="2" />
            </svg>
          </span>
        )}
      </div>
    </>
  );
}

// a little burst of the leaderboard's ink-outlined confetti, out of the crown
const BITS = ["#ff5e57", "#0d2a3f", "#b9e4c9", GOLD, "#fffdf6"];
function Burst({ seed }: { seed: number }) {
  const rnd = (i: number, k: number) => {
    const x = Math.sin(seed * 91.7 + i * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  return (
    <>
      {Array.from({ length: 22 }, (_, i) => {
        const c = BITS[i % BITS.length];
        const shape = i % 3;
        const style = {
          "--dx": `${(rnd(i, 1) - 0.5) * 200}px`,
          "--up": `${-40 - rnd(i, 2) * 60}px`,
          "--dy": `${50 + rnd(i, 3) * 90}px`,
          "--r": `${(rnd(i, 4) - 0.5) * 720}deg`,
          animation: `confetti-fall ${1.1 + rnd(i, 5) * 0.8}s cubic-bezier(.25,.6,.4,1) ${rnd(i, 6) * 0.2}s both`,
        } as React.CSSProperties;
        return (
          <svg key={i} width="12" height="10" viewBox="0 0 14 12" className="absolute -left-[6px] -top-[5px] overflow-visible" style={style}>
            {shape === 0 && <rect x="1" y="2" width="10" height="5" rx="1" fill={c} stroke="#0d2a3f" strokeWidth="1.3" />}
            {shape === 1 && <path d="M1 10 6.5 1 12 10Z" fill={c} stroke="#0d2a3f" strokeWidth="1.3" strokeLinejoin="round" />}
            {shape === 2 && <circle cx="6" cy="6" r="3.6" fill={c} stroke="#0d2a3f" strokeWidth="1.3" />}
          </svg>
        );
      })}
    </>
  );
}

// The 7 PM push points at /?crown=1. Opening the app from it lands here: the
// query is read once and taken off the address. A tap while the app is
// already open comes in as this event instead (lib/native.ts).
export const CROWN_EVENT = "tt-crown";
export function takeCrownAsk() {
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search);
  if (q.get("crown") !== "1") return false;
  q.delete("crown");
  const rest = q.toString();
  window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
  return true;
}

// The crown reminder opened from the little crown circle beside recenter on
// the daily Globe (Derek, 2026-12-11): the square grows straight out of the
// circle into the middle of the screen, and shrinks back into it when you
// tap outside it or the X. `from` gives the circle's box on screen (null: no
// circle to grow from, e.g. opened by the 7 PM push before it's drawn).
// Only one crown a day, so it says so.
// With `onPost` it's the one you get before you've posted (Derek,
// 2026-12-15: people kept asking why they couldn't crown): the crown shows
// everywhere it would, and tapping it says you need to post your TopTrack
// first, with a button to do it.
export function CrownCard({
  from,
  size,
  onClose,
  onPost,
}: {
  from: () => DOMRect | null;
  size: number;
  onClose(): void;
  onPost?(): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const shut = useRef(false);
  // where the circle is, as a transform of the centred square
  const fromTransform = () => {
    const r = from();
    if (!r) return "scale(0.2)";
    const dx = r.left + r.width / 2 - window.innerWidth / 2,
      dy = r.top + r.height / 2 - window.innerHeight / 2;
    return `translate(${dx}px, ${dy}px) scale(${r.width / size})`;
  };
  useEffect(() => {
    const el = box.current;
    if (!el?.animate) return;
    el.animate(
      [
        { transform: fromTransform(), borderRadius: `${size / 2}px`, opacity: 0.9 },
        { transform: "none", borderRadius: "24px", opacity: 1 },
      ],
      { duration: 420, easing: "cubic-bezier(.2,.9,.3,1.12)", fill: "both" },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const close = (then?: () => void) => {
    const el = box.current;
    if (shut.current) return;
    shut.current = true;
    const done = () => {
      onClose();
      then?.();
    };
    if (!el?.animate) return done();
    const a = el.animate(
      [
        { transform: "none", borderRadius: "24px", opacity: 1 },
        { transform: fromTransform(), borderRadius: `${size / 2}px`, opacity: 0.6 },
      ],
      { duration: 300, easing: "cubic-bezier(.5,0,.75,.4)", fill: "both" },
    );
    a.onfinish = done;
  };
  return (
    <div data-motion className="fixed inset-0 z-[540] flex items-center justify-center">
      {/* tap anywhere else to close it */}
      <button type="button" aria-label="Close" onClick={() => close()} className="absolute inset-0 bg-[rgba(13,42,63,0.22)]" />
      <div
        ref={box}
        role="dialog"
        aria-label={onPost ? "Post your TopTrack before you can crown" : "Crown your TopTrack for the day"}
        className="relative flex flex-col items-center justify-center overflow-hidden border-2 border-card-ink bg-white px-4"
        style={{ width: size, height: size, borderRadius: 24, boxShadow: "3px 4px 0 rgba(13,42,63,0.3)" }}
      >
        <button type="button" onClick={() => close()} aria-label="Close" className="absolute right-0.5 top-0.5 flex h-9 w-9 items-center justify-center">
          <CloseIcon size={13} />
        </button>
        {onPost ? (
          <>
            <GoldCrown width={38} />
            <h2 className="display mt-2 text-center text-[15.5px] leading-[1.15]">
              Post your TopTrack
              <br />
              before you can crown
            </h2>
            <p className="mt-1 text-center text-[11px] leading-snug text-muted">
              Share your song for today, then give your crown to the best track on the globe.
            </p>
            <button
              type="button"
              onClick={() => close(onPost)}
              className="mt-2.5 rounded-full bg-accent px-3.5 py-[5px] text-[12px] font-semibold text-white"
              style={{ border: "1.5px solid #0d2a3f" }}
            >
              Post your song
            </button>
          </>
        ) : (
          <>
        <GoldCrown width={38} />
        <h2 className="display mt-2 text-center text-[15.5px] leading-[1.15]">
          Crown your TopTrack
          <br />
          for the day
        </h2>
        <p className="mt-1 text-center text-[11px] leading-snug text-muted">
          Who has the best track on the globe? (other than you)
        </p>
        <p className="mt-2.5 rounded-full px-2.5 py-[2px] text-center text-[11px] font-semibold text-card-ink" style={{ background: "#ffc94a40", border: "1.5px solid #0d2a3f" }}>
          You only get one crown a day
        </p>
          </>
        )}
      </div>
    </div>
  );
}

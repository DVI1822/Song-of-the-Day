"use client";

import { useEffect, useRef, useState } from "react";
import { GoldCrown } from "./Ranks";
import { CloseIcon, glass } from "./ui";

// The crown reminder (Derek's design). The Leaderboard says up top whether
// you still have today's crown to give (Ranks.tsx). From 6 PM where you live,
// when the push goes out too (the crown_nudge migration), a gold crown pops
// up in a white square low on the left with a "!" over it, and jingles with
// confetti now and then. Tapping it, or the 6 PM push, pops up "Crown
// your TopTrack for the day".
// Once you've crowned a song the crown goes away.

const GOLD = "#ffc94a";
export const LATE_HOUR = 18;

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
export function CrownNudge({ onOpen }: { onOpen(): void }) {
  const [jingle, setJingle] = useState(0);
  useEffect(() => {
    let t = setTimeout(function tick() {
      setJingle((j) => j + 1);
      t = setTimeout(tick, 6000);
    }, 1800);
    return () => clearTimeout(t);
  }, []);
  const box = 66;
  return (
    <div
      data-motion
      className="pointer-events-none absolute left-[max(16px,env(safe-area-inset-left))] z-[20]"
      style={{ bottom: "calc(46px + env(safe-area-inset-bottom))", width: box, height: box }}
    >
      {jingle > 0 && (
        <span className="absolute left-1/2 top-1/2">
          <Burst key={jingle} seed={jingle} />
        </span>
      )}
      <button
        type="button"
        onClick={onOpen}
        aria-label="Crown a track before the day is over"
        className="pointer-events-auto absolute inset-0 flex items-center justify-center rounded-[18px] border-2 border-card-ink bg-white"
        style={{ boxShadow: "3px 4px 0 rgba(13,42,63,0.3)", animation: "crown-pop-in .6s cubic-bezier(.2,.9,.3,1.4) both" }}
      >
        <span
          key={jingle}
          className="mt-2 flex"
          style={{ transformOrigin: "50% 80%", animation: jingle ? "crown-jingle 1.1s ease-in-out both" : undefined }}
        >
          <GoldCrown width={46} />
        </span>
        {/* the "!" over the crown, bouncing */}
        <span
          aria-hidden
          className="absolute -top-[40px] left-1/2 flex h-[38px] w-[24px] -translate-x-1/2 items-end justify-center"
        >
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
      </button>
    </div>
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

// The pop-up from the crown (or the 6 PM push): just the ask. Tap outside or
// swipe it away; the crown keeps jingling until you crown a song.
export function CrownAsk({ open, onClose }: { open: boolean; onClose(): void }) {
  // a swipe any way closes it
  const start = useRef<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const end = () => {
    if (Math.hypot(drag.x, drag.y) > 70) onClose();
    start.current = null;
    setDrag({ x: 0, y: 0 });
  };
  return (
    <div
      className="fixed inset-0 z-[540] transition-opacity duration-200"
      style={{ opacity: open ? 1 : 0, pointerEvents: open ? undefined : "none" }}
      inert={!open}
    >
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-[rgba(13,42,63,0.28)]" />
      <div
        role="dialog"
        aria-label="Crown your TopTrack for the day"
        onPointerDown={(e) => void (start.current = { x: e.clientX, y: e.clientY })}
        onPointerMove={(e) => start.current && setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y })}
        onPointerUp={end}
        onPointerCancel={end}
        className="absolute left-1/2 flex max-h-[25vh] w-[calc(100%-32px)] max-w-[380px] touch-none items-center gap-3 rounded-[22px] py-3.5 pl-4 pr-10"
        style={{
          ...glass(false),
          background: "#FFFDF6",
          bottom: "calc(20px + env(safe-area-inset-bottom))",
          transform: `translate(calc(-50% + ${drag.x}px), ${drag.y + (open ? 0 : 30)}px)`,
          opacity: 1 - Math.min(0.6, Math.hypot(drag.x, drag.y) / 300),
          transition: drag.x || drag.y ? "none" : "transform .3s cubic-bezier(.2,.9,.3,1.2), opacity .3s",
        }}
      >
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center">
          <CloseIcon size={15} />
        </button>
        <span className="flex-none">
          <GoldCrown width={52} />
        </span>
        <div className="min-w-0">
          <h2 className="display text-[18px] leading-tight">Crown your TopTrack for the day</h2>
          <p className="mt-1 text-[13px] leading-snug text-muted">(Other than you) who had the best track on the globe?</p>
        </div>
      </div>
    </div>
  );
}

// The 6 PM push points at /?crown=1. Opening the app from it lands here: the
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

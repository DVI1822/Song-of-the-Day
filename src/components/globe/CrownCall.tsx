"use client";

import { useEffect, useRef, useState } from "react";
import type { Post } from "@/lib/types";
import { CrownIcon } from "./Ranks";
import { usePreview } from "./Preview";
import { PlayAllIcon } from "./Shuffle";
import { CloseIcon, glass } from "./ui";

// The crown reminder (Derek's design). The Leaderboard says up top whether
// you still have today's crown to give (Ranks.tsx). From 6 PM where you live,
// when the push goes out too (the crown_nudge migration), a gold crown pops
// up in a corner of the Globe, jingles about with confetti now and then, and
// hops between the four corners. Tapping it, or the 6 PM push, pops up "Crown
// your TopTrack for the day" with a Play button that shuffles today's songs.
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

// The crown itself: it pops in at one corner of the Globe, bobs, and every
// few seconds jingles about with a burst of confetti. Every few jingles it
// pops out and lands in another corner. It moves even with Reduce Motion on,
// since catching your eye is the whole point of it ([data-motion],
// globals.css). `spots` are the corners' centres, clear of the buttons.
export function CrownNudge({ spots, onOpen }: { spots: { x: number; y: number }[]; onOpen(): void }) {
  const [at, setAt] = useState(() => Math.floor(Math.random() * 4));
  const [out, setOut] = useState(false); // popping out, on its way to the next corner
  const [jingle, setJingle] = useState(0);
  useEffect(() => {
    let n = 0;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      n++;
      if (n % 4 === 0) {
        setOut(true);
        t = setTimeout(() => {
          setAt((i) => (i + 1 + Math.floor(Math.random() * 3)) % 4);
          setOut(false);
          setJingle((j) => j + 1);
          t = setTimeout(tick, 6500);
        }, 420);
      } else {
        setJingle((j) => j + 1);
        t = setTimeout(tick, 6500);
      }
    };
    t = setTimeout(tick, 2200);
    return () => clearTimeout(t);
  }, []);
  const spot = spots[at % spots.length];
  if (!spot) return null;
  const size = 58;
  return (
    <div
      data-motion
      className="pointer-events-none absolute z-[20]"
      style={{ left: spot.x, top: spot.y, width: 0, height: 0 }}
    >
      {jingle > 0 && !out && <Burst key={`b${jingle}`} seed={jingle + at * 7} />}
      <button
        key={`c${at}`}
        type="button"
        onClick={onOpen}
        aria-label="Crown a track before the day is over"
        className="pointer-events-auto absolute flex items-center justify-center rounded-full border-2 border-card-ink text-card-ink"
        style={{
          left: -size / 2,
          top: -size / 2,
          width: size,
          height: size,
          background: GOLD,
          boxShadow: "0 0 0 6px rgba(255,201,74,0.28), 3px 4px 0 rgba(13,42,63,0.3)",
          animation: out ? "crown-pop-out .42s ease-in both" : "crown-pop-in .6s cubic-bezier(.2,.9,.3,1.4) both, crown-bob 2.8s ease-in-out .6s infinite",
        }}
      >
        <span
          key={jingle}
          className="flex"
          style={{ transformOrigin: "50% 80%", animation: jingle ? "crown-jingle 1.1s ease-in-out both" : undefined }}
        >
          <CrownIcon on size={38} stroke={1.7} />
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

// The pop-up from the crown (or the 6 PM push): just the ask, and Play, which
// shuffles every song on your globe in the Globe's own player. Tap outside
// or swipe it away; the music keeps going and the crown keeps jingling until
// you crown a song.
export function CrownAsk({ open, songs, onClose }: { open: boolean; songs: Post[]; onClose(): void }) {
  const pv = usePreview();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const playing = !!(pv.shuffle || pv.track);
  const play = async () => {
    setNote(null);
    setBusy(true);
    setNote(await pv.startShuffle(songs));
    setBusy(false);
  };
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
        className="absolute left-1/2 top-1/2 flex w-[calc(100%-48px)] max-w-[340px] touch-none flex-col items-center rounded-[28px] px-6 pb-6 pt-7 text-center"
        style={{
          ...glass(false),
          background: "#FFFDF6",
          transform: `translate(calc(-50% + ${drag.x}px), calc(-50% + ${drag.y}px)) scale(${open ? 1 : 0.9})`,
          opacity: 1 - Math.min(0.6, Math.hypot(drag.x, drag.y) / 300),
          transition: drag.x || drag.y ? "none" : "transform .3s cubic-bezier(.2,.9,.3,1.2), opacity .3s",
        }}
      >
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center">
          <CloseIcon />
        </button>
        <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-card-ink" style={{ background: GOLD, boxShadow: "3px 4px 0 rgba(13,42,63,0.25)" }}>
          <CrownIcon on size={42} stroke={1.7} />
        </span>
        <h2 className="display mt-4 text-[23px] leading-tight">Crown your TopTrack for the day</h2>
        <p className="mt-2 text-[15px] leading-snug text-muted">(Other than you) who had the best track on the globe?</p>
        <button
          type="button"
          onClick={play}
          disabled={busy || playing}
          aria-label="Play every song on your globe"
          className="mt-5 flex h-11 items-center gap-2 rounded-full pl-1.5 pr-5 text-[14px] font-semibold"
          style={glass(false)}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ border: "1.6px solid currentColor" }}>
            <PlayAllIcon />
          </span>
          {busy ? "Starting…" : playing ? "Playing" : "Play"}
        </button>
        {note && <p className="mt-2 max-w-[240px] text-[11px] text-muted">{note}</p>}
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

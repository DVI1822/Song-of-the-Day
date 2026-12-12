"use client";

import { useId } from "react";

// Play, on the daily Globe: a paper band bent along the bottom of the globe,
// "PLAY" on its left, how many songs are on the globe on its right, and a round
// play button in the middle. Tapped, the globe spins fast and lands on a
// random song, whose card opens already playing (GlobeApp: playRandom).
// While a song plays the middle button stops it; the band plays another.

const INK = "#0D2A3F";
const PAPER = "#FFFDF6";
const BAND = 30; // the band's thickness
const BTN = 40; // the play button in the middle

export function PlayArc({
  cx,
  cy,
  R,
  n,
  onPlay,
  playing,
  onStop,
  rootRef,
}: {
  cx: number;
  cy: number;
  R: number;
  n: number;
  onPlay(): void;
  playing: boolean;
  onStop(): void;
  rootRef?: (el: HTMLDivElement | null) => void;
}) {
  const id = useId().replace(/:/g, "");
  const r = R + BAND / 2 + 9; // the band's middle line, just outside the globe
  const half = 96; // px of band either side of the middle
  const th = half / r;
  // the box the drawing sits in, around the bottom of the globe
  const w = Math.ceil(2 * (r + BAND) * Math.sin(th) + BAND * 2);
  const top = cy + r * Math.cos(th) - BAND;
  const h = Math.ceil(cy + r + BAND - top);
  const left = cx - w / 2;
  // in the box's own coordinates
  const ox = w / 2,
    oy = cy - top;
  const at = (a: number, rr = r) => [ox + rr * Math.sin(a), oy + rr * Math.cos(a)] as const;
  // left to right along the bottom, so the words sit upright
  const arc = (a0: number, a1: number, rr = r) => {
    const [x0, y0] = at(a0, rr),
      [x1, y1] = at(a1, rr);
    return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${rr} ${rr} 0 0 0 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };
  const gap = (BTN / 2 + 4) / r; // room for the button
  const label = `${n} ${n === 1 ? "SONG" : "SONGS"}`;
  return (
    <div ref={rootRef} className="pointer-events-none absolute z-[6]" style={{ left, top, width: w, height: h }}>
      <svg aria-hidden width={w} height={h} className="absolute inset-0 overflow-visible">
        <defs>
          <path id={`${id}l`} d={arc(-th, -gap, r + 4)} />
          <path id={`${id}r`} d={arc(gap, th, r + 4)} />
        </defs>
        {/* the band: an ink edge, paper inside, and the drop shadow the app's pills have */}
        <path d={arc(-th, th)} fill="none" stroke="rgba(13,42,63,0.28)" strokeWidth={BAND + 2} strokeLinecap="round" transform="translate(2.5 3.5)" />
        <path d={arc(-th, th)} fill="none" stroke={INK} strokeWidth={BAND + 2} strokeLinecap="round" />
        <path d={arc(-th, th)} fill="none" stroke={PAPER} strokeWidth={BAND - 2} strokeLinecap="round" />
        {/* the whole band plays too */}
        <path d={arc(-th, th)} fill="none" stroke="transparent" strokeWidth={BAND + 2} strokeLinecap="round" onClick={onPlay} style={{ pointerEvents: "stroke", cursor: "pointer" }} />
        <text fill={INK} fontSize="12.5" fontWeight="700" letterSpacing="2.2" className="font-sans">
          <textPath href={`#${id}l`} startOffset="50%" textAnchor="middle">
            PLAY
          </textPath>
        </text>
        <text fill={INK} fontSize="11" fontWeight="600" letterSpacing="1.4" className="font-sans tabular-nums" opacity="0.75">
          <textPath href={`#${id}r`} startOffset="50%" textAnchor="middle">
            {label}
          </textPath>
        </text>
      </svg>
      <button
        type="button"
        onClick={playing ? onStop : onPlay}
        aria-label={playing ? "Stop the song" : `Play a random song from the ${label.toLowerCase()} on your globe`}
        className="pointer-events-auto absolute flex items-center justify-center rounded-full text-white active:scale-95"
        style={{
          left: ox - BTN / 2,
          top: oy + r - BTN / 2,
          width: BTN,
          height: BTN,
          background: "#D7262B",
          border: `2px solid ${INK}`,
          boxShadow: "2px 3px 0 rgba(13,42,63,0.3)",
        }}
      >
        {playing ? (
          <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <rect x="5" y="5" width="14" height="14" rx="2" />
          </svg>
        ) : (
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: 2 }}>
            <path d="M7 4.5v15l13-7.5z" />
          </svg>
        )}
      </button>
    </div>
  );
}

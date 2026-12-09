"use client";

import { useState } from "react";

// The dunce cap (Derek's design). Post a song you already posted on an
// earlier day (posts.repeat, set by the database) and for that day your tile
// wears a paper dunce cap with red caution tape crossed over it that says
// REPEAT. Nobody can crown it. Instead there's an lol button, and every lol
// is a little laughing face on the tile. The cap sits on your picture on the
// Leaderboard too. (20261209000000_repeat_dunce.sql)

const INK = "#0d2a3f";
const CORAL = "#ff5e57";
const GOLD = "#ffc94a";
const PAPER = "#fffdf6";
const RED = "#e8322b";

const CONE = "M8 26 21 -14 33 26Q20.5 23 8 26Z";

// The cap: a tall paper cone with a big D and a coral band, in the app's ink.
// 30 wide by 46 tall.
export function DunceCap({ width, stroke = 1.2 }: { width: number; stroke?: number }) {
  return (
    <svg aria-hidden width={width} height={(width * 46) / 30} viewBox="5.5 -16.5 30 46" className="block overflow-visible drop-shadow-[2px_3px_0_rgba(13,42,63,0.3)]">
      <g stroke={INK} strokeWidth={stroke} strokeLinejoin="round" strokeLinecap="round">
        <path d={CONE} fill={PAPER} />
        <text x="20.6" y="16" textAnchor="middle" fontFamily="var(--font-fredoka), sans-serif" fontWeight={700} fontSize="11" fill={INK} stroke="none">
          D
        </text>
        <path d="M7 25.5q13.5-3 27 0V29q-13.5-2.7-27 0Z" fill={CORAL} />
      </g>
    </svg>
  );
}

// Red caution tape in an X over a repeat's cover, one strip over the other,
// running off the edges, REPEAT along both. Drawn in a 100 box over the cover.
export function CautionTape({ size }: { size: number }) {
  const strip = (deg: number) => (
    <g transform={`rotate(${deg} 50 50)`}>
      <path d="M-12 41-9 44.5-12 48-9 51.5-12 55-9 58H109l3-3.5-3-3.5 3-3.5-3-3.5 3-3.5H-9Z" fill={RED} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <text x="50" y="52.9" textAnchor="middle" fontFamily="var(--font-fredoka), sans-serif" fontWeight={700} fontSize="8.4" letterSpacing=".6" fill={PAPER}>
        REPEAT · REPEAT · REPEAT
      </text>
    </g>
  );
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 100 100" className="block overflow-visible" style={{ filter: "drop-shadow(1.5px 2px 0 rgba(13,42,63,0.35))" }}>
      {strip(-40)}
      {strip(40)}
    </svg>
  );
}

// Where the laughing faces sit on a tile, as fractions of its width from its
// centre, and how much each is turned. The first ones go up first.
const SPOTS: [number, number, number][] = [
  [-0.2, 0.04, -14],
  [0.22, 0.26, 12],
  [0.2, -0.18, -10],
  [-0.22, 0.32, 8],
  [0.02, -0.02, 6],
  [-0.24, -0.26, 10],
];

// One drawn crying-laughing face: squeezed eyes, big open mouth, tears. 40 box.
function LaughFace({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="block overflow-visible">
      <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
        <circle cx="20" cy="21" r="15" fill={GOLD} style={{ filter: `drop-shadow(1.6px 2px 0 ${INK})` }} />
        <path d="m10.5 16.5 4.5 2.5-4.5 2.5M29.5 16.5 25 19l4.5 2.5" fill="none" />
        <path d="M11 25.5h18c-1 6-5 8.5-9 8.5s-8-2.5-9-8.5Z" fill={CORAL} />
        <path d="M7 19c-3 3-4 6-2 8 2 1 4-1 4-3Zm26 0c3 3 4 6 2 8-2 1-4-1-4-3Z" fill="#9fd3f0" strokeWidth="1.6" />
      </g>
    </svg>
  );
}

// The laughs on a repeat's tile: one face per lol, up to six, each bobbing on
// its own beat, then a count. `burst` goes up when you lol, so yours pops in.
export function TileLaughs({ W, n, burst = 0 }: { W: number; n: number; burst?: number }) {
  const shown = Math.min(n, SPOTS.length);
  if (!shown) return null;
  const size = W * 0.34;
  return (
    <div aria-hidden data-motion className="backface-hidden pointer-events-none absolute left-1/2 top-1/2" style={{ width: 0, height: 0, transform: "translateZ(14px)" }}>
      {SPOTS.slice(0, shown).map(([x, y, r], i) => (
        <span key={i === shown - 1 ? `n${burst}` : i} className="absolute block" style={{ left: x * W, top: y * W, transform: `translate(-50%,-50%) rotate(${r}deg)` }}>
          <span
            className="block"
            style={{
              animation:
                i === shown - 1 && burst > 0
                  ? "laugh-pop .6s cubic-bezier(.2,.9,.3,1.4) both, laugh-bob 1.1s .6s ease-in-out infinite"
                  : `laugh-bob ${0.9 + (i % 3) * 0.17}s ${i * 0.13}s ease-in-out infinite`,
            }}
          >
            <LaughFace size={size} />
          </span>
        </span>
      ))}
      {n > SPOTS.length && (
        <span
          className="absolute block -translate-x-1/2 whitespace-nowrap rounded-full px-1.5 font-bubble font-bold leading-tight"
          style={{ left: 0, top: W * 0.56, fontSize: Math.max(9, W * 0.16), color: PAPER, background: INK }}
        >
          {n} lol
        </span>
      )}
    </div>
  );
}

// The lol icon for the song's button row, where the crown would be: a navy
// line face laughing, coloured in once you've lolled.
export function LolIcon({ on, size = 46, stroke = 1.4 }: { on: boolean; size?: number; stroke?: number }) {
  const w = (stroke * 24) / size;
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinejoin="round" strokeLinecap="round">
      <circle cx="12" cy="12" r="8.2" fill={on ? GOLD : "none"} className="transition-[fill] duration-300" />
      <path d="m7.6 9.6 2.4 1.2-2.4 1.2m8.8-2.4L14 10.8l2.4 1.2" />
      <path d="M8 14h8c-.6 2.8-2.2 4-4 4s-3.4-1.2-4-4Z" fill={on ? CORAL : "none"} />
    </svg>
  );
}

// The button: a tap laughs (or takes it back), with how many have.
export function LolButton({ on, n, onTap }: { on: boolean; n: number; onTap(): void }) {
  const [pop, setPop] = useState(0);
  return (
    <button
      type="button"
      onClick={() => {
        if (!on) setPop((k) => k + 1);
        onTap();
      }}
      aria-pressed={on}
      aria-label={on ? `You laughed at this repeat (${n} lol). Tap to take it back` : `Laugh at this repeat (${n} lol)`}
      className="relative flex h-14 w-14 items-center justify-center rounded-full text-card-ink"
    >
      <span key={pop} data-motion className="flex" style={{ animation: pop ? "crown-pop .55s cubic-bezier(.2,.9,.3,1.3)" : undefined }}>
        <LolIcon on={on} />
      </span>
      {n > 0 && <span className="absolute -right-0.5 top-1 text-[13px] font-semibold tabular-nums">{n}</span>}
    </button>
  );
}

// The cap on top of a repeat's song card, where a crown would land.
export function CoverDunce({ top }: { top: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 z-[4] -translate-x-1/2" style={{ width: 0, height: 0, top }}>
      <span className="absolute -left-[20px] -top-[74px] block -rotate-[6deg]">
        <DunceCap width={52} stroke={1} />
      </span>
    </div>
  );
}

"use client";

import { useState } from "react";

// The jester hat: someone posted a song they've already posted on an earlier
// day. For that day their tile wears the hat, nobody can crown it, and
// instead there's an "lol" button. Every lol shows as laughter around the
// tile. The hat also sits on their face on the Leaderboard.
//
// MOCKUP STAGE: three hats (?jester=a|b|c) and three kinds of laughter
// (?laugh=a|b|c) for Derek to pick from. Drop the switch once he picks.

const INK = "#0d2a3f";
const CORAL = "#ff5e57";
const GOLD = "#ffc94a";
const MINT = "#b9e4c9";
const PAPER = "#fffdf6";

export type JesterLook = "a" | "b" | "c";
export type HatLook = JesterLook | "d" | "e"; // d, e: dunce caps (Derek's idea)

export function jesterLook(): HatLook {
  if (typeof window === "undefined") return "a";
  const v = new URLSearchParams(window.location.search).get("jester");
  return v === "b" || v === "c" || v === "d" || v === "e" ? v : "a";
}
// the red caution tape X across a repeat's cover: a (red and white stripes),
// b (REPEAT), c (NO CROWN), or none
export function tapeLook(): JesterLook | null {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("tape");
  return v === "a" || v === "b" || v === "c" ? v : null;
}

// The dunce cap: a tall paper cone with a D, drawn in the same ink.
function DunceCap({ width, look, stroke }: { width: number; look: "d" | "e"; stroke: number }) {
  const CONE = "M8 26 21 -14 33 26Q20.5 23 8 26Z";
  return (
    <svg aria-hidden width={width} height={(width * 46) / 30} viewBox="5.5 -16.5 30 46" className="block overflow-visible drop-shadow-[2px_3px_0_rgba(13,42,63,0.3)]">
      <defs>
        <clipPath id="dunce-cone">
          <path d={CONE} />
        </clipPath>
      </defs>
      <g stroke={INK} strokeWidth={stroke} strokeLinejoin="round" strokeLinecap="round">
        <path d={CONE} fill={PAPER} />
        {look === "d" ? (
          <>
            <text x="20.6" y="16" textAnchor="middle" fontFamily="var(--font-fredoka), sans-serif" fontWeight={700} fontSize="11" fill={INK} stroke="none">
              D
            </text>
            <path d="M7 25.5q13.5-3 27 0V29q-13.5-2.7-27 0Z" fill={CORAL} />
          </>
        ) : (
          <>
            <g clipPath="url(#dunce-cone)" fill={CORAL} stroke="none">
              <path d="M0-6 40-14v4L0-2Zm0 12 40-8v4L0 10Zm0 12 40-8v4L0 22Z" />
            </g>
            <path d={CONE} fill="none" />
            <circle cx="21" cy="5" r="5.2" fill={PAPER} />
            <text x="21" y="8.6" textAnchor="middle" fontFamily="var(--font-fredoka), sans-serif" fontWeight={700} fontSize="9.5" fill={INK} stroke="none">
              D
            </text>
            <circle cx="21" cy="-14" r="2.2" fill={GOLD} />
          </>
        )}
      </g>
    </svg>
  );
}

// Red caution tape in an X over a repeat's cover, one strip over the other,
// running off the edges. Drawn in a 100 box over the tile.
export function CautionTape({ size, look }: { size: number; look: JesterLook }) {
  const RED = "#e8322b";
  const words = look === "b" ? "REPEAT · REPEAT · REPEAT" : look === "c" ? "NO CROWN · NO CROWN" : null;
  const strip = (deg: number, k: string) => (
    <g key={k} transform={`rotate(${deg} 50 50)`}>
      <path d="M-12 41 -9 44.5-12 48-9 51.5-12 55 -9 58H109l3-3.5-3-3.5 3-3.5-3-3.5 3-3.5H-9Z" transform="translate(0 0)" fill={look === "a" ? "url(#tape-stripes)" : RED} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      {words && (
        <text x="50" y="52.9" textAnchor="middle" fontFamily="var(--font-fredoka), sans-serif" fontWeight={700} fontSize="8.4" letterSpacing=".6" fill={PAPER}>
          {words}
        </text>
      )}
    </g>
  );
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 100 100" className="block overflow-visible" style={{ filter: `drop-shadow(1.5px 2px 0 rgba(13,42,63,0.35))` }}>
      <defs>
        <pattern id="tape-stripes" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="12" height="12" fill={RED} />
          <rect width="5" height="12" fill={PAPER} />
        </pattern>
      </defs>
      {strip(-40, "under")}
      {strip(40, "over")}
    </svg>
  );
}
export function laughLook(): JesterLook {
  if (typeof window === "undefined") return "a";
  const v = new URLSearchParams(window.location.search).get("laugh");
  return v === "b" || v === "c" ? v : "a";
}

// The hat, drawn in a 48 x 34 box (4:3-ish, like the crown): ink outline,
// coral, mint and gold bells.
export function JesterHat({ width, look = jesterLook(), stroke = 1.2 }: { width: number; look?: HatLook; stroke?: number }) {
  if (look === "d" || look === "e") return <DunceCap width={width * 0.62} look={look} stroke={stroke} />;
  return (
    <svg
      aria-hidden
      width={width}
      height={(width * 34) / 48}
      viewBox="-4 -2 48 34"
      className="block overflow-visible drop-shadow-[2px_3px_0_rgba(13,42,63,0.3)]"
    >
      <g stroke={INK} strokeWidth={stroke} strokeLinejoin="round" strokeLinecap="round">
        {look === "a" && (
          <>
            <path d="M13 22C15 14 18 6 20 2c2 4 5 12 7 20Z" fill={MINT} />
            <path d="M9 23C7 16 4 12 1 9c5 0 11 3 15 13Z" fill={CORAL} />
            <path d="M31 23c2-7 5-11 8-14-5 0-11 3-15 13Z" fill={CORAL} />
            <path d="M6 21.5Q20 18.5 34 21.5V27Q20 24 6 27Z" fill={PAPER} />
            <path d="m10 23.3 1.4-1.4 1.4 1.4-1.4 1.4zm8.6-.9 1.4-1.4 1.4 1.4-1.4 1.4zm8.6.9 1.4-1.4 1.4 1.4-1.4 1.4z" fill={CORAL} strokeWidth={stroke * 0.6} />
            <circle cx="1" cy="9" r="2.4" fill={GOLD} />
            <circle cx="20" cy="2" r="2.4" fill={GOLD} />
            <circle cx="39" cy="9" r="2.4" fill={GOLD} />
          </>
        )}
        {look === "b" && (
          <>
            <path d="M20 21C17 10 8 3 1 7c-3 2-3 6-2 9 4-5 10-4 14 6Z" fill={CORAL} />
            <path d="M20 21c3-11 12-18 19-14 3 2 3 6 2 9-4-5-10-4-14 6Z" fill={MINT} />
            <path d="M7 21.5Q20 18 33 21.5v6Q20 24 7 27.5Z" fill={PAPER} />
            <path d="m12 23.6 1.4-1.4 1.4 1.4-1.4 1.4zm6.6-.9 1.4-1.4 1.4 1.4-1.4 1.4zm6.6.9 1.4-1.4 1.4 1.4-1.4 1.4z" fill={GOLD} strokeWidth={stroke * 0.6} />
            <circle cx="-1" cy="18.4" r="2.5" fill={GOLD} />
            <circle cx="41" cy="18.4" r="2.5" fill={GOLD} />
          </>
        )}
        {look === "c" && (
          <>
            <path d="M9 22C10 9 22 1 32 6c5 3 7 9 5 15-3-5-6-8-10-8-5 0-2 5 3 9Z" fill={CORAL} />
            <path d="M15.2 9.4 20.6 6 13 24H8.2ZM26.6 4.4h4.2L20 24h-5.6Zm8.2 4.4 2.4 3.6L33 16.4l-3 -1.6Z" fill={MINT} strokeWidth={0} />
            <path d="M9 22C10 9 22 1 32 6c5 3 7 9 5 15-3-5-6-8-10-8-5 0-2 5 3 9Z" fill="none" />
            <path d="M6 21.5Q19 18.5 32 21.5V27Q19 24 6 27Z" fill={PAPER} />
            <circle cx="10" cy="24" r="1" fill={GOLD} strokeWidth={stroke * 0.6} />
            <circle cx="19" cy="22.6" r="1" fill={GOLD} strokeWidth={stroke * 0.6} />
            <circle cx="28" cy="24" r="1" fill={GOLD} strokeWidth={stroke * 0.6} />
            <circle cx="37" cy="23.5" r="2.7" fill={GOLD} />
          </>
        )}
      </g>
    </svg>
  );
}

// Where the laughs sit on a tile, as fractions of its width from its
// centre, and how much each is turned. The first ones go up first.
const SPOTS: [number, number, number][] = [
  [-0.2, 0.04, -14],
  [0.22, 0.26, 12],
  [0.2, -0.18, -10],
  [-0.22, 0.32, 8],
  [0.02, -0.02, 6],
  [-0.24, -0.26, 10],
];

// One laugh, drawn in a 40 box.
function Laugh({ look, i, size }: { look: JesterLook; i: number; size: number }) {
  if (look === "a") {
    // "HA" in fat paper letters with an ink edge and a hard ink shadow
    return (
      <svg width={size} height={size * 0.62} viewBox="0 0 40 25" className="block overflow-visible">
        <text
          x="20"
          y="21"
          textAnchor="middle"
          fontFamily="var(--font-fredoka), sans-serif"
          fontWeight={700}
          fontSize="22"
          fill={i % 2 ? GOLD : PAPER}
          stroke={INK}
          strokeWidth="2.4"
          paintOrder="stroke"
          style={{ filter: `drop-shadow(1.6px 2px 0 ${INK})` }}
        >
          {i % 3 === 2 ? "HAHA" : "HA"}
        </text>
      </svg>
    );
  }
  if (look === "b") {
    // a drawn crying-laughing face: squeezed eyes, big open mouth, tears
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" className="block overflow-visible">
        <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="20" cy="21" r="15" fill={GOLD} style={{ filter: `drop-shadow(1.6px 2px 0 ${INK})` }} />
          <path d="M10.5 16.5l4.5 2.5-4.5 2.5M29.5 16.5 25 19l4.5 2.5" fill="none" />
          <path d="M11 25.5h18c-1 6-5 8.5-9 8.5s-8-2.5-9-8.5Z" fill={CORAL} />
          <path d="M7 19c-3 3-4 6-2 8 2 1 4-1 4-3Z M33 19c3 3 4 6 2 8-2 1-4-1-4-3Z" fill="#9fd3f0" strokeWidth="1.6" />
        </g>
      </svg>
    );
  }
  // a little paper sticker that says lol, slapped on at a tilt
  return (
    <span
      className="block rounded-[9px] px-[0.32em] pb-[0.12em] pt-[0.08em] font-bubble font-bold leading-none"
      style={{
        fontSize: size * 0.48,
        color: INK,
        background: i % 2 ? GOLD : PAPER,
        border: `${Math.max(1.6, size * 0.06)}px solid ${INK}`,
        boxShadow: `2px 2.5px 0 ${INK}`,
      }}
    >
      lol
    </span>
  );
}

// The laughter round a jester's tile: one laugh per lol, up to six, each
// bobbing on its own beat. `burst` goes up when you press lol, so the
// newest pops in.
export function TileLaughs({ W, n, burst = 0, look = laughLook() }: { W: number; n: number; burst?: number; look?: JesterLook }) {
  const shown = Math.min(n, SPOTS.length);
  const size = W * (look === "b" ? 0.34 : 0.42);
  return (
    <div aria-hidden data-motion className="backface-hidden pointer-events-none absolute left-1/2 top-1/2" style={{ width: 0, height: 0, transform: "translateZ(14px)" }}>
      {SPOTS.slice(0, shown).map(([x, y, r], i) => (
        <span
          key={i === shown - 1 ? `n${burst}` : i}
          className="absolute block"
          style={{ left: x * W, top: y * W, transform: `translate(-50%,-50%) rotate(${r}deg)` }}
        >
          <span
            className="block"
            style={{
              animation:
                i === shown - 1 && burst > 0
                  ? "laugh-pop .6s cubic-bezier(.2,.9,.3,1.4) both, laugh-bob 1.1s .6s ease-in-out infinite"
                  : `laugh-bob ${0.9 + (i % 3) * 0.17}s ${i * 0.13}s ease-in-out infinite`,
            }}
          >
            <Laugh look={look} i={i} size={size} />
          </span>
        </span>
      ))}
      {n > SPOTS.length && (
        <span
          className="absolute block -translate-x-1/2 rounded-full px-1.5 font-bubble font-bold leading-tight"
          style={{ left: 0, top: W * 0.6, fontSize: Math.max(9, W * 0.16), color: PAPER, background: INK }}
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
      <path d="M7.6 9.6l2.4 1.2-2.4 1.2M16.4 9.6 14 10.8l2.4 1.2" />
      <path d="M8 14h8c-.6 2.8-2.2 4-4 4s-3.4-1.2-4-4Z" fill={on ? CORAL : "none"} />
    </svg>
  );
}

// The button itself: a tap lols (or takes it back).
export function LolButton({ on, onTap }: { on: boolean; onTap(): void }) {
  const [pop, setPop] = useState(0);
  return (
    <button
      type="button"
      onClick={() => {
        if (!on) setPop((n) => n + 1);
        onTap();
      }}
      aria-pressed={on}
      aria-label={on ? "You laughed at this repeat. Tap to take it back" : "Laugh at this repeat"}
      className="relative flex h-14 w-14 items-center justify-center rounded-full text-card-ink"
    >
      <span key={pop} data-motion className="flex" style={{ animation: pop ? "crown-pop .55s cubic-bezier(.2,.9,.3,1.3)" : undefined }}>
        <LolIcon on={on} />
      </span>
    </button>
  );
}

// The hat on top of a jester's song card, where a crown would land.
export function CoverJester({ top }: { top: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 z-[4] -translate-x-1/2" style={{ width: 0, height: 0, top }}>
      <span className={`absolute block -rotate-[6deg] ${jesterLook() === "d" || jesterLook() === "e" ? "-left-[20px] -top-[74px]" : "-left-[42px] -top-[52px]"}`}>
        <JesterHat width={84} stroke={1} />
      </span>
    </div>
  );
}

"use client";

import { GoldCrown } from "./Ranks";

const INK = "#0d2a3f";
const GOLD = "#ffc94a";
const CORAL = "#ff5e57";

export type CrownStyle = "a" | "b" | "c" | "d";

// How many crowns someone has won, all time, beside their name on a globe.
// Only finished days count (core_picks), so it never gives away today's picks.
// Four looks while Derek picks one (?crowns=a|b|c|d).
export function CrownCount({ n, look = "a", ink }: { n: number; look?: CrownStyle; ink: string }) {
  const label = `${n} ${n === 1 ? "crown" : "crowns"} won`;
  if (look === "b") return <OnTheBand n={n} label={label} />;
  if (look === "c") return <Sticker n={n} label={label} />;
  if (look === "d") return <Pencil n={n} label={label} ink={ink} />;
  // A: the gold crown from a crowned cover, the number beside it
  return (
    <span aria-label={label} className="flex flex-none items-center gap-1 pl-2">
      <span className="-mt-1">
        <GoldCrown width={27} />
      </span>
      <span className="display text-[24px] leading-none" style={{ color: ink }}>
        {n}
      </span>
    </span>
  );
}

// B: a bigger crown with a tall band, the number written on the band
function OnTheBand({ n, label }: { n: number; label: string }) {
  const s = String(n);
  const w = 42 + Math.max(0, s.length - 2) * 9;
  return (
    <span aria-label={label} className="flex flex-none pl-1.5">
      <svg width={w} height={36} viewBox={`0 0 ${w} 36`} className="block overflow-visible drop-shadow-[2px_3px_0_rgba(13,42,63,0.3)]">
        <path
          d={`M4 33 2.5 12 ${w * 0.27} 19 ${w / 2} 5 ${w * 0.73} 19 ${w - 2.5} 12 ${w - 4} 33Z`}
          fill={GOLD}
          stroke={INK}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <circle cx={2.5} cy={10} r={2.6} fill={CORAL} stroke={INK} strokeWidth={1.6} />
        <circle cx={w / 2} cy={3.6} r={2.6} fill={CORAL} stroke={INK} strokeWidth={1.6} />
        <circle cx={w - 2.5} cy={10} r={2.6} fill={CORAL} stroke={INK} strokeWidth={1.6} />
        <path d={`M4.6 19.5h${w - 9.2}`} stroke={INK} strokeWidth={1.6} strokeLinecap="round" />
        <text x={w / 2} y={31} textAnchor="middle" fontSize={15} fontWeight={800} fill={INK} fontFamily="inherit">
          {s}
        </text>
      </svg>
    </span>
  );
}

// C: a paper tag slapped on at a tilt, inked edge and a hard ink shadow
// like the song cards, small crown and the number on it
function Sticker({ n, label }: { n: number; label: string }) {
  return (
    <span
      aria-label={label}
      className="ml-2 flex flex-none -rotate-[7deg] items-center gap-1 rounded-[11px] pb-[3px] pl-[6px] pr-[9px] pt-[4px]"
      style={{ background: "#fffdf6", border: `2.2px solid ${INK}`, boxShadow: `2.5px 3px 0 ${INK}` }}
    >
      <GoldCrown width={20} />
      <span className="display text-[17px] font-bold leading-none" style={{ color: INK }}>
        {n}
      </span>
    </span>
  );
}

// D: all pencil: an outlined crown in thick ink, no fill, and the number
// with a gold marker scribble behind it
function Pencil({ n, label, ink }: { n: number; label: string; ink: string }) {
  return (
    <span aria-label={label} className="flex flex-none items-center gap-[3px] pl-2">
      <svg width={26} height={22} viewBox="2 3.2 20 16.4" className="block overflow-visible" fill="none" stroke={ink} strokeWidth={1.9} strokeLinejoin="round" strokeLinecap="round">
        <path d="M4.6 18.6 3.4 8.3l5 4.1L12 5.6l3.6 6.8 5-4.1-1.2 10.3Z" />
        <path d="M5.4 15.8h13.2" />
        <circle cx={3.4} cy={6.9} r={1.1} fill={ink} stroke="none" />
        <circle cx={12} cy={4.2} r={1.1} fill={ink} stroke="none" />
        <circle cx={20.6} cy={6.9} r={1.1} fill={ink} stroke="none" />
      </svg>
      <span className="relative flex flex-col items-center px-[2px]">
        <span className="display relative z-[1] text-[24px] leading-none" style={{ color: ink }}>
          {n}
        </span>
        <svg className="-mt-[3px] block overflow-visible" width={8 + String(n).length * 13} height="7" viewBox="0 0 30 7" preserveAspectRatio="none" aria-hidden>
          <path d="M2 4.5q7-3.5 14-1.5t12-1" stroke={GOLD} strokeWidth={3.6} strokeLinecap="round" fill="none" />
        </svg>
      </span>
    </span>
  );
}

"use client";

import { useRef, useState } from "react";
import { GoldCrown } from "./Ranks";
import { StreakFlame } from "./Streaks";

// The sticker beside a name on a globe: the All time place on your globe's
// Leaderboard, the crowns their songs have won and their streak, as
// "#2 | crown 41 | flame 12". A tilted paper sticker with an ink edge and a
// hard ink shadow, like the tiles. Tapping it explains the numbers, with a
// way on to the crowned songs (yours: who crowned you).

const INK = "#0d2a3f";
const PAPER = "#fffdf6";

export function CrownCount({
  n,
  rank,
  streak = 0,
  best = 0,
  mine,
  first,
  onOpen,
}: {
  n: number;
  rank?: number;
  streak?: number;
  best?: number;
  mine: boolean;
  first: string;
  onOpen?: () => void;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const toggle = () => {
    if (at) return setAt(null);
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(280, window.innerWidth - 24);
    setAt({ left: Math.max(12, Math.min(window.innerWidth - 12 - w, r.left + r.width / 2 - w / 2)), top: r.bottom + 12 });
  };
  // all three numbers: a little smaller, so the name keeps room beside it
  const three = rank != null && n > 0 && streak > 0;
  const bar = <span aria-hidden className="mx-[3px] h-[20px] w-[2.2px] flex-none rounded-full" style={{ background: INK, opacity: 0.85 }} />;
  const num = (v: number | string, small?: string) => (
    <span className="display font-bold leading-none" style={{ color: INK, fontSize: three ? 20 : 23 }}>
      {small && <span style={{ fontSize: three ? 14 : 16 }}>{small}</span>}
      {v}
    </span>
  );
  const parts = [
    rank != null && <span key="r">{num(rank, "#")}</span>,
    n > 0 && (
      <span key="c" className="flex items-center gap-1.5">
        <GoldCrown width={three ? 24 : 28} />
        {num(n)}
      </span>
    ),
    streak > 0 && (
      <span key="s" className="flex items-center gap-1">
        <StreakFlame size={three ? 15 : 17} />
        {num(streak)}
      </span>
    ),
  ].filter(Boolean);
  const your = mine ? "your" : `${first}'s`;
  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={toggle}
        aria-expanded={!!at}
        aria-label={`${rank ? `Number ${rank} all time, ` : ""}${n} ${n === 1 ? "crown" : "crowns"} won${streak ? `, ${streak}-day streak` : ""}. What these mean`}
        className="pointer-events-auto my-[7px] ml-3 mr-1 flex flex-none rotate-[7deg] items-center gap-1.5 rounded-[14px] pb-[4px] pl-[8px] pr-[12px] pt-[5px]"
        style={{ background: PAPER, border: `2.6px solid ${INK}`, boxShadow: `3px 3.5px 0 ${INK}` }}
      >
        {parts.map((p, i) => (
          <span key={i} className={`flex items-center ${three ? "gap-1" : "gap-1.5"}`}>
            {i > 0 && bar}
            {p}
          </span>
        ))}
      </button>
      {at && (
        <div className="pointer-events-auto fixed inset-0 z-[700]" onClick={() => setAt(null)}>
          <div
            role="dialog"
            aria-label="What the numbers mean"
            onClick={(e) => e.stopPropagation()}
            className="absolute flex flex-col gap-2.5 rounded-[18px] p-3.5 text-[13px] leading-snug"
            style={{ left: at.left, top: at.top, width: Math.min(280, window.innerWidth - 24), background: PAPER, border: `2.6px solid ${INK}`, boxShadow: `3px 3.5px 0 ${INK}`, color: INK }}
          >
            {rank != null && (
              <Line icon={<span className="display w-7 text-center text-[19px] font-bold">#{rank}</span>}>
                {mine ? "Your" : `${first}'s`} place on the All time Leaderboard of your globe
              </Line>
            )}
            {n > 0 && (
              <Line icon={<GoldCrown width={26} />}>
                <b>{n}</b> {n === 1 ? "crown" : "crowns"}: times friends crowned {your} song their TopTrack of the day
              </Line>
            )}
            {streak > 0 && (
              <Line icon={<StreakFlame size={20} />}>
                <b>{streak}</b>-day streak: days in a row {mine ? "you've" : `${first} has`} posted a song. Best ever {best}.
              </Line>
            )}
            {onOpen && n > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAt(null);
                  onOpen();
                }}
                className="mt-0.5 h-9 rounded-full text-[13px] font-semibold text-white"
                style={{ background: INK }}
              >
                {mine ? "See who crowned you" : `See ${first}'s crowned songs`}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Line({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex w-7 flex-none justify-center">{icon}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  );
}

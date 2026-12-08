"use client";

import { GoldCrown } from "./Ranks";

const INK = "#0d2a3f";

// How many crowns someone has won, all time, beside their name on a globe:
// a paper tag slapped on at a tilt, inked edge and a hard ink shadow like the
// song cards, the gold crown and the number on it. Only finished days count
// (core_picks), so it never gives away today's picks. Tapping it opens the
// crowned songs. The margins hold the room its tilted corners swing into, so
// it never lies over the name or the line under it.
export function CrownCount({ n, onOpen }: { n: number; onOpen?: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${n} ${n === 1 ? "crown" : "crowns"} won. Show crowned songs`}
      className="pointer-events-auto my-[7px] ml-3 mr-1 flex flex-none rotate-[7deg] items-center gap-1.5 rounded-[14px] pb-[4px] pl-[8px] pr-[12px] pt-[5px]"
      style={{ background: "#fffdf6", border: `2.6px solid ${INK}`, boxShadow: `3px 3.5px 0 ${INK}` }}
    >
      <GoldCrown width={28} />
      <span className="display text-[23px] font-bold leading-none" style={{ color: INK }}>
        {n}
      </span>
    </button>
  );
}

"use client";

import { useId } from "react";
import { SAVER_EVERY, SAVER_MAX, STREAK_BADGES, type StreakInfo } from "@/lib/day";

// Streaks, drawn in the app's ink: the flame, the flaming border the streak
// leader's tile wears on the Globe, the streak badges and the Streak card in
// Taste. How a streak counts (savers included) is streakInfo() in lib/day.ts.

const INK = "#0d2a3f";
const RED = "#ef5a3c";
const GOLD = "#ffc94a";
const PAPER = "#fffdf6";

const FLAME_OUT =
  "M5 11.2c2.2 0 3.8-1.5 3.8-3.6 0-2.4-2-3.6-2.4-6.1C5 2.6 4.4 4 4.6 5.3 3.8 4.9 3.4 4.1 3.3 3.3 1.9 4.5 1.2 6 1.2 7.6c0 2.1 1.6 3.6 3.8 3.6Z";
const FLAME_IN = "M5 10.3c1.1 0 1.9-.8 1.9-1.8 0-1.2-1-1.8-1.3-3-.8.7-1.2 1.4-1.2 2.1-.4-.2-.7-.6-.8-1C3.2 7.1 3.1 7.7 3.1 8.5c0 1 .8 1.8 1.9 1.8Z";

// The flame: red with a gold heart and an ink edge, like the gold crown.
export function StreakFlame({ size, shadow = true, dim = false }: { size: number; shadow?: boolean; dim?: boolean }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size * 1.22}
      viewBox="0.6 0.8 8.8 11"
      className={`block flex-none overflow-visible ${shadow ? "drop-shadow-[1.5px_2px_0_rgba(13,42,63,0.3)]" : ""}`}
    >
      <path d={FLAME_OUT} fill={dim ? PAPER : RED} stroke={INK} strokeWidth={0.75} strokeLinejoin="round" />
      {!dim && <path d={FLAME_IN} fill={GOLD} stroke={INK} strokeWidth={0.5} strokeLinejoin="round" />}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// The streak leader's mark (Derek, 2026-12-15): a gold enamel pin shaped like
// a flame, sitting on the tile's bottom-left corner, with a red face and a
// small gold copy of the flame inside that sways like a flame (Derek); a shine
// sweeps across the pin. It's SMIL, so it plays in Safari and keeps moving with Reduce
// Motion on (Derek wants it moving).

const GOLD_DEEP = "#f0a92a";
const PIN_RED = "#c8442c";

// the pin's outline, in a 100 x 124 box
const PIN =
  "M50 0C60 20 78 26 80 46C84 38 84 30 82 24C96 40 100 60 96 82C91 108 72 124 50 124C28 124 9 108 4 82C1 64 8 48 20 38C20 46 23 52 28 56C27 34 36 16 50 0Z";

const LOOP = 2.4;
// the sway: the flame leans from its base, tips moving most, and stretches a little
const SWAY = "-9;7;-4;9;-9";
const SWAY_TIMES = "0;.3;.5;.75;1";
const STRETCH = "1 1;1 1.06;1 .97;1 1.05;1 1";
const EASE4 = Array(4).fill(".45 0 .55 1").join(";");

// whoever's on the longest streak, if it's this many days or more, wears the
// flame pin (all of them on a tie): on their tile and in Leaderboard > Streaks
export const STREAK_LEAD_MIN = 3;
const f2 = (n: number) => n.toFixed(2);

// the flame pin itself, `size` wide
export function FlamePin({ size }: { size: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <svg
      viewBox="-6 -6 112 136"
      width={size}
      height={size * (136 / 112)}
      className="block overflow-visible"
      style={{ filter: `drop-shadow(${f2(size * 0.05)}px ${f2(size * 0.062)}px 0 rgba(13,42,63,0.35))` }}
    >
      <defs>
        <clipPath id={`${id}o`}>
          <path d={PIN} />
        </clipPath>
        <clipPath id={`${id}i`}>
          <path d={PIN} transform="translate(50 64) scale(.82) translate(-50 -64)" />
        </clipPath>
      </defs>
      <path d={PIN} fill={GOLD_DEEP} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      <path d={PIN} transform="translate(50 64) scale(.82) translate(-50 -64)" fill={PIN_RED} stroke={INK} strokeWidth={4.5} strokeLinejoin="round" />
      {/* the inner flame: a small gold copy of the pin, swaying from its base */}
      <g clipPath={`url(#${id}i)`}>
        <g transform="translate(50 108)">
          <g>
            <animateTransform attributeName="transform" type="skewX" dur={`${LOOP}s`} repeatCount="indefinite" values={SWAY} keyTimes={SWAY_TIMES} calcMode="spline" keySplines={EASE4} />
            <g>
              <animateTransform attributeName="transform" type="scale" dur={`${LOOP * 0.75}s`} repeatCount="indefinite" values={STRETCH} keyTimes={SWAY_TIMES} calcMode="spline" keySplines={EASE4} />
              <path d={PIN} transform="scale(.5) translate(-50 -124)" fill={GOLD} stroke={INK} strokeWidth={8} strokeLinejoin="round" />
            </g>
          </g>
        </g>
      </g>
      <g clipPath={`url(#${id}o)`}>
        <path d="M0 -10L16 -10L-34 140L-50 140Z" fill="#fff" opacity={0.5}>
          <animateTransform attributeName="transform" type="translate" dur={`${LOOP}s`} repeatCount="indefinite" values="-60 0;170 0;170 0" keyTimes="0;.45;1" />
        </path>
      </g>
    </svg>
  );
}

// the pin on a Globe tile: on its bottom-left corner, a little proud of the tile
export function StreakEmblem({ W }: { W: number }) {
  return (
    <div
      aria-hidden
      className="backface-hidden pointer-events-none absolute"
      style={{ left: -W * 0.14, bottom: -W * 0.08, transform: "translateZ(5px) rotate(-8deg)" }}
    >
      <FlamePin size={W * 0.42} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// The All time #1's crown: the logo's gold crown, as on top of their tile and
// over their picture on the Leaderboard. 5:4.

const CROWN_PATH = "M4.6 18.6 3.4 8.3l5 4.1L12 5.6l3.6 6.8 5-4.1-1.2 10.3Z";

export function LeaderCrown({ width, className = "", style }: { width: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg aria-hidden width={width} height={width * 0.76} viewBox="2 3.4 20 16" className={`overflow-visible ${className}`} style={style}>
      <path d={CROWN_PATH} fill={GOLD} stroke={INK} strokeWidth={1} strokeLinejoin="round" />
      <path d="M6.4 9.6 7 15M12 8.2v6.6M17.6 9.6 17 15" stroke="#fff3c4" strokeWidth={0.7} strokeLinecap="round" />
      <path d="M5.2 16h13.6" stroke={INK} strokeWidth={0.85} strokeLinecap="round" />
      {[3.4, 12, 20.6].map((x, j) => (
        <circle key={x} cx={x} cy={j === 1 ? 4.4 : 7.2} r={1.25} fill="#ff5e57" stroke={INK} strokeWidth={0.8} />
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// A streak badge: a paper stamp with the flame and its number, earned once
// someone's best streak reaches it.

const BADGE_FILL: Record<number, string> = { 7: "#ffe1d6", 30: "#fff1c4", 100: "#d6e8ff", 365: GOLD };
export const BADGE_NAME: Record<number, string> = { 7: "a week", 30: "a month", 100: "100 days", 365: "a year" };

export function StreakBadge({ n, got, size = 48 }: { n: number; got: boolean; size?: number }) {
  return (
    <div className="flex flex-col items-center gap-1" style={{ opacity: got ? 1 : 0.5 }}>
      <div
        className="relative flex items-center justify-center rounded-full"
        style={{
          width: size,
          height: size,
          background: got ? BADGE_FILL[n] : PAPER,
          border: `2.4px ${got ? "solid" : "dashed"} ${INK}`,
          boxShadow: got ? `2.5px 3px 0 ${INK}` : undefined,
          transform: got ? "rotate(-6deg)" : undefined,
        }}
      >
        {got ? (
          <StreakFlame size={size * 0.4} />
        ) : (
          <span className="display font-bold" style={{ fontSize: size * 0.36, color: INK }}>
            ?
          </span>
        )}
        <span
          className="display absolute rounded-[9px] px-[5px] text-[13px] font-bold leading-[17px]"
          style={{ bottom: -7, right: -9, background: PAPER, border: `2px solid ${INK}`, color: INK }}
        >
          {n}
        </span>
      </div>
      <span className="pt-0.5 text-[10.5px] font-semibold" style={{ color: INK }}>
        {BADGE_NAME[n]}
      </span>
    </div>
  );
}

// a saver: a little shield with the flame on it (dashed when it's a free slot)
function Saver({ on }: { on: boolean }) {
  return (
    <svg aria-hidden width={22} height={25} viewBox="0 0 20 23" className="block overflow-visible">
      <path
        d="M10 1.5 18 4.5v6.3c0 5-3.4 8.7-8 10.7-4.6-2-8-5.7-8-10.7V4.5Z"
        fill={on ? "#b9e4c9" : PAPER}
        stroke={INK}
        strokeWidth={1.7}
        strokeLinejoin="round"
        strokeDasharray={on ? undefined : "2.5 2"}
      />
      {on && (
        <g transform="translate(5.6 5) scale(.95)">
          <path d={FLAME_OUT} fill={RED} stroke={INK} strokeWidth={1} strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// The Streak card in Taste: the streak now, the way to the next badge, the
// four badges and the savers.

export function StreakCard({ info, mine, first }: { info: StreakInfo | null; mine: boolean; first: string }) {
  const s = info ?? { days: 0, best: 0, savers: 0 };
  const next = STREAK_BADGES.find((n) => n > s.days);
  const prev = [...STREAK_BADGES].reverse().find((n) => n <= s.days) ?? 0;
  const toGo = next ? next - s.days : 0;
  const share = next ? (s.days - prev) / (next - prev) : 1;
  const who = mine ? "you" : first || "they";
  return (
    <section
      aria-label="Streak"
      className="rounded-[22px] px-4 pb-4 pt-3.5"
      style={{ background: PAPER, border: `2.6px solid ${INK}`, boxShadow: `3px 3.5px 0 ${INK}`, color: INK }}
    >
      <div className="flex items-center justify-between">
        <h3 className="display text-[19px]">Streak</h3>
        <span className="text-[11px] text-muted">best ever {info ? s.best : "–"}</span>
      </div>
      <div className="mt-2 flex items-center gap-2.5">
        <StreakFlame size={30} dim={!s.days} />
        <div>
          <div className="display text-[30px] leading-none">
            {info ? s.days : "–"} {s.days === 1 ? "day" : "days"}
          </div>
          <div className="mt-1 text-[12px] text-muted">
            {!info
              ? "Counting…"
              : !s.days
                ? mine
                  ? "Post today to start a streak"
                  : `${first || "They"} isn't on a streak right now`
                : next
                  ? `${toGo} more to ${mine ? "your" : "the"} ${BADGE_NAME[next]} badge`
                  : "Every badge earned"}
          </div>
        </div>
      </div>
      <div className="mb-4 mt-3 h-2 overflow-hidden rounded-full" style={{ border: `2px solid ${INK}` }}>
        <div className="h-full" style={{ width: `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`, background: RED }} />
      </div>
      <div className="flex justify-between px-1">
        {STREAK_BADGES.map((n) => (
          <StreakBadge key={n} n={n} got={s.best >= n} />
        ))}
      </div>
      <div className="mt-4 flex items-center gap-2.5 border-t border-dashed pt-3" style={{ borderColor: "rgba(13,42,63,0.25)" }}>
        <div className="flex flex-none gap-1">
          {Array.from({ length: SAVER_MAX }, (_, i) => (
            <Saver key={i} on={i < s.savers} />
          ))}
        </div>
        <p className="text-[12.5px] leading-snug">
          <b>
            {s.savers} streak saver{s.savers === 1 ? "" : "s"}.
          </b>{" "}
          {mine
            ? `Miss a day and a saver keeps your streak alive. You earn one every ${SAVER_EVERY} days in a row, and hold up to ${SAVER_MAX}.`
            : `If ${who} miss${mine ? "" : "es"} a day, a saver keeps the streak alive.`}
        </p>
      </div>
    </section>
  );
}

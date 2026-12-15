"use client";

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
// The streak leader's mark: a golden flame in the bottom-left corner of the
// tile (Derek, 2026-12-15), drawn like the logo's gold crown: gold body,
// pale gold heart, ink edge. Its two tips lick about like a real flame
// (SMIL morph); the heart breathes a little (data-motion keeps it with Reduce Motion on).

const GOLD_DEEP = "#f0a92a";
const GOLD_PALE = "#fff3c4";

// The flame's outline with its two tips moved: big tip (bx, by), small tip
// (sx, sy), the notch between them nudged by nx. Same commands every time, so
// the outlines can be morphed into each other.
const f2 = (n: number) => +n.toFixed(2);
function flameD(bx: number, by: number, sx: number, sy: number, nx: number) {
  const dbx = bx - 6.4, dby = by - 1.5, dsx = sx - 3.3, dsy = sy - 3.3;
  return `M5 11.2C7.2 11.2 8.8 9.7 8.8 7.6C8.8 5.2 ${f2(6.8 + dbx * 0.5)} ${f2(4 + dby * 0.4)} ${f2(bx)} ${f2(by)}C${f2(5 + dbx * 0.6)} ${f2(2.6 + dby * 0.6)} ${f2(4.4 + nx * 0.5)} 4 ${f2(4.6 + nx)} 5.3C${f2(3.8 + nx * 0.5)} 4.9 ${f2(3.4 + dsx * 0.5)} ${f2(4.1 + dsy * 0.5)} ${f2(sx)} ${f2(sy)}C${f2(1.9 + dsx * 0.4)} ${f2(4.5 + dsy * 0.4)} 1.2 6 1.2 7.6C1.2 9.7 2.8 11.2 5 11.2Z`;
}
// the tips licking about (Derek: "the top move around like a flame would")
const LICK: [number, number, number, number, number][] = [
  [6.4, 1.5, 3.3, 3.3, 0],
  [5.8, 1.15, 3.05, 3.55, -0.1],
  [6.95, 1.75, 3.65, 3.0, 0.1],
  [6.15, 0.95, 2.95, 3.7, -0.05],
  [6.85, 1.35, 3.55, 3.15, 0.08],
  [6.4, 1.5, 3.3, 3.3, 0],
];
const LICK_D = LICK.map((k) => flameD(...k)).join(";");
const EASE = ".45 0 .55 1";

export function StreakEmblem({ W }: { W: number }) {
  return (
    <div
      aria-hidden
      className="backface-hidden pointer-events-none absolute"
      style={{ width: W * 0.34, height: W * 0.42, left: -W * 0.1, bottom: -W * 0.04, transform: "translateZ(5px) rotate(-8deg)" }}
    >
      <span className="block h-full w-full" style={{ filter: `drop-shadow(${W * 0.02}px ${W * 0.026}px 0 rgba(13,42,63,0.35))` }}>
        <svg viewBox="0.6 0.8 8.8 11" width="100%" height="100%" className="block overflow-visible">
          <path d={FLAME_OUT} fill={GOLD} stroke={INK} strokeWidth={0.7} strokeLinejoin="round">
            {/* SMIL, so it plays in Safari and isn't stopped by Reduce Motion (Derek wants it moving) */}
            <animate
              attributeName="d"
              dur="1.5s"
              repeatCount="indefinite"
              values={LICK_D}
              keyTimes="0;.2;.4;.6;.8;1"
              calcMode="spline"
              keySplines={Array(5).fill(EASE).join(";")}
            />
          </path>
          <path
            d="M5 11.2c2.2 0 3.8-1.5 3.8-3.6 0-1.3-.6-2.3-1.2-3.3.2 1.6-.6 2.9-2 3.6.5-1.4.1-2.8-.8-3.8-.3 1.5-1.2 2.4-2.1 3.2-.3-.4-.5-.9-.6-1.4C1.5 6.6 1.2 7.1 1.2 7.6c0 2.1 1.6 3.6 3.8 3.6Z"
            fill={GOLD_DEEP}
            opacity={0.55}
          />
          <path data-motion="" className="streak-heart" d={FLAME_IN} fill={GOLD_PALE} stroke={INK} strokeWidth={0.45} strokeLinejoin="round" />
        </svg>
      </span>
    </div>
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

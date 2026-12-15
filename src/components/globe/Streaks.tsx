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
// The flaming border: the streak leader's tile on the Globe. One flame
// outline all the way round (tall on top, low along the bottom, leaning up),
// gold inside red, drawn behind the tile so only the flames show past its edge.

type Pt = [number, number];

// a point on a rounded square (side 1, corner r) and its outward normal, t in [0, 1)
function onRoundSquare(t: number, r: number): { p: Pt; n: Pt } {
  const s = 1 - 2 * r,
    arc = (Math.PI / 2) * r,
    per = 4 * s + 4 * arc;
  let d = (((t % 1) + 1) % 1) * per;
  // top edge, left to right, then clockwise
  const sides: [Pt, Pt, Pt][] = [
    [[r, 0], [1, 0], [0, -1]],
    [[1, r], [0, 1], [1, 0]],
    [[1 - r, 1], [-1, 0], [0, 1]],
    [[0, 1 - r], [0, -1], [-1, 0]],
  ];
  const corners: Pt[] = [
    [1 - r, r],
    [1 - r, 1 - r],
    [r, 1 - r],
    [r, r],
  ];
  for (let i = 0; i < 4; i++) {
    const [[x, y], [dx, dy], n] = sides[i];
    if (d <= s) return { p: [x + dx * d, y + dy * d], n };
    d -= s;
    if (d <= arc) {
      const a0 = -Math.PI / 2 + (i * Math.PI) / 2,
        a = a0 + d / r;
      const [cx, cy] = corners[i];
      return { p: [cx + Math.cos(a) * r, cy + Math.sin(a) * r], n: [Math.cos(a), Math.sin(a)] };
    }
    d -= arc;
  }
  return { p: [r, 0], n: [0, -1] };
}

// a closed curve through the points (Catmull-Rom as cubic Béziers)
function smooth(pts: Pt[], k = 1): string {
  const n = pts.length;
  const f = (v: number) => (v * k).toFixed(2);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n],
      p1 = pts[i],
      p2 = pts[(i + 1) % n],
      p3 = pts[(i + 2) % n];
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + "Z";
}

function flameOutline(scale: number, tongues: number, seed: number): string {
  const pts: Pt[] = [];
  const rnd = (i: number) => {
    const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < tongues; i++) {
    const t = i / tongues;
    const v = onRoundSquare(t, 0.26);
    pts.push([v.p[0] + v.n[0] * 0.03 * scale, v.p[1] + v.n[1] * 0.03 * scale]); // a dip between flames
    const tip = onRoundSquare(t + 0.5 / tongues, 0.26);
    // tall on top, low along the bottom, every flame leaning up
    const up = (1 - tip.n[1]) / 2;
    const len = (0.07 + 0.3 * up * up + 0.07 * rnd(i)) * scale;
    const dx = tip.n[0] * 0.8,
      dy = tip.n[1] - 0.9;
    const m = Math.hypot(dx, dy) || 1;
    pts.push([tip.p[0] + tip.n[0] * 0.03 * scale + (dx / m) * len, tip.p[1] + tip.n[1] * 0.03 * scale + (dy / m) * len]);
  }
  return smooth(pts);
}

// the tile itself, cut out of the flames so they only ring it
const HOLE = (() => {
  const i = 0.04,
    r = 0.24,
    a = i,
    b = 1 - i;
  return `M${a + r} ${a}H${b - r}A${r} ${r} 0 0 1 ${b} ${a + r}V${b - r}A${r} ${r} 0 0 1 ${b - r} ${b}H${a + r}A${r} ${r} 0 0 1 ${a} ${b - r}V${a + r}A${r} ${r} 0 0 1 ${a + r} ${a}Z`;
})();
const RING_OUT = flameOutline(1, 14, 3) + HOLE;
const RING_IN = flameOutline(0.42, 14, 3) + HOLE;

export function FlameRing({ W }: { W: number }) {
  const pad = 0.4;
  return (
    <div
      aria-hidden
      className="backface-hidden pointer-events-none absolute"
      style={{ left: -W * pad, top: -W * pad, width: W * (1 + 2 * pad), height: W * (1 + 2 * pad), transform: `translateZ(${(-W * 0.04).toFixed(1)}px)` }}
    >
      <svg width="100%" height="100%" viewBox={`${-pad} ${-pad} ${1 + 2 * pad} ${1 + 2 * pad}`} className="block overflow-visible">
        <path d={RING_OUT} fill={RED} fillRule="evenodd" stroke={INK} strokeWidth={0.024} strokeLinejoin="round" />
        <path d={RING_IN} fill={GOLD} fillRule="evenodd" stroke={INK} strokeWidth={0.014} strokeLinejoin="round" />
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Other looks for the streak leader's mark, to choose from (?flame=ring,
// stamp, campfire, sparks or tail on /demo). Not shipped yet.

export type FlameLook = "ring" | "stamp" | "campfire" | "sparks" | "tail" | "gold1" | "gold2" | "gold3" | "gold4"; // campfire: the tile on fire; gold*: golden flame emblems, bottom left

// the tile on fire: flames rising from behind it, over the top edge and up
// the sides (the bottom stays clean)
function burnOutline(scale: number): string {
  const pts: Pt[] = [];
  const n = 16;
  // from the lower left corner, up, across the top, down to the lower right
  for (let i = 0; i <= n; i++) {
    const t = 0.625 + (0.75 * i) / n; // round-square param: left side bottom .. right side bottom
    const v = onRoundSquare(t, 0.26);
    pts.push([v.p[0] + v.n[0] * 0.02, v.p[1] + v.n[1] * 0.02]);
    if (i < n) {
      const tip = onRoundSquare(t + 0.375 / n, 0.26);
      const up = (1 - tip.n[1]) / 2; // 1 on top, 0.5 on the sides
      const len = (0.06 + 0.34 * up * up * up + 0.06 * Math.abs(Math.sin(i * 2.3))) * scale;
      pts.push([tip.p[0] + tip.n[0] * 0.02 + tip.n[0] * len * 0.35, tip.p[1] - len]);
    }
  }
  pts.push([0.9, 0.7], [0.5, 0.6], [0.1, 0.7]);
  return smooth(pts);
}
const BURN_OUT = burnOutline(1);
const BURN_IN = burnOutline(0.3);

const SPARKS: [number, number, number, number][] = [
  // x, y (tile units), size, delay
  [0.98, 0.04, 0.2, 0],
  [1.14, -0.2, 0.15, 0.6],
  [0.82, -0.3, 0.13, 1.1],
  [1.2, 0.18, 0.12, 1.7],
  [1.04, -0.44, 0.1, 0.3],
];

// The golden flame, drawn like the logo's gold crown: gold body, pale gold
// heart, ink edge.
const GOLD_DEEP = "#f0a92a";
const GOLD_PALE = "#fff3c4";
function GoldFlame({ size, coral = false }: { size: number; coral?: boolean }) {
  return (
    <svg aria-hidden width={size} height={size * 1.22} viewBox="0.6 0.8 8.8 11" className="block overflow-visible">
      <path d={FLAME_OUT} fill={GOLD} stroke={INK} strokeWidth={0.7} strokeLinejoin="round" />
      <path d="M5 11.2c2.2 0 3.8-1.5 3.8-3.6 0-1.3-.6-2.3-1.2-3.3.2 1.6-.6 2.9-2 3.6.5-1.4.1-2.8-.8-3.8-.3 1.5-1.2 2.4-2.1 3.2-.3-.4-.5-.9-.6-1.4C1.5 6.6 1.2 7.1 1.2 7.6c0 2.1 1.6 3.6 3.8 3.6Z" fill={GOLD_DEEP} opacity={0.55} />
      <path d={FLAME_IN} fill={coral ? "#ff5e57" : GOLD_PALE} stroke={INK} strokeWidth={0.45} strokeLinejoin="round" />
      <path d="M3.4 6.6c.2-.9.6-1.6 1.1-2.2" stroke="#fffdf6" strokeWidth={0.45} strokeLinecap="round" fill="none" />
    </svg>
  );
}

function Emblem({ W, look }: { W: number; look: "gold1" | "gold2" | "gold3" | "gold4" }) {
  const box = (size: number, child: React.ReactNode, style: React.CSSProperties = {}) => (
    <div
      aria-hidden
      className="backface-hidden pointer-events-none absolute flex items-center justify-center"
      style={{ width: W * size, height: W * size, left: -W * 0.1, bottom: -W * 0.1, transform: "translateZ(5px) rotate(-8deg)", ...style }}
    >
      {child}
    </div>
  );
  const edge = Math.max(1.5, W * 0.024);
  // 1: the golden flame alone, standing on the corner like the crown on top
  if (look === "gold1")
    return box(0.44, <span style={{ filter: `drop-shadow(${W * 0.02}px ${W * 0.026}px 0 rgba(13,42,63,0.35))` }}><GoldFlame size={W * 0.34} /></span>, { left: -W * 0.12, bottom: -W * 0.06 });
  // 2: on a round navy medallion with a gold rim
  if (look === "gold2")
    return box(
      0.46,
      <GoldFlame size={W * 0.24} />,
      { borderRadius: "50%", background: INK, border: `${edge}px solid ${GOLD}`, boxShadow: `0 0 0 ${edge * 0.8}px ${INK}, ${W * 0.02}px ${W * 0.026}px 0 ${edge * 0.8}px rgba(13,42,63,0.35)` },
    );
  // 3: on a gold coin with an ink ring, flame in navy-edged gold, coral heart
  if (look === "gold3")
    return box(
      0.46,
      <GoldFlame size={W * 0.23} coral />,
      { borderRadius: "50%", background: `radial-gradient(circle at 35% 30%, ${GOLD_PALE}, ${GOLD} 55%, ${GOLD_DEEP})`, border: `${edge}px solid ${INK}`, boxShadow: `${W * 0.02}px ${W * 0.026}px 0 ${INK}` },
    );
  // 4: a little shield, gold on paper, like a medal
  return box(
    0.46,
    <svg viewBox="0 0 20 23" width="100%" height="100%" className="block overflow-visible">
      <path d="M10 1.5 18 4.5v6.3c0 5-3.4 8.7-8 10.7-4.6-2-8-5.7-8-10.7V4.5Z" fill="#fffdf6" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
      <path d="M10 3.4 16.2 5.7v5.1c0 3.9-2.6 6.9-6.2 8.6-3.6-1.7-6.2-4.7-6.2-8.6V5.7Z" fill="none" stroke={GOLD} strokeWidth={1.1} />
      <g transform="translate(5.3 4.6) scale(1.02)">
        <path d={FLAME_OUT} fill={GOLD} stroke={INK} strokeWidth={0.75} strokeLinejoin="round" />
        <path d={FLAME_IN} fill={GOLD_PALE} stroke={INK} strokeWidth={0.5} strokeLinejoin="round" />
      </g>
    </svg>,
    { filter: `drop-shadow(${W * 0.02}px ${W * 0.026}px 0 ${INK})` },
  );
}

export function StreakMark({ W, look }: { W: number; look: FlameLook }) {
  if (look === "gold1" || look === "gold2" || look === "gold3" || look === "gold4") return <Emblem W={W} look={look} />;
  if (look === "ring") return <FlameRing W={W} />;
  if (look === "stamp")
    return (
      <div
        aria-hidden
        className="backface-hidden pointer-events-none absolute flex items-center justify-center rounded-full"
        style={{
          width: W * 0.56,
          height: W * 0.56,
          right: -W * 0.16,
          bottom: -W * 0.16,
          background: "#ffe1d6",
          border: `${Math.max(1.5, W * 0.022)}px solid ${INK}`,
          boxShadow: `${W * 0.02}px ${W * 0.025}px 0 ${INK}`,
          transform: "translateZ(5px) rotate(-10deg)",
        }}
      >
        <StreakFlame size={W * 0.26} shadow={false} />
      </div>
    );
  if (look === "campfire") {
    const pad = 0.4;
    return (
      <div
        aria-hidden
        className="backface-hidden pointer-events-none absolute"
        style={{ left: -W * pad, top: -W * pad, width: W * (1 + 2 * pad), height: W * (1 + 2 * pad), transform: `translateZ(${(-W * 0.04).toFixed(1)}px)` }}
      >
        <svg width="100%" height="100%" viewBox={`${-pad} ${-pad} ${1 + 2 * pad} ${1 + 2 * pad}`} className="block overflow-visible">
          <path d={BURN_OUT} fill={RED} stroke={INK} strokeWidth={0.024} strokeLinejoin="round" />
          <path d={BURN_IN} fill={GOLD} stroke={INK} strokeWidth={0.016} strokeLinejoin="round" />
        </svg>
      </div>
    );
  }
  if (look === "sparks")
    return (
      <div aria-hidden className="backface-hidden pointer-events-none absolute inset-0" style={{ transform: "translateZ(4px)" }}>
        {SPARKS.map(([x, y, sz, d], i) => (
          <span
            key={i}
            className="streak-spark absolute block"
            style={{ left: W * x, top: W * y, width: W * sz, height: W * sz * 1.3, animationDelay: `${d}s` }}
          >
            <svg viewBox="0 0 10 13" width="100%" height="100%" className="block overflow-visible">
              <path d="M5 0.8C6 4 9 6 9 8.6 9 11 7.2 12.4 5 12.4S1 11 1 8.6C1 6 4 4 5 0.8Z" fill={i % 2 ? GOLD : RED} stroke={INK} strokeWidth={1.1} strokeLinejoin="round" />
            </svg>
          </span>
        ))}
        <span className="absolute block" style={{ right: -W * 0.2, top: W * 0.38, transform: "rotate(8deg)" }}>
          <StreakFlame size={W * 0.3} />
        </span>
      </div>
    );
  // tail: a flame streaming off the tile's left side, like it's moving fast
  return (
    <div
      aria-hidden
      className="backface-hidden pointer-events-none absolute"
      style={{ left: -W * 0.7, top: W * 0.05, width: W * 0.85, height: W * 0.9, transform: `translateZ(${(-W * 0.04).toFixed(1)}px)` }}
    >
      <svg viewBox="0 0 85 90" width="100%" height="100%" className="block overflow-visible">
        <path d="M84 6C60 2 40 10 26 4 30 14 18 18 2 16 14 26 10 34 20 40 6 46 4 56 0 62 16 62 22 70 34 72 30 80 40 86 84 84Z" fill={RED} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
        <path d="M84 20C66 18 54 24 44 20 46 28 36 32 26 32 34 40 30 46 38 50 28 54 30 62 26 66 38 64 44 70 52 70 52 76 60 78 84 74Z" fill={GOLD} stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />
      </svg>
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

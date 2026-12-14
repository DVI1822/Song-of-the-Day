"use client";

// Marks on a Globe tile for whoever leads your Leaderboard: the month's #1
// keeps the gold glow, rim and gold crown and gets a label saying so
// ("#1 · December"); the All time #1 wears a different crown. One person can
// hold both: then the All time crown sits on top and one label says both.
// Three looks to choose from (?mark=a|b|c while choosing).

const INK = "#0d2a3f";
const CORAL = "#ff5e57";
const GOLD = "#ffc94a";
const PAPER = "#fffdf6";
const FONT = "var(--font-londrina), 'Londrina Solid', sans-serif";

export type MarkLook = "a" | "b" | "c";
export const MARK: MarkLook = "a";

const monthName = (short = false) => new Date().toLocaleString("en-US", { month: short ? "short" : "long" });

// the words on the label
export function leaderText(month: boolean, all: boolean, short = false) {
  if (month && all) return `#1 · ${monthName(true)} + all time`;
  if (month) return `#1 · ${monthName(short)}`;
  return "#1 · all time";
}

// ---------------------------------------------------------------------------
// The All time crowns, one per look, drawn in a 24 × 20 box.
// ---------------------------------------------------------------------------

// A: a royal crown, closed with two arches over a red velvet cap, a tiny
// TopTrack Globe on top
function RoyalCrown({ width }: { width: number }) {
  return (
    <svg width={width} height={(width * 22) / 24} viewBox="0 0 24 22" className="block overflow-visible">
      <path d="M4.2 19.4 3.6 11.2C3.4 7 7.4 5.2 12 5.2s8.6 1.8 8.4 6l-.6 8.2Z" fill={CORAL} stroke={INK} strokeWidth={0.9} strokeLinejoin="round" />
      <path d="M4 12.4C4.6 7.8 8 6 12 6c4 0 7.4 1.8 8 6.4" fill="none" stroke={GOLD} strokeWidth={1.9} />
      <path d="M12 6v12.8M8 7.2c-.8 3.4-.8 7.4-.6 11.6M16 7.2c.8 3.4.8 7.4.6 11.6" fill="none" stroke={GOLD} strokeWidth={1.7} strokeLinecap="round" />
      <path d="M12 6v12.8M8 7.2c-.8 3.4-.8 7.4-.6 11.6M16 7.2c.8 3.4.8 7.4.6 11.6" fill="none" stroke={INK} strokeWidth={0.5} strokeLinecap="round" opacity={0.6} />
      <path d="M3.4 16.4h17.2l-.4 3.6H3.8Z" fill={GOLD} stroke={INK} strokeWidth={0.9} strokeLinejoin="round" />
      {[6.2, 12, 17.8].map((x) => (
        <circle key={x} cx={x} cy={18.2} r={0.9} fill={x === 12 ? CORAL : "#7fd3c6"} stroke={INK} strokeWidth={0.55} />
      ))}
      {/* the little Globe on top */}
      <circle cx={12} cy={3.1} r={2.4} fill="#4f8fd6" stroke={INK} strokeWidth={0.8} />
      <path d="M9.7 3.1h4.6M12 0.7c-1.3 1.4-1.3 3.4 0 4.8M12 0.7c1.3 1.4 1.3 3.4 0 4.8" fill="none" stroke={PAPER} strokeWidth={0.5} />
    </svg>
  );
}

// B: a night crown, tall and navy with gold edges and gold stars
function NightCrown({ width }: { width: number }) {
  return (
    <svg width={width} height={(width * 22) / 24} viewBox="0 0 24 22" className="block overflow-visible">
      <path d="M4 20.4 2.4 6.6l4.8 5L9.4 3.2 12 9.6l2.6-6.4 2.2 8.4 4.8-5L20 20.4Z" fill={INK} stroke={GOLD} strokeWidth={1.3} strokeLinejoin="round" />
      <path d="M4 20.4 2.4 6.6l4.8 5L9.4 3.2 12 9.6l2.6-6.4 2.2 8.4 4.8-5L20 20.4Z" fill="none" stroke={INK} strokeWidth={0.45} strokeLinejoin="round" />
      <path d="M3.6 17.2h16.8" stroke={GOLD} strokeWidth={1.1} />
      {[
        [12, 14, 2.1],
        [7.2, 15, 1.2],
        [16.8, 15, 1.2],
      ].map(([x, y, r]) => (
        <path key={x} d={star(x, y, r)} fill={GOLD} />
      ))}
      {[
        [2.4, 6.6],
        [9.4, 3.2],
        [14.6, 3.2],
        [21.6, 6.6],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={1.05} fill={GOLD} stroke={INK} strokeWidth={0.6} />
      ))}
    </svg>
  );
}
function star(cx: number, cy: number, r: number) {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    d += `${i ? "L" : "M"}${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`;
  }
  return d + "Z";
}

// C: a crown on a crown, the everyday gold crown with a smaller one stacked on top
const CROWN = "M4.6 18.6 3.4 8.3l5 4.1L12 5.6l3.6 6.8 5-4.1-1.2 10.3Z";
function GoldOne({ x, y, s, r }: { x: number; y: number; s: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s}) translate(-12 -12)`}>
      <path d={CROWN} fill={GOLD} stroke={INK} strokeWidth={1.1 / s} strokeLinejoin="round" />
      <path d="M6.4 9.6 7 15M12 8.2v6.6M17.6 9.6 17 15" stroke="#fff3c4" strokeWidth={0.7} strokeLinecap="round" />
      <path d="M5.2 16h13.6" stroke={INK} strokeWidth={0.9} strokeLinecap="round" />
      {[
        [3.4, 7.2],
        [12, 4.4],
        [20.6, 7.2],
      ].map(([cx, cy]) => (
        <circle key={cx} cx={cx} cy={cy} r={1.3} fill={CORAL} stroke={INK} strokeWidth={0.85 / s} />
      ))}
    </g>
  );
}
function StackCrown({ width }: { width: number }) {
  return (
    <svg width={width} height={(width * 22) / 24} viewBox="0 0 24 22" className="block overflow-visible">
      <GoldOne x={12} y={14} s={1} r={0} />
      <GoldOne x={13} y={3.2} s={0.62} r={10} />
    </svg>
  );
}

export function AllTimeCrown({ look, width }: { look: MarkLook; width: number }) {
  if (look === "b") return <NightCrown width={width} />;
  if (look === "c") return <StackCrown width={width} />;
  return <RoyalCrown width={width} />;
}

// ---------------------------------------------------------------------------
// The label, one per look. W is the tile's width.
// ---------------------------------------------------------------------------

export function LeaderLabel({ look, W, month, all }: { look: MarkLook; W: number; month: boolean; all: boolean }) {
  const fs = Math.max(10, W * 0.15);
  if (look === "b") {
    // a ribbon across the tile's bottom edge, its tails folded back
    const text = leaderText(month, all, true).toUpperCase();
    const bg = month ? CORAL : INK;
    return (
      <span
        aria-hidden
        className="backface-hidden pointer-events-none absolute flex items-center justify-center whitespace-nowrap"
        style={{ left: "50%", top: W * 0.78, transform: "translateX(-50%) translateZ(6px)" }}
      >
        <svg width={fs * 1.1} height={fs * 1.7} viewBox="0 0 10 16" className="-mr-[2px] mt-[6px] block" style={{ flex: "none" }}>
          <path d="M10 1H1l3 7-3 7h9Z" fill={bg} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" style={{ filter: "brightness(0.8)" }} />
        </svg>
        <span
          className="relative z-[1] rounded-[3px] px-[6px] pb-[2px] pt-[3px] leading-none text-white"
          style={{ fontFamily: FONT, fontSize: fs, letterSpacing: "0.04em", background: bg, border: `1.6px solid ${INK}`, boxShadow: `2px 2px 0 ${INK}` }}
        >
          {text}
        </span>
        <svg width={fs * 1.1} height={fs * 1.7} viewBox="0 0 10 16" className="-ml-[2px] mt-[6px] block" style={{ flex: "none" }}>
          <path d="M0 1h9L6 8l3 7H0Z" fill={bg} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" style={{ filter: "brightness(0.8)" }} />
        </svg>
      </span>
    );
  }
  if (look === "c") {
    // a rubber stamp at a tilt on the tile's lower right corner
    return (
      <span
        aria-hidden
        className="backface-hidden pointer-events-none absolute whitespace-nowrap rounded-[5px] leading-none"
        style={{
          right: -W * 0.22,
          bottom: -W * 0.08,
          transform: "translateZ(6px) rotate(-14deg)",
          fontFamily: FONT,
          fontSize: fs * 1.05,
          color: month ? CORAL : INK,
          background: PAPER,
          border: `2px solid ${month ? CORAL : INK}`,
          outline: `1.2px solid ${INK}`,
          outlineOffset: 1,
          padding: "3px 6px 2px",
          letterSpacing: "0.02em",
        }}
      >
        {leaderText(month, all, true)}
      </span>
    );
  }
  // A: a paper sticker hung under the tile, like the crowns sticker on profiles
  return (
    <span
      aria-hidden
      className="backface-hidden pointer-events-none absolute flex items-center gap-[3px] whitespace-nowrap rounded-[8px] leading-none"
      style={{
        left: "50%",
        top: W * 0.72,
        transform: "translateX(-50%) translateZ(6px) rotate(-5deg)",
        fontFamily: FONT,
        fontSize: fs,
        color: INK,
        background: PAPER,
        border: `2px solid ${INK}`,
        boxShadow: `2px 2.5px 0 ${INK}`,
        padding: "3px 7px 2px",
      }}
    >
      <span style={{ color: CORAL }}>#1</span>
      <span>{leaderText(month, all).slice(5)}</span>
    </span>
  );
}

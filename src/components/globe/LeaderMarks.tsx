"use client";

// The words on a leader's Globe tile. The month's #1 wears the gold border
// (glow and rim), the All time #1 wears the gold crown on top, and one person
// can wear both; this ribbon across the tile's bottom edge says which:
// "#1 · DEC", "#1 · ALL TIME" or "#1 · DEC + ALL TIME".

const INK = "#0d2a3f";
const CORAL = "#ff5e57";
const FONT = "var(--font-londrina), 'Londrina Solid', sans-serif";

export function leaderText(month: boolean, all: boolean) {
  const m = new Date().toLocaleString("en-US", { month: "short" });
  return (
    month && all
      ? `#1 · ${m} + all time`
      : month
        ? `#1 · ${m}`
        : "#1 · all time"
  ).toUpperCase();
}

export function LeaderLabel({
  W,
  month,
  all,
}: {
  W: number;
  month: boolean;
  all: boolean;
}) {
  const fs = Math.max(10, W * 0.15);
  // a ribbon across the tile's bottom edge, its tails folded back
  const text = leaderText(month, all);
  const bg = month ? CORAL : INK;
  return (
    <span
      aria-hidden
      className="backface-hidden pointer-events-none absolute flex items-center justify-center whitespace-nowrap"
      style={{
        left: "50%",
        top: W * 0.78,
        transform: "translateX(-50%) translateZ(6px)",
      }}
    >
      <svg
        width={fs * 1.1}
        height={fs * 1.7}
        viewBox="0 0 10 16"
        className="-mr-[2px] mt-[6px] block"
        style={{ flex: "none" }}
      >
        <path
          d="M10 1H1l3 7-3 7h9Z"
          fill={bg}
          stroke={INK}
          strokeWidth={1.2}
          strokeLinejoin="round"
          style={{ filter: "brightness(0.8)" }}
        />
      </svg>
      <span
        className="relative z-[1] rounded-[3px] px-[6px] pb-[2px] pt-[3px] leading-none text-white"
        style={{
          fontFamily: FONT,
          fontSize: fs,
          letterSpacing: "0.04em",
          background: bg,
          border: `1.6px solid ${INK}`,
          boxShadow: `2px 2px 0 ${INK}`,
        }}
      >
        {text}
      </span>
      <svg
        width={fs * 1.1}
        height={fs * 1.7}
        viewBox="0 0 10 16"
        className="-ml-[2px] mt-[6px] block"
        style={{ flex: "none" }}
      >
        <path
          d="M0 1h9L6 8l3 7H0Z"
          fill={bg}
          stroke={INK}
          strokeWidth={1.2}
          strokeLinejoin="round"
          style={{ filter: "brightness(0.8)" }}
        />
      </svg>
    </span>
  );
}

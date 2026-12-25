"use client";

import { useEffect, useId, useState } from "react";
import { APP_STORE_URL } from "@/lib/appStore";

// Christmas Day: a one-time greeting the first time someone opens TopTrack
// on December 25, by their own clock. Once per person per device per year.
// Drawn like the logo: the Globe in ink and paper, but wearing a Santa hat
// instead of its crown, wrapped in a string of lights, with snow falling
// over the dimmed Globe behind the card. No blur.
//
// ?holiday=christmasday shows it on any day (even if already seen);
// ?holiday=off hides it.

const INK = "#0D2A3F";
const PAPER = "#fffdf6";
const RED = "#d7262b";
const GREEN = "#2f8a4e";
const GOLD = "#ffc94a";

const key = (userId: string, y: number) => `tt-xmas-${y}:${userId}`;

function preview(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("holiday");
}

export function christmasDue(userId: string): boolean {
  const q = preview();
  if (q === "off") return false;
  if (q === "christmasday" || q === "xmasday") return true;
  const d = new Date();
  if (d.getMonth() !== 11 || d.getDate() !== 25) return false;
  try {
    return localStorage.getItem(key(userId, d.getFullYear())) === null;
  } catch {
    return false;
  }
}

// The logo's Globe in a Santa hat, wrapped in lights. The pen lines wobble
// through the same kind of noise filter as the wordmark.
function SantaGlobe({ size = 104 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  const bulbs: [number, number, string][] = [
    [34, 86, RED],
    [47, 93, GOLD],
    [60, 97, "#3fa7e0"],
    [73, 98, GREEN],
    [86, 95, RED],
    [98, 89, GOLD],
    [108, 81, "#3fa7e0"],
  ];
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 140 140"
      className="overflow-visible"
    >
      <defs>
        <filter id={`${id}w`} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.045"
            numOctaves="2"
            seed="3"
          />
          <feDisplacementMap
            in="SourceGraphic"
            scale="1.6"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <pattern
          id={`${id}h`}
          patternUnits="userSpaceOnUse"
          width="5"
          height="5"
          patternTransform="rotate(40)"
        >
          <line x1="0" y1="0" x2="0" y2="5" stroke={INK} strokeWidth="1.6" />
        </pattern>
        <clipPath id={`${id}c`}>
          <circle cx="70" cy="80" r="42" />
        </clipPath>
      </defs>
      <g filter={`url(#${id}w)`}>
        {/* the Globe: drop shadow, paper, hatched shade, meridians */}
        <circle cx="76" cy="86" r="42" fill={INK} />
        <circle cx="70" cy="80" r="42" fill={PAPER} />
        <g clipPath={`url(#${id}c)`}>
          <circle
            cx="57"
            cy="67"
            r="61"
            fill="none"
            stroke={`url(#${id}h)`}
            strokeWidth="38"
            opacity="0.5"
          />
          <g
            transform="rotate(23.4 70 80)"
            fill="none"
            stroke={INK}
            strokeWidth="1.8"
          >
            <ellipse cx="70" cy="80" rx="15" ry="42" />
            <ellipse cx="70" cy="80" rx="33.6" ry="42" />
            <ellipse cx="70" cy="58" rx="35.9" ry="8.6" />
            <ellipse cx="70" cy="80" rx="42" ry="10" />
            <ellipse cx="70" cy="102" rx="35.9" ry="8.6" />
          </g>
        </g>
        <circle
          cx="70"
          cy="80"
          r="42"
          fill="none"
          stroke={INK}
          strokeWidth="3.4"
        />

        {/* string of lights draped across the front */}
        <path
          d="M28 80 Q 70 112 112 74"
          fill="none"
          stroke={INK}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {bulbs.map(([x, y, c], i) => (
          <g key={i} transform={`rotate(${(i - 3) * 9} ${x} ${y})`}>
            <rect
              x={x - 2.4}
              y={y - 1}
              width="4.8"
              height="3.4"
              rx="1"
              fill={INK}
            />
            <ellipse
              cx={x}
              cy={y + 6}
              rx="4.1"
              ry="5.6"
              fill={c}
              stroke={INK}
              strokeWidth="2"
            />
          </g>
        ))}

        {/* Santa hat, tilted on the axis like the logo's crown */}
        <g transform="rotate(18 70 40)">
          <path
            d="M40 46 C 46 20, 70 6, 92 14 C 104 18, 110 30, 112 40 L 100 36 C 92 28, 86 26, 80 28 C 92 34, 98 42, 100 46 Z"
            transform="translate(4 4)"
            fill={INK}
          />
          <path
            d="M40 46 C 46 20, 70 6, 92 14 C 104 18, 110 30, 112 40 L 100 36 C 92 28, 86 26, 80 28 C 92 34, 98 42, 100 46 Z"
            fill={RED}
            stroke={INK}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path
            d="M52 24 q 10 -10 24 -12"
            fill="none"
            stroke="#fff"
            strokeOpacity="0.5"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <rect
            x="34"
            y="42"
            width="72"
            height="14"
            rx="7"
            fill="#fff"
            stroke={INK}
            strokeWidth="3.2"
          />
          <circle
            cx="113"
            cy="44"
            r="8"
            fill="#fff"
            stroke={INK}
            strokeWidth="3.2"
          />
        </g>
      </g>
    </svg>
  );
}

// holly sprig for the card's corners
const Holly = ({ flip = false }: { flip?: boolean }) => (
  <svg
    aria-hidden
    width="46"
    height="34"
    viewBox="0 0 46 34"
    style={flip ? { transform: "scaleX(-1)" } : undefined}
  >
    <g stroke={INK} strokeWidth="2" strokeLinejoin="round">
      <path
        d="M22 18 C 16 8, 8 6, 2 9 c 3 2, 3 5, 1 7 c 4 0, 6 3, 5 6 c 4 -2, 9 -2, 14 -4 Z"
        fill={GREEN}
      />
      <path
        d="M24 18 C 30 6, 38 4, 44 6 c -3 2, -3 5, -1 7 c -4 0, -6 3, -6 6 c -3 -3, -8 -2, -13 -1 Z"
        fill="#3fa565"
      />
      <circle cx="20" cy="22" r="4.4" fill={RED} />
      <circle cx="27" cy="23" r="4.4" fill={RED} />
      <circle cx="23.5" cy="28" r="4.4" fill={RED} />
    </g>
  </svg>
);

// snowflakes falling over the dimmed Globe (plain dots, transform only)
const FLAKES = Array.from({ length: 36 }, (_, i) => {
  const r = (n: number) =>
    (((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1) + 1) % 1;
  return {
    left: r(1) * 100,
    size: 3 + r(2) * 5,
    dur: 7 + r(3) * 8,
    delay: -r(4) * 15,
    drift: (r(5) - 0.5) * 60,
  };
});

export function ChristmasCard({
  userId,
  posted,
  onPost,
  onDone,
}: {
  userId: string;
  posted: boolean;
  onPost(): void;
  onDone(): void;
}) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!christmasDue(userId)) return;
    const t = setTimeout(() => setShow(true), 900);
    return () => clearTimeout(t);
  }, [userId]);
  if (!show) return null;
  const close = () => {
    try {
      localStorage.setItem(
        key(userId, new Date().getFullYear()),
        String(Date.now()),
      );
    } catch {}
    setShow(false);
    onDone();
  };
  return (
    <div className="fixed inset-0 z-[640] flex items-center justify-center px-5 py-[max(20px,env(safe-area-inset-top))]">
      <button
        type="button"
        aria-label="Close"
        onClick={close}
        className="absolute inset-0 cursor-default bg-[#0D2A3F]/45"
      />
      <div
        aria-hidden
        data-motion
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {FLAKES.map((f, i) => (
          <span
            key={i}
            className="xmas-flake absolute top-0 rounded-full bg-white"
            style={
              {
                left: `${f.left}%`,
                width: f.size,
                height: f.size,
                opacity: 0.85,
                animationDuration: `${f.dur}s`,
                animationDelay: `${f.delay}s`,
                "--drift": `${f.drift}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      <div
        role="dialog"
        aria-label="Merry Christmas from TopTrack"
        className="rise-in relative flex max-h-full w-full max-w-[370px] flex-col rounded-[28px] text-center text-card-ink"
        style={{
          background: PAPER,
          border: `2.6px solid ${INK}`,
          boxShadow: `5px 6px 0 ${INK}`,
        }}
      >
        <span className="absolute -left-2 -top-3 -rotate-[14deg]">
          <Holly />
        </span>
        <span className="absolute -right-2 -top-3 rotate-[14deg]">
          <Holly flip />
        </span>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-6 pb-5 pt-4">
          <span
            className="display inline-block -rotate-[4deg] rounded-[10px] px-2.5 pb-[2px] pt-[3px] text-[13px] font-bold tracking-[0.06em] text-white"
            style={{
              background: GREEN,
              border: `2px solid ${INK}`,
              boxShadow: `2px 2.5px 0 ${INK}`,
            }}
          >
            December 25
          </span>
          <div
            data-motion
            className="xmas-bob mx-auto -mb-1 mt-1 flex justify-center"
          >
            <SantaGlobe />
          </div>
          <h2
            className="display text-[32px] leading-none"
            style={{ color: RED }}
          >
            Merry Christmas!
          </h2>
          <p className="mt-2.5 text-[15px] leading-snug">
            Thank you for sharing a song a day on TopTrack. Have a wonderful
            Christmas, full of good music and the people you love.
          </p>
          {!posted && (
            <p className="mt-2 text-[14px] leading-snug text-card-muted">
              What song feels like Christmas today? Make it your TopTrack.
            </p>
          )}
          <div
            className="mt-3.5 rounded-[16px] px-3.5 pb-3 pt-2"
            style={{
              background: "#fff6dc",
              border: `2px solid ${INK}`,
              boxShadow: `2px 2.5px 0 ${INK}`,
            }}
          >
            <div
              aria-hidden
              className="text-[18px] leading-none tracking-[0.12em]"
              style={{ color: "#e8a417" }}
            >
              ★★★★★
            </div>
            <p className="mt-1 text-[13.5px] leading-snug">
              Enjoying TopTrack? Rating it on the App Store would be a very
              merry Christmas present for the TopTrack Music team.
            </p>
            <a
              href={`${APP_STORE_URL}?action=write-review`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={close}
              className="mt-2 inline-flex h-9 items-center justify-center rounded-full bg-white px-5 text-[14px] font-semibold text-card-ink"
              style={{ border: `2px solid ${INK}` }}
            >
              Rate TopTrack
            </a>
          </div>
          <p className="display mt-2.5 text-[15px] -rotate-[2deg]">
            Love, Derek and TopTrack
          </p>
          <div className="mt-3 flex flex-col gap-1.5">
            {posted ? (
              <button
                type="button"
                onClick={close}
                className="h-12 w-full rounded-full bg-accent text-[15px] font-semibold text-white"
              >
                Merry Christmas to you too
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onPost();
                  }}
                  className="h-12 w-full rounded-full bg-accent text-[15px] font-semibold text-white"
                >
                  Post my Christmas song
                </button>
                <button
                  type="button"
                  onClick={close}
                  className="h-9 w-full text-[14px] font-semibold text-card-muted"
                >
                  Maybe later
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
